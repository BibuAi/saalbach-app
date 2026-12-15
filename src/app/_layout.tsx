import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, Settings } from 'react-native';
import { startLivePolling } from '@/store/live';
import { resumeIfNeeded } from '@/store/tracker';
import { C } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  useEffect(() => {
    startLivePolling();
    resumeIfNeeded().catch(() => {});
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 150);
    // Startargument `-shotRoute /map` (nur Simulator-Screenshots in CI):
    // springt ohne Deep-Link-Bestätigungsdialog direkt zu einer Route.
    const shot = Platform.OS === 'ios' ? Settings.get('shotRoute') : undefined;
    const s = typeof shot === 'string' && shot.startsWith('/') ? setTimeout(() => router.navigate(shot as never), 700) : undefined;
    return () => {
      clearTimeout(t);
      if (s) clearTimeout(s);
    };
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: C.ink,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: C.bg },
          contentStyle: { backgroundColor: C.bg },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="route" options={{ title: 'Route', presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="lift/[key]" options={{ title: '', headerTransparent: true }} />
        <Stack.Screen name="hut/[key]" options={{ title: '', headerTransparent: true }} />
        <Stack.Screen name="day/[id]" options={{ title: 'Skitag' }} />
        <Stack.Screen name="flyover/[id]" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="skiline" options={{ title: 'Skiline' }} />
        <Stack.Screen name="webcams" options={{ title: 'Webcams' }} />
        <Stack.Screen name="weather" options={{ title: 'Wetter' }} />
        <Stack.Screen name="settings" options={{ title: 'Einstellungen' }} />
      </Stack>
    </>
  );
}
