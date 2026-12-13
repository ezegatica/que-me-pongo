import { createGatiAuthHandlers } from '@gati/auth/nextjs';
import { gatiAuthConfig } from '@/lib/auth';

export const { GET, POST } = createGatiAuthHandlers(gatiAuthConfig);
