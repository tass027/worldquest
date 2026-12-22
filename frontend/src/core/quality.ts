/**
 * Adjustable graphics quality (spec §5, §6.3): low / medium / high with automatic detection.
 * Detection uses device class (touch + small screen), CPU cores, device memory and the GPU name.
 * Every expensive feature reads its budget from `profile()` instead of checking the tier itself.
 */
import { store, type QualitySetting } from './store';

export type Tier = 'low' | 'medium' | 'high';

export interface QualityProfile {
  tier: Tier;
  pixelRatio: number;
  antialias: boolean;
  textures: '2k' | '4k';
  globeSegments: number;
  clouds: boolean;
  postfx: boolean;
  dof: boolean;
  shadows: boolean;
  particles: number;
  terrainRes: number;
  units: number; // max meshes per side in battle
}

const PROFILES: Record<Tier, Omit<QualityProfile, 'tier'>> = {
  low: { pixelRatio: 1, antialias: false, textures: '2k', globeSegments: 64, clouds: false, postfx: false, dof: false, shadows: false, particles: 150, terrainRes: 64, units: 6 },
  medium: { pixelRatio: 1.5, antialias: true, textures: '2k', globeSegments: 96, clouds: true, postfx: true, dof: false, shadows: true, particles: 600, terrainRes: 128, units: 10 },
  high: { pixelRatio: 2, antialias: true, textures: '4k', globeSegments: 160, clouds: true, postfx: true, dof: true, shadows: true, particles: 1500, terrainRes: 200, units: 14 },
};

export interface DeviceInfo {
  mobile: boolean;
  cores: number;
  memory: number;
  gpu: string;
  webgl2: boolean;
}

export function isMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse && Math.min(window.innerWidth, window.innerHeight) < 820;
}

export function probeDevice(): DeviceInfo {
  const nav = navigator as Navigator & { deviceMemory?: number };
  let gpu = '';
  let webgl2 = false;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    webgl2 = !!gl;
    const ctx = gl ?? c.getContext('webgl');
    const ext = ctx?.getExtension('WEBGL_debug_renderer_info');
    if (ctx && ext) gpu = String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL));
  } catch { /* no WebGL */ }
  return { mobile: isMobile(), cores: nav.hardwareConcurrency ?? 4, memory: nav.deviceMemory ?? 4, gpu, webgl2 };
}

/** Pure heuristic, unit-tested. */
export function detectTier(d: DeviceInfo): Tier {
  if (!d.webgl2) return 'low';
  if (d.mobile) return d.memory >= 6 && d.cores >= 8 ? 'medium' : 'low';
  const g = d.gpu.toLowerCase();
  const software = /swiftshader|llvmpipe|software|basic render/.test(g);
  if (software) return 'low';
  const discrete = /nvidia|geforce|rtx|gtx|radeon rx|radeon pro|apple m[1-9]|arc a/.test(g);
  if (discrete && d.cores >= 6) return 'high';
  if (d.cores <= 2 || d.memory <= 2) return 'low';
  return 'medium';
}

let detected: Tier | null = null;
let device: DeviceInfo | null = null;

export function deviceInfo(): DeviceInfo {
  if (!device) device = probeDevice();
  return device;
}

export function resolveTier(setting: QualitySetting = store.state.settings.quality): Tier {
  if (setting !== 'auto') return setting;
  if (!detected) detected = detectTier(deviceInfo());
  return detected;
}

export function profile(): QualityProfile {
  const tier = resolveTier();
  const p = { tier, ...PROFILES[tier] };
  if (store.state.settings.dataSaver) p.textures = '2k';
  p.pixelRatio = Math.min(p.pixelRatio, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  return p;
}

/** 2D map by default on mobile or on devices without WebGL 2 (spec §4.1, mobile adaptation). */
export function use2dMap(): boolean {
  const s = store.state.settings.map2d;
  if (s !== null) return s;
  const d = deviceInfo();
  return d.mobile || !d.webgl2;
}
