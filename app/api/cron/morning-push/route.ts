import { NextRequest, NextResponse } from 'next/server';
import * as webpush from 'web-push';
import { prisma } from '@/app/db';
import { getLower, getUpper } from '@/app/utils';
import { getQmpEdgeConfig } from '@/lib/edge-config';
import { buildThermalLookupTable } from '@/lib/recommendation';
import { lookupOutfit } from '@/lib/recommendation-client';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const cronSecret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization');
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const cfg = await getQmpEdgeConfig();
  if (!cfg.pushEnabled) {
    return NextResponse.json({
      skipped: true,
      reason: 'push_enabled is false in Edge Config'
    });
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    return NextResponse.json({
      skipped: true,
      reason: 'VAPID keys not configured'
    });
  }

  webpush.setVapidDetails('mailto:contacto@ezegatica.com', publicKey, privateKey);

  const subs = await prisma.pushSubscription.findMany({
    where: { enabled: true },
    include: { user: true }
  });

  const strictHour = req.nextUrl.searchParams.get('strictHour') === '1';
  const now = new Date();
  let sent = 0;
  let removed = 0;

  for (const sub of subs) {
    const localMs = now.getTime() + sub.tzOffset * 60_000;
    const localDate = new Date(localMs);
    const localHour = localDate.getUTCHours();
    const localDay = Math.floor(localMs / 86_400_000);

    if (sub.lastSentDay === localDay) continue;
    if (strictHour && localHour !== sub.hour) continue;

    try {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.searchParams.set('latitude', sub.user.cityLat.toFixed(4));
      url.searchParams.set('longitude', sub.user.cityLon.toFixed(4));
      url.searchParams.set(
        'daily',
        'temperature_2m_min,temperature_2m_max,apparent_temperature_min,apparent_temperature_max'
      );
      url.searchParams.set('timezone', 'auto');
      url.searchParams.set('forecast_days', '1');

      const wRes = await fetch(url.toString(), { next: { revalidate: 900 } });
      if (!wRes.ok) continue;

      const wData = (await wRes.json()) as {
        daily: {
          temperature_2m_min: number[];
          temperature_2m_max: number[];
          apparent_temperature_min: number[];
          apparent_temperature_max: number[];
        };
      };

      const minT = Math.round(wData.daily.temperature_2m_min[0] ?? 15);
      const maxT = Math.round(wData.daily.temperature_2m_max[0] ?? 22);
      const avgApparent =
        ((wData.daily.apparent_temperature_min[0] ?? minT) +
          (wData.daily.apparent_temperature_max[0] ?? maxT)) /
        2;

      const table = await buildThermalLookupTable(
        sub.user,
        sub.user.activeProfileId
      );
      const rec = lookupOutfit(table, avgApparent);

      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth }
        },
        JSON.stringify({
          title: `${sub.user.cityName}: ${minT}° → ${maxT}°`,
          body: `Salí con ${getUpper(rec.upper).displayName} + ${getLower(rec.lower).displayName}`,
          url: '/app'
        })
      );

      await prisma.pushSubscription.update({
        where: { id: sub.id },
        data: { lastSentDay: localDay }
      });
      sent += 1;
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? (err as { statusCode?: number }).statusCode
          : undefined;
      if (statusCode === 404 || statusCode === 410) {
        await prisma.pushSubscription.delete({ where: { id: sub.id } });
        removed += 1;
      }
    }
  }

  return NextResponse.json({ ok: true, sent, removed });
}
