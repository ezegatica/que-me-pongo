import { NextResponse } from 'next/server';
import { prisma } from '../../../db';

export const fetchCache = 'force-no-store';
export const dynamic = 'force-dynamic';
export const revalidate = false;

export const GET = async (): Promise<Response> => {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      {
        ok: true,
        status: 'healthy',
        durationMs: Date.now() - start
      },
      {
        headers: { 'Cache-Control': 'no-store' }
      }
    );
  } catch (error) {
    console.error('Health check failed:', error);
    return NextResponse.json(
      {
        ok: false,
        status: 'unhealthy'
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store' }
      }
    );
  }
};
