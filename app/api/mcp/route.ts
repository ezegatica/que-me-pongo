import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateMcpUser,
  checkGeneralRateLimit,
  handleMcpJsonRpc
} from '@/lib/mcp/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest): Promise<Response> {
  const auth = await authenticateMcpUser(req);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const limit = checkGeneralRateLimit(auth.user.id);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Demasiadas solicitudes. Reintentá en ${limit.retryAfterSeconds} segundos.`
      },
      {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSeconds) }
      }
    );
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' }
      },
      { status: 400 }
    );
  }

  const { status, body } = await handleMcpJsonRpc(payload, auth.user);
  if (status === 202 && body === null) {
    return new NextResponse(null, { status: 202 });
  }
  return NextResponse.json(body, { status });
}

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    { error: 'Use POST for Streamable HTTP MCP JSON-RPC requests' },
    { status: 405, headers: { Allow: 'POST' } }
  );
}
