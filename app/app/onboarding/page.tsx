import React, { type JSX } from 'react';
import { getUser } from '../../utils';
import { OnboardingClient } from './onboarding-client';
import { Content, Header, Title } from '@components/headers';
import type { ThermalSensitivity } from '@/lib/recommendation';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage(): Promise<JSX.Element> {
  const { user } = await getUser();
  return (
    <div>
      <Header>
        <Title>¡Bienvenido!</Title>
      </Header>
      <Content>
        <OnboardingClient
          initialCity={{
            name: user.cityName,
            country: user.cityCountry,
            lat: user.cityLat,
            lon: user.cityLon
          }}
          initialSensitivity={
            (user.thermalSensitivity as ThermalSensitivity) || 'normal'
          }
        />
      </Content>
    </div>
  );
}
