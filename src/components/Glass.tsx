import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const glassOK = Platform.OS === 'ios' && isGlassEffectAPIAvailable();

/** Liquid Glass ab iOS 26, sonst helles Milchglas. */
export function Glass({ style, children, interactive, tint }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode; interactive?: boolean; tint?: string }) {
  if (glassOK) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme="light" isInteractive={interactive} tintColor={tint} style={style}>
        {children}
      </GlassView>
    );
  }
  if (Platform.OS === 'ios') {
    return (
      <BlurView intensity={60} tint="systemChromeMaterialLight" style={[style, { overflow: 'hidden' }]}>
        {children}
      </BlurView>
    );
  }
  return <View style={[style, styles.fallback]}>{children}</View>;
}

const styles = StyleSheet.create({
  fallback: { backgroundColor: 'rgba(255,255,255,0.92)', borderWidth: StyleSheet.hairlineWidth, borderColor: '#E6E6E8' },
});
