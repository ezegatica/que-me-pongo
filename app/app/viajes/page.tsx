import React, { type JSX, Suspense } from 'react';
import { prisma } from '@/app/db';
import { getUser } from '@/app/utils';
import { Content, Header, Title } from '@components/headers';
import { Skeleton } from '@/components/ui/skeleton';
import { buildThermalTablesForProfiles } from '@/lib/recommendation';
import type { TripWeatherResult } from '@/lib/weather-types';
import { type SerializedTrip, TripsClient } from './trips-client';

export const dynamic = 'force-dynamic';

export default function ViajesPage(): JSX.Element {
  return (
    <div>
      <Header>
        <Title>Mis viajes</Title>
      </Header>
      <Content>
        <Suspense
          fallback={
            <div className="space-y-4">
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
          }
        >
          <TripsLoader />
        </Suspense>
      </Content>
    </div>
  );
}

async function TripsLoader(): Promise<JSX.Element> {
  const { user, profiles, activeProfile } = await getUser();
  const trips = await prisma.trip.findMany({
    where: { userId: user.id },
    include: { profile: true },
    orderBy: { startDate: 'asc' }
  });

  const profileIds = [
    activeProfile.id,
    ...trips.map(t => t.profileId).filter((id): id is number => id !== null)
  ];

  const thermalTables = await buildThermalTablesForProfiles(
    user,
    profiles,
    profileIds
  );

  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );

  const serialized: SerializedTrip[] = trips.map(t => {
    const startUtc = new Date(
      Date.UTC(
        t.startDate.getUTCFullYear(),
        t.startDate.getUTCMonth(),
        t.startDate.getUTCDate()
      )
    );
    const endUtc = new Date(
      Date.UTC(
        t.endDate.getUTCFullYear(),
        t.endDate.getUTCMonth(),
        t.endDate.getUTCDate()
      )
    );
    const durationDays =
      Math.max(0, Math.round((endUtc.getTime() - startUtc.getTime()) / 86_400_000)) + 1;

    return {
      id: t.id,
      name: t.name,
      cityName: t.cityName,
      cityCountry: t.cityCountry,
      cityLat: t.cityLat,
      cityLon: t.cityLon,
      startDateIso: t.startDate.toISOString().slice(0, 10),
      endDateIso: t.endDate.toISOString().slice(0, 10),
      durationDays,
      isPast: t.endDate < todayUtc,
      profileId: t.profileId,
      profileName: t.profile?.name ?? null,
      shareToken: t.shareToken,
      cachedWeather: (t.weatherData as unknown as TripWeatherResult | null) ?? null,
      weatherUpdatedAt: t.weatherUpdatedAt
        ? t.weatherUpdatedAt.toISOString()
        : null
    };
  });

  return (
    <TripsClient
      trips={serialized}
      profiles={profiles}
      activeProfileId={activeProfile.id}
      thermalTables={thermalTables}
    />
  );
}
