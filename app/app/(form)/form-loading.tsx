import React, { type JSX } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export default function WeatherFormLoading(): JSX.Element {
  return (
    <div className="space-y-4">
      <Skeleton className="h-36 w-full rounded-xl" />
      <Skeleton className="h-56 w-full rounded-xl" />
    </div>
  );
}
