import { ArrowDown, ArrowRight, ArrowUp, Droplets, Wind } from 'lucide-react';
import React, { type JSX } from 'react';
import RefetcherButton from '../(components)/refetcher-button';
import WeatherAlerts from '../(components)/weather-alerts';
import { getUser, round } from '../utils';
import { WeatherIcon } from '@/components/weather-icon';
import { Skeleton } from '@/components/ui/skeleton';
import { getWeatherData } from '@/lib/weather';

export function InfobarSkeleton(): JSX.Element {
  return (
    <aside className="hidden border-l border-border bg-card/30 p-5 lg:fixed lg:bottom-0 lg:right-0 lg:top-0 lg:block lg:w-80 xl:w-96">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="mt-6 flex flex-col items-center gap-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-12 w-24" />
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="mt-6 grid grid-cols-3 gap-2">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>
    </aside>
  );
}

export default async function Infobar(): Promise<JSX.Element> {
  const { user } = await getUser();
  const weather = await getWeatherData(user.cityLat, user.cityLon);
  const nextHours = weather.hourly.slice(1, 10);

  return (
    <aside className="hidden border-l border-border bg-card/40 lg:fixed lg:bottom-0 lg:right-0 lg:top-0 lg:block lg:w-80 lg:overflow-y-auto xl:w-96">
      <header className="flex items-center justify-between border-b border-border px-5 py-4">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">
          Clima actual
        </h2>
        <RefetcherButton />
      </header>

      <WeatherAlerts weather={weather} />

      <div className="px-5 py-6 text-center">
        <p className="text-sm font-medium text-muted-foreground">
          {user.cityName}, {user.cityCountry}
        </p>
        <div className="mt-2 flex items-center justify-center gap-3">
          <WeatherIcon
            name={weather.current.info.icon}
            className="h-10 w-10 text-indigo-300"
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
            <Wind className="h-3.5 w-3.5 text-indigo-300" />
            <span className="tabular-nums">{weather.current.windSpeed} km/h</span>
          </div>
          <div className="flex items-center justify-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-2.5 py-2 text-xs text-muted-foreground">
            <Droplets className="h-3.5 w-3.5 text-sky-400" />
            <span className="tabular-nums">{weather.current.humidity}%</span>
          </div>
        </div>
      </div>

      <div className="border-t border-border px-4 py-4">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Próximas 9 horas
        </h3>
        <div className="grid grid-cols-3 gap-2">
          {nextHours.map((h, i) => {
            const prev = nextHours[i - 1]?.temp ?? weather.current.temp;
            const delta = round(h.temp) - round(prev);
            return (
              <div
                key={h.time}
                className="flex flex-col items-center gap-1 rounded-lg border border-border bg-secondary/30 px-2 py-3 text-center"
              >
                <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                  {h.hourLabel}
                </span>
                <WeatherIcon
                  name={h.info.icon}
                  className="h-5 w-5 text-indigo-300"
                />
                <span className="text-lg font-semibold tabular-nums text-foreground">
                  {round(h.temp)}°
                </span>
                <div className="flex items-center gap-1 text-[10px] tabular-nums">
                  {delta === 0 ? (
                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  ) : delta > 0 ? (
                    <span className="inline-flex items-center text-amber-300">
                      <ArrowUp className="h-3 w-3" />
                      {delta}°
                    </span>
                  ) : (
                    <span className="inline-flex items-center text-sky-300">
                      <ArrowDown className="h-3 w-3" />
                      {Math.abs(delta)}°
                    </span>
                  )}
                  {h.precipProb >= 20 && (
                    <span className="text-sky-400">{h.precipProb}%</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
