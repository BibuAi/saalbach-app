import { NativeTabs } from 'expo-router/native-tabs';
import { useTracker } from '@/store/tracker';
import { C } from '@/theme';

export default function TabsLayout() {
  const recording = useTracker().recording;
  return (
    <NativeTabs minimizeBehavior="onScrollDown" tintColor={C.red} iconColor={{ default: C.ink3, selected: C.red }} labelStyle={{ selected: { color: C.red } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Heute</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'mountain.2', selected: 'mountain.2.fill' }} md="landscape" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="map">
        <NativeTabs.Trigger.Label>Karte</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} md="map" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="status">
        <NativeTabs.Trigger.Label>Lifte</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'cablecar', selected: 'cablecar.fill' }} md="gondola_lift" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="tracker">
        <NativeTabs.Trigger.Label>Tracker</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'figure.skiing.downhill', selected: 'figure.skiing.downhill' }} md="downhill_skiing" />
        {recording ? <NativeTabs.Trigger.Badge>●</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="more">
        <NativeTabs.Trigger.Label>Mehr</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'square.grid.2x2', selected: 'square.grid.2x2.fill' }} md="apps" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
