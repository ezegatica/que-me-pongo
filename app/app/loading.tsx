import React, { type JSX } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export default function AppLoading(): JSX.Element {
  return (
    <div className="space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-4 w-32" />
      </div>
      <Skeleton className="h-36 w-full rounded-xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
