'use client';

import { RefreshCw } from 'lucide-react';
import React, { type JSX, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { refreshWeatherAction } from '@/lib/weather-actions';

export default function RefetcherButton({
  className
}: {
  children?: React.ReactNode;
  className?: string;
}): JSX.Element {
  const [isPending, startTransition] = useTransition();

  const handleRefresh = () => {
    startTransition(async () => {
      try {
        await refreshWeatherAction();
        toast.success('Clima actualizado');
      } catch {
        toast.error('No se pudo actualizar el clima');
      }
    });
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={isPending}
      onClick={handleRefresh}
      className={className}
    >
      <RefreshCw className={`h-3.5 w-3.5 ${isPending ? 'animate-spin' : ''}`} />
      <span>{isPending ? 'Actualizando' : 'Actualizar'}</span>
    </Button>
  );
}
