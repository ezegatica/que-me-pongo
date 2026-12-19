import { Clock } from 'lucide-react';
import React, { type JSX, Suspense } from 'react';
import {
  config,
  getLower,
  getUpper,
  getUser,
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
import {
  buildThermalLookupTable,
  getPendingComfortFeedback
} from '@/lib/recommendation';

export const dynamic = 'force-dynamic';

function formatRelativeWhen(date: Date): string {
  const diffHours = Math.floor((Date.now() - date.getTime()) / 3_600_000);
  if (diffHours < 18) return `hace ${Math.max(1, diffHours)} h`;
  return 'ayer';
}

export default function HomePage(): JSX.Element {
  return (
    <div>
      <Header>
        <Title>Inicio</Title>
        <RightText>
          <Clock className="h-3.5 w-3.5" />
          Un registro cada {config.rateLimits.formAnswer} min
        </RightText>
      </Header>
      <Content>
        <Suspense fallback={<WeatherFormLoading />}>
          <HomeDashboard />
        </Suspense>
      </Content>
    </div>
  );
}

async function HomeDashboard(): Promise<JSX.Element> {
  const { user, activeProfile } = await getUser();
  const [table, lastReport, pendingFeedback] = await Promise.all([
    buildThermalLookupTable(user, activeProfile.id),
    userAnswered(user),
    getPendingComfortFeedback(user.id)
  ]);

  const minutesLeft = lastReport
    ? Math.max(
        1,
        config.rateLimits.formAnswer -
          Math.floor((Date.now() - lastReport.date.getTime()) / 60_000)
      )
    : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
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
