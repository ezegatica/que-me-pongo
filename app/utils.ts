import type { GatiSession } from '@gati/auth';
import { requireAuth } from '@gati/auth/nextjs';
import { type Profile, type User } from '@prisma/client';
import { get } from '@vercel/edge-config';
import { cache } from 'react';
import { prisma } from './db';
import { gatiAuthConfig } from '@/lib/auth';
import {
  type LowerType,
  type UpperType,
  ensureUserProfiles
} from '@/lib/recommendation';
import type { CityResult } from '@/lib/weather-types';

// Constantes
export const config = {
  rateLimits: {
    formAnswer: 30, // Minutos
    maxHoursOut: 12 // Horas a futuro
  }
};

export const Clothes = {
  Upper: {
    value: 'upper' as const,
    shirt: {
      value: 'shirt' as const,
      displayName: 'Remera',
      shortName: 'Remera'
    },
    hoodie: {
      value: 'hoodie' as const,
      displayName: 'Remera & Bucito',
      shortName: 'Buzo'
    },
    jacket: {
      value: 'jacket' as const,
      displayName: 'Remera, Bucito & Campera',
      shortName: 'Campera'
    }
  },
  Lower: {
    value: 'lower' as const,
    shorts: {
      value: 'shorts' as const,
      displayName: 'Shorts',
      shortName: 'Shorts'
    },
    pants: {
      value: 'pants' as const,
      displayName: 'Pantalones Largos',
      shortName: 'Pantalón'
    }
  }
};

export function getLower(clothe: LowerType): ClotheDetails {
  return Clothes.Lower[clothe];
}

export function getUpper(clothe: UpperType): ClotheDetails {
  return Clothes.Upper[clothe];
}

export const getUser = cache(
  async (): Promise<{
    user: User;
    session: GatiSession;
    profiles: Profile[];
    activeProfile: Profile;
  }> => {
    const session = await requireAuth(gatiAuthConfig);
    const ssoEmail = session.user.email || null;

    let user = await prisma.user.findUnique({
      where: { id: session.user.id }
    });

    if (!user) {
      await prisma.$executeRaw`
        INSERT INTO "User" ("id", "email")
        VALUES (${session.user.id}, ${ssoEmail})
        ON CONFLICT DO NOTHING
      `;
      user = await prisma.user.findUnique({
        where: { id: session.user.id }
      });
      if (!user) {
        await prisma.$executeRaw`
          INSERT INTO "User" ("id")
          VALUES (${session.user.id})
          ON CONFLICT ("id") DO NOTHING
        `;
        user = await prisma.user.findUniqueOrThrow({
          where: { id: session.user.id }
        });
      }
    } else if (ssoEmail && user.email !== ssoEmail) {
      try {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { email: ssoEmail }
        });
      } catch {
        // Do not break login if email conflicts with another row
      }
    }

    const { profiles, defaultProfile } = await ensureUserProfiles(user.id);
    const activeProfile =
      profiles.find(p => p.id === user!.activeProfileId) ?? defaultProfile;

    if (user.activeProfileId !== activeProfile.id) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { activeProfileId: activeProfile.id }
      });
    }

    return { user, session, profiles, activeProfile };
  }
);

export function formattedStringByCity(city: CityResult): string {
  return `${city.name}, ${city.state ? `${city.state}, ` : ''}${city.country}`;
}

export async function userAnswered(
  user: User,
  limitMinutes: number = config.rateLimits.formAnswer
): Promise<{
  date: Date;
} | null> {
  return prisma.report.findFirst({
    where: {
      userId: user.id,
      date: {
        gte: new Date(Date.now() - 1000 * 60 * limitMinutes)
      }
    },
    select: {
      date: true
    }
  });
}

export async function getAviso(): Promise<{ mensaje: string }> {
  try {
    const aviso = await get('aviso_qmp');
    return { mensaje: aviso ? aviso.toString() : '' };
  } catch {
    return { mensaje: '' };
  }
}

// Helper functions
export function classNames(...classes: (string | false | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function getDay(date: Date): string {
  return date.toLocaleDateString('es-AR', {
    year: '2-digit',
    month: '2-digit',
    day: '2-digit'
  });
}

export function getDayLong(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return dt.toLocaleDateString('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  });
}

export function getHour(date: Date): string {
  return date.toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function round(temp: number): number {
  return Math.round(temp);
}

const ALLOWED_PROXY_HOSTS = new Set<string>([
  'gravatar.com',
  'www.gravatar.com',
  'secure.gravatar.com',
  '0.gravatar.com',
  '1.gravatar.com',
  '2.gravatar.com',
  'lh1.googleusercontent.com',
  'lh2.googleusercontent.com',
  'lh3.googleusercontent.com',
  'lh4.googleusercontent.com',
  'lh5.googleusercontent.com',
  'lh6.googleusercontent.com',
  'gatica.sirv.com',
  'cdn.ezegatica.com',
  'ezegatica.com'
]);

export const proxy = (url: string): string => {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      return '';
    }
    if (parsed.port !== '' && parsed.port !== '443') {
      return '';
    }
    const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, '');
    if (!ALLOWED_PROXY_HOSTS.has(hostname)) {
      return '';
    }
    const proxyUrl = 'i.ezegatica.com/proxy';
    return `https://${proxyUrl}?url=${encodeURIComponent(parsed.toString())}`;
  } catch {
    return '';
  }
};

export type Outfit =
  | {
      upper: UpperType;
      lower: LowerType;
    }
  | {
      upper: null;
      lower: null;
    };

export interface ClotheDetails {
  value: string;
  displayName: string;
  shortName: string;
}

export type { LowerType, UpperType };
