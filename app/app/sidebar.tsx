'use client';

import type { Profile } from '@prisma/client';
import {
  CalendarClock,
  ClipboardList,
  CloudSun,
  HelpCircle,
  Home,
  Menu,
  Plane,
  Settings
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { type JSX, useState } from 'react';
import SsoAvatar from '../(components)/sso-avatar';
import { ProfileSwitcher } from '@/components/profile-switcher';
import { ThemeToggle } from '@/components/theme-toggle';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { SsoProfile } from '@/lib/auth';

interface NavItem {
  name: string;
  href: string;
  icon: typeof Home;
  phoneOnly?: boolean;
  isActive: (pathname: string) => boolean;
}

const navigation: NavItem[] = [
  {
    name: 'Inicio',
    href: '/app',
    icon: Home,
    isActive: p => p === '/app' || p === '/app/ask'
  },
  {
    name: 'Planificar salida',
    href: '/app/salida',
    icon: CalendarClock,
    isActive: p => p.startsWith('/app/salida')
  },
  {
    name: 'Mis viajes',
    href: '/app/viajes',
    icon: Plane,
    isActive: p => p.startsWith('/app/viajes')
  },
  {
    name: 'Pronóstico',
    href: '/app/pronostico',
    icon: CloudSun,
    phoneOnly: true,
    isActive: p => p.startsWith('/app/pronostico')
  },
  {
    name: 'Mis respuestas',
    href: '/app/respuestas',
    icon: ClipboardList,
    isActive: p => p.startsWith('/app/respuestas')
  },
  {
    name: 'Ayuda',
    href: '/app/ayuda',
    icon: HelpCircle,
    isActive: p => p.startsWith('/app/ayuda')
  },
  {
    name: 'Configuración',
    href: '/app/settings',
    icon: Settings,
    isActive: p => p.startsWith('/app/settings')
  }
];

function SidebarContent({
  user,
  profiles,
  activeProfile,
  onNavigate,
  showThemeToggle = true
}: {
  user: SsoProfile | null;
  profiles: Profile[];
  activeProfile: Profile;
  onNavigate?: () => void;
  showThemeToggle?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const handleUserClick = () => {
    onNavigate?.();
    if (!user) {
      router.push('/api/auth/login?next=/app');
      return;
    }
    router.push('/app/settings');
  };

  return (
    <div className="flex h-full flex-col gap-y-5 overflow-y-auto bg-card/80 px-4 py-4">
      <div className="flex h-10 shrink-0 items-center justify-between px-1">
        <Link
          href="/app"
          onClick={onNavigate}
          className="flex items-center gap-2.5 px-1"
        >
          <Image
            className="h-7 w-7 rounded-md object-contain"
            width={32}
            height={32}
            src="/qmp.png"
            alt="¿Qué me pongo?"
          />
          <span className="text-sm font-semibold tracking-tight text-foreground">
            ¿Qué me pongo?
          </span>
        </Link>
        {showThemeToggle && <ThemeToggle />}
      </div>

      <ProfileSwitcher
        profiles={profiles}
        activeProfile={activeProfile}
        onAfterSelect={onNavigate}
      />

      <nav className="flex flex-1 flex-col">
        <ul role="list" className="space-y-1">
          {navigation.map(item => {
            const active = item.isActive(pathname);
            return (
              <li
                key={item.href}
                className={cn(item.phoneOnly && 'block lg:hidden')}
              >
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    'flex items-center gap-x-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    active
                      ? 'bg-indigo-500/15 text-indigo-700 ring-1 ring-inset ring-indigo-500/30 dark:text-indigo-200'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                  )}
                >
                  <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.name}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mt-auto border-t border-border pt-3">
          <button
            type="button"
            onClick={handleUserClick}
            className="flex w-full items-center gap-x-3 rounded-lg px-2 py-2 text-left text-sm font-medium text-foreground transition hover:bg-secondary"
          >
            {user ? (
              <>
                <SsoAvatar
                  avatarType={user.avatarType}
                  avatarValue={user.avatarValue}
                  avatarUrl={user.avatarUrl}
                  size="sm"
                />
                <span className="truncate">
                  {user.displayName || user.email}
                </span>
              </>
            ) : (
              <>
                <SsoAvatar size="sm" />
                <span>Iniciar sesión</span>
              </>
            )}
          </button>
        </div>
      </nav>
    </div>
  );
}

export default function Sidebar({
  user,
  profiles,
  activeProfile
}: {
  user: SsoProfile | null;
  profiles: Profile[];
  activeProfile: Profile;
}): JSX.Element {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <>
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent side="left" className="p-0">
          <SidebarContent
            user={user}
            profiles={profiles}
            activeProfile={activeProfile}
            onNavigate={() => setSidebarOpen(false)}
            showThemeToggle={false}
          />
        </SheetContent>
      </Sheet>

      <aside className="hidden xl:fixed xl:inset-y-0 xl:left-0 xl:z-40 xl:flex xl:w-72 xl:flex-col xl:border-r xl:border-border">
        <SidebarContent
          user={user}
          profiles={profiles}
          activeProfile={activeProfile}
        />
      </aside>

      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur-sm xl:hidden">
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-md p-1.5 text-foreground hover:bg-secondary"
          onClick={() => setSidebarOpen(true)}
          aria-label="Abrir menú"
        >
          <Menu className="h-5 w-5" />
          <span className="text-sm font-semibold">¿Qué me pongo?</span>
        </button>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 text-xs text-muted-foreground">
            {activeProfile.name}
          </span>
          <ThemeToggle />
        </div>
      </div>
    </>
  );
}
