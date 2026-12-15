import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { Hud } from '@/components/Charts';
import { Hero } from '@/components/Hero';
import { MiniMap } from '@/components/MiniMap';
import { Button, Card, Grid, Section, Stat, StatusPill } from '@/components/ui';
import { clock, int, minutesNow } from '@/lib/format';
import { SECTORS } from '@/lib/live';
import { liftGeo, liftStations } from '@/lib/resort';
import { useNow } from '@/lib/useNow';
import { useLive } from '@/store/live';
import { C, T, mono } from '@/theme';

export default function LiftDetail() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const live = useLive();
  const now = useNow(30_000);
  const lift = live?.lifts.find((l) => l.key === key);
  const geo = liftGeo(key);
  const st = liftStations(key);
  const name = lift?.name ?? geo[0]?.name ?? key;
  const bottom = lift?.bottom ?? st?.bottomEle;
  const top = lift?.top ?? st?.topEle;
  const m = minutesNow(new Date(now));
  let countdown: string | null = null;
  if (lift?.status === 'open' && lift.closes != null && m < lift.closes) {
    const left = lift.closes - m;
    countdown = left >= 60 ? `${Math.floor(left / 60)} h ${Math.round(left % 60)} min` : `${Math.round(left)} min`;
  }
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 60 }} contentInsetAdjustmentBehavior="never">
      <Hero img={lift?.img} kicker={`${lift?.code ?? ''} · ${(SECTORS[lift?.sector ?? ''] ?? '').toUpperCase()}`} title={name}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <StatusPill status={lift?.status ?? 'unknown'} label={lift?.status === 'open' ? 'in Betrieb' : lift?.status === 'closed' ? 'geschlossen' : 'unbekannt'} />
          <Text style={[T.small, { color: C.ink2 }]}>{lift?.type}</Text>
        </View>
      </Hero>

      <Card style={styles.mx}>
        <Grid cols={2}>
          <Stat label="Betriebszeit" value={lift?.opens != null && lift.closes != null ? `${clock(lift.opens)}–${clock(lift.closes)}` : '—'} small />
          <Stat label={countdown ? 'Letzte Fahrt in' : 'Status'} value={countdown ?? (lift?.status === 'open' ? 'offen' : 'zu')} small accent={!!countdown} />
          <Stat label="Länge" value={lift?.length ? int(lift.length) : '—'} unit="m" small />
          <Stat label="Kapazität" value={lift?.capacity ? int(lift.capacity) : '—'} unit="P/h" small />
        </Grid>
      </Card>

      {bottom && top ? (
        <Section title="Höhenprofil">
          <Card style={styles.mx}>
            <Profile bottom={bottom} top={top} length={lift?.length ?? 1000} />
          </Card>
        </Section>
      ) : null}

      {geo.length ? (
        <Section title="Trasse">
          <Card style={[styles.mx, { overflow: 'hidden' }]} pad={0}>
            <MiniMap lines={geo.map((g) => ({ pts: g.pts, color: C.ink, width: 4 }))} height={220} marker={st?.bottom} />
            <View style={{ padding: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
              <Hud>{st ? `TAL ${st.bottom[0].toFixed(4)}°N ${st.bottom[1].toFixed(4)}°E` : ''}</Hud>
              <Hud>© OSM</Hud>
            </View>
          </Card>
        </Section>
      ) : null}

      {lift?.hours ? (
        <Section title="Info">
          <Card style={styles.mx}>
            <Text style={[T.small, { lineHeight: 19, color: C.ink2 }]}>{lift.hours}</Text>
          </Card>
        </Section>
      ) : null}

      <View style={[styles.mx, { marginTop: 22 }]}>
        <Button title="Route zur Talstation" icon="arrow.triangle.turn.up.right.diamond.fill" onPress={() => router.push({ pathname: '/route', params: { to: `lift:${key}` } })} />
      </View>
    </ScrollView>
  );
}

function Profile({ bottom, top, length }: { bottom: number; top: number; length: number }) {
  const { width } = useWindowDimensions();
  const w = width - 68;
  const h = 130;
  const rise = top - bottom;
  const horiz = Math.sqrt(Math.max(1, length * length - rise * rise));
  const grade = Math.round((rise / horiz) * 100);
  const x0 = 10;
  const x1 = w - 10;
  const y0 = h - 22;
  const y1 = 22;
  const cable = `M${x0},${y0} Q${(x0 + x1) / 2},${(y0 + y1) / 2 + 14} ${x1},${y1}`;
  return (
    <View>
      <Svg width={w} height={h}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Line key={i} x1={0} x2={w} y1={y1 + ((y0 - y1) * i) / 4} y2={y1 + ((y0 - y1) * i) / 4} stroke={C.line} strokeWidth={1} />
        ))}
        <Path d={`M0,${h} L${x0},${y0} L${x1 * 0.35},${y0 - 10} L${x1 * 0.7},${y1 + 30} L${x1},${y1} L${w},${y1 + 4} L${w},${h} Z`} fill="#EFEFF1" />
        <Path d={cable} stroke={C.ink} strokeWidth={2} fill="none" />
        <Circle cx={x0} cy={y0} r={5} fill={C.card} stroke={C.ink} strokeWidth={2} />
        <Circle cx={x1} cy={y1} r={5} fill={C.red} />
        <SvgText x={x0 + 10} y={y0 + 4} fontSize={10} fill={C.ink2} fontFamily={mono}>{`${int(bottom)} m`}</SvgText>
        <SvgText x={x1 - 10} y={y1 - 9} fontSize={10} fill={C.red} fontFamily={mono} textAnchor="end">{`${int(top)} m`}</SvgText>
      </Svg>
      <View style={{ flexDirection: 'row', marginTop: 10, gap: 24 }}>
        <Stat label="Höhenunterschied" value={int(rise)} unit="m" small accent />
        <Stat label="Ø Steigung" value={String(grade)} unit="%" small />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ mx: { marginHorizontal: 16 } });
