import type { PushSubscription, User } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import * as webpush from 'web-push';
import { prisma } from '@/app/db';
import { getLower, getUpper } from '@/app/utils';
import { getQmpEdgeConfig } from '@/lib/edge-config';
import { buildThermalLookupTable } from '@/lib/recommendation';
import { lookupOutfit } from '@/lib/recommendation-client';
import {
  isSafePushEndpoint,
  sanitizeNextPath,
  timingSafeEqualString
} from '@/lib/security';

export const dynamic = 'force-dynamic';

type PushOverride = {
  title?: string;
  body?: string;
  url?: string;
};

async function buildAndSendPushForUser(
  user: User,
  subscriptions: PushSubscription[],
  override?: PushOverride
): Promise<{
  sent: number;
  removed: number;
  notification: { title: string; body: string; url: string };
}> {
  let title = override?.title?.trim().slice(0, 120) || '';
  let body = override?.body?.trim().slice(0, 500) || '';
  const targetUrl = sanitizeNextPath(override?.url, '/app');

  if (!title || !body) {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', user.cityLat.toFixed(4));
    url.searchParams.set('longitude', user.cityLon.toFixed(4));
    url.searchParams.set(
      'daily',
      'temperature_2m_min,temperature_2m_max,apparent_temperature_min,apparent_temperature_max'
    );
    url.searchParams.set('timezone', 'auto');
    url.searchParams.set('forecast_days', '1');

    const wRes = await fetch(url.toString(), { next: { revalidate: 900 } });
    if (!wRes.ok) {
      throw new Error(`Open-Meteo returned ${wRes.status}`);
    }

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

    const table = await buildThermalLookupTable(user, user.activeProfileId);
    const rec = lookupOutfit(table, avgApparent);

    if (!title) {
      title = `${user.cityName}: ${minT}° → ${maxT}°`;
    }
    if (!body) {
      body = `Salí con ${getUpper(rec.upper).displayName} + ${getLower(rec.lower).displayName}`;
    }
  }

  const notification = { title, body, url: targetUrl };
  const payload = JSON.stringify(notification);

  let sent = 0;
  let removed = 0;

  for (const sub of subscriptions) {
    if (!isSafePushEndpoint(sub.endpoint)) {
      continue;
    }
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth }
        },
        payload
      );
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

  return { sent, removed, notification };
}

function verifyCronAuth(req: NextRequest): NextResponse | null {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return NextResponse.json(
      { error: 'Cron endpoint not configured' },
      { status: 503 }
    );
  }
  const auth = req.headers.get('authorization') || '';
  if (!timingSafeEqualString(auth, `Bearer ${cronSecret}`)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const authError = verifyCronAuth(req);
  if (authError) return authError;

  if (req.nextUrl.searchParams.get('action') === 'list') {
    const subs = await prisma.pushSubscription.findMany({
      where: { enabled: true },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            cityName: true,
            cityCountry: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const grouped = new Map<
      string,
      {
        userId: string;
        email: string | null;
        cityName: string;
        cityCountry: string;
        hour: number;
        tzOffset: number;
        subscriptionsCount: number;
        lastSentDay: number | null;
      }
    >();

    for (const sub of subs) {
      const existing = grouped.get(sub.userId);
      if (!existing) {
        grouped.set(sub.userId, {
          userId: sub.userId,
          email: sub.user.email,
          cityName: sub.user.cityName,
          cityCountry: sub.user.cityCountry,
          hour: sub.hour,
          tzOffset: sub.tzOffset,
          subscriptionsCount: 1,
          lastSentDay: sub.lastSentDay
        });
      } else {
        existing.subscriptionsCount += 1;
        if (
          sub.lastSentDay !== null &&
          (existing.lastSentDay === null || sub.lastSentDay > existing.lastSentDay)
        ) {
          existing.lastSentDay = sub.lastSentDay;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      subscribers: Array.from(grouped.values())
    });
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
      const res = await buildAndSendPushForUser(sub.user, [sub]);
      sent += res.sent;
      removed += res.removed;
      if (res.sent > 0) {
        await prisma.pushSubscription.update({
          where: { id: sub.id },
          data: { lastSentDay: localDay }
        });
      }
    } catch {
      // Skip user if weather fetch fails during scheduled run
    }
  }

  return NextResponse.json({ ok: true, sent, removed });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const authError = verifyCronAuth(req);
  if (authError) return authError;

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    return NextResponse.json(
      { error: 'VAPID keys not configured' },
      { status: 503 }
    );
  }

  let body: { userId?: unknown; title?: unknown; body?: unknown; url?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
  if (!userId || userId.length > 128) {
    return NextResponse.json({ error: 'userId is required' }, { status: 400 });
  }

  if (
    body.url !== undefined &&
    (typeof body.url !== 'string' ||
      body.url.length > 256 ||
      (body.url.trim() !== '' && sanitizeNextPath(body.url, '') === ''))
  ) {
    return NextResponse.json({ error: 'url inválida' }, { status: 400 });
  }

  const subs = await prisma.pushSubscription.findMany({
    where: { userId, enabled: true },
    include: { user: true }
  });

  if (subs.length === 0) {
    return NextResponse.json(
      { error: 'El usuario no tiene notificaciones push habilitadas' },
      { status: 404 }
    );
  }

  webpush.setVapidDetails('mailto:contacto@ezegatica.com', publicKey, privateKey);

  try {
    const res = await buildAndSendPushForUser(subs[0].user, subs, {
      title: typeof body.title === 'string' ? body.title : undefined,
      body: typeof body.body === 'string' ? body.body : undefined,
      url: typeof body.url === 'string' ? body.url : undefined
    });

    return NextResponse.json({
      ok: true,
      userId,
      email: subs[0].user.email,
      sent: res.sent,
      removed: res.removed,
      notification: res.notification
    });
  } catch (err) {
    console.error('morning-push POST error', err);
    return NextResponse.json(
      { error: 'No se pudo enviar la notificación' },
      { status: 502 }
    );
  }
}
