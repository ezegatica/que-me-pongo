import { User } from '@prisma/client';
import React, { type JSX } from 'react';
import SsoAvatar from '../../../../(components)/sso-avatar';
import type { SsoProfile } from '@/lib/auth';

export default function PersonalInfoTab({
  user,
  ssoProfile,
  accountCenterUrl
}: {
  user: User;
  ssoProfile: SsoProfile | null;
  accountCenterUrl: string;
}): JSX.Element {
  const displayName = ssoProfile?.displayName || '';
  const email = ssoProfile?.email || user.email || '';

  return (
    <div className="grid max-w-7xl grid-cols-1 gap-x-8 gap-y-10 px-4 py-16 sm:px-6 md:grid-cols-3 lg:px-8">
      <div>
        <h2
          className="text-base font-semibold leading-7 text-white"
          id="usuario"
        >
          Información personal
        </h2>
        <p className="mt-1 text-sm leading-6 text-gray-400">
          Esta información es provista por Gati SSO. Podés editar tu nombre,
          avatar, contraseña, passkeys o vinculación con Google desde el Centro
          de Cuentas.
        </p>
        <div className="mt-4">
          <a
            href={accountCenterUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-md bg-indigo-500 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
          >
            Gestionar cuenta en Gati SSO
          </a>
        </div>
      </div>

      <form className="md:col-span-2">
        <div className="grid grid-cols-1 gap-x-6 gap-y-8 sm:max-w-xl sm:grid-cols-6">
          <div className="col-span-full flex items-center gap-x-6">
            <SsoAvatar
              avatarType={ssoProfile?.avatarType}
              avatarValue={ssoProfile?.avatarValue}
              avatarUrl={ssoProfile?.avatarUrl}
              size="lg"
            />
            {ssoProfile && (
              <div className="flex flex-wrap gap-2">
                {ssoProfile.emailVerified && (
                  <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-400 ring-1 ring-inset ring-emerald-500/20">
                    Email verificado
                  </span>
                )}
                {ssoProfile.googleLinked && (
                  <span className="inline-flex items-center rounded-md bg-blue-500/10 px-2 py-1 text-xs font-medium text-blue-400 ring-1 ring-inset ring-blue-500/20">
                    Google vinculado
                  </span>
                )}
                {ssoProfile.totpEnabled && (
                  <span className="inline-flex items-center rounded-md bg-indigo-500/10 px-2 py-1 text-xs font-medium text-indigo-400 ring-1 ring-inset ring-indigo-500/20">
                    2FA activo
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="col-span-full">
            <label
              htmlFor="name"
              className="block text-sm font-medium leading-6 text-white"
            >
              Nombre completo
            </label>
            <div className="mt-2">
              <input
                id="name"
                name="name"
                value={displayName}
                placeholder="Sin nombre configurado"
                readOnly
                disabled
                type="text"
                autoComplete="text"
                className="block w-full rounded-md border-0 bg-white/5 py-1.5 text-white shadow-sm ring-1 ring-inset ring-white/10 focus:ring-2 focus:ring-inset focus:ring-indigo-500 sm:text-sm sm:leading-6"
              />
            </div>
          </div>

          <div className="col-span-full">
            <label
              htmlFor="email"
              className="block text-sm font-medium leading-6 text-white"
            >
              Dirección de correo
            </label>
            <div className="mt-2">
              <input
                id="email"
                name="email"
                value={email}
                readOnly
                disabled
                type="email"
                autoComplete="email"
                className="block w-full rounded-md border-0 bg-white/5 py-1.5 text-white shadow-sm ring-1 ring-inset ring-white/10 focus:ring-2 focus:ring-inset focus:ring-indigo-500 sm:text-sm sm:leading-6"
              />
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
