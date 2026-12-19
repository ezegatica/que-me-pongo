import React, { type JSX } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export function Header({
  children
}: {
  children: React.ReactNode;
}): JSX.Element {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-6 sm:py-5 lg:px-8">
      {children}
    </header>
  );
}

export function Title({
  children,
  loading = false
}: {
  children: React.ReactNode;
  loading?: boolean;
}): JSX.Element {
  if (loading) {
    return <Skeleton className="h-6 w-48" />;
  }
  return (
    <h1 className="text-lg font-semibold tracking-tight text-foreground">
      {children}
    </h1>
  );
}

export function Content({
  children,
  loading = false
}: {
  children: React.ReactNode;
  loading?: boolean;
}): JSX.Element {
  if (loading) {
    return (
      <div className="space-y-4 px-4 py-6 sm:px-6 lg:px-8">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }
  return <div className="px-4 py-6 sm:px-6 lg:px-8">{children}</div>;
}

export function RightText({
  children,
  title
}: {
  children: React.ReactNode;
  title?: string;
}): JSX.Element {
  return (
    <span
      title={title}
      className="flex items-center gap-x-1.5 text-xs font-medium text-muted-foreground"
    >
      {children}
    </span>
  );
}
