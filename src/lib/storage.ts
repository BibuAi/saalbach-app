import Storage from 'expo-sqlite/kv-store';

export function getJSON<T>(key: string): T | null {
  try {
    const raw = Storage.getItemSync(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function setJSON(key: string, value: unknown): void {
  try {
    Storage.setItemSync(key, JSON.stringify(value));
  } catch (e) {
    console.warn('storage', key, e);
  }
}

export function remove(key: string): void {
  try {
    Storage.removeItemSync(key);
  } catch {
    /* egal */
  }
}
