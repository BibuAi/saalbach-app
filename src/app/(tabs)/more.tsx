import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Card, Row, Screen, Section } from '@/components/ui';
import { C, T } from '@/theme';

function Tile({ icon, title, sub, onPress, accent }: { icon: string; title: string; sub: string; onPress: () => void; accent?: boolean }) {
  return (
    <Card style={{ flex: 1 }} pad={16} onPress={onPress}>
      <View style={[styles.tileIcon, accent && { backgroundColor: C.red }]}>
        <Icon name={icon as never} size={19} color={accent ? '#fff' : C.red} />
      </View>
      <Text style={[T.h3, { marginTop: 14 }]}>{title}</Text>
      <Text style={[T.small, { color: C.ink3, fontSize: 12, marginTop: 2 }]}>{sub}</Text>
    </Card>
  );
}

const icon = (name: string, color: string = C.ink2) => (
  <View style={styles.rowIcon}>
    <Icon name={name as never} size={15} color={color} />
  </View>
);

export default function More() {
  return (
    <Screen kicker="SKICIRCUS SAALBACH HINTERGLEMM LEOGANG FIEBERBRUNN" title="Mehr">
      <View style={styles.grid}>
        <Tile icon="person.crop.square.filled.and.at.rectangle" title="Skiline" sub="Deine Pistenstatistik" onPress={() => router.push('/skiline')} accent />
        <Tile icon="video.fill" title="Webcams" sub="17 Kameras live" onPress={() => router.push('/webcams')} />
      </View>
      <View style={[styles.grid, { marginTop: 10 }]}>
        <Tile icon="cloud.snow.fill" title="Wetter" sub="Berg & Tal, 5 Tage" onPress={() => router.push('/weather')} />
        <Tile icon="point.topleft.down.to.point.bottomright.curvepath.fill" title="Route" sub="Pisten-Navigation" onPress={() => router.push('/route')} />
      </View>

      <Section title="App">
        <Card style={styles.mx} pad={0}>
          <Row left={icon('slider.horizontal.3')} title="Einstellungen" sub="Heimatort, schwarze Pisten meiden" onPress={() => router.push('/settings')} />
          <Row left={icon('ticket.fill')} title="Skipass & Tickets" sub="saalbach.com" onPress={() => WebBrowser.openBrowserAsync('https://www.saalbach.com/de/winter/skitickets')} />
          <Row left={icon('cross.case.fill', C.red)} title="Pistenrettung / Notruf" sub="140 Bergrettung · 112 Euro-Notruf" onPress={() => Linking.openURL('tel:140')} last />
        </Card>
      </Section>

      <Section title="Daten & Herkunft">
        <Card style={styles.mx}>
          <Text style={[T.small, { lineHeight: 19 }]}>
            Pistenradar ist eine inoffizielle App und steht in keiner Verbindung zu den Bergbahnen oder zum Tourismusverband.
            {'\n\n'}Live-Status: Intermaps · Wetter: Open-Meteo · Karte & Routing: © OpenStreetMap-Mitwirkende (ODbL), Höhen: EU-DEM.
            {'\n\n'}Der Tracker speichert alles nur auf deinem Gerät.
          </Text>
          <Text style={[T.hud, { marginTop: 14 }]}>{`VERSION ${Constants.expoConfig?.version ?? '2'} · GITHUB.COM/BIBUAI/SAALBACH-APP`}</Text>
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  mx: { marginHorizontal: 16 },
  grid: { flexDirection: 'row', gap: 10, marginHorizontal: 16 },
  tileIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: C.redSoft, alignItems: 'center', justifyContent: 'center' },
  rowIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#F1F1F2', alignItems: 'center', justifyContent: 'center' },
});
