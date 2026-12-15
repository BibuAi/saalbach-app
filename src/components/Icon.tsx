import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Text, View, type ColorValue } from 'react-native';

type Props = { name: SymbolViewProps['name']; size?: number; color?: ColorValue; weight?: 'regular' | 'medium' | 'semibold' | 'bold' | 'heavy' };

/** SF Symbol (iOS); auf Web/Android ein neutraler Platzhalter. */
export function Icon({ name, size = 18, color = '#1C1D1F', weight = 'semibold' }: Props) {
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      weight={weight}
      style={{ width: size, height: size }}
      fallback={
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: color as string, fontSize: size * 0.7, fontWeight: '700' }}>•</Text>
        </View>
      }
    />
  );
}
