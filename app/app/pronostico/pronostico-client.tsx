'use client';

import { ArrowDown, ArrowRight, ArrowUp, Droplets, Wind } from 'lucide-react';
import React, { type JSX } from 'react';
import WeatherAlerts from '../../(components)/weather-alerts';
import { getDayLong, round } from '../../utils';
import { useWeather } from '@/components/weather-provider';
import { WeatherIcon } from '@/components/weather-icon';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function PronosticoClient(): JSX.Element {
  const { city, weather, loading, error, refresh } = useWeather();

  if (error && !weather) {
    return (
      <Card className="mx-auto max-w-3xl">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center text-sm">
          <p className="text-muted-foreground">
            No pudimos obtener el pronóstico ahora.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={refresh}>
            Reintentar
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (loading && !weather) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    );
  }

  if (!weather) return <></>;
  const nextHours = weather.hourly.slice(1, 13);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <WeatherAlerts weather={weather} />

      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-6 text-center">
          <p className="text-sm font-medium text-muted-foreground">
            {city.name}, {city.country}
          </p>
          <div className="flex items-center gap-3">
            <WeatherIcon
              name={weather.current.info.icon}
              className="h-10 w-10 text-indigo-500 dark:text-indigo-300"
            />
            <span className="text-5xl font-semibold tabular-nums">
              {round(weather.current.temp)}°
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {weather.current.info.description} · ST{' '}
            <span className="tabular-nums text-foreground">
              {round(weather.current.apparentTemp)}°C
            </span>
          </p>
          <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Wind className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-300" />
              {weather.current.windSpeed} km/h
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Droplets className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
              {weather.current.humidity}%
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Próximas 12 horas</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {nextHours.map((h, i) => {
              const prev = nextHours[i - 1]?.temp ?? weather.current.temp;
              const delta = round(h.temp) - round(prev);
              return (
                <div
                  key={h.time}
                  className="flex flex-col items-center gap-1 rounded-lg border border-border bg-secondary/35 p-3 text-center"
                >
                  <span className="text-xs font-medium tabular-nums text-muted-foreground">
                    {h.hourLabel}
                  </span>
                  <WeatherIcon
                    name={h.info.icon}
                    className="h-5 w-5 text-indigo-500 dark:text-indigo-300"
                  />
                  <span className="text-lg font-semibold tabular-nums">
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
                  </div>
                  {h.precipProb >= 20 && (
                    <span className="text-[10px] tabular-nums text-sky-600 dark:text-sky-400">
                      {h.precipProb}%
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Próximos 7 días</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {weather.daily.map(d => (
            <div
              key={d.date}
              className="flex items-center justify-between gap-3 py-2.5 text-sm"
            >
              <span className="w-28 capitalize text-foreground">
                {getDayLong(d.date)}
              </span>
              <div className="flex items-center gap-2 text-muted-foreground">
                <WeatherIcon
                  name={d.info.icon}
                  className="h-4 w-4 text-indigo-500 dark:text-indigo-300"
                />
                <span className="hidden text-xs sm:inline">
                  {d.info.description}
                </span>
              </div>
              <span className="w-12 text-right text-xs tabular-nums text-sky-600 dark:text-sky-400">
                {d.precipProbMax >= 20 ? `${d.precipProbMax}%` : ''}
              </span>
              <span className="w-24 text-right font-medium tabular-nums">
                {round(d.tempMin)}° / {round(d.tempMax)}°
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
