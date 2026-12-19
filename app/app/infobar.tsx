'use client';

import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Droplets,
  RefreshCw,
  Wind
} from 'lucide-react';
import React, { type JSX } from 'react';
import { toast } from 'sonner';
import WeatherAlerts from '../(components)/weather-alerts';
import { round } from '../utils';
import { useWeather } from '@/components/weather-provider';
import { WeatherIcon } from '@/components/weather-icon';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export default function Infobar(): JSX.Element {
  const { city, weather, loading, error, refresh } = useWeather();

  const handleRefresh = async () => {
    await refresh();
    toast.success('Clima actualizado');
  };

  return (
    <aside className="hidden border-l border-border bg-card/60 lg:fixed lg:bottom-0 lg:right-0 lg:top-0 lg:block lg:w-80 lg:overflow-y-auto xl:w-96">
      <header className="flex items-center justify-between border-b border-border px-5 py-4">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">
          Clima actual
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={loading}
          onClick={handleRefresh}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Cargando' : 'Actualizar'}</span>
        </Button>
      </header>

      {error && !weather && (
        <div className="m-4 space-y-3 rounded-lg border border-border bg-secondary/40 p-4 text-center text-sm">
          <p className="text-muted-foreground">
            No pudimos obtener el clima en este momento.
          </p>
          <Button type="button" size="sm" variant="outline" onClick={refresh}>
            Reintentar
          </Button>
        </div>
      )}

      {!weather && !error && (
        <div className="p-5">
          <div className="mt-4 flex flex-col items-center gap-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-12 w-24" />
            <Skeleton className="h-4 w-32" />
          </div>
          <div className="mt-6 grid grid-cols-3 gap-2">
            {Array.from({ length: 9 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-lg" />
            ))}
          </div>
        </div>
      )}

      {weather && (
        <>
          <WeatherAlerts weather={weather} />

          <div className="px-5 py-6 text-center">
            <p className="text-sm font-medium text-muted-foreground">
              {city.name}, {city.country}
            </p>
            <div className="mt-2 flex items-center justify-center gap-3">
              <WeatherIcon
                name={weather.current.info.icon}
                className="h-10 w-10 text-indigo-500 dark:text-indigo-300"
              />
              <span
                className="text-5xl font-semibold tracking-tight tabular-nums text-foreground"
                title={`${weather.current.temp}°C`}
              >
                {round(weather.current.temp)}°
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {weather.current.info.description} · ST{' '}
              <span className="font-medium tabular-nums text-foreground">
                {round(weather.current.apparentTemp)}°C
              </span>
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="flex items-center justify-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-2.5 py-2 text-xs text-muted-foreground">
                <Wind className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-300" />
                <span className="tabular-nums">
                  {weather.current.windSpeed} km/h
                </span>
              </div>
              <div className="flex items-center justify-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-2.5 py-2 text-xs text-muted-foreground">
                <Droplets className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
                <span className="tabular-nums">
                  {weather.current.humidity}%
                </span>
              </div>
            </div>
          </div>

          <div className="border-t border-border px-4 py-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Próximas 9 horas
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {weather.hourly.slice(1, 10).map((h, i, arr) => {
                const prev = arr[i - 1]?.temp ?? weather.current.temp;
                const delta = round(h.temp) - round(prev);
                return (
                  <div
                    key={h.time}
                    className="flex flex-col items-center gap-1 rounded-lg border border-border bg-secondary/35 px-2 py-3 text-center"
                  >
                    <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                      {h.hourLabel}
                    </span>
                    <WeatherIcon
                      name={h.info.icon}
                      className="h-5 w-5 text-indigo-500 dark:text-indigo-300"
                    />
                    <span className="text-lg font-semibold tabular-nums text-foreground">
                      {round(h.temp)}°
                    </span>
                    <div className="flex items-center gap-1 text-[10px] tabular-nums">
                      {delta === 0 ? (
                        <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      ) : delta > 0 ? (
                        <span className="inline-flex items-center text-amber-600 dark:text-amber-300">
                          <ArrowUp className="h-3 w-3" />
                          {delta}°
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-sky-600 dark:text-sky-300">
                          <ArrowDown className="h-3 w-3" />
                          {Math.abs(delta)}°
                        </span>
                      )}
                      {h.precipProb >= 20 && (
                        <span className="text-sky-600 dark:text-sky-400">
                          {h.precipProb}%
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
