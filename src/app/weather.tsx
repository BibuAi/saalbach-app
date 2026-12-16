import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { Hud, Sparkline } from '@/components/Charts';
import { Icon } from '@/components/Icon';
import { Card, Section } from '@/components/ui';
import { int, one, time, weekdayShort } from '@/lib/format';
import { useNow } from '@/lib/useNow';
import { describe, type Weather } from '@/lib/weather';
import { useWeather } from '@/store/live';
import { C, T, mono } from '@/theme';

export default function WeatherScreen() {
  const w = useWeather();
  const { width } = useWindowDimensions();
  const now = useNow(300_000);
  if (!w) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  const hours = w.mountain.hours.filter((h) => h.t >= now - 3600_000).slice(0, 36);
  const today = new Date(now).setHours(0, 0, 0, 0);
  const days = w.mountain.days.filter((d) => d.t >= today);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 60 }}>
      <Card style={styles.mx}>
        <Ruler w={w} width={width - 68} />
      </Card>

      <Section title="Nächste 36 Stunden · Berg">
        <Card style={styles.mx}>
          <Hud>TEMPERATUR °C</Hud>
          <Sparkline values={hours.map((h) => h.temp)} width={width - 68} height={70} baseline={0} color={C.ink} />
          <Hud>NEUSCHNEE CM/H</Hud>
          {hours.some((h) => h.snow > 0.05) ? (
            <SnowBars values={hours.map((h) => h.snow)} labels={hours.map((h) => time(h.t).slice(0, 2))} width={width - 68} />
          ) : (
            <Text style={[T.small, { color: C.ink3, marginTop: 6 }]}>Kein Neuschnee in den nächsten 36 Stunden.</Text>
          )}
        </Card>
      </Section>

      <Section title="Prognose">
        <Card style={styles.mx} pad={0}>
          {days.map((d, i) => {
            const v = w.valley.days.find((x) => x.t === d.t);
            const ds = describe(d.code);
            return (
              <View key={d.t} style={[styles.day, i < days.length - 1 && styles.line]}>
                <Text style={[T.h3, { width: 58 }]} numberOfLines={1}>{i === 0 ? 'Heute' : weekdayShort(d.t)}</Text>
                <Icon name={ds.symbol as never} size={20} color={C.ink2} weight="regular" />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={[T.small, { color: C.ink }]} numberOfLines={1}>
                    {ds.text}
                  </Text>
                  <Hud>{`${one(d.sun)} H SONNE${d.snow > 0.2 ? ` · ${int(d.snow)} CM SCHNEE` : ''}`}</Hud>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={T.num}>{`${Math.round(d.max)}° / ${Math.round(d.min)}°`}</Text>
                  {v ? <Hud>{`TAL ${Math.round(v.max)}° / ${Math.round(v.min)}°`}</Hud> : null}
                </View>
              </View>
            );
          })}
        </Card>
      </Section>
      <Text style={[T.hud, { textAlign: 'center', marginTop: 20 }]}>OPEN-METEO · SCHATTBERG 2.020 M · SAALBACH 1.003 M</Text>
    </ScrollView>
  );
}

/** Höhenlineal: Tal, Berg und Nullgradgrenze auf einer Skala. */
function Ruler({ w, width }: { w: Weather; width: number }) {
  const h = 220;
  const lo = 700;
  const hi = 2400;
  const y = (m: number) => 12 + (1 - (Math.min(hi, Math.max(lo, m)) - lo) / (hi - lo)) * (h - 24);
  const ticks = [];
  for (let m = 800; m <= 2400; m += 100) {
    ticks.push(<Line key={m} x1={0} x2={m % 500 === 0 ? 18 : 10} y1={y(m)} y2={y(m)} stroke={C.ink4} strokeWidth={1} />);
    if (m % 500 === 0) ticks.push(<SvgText key={`t${m}`} x={22} y={y(m) + 3} fontSize={9} fill={C.ink3} fontFamily={mono}>{`${m}`}</SvgText>);
  }
  const fz = w.freezingNow;
  const row = (m: number, label: string, temp: number, color: string) => (
    <>
      <Line x1={56} x2={width} y1={y(m)} y2={y(m)} stroke={color} strokeWidth={1} strokeDasharray="2 3" />
      <Rect x={56} y={y(m) - 3} width={6} height={6} fill={color} />
      <SvgText x={70} y={y(m) - 6} fontSize={11} fill={C.ink} fontWeight="700">{label}</SvgText>
      <SvgText x={width} y={y(m) - 6} fontSize={20} fill={color} fontWeight="800" textAnchor="end">{`${Math.round(temp)}°`}</SvgText>
    </>
  );
  return (
    <View>
      <Text style={T.label}>Höhenlage jetzt</Text>
      <Svg width={width} height={h} style={{ marginTop: 10 }}>
        {ticks}
        {fz > lo && fz < hi ? (
          <>
            <Rect x={56} y={y(hi)} width={width - 56} height={y(fz) - y(hi)} fill="#EAF2FD" />
            <Line x1={56} x2={width} y1={y(fz)} y2={y(fz)} stroke={C.blue} strokeWidth={1.5} />
            <SvgText x={70} y={y(fz) + 14} fontSize={10} fill={C.blue} fontFamily={mono}>{`0 °C · ${int(fz)} M`}</SvgText>
          </>
        ) : null}
        {row(2020, 'Berg · Schattberg', w.mountain.current.temp, C.red)}
        {row(1003, 'Tal · Saalbach', w.valley.current.temp, C.ink)}
      </Svg>
    </View>
  );
}

function SnowBars({ values, labels, width }: { values: number[]; labels: string[]; width: number }) {
  const h = 60;
  const max = Math.max(0.5, ...values);
  const bw = width / values.length;
  return (
    <Svg width={width} height={h + 14}>
      {values.map((v, i) => (
        <Rect key={i} x={i * bw + 1} y={h - (v / max) * h} width={bw - 2} height={Math.max(1, (v / max) * h)} rx={1.5} fill={v > 0 ? C.blue : C.line} />
      ))}
      {labels.map((l, i) =>
        i % 6 === 0 ? (
          <SvgText key={i} x={i * bw} y={h + 12} fontSize={9} fill={C.ink3} fontFamily={mono}>
            {l}
          </SvgText>
        ) : null,
      )}
    </Svg>
  );
}

const styles = StyleSheet.create({
  mx: { marginHorizontal: 16 },
  day: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
