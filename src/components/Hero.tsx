import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, T } from '@/theme';
import { Topo } from './Topo';

/** Bild-Kopf für Detailseiten (Lift/Hütte) – ohne Bild ein Höhenlinien-Kopf. */
export function Hero({ img, kicker, title, children }: { img?: string; kicker: string; title: string; children?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const h = insets.top + 250;
  return (
    <View style={{ height: h, backgroundColor: '#E9E9EB' }}>
      {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} /> : <Topo height={h} color="#BDBEC1" />}
      <LinearGradient colors={['rgba(243,243,244,0)', 'rgba(243,243,244,0.0)', 'rgba(243,243,244,0.92)', C.bg]} locations={[0, 0.45, 0.85, 1]} style={StyleSheet.absoluteFill} />
      <View style={styles.text}>
        <Text style={[T.hud, { color: C.ink2 }]}>{kicker}</Text>
        <Text style={[T.title, { fontSize: 32, marginTop: 2 }]} numberOfLines={2}>
          {title}
        </Text>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { position: 'absolute', left: 20, right: 20, bottom: 6 },
});
