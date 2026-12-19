'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import React, { type JSX } from 'react';

export function ThemeProvider({
  children
}: {
  children: React.ReactNode;
}): JSX.Element {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
