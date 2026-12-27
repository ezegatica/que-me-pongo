import { getSession } from '@gati/auth/nextjs';
import Image from 'next/image';
import { redirect } from 'next/navigation';
import React, { type JSX } from 'react';
import LoginForm from './form';
import { gatiAuthConfig } from '@/lib/auth';
import { sanitizeNextPath } from '@/lib/security';

const ERROR_MESSAGES: Record<string, string> = {
  access_denied: 'No tenés permiso para acceder a esta aplicación.',
  not_whitelisted:
    'Tu cuenta todavía no está habilitada en la lista de beta testers.',
  admin_required: 'Esta aplicación requiere permisos de administrador.',
  invalid_state: 'La sesión de inicio expiró. Intentá iniciar sesión de nuevo.',
  missing_code: 'No se recibió el código de autorización.'
};

export default async function LoginPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}): Promise<JSX.Element> {
  const session = await getSession(gatiAuthConfig);
  const { error, next } = await searchParams;
  const safeNext = sanitizeNextPath(next, '/app');

  if (session) {
    redirect(safeNext);
  }

  if (!error) {
    redirect(`/api/auth/login?next=${encodeURIComponent(safeNext)}`);
  }

  const errorMessage = error
    ? ERROR_MESSAGES[error] ||
      'No se pudo iniciar sesión. Intentá nuevamente en unos segundos.'
    : null;

  return (
    <>
      <div className="flex min-h-full flex-1 flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <Image
            className="mx-auto h-24 w-auto"
            width={256}
            height={256}
            src="/qmp.png"
            alt="¿Qué me pongo?"
          />
          <h2 className="mt-6 text-center text-2xl font-bold leading-9 tracking-tight text-white">
            ¿Qué me pongo?
          </h2>
        </div>

        <div className="mt-10 sm:mx-auto sm:w-full sm:max-w-[480px]">
          <div className="bg-white px-6 pb-6 pt-2 shadow sm:rounded-lg sm:px-12">
            <div>
              <div className="relative mt-10">
                <div
                  className="absolute inset-0 flex items-center"
                  aria-hidden="true"
                >
                  <div className="w-full border-t border-gray-200" />
                </div>
                <div className="relative flex justify-center text-sm font-medium leading-6">
                  <span className="bg-white px-6 text-gray-900">
                    Iniciar sesión con
                  </span>
                </div>
              </div>

              {errorMessage && (
                <div className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-700 ring-1 ring-inset ring-red-200">
                  {errorMessage}
                </div>
              )}

              <div className="mt-6 grid grid-cols-1 gap-4">
                <LoginForm next={safeNext} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
