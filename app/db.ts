import { PrismaClient } from '@prisma/client';

declare const global: { prisma?: PrismaClient };

// Neon escala a cero: el primer request tras la inactividad despierta la compute.
// Subimos los timeouts por defecto de Prisma (5s) para tolerar el cold start.
const withTimeouts = (url?: string): string | undefined => {
  if (!url) return url;
  try {
    const u = new URL(url);
    if (!u.searchParams.has('connect_timeout'))
      u.searchParams.set('connect_timeout', '15');
    if (!u.searchParams.has('pool_timeout'))
      u.searchParams.set('pool_timeout', '15');
    return u.toString();
  } catch {
    return url;
  }
};

export const prisma: PrismaClient =
  global.prisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'warn'] : ['error'],
    datasources: { db: { url: withTimeouts(process.env.DATABASE_URL) } }
  });

if (process.env.NODE_ENV !== 'production') global.prisma = prisma;
