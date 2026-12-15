import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import type { LatLon } from './geo';

/** Letzte bekannte Position (fragt nur nach, wenn `ask`). */
export function usePosition(ask = false): LatLon | null {
  const [pos, setPos] = useState<LatLon | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        let perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== 'granted' && ask && perm.canAskAgain) perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== 'granted') return;
        const last = await Location.getLastKnownPositionAsync({ maxAge: 120_000 });
        if (last && alive) setPos([last.coords.latitude, last.coords.longitude]);
        const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (alive) setPos([cur.coords.latitude, cur.coords.longitude]);
      } catch {
        /* kein Standort */
      }
    })();
    return () => {
      alive = false;
    };
  }, [ask]);
  return pos;
}
