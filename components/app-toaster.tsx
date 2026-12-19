'use client';

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2
} from 'lucide-react';
import { useTheme } from 'next-themes';
import React, { type JSX } from 'react';
import { Toaster } from 'sonner';

export function AppToaster(): JSX.Element {
  const { resolvedTheme } = useTheme();

  return (
    <Toaster
      theme={resolvedTheme === 'light' ? 'light' : 'dark'}
      position="bottom-center"
      closeButton
      icons={{
        success: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
        error: <AlertCircle className="h-4 w-4 text-red-500" />,
        warning: <AlertTriangle className="h-4 w-4 text-amber-500" />,
        info: <Info className="h-4 w-4 text-indigo-500" />,
        loading: <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
      }}
      toastOptions={{
        classNames: {
          toast:
            '!bg-card !text-card-foreground !border !border-border !shadow-lg !rounded-xl !px-4 !py-3 !text-sm !gap-2.5',
          title: '!font-medium !text-foreground',
          description: '!text-muted-foreground !text-xs',
          closeButton:
            '!bg-secondary !text-muted-foreground !border !border-border hover:!bg-accent hover:!text-foreground'
        }
      }}
    />
  );
}
