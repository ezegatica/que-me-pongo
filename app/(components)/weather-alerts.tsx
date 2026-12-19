'use client';

import { CloudRain, X } from 'lucide-react';
import React, { type JSX, useState } from 'react';
import type { WeatherBundle } from '@/lib/weather-types';

export default function WeatherAlerts({
  weather
}: {
  weather: WeatherBundle;
}): JSX.Element {
  const [show, setShow] = useState(true);
  const nextRain = weather.hourly
    .slice(0, 4)
    .find(h => h.info.isRaining || h.precipProb >= 55);

  const isRainingNow = weather.current.info.isRaining;
  if ((!isRainingNow && !nextRain) || !show) return <></>;

  return (
    <div className="mx-3 mt-3 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-900 dark:bg-sky-950/50 dark:text-sky-100">
      <div className="flex items-start gap-2.5">
        <CloudRain className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
        <p className="flex-1 leading-relaxed">
          {isRainingNow
            ? 'Está lloviendo ahora mismo. Considerá llevar paraguas o piloto.'
            : `Probabilidad de lluvia (${nextRain!.precipProb}%) cerca de las ${nextRain!.hourLabel}.`}
        </p>
        <button
          type="button"
          onClick={() => setShow(false)}
          className="rounded p-0.5 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
          aria-label="Cerrar alerta"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
