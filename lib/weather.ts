export type WeatherIconName =
  | 'sun'
  | 'moon'
  | 'cloud-sun'
  | 'cloud-moon'
  | 'cloud'
  | 'cloud-fog'
  | 'cloud-drizzle'
  | 'cloud-rain'
  | 'cloud-lightning'
  | 'snowflake';

export interface WmoInfo {
  description: string;
  icon: WeatherIconName;
  isRaining: boolean;
}

export interface CurrentWeather {
  time: string;
  temp: number;
  apparentTemp: number;
  humidity: number;
  pressure: number;
  windSpeed: number;
  windDeg: number;
  precipitation: number;
  weatherCode: number;
  isDay: boolean;
  info: WmoInfo;
}

export interface HourlyWeatherPoint {
  time: string; // ISO local time string from Open-Meteo
  hourLabel: string; // e.g. "14:00"
  temp: number;
  apparentTemp: number;
  precipProb: number;
  precipitation: number;
  windSpeed: number;
  weatherCode: number;
  isDay: boolean;
  info: WmoInfo;
}

export interface DailyWeatherPoint {
  date: string; // YYYY-MM-DD
  tempMin: number;
  tempMax: number;
  apparentMin: number;
  apparentMax: number;
  precipProbMax: number;
  weatherCode: number;
  info: WmoInfo;
}

export interface WeatherBundle {
  timezone: string;
  utcOffsetSeconds: number;
  current: CurrentWeather;
  hourly: HourlyWeatherPoint[]; // Next 24h starting from current hour
  daily: DailyWeatherPoint[];
}

export interface TripWeatherResult {
  days: DailyWeatherPoint[];
  isHistoricalEstimate: boolean;
  daysUntilTrip: number;
  daysUntilLiveForecast: number;
}

export interface CityResult {
  name: string;
  lat: number;
  lon: number;
  country: string;
  state?: string;
}

export function wmoCodeToInfo(code: number, isDay = true): WmoInfo {
  if (code === 0) {
    return {
      description: isDay ? 'Despejado' : 'Noche despejada',
      icon: isDay ? 'sun' : 'moon',
      isRaining: false
    };
  }
  if (code === 1 || code === 2) {
    return {
      description:
        code === 1 ? 'Mayormente despejado' : 'Parcialmente nublado',
      icon: isDay ? 'cloud-sun' : 'cloud-moon',
      isRaining: false
    };
  }
  if (code === 3) {
    return { description: 'Nublado', icon: 'cloud', isRaining: false };
  }
  if (code === 45 || code === 48) {
    return { description: 'Niebla', icon: 'cloud-fog', isRaining: false };
  }
  if (code >= 51 && code <= 57) {
    return {
      description: 'Llovizna',
      icon: 'cloud-drizzle',
      isRaining: true
    };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { description: 'Lluvia', icon: 'cloud-rain', isRaining: true };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { description: 'Nieve', icon: 'snowflake', isRaining: false };
  }
  if (code >= 95) {
    return {
      description: 'Tormenta eléctrica',
      icon: 'cloud-lightning',
      isRaining: true
    };
  }
  return { description: 'Variable', icon: 'cloud', isRaining: false };
}

export function weatherCacheTag(lat: number, lon: number): string {
  return `weather:${lat.toFixed(2)}:${lon.toFixed(2)}`;
}

function formatHourFromIso(iso: string): string {
  // Open-Meteo returns local times like "2026-12-19T14:00"
  const parts = iso.split('T');
  return parts[1]?.slice(0, 5) ?? iso;
}

export async function getWeatherData(
  lat: number,
  lon: number
): Promise<WeatherBundle> {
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

  const res = await fetch(url.toString(), {
    next: {
      revalidate: 1800,
      tags: [weatherCacheTag(lat, lon)]
    }
  });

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
      info: wmoCodeToInfo(code, true)
    };
  });

  const isDay = Boolean(data.current.is_day);

  return {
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
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function getTripForecast(
  lat: number,
  lon: number,
  startDate: Date,
  endDate: Date
): Promise<TripWeatherResult> {
  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const startUtc = new Date(
    Date.UTC(
      startDate.getUTCFullYear(),
      startDate.getUTCMonth(),
      startDate.getUTCDate()
    )
  );
  const endUtc = new Date(
    Date.UTC(
      endDate.getUTCFullYear(),
      endDate.getUTCMonth(),
      endDate.getUTCDate()
    )
  );

  const msPerDay = 86_400_000;
  const daysUntilTrip = Math.ceil(
    (startUtc.getTime() - todayUtc.getTime()) / msPerDay
  );
  const maxLiveDate = new Date(todayUtc.getTime() + 15 * msPerDay);

  // If trip ends within the 16-day live forecast window and hasn't completely ended before today - 1
  if (startUtc <= maxLiveDate && endUtc >= todayUtc) {
    const queryStart = startUtc < todayUtc ? todayUtc : startUtc;
    const queryEnd = endUtc > maxLiveDate ? maxLiveDate : endUtc;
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
    url.searchParams.set('start_date', toIsoDate(queryStart));
    url.searchParams.set('end_date', toIsoDate(queryEnd));
    url.searchParams.set('timezone', 'auto');

    const res = await fetch(url.toString(), {
      next: {
        revalidate: 3600,
        tags: [`trip-weather:${lat.toFixed(2)}:${lon.toFixed(2)}`]
      }
    });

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
        const days: DailyWeatherPoint[] = data.daily.time.map((date, i) => {
          const code = data.daily!.weather_code[i] ?? 0;
          return {
            date,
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
            precipProbMax: data.daily!.precipitation_probability_max[i] ?? 0,
            weatherCode: code,
            info: wmoCodeToInfo(code, true)
          };
        });
        return {
          days,
          isHistoricalEstimate: false,
          daysUntilTrip,
          daysUntilLiveForecast: 0
        };
      }
    }
  }

  // Otherwise use same dates from previous year via Open-Meteo Archive API
  const histStart = new Date(startUtc);
  const histEnd = new Date(endUtc);
  while (histEnd >= todayUtc) {
    histStart.setUTCFullYear(histStart.getUTCFullYear() - 1);
    histEnd.setUTCFullYear(histEnd.getUTCFullYear() - 1);
  }

  // Clamp very long historical ranges to 30 days max
  if ((histEnd.getTime() - histStart.getTime()) / msPerDay > 30) {
    histEnd.setTime(histStart.getTime() + 30 * msPerDay);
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
  archiveUrl.searchParams.set('start_date', toIsoDate(histStart));
  archiveUrl.searchParams.set('end_date', toIsoDate(histEnd));
  archiveUrl.searchParams.set('timezone', 'auto');

  const res = await fetch(archiveUrl.toString(), {
    next: { revalidate: 86400 }
  });

  if (!res.ok) {
    return {
      days: [],
      isHistoricalEstimate: true,
      daysUntilTrip,
      daysUntilLiveForecast: Math.max(0, daysUntilTrip - 15)
    };
  }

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

  const days: DailyWeatherPoint[] = (data.daily?.time ?? []).map((date, i) => {
    const code = data.daily!.weather_code[i] ?? 0;
    const precipMm = data.daily!.precipitation_sum[i] ?? 0;
    return {
      date,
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
      info: wmoCodeToInfo(code, true)
    };
  });

  return {
    days,
    isHistoricalEstimate: true,
    daysUntilTrip,
    daysUntilLiveForecast: Math.max(0, daysUntilTrip - 15)
  };
}

export async function searchCity(query: string): Promise<CityResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', trimmed);
  url.searchParams.set('count', '6');
  url.searchParams.set('language', 'es');
  url.searchParams.set('format', 'json');

  const res = await fetch(url.toString(), {
    next: { revalidate: 604800, tags: ['city-search'] }
  });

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

export async function reverseSearchCity(
  lat: number,
  lon: number
): Promise<CityResult | null> {
  const url = new URL(
    'https://api.bigdatacloud.net/data/reverse-geocode-client'
  );
  url.searchParams.set('latitude', lat.toString());
  url.searchParams.set('longitude', lon.toString());
  url.searchParams.set('localityLanguage', 'es');

  const res = await fetch(url.toString(), {
    next: { revalidate: 604800, tags: ['city-reverse-search'] }
  });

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
