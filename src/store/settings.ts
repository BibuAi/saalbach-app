import { getJSON, setJSON } from '@/lib/storage';
import { createStore } from './create';

export interface Settings {
  avoidBlack: boolean;
  home: string; // Place-ID
  mapLayer: 'standard' | 'satellite';
}

const defaults: Settings = { avoidBlack: false, home: 'v-hinterglemm', mapLayer: 'standard' };

export const settingsStore = createStore<Settings>({ ...defaults, ...(getJSON<Partial<Settings>>('settings') ?? {}) });
settingsStore.subscribe(() => setJSON('settings', settingsStore.get()));

export const useSettings = () => settingsStore.use((s) => s);
