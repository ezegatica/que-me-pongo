'use server';

import { randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/app/db';
import { getUser } from '@/app/utils';
import { assertWritable, getQmpEdgeConfig } from '@/lib/edge-config';
import {
  isPositiveInt,
  isValidCityInput,
  isValidIsoDate
} from '@/lib/security';
import type { TripWeatherResult } from '@/lib/weather-types';

const MAX_TRIP_WEATHER_BYTES = 64 * 1024;

async function assertTripsWritable(): Promise<ActionResult> {
  const cfg = await getQmpEdgeConfig();
  if (cfg.readOnlyMode) {
    return {
      ok: false,
      error:
        cfg.maintenanceMessage.trim() ||
        'La app está temporalmente en modo solo lectura.'
    };
  }
  if (!cfg.tripsEnabled) {
    return {
      ok: false,
      error: 'La función de Viajes está temporalmente deshabilitada.'
    };
  }
  return { ok: true };
}

export type ActionResult<T = undefined> = T extends undefined
  ? { ok: true } | { ok: false; error: string }
  : { ok: true; data: T } | { ok: false; error: string };

const MAX_TRIP_DAYS = 60;

function validateTripDates(
  startStr: string,
  endStr: string
):
  | { ok: true; startDate: Date; endDate: Date }
  | { ok: false; error: string } {
  if (!isValidIsoDate(startStr) || !isValidIsoDate(endStr)) {
    return { ok: false, error: 'Fechas inválidas' };
  }
  const startDate = new Date(`${startStr}T00:00:00.000Z`);
  const endDate = new Date(`${endStr}T23:59:59.000Z`);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return { ok: false, error: 'Fechas inválidas' };
  }
  if (endDate < startDate) {
    return {
      ok: false,
      error: 'La fecha de regreso debe ser posterior a la de ida'
    };
  }
  const daysDiff = (endDate.getTime() - startDate.getTime()) / 86_400_000;
  if (daysDiff > MAX_TRIP_DAYS) {
    return {
      ok: false,
      error: `El viaje puede durar como máximo ${MAX_TRIP_DAYS} días`
    };
  }
  return { ok: true, startDate, endDate };
}

export interface TripInput {
  name: string;
  cityName: string;
  cityCountry: string;
  cityLat: number;
  cityLon: number;
  startDate: string;
  endDate: string;
  profileId?: number | null;
}

export async function createTrip(input: TripInput): Promise<ActionResult> {
  try {
    const writable = await assertTripsWritable();
    if (!writable.ok) return writable;

    const { user, activeProfile } = await getUser();
    const trimmedName = typeof input?.name === 'string' ? input.name.trim() : '';
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      return {
        ok: false,
        error: 'El nombre del viaje debe tener entre 2 y 100 caracteres'
      };
    }

    if (
      !isValidCityInput({
        name: input?.cityName,
        country: input?.cityCountry,
        lat: input?.cityLat,
        lon: input?.cityLon
      })
    ) {
      return { ok: false, error: 'Datos de ciudad inválidos' };
    }

    const dates = validateTripDates(input.startDate, input.endDate);
    if (!dates.ok) return dates;

    let profileId = activeProfile.id;
    if (isPositiveInt(input.profileId)) {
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
        cityName: input.cityName.trim(),
        cityCountry: input.cityCountry.trim(),
        cityLat: input.cityLat,
        cityLon: input.cityLon,
        startDate: dates.startDate,
        endDate: dates.endDate
      }
    });

    revalidatePath('/app/viajes');
    revalidatePath('/app');
    return { ok: true };
  } catch (err) {
    console.error('createTrip error', err);
    return { ok: false, error: 'No se pudo guardar el viaje' };
  }
}

export async function updateTrip(
  tripId: number,
  input: TripInput
): Promise<ActionResult> {
  try {
    const writable = await assertTripsWritable();
    if (!writable.ok) return writable;

    if (!isPositiveInt(tripId)) {
      return { ok: false, error: 'Viaje inválido' };
    }

    const { user, activeProfile } = await getUser();
    const existing = await prisma.trip.findFirst({
      where: { id: tripId, userId: user.id }
    });
    if (!existing) {
      return { ok: false, error: 'Viaje no encontrado' };
    }

    const trimmedName = typeof input?.name === 'string' ? input.name.trim() : '';
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      return {
        ok: false,
        error: 'El nombre del viaje debe tener entre 2 y 100 caracteres'
      };
    }

    if (
      !isValidCityInput({
        name: input?.cityName,
        country: input?.cityCountry,
        lat: input?.cityLat,
        lon: input?.cityLon
      })
    ) {
      return { ok: false, error: 'Datos de ciudad inválidos' };
    }

    const dates = validateTripDates(input.startDate, input.endDate);
    if (!dates.ok) return dates;

    let profileId = existing.profileId ?? activeProfile.id;
    if (isPositiveInt(input.profileId)) {
      const owned = await prisma.profile.findFirst({
        where: { id: input.profileId, userId: user.id }
      });
      if (owned) profileId = owned.id;
    }

    const cityName = input.cityName.trim();
    const cityCountry = input.cityCountry.trim();
    const locationOrDatesChanged =
      existing.cityLat !== input.cityLat ||
      existing.cityLon !== input.cityLon ||
      existing.startDate.getTime() !== dates.startDate.getTime() ||
      existing.endDate.getTime() !== dates.endDate.getTime();

    await prisma.trip.update({
      where: { id: existing.id },
      data: {
        profileId,
        name: trimmedName,
        cityName,
        cityCountry,
        cityLat: input.cityLat,
        cityLon: input.cityLon,
        startDate: dates.startDate,
        endDate: dates.endDate,
        ...(locationOrDatesChanged
          ? { weatherData: Prisma.DbNull, weatherUpdatedAt: null }
          : {})
      }
    });

    revalidatePath('/app/viajes');
    revalidatePath('/app');
    return { ok: true };
  } catch (err) {
    console.error('updateTrip error', err);
    return { ok: false, error: 'No se pudo actualizar el viaje' };
  }
}

export async function saveTripWeather(
  tripId: number,
  weather: TripWeatherResult
): Promise<ActionResult<{ weatherUpdatedAt: string }>> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    if (!isPositiveInt(tripId)) {
      return { ok: false, error: 'Viaje inválido' };
    }
    if (
      !weather ||
      typeof weather !== 'object' ||
      !Array.isArray(weather.days) ||
      weather.days.length > MAX_TRIP_DAYS + 5
    ) {
      return { ok: false, error: 'Datos de clima inválidos' };
    }
    const serialized = JSON.stringify(weather);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_TRIP_WEATHER_BYTES) {
      return { ok: false, error: 'Datos de clima demasiado grandes' };
    }

    const { user } = await getUser();
    const trip = await prisma.trip.findFirst({
      where: { id: tripId, userId: user.id }
    });
    if (!trip) {
      return { ok: false, error: 'Viaje no encontrado' };
    }

    const now = new Date();
    await prisma.trip.update({
      where: { id: trip.id },
      data: {
        weatherData: weather as unknown as Prisma.InputJsonValue,
        weatherUpdatedAt: now
      }
    });

    return { ok: true, data: { weatherUpdatedAt: now.toISOString() } };
  } catch (err) {
    console.error('saveTripWeather error', err);
    return { ok: false, error: 'No se pudo guardar el clima del viaje' };
  }
}

export async function toggleTripShare(
  tripId: number,
  revoke = false
): Promise<ActionResult<{ shareToken: string | null }>> {
  try {
    const writable = await assertTripsWritable();
    if (!writable.ok) return writable;

    if (!isPositiveInt(tripId)) {
      return { ok: false, error: 'Viaje inválido' };
    }

    const { user } = await getUser();
    const trip = await prisma.trip.findFirst({
      where: { id: tripId, userId: user.id }
    });
    if (!trip) {
      return { ok: false, error: 'Viaje no encontrado' };
    }

    if (revoke) {
      await prisma.trip.update({
        where: { id: trip.id },
        data: { shareToken: null }
      });
      revalidatePath('/app/viajes');
      return { ok: true, data: { shareToken: null } };
    }

    const token = trip.shareToken || randomBytes(12).toString('base64url');
    if (!trip.shareToken) {
      await prisma.trip.update({
        where: { id: trip.id },
        data: { shareToken: token }
      });
    }

    revalidatePath('/app/viajes');
    return { ok: true, data: { shareToken: token } };
  } catch (err) {
    console.error('toggleTripShare error', err);
    return { ok: false, error: 'No se pudo actualizar el enlace compartido' };
  }
}

export async function deleteTrip(tripId: number): Promise<ActionResult> {
  try {
    const writable = await assertTripsWritable();
    if (!writable.ok) return writable;

    if (!isPositiveInt(tripId)) {
      return { ok: false, error: 'Viaje inválido' };
    }

    const { user } = await getUser();
    const trip = await prisma.trip.findFirst({
      where: { id: tripId, userId: user.id }
    });
    if (!trip) {
      return { ok: false, error: 'Viaje no encontrado' };
    }

    await prisma.trip.delete({ where: { id: trip.id } });
    revalidatePath('/app/viajes');
    revalidatePath('/app');
    return { ok: true };
  } catch (err) {
    console.error('deleteTrip error', err);
    return { ok: false, error: 'No se pudo eliminar el viaje' };
  }
}
