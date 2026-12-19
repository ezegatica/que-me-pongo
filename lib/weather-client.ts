'use client';

import {
  type CityResult,
  type DailyWeatherPoint,
  type HourlyWeatherPoint,
  type TripWeatherResult,
  type WeatherBundle,
  wmoCodeToInfo
} from './weather-types';

const WEATHER_TTL_MS = 20 * 60 * 1000; // 20 min
const TRIP_TTL_MS = 30 * 60 * 1000; // 30 min
const MS_PER_DAY = 86_400_000;

const memoryCache = new Map<string, { ts: number; data: unknown }>();

function readCache<T>(key: string, ttlMs: number): T | null {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem && now - mem.ts < ttlMs) {
    return mem.data as T;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; data: T };
    if (now - parsed.ts < ttlMs) {
      memoryCache.set(key, parsed);
      return parsed.data;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCache<T>(key: string, data: T): void {
  const entry = { ts: Date.now(), data };
  memoryCache.set(key, entry);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // ignore quota errors
  }
}

function formatHourFromIso(iso: string): string {
  const parts = iso.split('T');
  return parts[1]?.slice(0, 5) ?? iso;
}

function toIsoDateUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function parseIsoUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function addDaysUtc(d: Date, days: number): Date {
  return new Date(d.getTime() + days * MS_PER_DAY);
}

export async function fetchWeatherClient(
  lat: number,
  lon: number,
  forceRefresh = false
): Promise<WeatherBundle> {
  const key = `qmp-weather:v1:${lat.toFixed(2)}:${lon.toFixed(2)}`;
  if (!forceRefresh) {
    const cached = readCache<WeatherBundle>(key, WEATHER_TTL_MS);
    if (cached) return cached;
  }

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', lat.toFixed(4));
  url.searchParams.set('longitude', lon.toFixed(4));
  url.searchParams.set(
    'current',
    [
      'temperature_2m',
      'apparent_temperature',
      'relative_humidity_2m',
      'pressure_msl',
      'weather_code',
      'wind_speed_10m',
      'wind_direction_10m',
      'is_day',
      'precipitation'
    ].join(',')
  );
  url.searchParams.set(
    'hourly',
    [
      'temperature_2m',
      'apparent_temperature',
      'precipitation_probability',
      'precipitation',
      'weather_code',
      'wind_speed_10m',
      'is_day'
    ].join(',')
  );
  url.searchParams.set(
    'daily',
    [
      'temperature_2m_max',
      'temperature_2m_min',
      'apparent_temperature_max',
      'apparent_temperature_min',
      'precipitation_probability_max',
      'weather_code'
    ].join(',')
  );
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '7');

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`No se pudo obtener el clima (${res.status})`);
  }

  const data = (await res.json()) as {
    timezone: string;
    utc_offset_seconds: number;
    current: {
      time: string;
      temperature_2m: number;
      apparent_temperature: number;
      relative_humidity_2m: number;
      pressure_msl: number;
      weather_code: number;
      wind_speed_10m: number;
      wind_direction_10m: number;
      is_day: number;
      precipitation: number;
    };
    hourly: {
      time: string[];
      temperature_2m: number[];
      apparent_temperature: number[];
      precipitation_probability: (number | null)[];
      precipitation: number[];
      weather_code: number[];
      wind_speed_10m: number[];
      is_day: number[];
    };
    daily: {
      time: string[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      apparent_temperature_max: number[];
      apparent_temperature_min: number[];
      precipitation_probability_max: (number | null)[];
      weather_code: number[];
    };
  };

  const currentHourPrefix = data.current.time.slice(0, 13);
  let startIdx = data.hourly.time.findIndex(t =>
    t.startsWith(currentHourPrefix)
  );
  if (startIdx < 0) startIdx = 0;

  const hourly: HourlyWeatherPoint[] = data.hourly.time
    .slice(startIdx, startIdx + 24)
    .map((time, offset) => {
      const i = startIdx + offset;
      const isDay = Boolean(data.hourly.is_day[i] ?? 1);
      const code = data.hourly.weather_code[i] ?? 0;
      return {
        time,
        hourLabel: formatHourFromIso(time),
        temp: data.hourly.temperature_2m[i] ?? data.current.temperature_2m,
        apparentTemp:
          data.hourly.apparent_temperature[i] ??
          data.current.apparent_temperature,
        precipProb: data.hourly.precipitation_probability[i] ?? 0,
        precipitation: data.hourly.precipitation[i] ?? 0,
        windSpeed: data.hourly.wind_speed_10m[i] ?? 0,
        weatherCode: code,
        isDay,
        info: wmoCodeToInfo(code, isDay)
      };
    });

  const daily: DailyWeatherPoint[] = data.daily.time.map((date, i) => {
    const code = data.daily.weather_code[i] ?? 0;
    return {
      date,
      tempMin: data.daily.temperature_2m_min[i] ?? 0,
      tempMax: data.daily.temperature_2m_max[i] ?? 0,
      apparentMin:
        data.daily.apparent_temperature_min[i] ??
        data.daily.temperature_2m_min[i] ??
        0,
      apparentMax:
        data.daily.apparent_temperature_max[i] ??
        data.daily.temperature_2m_max[i] ??
        0,
      precipProbMax: data.daily.precipitation_probability_max[i] ?? 0,
      weatherCode: code,
      info: wmoCodeToInfo(code, true),
      isHistorical: false
    };
  });

  const isDay = Boolean(data.current.is_day);
  const bundle: WeatherBundle = {
    timezone: data.timezone,
    utcOffsetSeconds: data.utc_offset_seconds,
    current: {
      time: data.current.time,
      temp: data.current.temperature_2m,
      apparentTemp: data.current.apparent_temperature,
      humidity: Math.round(data.current.relative_humidity_2m),
      pressure: Math.round(data.current.pressure_msl),
      windSpeed: Math.round(data.current.wind_speed_10m),
      windDeg: Math.round(data.current.wind_direction_10m),
      precipitation: data.current.precipitation ?? 0,
      weatherCode: data.current.weather_code,
      isDay,
      info: wmoCodeToInfo(data.current.weather_code, isDay)
    },
    hourly,
    daily
  };

  writeCache(key, bundle);
  return bundle;
}

async function fetchArchiveRange(
  lat: number,
  lon: number,
  targetStart: Date,
  targetEnd: Date,
  todayUtc: Date
): Promise<DailyWeatherPoint[]> {
  // Shift the date range back by full years until it's strictly before today
  const histStart = new Date(targetStart);
  const histEnd = new Date(targetEnd);
  while (histEnd >= todayUtc) {
    histStart.setUTCFullYear(histStart.getUTCFullYear() - 1);
    histEnd.setUTCFullYear(histEnd.getUTCFullYear() - 1);
  }

  const archiveUrl = new URL('https://archive-api.open-meteo.com/v1/archive');
  archiveUrl.searchParams.set('latitude', lat.toFixed(4));
  archiveUrl.searchParams.set('longitude', lon.toFixed(4));
  archiveUrl.searchParams.set(
    'daily',
    [
      'temperature_2m_max',
      'temperature_2m_min',
      'apparent_temperature_max',
      'apparent_temperature_min',
      'precipitation_sum',
      'weather_code'
    ].join(',')
  );
  archiveUrl.searchParams.set('start_date', toIsoDateUtc(histStart));
  archiveUrl.searchParams.set('end_date', toIsoDateUtc(histEnd));
  archiveUrl.searchParams.set('timezone', 'auto');

  const res = await fetch(archiveUrl.toString());
  if (!res.ok) return [];

  const data = (await res.json()) as {
    daily?: {
      time: string[];
      temperature_2m_max: (number | null)[];
      temperature_2m_min: (number | null)[];
      apparent_temperature_max: (number | null)[];
      apparent_temperature_min: (number | null)[];
      precipitation_sum: (number | null)[];
      weather_code: (number | null)[];
    };
  };

  const count = data.daily?.time.length ?? 0;
  const out: DailyWeatherPoint[] = [];
  for (let i = 0; i < count; i++) {
    const targetDate = addDaysUtc(targetStart, i);
    if (targetDate > targetEnd) break;
    const code = data.daily!.weather_code[i] ?? 0;
    const precipMm = data.daily!.precipitation_sum[i] ?? 0;
    out.push({
      date: toIsoDateUtc(targetDate),
      tempMin: data.daily!.temperature_2m_min[i] ?? 0,
      tempMax: data.daily!.temperature_2m_max[i] ?? 0,
      apparentMin:
        data.daily!.apparent_temperature_min[i] ??
        data.daily!.temperature_2m_min[i] ??
        0,
      apparentMax:
        data.daily!.apparent_temperature_max[i] ??
        data.daily!.temperature_2m_max[i] ??
        0,
      precipProbMax: precipMm > 1 ? 70 : precipMm > 0.2 ? 35 : 0,
      weatherCode: code,
      info: wmoCodeToInfo(code, true),
      isHistorical: true
    });
  }
  return out;
}

export async function fetchTripForecastClient(
  lat: number,
  lon: number,
  startDateIso: string,
  endDateIso: string,
  forceRefresh = false
): Promise<TripWeatherResult> {
  const key = `qmp-trip:v2:${lat.toFixed(2)}:${lon.toFixed(2)}:${startDateIso}:${endDateIso}`;
  if (!forceRefresh) {
    const cached = readCache<TripWeatherResult>(key, TRIP_TTL_MS);
    if (cached) return cached;
  }

  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const startUtc = parseIsoUtc(startDateIso);
  const endUtc = parseIsoUtc(endDateIso);
  const maxLiveDate = addDaysUtc(todayUtc, 15);
  const daysUntilTrip = Math.ceil(
    (startUtc.getTime() - todayUtc.getTime()) / MS_PER_DAY
  );

  // Split trip into: optional past archive segment, live 16-day forecast segment, optional beyond-16-day archive segment
  const combined: DailyWeatherPoint[] = [];
  let hasLive = false;
  let hasHistorical = false;

  // 1) Days before today -> archive
  if (startUtc < todayUtc) {
    const histEnd = endUtc < todayUtc ? endUtc : addDaysUtc(todayUtc, -1);
    const pastDays = await fetchArchiveRange(
      lat,
      lon,
      startUtc,
      histEnd,
      todayUtc
    );
    if (pastDays.length > 0) {
      combined.push(...pastDays);
      hasHistorical = true;
    }
  }

  // 2) Days inside [today .. today+15] -> live Open-Meteo forecast
  const liveStart = startUtc > todayUtc ? startUtc : todayUtc;
  const liveEnd = endUtc < maxLiveDate ? endUtc : maxLiveDate;
  if (liveStart <= liveEnd) {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', lat.toFixed(4));
    url.searchParams.set('longitude', lon.toFixed(4));
    url.searchParams.set(
      'daily',
      [
        'temperature_2m_max',
        'temperature_2m_min',
        'apparent_temperature_max',
        'apparent_temperature_min',
        'precipitation_probability_max',
        'weather_code'
      ].join(',')
    );
    url.searchParams.set('start_date', toIsoDateUtc(liveStart));
    url.searchParams.set('end_date', toIsoDateUtc(liveEnd));
    url.searchParams.set('timezone', 'auto');

    const res = await fetch(url.toString());
    if (res.ok) {
      const data = (await res.json()) as {
        daily?: {
          time: string[];
          temperature_2m_max: (number | null)[];
          temperature_2m_min: (number | null)[];
          apparent_temperature_max: (number | null)[];
          apparent_temperature_min: (number | null)[];
          precipitation_probability_max: (number | null)[];
          weather_code: (number | null)[];
        };
      };
      if (data.daily && data.daily.time.length > 0) {
        for (let i = 0; i < data.daily.time.length; i++) {
          const code = data.daily.weather_code[i] ?? 0;
          combined.push({
            date: data.daily.time[i],
            tempMin: data.daily.temperature_2m_min[i] ?? 0,
            tempMax: data.daily.temperature_2m_max[i] ?? 0,
            apparentMin:
              data.daily.apparent_temperature_min[i] ??
              data.daily.temperature_2m_min[i] ??
              0,
            apparentMax:
              data.daily.apparent_temperature_max[i] ??
              data.daily.temperature_2m_max[i] ??
              0,
            precipProbMax: data.daily.precipitation_probability_max[i] ?? 0,
            weatherCode: code,
            info: wmoCodeToInfo(code, true),
            isHistorical: false
          });
        }
        hasLive = true;
      }
    }
  }

  // 3) Days beyond today+15 (e.g. 04/01 when today is 19/12) -> archive fallback mapped to real dates
  const tailStart =
    startUtc > addDaysUtc(maxLiveDate, 1)
      ? startUtc
      : addDaysUtc(maxLiveDate, 1);
  if (tailStart <= endUtc) {
    const tailDays = await fetchArchiveRange(
      lat,
      lon,
      tailStart,
      endUtc,
      todayUtc
    );
    if (tailDays.length > 0) {
      combined.push(...tailDays);
      hasHistorical = true;
    }
  }

  combined.sort((a, b) => a.date.localeCompare(b.date));

  const result: TripWeatherResult = {
    days: combined,
    isHistoricalEstimate: !hasLive && hasHistorical,
    hasMixedHistorical: hasLive && hasHistorical,
    daysUntilTrip,
    daysUntilLiveForecast: Math.max(0, daysUntilTrip - 15)
  };

  if (combined.length > 0) {
    writeCache(key, result);
  }
  return result;
}

export async function searchCityClient(query: string): Promise<CityResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', trimmed);
  url.searchParams.set('count', '6');
  url.searchParams.set('language', 'es');
  url.searchParams.set('format', 'json');

  const res = await fetch(url.toString());
  if (!res.ok) return [];

  const data = (await res.json()) as {
    results?: Array<{
      name: string;
      latitude: number;
      longitude: number;
      country_code?: string;
      country?: string;
      admin1?: string;
    }>;
  };

  return (data.results ?? []).map(item => ({
    name: item.name,
    lat: item.latitude,
    lon: item.longitude,
    country: item.country_code || item.country || '',
    state: item.admin1
  }));
}

export async function reverseSearchCityClient(
  lat: number,
  lon: number
): Promise<CityResult | null> {
  const url = new URL(
    'https://api.bigdatacloud.net/data/reverse-geocode-client'
  );
  url.searchParams.set('latitude', lat.toString());
  url.searchParams.set('longitude', lon.toString());
  url.searchParams.set('localityLanguage', 'es');

  const res = await fetch(url.toString());
  if (!res.ok) return null;

  const data = (await res.json()) as {
    city?: string;
    locality?: string;
    principalSubdivision?: string;
    countryCode?: string;
  };

  const name = data.city || data.locality || data.principalSubdivision;
  if (!name) return null;

  return {
    name,
    lat,
    lon,
    country: data.countryCode || '',
    state: data.principalSubdivision
  };
}
