'use server';

import { FutureResponse, getOutfitByFutureWeather, getUser } from '../../utils';

export const getRangeWeather = async (
  hoursOut: number
): Promise<FutureResponse> => {
  const { user } = await getUser();

  const outfit = await getOutfitByFutureWeather(user, hoursOut);
  return outfit;
};
