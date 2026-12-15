import { forwardRef, Fragment, memo, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline, type Camera } from 'react-native-maps';
import { toCoords, type LatLon } from '@/lib/geo';
import type { LiveData, Status } from '@/lib/live';
import { normSlope } from '@/lib/live';
import { pisteClass, resort } from '@/lib/resort';
import { C } from '@/theme';

export type MapSelection = { kind: 'lift'; key: string } | { kind: 'hut'; key: string } | { kind: 'piste'; ref: string } | null;

export interface ResortMapHandle {
  fly: (c: Partial<Camera>, ms?: number) => void;
  fit: (pts: LatLon[], pad?: number) => void;
  camera: () => Promise<Camera | null>;
}

export interface ResortMapProps {
  live: LiveData | null;
  layers?: { pistes: boolean; lifts: boolean; huts: boolean };
  satellite?: boolean;
  route?: LatLon[] | null;
  selection?: MapSelection;
  onSelect?: (s: MapSelection) => void;
  initial?: Partial<Camera>;
  bottomInset?: number;
  topInset?: number;
}

export const DEFAULT_CAMERA: Camera = { center: { latitude: 47.384, longitude: 12.618 }, pitch: 45, heading: 0, altitude: 16000, zoom: 12 };

const PISTE_COLORS: Record<string, string> = C.piste;
const FIRST_OF_KEY = new Set(resort.lifts.map((l, i) => (resort.lifts.findIndex((x) => x.key === l.key) === i ? i : -1)).filter((i) => i >= 0));

const Pistes = memo(function Pistes({ live, onSelect, selected }: { live: LiveData | null; onSelect?: ResortMapProps['onSelect']; selected?: string }) {
  const status = useMemo(() => new Map(live?.slopes.map((s) => [s.key, s.status]) ?? []), [live]);
  return (
    <>
      {resort.pistes.map((p, i) => {
        const st: Status = p.ref ? (status.get(normSlope(p.ref)) ?? 'unknown') : 'unknown';
        const closed = st === 'closed';
        const cls = pisteClass(p.diff);
        const sel = selected != null && p.ref === selected;
        return (
          <Polyline
            key={i}
            coordinates={toCoords(p.pts)}
            strokeColor={closed ? '#C8C8CB' : PISTE_COLORS[cls]}
            strokeWidth={sel ? 6 : cls === 'freeride' ? 2 : 3}
            lineDashPattern={cls === 'freeride' || closed ? [4, 5] : undefined}
            lineCap="round"
            lineJoin="round"
            tappable={!!onSelect && !!p.ref}
            onPress={() => p.ref && onSelect?.({ kind: 'piste', ref: p.ref })}
            zIndex={sel ? 5 : 1}
          />
        );
      })}
    </>
  );
});

const Lifts = memo(function Lifts({ live, onSelect, selected }: { live: LiveData | null; onSelect?: ResortMapProps['onSelect']; selected?: string }) {
  const byKey = useMemo(() => new Map(live?.lifts.map((l) => [l.key, l]) ?? []), [live]);
  return (
    <>
      {resort.lifts.map((l, i) => {
        const st = byKey.get(l.key)?.status ?? 'unknown';
        const open = st === 'open';
        const sel = selected === l.key;
        const coords = toCoords(l.pts);
        const mid = l.pts[Math.floor(l.pts.length / 2)];
        const code = byKey.get(l.key)?.code ?? (l.key.length <= 3 ? l.key : '');
        return (
          <Fragment key={`${l.key}-${i}`}>
            <Polyline coordinates={coords} strokeColor="#FFFFFF" strokeWidth={sel ? 8 : 5} zIndex={8} />
            <Polyline
              coordinates={coords}
              strokeColor={sel ? C.red : open ? C.ink : '#9A9B9D'}
              strokeWidth={sel ? 4 : 2.2}
              lineDashPattern={open ? undefined : [3, 4]}
              zIndex={9}
              tappable={!!onSelect}
              onPress={() => onSelect?.({ kind: 'lift', key: l.key })}
            />
            {code && FIRST_OF_KEY.has(i) ? (
              <Marker
                coordinate={{ latitude: mid[0], longitude: mid[1] }}
                anchor={{ x: 0.5, y: 0.5 }}
                tracksViewChanges={false}
                onPress={() => onSelect?.({ kind: 'lift', key: l.key })}
                zIndex={10}
              >
                <View style={[styles.liftTag, sel && { backgroundColor: C.red, borderColor: C.red }, !open && { opacity: 0.65 }]}>
                  <View style={[styles.liftDot, { backgroundColor: open ? C.green : C.red }, sel && { backgroundColor: '#fff' }]} />
                  <Text style={[styles.liftText, sel && { color: '#fff' }]}>{code}</Text>
                </View>
              </Marker>
            ) : null}
          </Fragment>
        );
      })}
    </>
  );
});

const Huts = memo(function Huts({ live, onSelect, selected }: { live: LiveData | null; onSelect?: ResortMapProps['onSelect']; selected?: string }) {
  const byKey = useMemo(() => new Map(live?.huts.map((h) => [h.key, h]) ?? []), [live]);
  return (
    <>
      {resort.huts.map((h) => {
        const open = byKey.get(h.key)?.status === 'open';
        const sel = selected === h.key;
        return (
          <Marker key={h.key} coordinate={{ latitude: h.lat, longitude: h.lon }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} onPress={() => onSelect?.({ kind: 'hut', key: h.key })} zIndex={7}>
            <View style={[styles.hut, sel && { backgroundColor: C.red, borderColor: C.red }]}>
              <View style={[styles.hutInner, { backgroundColor: sel ? '#fff' : open ? C.amber : '#B9BABC' }]} />
            </View>
          </Marker>
        );
      })}
    </>
  );
});

export const ResortMap = forwardRef<ResortMapHandle, ResortMapProps>(function ResortMap(
  { live, layers = { pistes: true, lifts: true, huts: true }, satellite, route, selection, onSelect, initial, bottomInset = 0, topInset = 0 },
  ref,
) {
  const map = useRef<MapView>(null);
  const lastSelect = useRef(0);
  const select = useMemo(
    () =>
      onSelect
        ? (s: MapSelection) => {
            lastSelect.current = Date.now();
            onSelect(s);
          }
        : undefined,
    [onSelect],
  );
  useImperativeHandle(ref, () => ({
    fly: (c, ms = 900) => map.current?.animateCamera(c, { duration: ms }),
    fit: (pts, pad = 60) =>
      map.current?.fitToCoordinates(toCoords(pts), { edgePadding: { top: pad + topInset, bottom: pad + bottomInset, left: pad, right: pad }, animated: true }),
    camera: async () => (map.current ? map.current.getCamera() : null),
  }));
  const routeCoords = useMemo(() => (route ? toCoords(route) : null), [route]);
  return (
    <MapView
      ref={map}
      style={StyleSheet.absoluteFill}
      initialCamera={{ ...DEFAULT_CAMERA, ...initial }}
      mapType={satellite ? 'hybridFlyover' : 'mutedStandard'}
      showsUserLocation
      showsCompass={false}
      showsScale={false}
      showsBuildings
      showsPointsOfInterests={false}
      pitchEnabled
      rotateEnabled
      toolbarEnabled={false}
      mapPadding={{ top: topInset, bottom: bottomInset, left: 0, right: 0 }}
      onPress={(e) => {
        const action = (e.nativeEvent as { action?: string }).action;
        if (action && action !== 'press') return; // Marker/Linie wurde getroffen
        if (Date.now() - lastSelect.current < 400) return;
        onSelect?.(null);
      }}
    >
      {layers.pistes ? <Pistes live={live} onSelect={select} selected={selection?.kind === 'piste' ? selection.ref : undefined} /> : null}
      {layers.lifts ? <Lifts live={live} onSelect={select} selected={selection?.kind === 'lift' ? selection.key : undefined} /> : null}
      {layers.huts ? <Huts live={live} onSelect={select} selected={selection?.kind === 'hut' ? selection.key : undefined} /> : null}
      {routeCoords ? (
        <>
          <Polyline coordinates={routeCoords} strokeColor="#FFFFFF" strokeWidth={10} zIndex={20} lineCap="round" lineJoin="round" />
          <Polyline coordinates={routeCoords} strokeColor={C.red} strokeWidth={5} zIndex={21} lineCap="round" lineJoin="round" />
          <Marker coordinate={routeCoords[routeCoords.length - 1]} anchor={{ x: 0.5, y: 0.5 }} zIndex={22} tracksViewChanges={false}>
            <View style={styles.goal}>
              <View style={styles.goalInner} />
            </View>
          </Marker>
        </>
      ) : null}
    </MapView>
  );
});

const styles = StyleSheet.create({
  liftTag: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, height: 20, borderRadius: 6,
    backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: '#CFCFD2',
  },
  liftDot: { width: 5, height: 5, borderRadius: 3 },
  liftText: { fontSize: 10, fontWeight: '800', color: C.ink, letterSpacing: -0.2 },
  hut: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#CFCFD2' },
  hutInner: { width: 6, height: 6, borderRadius: 3 },
  goal: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff' },
  goalInner: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
});
