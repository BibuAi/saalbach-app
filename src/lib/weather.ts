/** Wetter von Open-Meteo für Tal (Saalbach, 1003 m) und Berg (Schattberg, 2020 m). */

export interface WeatherPoint {
  temp: number;
  feels: number;
  code: number;
  wind: number;
  gusts: number;
  isDay: boolean;
}

export interface Hour {
  t: number;
  temp: number;
  snow: number;
  code: number;
  freezing: number;
  wind: number;
}

export interface Day {
  t: number;
  code: number;
  max: number;
  min: number;
  snow: number;
  sun: number; // Stunden
  sunrise: number;
  sunset: number;
}

export interface Station {
  current: WeatherPoint;
  hours: Hour[];
  days: Day[];
}

export interface Weather {
  valley: Station;
  mountain: Station;
  snow24: number; // Neuschnee Berg, letzte 24 h (cm)
  snow48: number;
  snowNext24: number;
  freezingNow: number;
  fetchedAt: number;
}

const URL =
  'https://api.open-meteo.com/v1/forecast?latitude=47.3913,47.3679&longitude=12.6367,12.6380&elevation=1003,2020' +
  '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,is_day' +
  '&hourly=temperature_2m,snowfall,weather_code,freezing_level_height,wind_speed_10m' +
  '&daily=weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,sunshine_duration,sunrise,sunset' +
  '&timezone=Europe%2FVienna&past_days=2&forecast_days=6';

const t = (s: string) => new Date(s).getTime();

function station(j: any): Station {
  const c = j.current;
  const h = j.hourly;
  const d = j.daily;
  return {
    current: {
      temp: c.temperature_2m,
      feels: c.apparent_temperature,
      code: c.weather_code,
      wind: c.wind_speed_10m,
      gusts: c.wind_gusts_10m,
      isDay: c.is_day === 1,
    },
    hours: h.time.map((time: string, i: number) => ({
      t: t(time),
      temp: h.temperature_2m[i],
      snow: h.snowfall[i] ?? 0,
      code: h.weather_code[i],
      freezing: h.freezing_level_height[i],
      wind: h.wind_speed_10m[i],
    })),
    days: d.time.map((time: string, i: number) => ({
      t: t(time),
      code: d.weather_code[i],
      max: d.temperature_2m_max[i],
      min: d.temperature_2m_min[i],
      snow: d.snowfall_sum[i] ?? 0,
      sun: (d.sunshine_duration[i] ?? 0) / 3600,
      sunrise: t(d.sunrise[i]),
      sunset: t(d.sunset[i]),
    })),
  };
}

export async function fetchWeather(signal?: AbortSignal): Promise<Weather> {
  const res = await fetch(URL, { signal });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const [v, m] = await res.json();
  const valley = station(v);
  const mountain = station(m);
  const now = Date.now();
  const sum = (from: number, to: number) =>
    mountain.hours.filter((x) => x.t > from && x.t <= to).reduce((a, x) => a + x.snow, 0);
  const cur = mountain.hours.reduce((best, x) => (Math.abs(x.t - now) < Math.abs(best.t - now) ? x : best), mountain.hours[0]);
  return {
    valley,
    mountain,
    snow24: sum(now - 864e5, now),
    snow48: sum(now - 1728e5, now),
    snowNext24: sum(now, now + 864e5),
    freezingNow: cur?.freezing ?? 0,
    fetchedAt: now,
  };
}

/** WMO-Code → Text + SF Symbol. */
export function describe(code: number, day = true): { text: string; symbol: string } {
  if (code === 0) return { text: day ? 'Sonnig' : 'Klar', symbol: day ? 'sun.max.fill' : 'moon.stars.fill' };
  if (code === 1) return { text: 'Überwiegend sonnig', symbol: day ? 'sun.min.fill' : 'moon.fill' };
  if (code === 2) return { text: 'Teils bewölkt', symbol: day ? 'cloud.sun.fill' : 'cloud.moon.fill' };
  if (code === 3) return { text: 'Bedeckt', symbol: 'cloud.fill' };
  if (code === 45 || code === 48) return { text: 'Nebel', symbol: 'cloud.fog.fill' };
  if (code >= 51 && code <= 57) return { text: 'Nieselregen', symbol: 'cloud.drizzle.fill' };
  if (code >= 61 && code <= 67) return { text: 'Regen', symbol: 'cloud.rain.fill' };
  if (code >= 71 && code <= 77) return { text: code >= 75 ? 'Starker Schneefall' : 'Schneefall', symbol: 'cloud.snow.fill' };
  if (code >= 80 && code <= 82) return { text: 'Schauer', symbol: 'cloud.heavyrain.fill' };
  if (code === 85 || code === 86) return { text: 'Schneeschauer', symbol: 'cloud.snow.fill' };
  if (code >= 95) return { text: 'Gewitter', symbol: 'cloud.bolt.fill' };
  return { text: '—', symbol: 'cloud.fill' };
}
