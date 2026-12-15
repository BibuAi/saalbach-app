const nf0 = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('de-AT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const int = (n: number) => nf0.format(Math.round(n));
export const one = (n: number) => nf1.format(n);

export function km(m: number): string {
  return m >= 10000 ? nf0.format(m / 1000) : nf1.format(m / 1000);
}

export function distance(m: number): string {
  return m < 1000 ? `${nf0.format(Math.round(m / 10) * 10)} m` : `${km(m)} km`;
}

export const kmh = (ms: number) => ms * 3.6;

export function clock(mins: number): string {
  const h = Math.floor(mins / 60) % 24;
  const m = Math.round(mins % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function time(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 4500 s → "1:15 h", 300 s → "5 min". */
export function duration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min`;
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')} h`;
}

/** Stoppuhr "1:02:03". */
export function stopwatch(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function ago(ms: number, now = Date.now()): string {
  const s = Math.round((now - ms) / 1000);
  if (s < 60) return 'gerade eben';
  if (s < 3600) return `vor ${Math.round(s / 60)} min`;
  if (s < 86400) return `vor ${Math.round(s / 3600)} h`;
  return `vor ${Math.round(s / 86400)} Tagen`;
}

const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const WD2 = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MON3 = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export const weekday = (ms: number) => WD[new Date(ms).getDay()];
export const weekdayShort = (ms: number) => WD2[new Date(ms).getDay()];
export function dateLong(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()}. ${MON[d.getMonth()]}`;
}
export function dateShort(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()}. ${MON3[d.getMonth()]}`;
}

export function minutesNow(now = new Date()): number {
  return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
}

/** Saison beginnt am 1. August. */
export function seasonStart(now = new Date()): number {
  const y = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return new Date(y, 7, 1).getTime();
}

export function seasonLabel(now = new Date()): string {
  const y = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return `${y}/${String((y + 1) % 100).padStart(2, '0')}`;
}
