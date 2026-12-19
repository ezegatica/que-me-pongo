import { CalendarClock, Clock, Shirt, Sparkles } from 'lucide-react';
import Link from 'next/link';
import React, { type JSX, Suspense } from 'react';
import {
  config,
  getLower,
  getUpper,
  getUser,
  round,
  userAnswered
} from '../../utils';
import WeatherForm from './form';
import WeatherFormLoading from './form-loading';
import { PastFeedbackCard } from './past-feedback-card';
import { Content, Header, RightText, Title } from '@components/headers';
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
import {
  type ConfidenceLevel,
  getPendingComfortFeedback,
  recommendOutfitForConditions
} from '@/lib/recommendation';
import { getWeatherData } from '@/lib/weather';

export const dynamic = 'force-dynamic';

const CONFIDENCE_META: Record<
  ConfidenceLevel,
  { label: string; variant: 'success' | 'default' | 'warning' | 'secondary' }
> = {
  high: { label: 'Confianza alta', variant: 'success' },
  medium: { label: 'Confianza media', variant: 'default' },
  low: { label: 'Confianza baja', variant: 'warning' },
  initial: { label: 'Sugerencia inicial', variant: 'secondary' }
};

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
  const [weather, lastReport, pendingFeedback] = await Promise.all([
    getWeatherData(user.cityLat, user.cityLon),
    userAnswered(user),
    getPendingComfortFeedback(user.id)
  ]);

  const recommendation = await recommendOutfitForConditions({
    user,
    profileId: activeProfile.id,
    apparentTemp: weather.current.apparentTemp,
    windSpeed: weather.current.windSpeed,
    humidity: weather.current.humidity
  });

  const upper = getUpper(recommendation.upper);
  const lower = getLower(recommendation.lower);
  const confMeta = CONFIDENCE_META[recommendation.confidence];

  const minutesLeft = lastReport
    ? Math.max(
        1,
        config.rateLimits.formAnswer -
          Math.floor((Date.now() - lastReport.date.getTime()) / 60_000)
      )
    : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Recomendación actual */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-400" />
              <CardTitle className="text-base">
                Qué ponerte ahora · {activeProfile.name}
              </CardTitle>
            </div>
            <Badge variant={confMeta.variant}>{confMeta.label}</Badge>
          </div>
          <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {user.cityName}, {user.cityCountry}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 tabular-nums text-foreground">
              <WeatherIcon
                name={weather.current.info.icon}
                className="h-3.5 w-3.5 text-indigo-300"
              />
              {round(weather.current.temp)}°C
            </span>
            <span>
              (ST{' '}
              <span className="tabular-nums text-foreground">
                {round(weather.current.apparentTemp)}°C
              </span>
              )
            </span>
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center gap-3 rounded-lg border border-border bg-secondary/40 p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
                <Shirt className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Arriba
                </p>
                <p className="text-base font-semibold text-foreground">
                  {upper.displayName}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-border bg-secondary/40 p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
                <span className="text-sm font-bold">↓</span>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Abajo
                </p>
                <p className="text-base font-semibold text-foreground">
                  {lower.displayName}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {recommendation.isInitialSuggestion
                ? 'Todavía no tenés registros cerca de esta sensación térmica. Estimación inicial según tu sensibilidad.'
                : recommendation.usedFallbackProfile
                ? `Pocos datos en "${activeProfile.name}". Usando tu perfil "${recommendation.fallbackProfileName}" (${recommendation.sampleCount} registros).`
                : `Basado en ${recommendation.sampleCount} registro${
                    recommendation.sampleCount === 1 ? '' : 's'
                  } cercano${recommendation.sampleCount === 1 ? '' : 's'}${
                    recommendation.avgTemp !== null
                      ? ` (~${recommendation.avgTemp}°C)`
                      : ''
                  }.`}
            </span>
            <Button asChild variant="ghost" size="sm" className="h-7 px-2">
              <Link href="/app/salida">
                <CalendarClock className="h-3.5 w-3.5" />
                Planificar salida
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Feedback de un registro reciente */}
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

      {/* Registro rápido */}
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
            <div className="rounded-lg border border-border bg-secondary/30 p-4 text-sm">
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
