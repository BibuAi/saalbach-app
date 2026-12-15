import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { bounds, toCoords, type LatLon } from '@/lib/geo';
import { C } from '@/theme';

/** Kleine, nicht interaktive Karte mit Linien. */
export function MiniMap({ lines, height = 200, marker, satellite }: { lines: { pts: LatLon[]; color: string; width?: number; dash?: boolean }[]; height?: number; marker?: LatLon; satellite?: boolean }) {
  const all = lines.flatMap((l) => l.pts).concat(marker ? [marker] : []);
  if (!all.length) return <View style={{ height }} />;
  const b = bounds(all);
  const region = {
    latitude: (b.minLat + b.maxLat) / 2,
    longitude: (b.minLon + b.maxLon) / 2,
    latitudeDelta: Math.max(0.006, (b.maxLat - b.minLat) * 1.5),
    longitudeDelta: Math.max(0.006, (b.maxLon - b.minLon) * 1.5),
  };
  return (
    <View style={{ height, overflow: 'hidden' }}>
      <MapView style={StyleSheet.absoluteFill} initialRegion={region} mapType={satellite ? 'satellite' : 'mutedStandard'} scrollEnabled={false} zoomEnabled={false} rotateEnabled={false} pitchEnabled={false} showsPointsOfInterests={false} toolbarEnabled={false}>
        {lines.map((l, i) => (
          <Polyline key={i} coordinates={toCoords(l.pts)} strokeColor={l.color} strokeWidth={l.width ?? 4} lineDashPattern={l.dash ? [4, 4] : undefined} lineCap="round" lineJoin="round" />
        ))}
        {marker ? (
          <Marker coordinate={{ latitude: marker[0], longitude: marker[1] }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={styles.pin}>
              <View style={styles.pinIn} />
            </View>
          </Marker>
        ) : null}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  pin: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.red, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pinIn: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#fff' },
});
