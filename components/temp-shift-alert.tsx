'use client';

import { TrendingDown, TrendingUp } from 'lucide-react';
import React, { type JSX } from 'react';
import { round } from '@/app/utils';
import type { WeatherBundle } from '@/lib/weather-types';

const SHIFT_THRESHOLD = 7;

export function TempShiftAlert({
  weather
}: {
  weather: WeatherBundle;
}): JSX.Element | null {
  const today = weather.daily[0];
  const tomorrow = weather.daily[1];
  if (!today || !tomorrow) return null;

  const maxDiff = round(tomorrow.tempMax) - round(today.tempMax);
  const minDiff = round(tomorrow.tempMin) - round(today.tempMin);

  const useMax = Math.abs(maxDiff) >= Math.abs(minDiff);
  const diff = useMax ? maxDiff : minDiff;
  if (Math.abs(diff) < SHIFT_THRESHOLD) return null;

  const metric = useMax ? 'la máxima' : 'la mínima';
  const from = useMax ? round(today.tempMax) : round(today.tempMin);
  const to = useMax ? round(tomorrow.tempMax) : round(tomorrow.tempMin);
  const drops = diff < 0;

  return (
    <div
      className={
        drops
          ? 'flex items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-900 dark:bg-sky-950/40 dark:text-sky-100'
          : 'flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100'
      }
    >
      {drops ? (
        <TrendingDown className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
      ) : (
        <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
      )}
      <p className="leading-snug">
        <strong>Cambio brusco mañana:</strong> {metric}{' '}
        {drops ? 'baja' : 'sube'}{' '}
        <span className="tabular-nums font-medium">{Math.abs(diff)}°C</span>{' '}
        respecto a hoy (<span className="tabular-nums">{from}° → {to}°</span>).
      </p>
    </div>
  );
}
