'use server';

import { prisma } from '../../db';
import { getUser } from '../../utils';

export async function finishOnboardingApi(): Promise<void> {
  const { user } = await getUser();
  await prisma.user.update({
    where: { id: user.id },
    data: { onboarded: true }
  });
}
