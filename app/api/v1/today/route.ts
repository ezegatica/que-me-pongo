import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/app/db';
import { getLower, getUpper } from '@/app/utils';
import { getQmpEdgeConfig } from '@/lib/edge-config';
import { buildThermalLookupTable } from '@/lib/recommendation';
import { lookupOutfit } from '@/lib/recommendation-client';
import { checkSlidingRateLimit, getClientIp } from '@/lib/security';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };

export async function GET(req: NextRequest): Promise<NextResponse> {
  const cfg = await getQmpEdgeConfig();
  if (!cfg.publicApiEnabled) {
    return NextResponse.json(
      { error: 'API personal temporalmente deshabilitada' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const ipLimit = checkSlidingRateLimit(
    'v1-today-ip',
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

  const authHeader = req.headers.get('authorization');
  const bearer = authHeader?.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : null;
  const key = bearer || req.nextUrl.searchParams.get('key')?.trim();

  if (!key || !key.startsWith('qmp_') || key.length < 16 || key.length > 128) {
    return NextResponse.json(
      { error: 'API key faltante o inválida' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const hash = createHash('sha256').update(key).digest('hex');
  const user = await prisma.user.findUnique({
    where: { apiKeyHash: hash }
  });

  if (!user) {
    return NextResponse.json(
      { error: 'API key inválida' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const userLimit = checkSlidingRateLimit('v1-today-user', user.id, 60_000, 30);
  if (!userLimit.allowed) {
    return NextResponse.json(
      {
        error: `Demasiadas solicitudes. Reintentá en ${userLimit.retryAfterSeconds} segundos.`
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(userLimit.retryAfterSeconds)
        }
      }
    );
  }

  const tempParam = req.nextUrl.searchParams.get('temp');
  let temp: number;
  let apparentTemp: number;

  if (tempParam !== null && tempParam.trim() !== '') {
    const parsedTemp = Number(tempParam);
    if (!Number.isFinite(parsedTemp) || parsedTemp < -60 || parsedTemp > 65) {
      return NextResponse.json(
        { error: 'Parámetro temp inválido (rango permitido: -60 a 65 °C)' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    temp = parsedTemp;
    apparentTemp = parsedTemp;
  } else {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', user.cityLat.toFixed(4));
    url.searchParams.set('longitude', user.cityLon.toFixed(4));
    url.searchParams.set('current', 'temperature_2m,apparent_temperature');
    url.searchParams.set('timezone', 'auto');

    const res = await fetch(url.toString(), { next: { revalidate: 900 } });
    if (!res.ok) {
      return NextResponse.json(
        { error: 'No se pudo obtener el clima ahora. Probá pasando ?temp=20' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }
    const data = (await res.json()) as {
      current: { temperature_2m: number; apparent_temperature: number };
    };
    temp = data.current.temperature_2m;
    apparentTemp = data.current.apparent_temperature;
  }

  const table = await buildThermalLookupTable(user, user.activeProfileId);
  const rec = lookupOutfit(table, apparentTemp);
  const upper = getUpper(rec.upper);
  const lower = getLower(rec.lower);

  return NextResponse.json(
    {
      city: `${user.cityName}, ${user.cityCountry}`,
      profile: table.profileName,
      temp: Math.round(temp * 10) / 10,
      apparentTemp: Math.round(apparentTemp * 10) / 10,
      upper: upper.displayName,
      lower: lower.displayName,
      confidence: rec.confidence,
      summary: `En ${user.cityName} (${Math.round(apparentTemp)}°C ST): ${upper.displayName} + ${lower.displayName}.`
    },
    { headers: NO_STORE_HEADERS }
  );
}
