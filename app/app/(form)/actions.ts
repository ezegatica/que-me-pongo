'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '../../db';
import { Outfit, getUser, userAnswered } from '../../utils';
import { getWeatherData } from '@/lib/weather';

export async function Submit(formData: Outfit): Promise<void> {
  const { user, activeProfile } = await getUser();
  const lowerSelected = formData.lower;
  const upperSelected = formData.upper;

  if (!lowerSelected || !upperSelected) {
    throw new Error('Faltan prendas en el formulario');
  }

  const alreadyReported = await userAnswered(user);
  if (alreadyReported) {
    throw new Error('Ya registraste tu outfit recientemente');
  }

  const weather = await getWeatherData(user.cityLat, user.cityLon);
  const now = Date.now();
  const day = Math.floor(now / 86_400_000);
  const date = new Date(now);
  const todayDaily = weather.daily[0];

  await prisma.$transaction(async tx => {
    const rawReport = await tx.rawReport.create({
      data: {
        city: user.cityName,
        city_id: 0,
        country: user.cityCountry,
        lat: user.cityLat,
        lon: user.cityLon,
        humidity: weather.current.humidity,
        pressure: weather.current.pressure,
        temp: weather.current.temp,
        apparent_temp: weather.current.apparentTemp,
        temp_max: todayDaily?.tempMax ?? weather.current.temp,
        temp_min: todayDaily?.tempMin ?? weather.current.temp,
        precipitation_prob: weather.hourly[0]?.precipProb ?? 0,
        wind_deg: weather.current.windDeg,
        wind_speed: weather.current.windSpeed,
        weather_code: weather.current.weatherCode,
        weather_icon: weather.current.info.icon
      }
    });

    await tx.report.create({
      data: {
        day,
        date,
        dateTz: weather.utcOffsetSeconds,
        userId: user.id,
        profileId: activeProfile.id,
        lower: lowerSelected,
        upper: upperSelected,
        temp: weather.current.temp,
        apparentTemp: weather.current.apparentTemp,
        rawReportId: rawReport.id
      }
    });
  });

  revalidatePath('/app', 'layout');
}

export async function Edit(formData: Outfit, reportId: number): Promise<void> {
  const { user } = await getUser();
  const lowerSelected = formData.lower;
  const upperSelected = formData.upper;

  if (!lowerSelected || !upperSelected) {
    throw new Error('Faltan prendas en el formulario');
  }

  const report = await prisma.report.findUnique({ where: { id: reportId } });
  if (!report) {
    throw new Error('El reporte no existe en la base de datos');
  }
  if (report.userId !== user.id) {
    throw new Error('Solo puedes editar reportes tuyos');
  }

  await prisma.report.update({
    where: { id: reportId },
    data: { lower: lowerSelected, upper: upperSelected }
  });

  revalidatePath('/app', 'layout');
}

export async function submitComfortFeedback(
  reportId: number,
  feedback: 'cold' | 'ok' | 'hot' | 'skipped'
): Promise<void> {
  const { user } = await getUser();
  const report = await prisma.report.findFirst({
    where: { id: reportId, userId: user.id }
  });
  if (!report) {
    throw new Error('Registro no encontrado');
  }

  await prisma.report.update({
    where: { id: report.id },
    data: { comfortFeedback: feedback }
  });

  revalidatePath('/app', 'layout');
}
