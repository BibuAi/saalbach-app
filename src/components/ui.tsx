import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import {
  Animated, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Status } from '@/lib/live';
import { C, R, T, mono, shadow } from '@/theme';
import { Icon } from './Icon';
import { Topo } from './Topo';

export const tap = () => {
  if (Platform.OS === 'ios') Haptics.selectionAsync().catch(() => {});
};

/* ------------------------------------------------------------------ Screen */

export function Screen({
  title, kicker, right, children, onRefresh, refreshing = false, topo = true, contentStyle,
}: {
  title: string;
  kicker?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  topo?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={[{ paddingTop: insets.top + 8, paddingBottom: 120 }, contentStyle]}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.red} /> : undefined}
    >
      {topo && <Topo height={insets.top + 220} />}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          {kicker ? <Text style={T.hud}>{kicker}</Text> : null}
          <Text style={[T.title, { fontSize: 34, marginTop: 2 }]}>{title}</Text>
        </View>
        {right}
      </View>
      {children}
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ Bausteine */

export function Card({ children, style, onPress, pad = 18 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; pad?: number }) {
  const body = <View style={[styles.card, { padding: pad }, style]}>{children}</View>;
  if (!onPress) return body;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }], opacity: pressed ? 0.92 : 1 })}
    >
      {body}
    </Pressable>
  );
}

export function Section({ title, action, onAction, children, style }: { title: string; action?: string; onAction?: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: 26 }, style]}>
      <View style={styles.sectionHead}>
        <View style={styles.sectionTick} />
        <Text style={[T.label, { color: C.ink2, flex: 1 }]}>{title}</Text>
        {action ? (
          <Pressable onPress={onAction} hitSlop={10}>
            <Text style={[T.label, { color: C.red }]}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export function Label({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[T.label, style]}>{children}</Text>;
}

export function Stat({ label, value, unit, accent, small, style }: { label: string; value: string; unit?: string; accent?: boolean; small?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text style={[T.label, { fontSize: 10 }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 4 }}>
        <Text style={[small ? T.num : { ...T.num, fontSize: 28, letterSpacing: -1 }, accent && { color: C.red }]}>{value}</Text>
        {unit ? <Text style={[T.small, { marginLeft: 3, color: C.ink3, fontWeight: '600' }]}>{unit}</Text> : null}
      </View>
    </View>
  );
}

export function Grid({ children, cols = 3, gap = 18 }: { children: React.ReactNode; cols?: number; gap?: number }) {
  const items = Array.isArray(children) ? children.filter(Boolean) : [children];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: gap }}>
      {items.map((c, i) => (
        <View key={i} style={{ width: `${100 / cols}%` }}>
          {c}
        </View>
      ))}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: 14 }, style]} />;
}

export const statusColor = (s: Status) => (s === 'open' ? C.green : s === 'closed' ? C.red : C.ink4);
export const statusText = (s: Status) => (s === 'open' ? 'offen' : s === 'closed' ? 'zu' : '–');

export function StatusPill({ status, label }: { status: Status; label?: string }) {
  const bg = status === 'open' ? C.greenSoft : status === 'closed' ? C.redSoft : '#EFEFF0';
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <View style={[styles.dot, { backgroundColor: statusColor(status) }]} />
      <Text style={[styles.pillText, { color: statusColor(status) }]}>{label ?? statusText(status)}</Text>
    </View>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: string }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={[styles.chip, active && { backgroundColor: C.ink, borderColor: C.ink }]}
    >
      {icon ? <Icon name={icon as never} size={13} color={active ? '#fff' : C.ink2} /> : null}
      <Text style={[styles.chipText, active && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

export function Segmented<K extends string>({ items, value, onChange }: { items: { key: K; label: string; count?: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={styles.seg}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable
            key={it.key}
            onPress={() => {
              tap();
              onChange(it.key);
            }}
            style={[styles.segItem, on && styles.segOn]}
          >
            <Text style={[styles.segText, on && { color: C.ink }]}>{it.label}</Text>
            {it.count ? <Text style={[styles.segCount, on && { color: C.red }]}>{it.count}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Button({ title, onPress, kind = 'primary', icon, style, disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'red'; icon?: string; style?: StyleProp<ViewStyle>; disabled?: boolean }) {
  const bg = kind === 'primary' ? C.ink : kind === 'red' ? C.red : C.card;
  const fg = kind === 'secondary' ? C.ink : '#fff';
  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        if (Platform.OS === 'ios') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        kind === 'secondary' && { borderWidth: StyleSheet.hairlineWidth, borderColor: C.lineStrong },
        style,
      ]}
    >
      {icon ? <Icon name={icon as never} size={16} color={kind === 'primary' ? C.red : fg} weight="bold" /> : null}
      <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Bar({ value, color = C.red, track = '#ECECEE', height = 4, style }: { value: number; color?: string; track?: string; height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }, style]}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height, backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

/** Lift-Code als kantige Plakette (B1, A12 …). */
export function CodeBadge({ code, status, size = 40 }: { code: string; status?: Status; size?: number }) {
  return (
    <View style={[styles.badge, { width: size, height: size }]}>
      <Text style={[styles.badgeText, { fontSize: code.length > 3 ? 11 : size * 0.36 }]} numberOfLines={1}>
        {code}
      </Text>
      {status ? <View style={[styles.badgeNotch, { backgroundColor: statusColor(status) }]} /> : null}
    </View>
  );
}

export function Row({ left, title, sub, right, onPress, last }: { left?: React.ReactNode; title: string; sub?: string; right?: React.ReactNode; onPress?: () => void; last?: boolean }) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && { backgroundColor: '#F7F7F8' }]}
    >
      {left}
      <View style={{ flex: 1, marginLeft: left ? 12 : 0 }}>
        <Text style={T.h3} numberOfLines={1}>
          {title}
        </Text>
        {sub ? (
          <Text style={[T.small, { marginTop: 2, color: C.ink3 }]} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      {right}
      {onPress ? <Icon name="chevron.right" size={12} color={C.ink4} /> : null}
    </Pressable>
  );
}

/** Pulsierender roter Punkt + Text, z. B. "LIVE". */
export function LiveDot({ label = 'LIVE', color = C.red }: { label?: string; color?: string }) {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1600, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <View style={styles.live}>
      <View style={{ width: 8, height: 8, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          style={{
            position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: color,
            opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
            transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }],
          }}
        />
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      </View>
      <Text style={[styles.liveText, { color }]}>{label}</Text>
    </View>
  );
}

export function Empty({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 24 }}>
      <View style={styles.emptyIcon}>
        <Icon name={icon as never} size={22} color={C.ink3} />
      </View>
      <Text style={[T.h3, { marginTop: 12 }]}>{title}</Text>
      <Text style={[T.small, { textAlign: 'center', marginTop: 4, color: C.ink3 }]}>{text}</Text>
    </View>
  );
}

export const hudStyle: TextStyle = { fontFamily: mono, fontSize: 10, color: C.ink3, letterSpacing: 0.5 };

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
  card: { backgroundColor: C.card, borderRadius: R.l, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, ...shadow },
  sectionHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22, marginBottom: 10 },
  sectionTick: { width: 10, height: 2, backgroundColor: C.red, marginRight: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, height: 24, borderRadius: 12, gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 12, fontWeight: '700' },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: 17,
    backgroundColor: C.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.lineStrong,
  },
  chipText: { fontSize: 14, fontWeight: '600', color: C.ink },
  seg: { flexDirection: 'row', backgroundColor: '#E8E8EA', borderRadius: 14, padding: 3, marginHorizontal: 16 },
  segItem: { flex: 1, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  segOn: { backgroundColor: C.card, ...shadow, shadowOpacity: 0.08 },
  segText: { fontSize: 14, fontWeight: '700', color: C.ink3 },
  segCount: { fontFamily: mono, fontSize: 11, color: C.ink4 },
  button: { height: 54, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 20 },
  buttonText: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  badge: { borderRadius: 12, backgroundColor: '#F1F1F2', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badgeText: { fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  badgeNotch: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, gap: 10 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  live: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: C.card, paddingHorizontal: 10, height: 26, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  liveText: { fontFamily: mono, fontSize: 10.5, fontWeight: '700', letterSpacing: 1 },
  emptyIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#EDEDEF', alignItems: 'center', justifyContent: 'center' },
});
