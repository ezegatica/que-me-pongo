'use server';

import { createHash, randomBytes } from 'crypto';
import { revalidatePath } from 'next/cache';
import * as webpush from 'web-push';
import { prisma } from '../../db';
import { getUser } from '../../utils';
import { assertWritable, getQmpEdgeConfig } from '@/lib/edge-config';
import type { ThermalSensitivity } from '@/lib/recommendation-client';
import type { CityResult } from '@/lib/weather-types';

type ActionResult<T = undefined> = T extends undefined
  ? { ok: true } | { ok: false; error: string }
  : { ok: true; data: T } | { ok: false; error: string };

export const updateUserCity = async (
  city: CityResult
): Promise<ActionResult> => {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    const { user } = await getUser();
    await prisma.user.update({
      where: { id: user.id },
      data: {
        cityName: city.name,
        cityLat: city.lat,
        cityLon: city.lon,
        cityCountry: city.country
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
    const hour = Math.max(0, Math.min(23, Math.round(input.hour)));
    const tzOffset = Math.max(-720, Math.min(840, Math.round(input.tzOffset)));

    await prisma.pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      create: {
        userId: user.id,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        hour,
        tzOffset,
        enabled: true
      },
      update: {
        userId: user.id,
        p256dh: input.p256dh,
        auth: input.auth,
        hour,
        tzOffset,
        enabled: true
      }
    });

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

    const { user } = await getUser();
    await prisma.pushSubscription.deleteMany({
      where: { userId: user.id, endpoint }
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
    const { user } = await getUser();
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) {
      return {
        ok: false,
        error: 'Faltan las claves VAPID configuradas en el servidor.'
      };
    }

    const sub = await prisma.pushSubscription.findFirst({
      where: { userId: user.id, endpoint }
    });
    if (!sub) {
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
