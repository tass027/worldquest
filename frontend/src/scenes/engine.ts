/**
 * Shared WebGL engine: one renderer for the whole app (globe, battle, avatar preview), so switching
 * screens never recreates the GL context. Each 3D view implements `View` and is attached with `show()`.
 * Post-processing (bloom, vignette/grade, depth of field) is enabled according to the quality profile.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { profile } from '../core/quality';

export interface View {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(dt: number, time: number): void;
  resize?(w: number, h: number): void;
  dispose(): void;
  /** Optional post settings per view. */
  post?: { bloom?: number; bloomThreshold?: number; vignette?: number; dof?: { focus: number; aperture: number } };
}

/** Vignette + subtle filmic grade + grain, the "cinematic" finishing pass. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.9 }, uTime: { value: 0 }, uWarmth: { value: 0.04 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVignette; uniform float uTime; uniform float uWarmth; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d) * uVignette);
      c.rgb *= mix(0.55, 1.0, v);
      c.rgb += vec3(uWarmth, uWarmth * 0.4, -uWarmth * 0.5) * c.rgb;
      c.rgb += (hash(vUv * 1000.0 + uTime) - 0.5) * 0.025;
      gl_FragColor = c;
    }`,
};

/** Draw anyway after this long, even if a driver never reports its shaders as ready. */
const WARM_LIMIT_MS = 8000;

class Engine {
  renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloom: UnrealBloomPass | null = null;
  private grade: ShaderPass | null = null;
  private bokeh: BokehPass | null = null;
  private view: View | null = null;
  private clock = new THREE.Clock();
  private running = false;
  /** Set while the shaders of a new view are still compiling (see `warmUp`): time limit for the wait. */
  private warmUntil = 0;
  private container!: HTMLElement;
  /** Time multiplier for slow-motion on decisive hits. */
  timeScale = 1;
  ok = false;

  init(container: HTMLElement): boolean {
    this.container = container;
    try {
      const p = profile();
      this.renderer = new THREE.WebGLRenderer({ antialias: p.antialias, powerPreference: 'high-performance', alpha: false });
      this.renderer.setPixelRatio(p.pixelRatio);
      this.renderer.setSize(container.clientWidth, container.clientHeight);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.0;
      this.renderer.shadowMap.enabled = p.shadows;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.append(this.renderer.domElement);
      window.addEventListener('resize', () => this.resize());
      this.ok = true;
    } catch {
      this.ok = false;
    }
    return this.ok;
  }

  /** Re-reads the quality profile (after the user changes it in settings). */
  applyQuality(): void {
    if (!this.ok) return;
    const p = profile();
    this.renderer.setPixelRatio(p.pixelRatio);
    this.renderer.shadowMap.enabled = p.shadows;
    if (this.view) this.buildComposer(this.view);
    this.resize();
  }

  show(view: View): void {
    if (!this.ok) return;
    this.view?.dispose();
    this.view = view;
    this.timeScale = 1;
    this.buildComposer(view);
    this.resize();
    this.warmUp(view);
    this.container.style.visibility = 'visible';
    if (!this.running) {
      this.running = true;
      this.renderer.setAnimationLoop(() => this.frame());
    }
  }

  /** Detaches the current view (HTML-only screens). */
  hide(): void {
    this.view?.dispose();
    this.view = null;
    this.warmUntil = 0;
    if (this.ok) {
      this.renderer.setAnimationLoop(null);
      this.container.style.visibility = 'hidden';
    }
    this.running = false;
  }

  get current(): View | null {
    return this.view;
  }

  private buildComposer(view: View): void {
    this.composer?.dispose();
    this.composer = null;
    const p = profile();
    if (!p.postfx) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(view.scene, view.camera);
    composer.addPass(this.renderPass);
    if (p.dof && view.post?.dof) {
      this.bokeh = new BokehPass(view.scene, view.camera, { focus: view.post.dof.focus, aperture: view.post.dof.aperture, maxblur: 0.006 });
      composer.addPass(this.bokeh);
    } else this.bokeh = null;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), view.post?.bloom ?? 0.6, 0.6, view.post?.bloomThreshold ?? 0.82);
    composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.grade.uniforms.uVignette.value = view.post?.vignette ?? 0.9;
    composer.addPass(this.grade);
    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  /**
   * Starts compiling every shader of the view and its post passes without waiting for the result, so
   * the page keeps responding. The first image is drawn by `frame()` once they are ready. Programs
   * depend on the render target they draw to, so scene and passes are compiled as `frame()` uses them.
   */
  private warmUp(view: View): void {
    const r = this.renderer;
    r.setRenderTarget(null);
    r.clear(); // the previous view's last image must not stay on screen
    if (this.composer) {
      r.setRenderTarget(this.composer.readBuffer);
      r.compile(view.scene, view.camera);
      const { bloom, grade } = this;
      if (bloom && grade) {
        const quads = [bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial, grade.material];
        this.compileQuads(quads, view.camera);
      }
      r.setRenderTarget(null);
    } else r.compile(view.scene, view.camera);
    this.warmUntil = performance.now() + WARM_LIMIT_MS;
  }

  private compileQuads(materials: THREE.Material[], camera: THREE.Camera): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
    const scene = new THREE.Scene();
    for (const m of materials) scene.add(new THREE.Mesh(g, m));
    this.renderer.compile(scene, camera);
  }

  /** True while the first image has to wait for shaders. */
  private stillWarming(): boolean {
    if (!this.warmUntil) return false;
    const ready = (this.renderer.info.programs ?? []).every((p) => (p as unknown as { isReady(): boolean }).isReady());
    if (!ready && performance.now() < this.warmUntil) return true;
    this.warmUntil = 0;
    return false;
  }

  setDofFocus(focus: number): void {
    if (this.bokeh) (this.bokeh.uniforms as Record<string, THREE.IUniform>).focus.value = focus;
  }

  private resize(): void {
    if (!this.ok) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    if (this.view) {
      this.view.camera.aspect = w / h;
      this.view.camera.updateProjectionMatrix();
      this.view.resize?.(w, h);
    }
  }

  private frame(): void {
    const v = this.view;
    if (!v) return;
    if (this.stillWarming()) {
      this.clock.getDelta();
      v.update(0, this.clock.elapsedTime); // keeps the camera, and so the HTML pins, in place
      return;
    }
    const dt = Math.min(0.05, this.clock.getDelta()) * this.timeScale;
    const time = this.clock.elapsedTime;
    v.update(dt, time);
    if (this.grade) this.grade.uniforms.uTime.value = time;
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(v.scene, v.camera);
  }
}

export const engine = new Engine();
