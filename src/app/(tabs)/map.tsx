import * as Location from 'expo-location';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Hud } from '@/components/Charts';
import { Glass } from '@/components/Glass';
import { Icon } from '@/components/Icon';
import { DEFAULT_CAMERA, ResortMap, type MapSelection, type ResortMapHandle } from '@/components/ResortMap';
import { CodeBadge, StatusPill, tap } from '@/components/ui';
import { clock, distance, duration, int } from '@/lib/format';
import { inResort } from '@/lib/geo';
import { hutGeo, liftGeo, pisteClass, resort } from '@/lib/resort';
import { DIFF_LABEL } from '@/lib/router';
import { useLive } from '@/store/live';
import { setActiveRoute, useActiveRoute } from '@/store/router';
import { settingsStore, useSettings } from '@/store/settings';
import { C, T } from '@/theme';

export default function MapScreen() {
  const live = useLive();
  const insets = useSafeAreaInsets();
  const map = useRef<ResortMapHandle>(null);
  const { route, to, version } = useActiveRoute();
  const { mapLayer } = useSettings();
  const [layers, setLayers] = useState({ pistes: true, lifts: true, huts: true });
  const [sel, setSel] = useState<MapSelection>(null);
  const [flat, setFlat] = useState(false);
  const bottom = insets.bottom + 64;

  useEffect(() => {
    if (route && route.pts.length > 1) setTimeout(() => map.current?.fit(route.pts, 70), 350);
  }, [version, route]);

  const toggle = (k: keyof typeof layers) => setLayers((l) => ({ ...l, [k]: !l[k] }));

  const locate = async () => {
    tap();
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const p: [number, number] = [pos.coords.latitude, pos.coords.longitude];
    if (!inResort(p)) {
      map.current?.fly(DEFAULT_CAMERA);
      return;
    }
    map.current?.fly({ center: { latitude: p[0], longitude: p[1] }, altitude: 2500, pitch: 55 });
  };

  const tilt = () => {
    tap();
    setFlat((f) => {
      map.current?.fly({ pitch: f ? 60 : 0 });
      return !f;
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#EEF0EE' }}>
      <ResortMap ref={map} live={live} layers={layers} satellite={mapLayer === 'satellite'} route={route?.pts} selection={sel} onSelect={setSel} bottomInset={bottom} topInset={insets.top + 60} />

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Glass style={styles.chips} interactive>
          <Layer label="Pisten" on={layers.pistes} color={C.piste.intermediate} onPress={() => toggle('pistes')} />
          <Layer label="Lifte" on={layers.lifts} color={C.ink} onPress={() => toggle('lifts')} />
          <Layer label="Hütten" on={layers.huts} color={C.amber} onPress={() => toggle('huts')} />
        </Glass>
        <View style={{ gap: 8 }}>
          <MapButton icon="location.fill" onPress={locate} />
          <MapButton icon={flat ? 'view.3d' : 'view.2d'} onPress={tilt} />
          <MapButton
            icon={mapLayer === 'satellite' ? 'map' : 'globe.europe.africa.fill'}
            onPress={() => settingsStore.set({ mapLayer: mapLayer === 'satellite' ? 'standard' : 'satellite' })}
          />
          <MapButton icon="arrow.down.right.and.arrow.up.left" onPress={() => map.current?.fly(DEFAULT_CAMERA, 1200)} />
        </View>
      </View>

      {route && to ? (
        <View style={[styles.routeBar, { top: insets.top + 64 }]}>
          <Glass style={styles.routeInner}>
            <View style={styles.routeIcon}>
              <Icon name="flag.checkered" size={15} color="#fff" />
            </View>
            <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/route', params: { to: to.id } })}>
              <Text style={T.h3} numberOfLines={1}>{`${to.name} · ${duration(route.seconds)}`}</Text>
              <Hud>{`ANKUNFT ${clock(route.arrive)} · ${route.lifts} LIFTE · ${distance(route.meters)}`}</Hud>
            </Pressable>
            <Pressable hitSlop={12} onPress={() => setActiveRoute(null, null, null)}>
              <Icon name="xmark.circle.fill" size={22} color={C.ink3} />
            </Pressable>
          </Glass>
        </View>
      ) : null}

      {sel ? (
        <View style={[styles.sheet, { bottom: bottom + 8 }]}>
          <Selection sel={sel} />
        </View>
      ) : null}
    </View>
  );
}

function Layer({ label, on, color, onPress }: { label: string; on: boolean; color: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={[styles.layer, on && { backgroundColor: '#fff' }]}
    >
      <View style={[styles.layerDot, { backgroundColor: on ? color : 'transparent', borderColor: color }]} />
      <Text style={[styles.layerText, !on && { color: C.ink3 }]}>{label}</Text>
    </Pressable>
  );
}

function MapButton({ icon, onPress }: { icon: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      <Glass style={styles.mapBtn} interactive>
        <Icon name={icon as never} size={17} color={C.ink} />
      </Glass>
    </Pressable>
  );
}

function Selection({ sel }: { sel: NonNullable<MapSelection> }) {
  const live = useLive();
  const content = useMemo(() => {
    if (sel.kind === 'lift') {
      const l = live?.lifts.find((x) => x.key === sel.key);
      const geo = liftGeo(sel.key)[0];
      return {
        badge: <CodeBadge code={l?.code ?? sel.key.slice(0, 3)} status={l?.status} size={46} />,
        title: l?.name ?? geo?.name ?? sel.key,
        sub: [l?.type, l?.opens != null && l?.closes != null ? `${clock(l.opens)}–${clock(l.closes)}` : null].filter(Boolean).join(' · '),
        stats: l ? [l.length ? `${int(l.length)} m` : null, l.bottom && l.top ? `${int(l.bottom)} → ${int(l.top)} m` : null, l.capacity ? `${int(l.capacity)} P/h` : null].filter(Boolean).join('   ') : '',
        status: l?.status ?? 'unknown',
        detail: () => router.push({ pathname: '/lift/[key]', params: { key: sel.key } }),
        routeTo: `lift:${sel.key}`,
      };
    }
    if (sel.kind === 'hut') {
      const h = live?.huts.find((x) => x.key === sel.key);
      const g = hutGeo.get(sel.key);
      return {
        badge: h?.img ? <Image source={{ uri: h.img }} style={{ width: 46, height: 46, borderRadius: 12 }} /> : <CodeBadge code="🍽" size={46} />,
        title: h?.name ?? g?.name ?? 'Hütte',
        sub: 'Gastronomie',
        stats: '',
        status: h?.status ?? 'unknown',
        detail: () => router.push({ pathname: '/hut/[key]', params: { key: sel.key } }),
        routeTo: `hut:${sel.key}`,
      };
    }
    const s = live?.slopes.find((x) => x.key === sel.ref.toLowerCase().replace(/^0+/, ''));
    const g = resort.pistes.find((p) => p.ref === sel.ref);
    const cls = s ? (s.difficulty === 'freeride' ? 'freeride' : s.difficulty) : pisteClass(g?.diff);
    return {
      badge: (
        <View style={[styles.pisteBadge, { backgroundColor: C.piste[cls as keyof typeof C.piste] ?? C.ink3 }]}>
          <Text style={styles.pisteNum}>{sel.ref}</Text>
        </View>
      ),
      title: `Piste ${sel.ref}`,
      sub: DIFF_LABEL[cls] + (s?.valley ? ' · Talabfahrt' : ''),
      stats: s?.length ? `${distance(s.length)}` : '',
      status: s?.status ?? 'unknown',
      detail: null,
      routeTo: null,
    };
  }, [sel, live]);

  return (
    <Glass style={styles.sheetInner}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {content.badge}
        <View style={{ flex: 1 }}>
          <Text style={T.h2} numberOfLines={1}>
            {content.title}
          </Text>
          <Text style={[T.small, { color: C.ink3, marginTop: 1 }]} numberOfLines={1}>
            {content.sub}
          </Text>
        </View>
        <StatusPill status={content.status} />
      </View>
      {content.stats ? <Text style={[T.hud, { marginTop: 10, color: C.ink2 }]}>{content.stats}</Text> : null}
      {content.detail || content.routeTo ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          {content.detail ? (
            <Pressable style={[styles.sheetBtn, { backgroundColor: '#fff' }]} onPress={content.detail}>
              <Text style={[styles.sheetBtnText, { color: C.ink }]}>Details</Text>
            </Pressable>
          ) : null}
          {content.routeTo ? (
            <Pressable style={[styles.sheetBtn, { backgroundColor: C.ink }]} onPress={() => router.push({ pathname: '/route', params: { to: content.routeTo! } })}>
              <Icon name="arrow.triangle.turn.up.right.diamond.fill" size={14} color={C.red} />
              <Text style={styles.sheetBtnText}>Route hierher</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Glass>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  chips: { flexDirection: 'row', borderRadius: 22, padding: 4, gap: 2 },
  layer: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18 },
  layerDot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  layerText: { fontSize: 13, fontWeight: '700', color: C.ink },
  mapBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  routeBar: { position: 'absolute', left: 12, right: 68 },
  routeInner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 20 },
  routeIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' },
  sheet: { position: 'absolute', left: 12, right: 12 },
  sheetInner: { borderRadius: 26, padding: 16 },
  sheetBtn: { flex: 1, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  sheetBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  pisteBadge: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  pisteNum: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
