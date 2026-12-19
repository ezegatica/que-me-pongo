'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/app/db';
import { getUser } from '@/app/utils';

export async function createTrip(input: {
  name: string;
  cityName: string;
  cityCountry: string;
  cityLat: number;
  cityLon: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  profileId?: number | null;
}): Promise<void> {
  const { user, activeProfile } = await getUser();
  const trimmedName = input.name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 100) {
    throw new Error('El nombre del viaje debe tener entre 2 y 100 caracteres');
  }

  const startDate = new Date(`${input.startDate}T00:00:00.000Z`);
  const endDate = new Date(`${input.endDate}T23:59:59.000Z`);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new Error('Fechas inválidas');
  }
  if (endDate < startDate) {
    throw new Error('La fecha de regreso debe ser posterior a la de ida');
  }
  if ((endDate.getTime() - startDate.getTime()) / 86_400_000 > 30) {
    throw new Error('El viaje puede durar como máximo 30 días');
  }

  let profileId = activeProfile.id;
  if (input.profileId) {
    const owned = await prisma.profile.findFirst({
      where: { id: input.profileId, userId: user.id }
    });
    if (owned) profileId = owned.id;
  }

  await prisma.trip.create({
    data: {
      userId: user.id,
      profileId,
      name: trimmedName,
      cityName: input.cityName,
      cityCountry: input.cityCountry,
      cityLat: input.cityLat,
      cityLon: input.cityLon,
      startDate,
      endDate
    }
  });

  revalidatePath('/app/viajes');
}

export async function deleteTrip(tripId: number): Promise<void> {
  const { user } = await getUser();
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId: user.id }
  });
  if (!trip) {
    throw new Error('Viaje no encontrado');
  }

  await prisma.trip.delete({ where: { id: trip.id } });
  revalidatePath('/app/viajes');
}
