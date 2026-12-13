'use client';
import { User } from '@prisma/client';
import { useRouter } from 'next/navigation';
import React, { type JSX, useState } from 'react';
import FormButton from '../../(components)/form-button';
import PersonalInfoTab from './tabs/personal-info/personal-info';
import UserLocationTab from './tabs/user-location/user-location';
import type { SsoProfile } from '@/lib/auth';

export default function SettingsForm({
  user,
  ssoProfile,
  ssoUrl,
  accountCenterUrl
}: {
  user: User;
  ssoProfile: SsoProfile | null;
  ssoUrl: string;
  accountCenterUrl: string;
}): JSX.Element {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await Promise.allSettled([
        fetch('/api/auth/logout', { method: 'POST' }),
        fetch(`${ssoUrl.replace(/\/$/, '')}/api/auth/logout`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: '{}'
        })
      ]);
      router.push('/');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="divide-y divide-white/5">
      <PersonalInfoTab
        user={user}
        ssoProfile={ssoProfile}
        accountCenterUrl={accountCenterUrl}
      />

      <UserLocationTab user={user} />

      <div className="grid max-w-7xl grid-cols-1 gap-x-8 gap-y-10 px-4 py-2 sm:px-6 md:grid-cols-4 xl:grid-cols-8 lg:px-8">
        <form
          className="flex items-start md:col-span-2"
          action={async () => {
            await logout();
          }}
        >
          <FormButton variant="danger" type="submit" disabled={loggingOut}>
            {loggingOut
              ? 'Cerrando sesión...'
              : 'Cerrar sesión en este dispositivo'}
          </FormButton>
        </form>
      </div>
    </div>
  );
}
