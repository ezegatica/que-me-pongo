'use client';

import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Droplets,
  Loader2,
  Wind
} from 'lucide-react';
import React, { type JSX, useEffect, useState } from 'react';
import WeatherAlerts from '../../(components)/weather-alerts';
import { getDayLong, getLower, getUpper, round } from '../../utils';
import { CityPicker } from '@/components/city-picker';
import { TempShiftAlert } from '@/components/temp-shift-alert';
import { useWeather } from '@/components/weather-provider';
import { WeatherIcon } from '@/components/weather-icon';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  type ThermalLookupTable,
  lookupOutfit
} from '@/lib/recommendation-client';
import { fetchWeatherClient } from '@/lib/weather-client';
import type { CityResult, WeatherBundle } from '@/lib/weather-types';

export function PronosticoClient({
  table
}: {
  table: ThermalLookupTable;
}): JSX.Element {
  const { city, weather, loading, error, refresh } = useWeather();
  const [dayA, setDayA] = useState(0);
  const [dayB, setDayB] = useState(1);
  const [otherCity, setOtherCity] = useState<CityResult | null>(null);
  const [otherWeather, setOtherWeather] = useState<WeatherBundle | null>(null);
  const [loadingOther, setLoadingOther] = useState(false);

  useEffect(() => {
    if (!otherCity) {
      setOtherWeather(null);
      return;
    }
    let cancelled = false;
    setLoadingOther(true);
    fetchWeatherClient(otherCity.lat, otherCity.lon, false)
      .then(data => {
        if (!cancelled) setOtherWeather(data);
      })
      .catch(() => {
        if (!cancelled) setOtherWeather(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingOther(false);
      });
    return () => {
      cancelled = true;
    };
  }, [otherCity]);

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
  const firstDay = weather.daily[dayA] ?? weather.daily[0];
  const secondDay = weather.daily[dayB] ?? weather.daily[1] ?? weather.daily[0];
  const selectCls =
    'h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm text-foreground capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <TempShiftAlert weather={weather} />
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

      {/* Comparador */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Comparar</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="days">
            <TabsList>
              <TabsTrigger value="days">2 días</TabsTrigger>
              <TabsTrigger value="cities">2 ciudades</TabsTrigger>
            </TabsList>

            <TabsContent value="days" className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  { val: dayA, setter: setDayA, day: firstDay, key: 'a' },
                  { val: dayB, setter: setDayB, day: secondDay, key: 'b' }
                ].map(slot => {
                  const rec = lookupOutfit(
                    table,
                    (slot.day.apparentMin + slot.day.apparentMax) / 2
                  );
                  return (
                    <div
                      key={slot.key}
                      className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4"
                    >
                      <select
                        value={slot.val}
                        onChange={e => slot.setter(Number(e.target.value))}
                        className={selectCls}
                        aria-label={`Elegir día ${slot.key.toUpperCase()}`}
                      >
                        {weather.daily.map((d, idx) => (
                          <option key={d.date} value={idx}>
                            {getDayLong(d.date)}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <WeatherIcon
                            name={slot.day.info.icon}
                            className="h-5 w-5 text-indigo-500 dark:text-indigo-300"
                          />
                          <span className="text-xl font-semibold tabular-nums">
                            {round(slot.day.tempMin)}° /{' '}
                            {round(slot.day.tempMax)}°
                          </span>
                        </div>
                        {slot.day.precipProbMax >= 20 && (
                          <span className="text-xs tabular-nums text-sky-600 dark:text-sky-400">
                            {slot.day.precipProbMax}% lluvia
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {getUpper(rec.upper).displayName} +{' '}
                        {getLower(rec.lower).displayName}
                      </p>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs tabular-nums text-muted-foreground">
                Diferencia en máxima:{' '}
                <strong className="text-foreground">
                  {round(secondDay.tempMax) - round(firstDay.tempMax) > 0
                    ? '+'
                    : ''}
                  {round(secondDay.tempMax) - round(firstDay.tempMax)}°C
                </strong>
              </p>
            </TabsContent>

            <TabsContent value="cities" className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-border bg-secondary/30 p-4">
                  <p className="text-sm font-medium text-foreground">
                    {city.name}, {city.country}
                  </p>
                  <div className="flex items-center gap-2">
                    <WeatherIcon
                      name={weather.current.info.icon}
                      className="h-5 w-5 text-indigo-500 dark:text-indigo-300"
                    />
                    <span className="text-2xl font-semibold tabular-nums">
                      {round(weather.current.temp)}°
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      ST {round(weather.current.apparentTemp)}°
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {(() => {
                      const rec = lookupOutfit(
                        table,
                        weather.current.apparentTemp
                      );
                      return `${getUpper(rec.upper).displayName} + ${
                        getLower(rec.lower).displayName
                      }`;
                    })()}
                  </p>
                </div>

                <div className="space-y-2 rounded-lg border border-border bg-secondary/30 p-4">
                  <CityPicker
                    value={otherCity}
                    onSelect={setOtherCity}
                    placeholder="Elegí otra ciudad..."
                  />
                  {loadingOther && (
                    <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Cargando clima...
                    </div>
                  )}
                  {!loadingOther && otherWeather && (
                    <>
                      <div className="flex items-center gap-2">
                        <WeatherIcon
                          name={otherWeather.current.info.icon}
                          className="h-5 w-5 text-indigo-500 dark:text-indigo-300"
                        />
                        <span className="text-2xl font-semibold tabular-nums">
                          {round(otherWeather.current.temp)}°
                        </span>
                        <span className="text-xs tabular-nums text-muted-foreground">
                          ST {round(otherWeather.current.apparentTemp)}°
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {(() => {
                          const rec = lookupOutfit(
                            table,
                            otherWeather.current.apparentTemp
                          );
                          return `${getUpper(rec.upper).displayName} + ${
                            getLower(rec.lower).displayName
                          }`;
                        })()}
                      </p>
                    </>
                  )}
                </div>
              </div>
              {otherWeather && (
                <p className="text-xs tabular-nums text-muted-foreground">
                  Diferencia térmica vs {city.name}:{' '}
                  <strong className="text-foreground">
                    {round(otherWeather.current.apparentTemp) -
                      round(weather.current.apparentTemp) >
                    0
                      ? '+'
                      : ''}
                    {round(otherWeather.current.apparentTemp) -
                      round(weather.current.apparentTemp)}
                    °C
                  </strong>
                </p>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
