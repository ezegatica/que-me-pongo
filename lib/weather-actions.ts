'use server';

import { revalidateTag } from 'next/cache';
import { getUser } from '@/app/utils';
import { weatherCacheTag } from '@/lib/weather';

export async function refreshWeatherAction(): Promise<void> {
  const { user } = await getUser();
  revalidateTag(weatherCacheTag(user.cityLat, user.cityLon), 'max');
}
