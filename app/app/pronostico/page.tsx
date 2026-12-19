import React, { type JSX } from 'react';
import { getUser } from '../../utils';
import { PronosticoClient } from './pronostico-client';
import { Content, Header, Title } from '@components/headers';
import { buildThermalLookupTable } from '@/lib/recommendation';

export const dynamic = 'force-dynamic';

export default async function Pronostico(): Promise<JSX.Element> {
  const { user, activeProfile } = await getUser();
  const table = await buildThermalLookupTable(user, activeProfile.id);

  return (
    <div>
      <Header>
        <Title>Pronóstico</Title>
      </Header>
      <Content>
        <PronosticoClient table={table} />
      </Content>
    </div>
  );
}
