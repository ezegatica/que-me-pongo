import React, { type JSX, Suspense } from 'react';
import { prisma } from '@/app/db';
import { getUser } from '@/app/utils';
import { Content, Header, Title } from '@components/headers';
import { Skeleton } from '@/components/ui/skeleton';
import { recommendForTrip } from '@/lib/recommendation';
import { getTripForecast } from '@/lib/weather';
import { type EnrichedTrip, TripsClient } from './trips-client';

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

  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );

  const enriched: EnrichedTrip[] = await Promise.all(
    trips.map(async t => {
      const weather = await getTripForecast(
        t.cityLat,
        t.cityLon,
        t.startDate,
        t.endDate
      );
      const { dayRecommendations, packing } = await recommendForTrip(
        user,
        t.profileId ?? activeProfile.id,
        weather.days
      );
      return {
        id: t.id,
        name: t.name,
        cityName: t.cityName,
        cityCountry: t.cityCountry,
        startDateIso: t.startDate.toISOString().slice(0, 10),
        endDateIso: t.endDate.toISOString().slice(0, 10),
        isPast: t.endDate < todayUtc,
        profileName: t.profile?.name ?? null,
        weather,
        dayRecommendations,
        packing
      };
    })
  );

  return (
    <TripsClient
      trips={enriched}
      profiles={profiles}
      activeProfileId={activeProfile.id}
    />
  );
}
