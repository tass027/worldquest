/**
 * Geographic helpers shared by the 3D globe and the 2D fallback map. Pure math, unit-tested.
 * Country rings come from public/geo/countries.json (built by scripts/build_geodata.py from
 * Natural Earth with UN-reference adjustments — see README "Borders").
 */
import earcut from 'earcut';

export interface GeoCountry {
  id: string;
  iso2: string;
  name: string;
  rings: number[][]; // flat [lon, lat, lon, lat, ...]
  bbox: [number, number, number, number]; // minLon, minLat, maxLon, maxLat
}

const DEG = Math.PI / 180;

let cache: Promise<GeoCountry[]> | null = null;

export function loadCountries(url = `${import.meta.env.BASE_URL}geo/countries.json`): Promise<GeoCountry[]> {
  if (!cache) {
    cache = fetch(url)
      .then((r) => r.json())
      .then((list: Omit<GeoCountry, 'bbox'>[]) => list.map((c) => ({ ...c, bbox: bboxOf(c.rings) })));
  }
  return cache;
}

export function bboxOf(rings: number[][]): [number, number, number, number] {
  let a = 180, b = 90, c = -180, d = -90;
  for (const r of rings) for (let i = 0; i < r.length; i += 2) {
    a = Math.min(a, r[i]); c = Math.max(c, r[i]);
    b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]);
  }
  return [a, b, c, d];
}

/** Three.js convention used everywhere: +Y up (north pole), lon 0 faces +Z. */
export function latLonToXYZ(lat: number, lon: number, r = 1): [number, number, number] {
  const phi = lat * DEG;
  const lambda = lon * DEG;
  return [r * Math.cos(phi) * Math.sin(lambda), r * Math.sin(phi), r * Math.cos(phi) * Math.cos(lambda)];
}

export function xyzToLatLon(x: number, y: number, z: number): { lat: number; lon: number } {
  const r = Math.hypot(x, y, z) || 1;
  return { lat: Math.asin(y / r) / DEG, lon: Math.atan2(x, z) / DEG };
}

export function pointInRing(lon: number, lat: number, ring: number[]): boolean {
  let inside = false;
  const n = ring.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[2 * i], yi = ring[2 * i + 1];
    const xj = ring[2 * j], yj = ring[2 * j + 1];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function findCountry(countries: GeoCountry[], lon: number, lat: number): GeoCountry | null {
  for (const c of countries) {
    const [a, b, cc, d] = c.bbox;
    if (lon < a || lon > cc || lat < b || lat > d) continue;
    if (c.rings.some((r) => pointInRing(lon, lat, r))) return c;
  }
  return null;
}

/**
 * Sub-solar point (where the sun is overhead) for a date: drives real day/night on the globe.
 * Declination from the day of year; longitude from UTC time (equation of time ignored, < 4°).
 */
export function subsolarPoint(date: Date): { lat: number; lon: number } {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const day = (date.getTime() - start) / 86400000;
  const decl = -23.44 * Math.cos(((2 * Math.PI) / 365) * (day + 10));
  const hours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  let lon = -15 * (hours - 12);
  if (lon < -180) lon += 360;
  if (lon > 180) lon -= 360;
  return { lat: decl, lon };
}

/**
 * Triangulates a lon/lat ring and subdivides triangles so no edge exceeds `maxDeg` degrees.
 * Without subdivision, large countries' triangles would cut through the sphere.
 * Returns flat [lon, lat, ...] triangle soup (3 vertices per triangle).
 */
export function triangulateRing(ring: number[], maxDeg = 2.5): number[] {
  const idx = earcut(ring);
  const out: number[] = [];
  const split = (a: number[], b: number[], c: number[], depth: number) => {
    const d = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const longest = Math.max(d(a, b), d(b, c), d(c, a));
    if (longest <= maxDeg || depth > 6) {
      out.push(a[0], a[1], b[0], b[1], c[0], c[1]);
      return;
    }
    const m = (p: number[], q: number[]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const ab = m(a, b), bc = m(b, c), ca = m(c, a);
    split(a, ab, ca, depth + 1);
    split(ab, b, bc, depth + 1);
    split(ca, bc, c, depth + 1);
    split(ab, bc, ca, depth + 1);
  };
  for (let i = 0; i < idx.length; i += 3) {
    const p = (k: number) => [ring[2 * idx[i + k]], ring[2 * idx[i + k] + 1]];
    split(p(0), p(1), p(2), 0);
  }
  return out;
}

/** Great-circle angle between two lat/lon points in degrees. */
export function angularDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a = latLonToXYZ(lat1, lon1);
  const b = latLonToXYZ(lat2, lon2);
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return Math.acos(Math.max(-1, Math.min(1, dot))) / DEG;
}
