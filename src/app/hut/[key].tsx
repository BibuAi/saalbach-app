import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Hud } from '@/components/Charts';
import { Hero } from '@/components/Hero';
import { MiniMap } from '@/components/MiniMap';
import { Button, Card, Section, StatusPill } from '@/components/ui';
import { distance } from '@/lib/format';
import { fastDist } from '@/lib/geo';
import { hutGeo } from '@/lib/resort';
import { usePosition } from '@/lib/usePosition';
import { useLive } from '@/store/live';
import { getRouter } from '@/store/router';
import { C, T } from '@/theme';

export default function HutDetail() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const live = useLive();
  const pos = usePosition();
  const hut = live?.huts.find((h) => h.key === key);
  const geo = hutGeo.get(key);
  const routable = getRouter().placeNodes({ id: '', name: '', sub: '', kind: 'hut', hutKey: key }).length > 0;
  const d = geo && pos ? fastDist(pos, [geo.lat, geo.lon]) : null;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 60 }} contentInsetAdjustmentBehavior="never">
      <Hero img={hut?.img} kicker="HÜTTE · GASTRONOMIE" title={hut?.name ?? geo?.name ?? 'Hütte'}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <StatusPill status={hut?.status ?? 'unknown'} label={hut?.status === 'open' ? 'geöffnet' : hut?.status === 'closed' ? 'geschlossen' : 'unbekannt'} />
          {d != null && d < 30000 ? <Text style={[T.small, { color: C.ink2 }]}>{`${distance(d)} entfernt`}</Text> : null}
        </View>
      </Hero>
      {hut?.desc ? (
        <Card style={styles.mx}>
          <Text style={[T.body, { color: C.ink2 }]}>{hut.desc}</Text>
        </Card>
      ) : null}
      {geo ? (
        <Section title="Lage">
          <Card style={[styles.mx, { overflow: 'hidden' }]} pad={0}>
            <MiniMap lines={[]} marker={[geo.lat, geo.lon]} height={200} />
            <View style={{ padding: 14 }}>
              <Hud>{`${geo.lat.toFixed(4)}°N ${geo.lon.toFixed(4)}°E · © OSM`}</Hud>
            </View>
          </Card>
        </Section>
      ) : null}
      {routable ? (
        <View style={[styles.mx, { marginTop: 22 }]}>
          <Button title="Route zur Hütte" icon="arrow.triangle.turn.up.right.diamond.fill" onPress={() => router.push({ pathname: '/route', params: { to: `hut:${key}` } })} />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ mx: { marginHorizontal: 16 } });
