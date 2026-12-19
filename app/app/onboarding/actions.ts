'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '../../db';
import { getUser } from '../../utils';
import type { ThermalSensitivity } from '@/lib/recommendation';
import type { CityResult } from '@/lib/weather';

export async function completeOnboardingAction(input: {
  city: CityResult;
  thermalSensitivity: ThermalSensitivity;
}): Promise<void> {
  const { user } = await getUser();
  const valid =
    input.thermalSensitivity === 'cold' ||
    input.thermalSensitivity === 'warm' ||
    input.thermalSensitivity === 'normal'
      ? input.thermalSensitivity
      : 'normal';

  await prisma.user.update({
    where: { id: user.id },
    data: {
      cityName: input.city.name,
      cityCountry: input.city.country,
      cityLat: input.city.lat,
      cityLon: input.city.lon,
      thermalSensitivity: valid,
      onboarded: true
    }
  });

  revalidatePath('/app', 'layout');
}

export async function finishOnboardingApi(): Promise<void> {
  const { user } = await getUser();
  await prisma.user.update({
    where: { id: user.id },
    data: { onboarded: true }
  });
  revalidatePath('/app', 'layout');
}
