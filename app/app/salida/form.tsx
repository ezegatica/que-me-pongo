'use client';

import { AlertTriangle, CloudRain, Thermometer } from 'lucide-react';
import React, { type JSX, useMemo, useState } from 'react';
import { config, getLower, getUpper, round } from '../../utils';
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
import { Slider } from '@/components/ui/slider';
import {
  type ThermalLookupTable,
  computeOutingClient
} from '@/lib/recommendation-client';

export default function SalidaForm({
  table
}: {
  table: ThermalLookupTable;
}): JSX.Element {
  const { weather, loading, error, refresh } = useWeather();
  const [hoursOut, setHoursOut] = useState(4);

  const result = useMemo(() => {
    if (!weather) return null;
    return computeOutingClient(table, weather, hoursOut);
  }, [table, weather, hoursOut]);

  const needsExtraUpper =
    result && result.outfitLowest.upper !== result.outfitStart.upper;
  const needsExtraLower =
    result && result.outfitLowest.lower !== result.outfitStart.lower;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Duración de tu salida</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Tiempo afuera</span>
              <span className="text-lg font-semibold tabular-nums text-foreground">
                {hoursOut} {hoursOut === 1 ? 'hora' : 'horas'}
              </span>
            </div>
            <Slider
              min={1}
              max={config.rateLimits.maxHoursOut}
              step={1}
              value={[hoursOut]}
              onValueChange={([v]) => setHoursOut(v)}
            />
            <div className="flex justify-between text-[11px] tabular-nums text-muted-foreground">
              <span>1h</span>
              <span>6h</span>
              <span>{config.rateLimits.maxHoursOut}h</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {(error || (weather && !result)) && !loading && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center text-sm">
            <p className="text-muted-foreground">
              No pudimos obtener el pronóstico horario ahora.
            </p>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Reintentar
            </Button>
          </CardContent>
        </Card>
      )}

      {loading && !weather && <Skeleton className="h-56 w-full rounded-xl" />}

      {result && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">
                  Qué llevar para las próximas {result.hoursOut}h
                </CardTitle>
                {result.maxPrecipProb >= 40 && (
                  <Badge variant="sky">
                    <CloudRain className="h-3 w-3" />
                    Lluvia hasta {result.maxPrecipProb}%
                  </Badge>
                )}
              </div>
              <CardDescription className="flex items-center gap-2 tabular-nums">
                <Thermometer className="h-3.5 w-3.5" />
                ST entre {round(result.minSegment.apparentTemp)}°C (
                {result.minSegment.hourLabel}) y{' '}
                {round(result.maxSegment.apparentTemp)}°C (
                {result.maxSegment.hourLabel})
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-secondary/40 p-4">
                  <p className="text-xs text-muted-foreground">
                    Para salir ahora ({round(result.startApparentTemp)}°C ST)
                  </p>
                  <p className="mt-1 font-semibold text-foreground">
                    {getUpper(result.outfitStart.upper).displayName}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {getLower(result.outfitStart.lower).displayName}
                  </p>
                </div>

                <div className="rounded-lg border border-border bg-secondary/40 p-4">
                  <p className="text-xs text-muted-foreground">
                    En el momento más fresco (
                    {round(result.minSegment.apparentTemp)}°C ST ·{' '}
                    {result.minSegment.hourLabel})
                  </p>
                  <p className="mt-1 font-semibold text-foreground">
                    {getUpper(result.outfitLowest.upper).displayName}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {getLower(result.outfitLowest.lower).displayName}
                  </p>
                </div>
              </div>

              {!needsExtraUpper && !needsExtraLower ? (
                <p className="text-sm text-emerald-700 dark:text-emerald-300">
                  La temperatura se mantiene pareja durante toda tu salida: no
                  necesitás llevar abrigo extra.
                </p>
              ) : (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/45 bg-amber-500/15 px-3.5 py-2.5 text-sm font-medium text-amber-950 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-100">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <p>
                    Más tarde refresca: considerá sumar{' '}
                    <strong className="font-semibold underline decoration-amber-500/60 underline-offset-2">
                      {getUpper(result.outfitLowest.upper).displayName}
                    </strong>
                    {needsExtraLower
                      ? ` y ${getLower(result.outfitLowest.lower).displayName}`
                      : ''}
                    .
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Detalle hora por hora
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {result.hourly.map(h => (
                  <div
                    key={h.time}
                    className="flex min-w-[74px] flex-col items-center gap-1.5 rounded-lg border border-border bg-secondary/35 p-3 text-center"
                  >
                    <span className="text-xs font-medium tabular-nums text-muted-foreground">
                      {h.hourLabel}
                    </span>
                    <WeatherIcon
                      name={h.info.icon}
                      className="h-5 w-5 text-indigo-500 dark:text-indigo-300"
                    />
                    <span className="text-base font-semibold tabular-nums">
                      {round(h.temp)}°
                    </span>
                    <span className="text-[10px] tabular-nums text-muted-foreground">
                      ST {round(h.apparentTemp)}°
                    </span>
                    {h.precipProb >= 15 && (
                      <span className="text-[10px] tabular-nums text-sky-600 dark:text-sky-400">
                        {h.precipProb}%
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
