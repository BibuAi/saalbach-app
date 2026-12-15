import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/** Höhenlinien als dezentes Hintergrundmuster (deterministisch generiert). */
function contour(cx: number, cy: number, r: number, wobble: number, seed: number) {
  const n = 48;
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + wobble * (Math.sin(a * 3 + seed) * 0.6 + Math.sin(a * 5 + seed * 2.3) * 0.3 + Math.sin(a * 2 - seed) * 0.4);
    const x = cx + Math.cos(a) * r * k * 1.35;
    const y = cy + Math.sin(a) * r * k * 0.8;
    d += `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return d + 'Z';
}

const PATHS = (() => {
  const out: { d: string; o: number }[] = [];
  for (let i = 1; i <= 14; i++) out.push({ d: contour(330, 40, i * 17, 0.07 + i * 0.004, 1.3), o: i % 5 === 0 ? 0.9 : 0.5 });
  for (let i = 1; i <= 8; i++) out.push({ d: contour(40, 170, i * 15, 0.09, 4.1), o: 0.4 });
  return out;
})();

export const Topo = memo(function Topo({ height = 260, color = '#C9CACC' }: { height?: number; color?: string }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height }]}>
      <Svg width="100%" height={height} viewBox={`0 0 400 ${height}`} preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#F3F3F4" stopOpacity="0" />
            <Stop offset="0.75" stopColor="#F3F3F4" stopOpacity="0.4" />
            <Stop offset="1" stopColor="#F3F3F4" stopOpacity="1" />
          </LinearGradient>
        </Defs>
        {PATHS.map((p, i) => (
          <Path key={i} d={p.d} stroke={color} strokeOpacity={p.o} strokeWidth={0.8} fill="none" />
        ))}
        <Rect x="0" y="0" width="400" height={height} fill="url(#fade)" />
      </Svg>
    </View>
  );
});
