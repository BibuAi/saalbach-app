/** Zerlegt einen GPS-Track in Abfahrten und Liftfahrten (Port der v1-Logik). */
import { dist, fastDist, type LatLon } from './geo';
import { liftGeo, resort } from './resort';

/** [t (s), lat, lon, alt (m), speed (m/s, -1 = ?), accuracy (m)] – kompakt für die Speicherung. */
export type TrackPoint = [number, number, number, number, number, number];
export const P = { t: 0, lat: 1, lon: 2, alt: 3, spd: 4, acc: 5 } as const;

export type SegKind = 'run' | 'lift' | 'other';

export interface Segment {
  kind: SegKind;
  a: number;
  b: number;
  start: number;
  end: number;
  distance: number;
  down: number;
  up: number;
  maxSpeed: number;
  liftKey?: string;
  liftName?: string;
}

export interface DayStats {
  runs: number;
  liftRides: number;
  distance: number; // auf Abfahrten
  totalDistance: number;
  descent: number;
  ascent: number;
  maxSpeed: number;
  skiTime: number;
  liftTime: number;
  totalTime: number;
  topAltitude: number;
  avgRunSpeed: number;
}

export interface Analysis {
  segments: Segment[];
  stats: DayStats;
  liftCounts: { key: string; name: string; count: number }[];
  alt: number[];
}

export const emptyStats = (): DayStats => ({
  runs: 0, liftRides: 0, distance: 0, totalDistance: 0, descent: 0, ascent: 0, maxSpeed: 0, skiTime: 0, liftTime: 0, totalTime: 0, topAltitude: 0, avgRunSpeed: 0,
});

export function smoothedAltitudes(pts: TrackPoint[], window = 20): number[] {
  const n = pts.length;
  const out = new Array<number>(n);
  let lo = 0;
  let hi = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    while (hi < n && pts[hi][0] - pts[i][0] <= window / 2) sum += pts[hi++][3];
    while (pts[i][0] - pts[lo][0] > window / 2) sum -= pts[lo++][3];
    out[i] = sum / (hi - lo);
  }
  return out;
}

/** Robuste Topspeed: Median aus 3 GPS-Geschwindigkeiten, max. 160 km/h, nur gute Fixes. */
export function maxSpeed(pts: TrackPoint[], a: number, b: number): number {
  if (b - a < 2) return Math.max(0, pts[a][4]);
  let best = 0;
  for (let i = a + 1; i < b; i++) {
    const trio = [pts[i - 1][4], pts[i][4], pts[i + 1][4]].sort((x, y) => x - y);
    const med = trio[1];
    if (med > best && med < 44.5 && pts[i][5] <= 20) best = med;
  }
  return best;
}

const ll = (p: TrackPoint): LatLon => [p[1], p[2]];

/** Lift über Start/Ende (≤ 300 m an Tal-/Bergstation), sonst über Nähe zur Trasse. */
export function matchLift(start: LatLon, end: LatLon, samples: LatLon[]): { key: string; name: string } | null {
  let best: { key: string; name: string } | null = null;
  let bestScore = Infinity;
  for (const l of resort.lifts) {
    const a = l.pts[0];
    const b = l.pts[l.pts.length - 1];
    const da = fastDist(start, a);
    const db = fastDist(end, b);
    if (da < 300 && db < 300 && da + db < bestScore) {
      bestScore = da + db;
      best = { key: l.key, name: l.name };
    }
  }
  if (best) return best;
  let bestMean = 70;
  for (const l of resort.lifts) {
    let sum = 0;
    for (const s of samples) {
      let m = Infinity;
      for (const p of l.pts) m = Math.min(m, fastDist(s, p));
      sum += m;
    }
    const mean = sum / Math.max(1, samples.length);
    if (mean < bestMean) {
      bestMean = mean;
      best = { key: l.key, name: l.name };
    }
  }
  return best;
}

/** Zerlegt eine Liftfahrt an Mittel-/Umstiegsstationen. */
function splitLiftChain(pts: TrackPoint[], a: number, b: number): [number, number][] {
  const out: [number, number][] = [];
  let s = a;
  for (let guard = 0; guard < 4 && s < b - 5; guard++) {
    const start = ll(pts[s]);
    let best: { m: number; d: number } | null = null;
    for (const l of resort.lifts) {
      if (fastDist(start, l.pts[0]) > 200) continue;
      const top = l.pts[l.pts.length - 1];
      let m = -1;
      let md = 120;
      for (let i = s + 1; i <= b; i++) {
        const d = fastDist(ll(pts[i]), top);
        if (d < md) {
          md = d;
          m = i;
        }
      }
      if (m > 0 && (!best || m > best.m)) best = { m, d: md };
    }
    if (!best || best.m >= b - 5) break;
    out.push([s, best.m]);
    s = best.m;
  }
  out.push([s, b]);
  return out;
}

export function analyze(pts: TrackPoint[], liftNames?: Map<string, string>): Analysis {
  const n = pts.length;
  if (n < 3) return { segments: [], stats: emptyStats(), liftCounts: [], alt: pts.map((p) => p[3]) };
  const alt = smoothedAltitudes(pts, 20);

  const vz = new Array<number>(n).fill(0);
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < n; i++) {
    while (lo < i && pts[i][0] - pts[lo][0] > 30) lo++;
    if (hi < i) hi = i;
    while (hi + 1 < n && pts[hi + 1][0] - pts[i][0] <= 30) hi++;
    const dt = pts[hi][0] - pts[lo][0];
    vz[i] = dt > 5 ? (alt[hi] - alt[lo]) / dt : 0;
  }

  const cls: SegKind[] = new Array(n).fill('other');
  for (let i = 0; i < n; i++) {
    if (vz[i] > 0.35) cls[i] = 'lift';
    else if (vz[i] < -0.25 || (vz[i] < 0 && pts[i][4] > 4)) cls[i] = 'run';
  }

  type Block = { kind: SegKind; a: number; b: number };
  const blocks: Block[] = [];
  let s = 0;
  for (let i = 1; i <= n; i++) {
    if (i === n || cls[i] !== cls[s]) {
      blocks.push({ kind: cls[s], a: s, b: i - 1 });
      s = i;
    }
  }
  const merged: Block[] = [];
  for (const blk of blocks) {
    const last = merged[merged.length - 1];
    if (last) {
      if (blk.kind === last.kind || (blk.kind === 'other' && pts[blk.b][0] - pts[blk.a][0] < 60)) {
        last.b = blk.b;
        continue;
      }
    }
    merged.push({ ...blk });
  }
  const blocks2: Block[] = [];
  for (const blk of merged) {
    const last = blocks2[blocks2.length - 1];
    if (last && last.kind === blk.kind) last.b = blk.b;
    else blocks2.push({ ...blk });
  }

  // Durchgehende Liftfahrten über Mittelstationen (B1 → B2) in Einzelfahrten teilen
  const blocks3: Block[] = [];
  for (const blk of blocks2) {
    if (blk.kind === 'lift') blocks3.push(...splitLiftChain(pts, blk.a, blk.b).map(([a, b]) => ({ kind: 'lift' as SegKind, a, b })));
    else blocks3.push(blk);
  }

  const segments: Segment[] = [];
  for (const blk of blocks3) {
    let d = 0;
    let up = 0;
    let down = 0;
    for (let i = blk.a; i < blk.b; i++) {
      d += dist(ll(pts[i]), ll(pts[i + 1]));
      const dh = alt[i + 1] - alt[i];
      if (dh > 0) up += dh;
      else down -= dh;
    }
    const netUp = alt[blk.b] - alt[blk.a];
    const duration = pts[blk.b][0] - pts[blk.a][0];
    let kind = blk.kind;
    if (kind === 'lift' && (netUp < 40 || duration < 60)) kind = 'other';
    if (kind === 'run' && -netUp < 30) kind = 'other';
    let liftKey: string | undefined;
    let liftName: string | undefined;
    if (kind === 'lift') {
      const step = Math.max(1, Math.floor((blk.b - blk.a) / 12));
      const samples: LatLon[] = [];
      for (let i = blk.a; i <= blk.b; i += step) samples.push(ll(pts[i]));
      const m = matchLift(ll(pts[blk.a]), ll(pts[blk.b]), samples);
      if (m) {
        liftKey = m.key;
        liftName = liftNames?.get(m.key) ?? (liftGeo(m.key)[0]?.name || m.name);
      }
    }
    segments.push({
      kind, a: blk.a, b: blk.b, start: pts[blk.a][0], end: pts[blk.b][0], distance: d, down, up,
      maxSpeed: kind === 'lift' ? 0 : maxSpeed(pts, blk.a, blk.b), liftKey, liftName,
    });
  }

  const finalSegs: Segment[] = [];
  for (const seg of segments) {
    const last = finalSegs[finalSegs.length - 1];
    if (last && last.kind === 'other' && seg.kind === 'other') {
      last.b = seg.b;
      last.end = seg.end;
      last.distance += seg.distance;
      last.down += seg.down;
      last.up += seg.up;
      last.maxSpeed = Math.max(last.maxSpeed, seg.maxSpeed);
    } else finalSegs.push(seg);
  }

  const stats = emptyStats();
  const counts = new Map<string, { name: string; count: number }>();
  for (const seg of finalSegs) {
    stats.totalDistance += seg.distance;
    const dur = seg.end - seg.start;
    if (seg.kind === 'run') {
      stats.runs++;
      stats.distance += seg.distance;
      stats.descent += seg.down;
      stats.skiTime += dur;
      stats.maxSpeed = Math.max(stats.maxSpeed, seg.maxSpeed);
    } else if (seg.kind === 'lift') {
      stats.liftRides++;
      stats.ascent += seg.up;
      stats.liftTime += dur;
      const key = seg.liftKey ?? '?';
      const c = counts.get(key) ?? { name: seg.liftName ?? 'Unbekannter Lift', count: 0 };
      c.count++;
      counts.set(key, c);
    }
  }
  stats.totalTime = pts[n - 1][0] - pts[0][0];
  stats.topAltitude = Math.max(...alt);
  stats.avgRunSpeed = stats.skiTime > 0 ? stats.distance / stats.skiTime : 0;
  const liftCounts = [...counts.entries()].map(([key, v]) => ({ key, name: v.name, count: v.count })).sort((a, b) => b.count - a.count);
  return { segments: finalSegs, stats, liftCounts, alt };
}
