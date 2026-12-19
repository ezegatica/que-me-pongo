'use client';

import { Flame, Loader2, Snowflake, ThumbsUp, X } from 'lucide-react';
import React, { type JSX, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { submitComfortFeedback } from './actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function PastFeedbackCard({
  reportId,
  upperLabel,
  lowerLabel,
  temp,
  whenLabel,
  profileName
}: {
  reportId: number;
  upperLabel: string;
  lowerLabel: string;
  temp: number;
  whenLabel: string;
  profileName?: string | null;
}): JSX.Element | null {
  const [hidden, setHidden] = useState(false);
  const [isPending, startTransition] = useTransition();

  if (hidden) return null;

  const send = (feedback: 'cold' | 'ok' | 'hot' | 'skipped') => {
    startTransition(async () => {
      const res = await submitComfortFeedback(reportId, feedback);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setHidden(true);
      if (feedback !== 'skipped') {
        toast.success('¡Gracias! Ajustamos tus próximas recomendaciones.');
      }
    });
  };

  return (
    <Card className="border-indigo-500/25 bg-indigo-500/5 dark:bg-indigo-950/20">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
              Feedback rápido {profileName ? `· ${profileName}` : ''}
            </p>
            <p className="text-sm text-foreground">
              ¿Cómo te sentiste <strong>{whenLabel}</strong> con{' '}
              <strong>{upperLabel}</strong> y <strong>{lowerLabel}</strong> (
              <span className="tabular-nums">{Math.round(temp)}°C</span>)?
            </p>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={() => send('skipped')}
            className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
            aria-label="Omitir pregunta"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => send('cold')}
            className="border-sky-500/30 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-200"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Snowflake className="h-3.5 w-3.5" />
            )}
            Tuve frío
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => send('ok')}
            className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-200"
          >
            <ThumbsUp className="h-3.5 w-3.5" />
            Justo
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => send('hot')}
            className="border-amber-500/30 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-200"
          >
            <Flame className="h-3.5 w-3.5" />
            Tuve calor
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
