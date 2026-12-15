import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ElevationProfile, Hud } from '@/components/Charts';
import { MiniMap } from '@/components/MiniMap';
import { Button, Card, Grid, Section, Stat } from '@/components/ui';
import { analyze, type SegKind } from '@/lib/analyzer';
import { dateLong, duration, int, kmh, km, one, time, weekday } from '@/lib/format';
import type { LatLon } from '@/lib/geo';
import { useLive } from '@/store/live';
import { deleteDay, loadDayPoints, useDays } from '@/store/tracker';
import { C, T } from '@/theme';

export default function DayDetail() {
  const params = useLocalSearchParams<{ id: string }>();
  const days = useDays();
  const id = params.id === 'latest' ? (days[0]?.id ?? '') : params.id;
  const live = useLive();
  const { width } = useWindowDimensions();
  const day = days.find((d) => d.id === id);
  const points = useMemo(() => loadDayPoints(id), [id]);
  const names = useMemo(() => new Map(live?.lifts.map((l) => [l.key, `${l.code ?? ''} ${l.name}`.trim()]) ?? []), [live]);
  const a = useMemo(() => analyze(points, names), [points, names]);

  const kinds = useMemo(() => {
    const k: SegKind[] = new Array(points.length).fill('other');
    for (const s of a.segments) for (let i = s.a; i <= s.b; i++) k[i] = s.kind;
    return k;
  }, [a, points.length]);

  const lines = useMemo(() => {
    const ls: { pts: LatLon[]; color: string; width?: number; dash?: boolean }[] = [];
    for (const s of a.segments) {
      const pts: LatLon[] = [];
      const step = Math.max(1, Math.floor((s.b - s.a) / 120));
      for (let i = s.a; i <= s.b; i += step) pts.push([points[i][1], points[i][2]]);
      pts.push([points[s.b][1], points[s.b][2]]);
      ls.push(s.kind === 'run' ? { pts, color: C.red, width: 4 } : s.kind === 'lift' ? { pts, color: C.ink, width: 2.5, dash: true } : { pts, color: '#9A9B9D', width: 2 });
    }
    return ls;
  }, [a, points]);

  if (!day || points.length < 2) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={T.small}>Skitag nicht gefunden.</Text>
      </View>
    );
  }
  const s = a.stats;
  const runs = a.segments.filter((x) => x.kind === 'run');
  const remove = () => {
    const go = () => {
      deleteDay(id);
      router.back();
    };
    if (Platform.OS === 'web') return go();
    Alert.alert('Skitag löschen?', 'Das lässt sich nicht rückgängig machen.', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Löschen', style: 'destructive', onPress: go },
    ]);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 60 }}>
      <Stack.Screen options={{ title: `${weekday(day.start)}, ${dateLong(day.start)}` }} />
      <Card style={[styles.mx, { overflow: 'hidden', marginTop: 8 }]} pad={0}>
        <MiniMap lines={lines} height={300} />
        <Pressable style={styles.fly} onPress={() => router.push({ pathname: '/flyover/[id]', params: { id } })}>
          <Text style={styles.flyText}>3D-FLUG ▸</Text>
        </Pressable>
        <View style={{ padding: 18 }}>
          <Text style={T.label}>Tiefenmeter</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
            <Text style={[T.hero, { color: C.red }]}>{int(s.descent)}</Text>
            <Text style={[T.h3, { color: C.ink3, marginLeft: 6 }]}>m</Text>
          </View>
          <Hud>{`${time(day.start)} – ${time(day.end)} · ${duration(s.totalTime).toUpperCase()} AM BERG${day.demo ? ' · DEMO' : ''}`}</Hud>
        </View>
      </Card>

      <Card style={[styles.mx, { marginTop: 12 }]}>
        <Grid cols={3}>
          <Stat small label="Abfahrten" value={String(s.runs)} />
          <Stat small label="Pisten-km" value={km(s.distance)} unit="km" />
          <Stat small label="Topspeed" value={int(kmh(s.maxSpeed))} unit="km/h" accent />
          <Stat small label="Liftfahrten" value={String(s.liftRides)} />
          <Stat small label="Ø Abfahrt" value={int(kmh(s.avgRunSpeed))} unit="km/h" />
          <Stat small label="Höchster Punkt" value={int(s.topAltitude)} unit="m" />
          <Stat small label="Auf Piste" value={duration(s.skiTime)} />
          <Stat small label="Im Lift" value={duration(s.liftTime)} />
          <Stat small label="Gesamt" value={km(s.totalDistance)} unit="km" />
        </Grid>
      </Card>

      <Section title="Höhenprofil">
        <Card style={styles.mx}>
          <ElevationProfile alt={a.alt} kinds={kinds} width={width - 68} height={150} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
            <Hud>{time(day.start)}</Hud>
            <Hud color={C.red}>━ ABFAHRT</Hud>
            <Hud>┄ LIFT</Hud>
            <Hud>{time(day.end)}</Hud>
          </View>
        </Card>
      </Section>

      {runs.length ? (
        <Section title={`Abfahrten · ${runs.length}`}>
          <Card style={styles.mx} pad={0}>
            {runs.map((r, i) => {
              const best = r.maxSpeed === s.maxSpeed;
              return (
                <View key={r.a} style={[styles.run, i < runs.length - 1 && styles.line]}>
                  <Text style={styles.runNo}>{String(i + 1).padStart(2, '0')}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={T.h3}>{`${int(r.down)} Hm · ${one(r.distance / 1000)} km`}</Text>
                    <Hud>{`${time(r.start * 1000)} · ${duration(r.end - r.start).toUpperCase()} · Ø ${int(kmh(r.distance / Math.max(1, r.end - r.start)))} KM/H`}</Hud>
                  </View>
                  <Text style={[T.num, { fontSize: 17 }, best && { color: C.red }]}>
                    {int(kmh(r.maxSpeed))}
                    <Text style={{ fontSize: 10, color: C.ink3 }}> km/h</Text>
                  </Text>
                </View>
              );
            })}
          </Card>
        </Section>
      ) : null}

      {a.liftCounts.length ? (
        <Section title="Lifte">
          <Card style={styles.mx} pad={0}>
            {a.liftCounts.map((l, i) => (
              <View key={l.key} style={[styles.run, i < a.liftCounts.length - 1 && styles.line]}>
                <Text style={[T.h3, { flex: 1 }]} numberOfLines={1}>
                  {l.name}
                </Text>
                <Text style={[T.num, { fontSize: 17 }]}>{`${l.count}×`}</Text>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      <View style={[styles.mx, { marginTop: 24, gap: 10 }]}>
        <Button title="3D-Flug über den Tag" icon="play.fill" onPress={() => router.push({ pathname: '/flyover/[id]', params: { id } })} />
        <Button title="Skitag löschen" kind="secondary" onPress={remove} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  mx: { marginHorizontal: 16 },
  fly: { position: 'absolute', top: 12, right: 12, backgroundColor: C.ink, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12 },
  flyText: { color: '#fff', fontWeight: '800', fontSize: 11, letterSpacing: 1 },
  run: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  runNo: { fontWeight: '800', fontSize: 13, color: C.red, width: 22, fontVariant: ['tabular-nums'] },
});
