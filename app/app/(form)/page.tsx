import { ArrowRight, Clock, Plane } from 'lucide-react';
import Link from 'next/link';
import React, { type JSX, Suspense } from 'react';
import { prisma } from '@/app/db';
import {
  getLower,
  getUpper,
  getUser,
  round,
  userAnswered
} from '../../utils';
import WeatherForm from './form';
import WeatherFormLoading from './form-loading';
import { PastFeedbackCard } from './past-feedback-card';
import { RecommendationCard } from './recommendation-card';
import { Content, Header, RightText, Title } from '@components/headers';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { getQmpEdgeConfig } from '@/lib/edge-config';
import {
  buildThermalLookupTable,
  getPendingComfortFeedback
} from '@/lib/recommendation';
import { lookupOutfit } from '@/lib/recommendation-client';
import type { TripWeatherResult } from '@/lib/weather-types';

export const dynamic = 'force-dynamic';

function formatRelativeWhen(date: Date): string {
  const diffHours = Math.floor((Date.now() - date.getTime()) / 3_600_000);
  if (diffHours < 18) return `hace ${Math.max(1, diffHours)} h`;
  return 'ayer';
}

export default async function HomePage(): Promise<JSX.Element> {
  const { rateLimitMinutes, tripsEnabled } = await getQmpEdgeConfig();
  return (
    <div>
      <Header>
        <Title>Inicio</Title>
        <RightText>
          <Clock className="h-3.5 w-3.5" />
          Un registro cada {rateLimitMinutes} min
        </RightText>
      </Header>
      <Content>
        <Suspense fallback={<WeatherFormLoading />}>
          <HomeDashboard
            rateLimitMinutes={rateLimitMinutes}
            tripsEnabled={tripsEnabled}
          />
        </Suspense>
      </Content>
    </div>
  );
}

async function HomeDashboard({
  rateLimitMinutes,
  tripsEnabled
}: {
  rateLimitMinutes: number;
  tripsEnabled: boolean;
}): Promise<JSX.Element> {
  const { user, activeProfile } = await getUser();
  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );

  const [table, lastReport, pendingFeedback, nextTrip] = await Promise.all([
    buildThermalLookupTable(user, activeProfile.id),
    userAnswered(user, rateLimitMinutes),
    getPendingComfortFeedback(user.id),
    tripsEnabled
      ? prisma.trip.findFirst({
          where: { userId: user.id, endDate: { gte: todayUtc } },
          orderBy: { startDate: 'asc' }
        })
      : Promise.resolve(null)
  ]);

  const minutesLeft = lastReport
    ? Math.max(
        1,
        rateLimitMinutes -
          Math.floor((Date.now() - lastReport.date.getTime()) / 60_000)
      )
    : 0;

  let nextTripSummary: string | null = null;
  let nextTripDaysLabel: string | null = null;
  if (nextTrip) {
    const startUtc = new Date(
      Date.UTC(
        nextTrip.startDate.getUTCFullYear(),
        nextTrip.startDate.getUTCMonth(),
        nextTrip.startDate.getUTCDate()
      )
    );
    const daysUntil = Math.ceil(
      (startUtc.getTime() - todayUtc.getTime()) / 86_400_000
    );
    nextTripDaysLabel =
      daysUntil <= 0
        ? 'en curso'
        : daysUntil === 1
        ? 'mañana'
        : `en ${daysUntil} días`;

    const cw = nextTrip.weatherData as unknown as TripWeatherResult | null;
    if (cw && cw.days.length > 0) {
      const firstDay = cw.days[0];
      const rec = lookupOutfit(table, firstDay.apparentMin);
      nextTripSummary = `${round(firstDay.tempMin)}° / ${round(
        firstDay.tempMax
      )}° · ${getUpper(rec.upper).shortName} + ${getLower(rec.lower).shortName}`;
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {nextTrip && (
        <Link
          href="/app/viajes"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm transition hover:border-indigo-500/40"
        >
          <div className="flex items-center gap-2 text-foreground">
            <Plane className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            <span>
              Próximo viaje: <strong>{nextTrip.cityName}</strong> (
              {nextTripDaysLabel})
            </span>
            {nextTripSummary && (
              <span className="hidden text-xs tabular-nums text-muted-foreground sm:inline">
                · {nextTripSummary}
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-300">
            Ver <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      )}

      <RecommendationCard table={table} profileName={activeProfile.name} />

      {pendingFeedback && (
        <PastFeedbackCard
          reportId={pendingFeedback.id}
          upperLabel={
            getUpper(pendingFeedback.upper as 'shirt' | 'hoodie' | 'jacket')
              .shortName
          }
          lowerLabel={
            getLower(pendingFeedback.lower as 'shorts' | 'pants').shortName
          }
          temp={pendingFeedback.apparentTemp ?? pendingFeedback.temp}
          whenLabel={formatRelativeWhen(pendingFeedback.date)}
          profileName={pendingFeedback.profile?.name}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">¿Qué llevás puesto ahora?</CardTitle>
          <CardDescription>
            Se guarda en tu perfil{' '}
            <strong className="text-foreground">{activeProfile.name}</strong>{' '}
            con el clima actual de {user.cityName}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {lastReport ? (
            <div className="rounded-lg border border-border bg-secondary/35 p-4 text-sm">
              <p className="font-medium text-foreground">
                Ya registraste tu outfit recientemente.
              </p>
              <p className="mt-1 text-muted-foreground">
                Vas a poder registrar otro en{' '}
                <strong className="tabular-nums text-foreground">
                  {minutesLeft}
                </strong>{' '}
                minuto{minutesLeft === 1 ? '' : 's'}.
              </p>
            </div>
          ) : (
            <WeatherForm />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
