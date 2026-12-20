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
    const raw = window.localStorage.getItem(key);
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
    window.localStorage.setItem(key, JSON.stringify(entry));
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

function enumerateIsoDates(startUtc: Date, endUtc: Date): string[] {
  const dates: string[] = [];
  for (let d = new Date(startUtc); d <= endUtc; d = addDaysUtc(d, 1)) {
    dates.push(toIsoDateUtc(d));
  }
  return dates;
}

function isValidTemp(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > -90 && v < 70;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry<T>(
  url: string,
  retries = 1
): Promise<T | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        return (await res.json()) as T;
      }
      const shouldRetry = res.status === 429 || res.status >= 500;
      if (!shouldRetry || attempt === retries) {
        return null;
      }
    } catch {
      if (attempt === retries) {
        return null;
      }
    }
    await sleep(450);
  }
  return null;
}

interface OpenMeteoDailyPayload {
  daily?: {
    time: string[];
    temperature_2m_max: (number | null)[];
    temperature_2m_min: (number | null)[];
    apparent_temperature_max: (number | null)[];
    apparent_temperature_min: (number | null)[];
    precipitation_probability_max?: (number | null)[];
    precipitation_sum?: (number | null)[];
    weather_code: (number | null)[];
  };
}

function parseDailyPoint(
  daily: NonNullable<OpenMeteoDailyPayload['daily']>,
  idx: number,
  dateOverride: string,
  isHistorical: boolean
): DailyWeatherPoint | null {
  const rawMin = daily.temperature_2m_min[idx];
  const rawMax = daily.temperature_2m_max[idx];
  if (!isValidTemp(rawMin) || !isValidTemp(rawMax)) {
    return null;
  }

  const rawAppMin = daily.apparent_temperature_min[idx];
  const rawAppMax = daily.apparent_temperature_max[idx];
  const code = daily.weather_code[idx] ?? 0;

  let precipProbMax = 0;
  if (isHistorical) {
    const precipMm = daily.precipitation_sum?.[idx] ?? 0;
    precipProbMax = precipMm > 1 ? 70 : precipMm > 0.2 ? 35 : 0;
  } else {
    precipProbMax = daily.precipitation_probability_max?.[idx] ?? 0;
  }

  return {
    date: dateOverride,
    tempMin: rawMin,
    tempMax: rawMax,
    apparentMin: isValidTemp(rawAppMin) ? rawAppMin : rawMin,
    apparentMax: isValidTemp(rawAppMax) ? rawAppMax : rawMax,
    precipProbMax,
    weatherCode: code,
    info: wmoCodeToInfo(code, true),
    isHistorical
  };
}

export async function fetchWeatherClient(
  lat: number,
  lon: number,
  forceRefresh = false
): Promise<WeatherBundle> {
  const key = `qmp-weather:v2:${lat.toFixed(2)}:${lon.toFixed(2)}`;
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

  const data = await fetchJsonWithRetry<{
    timezone: string;
    utc_offset_seconds: number;
    current: {
      time: string;
      temperature_2m: number | null;
      apparent_temperature: number | null;
      relative_humidity_2m: number | null;
      pressure_msl: number | null;
      weather_code: number | null;
      wind_speed_10m: number | null;
      wind_direction_10m: number | null;
      is_day: number | null;
      precipitation: number | null;
    };
    hourly: {
      time: string[];
      temperature_2m: (number | null)[];
      apparent_temperature: (number | null)[];
      precipitation_probability: (number | null)[];
      precipitation: (number | null)[];
      weather_code: (number | null)[];
      wind_speed_10m: (number | null)[];
      is_day: (number | null)[];
    };
    daily: NonNullable<OpenMeteoDailyPayload['daily']>;
  }>(url.toString(), 1);

  if (!data) {
    throw new Error('No se pudo obtener el clima. Reintentá en unos segundos.');
  }

  if (
    !isValidTemp(data.current?.temperature_2m) ||
    !isValidTemp(data.current?.apparent_temperature)
  ) {
    throw new Error('Lectura de clima incompleta. Reintentá en unos segundos.');
  }

  const currentTemp = data.current.temperature_2m;
  const currentApparent = data.current.apparent_temperature;
  const currentHourPrefix = data.current.time.slice(0, 13);
  let startIdx = data.hourly.time.findIndex(t =>
    t.startsWith(currentHourPrefix)
  );
  if (startIdx < 0) startIdx = 0;

  const hourly: HourlyWeatherPoint[] = [];
  for (let offset = 0; offset < 24; offset++) {
    const i = startIdx + offset;
    if (i >= data.hourly.time.length) break;
    const rawTemp = data.hourly.temperature_2m[i];
    const rawApp = data.hourly.apparent_temperature[i];
    if (!isValidTemp(rawTemp) && !isValidTemp(rawApp)) {
      continue;
    }
    const temp = isValidTemp(rawTemp) ? rawTemp : (rawApp as number);
    const apparentTemp = isValidTemp(rawApp) ? rawApp : temp;
    const isDay = Boolean(data.hourly.is_day[i] ?? 1);
    const code = data.hourly.weather_code[i] ?? 0;
    const time = data.hourly.time[i];
    hourly.push({
      time,
      hourLabel: formatHourFromIso(time),
      temp,
      apparentTemp,
      precipProb: data.hourly.precipitation_probability[i] ?? 0,
      precipitation: data.hourly.precipitation[i] ?? 0,
      windSpeed: data.hourly.wind_speed_10m[i] ?? 0,
      weatherCode: code,
      isDay,
      info: wmoCodeToInfo(code, isDay)
    });
  }

  const daily: DailyWeatherPoint[] = [];
  for (let i = 0; i < data.daily.time.length; i++) {
    const point = parseDailyPoint(data.daily, i, data.daily.time[i], false);
    if (point) daily.push(point);
  }

  if (daily.length === 0) {
    throw new Error('Pronóstico diario incompleto. Reintentá en unos segundos.');
  }

  const isDay = Boolean(data.current.is_day ?? 1);
  const weatherCode = data.current.weather_code ?? 0;
  const bundle: WeatherBundle = {
    timezone: data.timezone,
    utcOffsetSeconds: data.utc_offset_seconds,
    current: {
      time: data.current.time,
      temp: currentTemp,
      apparentTemp: currentApparent,
      humidity: Math.round(data.current.relative_humidity_2m ?? 0),
      pressure: Math.round(data.current.pressure_msl ?? 1013),
      windSpeed: Math.round(data.current.wind_speed_10m ?? 0),
      windDeg: Math.round(data.current.wind_direction_10m ?? 0),
      precipitation: data.current.precipitation ?? 0,
      weatherCode,
      isDay,
      info: wmoCodeToInfo(weatherCode, isDay)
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
  todayUtc: Date,
  extraYearsBack = 0
): Promise<DailyWeatherPoint[]> {
  // Shift the date range back by full years until it's strictly before today
  const histStart = new Date(targetStart);
  const histEnd = new Date(targetEnd);
  while (histEnd >= todayUtc) {
    histStart.setUTCFullYear(histStart.getUTCFullYear() - 1);
    histEnd.setUTCFullYear(histEnd.getUTCFullYear() - 1);
  }
  if (extraYearsBack > 0) {
    histStart.setUTCFullYear(histStart.getUTCFullYear() - extraYearsBack);
    histEnd.setUTCFullYear(histEnd.getUTCFullYear() - extraYearsBack);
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

  const data = await fetchJsonWithRetry<OpenMeteoDailyPayload>(
    archiveUrl.toString(),
    1
  );
  if (!data?.daily) return [];

  const expectedDates = enumerateIsoDates(targetStart, targetEnd);
  const foundByDate = new Map<string, DailyWeatherPoint>();
  const count = data.daily.time.length;

  for (let i = 0; i < count; i++) {
    const targetDate = addDaysUtc(targetStart, i);
    if (targetDate > targetEnd) break;
    const iso = toIsoDateUtc(targetDate);
    const point = parseDailyPoint(data.daily, i, iso, true);
    if (point) {
      foundByDate.set(iso, point);
    }
  }

  // If any day had null temperatures (e.g. ERA5 lag or gap), retry that day one year earlier
  if (extraYearsBack === 0) {
    const missingDates = expectedDates.filter(d => !foundByDate.has(d));
    for (const missingIso of missingDates) {
      const missingDate = parseIsoUtc(missingIso);
      const retryPoints = await fetchArchiveRange(
        lat,
        lon,
        missingDate,
        missingDate,
        todayUtc,
        1
      );
      if (retryPoints[0]) {
        foundByDate.set(missingIso, retryPoints[0]);
      }
    }
  }

  return Array.from(foundByDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}

async function fetchLiveForecastRange(
  lat: number,
  lon: number,
  startUtc: Date,
  endUtc: Date
): Promise<Map<string, DailyWeatherPoint>> {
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
  url.searchParams.set('start_date', toIsoDateUtc(startUtc));
  url.searchParams.set('end_date', toIsoDateUtc(endUtc));
  url.searchParams.set('timezone', 'auto');

  const data = await fetchJsonWithRetry<OpenMeteoDailyPayload>(
    url.toString(),
    1
  );
  const result = new Map<string, DailyWeatherPoint>();
  if (!data?.daily) return result;

  for (let i = 0; i < data.daily.time.length; i++) {
    const iso = data.daily.time[i];
    const point = parseDailyPoint(data.daily, i, iso, false);
    if (point) {
      result.set(iso, point);
    }
  }
  return result;
}

export async function fetchTripForecastClient(
  lat: number,
  lon: number,
  startDateIso: string,
  endDateIso: string,
  forceRefresh = false
): Promise<TripWeatherResult> {
  const key = `qmp-trip:v3:${lat.toFixed(2)}:${lon.toFixed(2)}:${startDateIso}:${endDateIso}`;
  if (!forceRefresh) {
    const cached = readCache<TripWeatherResult>(key, TRIP_TTL_MS);
    if (cached && cached.days.length > 0 && !cached.missingDates?.length) {
      return cached;
    }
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

  const byDate = new Map<string, DailyWeatherPoint>();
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
    for (const day of pastDays) {
      byDate.set(day.date, day);
      hasHistorical = true;
    }
  }

  // 2) Days inside [today .. today+15] -> live Open-Meteo forecast
  const liveStart = startUtc > todayUtc ? startUtc : todayUtc;
  const liveEnd = endUtc < maxLiveDate ? endUtc : maxLiveDate;
  if (liveStart <= liveEnd) {
    const liveMap = await fetchLiveForecastRange(lat, lon, liveStart, liveEnd);
    for (const [iso, day] of liveMap.entries()) {
      byDate.set(iso, day);
      hasLive = true;
    }

    // Retry any missing/null live days once; if still missing, fall back to archive
    const missingLiveDates = enumerateIsoDates(liveStart, liveEnd).filter(
      iso => !byDate.has(iso)
    );
    if (missingLiveDates.length > 0) {
      for (const iso of missingLiveDates) {
        const d = parseIsoUtc(iso);
        const retryLive = await fetchLiveForecastRange(lat, lon, d, d);
        const livePoint = retryLive.get(iso);
        if (livePoint) {
          byDate.set(iso, livePoint);
          hasLive = true;
          continue;
        }
        const fallbackHist = await fetchArchiveRange(lat, lon, d, d, todayUtc);
        if (fallbackHist[0]) {
          byDate.set(iso, fallbackHist[0]);
          hasHistorical = true;
        }
      }
    }
  }

  // 3) Days beyond today+15 -> archive fallback mapped to real dates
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
    for (const day of tailDays) {
      byDate.set(day.date, day);
      hasHistorical = true;
    }
  }

  const combined = Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const expectedDates = enumerateIsoDates(startUtc, endUtc);
  const missingDates = expectedDates.filter(iso => !byDate.has(iso));

  if (combined.length === 0) {
    throw new Error('No pudimos obtener el clima para las fechas del viaje.');
  }

  const result: TripWeatherResult = {
    days: combined,
    isHistoricalEstimate: !hasLive && hasHistorical,
    hasMixedHistorical: hasLive && hasHistorical,
    daysUntilTrip,
    daysUntilLiveForecast: Math.max(0, daysUntilTrip - 15),
    ...(missingDates.length > 0 ? { missingDates } : {})
  };

  if (missingDates.length === 0) {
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
