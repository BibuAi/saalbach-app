/** Live-Status von Intermaps (Lifte, Pisten, Hütten, Webcams) für Saalbach Hinterglemm Leogang Fieberbrunn. */

export const LIVE_URL = 'https://winter.intermaps.com/saalbach_hinterglemm_leogang_fieberbrunn/data?lang=de';

export type Status = 'open' | 'closed' | 'unknown';
export type Difficulty = 'easy' | 'intermediate' | 'advanced' | 'freeride' | 'unknown';

export interface Lift {
  id: string;
  key: string; // Code wie "B1" oder normalisierter Name
  code: string | null;
  name: string; // ohne Code
  type: string;
  status: Status;
  length?: number;
  capacity?: number;
  bottom?: number;
  top?: number;
  hours: string | null;
  opens: number | null; // Minuten seit Mitternacht
  closes: number | null;
  img?: string;
  sector: string;
}

export interface Slope {
  id: string;
  number: string;
  key: string;
  difficulty: Difficulty;
  length?: number;
  status: Status;
  valley: boolean;
  kind: 'piste' | 'route';
}

export interface Hut {
  id: string;
  key: string;
  name: string;
  status: Status;
  img?: string;
  desc?: string;
}

export interface Webcam {
  id: string;
  name: string;
  img: string;
  link?: string;
}

export interface LiveData {
  lifts: Lift[];
  slopes: Slope[];
  huts: Hut[];
  webcams: Webcam[];
  updated: number; // ms
  fetchedAt: number;
}

export const SECTORS: Record<string, string> = {
  A: 'Schattberg · Westgipfel',
  B: 'Zwölferkogel',
  C: 'Hochalm · Spieleck',
  D: 'Reiterkogel · Hasenauer',
  E: 'Fieberbrunn · Reckmoos',
  F: 'Fieberbrunn · Streuböden',
  G: 'Bernkogel',
  H: 'Kohlmais',
  I: 'Viehhofen · Schönleiten',
  L: 'Leogang · Asitz',
  Z: 'zellamseeXpress',
  K: 'Kinderland',
};

export const SECTOR_ORDER = ['B', 'C', 'D', 'A', 'H', 'G', 'I', 'L', 'E', 'F', 'Z', 'K'];

const CODE_RE = /^[A-Z]\d{1,2}[a-z]?$/;

/** Wie norm() im Build-Skript: ASCII, klein, ohne "bahn/lift/express". */
export function norm(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/bahn/g, '')
    .replace(/lift/g, '')
    .replace(/express/g, '')
    .replace(/x-press/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function liftKey(title: string): string {
  const first = title.split(' ')[0];
  return CODE_RE.test(first) ? first : norm(title);
}

export function normSlope(n: string | null | undefined): string {
  const s = (n ?? '').trim().toLowerCase();
  return s.replace(/^0+/, '') || s;
}

const toMin = (h: string, m: string) => parseInt(h, 10) * 60 + parseInt(m, 10);

/** "Betriebszeiten Winter: 08:30 – 16:15 Uhr …" → Öffnung/Schluss in Minuten. */
export function parseHours(text: string | null | undefined): { opens: number | null; closes: number | null } {
  if (!text) return { opens: null, closes: null };
  const m = text.match(/(\d{1,2})[:.](\d{2})\s*(?:Uhr)?\s*[–\-bis]+\s*(\d{1,2})[:.](\d{2})/);
  if (!m) return { opens: null, closes: null };
  return { opens: toMin(m[1], m[2]), closes: toMin(m[3], m[4]) };
}

function safeUrl(u: string): string {
  try {
    return encodeURI(decodeURI(u));
  } catch {
    return u.replace(/ /g, '%20');
  }
}

function status(s: unknown): Status {
  return s === 'open' || s === 'closed' ? s : 'unknown';
}

function difficulty(d: unknown, subtitle: string): Difficulty {
  if (subtitle.startsWith('Skirouten')) return 'freeride';
  if (d === 'easy') return 'easy';
  if (d === 'medium') return 'intermediate';
  if (d === 'difficult') return 'advanced';
  return 'unknown';
}

export function parseLive(json: any): LiveData {
  const lifts: Lift[] = (json.lifts ?? []).map((l: any): Lift => {
    const p = l.popup ?? {};
    const title: string = p.title ?? '';
    const first = title.split(' ')[0];
    const code = CODE_RE.test(first) ? first : null;
    const info = p['additional-info'] ?? {};
    const hours: string | null = p.searchdesc ?? l.searchdesc ?? null;
    const { opens, closes } = parseHours(hours);
    let sector = code ? code[0] : title.toLowerCase().startsWith('zellamsee') ? 'Z' : 'K';
    if (title.startsWith('Leos') || title.startsWith('L13')) sector = 'L';
    return {
      id: String(l.id ?? p.id),
      key: liftKey(title),
      code,
      name: code ? title.slice(code.length + 1) : title,
      type: p.subtitle ?? '',
      status: status(l.status ?? p.status),
      length: info.length,
      capacity: info.capacity,
      bottom: info['altitude-valley'],
      top: info['altitude-mountain'],
      hours,
      opens,
      closes,
      img: p.info?.img,
      sector,
    };
  });
  const slopes: Slope[] = (json.slopes ?? []).map((s: any): Slope => {
    const p = s.popup ?? {};
    const subtitle: string = p.subtitle ?? '';
    const number: string = p.number ?? p.title ?? '';
    return {
      id: String(s.id ?? p.id),
      number,
      key: normSlope(number),
      difficulty: difficulty(p.difficulty, subtitle),
      length: p['additional-info']?.length,
      status: status(s.status ?? p.status),
      valley: subtitle.includes('Talabfahrt'),
      kind: subtitle.startsWith('Skirouten') ? 'route' : 'piste',
    };
  });
  const pois = json.pois ?? {};
  const huts: Hut[] = (pois['202'] ?? []).map((h: any): Hut => {
    const p = h.popup ?? {};
    return {
      id: String(h.id ?? p.id),
      key: norm(p.title),
      name: p.title ?? '',
      status: status(h.status ?? p.status),
      img: p.info?.img ? safeUrl(p.info.img) : undefined,
      desc: p.searchdesc ?? undefined,
    };
  });
  const webcams: Webcam[] = [];
  for (const type of ['2809', '2807', '2820', '2816']) {
    for (const w of pois[type] ?? []) {
      const p = w.popup ?? {};
      if (!p.info?.img) continue;
      webcams.push({ id: String(w.id ?? p.id), name: p.title ?? '', img: p.info.img, link: typeof p.desc === 'string' && p.desc.startsWith('http') ? p.desc : undefined });
    }
  }
  const updated = json.lastUpdate ? Date.parse(json.lastUpdate) : Date.now();
  return { lifts, slopes, huts, webcams, updated: Number.isFinite(updated) ? updated : Date.now(), fetchedAt: Date.now() };
}

export async function fetchLive(signal?: AbortSignal): Promise<LiveData> {
  const res = await fetch(LIVE_URL, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Intermaps HTTP ${res.status}`);
  return parseLive(await res.json());
}

/** Häufigste Schlusszeit der offenen Lifte (z. B. 16:15). */
export function typicalClosing(lifts: Lift[]): number | null {
  const counts = new Map<number, number>();
  for (const l of lifts) if (l.closes != null && l.status === 'open') counts.set(l.closes, (counts.get(l.closes) ?? 0) + 1);
  let best: number | null = null;
  let n = 0;
  for (const [k, v] of counts) if (v > n) { best = k; n = v; }
  return best;
}

export function typicalOpening(lifts: Lift[]): number | null {
  const counts = new Map<number, number>();
  for (const l of lifts) if (l.opens != null) counts.set(l.opens, (counts.get(l.opens) ?? 0) + 1);
  let best: number | null = null;
  let n = 0;
  for (const [k, v] of counts) if (v > n) { best = k; n = v; }
  return best;
}
