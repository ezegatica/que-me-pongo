import { prisma } from '../../../db';

export const fetchCache = 'force-no-store';
export const dynamic = 'force-dynamic';
export const revalidate = false;

export const GET = async (): Promise<Response> => {
  const start = Date.now();
  let step = 'init';
  try {
    // 1 + 1 query to check if the database connection is healthy
    step = 'SELECT 1 + 1';
    const result = await prisma.$queryRaw`SELECT 1 + 1`;
    step = 'user.count';
    const user = await prisma.user.count();
    step = 'report.findFirst';
    const lastReport = await prisma.report.findFirst({
      orderBy: { date: 'desc' }
    });
    return Response.json({
      message: 'Database connection is healthy',
      result,
      userCount: user,
      lastReport: lastReport?.date,
      durationMs: Date.now() - start
    });
  } catch (error) {
    const e = error as {
      name?: string;
      message?: string;
      code?: string;
      errorCode?: string;
      clientVersion?: string;
    };
    return Response.json({
      message: 'Database connection failed',
      result: null,
      error: {
        name: e?.name,
        // Las props de Error no son enumerables, por eso antes JSON.stringify las perdía
        message: e?.message,
        prismaCode: e?.errorCode ?? e?.code,
        clientVersion: e?.clientVersion,
        failedStep: step
      },
      durationMs: Date.now() - start,
      region: process.env.VERCEL_REGION,
      vercelEnv: process.env.VERCEL_ENV
    });
  }
};
