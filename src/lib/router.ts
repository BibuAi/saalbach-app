/**
 * Routenplaner über den Pisten-/Lift-Graphen (Dijkstra, zeitabhängig):
 * geschlossene Lifte/Pisten fallen raus, Lifte, die bei Ankunft schon zu sind, ebenso.
 */
import type { LatLon } from './geo';
import { fastDist } from './geo';
import type { Lift, LiveData } from './live';
import { normSlope } from './live';
import type { Graph, GraphEdge } from './resort';
import { pisteClass } from './piste';

export interface Place {
  id: string;
  name: string;
  sub: string;
  kind: 'village' | 'hut' | 'peak';
  liftKey?: string; // Talstation (village) bzw. Bergstation (peak)
  hutKey?: string;
}

export const VILLAGES: Place[] = [
  { id: 'v-hinterglemm', name: 'Hinterglemm', sub: 'Talstation 12er KOGEL', kind: 'village', liftKey: 'B1' },
  { id: 'v-saalbach', name: 'Saalbach', sub: 'Talstation Schattberg X-press', kind: 'village', liftKey: 'A1' },
  { id: 'v-kohlmais', name: 'Saalbach Kohlmais', sub: 'Talstation Kohlmaisbahn', kind: 'village', liftKey: 'H1' },
  { id: 'v-leogang', name: 'Leogang', sub: 'Talstation Asitzbahn', kind: 'village', liftKey: 'L1' },
  { id: 'v-fieberbrunn', name: 'Fieberbrunn', sub: 'Talstation Streuböden', kind: 'village', liftKey: 'F1' },
  { id: 'v-viehhofen', name: 'Viehhofen', sub: 'Talstation Schönleitenbahn', kind: 'village', liftKey: 'I1' },
];

export const PEAKS: Place[] = [
  { id: 'p-zwoelfer', name: 'Zwölferkogel', sub: 'Bergstation 12er KOGEL II', kind: 'peak', liftKey: 'B2' },
  { id: 'p-schattberg', name: 'Schattberg', sub: 'Bergstation X-press II', kind: 'peak', liftKey: 'A2' },
  { id: 'p-westgipfel', name: 'Westgipfel', sub: 'Bergstation Westgipfelbahn', kind: 'peak', liftKey: 'A4' },
  { id: 'p-kohlmais', name: 'Kohlmaisgipfel', sub: 'Bergstation Kohlmaisbahn II', kind: 'peak', liftKey: 'H2' },
  { id: 'p-asitz', name: 'Asitz', sub: 'Bergstation Asitzkogelbahn', kind: 'peak', liftKey: 'L7' },
  { id: 'p-reckmoos', name: 'Reckmoos', sub: 'Bergstation Reckmoos Süd', kind: 'peak', liftKey: 'E4' },
  { id: 'p-hochalm', name: 'Hochalm', sub: 'Bergstation Hochalm 6er', kind: 'peak', liftKey: 'C3' },
  { id: 'p-reiterkogel', name: 'Reiterkogel', sub: 'Bergstation Reiterkogel II', kind: 'peak', liftKey: 'D1b' },
];

export interface RouteOptions {
  avoidBlack: boolean;
  startMinutes: number; // Uhrzeit (Minuten seit Mitternacht) beim Start
  ignoreHours?: boolean;
}

export type LegKind = 'lift' | 'piste' | 'walk';

export interface Leg {
  kind: LegKind;
  ref?: string;
  title: string;
  sub: string;
  cls?: ReturnType<typeof pisteClass>;
  meters: number;
  seconds: number;
  fromEle: number;
  toEle: number;
  pts: LatLon[];
  arrive: number; // Minuten seit Mitternacht am Ende des Abschnitts
  depart: number;
  closes?: number | null;
  warn?: string;
  refs?: string[];
}

export interface Route {
  legs: Leg[];
  seconds: number;
  meters: number;
  lifts: number;
  descent: number;
  ascent: number;
  arrive: number;
  warnings: string[];
  pts: LatLon[];
  relaxed?: 'slopes' | 'hours' | 'all';
}

const PISTE_SPEED: Record<string, number> = { easy: 7.5, intermediate: 8, advanced: 6.5, freeride: 5, unknown: 7 };
const LIFT_SPEED: Record<string, number> = {
  gondola: 5.5, cable_car: 8, chair_lift: 4.8, mixed_lift: 5, drag_lift: 3, 't-bar': 3, 'j-bar': 3, platter: 3, rope_tow: 1.5, magic_carpet: 0.8,
};
const LIFT_WAIT = 90; // s Anstehen + Einsteigen
const WALK_SPEED = 1.1;

class Heap {
  private a: [number, number][] = [];
  get size() {
    return this.a.length;
  }
  push(k: number, v: number) {
    const a = this.a;
    a.push([k, v]);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): [number, number] {
    const a = this.a;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

export class Router {
  private out: number[][];
  private liftEdge = new Map<string, GraphEdge>();

  constructor(private g: Graph) {
    this.out = g.nodes.map(() => []);
    g.edges.forEach((e, i) => {
      this.out[e.a].push(i);
      if (e.k === 'l' && e.r && !this.liftEdge.has(e.r)) this.liftEdge.set(e.r, e);
    });
  }

  node(i: number): LatLon {
    const n = this.g.nodes[i];
    return [n[0], n[1]];
  }

  /** Knoten im Umkreis (mit Gehdistanz). */
  nearNodes(p: LatLon, radius = 300, max = 8): { n: number; d: number }[] {
    const res: { n: number; d: number }[] = [];
    this.g.nodes.forEach((nd, i) => {
      const d = fastDist(p, [nd[0], nd[1]]);
      if (d <= radius && this.out[i].length) res.push({ n: i, d });
    });
    res.sort((x, y) => x.d - y.d);
    return res.slice(0, max);
  }

  nearest(p: LatLon): { n: number; d: number } | null {
    let best: { n: number; d: number } | null = null;
    this.g.nodes.forEach((nd, i) => {
      const d = fastDist(p, [nd[0], nd[1]]);
      if (!best || d < best.d) best = { n: i, d };
    });
    return best;
  }

  placeNodes(place: Place): number[] {
    if (place.kind === 'hut' && place.hutKey) return this.g.huts[place.hutKey] ?? [];
    if (!place.liftKey) return [];
    const e = this.liftEdge.get(place.liftKey);
    if (!e) return [];
    const at = place.kind === 'village' ? e.a : e.b;
    // Ziel = Station + umliegende Pistenknoten (Auslauf)
    return [at, ...this.nearNodes(this.node(at), place.kind === 'village' ? 220 : 120, 12).map((x) => x.n)];
  }

  placeCoord(place: Place): LatLon | null {
    const ns = this.placeNodes(place);
    return ns.length ? this.node(ns[0]) : null;
  }

  /** Route mit Live-Sperren; ohne Treffer schrittweise lockern und darauf hinweisen. */
  route(from: LatLon | Place, to: Place, live: LiveData | null, opt: RouteOptions): Route | null {
    const strict = this.search(from, to, live, opt, false);
    if (strict) return strict;
    const noSlopes = this.search(from, to, live, opt, true);
    if (noSlopes) {
      noSlopes.relaxed = 'slopes';
      noSlopes.warnings.unshift('Keine durchgehend offene Verbindung – Route enthält gesperrte Pisten.');
      return noSlopes;
    }
    const any = this.search(from, to, null, { ...opt, ignoreHours: true }, true);
    if (any) {
      any.relaxed = 'all';
      any.warnings.unshift('Heute nicht befahrbar – Route ignoriert Sperren und Betriebszeiten.');
    }
    return any;
  }

  private search(from: LatLon | Place, to: Place, live: LiveData | null, opt: RouteOptions, ignoreSlopes: boolean): Route | null {
    const g = this.g;
    const liftByKey = new Map<string, Lift>(live?.lifts.map((l) => [l.key, l]) ?? []);
    const closedSlopes = new Set(ignoreSlopes ? [] : (live?.slopes.filter((s) => s.status === 'closed').map((s) => s.key) ?? []));
    const targets = new Set(this.placeNodes(to));
    if (!targets.size) return null;

    const dist = new Float64Array(g.nodes.length).fill(Infinity);
    const prev = new Int32Array(g.nodes.length).fill(-1);
    const startWalk = new Float64Array(g.nodes.length).fill(0);
    const heap = new Heap();
    let origin: LatLon;
    if (Array.isArray(from)) {
      origin = from;
      for (const { n, d } of this.nearNodes(from, 400, 10)) {
        const c = d / WALK_SPEED;
        if (c < dist[n]) {
          dist[n] = c;
          startWalk[n] = d;
          heap.push(c, n);
        }
      }
    } else {
      const ns = this.placeNodes(from);
      if (!ns.length) return null;
      origin = this.node(ns[0]);
      dist[ns[0]] = 0;
      heap.push(0, ns[0]);
    }
    if (!heap.size) return null;

    let goal = -1;
    while (heap.size) {
      const [c, u] = heap.pop();
      if (c > dist[u]) continue;
      if (targets.has(u)) {
        goal = u;
        break;
      }
      for (const ei of this.out[u]) {
        const e = g.edges[ei];
        let w: number;
        if (e.k === 'l') {
          const lift = e.r ? liftByKey.get(e.r) : undefined;
          if (lift && lift.status === 'closed') continue;
          const speed = LIFT_SPEED[e.d ?? ''] ?? 5;
          w = LIFT_WAIT + (lift?.length ?? e.m) / speed;
          if (!opt.ignoreHours && lift) {
            const at = opt.startMinutes + c / 60;
            if (lift.closes != null && at > lift.closes) continue;
            if (lift.opens != null && at < lift.opens) w += (lift.opens - at) * 60;
          }
        } else if (e.k === 'p') {
          if (e.r && closedSlopes.has(normSlope(e.r))) continue;
          const cls = pisteClass(e.d);
          w = e.m / PISTE_SPEED[cls];
          if (opt.avoidBlack && (cls === 'advanced' || cls === 'freeride')) w *= 6;
        } else {
          const up = Math.max(0, g.nodes[e.b][2] - g.nodes[e.a][2]);
          w = 15 + e.m / WALK_SPEED + up * 8;
        }
        const nc = c + w;
        if (nc < dist[e.b]) {
          dist[e.b] = nc;
          prev[e.b] = ei;
          heap.push(nc, e.b);
        }
      }
    }
    if (goal < 0) return null;

    const path: GraphEdge[] = [];
    for (let v = goal; prev[v] >= 0; v = g.edges[prev[v]].a) path.unshift(g.edges[prev[v]]);
    const firstNode = path.length ? path[0].a : goal;
    return this.buildLegs(origin, firstNode, startWalk[firstNode], path, liftByKey, opt);
  }

  private buildLegs(origin: LatLon, first: number, walk0: number, path: GraphEdge[], lifts: Map<string, Lift>, opt: RouteOptions): Route {
    const g = this.g;
    const legs: Leg[] = [];
    let t = opt.startMinutes;
    const ele = (n: number) => g.nodes[n][2];
    const push = (leg: Omit<Leg, 'depart' | 'arrive'>) => {
      const last = legs[legs.length - 1];
      const mergeable = last && last.kind === leg.kind && (leg.kind === 'walk' || (leg.kind === 'piste' && last.ref === leg.ref && last.cls === leg.cls && !leg.ref === !last.ref));
      if (mergeable) {
        last.meters += leg.meters;
        last.seconds += leg.seconds;
        last.toEle = leg.toEle;
        last.pts = last.pts.concat(leg.pts.slice(1));
        t += leg.seconds / 60;
        last.arrive = t;
        return;
      }
      const depart = t;
      t += leg.seconds / 60;
      legs.push({ ...leg, depart, arrive: t });
    };
    if (walk0 > 25) {
      push({ kind: 'walk', title: 'Zum Einstieg', sub: '', meters: walk0, seconds: walk0 / WALK_SPEED, fromEle: ele(first), toEle: ele(first), pts: [origin, this.node(first)] });
    }
    for (const e of path) {
      const pts = e.g ?? [this.node(e.a), this.node(e.b)];
      if (e.k === 'l') {
        const lift = e.r ? lifts.get(e.r) : undefined;
        const speed = LIFT_SPEED[e.d ?? ''] ?? 5;
        const len = lift?.length ?? e.m;
        let seconds = LIFT_WAIT + len / speed;
        const at = t;
        if (!opt.ignoreHours && lift?.opens != null && at < lift.opens) seconds += (lift.opens - at) * 60;
        let warn: string | undefined;
        if (!opt.ignoreHours && lift?.closes != null && lift.closes - at < 20) warn = `Letzte Fahrt ${fmt(lift.closes)} – knapp!`;
        push({
          kind: 'lift', ref: e.r, title: lift ? `${lift.code ?? ''} ${lift.name}`.trim() : e.r ?? 'Lift', sub: lift?.type ?? liftKind(e.d),
          meters: len, seconds, fromEle: ele(e.a), toEle: ele(e.b), pts, closes: lift?.closes, warn,
        });
      } else if (e.k === 'p') {
        const cls = pisteClass(e.d);
        push({
          kind: 'piste', ref: e.r, cls, title: e.r ? `Piste ${e.r}` : 'Piste', sub: DIFF_LABEL[cls],
          meters: e.m, seconds: e.m / PISTE_SPEED[cls], fromEle: ele(e.a), toEle: ele(e.b), pts,
        });
      } else {
        const up = Math.max(0, ele(e.b) - ele(e.a));
        push({ kind: 'walk', title: 'Zu Fuß / Schieben', sub: '', meters: e.m, seconds: 15 + e.m / WALK_SPEED + up * 8, fromEle: ele(e.a), toEle: ele(e.b), pts });
      }
    }
    // Zwischen zwei Liften alles zu einer Abfahrt zusammenfassen
    const grouped: Leg[] = [];
    for (const l of legs) {
      const last = grouped[grouped.length - 1];
      if (last && l.kind !== 'lift' && last.kind !== 'lift') {
        last.meters += l.meters;
        last.seconds += l.seconds;
        last.toEle = l.toEle;
        last.pts = last.pts.concat(l.pts);
        last.arrive = l.arrive;
        if (l.ref && !last.refs!.includes(l.ref)) last.refs!.push(l.ref);
        if (l.kind === 'piste') {
          last.kind = 'piste';
          if (!last.cls || RANK[l.cls ?? 'unknown'] > RANK[last.cls]) last.cls = l.cls;
        }
      } else grouped.push({ ...l, refs: l.ref && l.kind === 'piste' ? [l.ref] : [] });
    }
    for (const l of grouped) {
      if (l.kind === 'piste') {
        const refs = l.refs ?? [];
        l.title = refs.length ? `Abfahrt ${refs.slice(0, 4).join(' → ')}${refs.length > 4 ? ' …' : ''}` : 'Abfahrt';
        l.sub = `${DIFF_LABEL[l.cls ?? 'unknown']} · ${Math.round(Math.max(0, l.fromEle - l.toEle))} Hm`;
      }
    }
    // Kurze Fußwege nicht als eigene Schritte zeigen
    const visible = grouped.filter((l) => l.kind !== 'walk' || l.meters >= 60);
    let descent = 0;
    let ascent = 0;
    for (const l of legs) {
      if (l.kind === 'lift') ascent += Math.max(0, l.toEle - l.fromEle);
      else descent += Math.max(0, l.fromEle - l.toEle);
    }
    const seconds = legs.reduce((a, l) => a + l.seconds, 0);
    return {
      legs: visible,
      seconds,
      meters: legs.reduce((a, l) => a + l.meters, 0),
      lifts: legs.filter((l) => l.kind === 'lift').length,
      descent,
      ascent,
      arrive: opt.startMinutes + seconds / 60,
      warnings: legs.filter((l) => l.warn).map((l) => `${l.title}: ${l.warn}`),
      pts: legs.flatMap((l) => l.pts),
    };
  }
}

const RANK: Record<string, number> = { easy: 0, unknown: 1, intermediate: 2, advanced: 3, freeride: 4 };

export const DIFF_LABEL: Record<string, string> = {
  easy: 'leicht · blau',
  intermediate: 'mittel · rot',
  advanced: 'schwer · schwarz',
  freeride: 'Skiroute',
  unknown: 'Piste',
};

function liftKind(k?: string) {
  switch (k) {
    case 'gondola':
      return 'Gondelbahn';
    case 'chair_lift':
      return 'Sesselbahn';
    case 'drag_lift':
    case 't-bar':
    case 'platter':
      return 'Schlepplift';
    default:
      return 'Lift';
  }
}

function fmt(m: number) {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
