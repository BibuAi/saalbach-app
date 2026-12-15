/** Synthetischer Skitag über echte Lifte und Pisten (für Test/Vorschau ohne Skigebiet). */
import type { TrackPoint } from './analyzer';
import { resample, type LatLon } from './geo';
import { PEAKS, VILLAGES, type Place, type Router } from './router';

const find = (id: string): Place => [...VILLAGES, ...PEAKS].find((p) => p.id === id)!;

export function makeDemoTrack(router: Router, day = new Date()): TrackPoint[] {
  const plan = ['v-hinterglemm', 'p-zwoelfer', 'p-hochalm', 'p-reiterkogel', 'p-schattberg', 'p-westgipfel', 'v-hinterglemm'];
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 4, 0).getTime() / 1000;
  let t = start;
  const pts: TrackPoint[] = [];
  let seed = 1;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < plan.length - 1; i++) {
    const r = router.route(find(plan[i]), find(plan[i + 1]), null, { avoidBlack: true, startMinutes: 600, ignoreHours: true });
    if (!r) continue;
    for (const leg of r.legs) {
      const line: LatLon[] = resample(leg.pts, leg.kind === 'lift' ? 12 : 9);
      if (line.length < 2) continue;
      const n = line.length;
      if (leg.kind === 'lift') {
        t += 60 + rnd() * 120; // Anstehen
        const speed = leg.sub.includes('Sessel') ? 4.6 : 5.2;
        for (let k = 0; k < n; k++) {
          const f = k / (n - 1);
          pts.push([t, line[k][0], line[k][1], leg.fromEle + (leg.toEle - leg.fromEle) * f + (rnd() - 0.5) * 2, speed, 5]);
          t += 12 / speed;
        }
        t += 40;
      } else {
        let phase = rnd() * 6;
        for (let k = 0; k < n; k++) {
          const f = k / (n - 1);
          phase += 0.32;
          const off = 0.00012 * Math.sin(phase);
          const speed = leg.kind === 'walk' ? 1.2 : 9 + 6 * Math.sin(k / 23 + i) + rnd() * 4 + (k % 97 === 50 ? 8 : 0);
          pts.push([t, line[k][0] + off * 0.5, line[k][1] + off, leg.fromEle + (leg.toEle - leg.fromEle) * f + (rnd() - 0.5) * 3, Math.max(0.5, speed), 4]);
          t += 9 / Math.max(1, speed);
        }
        t += 20 + rnd() * 60;
      }
    }
    if (i === 2) t += 55 * 60; // Mittag auf der Hütte
  }
  return pts.map((p) => [Math.round(p[0] * 10) / 10, p[1], p[2], p[3], p[4], p[5]] as TrackPoint);
}
