import React, { type JSX, Suspense } from 'react';
import { prisma } from '@/app/db';
import { getUser } from '@/app/utils';
import { Content, Header, Title } from '@components/headers';
import { Skeleton } from '@/components/ui/skeleton';
import { buildThermalTablesForProfiles } from '@/lib/recommendation';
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

  // Single Postgres query for all referenced profiles (no external HTTP calls in SSR)
  const thermalTables = await buildThermalTablesForProfiles(
    user,
    profiles,
    profileIds
  );

  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );

  const serialized: SerializedTrip[] = trips.map(t => ({
    id: t.id,
    name: t.name,
    cityName: t.cityName,
    cityCountry: t.cityCountry,
    cityLat: t.cityLat,
    cityLon: t.cityLon,
    startDateIso: t.startDate.toISOString().slice(0, 10),
    endDateIso: t.endDate.toISOString().slice(0, 10),
    isPast: t.endDate < todayUtc,
    profileId: t.profileId,
    profileName: t.profile?.name ?? null
  }));

  return (
    <TripsClient
      trips={serialized}
      profiles={profiles}
      activeProfileId={activeProfile.id}
      thermalTables={thermalTables}
    />
  );
}
