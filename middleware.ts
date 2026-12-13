import { createGatiMiddleware } from '@gati/auth/nextjs';
import { gatiAuthConfig } from './lib/auth';

export default createGatiMiddleware({
  ...gatiAuthConfig,
  protectedPaths: ['/app'],
  apiPaths: ['/api'],
  publicPaths: [
    '/api/auth',
    '/api/health/db',
    '/api/og',
    '/api/secure/revalidate'
  ]
});

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|workbox-).*)'
  ]
};
