'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '../../db';
import { Outfit, getUser, userAnswered } from '../../utils';
import { assertWritable, getQmpEdgeConfig } from '@/lib/edge-config';
import { isPositiveInt } from '@/lib/security';
import type { WeatherSnapshot } from '@/lib/weather-types';

type ActionResult = { ok: true } | { ok: false; error: string };

const VALID_UPPERS = new Set(['shirt', 'hoodie', 'jacket']);
const VALID_LOWERS = new Set(['shorts', 'pants']);
const VALID_FEEDBACK = new Set(['cold', 'ok', 'hot', 'skipped']);

function isFiniteInRange(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
}

export async function Submit(
  formData: Outfit,
  snapshot: WeatherSnapshot | null
): Promise<ActionResult> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    const { user, activeProfile } = await getUser();
    const { rateLimitMinutes } = await getQmpEdgeConfig();
    const lowerSelected = formData?.lower;
    const upperSelected = formData?.upper;

    if (
      !lowerSelected ||
      !upperSelected ||
      !VALID_LOWERS.has(lowerSelected) ||
      !VALID_UPPERS.has(upperSelected)
    ) {
      return { ok: false, error: 'Prendas inválidas en el formulario' };
    }

    const alreadyReported = await userAnswered(user, rateLimitMinutes);
    if (alreadyReported) {
      return { ok: false, error: 'Ya registraste tu outfit recientemente' };
    }

    if (
      !snapshot ||
      !isFiniteInRange(snapshot.temp, -60, 65) ||
      !isFiniteInRange(snapshot.apparentTemp, -70, 75)
    ) {
      return {
        ok: false,
        error: 'Esperá un segundo a que cargue el clima antes de registrar'
      };
    }

    const now = Date.now();
    const day = Math.floor(now / 86_400_000);
    const date = new Date(now);
    const humidity = isFiniteInRange(snapshot.humidity, 0, 100)
      ? Math.round(snapshot.humidity)
      : 50;
    const pressure = isFiniteInRange(snapshot.pressure, 800, 1150)
      ? Math.round(snapshot.pressure)
      : 1013;
    const windSpeed = isFiniteInRange(snapshot.windSpeed, 0, 300)
      ? Math.round(snapshot.windSpeed)
      : 0;
    const windDeg = isFiniteInRange(snapshot.windDeg, 0, 360)
      ? Math.round(snapshot.windDeg)
      : 0;
    const precipProb = isFiniteInRange(snapshot.precipProb, 0, 100)
      ? Math.round(snapshot.precipProb)
      : 0;
    const tempMin = isFiniteInRange(snapshot.tempMin, -60, 65)
      ? snapshot.tempMin
      : snapshot.temp;
    const tempMax = isFiniteInRange(snapshot.tempMax, -60, 65)
      ? snapshot.tempMax
      : snapshot.temp;
    const tzOffset = isFiniteInRange(snapshot.utcOffsetSeconds, -50400, 50400)
      ? Math.round(snapshot.utcOffsetSeconds)
      : -10800;

    await prisma.$transaction(async tx => {
      const rawReport = await tx.rawReport.create({
        data: {
          city: user.cityName,
          city_id: 0,
          country: user.cityCountry,
          lat: user.cityLat,
          lon: user.cityLon,
          humidity,
          pressure,
          temp: snapshot.temp,
          apparent_temp: snapshot.apparentTemp,
          temp_max: tempMax,
          temp_min: tempMin,
          precipitation_prob: precipProb,
          wind_deg: windDeg,
          wind_speed: windSpeed,
          weather_code: isFiniteInRange(snapshot.weatherCode, 0, 100)
            ? Math.round(snapshot.weatherCode)
            : 0,
          weather_icon: String(snapshot.weatherIcon || 'cloud').slice(0, 32)
        }
      });

      await tx.report.create({
        data: {
          day,
          date,
          dateTz: tzOffset,
          userId: user.id,
          profileId: activeProfile.id,
          lower: lowerSelected,
          upper: upperSelected,
          temp: snapshot.temp,
          apparentTemp: snapshot.apparentTemp,
          rawReportId: rawReport.id
        }
      });
    });

    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('Submit error', err);
    return { ok: false, error: 'No se pudo guardar el registro' };
  }
}

export async function Edit(
  formData: Outfit,
  reportId: number
): Promise<ActionResult> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    const { user } = await getUser();
    if (!isPositiveInt(reportId)) {
      return { ok: false, error: 'ID de reporte inválido' };
    }

    const lowerSelected = formData?.lower;
    const upperSelected = formData?.upper;

    if (
      !lowerSelected ||
      !upperSelected ||
      !VALID_LOWERS.has(lowerSelected) ||
      !VALID_UPPERS.has(upperSelected)
    ) {
      return { ok: false, error: 'Prendas inválidas en el formulario' };
    }

    const report = await prisma.report.findFirst({
      where: { id: reportId, userId: user.id }
    });
    if (!report) {
      return { ok: false, error: 'El reporte no existe en la base de datos' };
    }

    await prisma.report.update({
      where: { id: report.id },
      data: { lower: lowerSelected, upper: upperSelected }
    });

    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('Edit error', err);
    return { ok: false, error: 'No se pudo editar el reporte' };
  }
}

export async function submitComfortFeedback(
  reportId: number,
  feedback: 'cold' | 'ok' | 'hot' | 'skipped'
): Promise<ActionResult> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    const { user } = await getUser();
    if (!isPositiveInt(reportId) || !VALID_FEEDBACK.has(feedback)) {
      return { ok: false, error: 'Datos de feedback inválidos' };
    }

    const report = await prisma.report.findFirst({
      where: { id: reportId, userId: user.id }
    });
    if (!report) {
      return { ok: false, error: 'Registro no encontrado' };
    }

    await prisma.report.update({
      where: { id: report.id },
      data: { comfortFeedback: feedback }
    });

    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('submitComfortFeedback error', err);
    return { ok: false, error: 'No se pudo guardar tu feedback' };
  }
}
