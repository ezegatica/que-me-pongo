'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '../../db';
import { getUser } from '../../utils';
import { assertWritable } from '@/lib/edge-config';
import type { ThermalSensitivity } from '@/lib/recommendation-client';
import { isValidCityInput } from '@/lib/security';
import type { CityResult } from '@/lib/weather-types';

type ActionResult = { ok: true } | { ok: false; error: string };

export async function completeOnboardingAction(input: {
  city: CityResult;
  thermalSensitivity: ThermalSensitivity;
}): Promise<ActionResult> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    if (!isValidCityInput(input?.city)) {
      return { ok: false, error: 'Datos de ubicación inválidos' };
    }

    const { user } = await getUser();
    const valid: ThermalSensitivity =
      input.thermalSensitivity === 'cold' ||
      input.thermalSensitivity === 'warm'
        ? input.thermalSensitivity
        : 'normal';

    await prisma.user.update({
      where: { id: user.id },
      data: {
        cityName: input.city.name.trim(),
        cityCountry: input.city.country.trim(),
        cityLat: input.city.lat,
        cityLon: input.city.lon,
        thermalSensitivity: valid,
        onboarded: true
      }
    });

    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('completeOnboardingAction error', err);
    return { ok: false, error: 'No se pudo guardar tu configuración' };
  }
}

export async function finishOnboardingApi(): Promise<ActionResult> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    const { user } = await getUser();
    await prisma.user.update({
      where: { id: user.id },
      data: { onboarded: true }
    });
    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('finishOnboardingApi error', err);
    return { ok: false, error: 'No se pudo completar el onboarding' };
  }
}
