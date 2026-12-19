import { createGatiMiddleware } from '@gati/auth/nextjs';
import { gatiAuthConfig } from './lib/auth';

export const proxy = createGatiMiddleware({
  ...gatiAuthConfig,
  protectedPaths: ['/app'],
  apiPaths: ['/api'],
  publicPaths: ['/api/auth', '/api/health/db', '/api/og', '/api/v1/today', '/api/cron', '/api/mcp']
});

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|workbox-).*)'
  ]
};
