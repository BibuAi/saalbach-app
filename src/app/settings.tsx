import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Card, Row, Section } from '@/components/ui';
import { VILLAGES } from '@/lib/router';
import { settingsStore, useSettings } from '@/store/settings';
import { C, T } from '@/theme';

export default function Settings() {
  const s = useSettings();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 60 }}>
      <Section title="Heimweg-Ziel" style={{ marginTop: 8 }}>
        <Card style={styles.mx} pad={0}>
          {VILLAGES.map((v, i) => (
            <Row
              key={v.id}
              title={v.name}
              sub={v.sub}
              last={i === VILLAGES.length - 1}
              onPress={() => settingsStore.set({ home: v.id })}
              right={s.home === v.id ? <Icon name="checkmark" size={15} color={C.red} weight="bold" /> : null}
            />
          ))}
        </Card>
      </Section>
      <Section title="Route">
        <Card style={styles.mx}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={T.h3}>Schwarze Pisten meiden</Text>
              <Text style={[T.small, { color: C.ink3, marginTop: 2 }]}>Auch Skirouten werden nur im Notfall genommen.</Text>
            </View>
            <Switch value={s.avoidBlack} onValueChange={(v) => settingsStore.set({ avoidBlack: v })} trackColor={{ true: C.red, false: '#DDDDE0' }} />
          </View>
        </Card>
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({ mx: { marginHorizontal: 16 } });
