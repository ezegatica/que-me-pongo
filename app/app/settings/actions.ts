'use server';

import { createHash, randomBytes } from 'crypto';
import { revalidatePath } from 'next/cache';
import * as webpush from 'web-push';
import { prisma } from '../../db';
import { getUser } from '../../utils';
import { assertWritable, getQmpEdgeConfig } from '@/lib/edge-config';
import type { ThermalSensitivity } from '@/lib/recommendation-client';
import {
  checkSlidingRateLimit,
  isSafePushEndpoint,
  isValidBase64Key,
  isValidCityInput
} from '@/lib/security';
import type { CityResult } from '@/lib/weather-types';

const MAX_PUSH_SUBSCRIPTIONS_PER_USER = 10;

type ActionResult<T = undefined> = T extends undefined
  ? { ok: true } | { ok: false; error: string }
  : { ok: true; data: T } | { ok: false; error: string };

export const updateUserCity = async (
  city: CityResult
): Promise<ActionResult> => {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    if (!isValidCityInput(city)) {
      return { ok: false, error: 'Datos de ubicación inválidos' };
    }

    const { user } = await getUser();
    await prisma.user.update({
      where: { id: user.id },
      data: {
        cityName: city.name.trim(),
        cityLat: city.lat,
        cityLon: city.lon,
        cityCountry: city.country.trim()
      }
    });
    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('updateUserCity error', err);
    return { ok: false, error: 'No se pudo actualizar la ubicación' };
  }
};

export const updateThermalSensitivity = async (
  sensitivity: ThermalSensitivity
): Promise<ActionResult> => {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    const { user } = await getUser();
    const valid: ThermalSensitivity =
      sensitivity === 'cold' || sensitivity === 'warm' ? sensitivity : 'normal';
    await prisma.user.update({
      where: { id: user.id },
      data: { thermalSensitivity: valid }
    });
    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('updateThermalSensitivity error', err);
    return { ok: false, error: 'No se pudo guardar la sensibilidad térmica' };
  }
};

export async function generatePersonalApiKey(): Promise<
  ActionResult<{ apiKey: string; prefix: string }>
> {
  try {
    const cfg = await getQmpEdgeConfig();
    if (cfg.readOnlyMode) {
      return {
        ok: false,
        error:
          cfg.maintenanceMessage.trim() ||
          'La app está temporalmente en modo solo lectura.'
      };
    }
    if (!cfg.publicApiEnabled) {
      return {
        ok: false,
        error: 'La API personal está temporalmente deshabilitada.'
      };
    }

    const { user } = await getUser();
    const apiKey = `qmp_${randomBytes(24).toString('hex')}`;
    const hash = createHash('sha256').update(apiKey).digest('hex');
    const prefix = apiKey.slice(0, 12);

    await prisma.user.update({
      where: { id: user.id },
      data: { apiKeyHash: hash, apiKeyPrefix: prefix }
    });

    revalidatePath('/app/settings');
    return { ok: true, data: { apiKey, prefix } };
  } catch (err) {
    console.error('generatePersonalApiKey error', err);
    return { ok: false, error: 'No se pudo generar la API key' };
  }
}

export async function revokePersonalApiKey(): Promise<ActionResult> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    const { user } = await getUser();
    await prisma.user.update({
      where: { id: user.id },
      data: { apiKeyHash: null, apiKeyPrefix: null }
    });
    revalidatePath('/app/settings');
    return { ok: true };
  } catch (err) {
    console.error('revokePersonalApiKey error', err);
    return { ok: false, error: 'No se pudo revocar la API key' };
  }
}

export async function savePushSubscription(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  hour: number;
  tzOffset: number;
}): Promise<ActionResult> {
  try {
    const cfg = await getQmpEdgeConfig();
    if (cfg.readOnlyMode) {
      return {
        ok: false,
        error:
          cfg.maintenanceMessage.trim() ||
          'La app está temporalmente en modo solo lectura.'
      };
    }
    if (!cfg.pushEnabled) {
      return {
        ok: false,
        error: 'Las notificaciones push están temporalmente deshabilitadas.'
      };
    }

    const { user } = await getUser();

    if (!isSafePushEndpoint(input?.endpoint)) {
      return { ok: false, error: 'Endpoint de notificación inválido' };
    }
    if (
      !isValidBase64Key(input?.p256dh, 16, 256) ||
      !isValidBase64Key(input?.auth, 8, 128)
    ) {
      return { ok: false, error: 'Claves de suscripción push inválidas' };
    }
    if (
      typeof input.hour !== 'number' ||
      !Number.isFinite(input.hour) ||
      typeof input.tzOffset !== 'number' ||
      !Number.isFinite(input.tzOffset)
    ) {
      return { ok: false, error: 'Horario inválido' };
    }

    const endpoint = input.endpoint.trim();
    const hour = Math.max(0, Math.min(23, Math.round(input.hour)));
    const tzOffset = Math.max(-720, Math.min(840, Math.round(input.tzOffset)));

    const existing = await prisma.pushSubscription.findUnique({
      where: { endpoint },
      select: { id: true, userId: true }
    });

    // Prevent hijacking another user's push subscription endpoint
    if (existing && existing.userId !== user.id) {
      return { ok: false, error: 'No se pudo registrar esta suscripción' };
    }

    if (existing) {
      await prisma.pushSubscription.update({
        where: { id: existing.id },
        data: {
          p256dh: input.p256dh,
          auth: input.auth,
          hour,
          tzOffset,
          enabled: true
        }
      });
    } else {
      const subCount = await prisma.pushSubscription.count({
        where: { userId: user.id }
      });
      if (subCount >= MAX_PUSH_SUBSCRIPTIONS_PER_USER) {
        return {
          ok: false,
          error: `Alcanzaste el límite de ${MAX_PUSH_SUBSCRIPTIONS_PER_USER} dispositivos suscriptos`
        };
      }
      await prisma.pushSubscription.create({
        data: {
          userId: user.id,
          endpoint,
          p256dh: input.p256dh,
          auth: input.auth,
          hour,
          tzOffset,
          enabled: true
        }
      });
    }

    revalidatePath('/app/settings');
    return { ok: true };
  } catch (err) {
    console.error('savePushSubscription error', err);
    return { ok: false, error: 'No se pudo activar la notificación matutina' };
  }
}

export async function deletePushSubscription(
  endpoint: string
): Promise<ActionResult> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    if (typeof endpoint !== 'string' || !endpoint || endpoint.length > 2048) {
      return { ok: false, error: 'Endpoint inválido' };
    }

    const { user } = await getUser();
    await prisma.pushSubscription.deleteMany({
      where: { userId: user.id, endpoint: endpoint.trim() }
    });
    revalidatePath('/app/settings');
    return { ok: true };
  } catch (err) {
    console.error('deletePushSubscription error', err);
    return { ok: false, error: 'No se pudo desactivar la notificación' };
  }
}

export async function sendTestPush(endpoint: string): Promise<ActionResult> {
  try {
    const cfg = await getQmpEdgeConfig();
    if (!cfg.pushEnabled) {
      return {
        ok: false,
        error: 'Las notificaciones push están temporalmente deshabilitadas.'
      };
    }
    if (!isSafePushEndpoint(endpoint)) {
      return { ok: false, error: 'Endpoint de notificación inválido' };
    }

    const { user } = await getUser();
    const testLimit = checkSlidingRateLimit('test-push', user.id, 60_000, 5);
    if (!testLimit.allowed) {
      return {
        ok: false,
        error: `Esperá ${testLimit.retryAfterSeconds}s antes de enviar otra prueba.`
      };
    }

    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) {
      return {
        ok: false,
        error: 'Faltan las claves VAPID configuradas en el servidor.'
      };
    }

    const sub = await prisma.pushSubscription.findFirst({
      where: { userId: user.id, endpoint: endpoint.trim() }
    });
    if (!sub || !isSafePushEndpoint(sub.endpoint)) {
      return { ok: false, error: 'Suscripción no encontrada' };
    }

    webpush.setVapidDetails(
      'mailto:contacto@ezegatica.com',
      publicKey,
      privateKey
    );

    await webpush.sendNotification(
      {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth }
      },
      JSON.stringify({
        title: '¿Qué me pongo?',
        body: '¡Las notificaciones matutinas están activas!',
        url: '/app'
      })
    );

    return { ok: true };
  } catch (err) {
    console.error('sendTestPush error', err);
    return { ok: false, error: 'No se pudo enviar la notificación de prueba' };
  }
}
