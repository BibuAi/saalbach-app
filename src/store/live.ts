import { AppState } from 'react-native';
import { fetchLive, type LiveData } from '@/lib/live';
import { fetchWeather, type Weather } from '@/lib/weather';
import { getJSON, setJSON } from '@/lib/storage';
import { createStore } from './create';

interface LiveState {
  live: LiveData | null;
  weather: Weather | null;
  loading: boolean;
  error: string | null;
}

const cachedLive = getJSON<LiveData>('cache:live');
const cachedWeather = getJSON<Weather>('cache:weather');

export const liveStore = createStore<LiveState>({
  live: cachedLive ? { ...cachedLive } : null,
  weather: cachedWeather,
  loading: false,
  error: null,
});

let inflight: Promise<void> | null = null;

export function refresh(): Promise<void> {
  if (inflight) return inflight;
  liveStore.set({ loading: true });
  inflight = (async () => {
    const [l, w] = await Promise.allSettled([fetchLive(), fetchWeather()]);
    const patch: Partial<LiveState> = { loading: false, error: null };
    if (l.status === 'fulfilled') {
      patch.live = l.value;
      setJSON('cache:live', l.value);
    } else patch.error = 'Live-Status nicht erreichbar';
    if (w.status === 'fulfilled') {
      patch.weather = w.value;
      setJSON('cache:weather', w.value);
    }
    liveStore.set(patch);
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

let started = false;
/** Alle 2 Minuten aktualisieren, solange die App im Vordergrund ist. */
export function startLivePolling() {
  if (started) return;
  started = true;
  refresh();
  let timer = setInterval(refresh, 120_000);
  AppState.addEventListener('change', (s) => {
    clearInterval(timer);
    if (s === 'active') {
      const last = liveStore.get().live?.fetchedAt ?? 0;
      if (Date.now() - last > 60_000) refresh();
      timer = setInterval(refresh, 120_000);
    }
  });
}

export const useLive = () => liveStore.use((s) => s.live);
export const useWeather = () => liveStore.use((s) => s.weather);
export const useLiveMeta = () => liveStore.use((s) => s);

