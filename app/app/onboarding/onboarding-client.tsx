'use client';

import { Flame, Loader2, Snowflake, Thermometer } from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, { type JSX, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { completeOnboardingAction } from './actions';
import { CityPicker } from '@/components/city-picker';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { ThermalSensitivity } from '@/lib/recommendation';
import type { CityResult } from '@/lib/weather';

const SENSITIVITIES: Array<{
  value: ThermalSensitivity;
  label: string;
  desc: string;
  Icon: typeof Thermometer;
}> = [
  {
    value: 'cold',
    label: 'Friolento/a',
    desc: 'Suelo abrigarme antes que el resto',
    Icon: Snowflake
  },
  {
    value: 'normal',
    label: 'Normal',
    desc: 'Ni tan friolento ni tan caluroso',
    Icon: Thermometer
  },
  {
    value: 'warm',
    label: 'Caluroso/a',
    desc: 'Suelo andar más desabrigado',
    Icon: Flame
  }
];

export function OnboardingClient({
  initialCity,
  initialSensitivity
}: {
  initialCity: CityResult;
  initialSensitivity: ThermalSensitivity;
}): JSX.Element {
  const router = useRouter();
  const [city, setCity] = useState<CityResult>(initialCity);
  const [sensitivity, setSensitivity] =
    useState<ThermalSensitivity>(initialSensitivity);
  const [isPending, startTransition] = useTransition();

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        await completeOnboardingAction({
          city,
          thermalSensitivity: sensitivity
        });
        toast.success('¡Todo listo! Ya podés empezar.');
        router.push('/app');
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : 'No se pudo guardar tu configuración'
        );
      }
    });
  };

  return (
    <Card className="mx-auto max-w-xl">
      <CardHeader>
        <CardTitle>Configuración inicial</CardTitle>
        <CardDescription>
          Solo dos datos para darte mejores recomendaciones desde el primer día.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleFinish} className="space-y-6">
          <div className="space-y-2">
            <Label>¿En qué ciudad estás?</Label>
            <CityPicker value={city} onSelect={setCity} />
          </div>

          <div className="space-y-2">
            <Label>¿Cómo te sentís respecto al clima?</Label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {SENSITIVITIES.map(item => {
                const active = sensitivity === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setSensitivity(item.value)}
                    className={cn(
                      'flex flex-col items-start gap-1.5 rounded-lg border p-3.5 text-left transition',
                      active
                        ? 'border-indigo-500 bg-indigo-500/15 text-foreground'
                        : 'border-border bg-secondary/30 text-muted-foreground hover:bg-secondary/60'
                    )}
                  >
                    <item.Icon
                      className={cn(
                        'h-4 w-4',
                        active ? 'text-indigo-300' : 'text-muted-foreground'
                      )}
                    />
                    <span className="text-sm font-medium text-foreground">
                      {item.label}
                    </span>
                    <span className="text-xs leading-snug">{item.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <Button type="submit" size="lg" disabled={isPending} className="w-full">
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Empezar a usar ¿Qué me pongo?
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
