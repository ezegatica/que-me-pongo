'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '../../db';
import { getUser } from '../../utils';
import type { ThermalSensitivity } from '@/lib/recommendation-client';
import type { CityResult } from '@/lib/weather-types';

type ActionResult = { ok: true } | { ok: false; error: string };

export const updateUserCity = async (
  city: CityResult
): Promise<ActionResult> => {
  try {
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
