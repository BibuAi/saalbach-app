import { memo } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { LatLon } from '@/lib/geo';
import { C, mono } from '@/theme';

/* ------------------------------------------------------------ Tick-Ring */

/** Ring aus Strichen – ein Strich pro Element (z. B. pro Lift), farbig nach Zustand. */
export const TickRing = memo(function TickRing({
  size, colors, inner = 0.78, gap = 0, children, startAngle = -90, sweep = 360, width = 2.2,
}: {
  size: number;
  colors: string[];
  inner?: number;
  gap?: number;
  children?: React.ReactNode;
  startAngle?: number;
  sweep?: number;
  width?: number;
}) {
  const r = size / 2;
  const n = colors.length;
  const ticks = colors.map((col, i) => {
    const a = ((startAngle + (sweep * (i + 0.5)) / (sweep === 360 ? n : n)) * Math.PI) / 180;
    const r1 = r * inner;
    const r2 = r - 1 - gap;
    return (
      <Line key={i} x1={r + Math.cos(a) * r1} y1={r + Math.sin(a) * r1} x2={r + Math.cos(a) * r2} y2={r + Math.sin(a) * r2} stroke={col} strokeWidth={width} strokeLinecap="round" />
    );
  });
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        {ticks}
        <Circle cx={r} cy={r} r={r * inner - 8} stroke={C.line} strokeWidth={1} fill="none" strokeDasharray="1 4" />
      </Svg>
      {children}
    </View>
  );
});

/* ------------------------------------------------------------ Tacho */

export const SpeedGauge = memo(function SpeedGauge({ size, value, max = 100, peak, children }: { size: number; value: number; max?: number; peak?: number; children?: React.ReactNode }) {
  const r = size / 2;
  const n = 51;
  const start = 135;
  const sweep = 270;
  const ticks = [];
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    const a = ((start + sweep * f) * Math.PI) / 180;
    const major = i % 10 === 0;
    const r1 = r * (major ? 0.74 : 0.8);
    const r2 = r - 2;
    const on = value > 0 && f * max <= value;
    ticks.push(
      <Line key={i} x1={r + Math.cos(a) * r1} y1={r + Math.sin(a) * r1} x2={r + Math.cos(a) * r2} y2={r + Math.sin(a) * r2}
        stroke={on ? C.red : major ? C.ink3 : C.lineStrong} strokeWidth={major ? 2.4 : 1.6} strokeLinecap="round" />,
    );
    if (major) {
      const rl = r * 0.62;
      ticks.push(
        <SvgText key={`t${i}`} x={r + Math.cos(a) * rl} y={r + Math.sin(a) * rl + 3.5} fontSize={9} fill={C.ink3} textAnchor="middle" fontFamily={mono}>
          {Math.round(f * max)}
        </SvgText>,
      );
    }
  }
  let peakMark = null;
  if (peak != null && peak > 0) {
    const a = ((start + sweep * Math.min(1, peak / max)) * Math.PI) / 180;
    peakMark = <Circle cx={r + Math.cos(a) * (r - 2)} cy={r + Math.sin(a) * (r - 2)} r={4} fill={C.card} stroke={C.red} strokeWidth={2} />;
  }
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        {ticks}
        {peakMark}
      </Svg>
      {children}
    </View>
  );
});

/* ------------------------------------------------------------ Sparkline */

export function Sparkline({ values, width, height, color = C.red, fill = true, baseline, markers }: { values: number[]; width: number; height: number; color?: string; fill?: boolean; baseline?: number; markers?: number[] }) {
  if (values.length < 2) return <View style={{ width, height }} />;
  const min = Math.min(...values, baseline ?? Infinity);
  const max = Math.max(...values, baseline ?? -Infinity);
  const span = max - min || 1;
  const x = (i: number) => (i / (values.length - 1)) * width;
  const y = (v: number) => height - 4 - ((v - min) / span) * (height - 8);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="sf" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity="0.18" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      {baseline != null ? <Line x1={0} x2={width} y1={y(baseline)} y2={y(baseline)} stroke={C.ink4} strokeDasharray="2 3" strokeWidth={1} /> : null}
      {fill ? <Path d={`${d}L${width},${height}L0,${height}Z`} fill="url(#sf)" /> : null}
      <Path d={d} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      {markers?.map((i) => <Circle key={i} cx={x(i)} cy={y(values[i])} r={3.5} fill={C.card} stroke={color} strokeWidth={2} />)}
    </Svg>
  );
}

/* ------------------------------------------------------------ Höhenprofil */

export function ElevationProfile({ alt, kinds, width, height }: { alt: number[]; kinds: ('run' | 'lift' | 'other')[]; width: number; height: number }) {
  if (alt.length < 2) return <View style={{ width, height }} />;
  const step = Math.max(1, Math.floor(alt.length / 300));
  const idx: number[] = [];
  for (let i = 0; i < alt.length; i += step) idx.push(i);
  if (idx[idx.length - 1] !== alt.length - 1) idx.push(alt.length - 1);
  const min = Math.min(...alt);
  const max = Math.max(...alt);
  const span = max - min || 1;
  const pad = 14;
  const x = (k: number) => (k / (idx.length - 1)) * width;
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const line = idx.map((i, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(alt[i]).toFixed(1)}`).join('');
  // Abfahrten als rote Abschnitte
  const runs: string[] = [];
  let cur = '';
  idx.forEach((i, k) => {
    if (kinds[i] === 'run') cur += `${cur ? 'L' : 'M'}${x(k).toFixed(1)},${y(alt[i]).toFixed(1)}`;
    else if (cur) {
      runs.push(cur);
      cur = '';
    }
  });
  if (cur) runs.push(cur);
  const grid = [0, 0.5, 1].map((f) => min + span * f);
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="ef" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={C.ink} stopOpacity="0.08" />
          <Stop offset="1" stopColor={C.ink} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      {grid.map((v, i) => (
        <G key={i}>
          <Line x1={0} x2={width} y1={y(v)} y2={y(v)} stroke={C.line} strokeWidth={1} />
          <SvgText x={width - 2} y={y(v) - 3} fontSize={9} fill={C.ink3} textAnchor="end" fontFamily={mono}>
            {`${Math.round(v)} m`}
          </SvgText>
        </G>
      ))}
      <Path d={`${line}L${width},${height}L0,${height}Z`} fill="url(#ef)" />
      <Path d={line} stroke={C.ink2} strokeWidth={1.4} fill="none" strokeDasharray="3 3" />
      {runs.map((d, i) => (
        <Path key={i} d={d} stroke={C.red} strokeWidth={2.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      ))}
    </Svg>
  );
}

/* ------------------------------------------------------------ Track-Silhouette */

export const TrackShape = memo(function TrackShape({ pts, width, height, color = C.red, grid = true }: { pts: LatLon[]; width: number; height: number; color?: string; grid?: boolean }) {
  if (pts.length < 2) return <View style={{ width, height }} />;
  let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
  for (const [la, lo] of pts) {
    minLat = Math.min(minLat, la);
    maxLat = Math.max(maxLat, la);
    minLon = Math.min(minLon, lo);
    maxLon = Math.max(maxLon, lo);
  }
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const w = (maxLon - minLon) * k || 1e-6;
  const h = maxLat - minLat || 1e-6;
  const s = Math.min((width - 16) / w, (height - 16) / h);
  const ox = (width - w * s) / 2;
  const oy = (height - h * s) / 2;
  const d = pts.map(([la, lo], i) => `${i ? 'L' : 'M'}${(ox + (lo - minLon) * k * s).toFixed(1)},${(oy + (maxLat - la) * s).toFixed(1)}`).join('');
  const lines = [];
  if (grid) {
    for (let gx = 0; gx <= width; gx += 16) lines.push(<Line key={`x${gx}`} x1={gx} x2={gx} y1={0} y2={height} stroke={C.line} strokeWidth={0.6} />);
    for (let gy = 0; gy <= height; gy += 16) lines.push(<Line key={`y${gy}`} x1={0} x2={width} y1={gy} y2={gy} stroke={C.line} strokeWidth={0.6} />);
  }
  const [la0, lo0] = pts[0];
  const [la1, lo1] = pts[pts.length - 1];
  return (
    <Svg width={width} height={height}>
      <Rect x={0} y={0} width={width} height={height} fill="#FAFAFA" />
      {lines}
      <Path d={d} stroke={color} strokeWidth={1.8} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={ox + (lo0 - minLon) * k * s} cy={oy + (maxLat - la0) * s} r={3} fill={C.ink} />
      <Circle cx={ox + (lo1 - minLon) * k * s} cy={oy + (maxLat - la1) * s} r={3} fill={C.card} stroke={color} strokeWidth={1.6} />
    </Svg>
  );
});

/* ------------------------------------------------------------ Säulen */

export function Bars({ values, labels, width, height, highlight }: { values: number[]; labels?: string[]; width: number; height: number; highlight?: number }) {
  const max = Math.max(1, ...values);
  const n = values.length;
  const bw = Math.min(22, (width - (n - 1) * 6) / Math.max(1, n));
  const gap = n > 1 ? (width - bw * n) / (n - 1) : 0;
  const lh = labels ? 14 : 0;
  return (
    <Svg width={width} height={height}>
      {values.map((v, i) => {
        const h = Math.max(2, (v / max) * (height - lh - 4));
        const xx = i * (bw + gap);
        return (
          <G key={i}>
            <Rect x={xx} y={height - lh - h} width={bw} height={h} rx={3} fill={i === highlight ? C.red : C.ink} opacity={i === highlight ? 1 : 0.85} />
            {labels ? (
              <SvgText x={xx + bw / 2} y={height - 2} fontSize={9} fill={C.ink3} textAnchor="middle" fontFamily={mono}>
                {labels[i]}
              </SvgText>
            ) : null}
          </G>
        );
      })}
    </Svg>
  );
}

/** Kleiner HUD-Text (Monospace). */
export function Hud({ children, color = C.ink3, size = 10 }: { children: React.ReactNode; color?: string; size?: number }) {
  return <Text style={{ fontFamily: mono, fontSize: size, color, letterSpacing: 0.5 }}>{children}</Text>;
}
