'use client';

import { CloudRain, Loader2, Thermometer } from 'lucide-react';
import React, { type JSX, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { config, getLower, getUpper, round } from '../../utils';
import { getRangeWeather } from './actions';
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
import { Slider } from '@/components/ui/slider';
import type { OutingRecommendation } from '@/lib/recommendation';

export default function SalidaForm(): JSX.Element {
  const [hoursOut, setHoursOut] = useState(4);
  const [result, setResult] = useState<OutingRecommendation | null>(null);
  const [isPending, startTransition] = useTransition();

  const handlePredict = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const data = await getRangeWeather(hoursOut);
        setResult(data);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : 'No se pudo calcular la predicción'
        );
      }
    });
  };

  const needsExtraUpper =
    result && result.outfitLowest.upper !== result.outfitStart.upper;
  const needsExtraLower =
    result && result.outfitLowest.lower !== result.outfitStart.lower;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Duración de tu salida</CardTitle>
          <CardDescription>
            Elegí cuántas horas vas a estar afuera para revisar el pronóstico
            horario real.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePredict} className="space-y-6">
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

            <Button type="submit" disabled={isPending} className="w-full sm:w-auto">
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Calcular recomendación
            </Button>
          </form>
        </CardContent>
      </Card>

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
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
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
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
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
                <p className="text-sm text-emerald-300">
                  La temperatura se mantiene pareja durante toda tu salida: no
                  necesitás llevar abrigo extra.
                </p>
              ) : (
                <p className="text-sm text-indigo-200">
                  Más tarde refresca: considerá sumar{' '}
                  <strong>
                    {getUpper(result.outfitLowest.upper).displayName}
                  </strong>
                  {needsExtraLower
                    ? ` y ${getLower(result.outfitLowest.lower).displayName}`
                    : ''}
                  .
                </p>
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
                    className="flex min-w-[74px] flex-col items-center gap-1.5 rounded-lg border border-border bg-secondary/30 p-3 text-center"
                  >
                    <span className="text-xs font-medium tabular-nums text-muted-foreground">
                      {h.hourLabel}
                    </span>
                    <WeatherIcon
                      name={h.info.icon}
                      className="h-5 w-5 text-indigo-300"
                    />
                    <span className="text-base font-semibold tabular-nums">
                      {round(h.temp)}°
                    </span>
                    <span className="text-[10px] tabular-nums text-muted-foreground">
                      ST {round(h.apparentTemp)}°
                    </span>
                    {h.precipProb >= 15 && (
                      <span className="text-[10px] tabular-nums text-sky-400">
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
