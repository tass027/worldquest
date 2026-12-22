/**
 * GLSL for the realistic globe. Kept separate from scene code for readability.
 * Earth: NASA day + city lights, bump-mapped relief, ocean sun glint, atmospheric rim scattering.
 * Clouds: procedural domain-warped fBm with latitude banding (no texture needed), lit by the sun.
 * Atmosphere: back-face shell with sun-dependent colour (blue by day, amber at the terminator).
 * Fog: animated volumetric-looking haze drawn over locked countries.
 */

export const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p){ float f=0.0; float a=0.5; for(int i=0;i<5;i++){ f+=a*snoise(p); p*=2.03; a*=0.5; } return f; }
`;

export const earthVertex = /* glsl */ `
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPosW;
void main(){
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPosW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const earthFragment = /* glsl */ `
uniform sampler2D dayMap; uniform sampler2D nightMap; uniform sampler2D specMap; uniform sampler2D bumpMap;
uniform vec3 sunDir; uniform vec2 texel; uniform float bumpScale;
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPosW;
void main(){
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vPosW);
  // Relief: perturb the normal along local east/north from the elevation map.
  float h0 = texture2D(bumpMap, vUv).r;
  float hx = texture2D(bumpMap, vUv + vec2(texel.x, 0.0)).r;
  float hy = texture2D(bumpMap, vUv + vec2(0.0, texel.y)).r;
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-5));
  vec3 north = cross(N, east);
  vec3 n = normalize(N - (east * (hx - h0) + north * (hy - h0)) * bumpScale);

  float sunN = dot(N, sunDir);
  float day = smoothstep(-0.14, 0.22, sunN);
  vec3 albedo = texture2D(dayMap, vUv).rgb;
  float water = texture2D(specMap, vUv).r;

  float diff = max(dot(n, sunDir), 0.0);
  vec3 col = albedo * (diff * 1.35 + 0.025);
  // Warm the terminator band (low sun through more atmosphere).
  float band = smoothstep(0.0, 0.25, sunN) * (1.0 - smoothstep(0.25, 0.6, sunN));
  col *= mix(vec3(1.0), vec3(1.15, 0.92, 0.75), band * 0.6);

  // Ocean sun glint (Blinn-Phong) on water only.
  vec3 H = normalize(sunDir + V + vec3(1e-3));
  float spec = pow(max(dot(N, H), 0.0), 70.0) * water * step(0.0, dot(N, sunDir));
  col += vec3(1.0, 0.92, 0.78) * spec * 0.9 * day;
  col += vec3(0.02, 0.05, 0.09) * water * day; // ocean depth tint

  // Faint moonlight so the night hemisphere keeps its shapes.
  col += albedo * vec3(0.05, 0.07, 0.11) * (1.0 - day);
  // City lights on the night side.
  vec3 lights = texture2D(nightMap, vUv).rgb;
  col += lights * vec3(1.0, 0.82, 0.55) * 1.5 * (1.0 - day);

  // Atmospheric rim scattering seen on the surface.
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 sky = mix(vec3(1.0, 0.45, 0.2), vec3(0.35, 0.62, 1.0), smoothstep(-0.1, 0.45, sunN));
  col += sky * fres * (day * 0.5 + 0.05); // softer rim: the sunlit limb used to wash out into a white blur

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const cloudFragment = /* glsl */ `
${NOISE}
uniform vec3 sunDir; uniform float uTime; uniform float uCoverage;
varying vec3 vNormalW; varying vec3 vPosW; varying vec2 vUv;
void main(){
  vec3 N = normalize(vNormalW);
  vec3 p = N * 2.4;
  // Slow drift + domain warp for natural swirls.
  float t = uTime * 0.006;
  vec3 q = p + vec3(t, 0.0, -t * 0.6);
  vec3 warp = vec3(fbm(q + 1.7), fbm(q + 9.2), fbm(q + 4.3));
  float n = fbm(q * 1.6 + warp * 1.4);
  float lat = abs(N.y);
  // Latitude bands: tropics (ITCZ) and mid-latitude storm tracks are cloudier; subtropics clearer.
  float bands = 0.55 + 0.25 * exp(-pow((lat - 0.0) / 0.12, 2.0)) + 0.3 * exp(-pow((lat - 0.8) / 0.18, 2.0)) - 0.25 * exp(-pow((lat - 0.4) / 0.12, 2.0));
  float a = smoothstep(uCoverage, uCoverage + 0.35, n * 0.6 + bands * 0.45);
  float light = max(dot(N, sunDir), 0.0);
  float day = smoothstep(-0.15, 0.25, dot(N, sunDir));
  vec3 col = vec3(1.0) * (light * 1.05 + 0.03);
  col = mix(col, col * vec3(1.0, 0.8, 0.65), (1.0 - smoothstep(0.0, 0.35, dot(N, sunDir))) * day);
  gl_FragColor = vec4(col, a * (0.15 + 0.75 * day));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const atmosphereVertex = /* glsl */ `
varying vec3 vNormalW; varying vec3 vPosW;
void main(){
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPosW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const atmosphereFragment = /* glsl */ `
uniform vec3 sunDir;
varying vec3 vNormalW; varying vec3 vPosW;
void main(){
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vPosW);
  float rim = pow(clamp(1.0 + dot(V, N) * 1.0, 0.0, 1.0), 3.0);
  float sun = dot(N, sunDir);
  vec3 c = mix(vec3(1.0, 0.5, 0.22), vec3(0.32, 0.6, 1.0), smoothstep(-0.25, 0.35, sun));
  float lit = smoothstep(-0.45, 0.25, sun);
  // Capped so the sunlit limb glows blue instead of saturating to a white blob (review 2).
  vec3 glow = min(c * rim * (0.12 + 0.85 * lit), vec3(0.55));
  gl_FragColor = vec4(glow, rim * lit * 0.8);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const fillVertex = /* glsl */ `
varying vec3 vPos; varying vec3 vNormalW; varying vec3 vPosW;
void main(){
  vPos = position;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPosW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

/** uState: 0 locked (fog), 1 available (golden pulse), 2 conquered (empire colour), 3 hovered boost. */
export const fillFragment = /* glsl */ `
${NOISE}
uniform float uState; uniform float uTime; uniform vec3 uColor; uniform float uHover; uniform vec3 sunDir;
varying vec3 vPos; varying vec3 vNormalW; varying vec3 vPosW;
void main(){
  vec3 N = normalize(vPos);
  float light = 0.35 + 0.65 * smoothstep(-0.2, 0.4, dot(N, sunDir));
  vec4 col;
  if (uState < 0.5) {
    // Locked: rolling volumetric fog.
    vec3 p = N * 9.0 + vec3(uTime * 0.05, 0.0, uTime * 0.03);
    float f = fbm(p) * 0.5 + 0.5;
    float f2 = fbm(p * 2.3 - uTime * 0.04) * 0.5 + 0.5;
    float d = smoothstep(0.25, 0.85, f * 0.7 + f2 * 0.4);
    col = vec4(mix(vec3(0.55, 0.58, 0.62), vec3(0.88, 0.89, 0.9), d) * light, 0.45 + 0.35 * d);
  } else if (uState < 1.5) {
    float pulse = 0.5 + 0.5 * sin(uTime * 2.2);
    col = vec4(uColor * light * 1.2, 0.16 + 0.14 * pulse);
  } else {
    float stripes = step(0.5, fract((vPos.x + vPos.y + vPos.z) * 60.0));
    col = vec4(uColor * light * (0.95 + 0.1 * stripes), 0.42);
  }
  col.rgb += vec3(0.9, 0.78, 0.45) * uHover * 0.25;
  col.a = min(1.0, col.a + uHover * 0.15);
  gl_FragColor = col;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const starVertex = /* glsl */ `
attribute float size; attribute float phase; attribute vec3 tint;
uniform float uTime; varying vec3 vTint; varying float vTw;
void main(){
  vTint = tint;
  vTw = 0.75 + 0.25 * sin(uTime * 1.3 + phase);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * vTw;
  gl_Position = projectionMatrix * mv;
}`;

export const starFragment = /* glsl */ `
varying vec3 vTint; varying float vTw;
void main(){
  vec2 d = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(d));
  gl_FragColor = vec4(vTint * vTw, a);
}`;
