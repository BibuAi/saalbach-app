export type LatLon = [number, number];

export interface Coord {
  latitude: number;
  longitude: number;
}

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

export function dist(a: LatLon, b: LatLon): number {
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Schnelle Näherung für kurze Distanzen (m). */
export function fastDist(a: LatLon, b: LatLon): number {
  const dy = (a[0] - b[0]) * 111320;
  const dx = (a[1] - b[1]) * 111320 * Math.cos(rad(a[0]));
  return Math.hypot(dx, dy);
}

export function bearing(a: LatLon, b: LatLon): number {
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
  const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export const toCoord = (p: LatLon): Coord => ({ latitude: p[0], longitude: p[1] });
export const toCoords = (pts: LatLon[]): Coord[] => pts.map(toCoord);

export function pathLength(pts: LatLon[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += fastDist(pts[i - 1], pts[i]);
  return s;
}

export function bounds(pts: LatLon[]) {
  let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
  for (const [la, lo] of pts) {
    if (la < minLat) minLat = la;
    if (la > maxLat) maxLat = la;
    if (lo < minLon) minLon = lo;
    if (lo > maxLon) maxLon = lo;
  }
  return { minLat, maxLat, minLon, maxLon };
}

/** Punkt in gleichmäßigen Abständen entlang einer Linie. */
export function resample(pts: LatLon[], step: number): LatLon[] {
  const out: LatLon[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const n = Math.max(1, Math.round(fastDist(pts[i], pts[i + 1]) / step));
    for (let k = 0; k < n; k++) {
      const f = k / n;
      out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]);
    }
  }
  if (pts.length) out.push(pts[pts.length - 1]);
  return out;
}

/** Skigebiet: alles zwischen Leogang/Fieberbrunn und Viehhofen. */
export const RESORT_CENTER: LatLon = [47.395, 12.6];
export const RESORT_BOX = { minLat: 47.33, maxLat: 47.5, minLon: 12.45, maxLon: 12.8 };
export function inResort(p: LatLon): boolean {
  return p[0] > RESORT_BOX.minLat && p[0] < RESORT_BOX.maxLat && p[1] > RESORT_BOX.minLon && p[1] < RESORT_BOX.maxLon;
}
