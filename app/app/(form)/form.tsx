'use client';

import type { Report } from '@prisma/client';
import { Check, Loader2 } from 'lucide-react';
import React, { type JSX, useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  Clothes,
  type LowerType,
  type Outfit,
  type UpperType
} from '../../utils';
import { Edit, Submit } from './actions';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useWeather } from '@/components/weather-provider';
import { cn } from '@/lib/utils';
import { buildWeatherSnapshot } from '@/lib/weather-types';

const UPPER_OPTIONS: Array<{ value: UpperType; label: string; hint: string }> = [
  {
    value: 'shirt',
    label: Clothes.Upper.shirt.displayName,
    hint: 'Liviano'
  },
  {
    value: 'hoodie',
    label: Clothes.Upper.hoodie.displayName,
    hint: 'Intermedio'
  },
  {
    value: 'jacket',
    label: Clothes.Upper.jacket.displayName,
    hint: 'Abrigo completo'
  }
];

const LOWER_OPTIONS: Array<{ value: LowerType; label: string; hint: string }> = [
  {
    value: 'shorts',
    label: Clothes.Lower.shorts.displayName,
    hint: 'Fresco'
  },
  {
    value: 'pants',
    label: Clothes.Lower.pants.displayName,
    hint: 'Cobertura total'
  }
];

export default function WeatherForm({
  report = undefined,
  onSubmit = () => {}
}: {
  report?: Report;
  onSubmit?: () => void;
}): JSX.Element {
  const { weather } = useWeather();

  const defaultFormData = useMemo(
    () =>
      (report
        ? {
            lower: report.lower as LowerType,
            upper: report.upper as UpperType
          }
        : {
            lower: null,
            upper: null
          }) as { upper: UpperType | null; lower: LowerType | null },
    [report]
  );

  const [formData, setFormData] = useState<{
    upper: UpperType | null;
    lower: LowerType | null;
  }>(defaultFormData);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.upper || !formData.lower) {
      toast.error('Elegí una prenda de arriba y una de abajo');
      return;
    }

    const validOutfit: Outfit = {
      upper: formData.upper,
      lower: formData.lower
    };

    startTransition(async () => {
      if (!report) {
        const snapshot = weather ? buildWeatherSnapshot(weather) : null;
        const res = await Submit(validOutfit, snapshot);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success('Outfit registrado con éxito');
        setFormData({ lower: null, upper: null });
      } else {
        if (
          report.lower === validOutfit.lower &&
          report.upper === validOutfit.upper
        ) {
          toast.info('Sin cambios. Cerrando edición.');
        } else {
          const res = await Edit(validOutfit, report.id);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success('Respuesta editada con éxito');
        }
      }
      onSubmit();
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-3">
        <p className="text-sm font-medium text-foreground">Parte de arriba</p>
        <RadioGroup
          value={formData.upper ?? ''}
          onValueChange={val =>
            setFormData(prev => ({
              ...prev,
              upper: val as UpperType
            }))
          }
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
        >
          {UPPER_OPTIONS.map(opt => {
            const selected = formData.upper === opt.value;
            return (
              <label
                key={opt.value}
                htmlFor={`upper-${opt.value}`}
                className={cn(
                  'relative flex cursor-pointer items-center gap-3 rounded-lg border p-3.5 transition-colors',
                  selected
                    ? 'border-indigo-500 bg-indigo-500/15 text-foreground'
                    : 'border-border bg-secondary/35 text-muted-foreground hover:bg-secondary/70 hover:text-foreground'
                )}
              >
                <RadioGroupItem
                  value={opt.value}
                  id={`upper-${opt.value}`}
                  className="sr-only"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-tight text-foreground">
                    {opt.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {opt.hint}
                  </p>
                </div>
                {selected && (
                  <Check className="h-4 w-4 shrink-0 text-indigo-500 dark:text-indigo-400" />
                )}
              </label>
            );
          })}
        </RadioGroup>
      </div>

      <div className="space-y-3">
        <p className="text-sm font-medium text-foreground">Parte de abajo</p>
        <RadioGroup
          value={formData.lower ?? ''}
          onValueChange={val =>
            setFormData(prev => ({
              ...prev,
              lower: val as LowerType
            }))
          }
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
        >
          {LOWER_OPTIONS.map(opt => {
            const selected = formData.lower === opt.value;
            return (
              <label
                key={opt.value}
                htmlFor={`lower-${opt.value}`}
                className={cn(
                  'relative flex cursor-pointer items-center gap-3 rounded-lg border p-3.5 transition-colors',
                  selected
                    ? 'border-indigo-500 bg-indigo-500/15 text-foreground'
                    : 'border-border bg-secondary/35 text-muted-foreground hover:bg-secondary/70 hover:text-foreground'
                )}
              >
                <RadioGroupItem
                  value={opt.value}
                  id={`lower-${opt.value}`}
                  className="sr-only"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-tight text-foreground">
                    {opt.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {opt.hint}
                  </p>
                </div>
                {selected && (
                  <Check className="h-4 w-4 shrink-0 text-indigo-500 dark:text-indigo-400" />
                )}
              </label>
            );
          })}
        </RadioGroup>
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={
          isPending ||
          !formData.upper ||
          !formData.lower ||
          (!report && !weather)
        }
        className="w-full sm:w-auto"
      >
        {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
        {report
          ? 'Guardar cambios'
          : !weather
          ? 'Cargando clima...'
          : 'Registrar outfit'}
      </Button>
    </form>
  );
}
