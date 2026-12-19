'use client';

import React, {
  type JSX,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState
} from 'react';
import { fetchWeatherClient } from '@/lib/weather-client';
import type { CityResult, WeatherBundle } from '@/lib/weather-types';

interface WeatherContextValue {
  city: CityResult;
  weather: WeatherBundle | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const WeatherContext = createContext<WeatherContextValue | null>(null);

export function WeatherProvider({
  city,
  children
}: {
  city: CityResult;
  children: React.ReactNode;
}): JSX.Element {
  const [weather, setWeather] = useState<WeatherBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (force = false) => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchWeatherClient(city.lat, city.lon, force);
        setWeather(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar el clima ahora.'
        );
      } finally {
        setLoading(false);
      }
    },
    [city.lat, city.lon]
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const refresh = useCallback(() => load(true), [load]);

  return (
    <WeatherContext.Provider value={{ city, weather, loading, error, refresh }}>
      {children}
    </WeatherContext.Provider>
  );
}

export function useWeather(): WeatherContextValue {
  const ctx = useContext(WeatherContext);
  if (!ctx) {
    throw new Error('useWeather debe usarse dentro de WeatherProvider');
  }
  return ctx;
}
