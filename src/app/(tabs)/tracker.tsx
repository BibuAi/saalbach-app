import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Bars, Hud, SpeedGauge, TrackShape } from '@/components/Charts';
import { Icon } from '@/components/Icon';
import { Button, Card, Empty, Grid, Screen, Section, Stat, tap } from '@/components/ui';
import { makeDemoTrack } from '@/lib/demo';
import { useNow } from '@/lib/useNow';
import { dateShort, int, kmh, km, one, seasonLabel, seasonStart, stopwatch, time, weekdayShort } from '@/lib/format';
import { getRouter } from '@/store/router';
import { isExpoGo, saveDay, startTracking, stopTracking, trackerStore, useTracker, type DaySummary } from '@/store/tracker';
import { C, T } from '@/theme';

export default function Tracker() {
  const st = useTracker();
  const { demo: demoParam } = useLocalSearchParams<{ demo?: string }>();
  // Deep-Link pistenradar://tracker?demo=1 (Screenshots/Test): Demo-Tag anlegen, falls noch keiner existiert
  useEffect(() => {
    if (demoParam === '1' && !trackerStore.get().days.length) {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      saveDay(makeDemoTrack(getRouter(), d), true);
    }
  }, [demoParam]);

  const season = useMemo(() => {
    const from = seasonStart();
    const ds = st.days.filter((d) => d.start >= from);
    return {
      days: ds,
      descent: ds.reduce((a, d) => a + d.stats.descent, 0),
      distance: ds.reduce((a, d) => a + d.stats.distance, 0),
      runs: ds.reduce((a, d) => a + d.stats.runs, 0),
      top: ds.reduce((a, d) => Math.max(a, d.stats.maxSpeed), 0),
    };
  }, [st.days]);

  const stop = () => {
    const run = async () => {
      const day = await stopTracking();
      if (day) router.push({ pathname: '/day/[id]', params: { id: day.id } });
    };
    if (Platform.OS === 'web') return run();
    Alert.alert('Aufzeichnung beenden?', 'Dein Skitag wird gespeichert und ausgewertet.', [
      { text: 'Weiter aufzeichnen', style: 'cancel' },
      { text: 'Beenden', style: 'destructive', onPress: run },
    ]);
  };

  const demo = () => {
    tap();
    const d = new Date();
    d.setDate(d.getDate() - 1 - st.days.filter((x) => x.demo).length);
    const day = saveDay(makeDemoTrack(getRouter(), d), true);
    router.push({ pathname: '/day/[id]', params: { id: day.id } });
  };

  return (
    <Screen kicker={st.recording ? '● AUFZEICHNUNG LÄUFT' : `SAISON ${seasonLabel()}`} title="Tracker">
      <Live />
      <View style={{ marginHorizontal: 16, marginTop: 12 }}>
        {st.recording ? (
          <Button title="Skitag beenden" icon="stop.fill" onPress={stop} kind="primary" />
        ) : (
          <Button title="Skitag starten" icon="record.circle" onPress={() => startTracking()} />
        )}
        {st.error ? <Text style={[T.small, { color: C.red, marginTop: 8, textAlign: 'center' }]}>{st.error}</Text> : null}
        {st.recording && !st.background ? (
          <Text style={[T.hud, { textAlign: 'center', marginTop: 10 }]}>
            {isExpoGo ? 'EXPO GO: APP OFFEN LASSEN – HINTERGRUND NUR IN DER INSTALLIERTEN APP' : 'NUR IM VORDERGRUND – STANDORT „IMMER“ ERLAUBEN FÜR HINTERGRUND'}
          </Text>
        ) : null}
      </View>

      <Section title={`Saison ${seasonLabel()}`}>
        <Card style={styles.mx}>
          <Grid cols={2}>
            <Stat label="Skitage" value={String(season.days.length)} />
            <Stat label="Tiefenmeter" value={int(season.descent)} unit="m" accent />
            <Stat label="Pistenkilometer" value={km(season.distance)} unit="km" />
            <Stat label="Topspeed" value={int(kmh(season.top))} unit="km/h" />
          </Grid>
          {season.days.length > 1 ? <SeasonBars days={season.days} /> : null}
        </Card>
      </Section>

      <Section title="Skitage" action={st.days.length ? undefined : undefined}>
        {st.days.length === 0 ? (
          <Card style={styles.mx}>
            <Empty icon="figure.skiing.downhill" title="Noch keine Skitage" text="Starte die Aufzeichnung am Lift – Abfahrten, Liftfahrten und Höhenmeter werden automatisch erkannt." />
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {st.days.map((d) => (
              <DayCard key={d.id} day={d} />
            ))}
          </View>
        )}
        <Pressable onPress={demo} style={{ alignSelf: 'center', marginTop: 16, padding: 8 }}>
          <Text style={[T.hud, { color: C.ink3 }]}>+ DEMO-SKITAG ERZEUGEN</Text>
        </Pressable>
      </Section>
    </Screen>
  );
}

function Live() {
  const st = useTracker();
  const { width } = useWindowDimensions();
  const now = useNow(st.recording ? 1000 : 60_000);
  const speed = st.last && st.last[4] > 0 ? kmh(st.last[4]) : 0;
  const elapsed = st.startedAt ? (now - st.startedAt) / 1000 : 0;
  const size = Math.min(250, width - 120);
  const s = st.stats;
  return (
    <Card style={styles.mx}>
      <View style={{ alignItems: 'center', paddingTop: 4 }}>
        <SpeedGauge size={size} value={st.recording ? speed : 0} max={100} peak={st.recording ? kmh(s.maxSpeed) : undefined}>
          <Text style={[T.hero, { fontSize: 64, color: st.recording ? C.ink : C.ink4 }]}>{st.recording ? int(speed) : '0'}</Text>
          <Hud>KM/H</Hud>
          <View style={styles.clock}>
            <Text style={[T.num, { fontSize: 17 }]}>{stopwatch(elapsed)}</Text>
          </View>
        </SpeedGauge>
      </View>
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: 16 }} />
      <Grid cols={3}>
        <Stat small label="Abfahrten" value={String(s.runs)} />
        <Stat small label="Tiefenmeter" value={int(s.descent)} unit="m" accent />
        <Stat small label="Distanz" value={km(s.distance)} unit="km" />
        <Stat small label="Topspeed" value={int(kmh(s.maxSpeed))} unit="km/h" />
        <Stat small label="Höhe" value={st.last ? int(st.last[3]) : '—'} unit="m" />
        <Stat small label="Liftfahrten" value={String(s.liftRides)} />
      </Grid>
    </Card>
  );
}

function SeasonBars({ days }: { days: DaySummary[] }) {
  const { width } = useWindowDimensions();
  const ds = [...days].sort((a, b) => a.start - b.start).slice(-14);
  const best = ds.reduce((bi, d, i) => (d.stats.descent > ds[bi].stats.descent ? i : bi), 0);
  return (
    <View style={{ marginTop: 18 }}>
      <Hud>TIEFENMETER PRO TAG</Hud>
      <View style={{ marginTop: 8 }}>
        <Bars values={ds.map((d) => d.stats.descent)} labels={ds.map((d) => String(new Date(d.start).getDate()))} width={width - 68} height={80} highlight={best} />
      </View>
    </View>
  );
}

function DayCard({ day }: { day: DaySummary }) {
  return (
    <Card style={styles.mx} pad={14} onPress={() => router.push({ pathname: '/day/[id]', params: { id: day.id } })}>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <View style={styles.shape}>
          <TrackShape pts={day.preview} width={86} height={86} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={T.h3}>{`${weekdayShort(day.start)}, ${dateShort(day.start)}`}</Text>
            {day.demo ? <Text style={styles.demo}>DEMO</Text> : null}
          </View>
          <Hud>{`${time(day.start)}–${time(day.end)} · ${day.stats.runs} ABFAHRTEN`}</Hud>
          <View style={{ flexDirection: 'row', marginTop: 10, gap: 16 }}>
            <Mini value={int(day.stats.descent)} unit="Hm" accent />
            <Mini value={one(day.stats.distance / 1000)} unit="km" />
            <Mini value={int(kmh(day.stats.maxSpeed))} unit="km/h" />
          </View>
        </View>
        <Icon name="chevron.right" size={12} color={C.ink4} />
      </View>
    </Card>
  );
}

function Mini({ value, unit, accent }: { value: string; unit: string; accent?: boolean }) {
  return (
    <Text style={[T.num, { fontSize: 18 }, accent && { color: C.red }]}>
      {value}
      <Text style={{ fontSize: 11, color: C.ink3, fontWeight: '600' }}>{` ${unit}`}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  mx: { marginHorizontal: 16 },
  clock: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10, backgroundColor: '#F1F1F2' },
  shape: { width: 86, height: 86, borderRadius: 16, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  demo: { fontSize: 9, fontWeight: '800', color: C.ink3, backgroundColor: '#EFEFF0', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, overflow: 'hidden', letterSpacing: 1 },
});
