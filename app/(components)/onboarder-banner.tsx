'use client';
import { User } from '@prisma/client';
import { ArrowRight, Info } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { type JSX } from 'react';

export default function OnboarderBanner({ user }: { user: User }): JSX.Element {
  const pathname = usePathname();
  if (user.onboarded || pathname.startsWith('/app/onboarding')) return <></>;

  return (
    <div className="border-b border-indigo-500/25 bg-indigo-950/50 px-4 py-2.5 sm:px-6 lg:px-8 xl:pl-[19.5rem] lg:pr-[25.5rem]">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-indigo-100">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 shrink-0 text-indigo-400" />
          <span>Terminá de configurar tu ciudad y sensibilidad térmica.</span>
        </div>
        <Link
          href="/app/onboarding"
          className="inline-flex items-center gap-1 font-medium text-indigo-300 hover:text-indigo-200"
        >
          Completar <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
