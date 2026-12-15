import { Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView as RNWebView, type WebViewProps } from 'react-native-webview';
import { Icon } from '@/components/Icon';
import { C, T } from '@/theme';

// Typen von react-native-webview passen noch nicht zu React 19.3 – schlanker Cast
type WebViewHandle = { reload: () => void };
const WebView = RNWebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<WebViewHandle> }>;

const URL = 'https://app.skiline.cc/de/pages/myskiline';
const APP_STORE = 'https://apps.apple.com/at/app/skiline/id406479148';

/**
 * Skiline bietet keine offene API – Login und Daten bleiben bei skiline.cc.
 * Die WebView hält die Sitzung (Cookies) dauerhaft, die App speichert keine Zugangsdaten.
 */
export default function Skiline() {
  const web = useRef<WebViewHandle>(null);
  const [loading, setLoading] = useState(true);
  if (Platform.OS === 'web') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <Text style={T.h2}>Skiline</Text>
        <Pressable onPress={() => WebBrowser.openBrowserAsync(URL)}>
          <Text style={[T.h3, { color: C.red }]}>Im Browser öffnen</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 18 }}>
              <Pressable hitSlop={10} onPress={() => web.current?.reload()}>
                <Icon name="arrow.clockwise" size={17} color={C.ink} />
              </Pressable>
              <Pressable hitSlop={10} onPress={() => Linking.openURL(APP_STORE)}>
                <Icon name="arrow.up.forward.app" size={17} color={C.ink} />
              </Pressable>
            </View>
          ),
        }}
      />
      <WebView
        ref={web}
        source={{ uri: URL }}
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        incognito={false}
        cacheEnabled
        domStorageEnabled
        allowsBackForwardNavigationGestures
        pullToRefreshEnabled
        onLoadEnd={() => setLoading(false)}
        style={{ flex: 1 }}
      />
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={C.red} />
          <Text style={[T.hud, { marginTop: 10 }]}>VERBINDE MIT SKILINE.CC</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
});
