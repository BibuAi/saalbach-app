/* Web-Vorschau: Pistenplan als SVG (react-native-maps gibt es nur nativ). */
import { forwardRef, useImperativeHandle, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { bounds, type LatLon } from '@/lib/geo';
import { normSlope } from '@/lib/live';
import { pisteClass, resort } from '@/lib/resort';
import { C } from '@/theme';
import type { ResortMapHandle, ResortMapProps } from './ResortMap';

export type { MapSelection, ResortMapHandle, ResortMapProps } from './ResortMap';
export const DEFAULT_CAMERA = { center: { latitude: 47.384, longitude: 12.618 }, pitch: 45, heading: 0, altitude: 16000, zoom: 12 };

const ALL: LatLon[] = [...resort.lifts.flatMap((l) => l.pts), ...resort.pistes.flatMap((p) => p.pts)];

export const ResortMap = forwardRef<ResortMapHandle, ResortMapProps>(function ResortMap({ live, route, selection, layers = { pistes: true, lifts: true, huts: true } }, ref) {
  useImperativeHandle(ref, () => ({ fly: () => {}, fit: () => {}, camera: async () => null }));
  const W = 1000;
  const b = useMemo(() => bounds(route && route.length > 1 ? route : ALL.filter((p) => p[1] < 12.7)), [route]);
  const k = Math.cos((47.4 * Math.PI) / 180);
  const sx = W / ((b.maxLon - b.minLon) * k);
  const H = (b.maxLat - b.minLat) * sx;
  const x = (p: LatLon) => ((p[1] - b.minLon) * k * sx).toFixed(1);
  const y = (p: LatLon) => ((b.maxLat - p[0]) * sx).toFixed(1);
  const d = (pts: LatLon[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p)},${y(p)}`).join('');
  const st = new Map(live?.slopes.map((s) => [s.key, s.status]) ?? []);
  const ls = new Map(live?.lifts.map((l) => [l.key, l.status]) ?? []);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#F2F2EF' }]}>
      <Svg width="100%" height="100%" viewBox={`-40 -260 ${W + 80} ${H + 520}`} preserveAspectRatio="xMidYMid meet">
        <Rect x={-40} y={-260} width={W + 80} height={H + 520} fill="#F2F2EF" />
        {layers.pistes &&
          resort.pistes.map((p, i) => {
            const closed = p.ref && st.get(normSlope(p.ref)) === 'closed';
            return <Path key={i} d={d(p.pts)} stroke={closed ? '#C8C8CB' : C.piste[pisteClass(p.diff)]} strokeWidth={selection?.kind === 'piste' && selection.ref === p.ref ? 5 : 2} fill="none" strokeLinecap="round" />;
          })}
        {layers.lifts &&
          resort.lifts.map((l, i) => (
            <Path key={i} d={d(l.pts)} stroke={ls.get(l.key) === 'closed' ? '#9A9B9D' : C.ink} strokeWidth={selection?.kind === 'lift' && selection.key === l.key ? 4 : 1.6} strokeDasharray={ls.get(l.key) === 'closed' ? '3 4' : undefined} fill="none" />
          ))}
        {layers.huts && resort.huts.map((h) => <Circle key={h.key} cx={x([h.lat, h.lon])} cy={y([h.lat, h.lon])} r={4} fill={C.amber} stroke="#fff" strokeWidth={1.5} />)}
        {route && route.length > 1 ? (
          <>
            <Path d={d(route)} stroke="#fff" strokeWidth={9} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <Path d={d(route)} stroke={C.red} strokeWidth={4.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : null}
      </Svg>
    </View>
  );
});
