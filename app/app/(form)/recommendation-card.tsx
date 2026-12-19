'use client';

import { CalendarClock, Shirt, Sparkles } from 'lucide-react';
import Link from 'next/link';
import React, { type JSX } from 'react';
import { getLower, getUpper, round } from '../../utils';
import { TempShiftAlert } from '@/components/temp-shift-alert';
import { useWeather } from '@/components/weather-provider';
import { WeatherIcon } from '@/components/weather-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  type ConfidenceLevel,
  type ThermalLookupTable,
  lookupOutfit
} from '@/lib/recommendation-client';

const CONFIDENCE_META: Record<
  ConfidenceLevel,
  { label: string; variant: 'success' | 'default' | 'warning' | 'secondary' }
> = {
  high: { label: 'Confianza alta', variant: 'success' },
  medium: { label: 'Confianza media', variant: 'default' },
  low: { label: 'Confianza baja', variant: 'warning' },
  initial: { label: 'Sugerencia inicial', variant: 'secondary' }
};

export function RecommendationCard({
  table,
  profileName
}: {
  table: ThermalLookupTable;
  profileName: string;
}): JSX.Element {
  const { city, weather, loading, error, refresh } = useWeather();

  if (error && !weather) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-8 text-center text-sm">
          <p className="text-muted-foreground">
            No pudimos obtener el clima de {city.name} ahora.
          </p>
          <Button type="button" size="sm" variant="outline" onClick={refresh}>
            Reintentar
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (loading && !weather) {
    return <Skeleton className="h-44 w-full rounded-xl" />;
  }

  if (!weather) {
    return <Skeleton className="h-44 w-full rounded-xl" />;
  }

  const recommendation = lookupOutfit(table, weather.current.apparentTemp);
  const upper = getUpper(recommendation.upper);
  const lower = getLower(recommendation.lower);
  const confMeta = CONFIDENCE_META[recommendation.confidence];

  return (
    <div className="space-y-3">
      <TempShiftAlert weather={weather} />
      <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            <CardTitle className="text-base">
              Qué ponerte ahora · {profileName}
            </CardTitle>
          </div>
          <Badge variant={confMeta.variant}>{confMeta.label}</Badge>
        </div>
        <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            {city.name}, {city.country}
          </span>
          <span>·</span>
          <span className="inline-flex items-center gap-1 tabular-nums text-foreground">
            <WeatherIcon
              name={weather.current.info.icon}
              className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-300"
            />
            {round(weather.current.temp)}°C
          </span>
          <span>
            (ST{' '}
            <span className="tabular-nums text-foreground">
              {round(weather.current.apparentTemp)}°C
            </span>
            )
          </span>
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-lg border border-border bg-secondary/40 p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
              <Shirt className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Arriba
              </p>
              <p className="text-base font-semibold text-foreground">
                {upper.displayName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-border bg-secondary/40 p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
              <span className="text-sm font-bold">↓</span>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Abajo
              </p>
              <p className="text-base font-semibold text-foreground">
                {lower.displayName}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {recommendation.isInitialSuggestion
              ? 'Todavía no tenés registros cerca de esta sensación térmica. Estimación inicial según tu sensibilidad.'
              : recommendation.usedFallbackProfile
              ? `Pocos datos en "${profileName}". Usando tu perfil "${recommendation.fallbackProfileName}" (${recommendation.sampleCount} registros).`
              : `Basado en ${recommendation.sampleCount} registro${
                  recommendation.sampleCount === 1 ? '' : 's'
                } cercano${recommendation.sampleCount === 1 ? '' : 's'}${
                  recommendation.avgTemp !== null
                    ? ` (~${recommendation.avgTemp}°C)`
                    : ''
                }.`}
          </span>
          <Button asChild variant="ghost" size="sm" className="h-7 px-2">
            <Link href="/app/salida">
              <CalendarClock className="h-3.5 w-3.5" />
              Planificar salida
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
    </div>
  );
}
