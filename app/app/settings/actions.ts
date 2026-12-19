'use server';

import { requireAuth } from '@gati/auth/nextjs';
import { revalidatePath } from 'next/cache';
import { prisma } from '../../db';
import { getUser } from '../../utils';
import { gatiAuthConfig } from '@/lib/auth';
import type { ThermalSensitivity } from '@/lib/recommendation';
import {
  type CityResult,
  reverseSearchCity,
  searchCity
} from '@/lib/weather';

export const searchCityApi = async (query: string): Promise<CityResult[]> => {
  await requireAuth(gatiAuthConfig);
  return searchCity(query);
};

export const reverseSearchCityApi = async (
  lat: number,
  lon: number
): Promise<CityResult | null> => {
  await requireAuth(gatiAuthConfig);
  return reverseSearchCity(lat, lon);
};

export const updateUserCity = async (city: CityResult): Promise<void> => {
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
};

export const updateThermalSensitivity = async (
  sensitivity: ThermalSensitivity
): Promise<void> => {
  const { user } = await getUser();
  const valid: ThermalSensitivity =
    sensitivity === 'cold' || sensitivity === 'warm' ? sensitivity : 'normal';
  await prisma.user.update({
    where: { id: user.id },
    data: { thermalSensitivity: valid }
  });
  revalidatePath('/app', 'layout');
};
