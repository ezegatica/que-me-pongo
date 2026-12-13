'use client';

import React, { type JSX } from 'react';

export function Providers({
  children
}: {
  children: React.ReactNode;
}): JSX.Element {
  return <>{children}</>;
}
