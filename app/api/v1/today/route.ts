import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/app/db';
import { getLower, getUpper } from '@/app/utils';
import { getQmpEdgeConfig } from '@/lib/edge-config';
import { buildThermalLookupTable } from '@/lib/recommendation';
import { lookupOutfit } from '@/lib/recommendation-client';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const cfg = await getQmpEdgeConfig();
  if (!cfg.publicApiEnabled) {
    return NextResponse.json(
      { error: 'API personal temporalmente deshabilitada' },
      { status: 503 }
    );
  }
  const authHeader = req.headers.get('authorization');
  const bearer = authHeader?.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : null;
  const key = bearer || req.nextUrl.searchParams.get('key')?.trim();

  if (!key || !key.startsWith('qmp_')) {
    return NextResponse.json(
      { error: 'API key faltante o inválida' },
      { status: 401 }
    );
  }

  const hash = createHash('sha256').update(key).digest('hex');
  const user = await prisma.user.findUnique({
    where: { apiKeyHash: hash }
  });

  if (!user) {
    return NextResponse.json({ error: 'API key inválida' }, { status: 401 });
  }

  const tempParam = req.nextUrl.searchParams.get('temp');
  let temp: number;
  let apparentTemp: number;

  if (tempParam !== null && Number.isFinite(Number(tempParam))) {
    temp = Number(tempParam);
    apparentTemp = temp;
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
        { status: 502 }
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

  return NextResponse.json({
    city: `${user.cityName}, ${user.cityCountry}`,
    profile: table.profileName,
    temp: Math.round(temp * 10) / 10,
    apparentTemp: Math.round(apparentTemp * 10) / 10,
    upper: upper.displayName,
    lower: lower.displayName,
    confidence: rec.confidence,
    summary: `En ${user.cityName} (${Math.round(apparentTemp)}°C ST): ${upper.displayName} + ${lower.displayName}.`
  });
}
