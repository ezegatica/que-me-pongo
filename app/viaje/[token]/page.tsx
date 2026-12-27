import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import React, { type JSX } from 'react';
import { prisma } from '@/app/db';
import { getDayLong, getLower, getUpper, round } from '@/app/utils';
import { WeatherIcon } from '@/components/weather-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { buildThermalLookupTable } from '@/lib/recommendation';
import { computeTripPackingClient } from '@/lib/recommendation-client';
import type { TripWeatherResult } from '@/lib/weather-types';

export const dynamic = 'force-dynamic';

export default async function SharedTripPage({
  params
}: {
  params: Promise<{ token: string }>;
}): Promise<JSX.Element> {
  const { token } = await params;

  const isValidToken = /^[A-Za-z0-9_-]{8,32}$/.test(token);
  const trip = isValidToken
    ? await prisma.trip.findUnique({
        where: { shareToken: token },
        include: { user: true, profile: true }
      })
    : null;

  if (!trip) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
        <Card className="max-w-md text-center">
          <CardHeader>
            <CardTitle>Enlace no disponible</CardTitle>
            <CardDescription>
              Este viaje compartido no existe o fue revocado por su creador.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/">
                Ir a ¿Qué me pongo? <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const startIso = trip.startDate.toISOString().slice(0, 10);
  const endIso = trip.endDate.toISOString().slice(0, 10);
  const durationDays =
    Math.max(
      0,
      Math.round((trip.endDate.getTime() - trip.startDate.getTime()) / 86_400_000)
    ) + 1;

  const cachedWeather = trip.weatherData as unknown as TripWeatherResult | null;
  const table = await buildThermalLookupTable(trip.user, trip.profileId);
  const computed = cachedWeather
    ? computeTripPackingClient(table, cachedWeather.days)
    : null;

  const packingItems = computed
    ? [
        { label: 'Remeras', qty: computed.packing.shirt },
        { label: 'Buzos', qty: computed.packing.hoodie },
        { label: 'Camperas', qty: computed.packing.jacket },
        { label: 'Shorts', qty: computed.packing.shorts },
        { label: 'Pantalones', qty: computed.packing.pants }
      ].filter(i => i.qty > 0)
    : [];

  return (
    <div className="min-h-screen bg-background px-4 py-10 text-foreground sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-foreground"
          >
            <Image
              src="/qmp.png"
              alt="¿Qué me pongo?"
              width={24}
              height={24}
              className="h-6 w-6 rounded-md object-contain"
            />
            ¿Qué me pongo?
          </Link>
          <Badge variant="secondary">Viaje compartido</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{trip.name}</CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {trip.cityName}, {trip.cityCountry}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <CalendarDays className="h-3.5 w-3.5" />
                {getDayLong(startIso)} → {getDayLong(endIso)} · {durationDays}{' '}
                {durationDays === 1 ? 'día' : 'días'}
              </span>
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {!computed ? (
              <p className="text-sm text-muted-foreground">
                Todavía no hay pronóstico guardado para este viaje.
              </p>
            ) : (
              <>
                <div className="rounded-lg border border-border bg-secondary/35 p-3.5">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Valija sugerida
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {packingItems.map(item => (
                      <span
                        key={item.label}
                        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-sm"
                      >
                        <strong className="tabular-nums text-indigo-600 dark:text-indigo-300">
                          {item.qty}×
                        </strong>
                        <span>{item.label}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {computed.dayRecommendations.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {computed.dayRecommendations.map(dr => (
                      <div
                        key={dr.day.date}
                        className="flex min-w-[118px] flex-col items-center gap-1 rounded-lg border border-border bg-secondary/25 p-3 text-center"
                      >
                        <span className="text-[11px] font-medium capitalize text-muted-foreground">
                          {getDayLong(dr.day.date)}
                        </span>
                        <WeatherIcon
                          name={dr.day.info.icon}
                          className="h-5 w-5 text-indigo-500 dark:text-indigo-300"
                        />
                        <span className="text-sm font-semibold tabular-nums">
                          {round(dr.day.tempMin)}° / {round(dr.day.tempMax)}°
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {getUpper(dr.recommendedUpper).shortName} ·{' '}
                          {getLower(dr.recommendedLower).shortName}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
