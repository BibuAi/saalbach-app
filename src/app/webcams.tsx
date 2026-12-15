import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Hud } from '@/components/Charts';
import { Icon } from '@/components/Icon';
import type { Webcam } from '@/lib/live';
import { useNow } from '@/lib/useNow';
import { useLive } from '@/store/live';
import { C, T } from '@/theme';

export default function Webcams() {
  const live = useLive();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cams = live?.webcams ?? [];
  const [open, setOpen] = useState<Webcam | null>(() => cams.find((c) => c.id === id) ?? null);
  const stamp = Math.floor(useNow(300_000) / 300_000);
  const url = (c: Webcam) => `${c.img}${c.img.includes('?') ? '&' : '?'}t=${stamp}`;
  const w = width - 32;
  return (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 40 }}>
        {cams.map((c) => (
          <Pressable key={c.id} onPress={() => setOpen(c)} style={styles.card}>
            <Image source={{ uri: url(c) }} style={{ width: w, height: w * 0.56 }} contentFit="cover" transition={250} />
            <View style={styles.label}>
              <Text style={T.h3}>{c.name}</Text>
              <Hud>LIVE ▸</Hud>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <Modal visible={!!open} animationType="fade" onRequestClose={() => setOpen(null)} supportedOrientations={['portrait', 'landscape']}>
        <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}>
          {open ? <Image source={{ uri: url(open) }} style={{ width: '100%', height: '70%' }} contentFit="contain" /> : null}
          <View style={[styles.modalTop, { top: insets.top + 10 }]}>
            <Text style={[T.h3, { color: '#fff', flex: 1 }]}>{open?.name}</Text>
            {open?.link ? (
              <Pressable onPress={() => open.link && WebBrowser.openBrowserAsync(open.link)} hitSlop={10} style={styles.modalBtn}>
                <Text style={styles.modalBtnText}>360° / Live</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => setOpen(null)} hitSlop={10} style={[styles.modalBtn, { paddingHorizontal: 10 }]}>
              <Icon name="xmark" size={14} color="#fff" weight="bold" />
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, overflow: 'hidden', backgroundColor: C.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  label: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  modalTop: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalBtn: { backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 12, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  modalBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});
