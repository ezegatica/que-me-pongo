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
  time: string;
  hourLabel: string;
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
  isHistorical?: boolean;
}

export interface WeatherBundle {
  timezone: string;
  utcOffsetSeconds: number;
  current: CurrentWeather;
  hourly: HourlyWeatherPoint[];
  daily: DailyWeatherPoint[];
}

export interface WeatherSnapshot {
  temp: number;
  apparentTemp: number;
  tempMin: number;
  tempMax: number;
  humidity: number;
  pressure: number;
  windSpeed: number;
  windDeg: number;
  precipProb: number;
  weatherCode: number;
  weatherIcon: string;
  utcOffsetSeconds: number;
}

export interface TripWeatherResult {
  days: DailyWeatherPoint[];
  isHistoricalEstimate: boolean;
  hasMixedHistorical: boolean;
  daysUntilTrip: number;
  daysUntilLiveForecast: number;
  missingDates?: string[];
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

export function buildWeatherSnapshot(weather: WeatherBundle): WeatherSnapshot {
  const todayDaily = weather.daily[0];
  return {
    temp: weather.current.temp,
    apparentTemp: weather.current.apparentTemp,
    tempMin: todayDaily?.tempMin ?? weather.current.temp,
    tempMax: todayDaily?.tempMax ?? weather.current.temp,
    humidity: weather.current.humidity,
    pressure: weather.current.pressure,
    windSpeed: weather.current.windSpeed,
    windDeg: weather.current.windDeg,
    precipProb: weather.hourly[0]?.precipProb ?? 0,
    weatherCode: weather.current.weatherCode,
    weatherIcon: weather.current.info.icon,
    utcOffsetSeconds: weather.utcOffsetSeconds
  };
}
