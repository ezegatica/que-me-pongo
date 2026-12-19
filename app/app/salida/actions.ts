'use server';

import { getUser } from '../../utils';
import {
  type OutingRecommendation,
  recommendForOuting
} from '@/lib/recommendation';
import { getWeatherData } from '@/lib/weather';

export const getRangeWeather = async (
  hoursOut: number
): Promise<OutingRecommendation> => {
  const { user, activeProfile } = await getUser();
  const weather = await getWeatherData(user.cityLat, user.cityLon);
  return recommendForOuting(user, activeProfile.id, weather, hoursOut);
};
