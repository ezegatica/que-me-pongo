import React, { type JSX, Suspense } from 'react';
import { Providers } from '../(components)/provider';
import { getUser } from '../utils';
import Banners from './banners';
import Infobar, { InfobarSkeleton } from './infobar';
import Sidebar from './sidebar';
import { getSsoProfile } from '@/lib/auth';

export default async function AppLayout({
  children
}: {
  children: React.ReactNode;
}): Promise<JSX.Element> {
  const [{ profiles, activeProfile }, ssoUser] = await Promise.all([
    getUser(),
    getSsoProfile()
  ]);

  return (
    <Providers>
      <div className="min-h-full bg-background text-foreground">
        <Sidebar
          user={ssoUser}
          profiles={profiles}
          activeProfile={activeProfile}
        />
        <div className="xl:pl-72">
          <Suspense fallback={null}>
            <Banners />
          </Suspense>
          <main className="min-h-[calc(100vh-4rem)] lg:pr-80 xl:pr-96">
            {children}
          </main>
        </div>
        <Suspense fallback={<InfobarSkeleton />}>
          <Infobar />
        </Suspense>
      </div>
    </Providers>
  );
}
