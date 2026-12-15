import type { LatLon } from './geo';

/* Statische Geometrie aus OpenStreetMap (tools/build_geodata.py). */
import resortJson from '@/data/resort.json';
import graphJson from '@/data/graph.json';

export interface GeoLift {
  key: string;
  name: string;
  kind: string;
  pts: LatLon[];
}

export interface GeoPiste {
  ref: string | null;
  diff: string;
  name: string | null;
  pts: LatLon[];
}

export interface GeoHut {
  key: string;
  name: string;
  lat: number;
  lon: number;
}

export interface GraphEdge {
  a: number;
  b: number;
  k: 'p' | 'l' | 'w';
  m: number;
  r?: string;
  d?: string;
  g?: LatLon[];
}

export interface Graph {
  nodes: [number, number, number][];
  edges: GraphEdge[];
  huts: Record<string, number[]>;
}

export const resort = resortJson as unknown as { source: string; lifts: GeoLift[]; pistes: GeoPiste[]; huts: GeoHut[] };
export const graph = graphJson as unknown as Graph;

const byKey = new Map<string, GeoLift[]>();
for (const l of resort.lifts) {
  const arr = byKey.get(l.key) ?? [];
  arr.push(l);
  byKey.set(l.key, arr);
}
export const liftGeo = (key: string) => byKey.get(key) ?? [];

export const hutGeo = new Map(resort.huts.map((h) => [h.key, h]));

/** Tal- und Bergstation eines Lifts (aus dem Routing-Graph, nach Höhe orientiert). */
export function liftStations(key: string): { bottom: LatLon; top: LatLon; bottomEle: number; topEle: number } | null {
  const e = graph.edges.find((x) => x.k === 'l' && x.r === key);
  if (!e) return null;
  const a = graph.nodes[e.a];
  const b = graph.nodes[e.b];
  return { bottom: [a[0], a[1]], top: [b[0], b[1]], bottomEle: a[2], topEle: b[2] };
}

export { pisteClass } from './piste';
