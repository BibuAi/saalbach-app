import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Hud } from '@/components/Charts';
import { Icon } from '@/components/Icon';
import { Bar, Card, CodeBadge, Empty, Row, Screen, Segmented, StatusPill } from '@/components/ui';
import { clock, distance, int } from '@/lib/format';
import { fastDist } from '@/lib/geo';
import { SECTORS, SECTOR_ORDER, type Hut, type Lift, type Slope } from '@/lib/live';
import { hutGeo } from '@/lib/resort';
import { DIFF_LABEL } from '@/lib/router';
import { usePosition } from '@/lib/usePosition';
import { refresh, useLiveMeta } from '@/store/live';
import { C, T } from '@/theme';

type Tab = 'lifts' | 'slopes' | 'huts';

export default function Status() {
  const { live, loading } = useLiveMeta();
  const [tab, setTab] = useState<Tab>('lifts');
  const [q, setQ] = useState('');
  const pos = usePosition();
  const query = q.trim().toLowerCase();

  const lifts = live?.lifts ?? [];
  const slopes = live?.slopes ?? [];
  const huts = live?.huts ?? [];
  const count = (xs: { status: string }[]) => `${xs.filter((x) => x.status === 'open').length}/${xs.length}`;

  return (
    <Screen kicker="LIVE-STATUS · ALLE BEREICHE" title="Lifte & Pisten" onRefresh={refresh} refreshing={loading && !!live}>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        items={[
          { key: 'lifts', label: 'Lifte', count: count(lifts) },
          { key: 'slopes', label: 'Pisten', count: count(slopes) },
          { key: 'huts', label: 'Hütten', count: count(huts) },
        ]}
      />
      <View style={styles.search}>
        <Icon name="magnifyingglass" size={15} color={C.ink3} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={tab === 'lifts' ? 'Lift oder Code, z. B. B1' : tab === 'slopes' ? 'Pistennummer' : 'Hütte suchen'}
          placeholderTextColor={C.ink4}
          style={styles.input}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      </View>
      {!live ? <Empty icon="antenna.radiowaves.left.and.right" title="Kein Live-Status" text="Ziehe nach unten, um es erneut zu versuchen." /> : null}
      {tab === 'lifts' ? <LiftList lifts={lifts} q={query} /> : null}
      {tab === 'slopes' ? <SlopeList slopes={slopes} q={query} /> : null}
      {tab === 'huts' ? <HutList huts={huts} q={query} pos={pos} /> : null}
    </Screen>
  );
}

function LiftList({ lifts, q }: { lifts: Lift[]; q: string }) {
  const groups = useMemo(() => {
    const f = lifts.filter((l) => !q || l.name.toLowerCase().includes(q) || (l.code ?? '').toLowerCase().startsWith(q));
    return SECTOR_ORDER.map((s) => ({
      s,
      items: f.filter((l) => l.sector === s).sort((a, b) => a.key.localeCompare(b.key, 'de', { numeric: true })),
    })).filter((g) => g.items.length);
  }, [lifts, q]);
  return (
    <>
      {groups.map((g) => {
        const open = g.items.filter((l) => l.status === 'open').length;
        return (
          <View key={g.s} style={{ marginTop: 20 }}>
            <View style={styles.groupHead}>
              <Text style={styles.groupCode}>{g.s === 'Z' || g.s === 'K' ? '•' : g.s}</Text>
              <Text style={[T.label, { color: C.ink2, flex: 1 }]}>{SECTORS[g.s]}</Text>
              <Hud color={open === g.items.length ? C.green : C.ink3}>{`${open}/${g.items.length} OFFEN`}</Hud>
            </View>
            <Bar value={open / g.items.length} height={2} color={C.red} style={{ marginHorizontal: 22, marginBottom: 8 }} />
            <Card style={styles.mx} pad={0}>
              {g.items.map((l, i) => (
                <Row
                  key={l.id}
                  last={i === g.items.length - 1}
                  left={<CodeBadge code={l.code ?? '·'} status={l.status} />}
                  title={l.name}
                  sub={[l.type.replace('Einseilumlaufbahn', 'Gondel'), l.bottom && l.top ? `${int(l.top - l.bottom)} Hm` : null, l.length ? `${int(l.length)} m` : null].filter(Boolean).join(' · ')}
                  right={
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.state, { color: l.status === 'open' ? C.green : l.status === 'closed' ? C.red : C.ink3 }]}>{l.status === 'open' ? 'OFFEN' : l.status === 'closed' ? 'ZU' : '–'}</Text>
                      {l.closes != null && l.status === 'open' ? <Hud>{`BIS ${clock(l.closes)}`}</Hud> : null}
                    </View>
                  }
                  onPress={() => router.push({ pathname: '/lift/[key]', params: { key: l.key } })}
                />
              ))}
            </Card>
          </View>
        );
      })}
    </>
  );
}

function SlopeList({ slopes, q }: { slopes: Slope[]; q: string }) {
  const items = useMemo(
    () => slopes.filter((s) => !q || s.number.toLowerCase().startsWith(q)).sort((a, b) => a.number.localeCompare(b.number, 'de', { numeric: true })),
    [slopes, q],
  );
  const diffs: Slope['difficulty'][] = ['easy', 'intermediate', 'advanced', 'freeride'];
  return (
    <>
      {diffs.map((d) => {
        const xs = items.filter((s) => s.difficulty === d || (d === 'easy' && s.difficulty === 'unknown'));
        if (!xs.length) return null;
        const open = xs.filter((s) => s.status === 'open');
        const km = open.reduce((a, s) => a + (s.length ?? 0), 0);
        return (
          <View key={d} style={{ marginTop: 20 }}>
            <View style={styles.groupHead}>
              <View style={[styles.diffDot, { backgroundColor: C.piste[d] }]} />
              <Text style={[T.label, { color: C.ink2, flex: 1 }]}>{DIFF_LABEL[d]}</Text>
              <Hud>{`${open.length}/${xs.length} · ${distance(km)}`}</Hud>
            </View>
            <Card style={styles.mx} pad={10}>
              <View style={styles.slopeGrid}>
                {xs.map((s) => (
                  <View key={s.id} style={[styles.slope, s.status !== 'open' && { opacity: 0.45 }]}>
                    <View style={[styles.slopeNum, { backgroundColor: s.status === 'open' ? C.piste[d] : '#D8D8DB' }]}>
                      <Text style={styles.slopeNumText} numberOfLines={1}>
                        {s.number}
                      </Text>
                    </View>
                    <Text style={[T.hud, { fontSize: 9, marginTop: 4 }]}>{s.length ? `${(s.length / 1000).toFixed(1)} KM` : s.status === 'open' ? 'OFFEN' : 'ZU'}</Text>
                  </View>
                ))}
              </View>
            </Card>
          </View>
        );
      })}
    </>
  );
}

function HutList({ huts, q, pos }: { huts: Hut[]; q: string; pos: [number, number] | null }) {
  const items = useMemo(() => {
    return huts
      .filter((h) => !q || h.name.toLowerCase().includes(q))
      .map((h) => {
        const g = hutGeo.get(h.key);
        return { h, d: g && pos ? fastDist(pos, [g.lat, g.lon]) : null };
      })
      .sort((a, b) => (a.d != null && b.d != null ? a.d - b.d : a.h.status === b.h.status ? a.h.name.localeCompare(b.h.name, 'de') : a.h.status === 'open' ? -1 : 1));
  }, [huts, q, pos]);
  return (
    <Card style={[styles.mx, { marginTop: 16 }]} pad={0}>
      {items.map(({ h, d }, i) => (
        <Row
          key={h.id}
          last={i === items.length - 1}
          left={
            <View style={[styles.hutIcon, { backgroundColor: h.status === 'open' ? C.amberSoft : '#F1F1F2' }]}>
              <Icon name="fork.knife" size={15} color={h.status === 'open' ? C.amber : C.ink4} />
            </View>
          }
          title={h.name}
          sub={d != null && d < 30000 ? `${distance(d)} entfernt` : hutGeo.has(h.key) ? 'Auf der Karte' : 'Gastronomie'}
          right={<StatusPill status={h.status} />}
          onPress={() => router.push({ pathname: '/hut/[key]', params: { key: h.key } })}
        />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  mx: { marginHorizontal: 16 },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 12, height: 42, paddingHorizontal: 14,
    backgroundColor: C.card, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line,
  },
  input: { flex: 1, fontSize: 15, color: C.ink, height: 42 },
  groupHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22, marginBottom: 8, gap: 8 },
  groupCode: { fontWeight: '900', fontSize: 13, color: C.red, width: 14 },
  diffDot: { width: 10, height: 10, borderRadius: 5 },
  slopeGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  slope: { width: '20%', alignItems: 'center', paddingVertical: 8 },
  slopeNum: { minWidth: 40, height: 30, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  slopeNumText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  state: { fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  hutIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
