/**
 * Tracker: GPS (Vordergrund via watchPosition, im eigenen Build zusätzlich Hintergrund via TaskManager),
 * Barometer-Fusion, Zwischenspeichern alle 30 s, Auto-Resume nach Absturz/Neustart.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import { Barometer } from 'expo-sensors';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { analyze, emptyStats, type DayStats, type TrackPoint } from '@/lib/analyzer';
import { fastDist, type LatLon } from '@/lib/geo';
import { getJSON, remove, setJSON } from '@/lib/storage';
import { createStore } from './create';

export const TASK = 'pistenradar-track';
export const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const canBackground = Platform.OS !== 'web' && !isExpoGo;

export interface DaySummary {
  id: string;
  start: number;
  end: number;
  stats: DayStats;
  lifts: { key: string; name: string; count: number }[];
  preview: LatLon[];
  demo?: boolean;
}

interface TrackerState {
  recording: boolean;
  startedAt: number | null;
  points: TrackPoint[];
  last: TrackPoint | null;
  stats: DayStats;
  days: DaySummary[];
  error: string | null;
  background: boolean;
}

export const trackerStore = createStore<TrackerState>({
  recording: false,
  startedAt: null,
  points: [],
  last: null,
  stats: emptyStats(),
  days: getJSON<DaySummary[]>('days') ?? [],
  error: null,
  background: false,
});

export const useTracker = () => trackerStore.use((s) => s);
export const useDays = () => trackerStore.use((s) => s.days);

/* ------------------------------------------------------------ Höhenfusion */

let baroBase: number | null = null;
let baroRel: number | null = null;
let baroSub: { remove: () => void } | null = null;

function fuseAltitude(gpsAlt: number, vAcc: number | null | undefined): number {
  if (baroRel == null) return gpsAlt;
  if (baroBase == null) baroBase = gpsAlt - baroRel;
  // GPS-Höhe korrigiert langsam die Drift des Barometers (1 % pro Fix, nur bei brauchbarer Genauigkeit)
  if (vAcc == null || vAcc < 25) baroBase += (gpsAlt - (baroBase + baroRel)) * 0.01;
  return baroBase + baroRel;
}

/* ------------------------------------------------------------ Eingang GPS */

let lastAnalyze = 0;

export function ingest(locs: Location.LocationObject[]) {
  const st = trackerStore.get();
  if (!st.recording) return;
  const pts = st.points.slice();
  let last = pts[pts.length - 1] ?? null;
  for (const l of locs) {
    const c = l.coords;
    const t = l.timestamp / 1000;
    if (c.accuracy == null || c.accuracy > 35) continue;
    if (Date.now() / 1000 - t > 15 && locs.length === 1) continue;
    if (last && t <= last[0]) continue;
    if (last) {
      const d = fastDist([last[1], last[2]], [c.latitude, c.longitude]);
      if (d / Math.max(1, t - last[0]) > 55) continue; // Sprung
    }
    const alt = fuseAltitude(c.altitude ?? last?.[3] ?? 0, c.altitudeAccuracy);
    const p: TrackPoint = [t, round(c.latitude, 6), round(c.longitude, 6), round(alt, 1), round(c.speed ?? -1, 2), Math.round(c.accuracy)];
    pts.push(p);
    last = p;
  }
  if (pts.length === st.points.length) return;
  const now = Date.now();
  let stats = st.stats;
  if (now - lastAnalyze > 8000) {
    lastAnalyze = now;
    stats = analyze(pts).stats;
  }
  trackerStore.set({ points: pts, last, stats });
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

if (canBackground) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
    if (error || !data) return;
    ingest(data.locations);
  });
}

/* ------------------------------------------------------------ Start / Stopp */

let watch: Location.LocationSubscription | null = null;
let persistTimer: ReturnType<typeof setInterval> | null = null;

async function startSensors(): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') {
    trackerStore.set({ error: 'Standortzugriff verweigert – in den Einstellungen erlauben.' });
    return false;
  }
  let background = false;
  if (canBackground) {
    try {
      const bg = await Location.requestBackgroundPermissionsAsync();
      if (bg.status === 'granted') {
        await Location.startLocationUpdatesAsync(TASK, {
          accuracy: Location.Accuracy.BestForNavigation,
          activityType: Location.ActivityType.Fitness,
          pausesUpdatesAutomatically: false,
          showsBackgroundLocationIndicator: true,
          distanceInterval: 3,
          timeInterval: 1000,
          foregroundService: { notificationTitle: 'Pistenradar', notificationBody: 'Skitag wird aufgezeichnet' },
        });
        background = true;
      }
    } catch (e) {
      console.warn('background location', e);
    }
  }
  if (!background) {
    watch = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 2 },
      (l) => ingest([l]),
    );
  }
  try {
    if (await Barometer.isAvailableAsync()) {
      Barometer.setUpdateInterval(1000);
      baroSub = Barometer.addListener((m) => {
        if (m.relativeAltitude != null) baroRel = m.relativeAltitude;
      });
    }
  } catch {
    /* kein Barometer */
  }
  trackerStore.set({ background, error: null });
  persistTimer = setInterval(persistActive, 30_000);
  return true;
}

async function stopSensors() {
  watch?.remove();
  watch = null;
  baroSub?.remove();
  baroSub = null;
  baroBase = null;
  baroRel = null;
  if (persistTimer) clearInterval(persistTimer);
  persistTimer = null;
  if (canBackground) {
    try {
      if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
    } catch {
      /* egal */
    }
  }
}

function persistActive() {
  const s = trackerStore.get();
  if (s.recording && s.startedAt) setJSON('active', { startedAt: s.startedAt, points: s.points });
}

export async function startTracking() {
  if (trackerStore.get().recording) return;
  trackerStore.set({ recording: true, startedAt: Date.now(), points: [], last: null, stats: emptyStats() });
  const ok = await startSensors();
  if (!ok) trackerStore.set({ recording: false, startedAt: null });
  else persistActive();
}

export async function stopTracking(): Promise<DaySummary | null> {
  const s = trackerStore.get();
  await stopSensors();
  remove('active');
  trackerStore.set({ recording: false, startedAt: null });
  if (s.points.length < 10) {
    trackerStore.set({ points: [], last: null, stats: emptyStats() });
    return null;
  }
  const day = saveDay(s.points);
  trackerStore.set({ points: [], last: null, stats: emptyStats() });
  return day;
}

/** Beim App-Start: laufende Aufzeichnung (< 16 h alt) fortsetzen. */
export async function resumeIfNeeded() {
  const a = getJSON<{ startedAt: number; points: TrackPoint[] }>('active');
  if (!a) return;
  if (Date.now() - a.startedAt > 16 * 3600_000) {
    if (a.points.length >= 10) saveDay(a.points);
    remove('active');
    return;
  }
  trackerStore.set({ recording: true, startedAt: a.startedAt, points: a.points, last: a.points[a.points.length - 1] ?? null, stats: analyze(a.points).stats });
  await startSensors();
}

/* ------------------------------------------------------------ Tage */

function preview(points: TrackPoint[]): LatLon[] {
  const step = Math.max(1, Math.floor(points.length / 160));
  const out: LatLon[] = [];
  for (let i = 0; i < points.length; i += step) out.push([points[i][1], points[i][2]]);
  return out;
}

export function saveDay(points: TrackPoint[], demo = false): DaySummary {
  const a = analyze(points);
  const id = `${Math.round(points[0][0])}`;
  const day: DaySummary = {
    id,
    start: points[0][0] * 1000,
    end: points[points.length - 1][0] * 1000,
    stats: a.stats,
    lifts: a.liftCounts.slice(0, 5),
    preview: preview(points),
    demo,
  };
  setJSON(`day:${id}`, points);
  const days = [day, ...trackerStore.get().days.filter((d) => d.id !== id)].sort((x, y) => y.start - x.start);
  setJSON('days', days);
  trackerStore.set({ days });
  return day;
}

export function loadDayPoints(id: string): TrackPoint[] {
  return getJSON<TrackPoint[]>(`day:${id}`) ?? [];
}

export function deleteDay(id: string) {
  remove(`day:${id}`);
  const days = trackerStore.get().days.filter((d) => d.id !== id);
  setJSON('days', days);
  trackerStore.set({ days });
}
