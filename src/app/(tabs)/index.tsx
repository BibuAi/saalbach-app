import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { Hud, Sparkline, TickRing } from '@/components/Charts';
import { Icon } from '@/components/Icon';
import { Bar, Card, LiveDot, Screen, Section, tap } from '@/components/ui';
import { ago, clock, dateShort, int, minutesNow, one, weekdayShort } from '@/lib/format';
import { SECTORS, SECTOR_ORDER, typicalClosing, typicalOpening, type LiveData } from '@/lib/live';
import { useNow } from '@/lib/useNow';
import { describe, type Weather } from '@/lib/weather';
import { refresh, useLiveMeta } from '@/store/live';
import { C, T, mono } from '@/theme';

export default function Today() {
  const { live, weather, loading, error } = useLiveMeta();
  const now = useNow(20_000);
  const offline = !!error && !!live;
  return (
    <Screen
      kicker={`${weekdayShort(now).toUpperCase()} ${dateShort(now).toUpperCase()} · SAALBACH HINTERGLEMM`}
      title="Heute"
      right={<LiveDot label={offline ? 'OFFLINE' : 'LIVE'} color={offline ? C.ink3 : C.red} />}
      onRefresh={refresh}
      refreshing={loading && !!live}
    >
      {live ? <Hero live={live} now={now} /> : <Card style={styles.mx}><Text style={T.small}>{error ?? 'Lade Live-Status …'}</Text></Card>}
      {live ? <Countdown live={live} now={now} /> : null}
      <Actions />
      {weather ? <WeatherCard w={weather} /> : null}
      {live && live.webcams.length ? <Webcams live={live} /> : null}
      {live ? <Sectors live={live} /> : null}
      <Text style={[T.hud, { textAlign: 'center', marginTop: 28 }]}>
        {live ? `STAND ${clock(minutesNow(new Date(live.updated)))} · ${ago(live.fetchedAt, now).toUpperCase()}` : ''}
        {'\n'}INOFFIZIELL · DATEN INTERMAPS, OPEN-METEO, © OSM
      </Text>
    </Screen>
  );
}

/* ------------------------------------------------------------ Hero */

function Hero({ live, now }: { live: LiveData; now: number }) {
  const { width } = useWindowDimensions();
  const lifts = useMemo(
    () => [...live.lifts].sort((a, b) => SECTOR_ORDER.indexOf(a.sector) - SECTOR_ORDER.indexOf(b.sector) || a.key.localeCompare(b.key, 'de', { numeric: true })),
    [live.lifts],
  );
  const open = lifts.filter((l) => l.status === 'open').length;
  const slopes = live.slopes.filter((s) => s.kind === 'piste');
  const kmOpen = slopes.filter((s) => s.status === 'open').reduce((a, s) => a + (s.length ?? 0), 0) / 1000;
  const kmAll = slopes.reduce((a, s) => a + (s.length ?? 0), 0) / 1000;
  const hutsOpen = live.huts.filter((h) => h.status === 'open').length;
  const size = Math.min(168, width * 0.42);
  const mins = minutesNow(new Date(now));
  const opening = typicalOpening(live.lifts) ?? 510;
  const running = mins >= opening - 30 && mins <= (typicalClosing(live.lifts) ?? 990);
  const colors = lifts.map((l) => (l.status === 'open' ? (running ? C.red : C.ink2) : '#E3E3E5'));
  const byDiff = (d: string) => slopes.filter((s) => s.difficulty === d && s.status === 'open').reduce((a, s) => a + (s.length ?? 0), 0);
  const easy = byDiff('easy');
  const mid = byDiff('intermediate');
  const hard = byDiff('advanced');
  const total = Math.max(1, easy + mid + hard);
  return (
    <Card style={[styles.mx, { paddingVertical: 20 }]} onPress={() => router.navigate('/status')}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TickRing size={size} colors={colors} inner={0.8} width={2.4}>
          <Text style={[T.hero, { fontSize: size * 0.34, lineHeight: size * 0.38 }]}>{open}</Text>
          <Hud>{`VON ${lifts.length} LIFTEN`}</Hud>
        </TickRing>
        <View style={{ flex: 1, marginLeft: 18, gap: 14 }}>
          <Metric label="Pisten offen" value={int(kmOpen)} unit={`/ ${int(kmAll)} km`} />
          <Metric label="Hütten offen" value={String(hutsOpen)} unit={`/ ${live.huts.length}`} />
          <Metric label="Talabfahrten" value={String(slopes.filter((s) => s.valley && s.status === 'open').length)} unit={`/ ${slopes.filter((s) => s.valley).length} offen`} />
        </View>
      </View>
      <View style={{ marginTop: 18 }}>
        <View style={styles.diffBar}>
          <View style={{ flex: easy / total, backgroundColor: C.piste.easy }} />
          <View style={{ flex: mid / total, backgroundColor: C.piste.intermediate }} />
          <View style={{ flex: hard / total, backgroundColor: C.piste.advanced }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
          <Hud>{`BLAU ${one(easy / 1000)} KM`}</Hud>
          <Hud>{`ROT ${one(mid / 1000)} KM`}</Hud>
          <Hud>{`SCHWARZ ${one(hard / 1000)} KM`}</Hud>
        </View>
      </View>
    </Card>
  );
}

function Metric({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <View>
      <Text style={[T.label, { fontSize: 10 }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 2 }}>
        <Text style={[T.num, { fontSize: 26, letterSpacing: -1 }]}>{value}</Text>
        <Text style={[T.small, { marginLeft: 4, color: C.ink3 }]}>{unit}</Text>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------ Liftschluss */

function Countdown({ live, now }: { live: LiveData; now: number }) {
  const { width } = useWindowDimensions();
  const open = typicalOpening(live.lifts) ?? 510;
  const close = typicalClosing(live.lifts) ?? 975;
  const m = minutesNow(new Date(now));
  const before = m < open;
  const after = m >= close;
  const left = before ? open - m : after ? open + 1440 - m : close - m;
  const h = Math.floor(left / 60);
  const mm = Math.floor(left % 60);
  const w = width - 32 - 36;
  const from = 7 * 60;
  const to = 18 * 60;
  const x = (v: number) => ((Math.min(to, Math.max(from, v)) - from) / (to - from)) * w;
  return (
    <Card style={[styles.mx, { marginTop: 12 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Text style={T.label}>{before || after ? 'Lifte öffnen in' : 'Liftschluss in'}</Text>
          <Text style={[T.display, { marginTop: 4 }]}>
            {h > 0 ? `${h}:${String(mm).padStart(2, '0')}` : `${mm}`}
            <Text style={[T.h3, { color: C.ink3 }]}>{h > 0 ? ' h' : ' min'}</Text>
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Hud>{before || after ? 'ERSTE FAHRT' : 'LETZTE FAHRT'}</Hud>
          <Text style={[T.num, { color: C.red }]}>{clock(before || after ? open : close)}</Text>
        </View>
      </View>
      <Svg width={w} height={30} style={{ marginTop: 14 }}>
        <Rect x={0} y={12} width={w} height={4} rx={2} fill="#ECECEE" />
        <Rect x={x(open)} y={12} width={Math.max(0, x(close) - x(open))} height={4} rx={2} fill={C.ink} />
        {!before && !after ? <Rect x={x(open)} y={12} width={Math.max(0, x(m) - x(open))} height={4} rx={2} fill={C.red} /> : null}
        {[8, 10, 12, 14, 16, 18].map((hh) => (
          <SvgText key={hh} x={Math.min(w - 8, x(hh * 60))} y={30} fontSize={9} fill={C.ink3} fontFamily={mono} textAnchor="middle">
            {hh}
          </SvgText>
        ))}
        {m >= from && m <= to ? <Line x1={x(m)} x2={x(m)} y1={4} y2={22} stroke={C.red} strokeWidth={2} /> : null}
      </Svg>
    </Card>
  );
}

/* ------------------------------------------------------------ Schnellzugriff */

function Actions() {
  const items = [
    { icon: 'house.fill', title: 'Heimweg', sub: 'schnellste Route', go: () => router.push({ pathname: '/route', params: { to: 'home' } }) },
    { icon: 'point.topleft.down.to.point.bottomright.curvepath.fill', title: 'Route', sub: 'Ziel wählen', go: () => router.push('/route') },
    { icon: 'record.circle', title: 'Tracker', sub: 'Skitag starten', go: () => router.navigate('/tracker') },
  ];
  return (
    <View style={[styles.mx, { flexDirection: 'row', gap: 10, marginTop: 12 }]}>
      {items.map((it) => (
        <Pressable
          key={it.title}
          onPress={() => {
            tap();
            it.go();
          }}
          style={({ pressed }) => [styles.action, pressed && { transform: [{ scale: 0.97 }] }]}
        >
          <View style={styles.actionIcon}>
            <Icon name={it.icon as never} size={18} color={C.red} />
          </View>
          <Text style={[T.h3, { marginTop: 12 }]}>{it.title}</Text>
          <Text style={[T.small, { fontSize: 12, color: C.ink3, marginTop: 1 }]}>{it.sub}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/* ------------------------------------------------------------ Wetter */

function WeatherCard({ w }: { w: Weather }) {
  const { width } = useWindowDimensions();
  const now = useNow(60_000);
  const next = w.mountain.hours.filter((h) => h.t >= now - 3600_000).slice(0, 24);
  const vb = describe(w.valley.current.code, w.valley.current.isDay);
  const mb = describe(w.mountain.current.code, w.mountain.current.isDay);
  return (
    <Section title="Wetter & Schnee" action="5 Tage" onAction={() => router.push('/weather')}>
      <Card style={styles.mx} onPress={() => router.push('/weather')}>
        <View style={{ flexDirection: 'row' }}>
          <Station title="Berg · 2.020 m" temp={w.mountain.current.temp} text={mb.text} symbol={mb.symbol} />
          <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: C.line, marginHorizontal: 14 }} />
          <Station title="Tal · 1.003 m" temp={w.valley.current.temp} text={vb.text} symbol={vb.symbol} />
        </View>
        <View style={{ marginTop: 16 }}>
          <Sparkline values={next.map((h) => h.temp)} width={width - 68} height={54} baseline={0} color={C.ink} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
            <Hud>JETZT</Hud>
            <Hud>BERG · 24 H · °C</Hud>
            <Hud>+24 H</Hud>
          </View>
        </View>
        <View style={styles.snowRow}>
          <Snow label="Neu 24 h" value={`${int(w.snow24)}`} unit="cm" accent={w.snow24 >= 5} />
          <Snow label="Bald 24 h" value={`${int(w.snowNext24)}`} unit="cm" accent={w.snowNext24 >= 5} />
          <Snow label="0°-Grenze" value={int(w.freezingNow)} unit="m" />
          <Snow label="Wind" value={int(w.mountain.current.wind)} unit="km/h" />
        </View>
      </Card>
    </Section>
  );
}

function Station({ title, temp, text, symbol }: { title: string; temp: number; text: string; symbol: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={T.label}>{title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8 }}>
        <Text style={[T.display, { fontSize: 36 }]}>{`${Math.round(temp)}°`}</Text>
        <Icon name={symbol as never} size={24} color={C.ink2} weight="regular" />
      </View>
      <Text style={[T.small, { color: C.ink3 }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

function Snow({ label, value, unit, accent }: { label: string; value: string; unit: string; accent?: boolean }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[T.label, { fontSize: 9, letterSpacing: 1 }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[T.num, { fontSize: 18, marginTop: 3 }, accent && { color: C.red }]}>
        {value}
        <Text style={{ fontSize: 11, color: C.ink3, fontWeight: '600' }}>{` ${unit}`}</Text>
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------ Webcams */

function Webcams({ live }: { live: LiveData }) {
  const cams = live.webcams.slice(0, 10);
  const stamp = Math.floor(useNow(600_000) / 600_000);
  return (
    <Section title="Webcams" action="Alle" onAction={() => router.push('/webcams')}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {cams.map((c) => (
          <Pressable key={c.id} onPress={() => router.push({ pathname: '/webcams', params: { id: c.id } })} style={styles.cam}>
            <Image source={{ uri: `${c.img}${c.img.includes('?') ? '&' : '?'}t=${stamp}` }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
            <View style={styles.camLabel}>
              <Text style={styles.camText} numberOfLines={1}>
                {c.name}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </Section>
  );
}

/* ------------------------------------------------------------ Sektoren */

function Sectors({ live }: { live: LiveData }) {
  const rows = SECTOR_ORDER.map((s) => {
    const ls = live.lifts.filter((l) => l.sector === s);
    return { s, name: SECTORS[s], open: ls.filter((l) => l.status === 'open').length, total: ls.length };
  }).filter((r) => r.total > 0 && r.s !== 'K');
  return (
    <Section title="Bereiche" action="Alle Lifte" onAction={() => router.navigate('/status')}>
      <Card style={styles.mx} pad={16}>
        {rows.map((r, i) => (
          <View key={r.s} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: C.line }}>
            <Text style={styles.sectorCode}>{r.s}</Text>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[T.small, { color: C.ink, fontWeight: '600' }]}>{r.name}</Text>
                <Hud color={r.open === r.total ? C.green : C.ink3}>{`${r.open}/${r.total}`}</Hud>
              </View>
              <Bar value={r.open / r.total} color={r.open === r.total ? C.ink : C.red} style={{ marginTop: 6 }} height={3} />
            </View>
          </View>
        ))}
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({
  mx: { marginHorizontal: 16 },
  diffBar: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 2 },
  action: {
    flex: 1, backgroundColor: C.card, borderRadius: 20, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line,
  },
  actionIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: C.redSoft, alignItems: 'center', justifyContent: 'center' },
  snowRow: { flexDirection: 'row', marginTop: 16, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, gap: 8 },
  cam: { width: 230, height: 150, borderRadius: 20, overflow: 'hidden', backgroundColor: '#E3E3E5' },
  camLabel: { position: 'absolute', left: 10, bottom: 10, right: 10, flexDirection: 'row' },
  camText: { backgroundColor: 'rgba(255,255,255,0.92)', color: C.ink, fontSize: 12, fontWeight: '700', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 9, overflow: 'hidden' },
  sectorCode: { width: 26, height: 26, borderRadius: 8, backgroundColor: '#F1F1F2', textAlign: 'center', lineHeight: 26, fontWeight: '800', color: C.ink, fontSize: 13, overflow: 'hidden' },
});
