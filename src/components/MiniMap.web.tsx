import { View } from 'react-native';
import type { LatLon } from '@/lib/geo';
import { TrackShape } from './Charts';

export function MiniMap({ lines, height = 200 }: { lines: { pts: LatLon[]; color: string; width?: number; dash?: boolean }[]; height?: number; marker?: LatLon; satellite?: boolean }) {
  const pts = lines.flatMap((l) => l.pts);
  return (
    <View style={{ height, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FAFAFA' }}>
      <TrackShape pts={pts} width={360} height={height} />
    </View>
  );
}
