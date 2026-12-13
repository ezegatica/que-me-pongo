'use client';
import React, { type JSX } from 'react';

export default function LoginForm({
  next = '/app'
}: {
  next?: string;
}): JSX.Element {
  const loginHref = `/api/auth/login?next=${encodeURIComponent(next)}`;

  return (
    <a
      href={loginHref}
      className="flex w-full items-center justify-center gap-3 rounded-md bg-black/90 px-3 py-2 text-white hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
    >
      <span className="text-sm font-semibold leading-6">
        Continuar con Gati Auth
      </span>
    </a>
  );
}
