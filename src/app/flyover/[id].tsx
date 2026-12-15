import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Polyline } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Hud } from '@/components/Charts';
import { Glass } from '@/components/Glass';
import { Icon } from '@/components/Icon';
import { Bar } from '@/components/ui';
import { smoothedAltitudes } from '@/lib/analyzer';
import { time, int, kmh } from '@/lib/format';
import { bearing, toCoords, type LatLon } from '@/lib/geo';
import { loadDayPoints, trackerStore } from '@/store/tracker';
import { C, T } from '@/theme';

const TICK = 140;

export default function Flyover() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = params.id === 'latest' ? (trackerStore.get().days[0]?.id ?? '') : params.id;
  const insets = useSafeAreaInsets();
  const map = useRef<MapView>(null);
  const points = useMemo(() => loadDayPoints(id), [id]);
  const alt = useMemo(() => smoothedAltitudes(points, 20), [points]);
  const line: LatLon[] = useMemo(() => {
    const step = Math.max(1, Math.floor(points.length / 1500));
    const out: LatLon[] = [];
    for (let i = 0; i < points.length; i += step) out.push([points[i][1], points[i][2]]);
    return out;
  }, [points]);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(2);
  const heading = useRef(0);

  useEffect(() => {
    if (!playing || points.length < 2) return;
    const t = setInterval(() => {
      setIdx((i) => {
        const n = Math.min(points.length - 1, i + Math.max(1, Math.round(speed * 4)));
        if (n >= points.length - 1) setPlaying(false);
        return n;
      });
    }, TICK);
    return () => clearInterval(t);
  }, [playing, speed, points.length]);

  useEffect(() => {
    if (points.length < 2) return;
    const p = points[idx];
    const ahead = points[Math.min(points.length - 1, idx + 40)];
    const target = ahead !== p ? bearing([p[1], p[2]], [ahead[1], ahead[2]]) : heading.current;
    // sanftes Drehen
    let diff = ((target - heading.current + 540) % 360) - 180;
    if (Math.abs(diff) > 25) diff = Math.sign(diff) * 25;
    heading.current = (heading.current + diff * 0.35 + 360) % 360;
    map.current?.animateCamera(
      { center: { latitude: p[1], longitude: p[2] }, heading: heading.current, pitch: 68, altitude: 650 },
      { duration: TICK + 40 },
    );
  }, [idx, points]);

  if (points.length < 2) return null;
  const p = points[idx];
  const done = line.slice(0, Math.max(2, Math.round((idx / (points.length - 1)) * line.length)));
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        mapType={Platform.OS === 'ios' ? 'satelliteFlyover' : 'satellite'}
        initialCamera={{ center: { latitude: p[1], longitude: p[2] }, heading: 0, pitch: 60, altitude: 1200, zoom: 16 }}
        showsCompass={false}
        showsPointsOfInterests={false}
        scrollEnabled={!playing}
        zoomEnabled={!playing}
        rotateEnabled={!playing}
        pitchEnabled={!playing}
      >
        <Polyline coordinates={toCoords(line)} strokeColor="rgba(255,255,255,0.55)" strokeWidth={2} />
        <Polyline coordinates={toCoords(done)} strokeColor={C.red} strokeWidth={4} lineCap="round" lineJoin="round" />
      </MapView>

      <View style={[styles.top, { top: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()}>
          <Glass style={styles.round} interactive>
            <Icon name="xmark" size={15} color={C.ink} weight="bold" />
          </Glass>
        </Pressable>
        <Glass style={styles.clock}>
          <Text style={[T.num, { fontSize: 17 }]}>{time(p[0] * 1000)}</Text>
        </Glass>
      </View>

      <View style={[styles.bottom, { bottom: insets.bottom + 12 }]}>
        <Glass style={styles.panel}>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1 }}>
              <Hud>HÖHE</Hud>
              <Text style={T.num}>{`${int(alt[idx])} m`}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Hud>TEMPO</Hud>
              <Text style={[T.num, { color: C.red }]}>{`${int(Math.max(0, kmh(p[4])))} km/h`}</Text>
            </View>
            <Pressable onPress={() => setSpeed((s) => (s >= 8 ? 1 : s * 2))} style={styles.speed}>
              <Text style={styles.speedText}>{`${speed}×`}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (idx >= points.length - 1) setIdx(0);
                setPlaying((x) => !x);
              }}
              style={styles.play}
            >
              <Icon name={playing ? 'pause.fill' : 'play.fill'} size={18} color="#fff" />
            </Pressable>
          </View>
          <Bar value={idx / (points.length - 1)} style={{ marginTop: 12 }} />
        </Glass>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  clock: { paddingHorizontal: 14, height: 42, borderRadius: 21, justifyContent: 'center' },
  bottom: { position: 'absolute', left: 12, right: 12 },
  panel: { borderRadius: 24, padding: 16 },
  speed: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', marginRight: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  speedText: { fontWeight: '800', color: C.ink },
  play: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' },
});
