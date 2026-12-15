import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { C, T } from '@/theme';

export default function Flyover() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
      <Text style={T.h2}>3D-Flug nur in der iOS-App</Text>
      <Pressable onPress={() => router.back()} style={{ marginTop: 16 }}>
        <Text style={[T.h3, { color: C.red }]}>Zurück</Text>
      </Pressable>
    </View>
  );
}
