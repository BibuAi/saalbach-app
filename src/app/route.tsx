import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Hud } from '@/components/Charts';
import { Icon } from '@/components/Icon';
import { Button, Card, Chip, Empty, tap } from '@/components/ui';
import { clock, distance, duration, int, minutesNow } from '@/lib/format';
import { inResort, type LatLon } from '@/lib/geo';
import { typicalClosing, typicalOpening, type LiveData } from '@/lib/live';
import { PEAKS, VILLAGES, type Leg, type Place } from '@/lib/router';
import { usePosition } from '@/lib/usePosition';
import { useLive } from '@/store/live';
import { getRouter, setActiveRoute } from '@/store/router';
import { settingsStore, useSettings } from '@/store/settings';
import { C, T } from '@/theme';

function resolve(id: string | undefined, live: LiveData | null, home: string): Place | null {
  if (!id) return null;
  if (id === 'home') return VILLAGES.find((v) => v.id === home) ?? VILLAGES[0];
  if (id.startsWith('hut:')) {
    const key = id.slice(4);
    const h = live?.huts.find((x) => x.key === key);
    return { id, name: h?.name ?? 'Hütte', sub: 'Hütte', kind: 'hut', hutKey: key };
  }
  if (id.startsWith('lift:')) {
    const key = id.slice(5);
    const l = live?.lifts.find((x) => x.key === key);
    return { id, name: l ? `${l.code ?? ''} ${l.name}`.trim() : key, sub: 'Talstation', kind: 'village', liftKey: key };
  }
  return [...VILLAGES, ...PEAKS].find((p) => p.id === id) ?? null;
}

export default function RouteScreen() {
  const params = useLocalSearchParams<{ to?: string; from?: string }>();
  const insets = useSafeAreaInsets();
  const live = useLive();
  const settings = useSettings();
  const pos = usePosition(true);
  const here = pos && inResort(pos) ? pos : null;
  const [toId, setToId] = useState<string | undefined>(params.to);
  const [fromId, setFromId] = useState<string | undefined>(params.from);
  const [picking, setPicking] = useState<'from' | 'to' | null>(params.to ? null : 'to');

  const to = resolve(toId, live, settings.home);
  const effectiveFrom = fromId ?? (here ? 'me' : 'p-zwoelfer');
  const from: Place | LatLon | null = effectiveFrom === 'me' ? here : resolve(effectiveFrom, live, settings.home);
  const fromLabel = effectiveFrom === 'me' ? 'Mein Standort' : (from as Place | null)?.name ?? '—';

  const result = useMemo(() => {
    if (!to || !from) return null;
    // Außerhalb der Betriebszeit nicht bis morgen früh „warten“, sondern ab Betriebsbeginn planen.
    const now = minutesNow();
    const opening = typicalOpening(live?.lifts ?? []) ?? 510;
    const closing = typicalClosing(live?.lifts ?? []) ?? 990;
    const offHours = now < opening - 15 || now > closing;
    const r = getRouter().route(from, to, live, { avoidBlack: settings.avoidBlack, startMinutes: offHours ? opening : now });
    return r ? { ...r, plannedFrom: offHours ? opening : null } : null;
  }, [to, from, live, settings.avoidBlack]);

  const show = () => {
    if (!result || !to) return;
    setActiveRoute(result, to, fromLabel);
    router.dismissAll();
    router.navigate('/map');
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={[styles.head, { paddingTop: 14 }]}>
        <View style={styles.grabber} />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={T.hud}>PISTEN-NAVIGATION · LIVE-SPERREN</Text>
            <Text style={[T.title, { marginTop: 2 }]}>Route</Text>
          </View>
          <Pressable onPress={() => router.back()} hitSlop={12} style={styles.close}>
            <Icon name="xmark" size={14} color={C.ink} weight="bold" />
          </Pressable>
        </View>

        <Card style={{ marginTop: 14 }} pad={0}>
          <Endpoint kind="from" label={fromLabel} sub={effectiveFrom === 'me' ? 'GPS' : !here && !fromId ? 'Kein GPS im Skigebiet – Beispielstart' : (from as Place | null)?.sub ?? ''} active={picking === 'from'} onPress={() => setPicking(picking === 'from' ? null : 'from')} />
          <View style={styles.endLine} />
          <Endpoint kind="to" label={to?.name ?? 'Ziel wählen'} sub={to?.sub ?? 'Ort, Gipfel oder Hütte'} active={picking === 'to'} onPress={() => setPicking(picking === 'to' ? null : 'to')} />
        </Card>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }} showsVerticalScrollIndicator={false}>
        {picking ? (
          <Picker
            mode={picking}
            live={live}
            canUseMe={!!here}
            onPick={(id) => {
              tap();
              if (picking === 'from') setFromId(id);
              else setToId(id);
              setPicking(null);
            }}
          />
        ) : (
          <>
            <View style={styles.options}>
              <Text style={[T.small, { flex: 1, color: C.ink }]}>Schwarze Pisten & Skirouten meiden</Text>
              <Switch value={settings.avoidBlack} onValueChange={(v) => settingsStore.set({ avoidBlack: v })} trackColor={{ true: C.red, false: '#DDDDE0' }} />
            </View>
            {to && from && !result ? <Empty icon="exclamationmark.triangle" title="Keine Route gefunden" text="Für dieses Ziel gibt es im Pistennetz keine Verbindung." /> : null}
            {result ? (
              <>
                <Card style={styles.mx}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={T.label}>Fahrzeit</Text>
                      <Text style={[T.display, { fontSize: 46 }]}>{duration(result.seconds).replace(' min', '')}<Text style={[T.h3, { color: C.ink3 }]}>{result.seconds < 3600 ? ' min' : ''}</Text></Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Hud>ANKUNFT</Hud>
                      <Text style={[T.num, { color: C.red, fontSize: 26 }]}>{clock(result.arrive)}</Text>
                    </View>
                  </View>
                  <View style={styles.metaRow}>
                    <Meta icon="cablecar.fill" text={`${result.lifts} ${result.lifts === 1 ? 'Lift' : 'Lifte'}`} />
                    <Meta icon="arrow.down.right" text={`${int(result.descent)} Hm`} />
                    <Meta icon="ruler" text={distance(result.meters)} />
                  </View>
                  {result.plannedFrom != null ? (
                    <View style={[styles.warn, { backgroundColor: C.bg }]}>
                      <Icon name="moon.fill" size={13} color={C.ink3} />
                      <Text style={[T.small, { flex: 1, color: C.ink2 }]}>Lifte gerade geschlossen – geplant ab Betriebsbeginn {clock(result.plannedFrom)}</Text>
                    </View>
                  ) : null}
                  {result.warnings.map((w) => (
                    <View key={w} style={styles.warn}>
                      <Icon name="exclamationmark.triangle.fill" size={13} color={C.amber} />
                      <Text style={[T.small, { flex: 1, color: '#7A5200' }]}>{w}</Text>
                    </View>
                  ))}
                </Card>
                <Card style={[styles.mx, { marginTop: 12 }]} pad={16}>
                  {result.legs.map((l, i) => (
                    <Step key={i} leg={l} last={i === result.legs.length - 1} />
                  ))}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 2 }}>
                    <Text style={[styles.stepTime, { color: C.red }]}>{clock(result.arrive)}</Text>
                    <View style={[styles.node, { backgroundColor: C.red }]}>
                      <Icon name="flag.checkered" size={11} color="#fff" />
                    </View>
                    <Text style={T.h3}>{to?.name}</Text>
                  </View>
                </Card>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {result && !picking ? (
        <View style={[styles.cta, { paddingBottom: insets.bottom + 12 }]}>
          <Button title="Auf der Karte zeigen" icon="map.fill" onPress={show} />
        </View>
      ) : null}
    </View>
  );
}

function Endpoint({ kind, label, sub, active, onPress }: { kind: 'from' | 'to'; label: string; sub: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.endpoint, active && { backgroundColor: '#F7F7F8' }]}>
      <View style={[styles.endDot, kind === 'to' && { backgroundColor: C.red, borderColor: C.red }]} />
      <View style={{ flex: 1 }}>
        <Text style={[T.label, { fontSize: 9 }]}>{kind === 'from' ? 'Start' : 'Ziel'}</Text>
        <Text style={[T.h3, { marginTop: 1 }]} numberOfLines={1}>
          {label}
        </Text>
        {sub ? <Text style={[T.small, { fontSize: 12, color: C.ink3 }]}>{sub}</Text> : null}
      </View>
      <Icon name={active ? 'chevron.up' : 'chevron.down'} size={12} color={C.ink3} />
    </Pressable>
  );
}

function Picker({ mode, live, canUseMe, onPick }: { mode: 'from' | 'to'; live: LiveData | null; canUseMe: boolean; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'orte' | 'gipfel' | 'huetten'>('orte');
  const huts = (live?.huts ?? []).filter((h) => getRouter().placeNodes({ id: '', name: '', sub: '', kind: 'hut', hutKey: h.key }).length > 0);
  const list =
    tab === 'orte' ? VILLAGES.map((v) => ({ id: v.id, name: v.name, sub: v.sub, open: null as boolean | null })) :
    tab === 'gipfel' ? PEAKS.map((v) => ({ id: v.id, name: v.name, sub: v.sub, open: null as boolean | null })) :
    huts.filter((h) => !q || h.name.toLowerCase().includes(q.toLowerCase())).map((h) => ({ id: `hut:${h.key}`, name: h.name, sub: h.status === 'open' ? 'geöffnet' : 'geschlossen', open: h.status === 'open' }));
  return (
    <View style={{ marginTop: 4 }}>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, flexWrap: 'wrap' }}>
        {mode === 'from' && canUseMe ? <Chip label="Mein Standort" icon="location.fill" onPress={() => onPick('me')} /> : null}
        <Chip label="Orte" active={tab === 'orte'} onPress={() => setTab('orte')} />
        <Chip label="Gipfel" active={tab === 'gipfel'} onPress={() => setTab('gipfel')} />
        {mode === 'to' ? <Chip label="Hütten" active={tab === 'huetten'} onPress={() => setTab('huetten')} /> : null}
      </View>
      {tab === 'huetten' ? (
        <TextInput value={q} onChangeText={setQ} placeholder="Hütte suchen" placeholderTextColor={C.ink4} style={styles.search} />
      ) : null}
      <View style={styles.pickGrid}>
        {list.map((p) => (
          <Pressable key={p.id} onPress={() => onPick(p.id)} style={({ pressed }) => [styles.pick, pressed && { transform: [{ scale: 0.97 }] }]}>
            <View style={[styles.pickIcon, p.open === false && { backgroundColor: '#F1F1F2' }]}>
              <Icon name={(tab === 'orte' ? 'house.fill' : tab === 'gipfel' ? 'mountain.2.fill' : 'fork.knife') as never} size={14} color={p.open === false ? C.ink4 : C.red} />
            </View>
            <Text style={[T.h3, { marginTop: 10, fontSize: 15 }]} numberOfLines={1}>
              {p.name}
            </Text>
            <Text style={[T.small, { fontSize: 11, color: C.ink3, marginTop: 1 }]} numberOfLines={1}>
              {p.sub}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Meta({ icon, text }: { icon: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Icon name={icon as never} size={12} color={C.ink3} />
      <Text style={[T.small, { fontWeight: '700', color: C.ink2 }]}>{text}</Text>
    </View>
  );
}

function Step({ leg, last }: { leg: Leg; last: boolean }) {
  const color = leg.kind === 'lift' ? C.ink : leg.kind === 'walk' ? C.ink4 : C.piste[leg.cls ?? 'unknown'];
  return (
    <View style={{ flexDirection: 'row', gap: 12, minHeight: 64 }}>
      <Text style={styles.stepTime}>{clock(leg.depart)}</Text>
      <View style={{ alignItems: 'center', width: 22 }}>
        <View style={[styles.node, leg.kind === 'lift' ? { backgroundColor: C.ink, borderRadius: 6 } : { backgroundColor: '#fff', borderColor: color, borderWidth: 3 }]}>
          {leg.kind === 'lift' ? <Icon name="cablecar.fill" size={11} color="#fff" /> : null}
        </View>
        <View style={[styles.rail, { backgroundColor: color, opacity: leg.kind === 'walk' ? 0.4 : last ? 0.6 : 1 }, leg.kind === 'lift' && { width: 2 }]} />
      </View>
      <View style={{ flex: 1, paddingBottom: 16 }}>
        <Text style={T.h3} numberOfLines={2}>
          {leg.title}
        </Text>
        <Text style={[T.small, { color: C.ink3, marginTop: 1 }]}>{leg.sub || (leg.kind === 'walk' ? 'kurzer Fußweg' : '')}</Text>
        <Hud>{`${duration(leg.seconds).toUpperCase()} · ${distance(leg.meters).toUpperCase()} · ${int(leg.fromEle)} → ${int(leg.toEle)} M`}</Hud>
        {leg.warn ? <Text style={[T.small, { color: C.amber, marginTop: 4, fontWeight: '700' }]}>{leg.warn}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 16, paddingBottom: 10, backgroundColor: C.bg },
  grabber: { alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: '#D4D4D7', marginBottom: 12 },
  close: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#E8E8EA', alignItems: 'center', justifyContent: 'center' },
  mx: { marginHorizontal: 16 },
  endpoint: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  endDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, borderColor: C.ink, backgroundColor: '#fff' },
  endLine: { position: 'absolute', left: 21.5, top: 44, height: 34, width: 1, backgroundColor: C.lineStrong },
  options: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginVertical: 12, paddingHorizontal: 16, height: 52, backgroundColor: C.card, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  metaRow: { flexDirection: 'row', gap: 18, marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  warn: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: C.amberSoft, padding: 10, borderRadius: 12, marginTop: 10 },
  stepTime: { width: 40, fontSize: 12, fontWeight: '700', color: C.ink2, fontVariant: ['tabular-nums'], marginTop: 2 },
  node: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rail: { flex: 1, width: 4, borderRadius: 2, marginVertical: 3 },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: 'rgba(243,243,244,0.96)' },
  pickGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, marginTop: 12 },
  pick: { width: '46%', margin: '2%', backgroundColor: C.card, borderRadius: 18, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  pickIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: C.redSoft, alignItems: 'center', justifyContent: 'center' },
  search: { marginHorizontal: 16, marginTop: 12, height: 42, paddingHorizontal: 14, backgroundColor: C.card, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, fontSize: 15, color: C.ink },
});
