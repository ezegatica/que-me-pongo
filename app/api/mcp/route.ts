import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateMcpUser,
  checkGeneralRateLimit,
  handleMcpJsonRpc
} from '@/lib/mcp/server';
import { checkSlidingRateLimit, getClientIp } from '@/lib/security';

export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 64 * 1024;
const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };

export async function POST(req: NextRequest): Promise<Response> {
  const ipLimit = checkSlidingRateLimit(
    'mcp-ip',
    getClientIp(req),
    60_000,
    60
  );
  if (!ipLimit.allowed) {
    return NextResponse.json(
      {
        error: `Demasiadas solicitudes. Reintentá en ${ipLimit.retryAfterSeconds} segundos.`
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(ipLimit.retryAfterSeconds)
        }
      }
    );
  }

  const auth = await authenticateMcpUser(req);
  if ('error' in auth) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS }
    );
  }

  const limit = checkGeneralRateLimit(auth.user.id);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Demasiadas solicitudes. Reintentá en ${limit.retryAfterSeconds} segundos.`
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(limit.retryAfterSeconds)
        }
      }
    );
  }

  const contentLength = Number(req.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Payload too large' }
      },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' }
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Payload too large' }
      },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' }
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { status, body } = await handleMcpJsonRpc(payload, auth.user);
  if (status === 202 && body === null) {
    return new NextResponse(null, { status: 202, headers: NO_STORE_HEADERS });
  }
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    { error: 'Use POST for Streamable HTTP MCP JSON-RPC requests' },
    { status: 405, headers: { ...NO_STORE_HEADERS, Allow: 'POST' } }
  );
}
