import React, { type JSX } from 'react';
import { getUser } from '../../utils';
import SalidaForm from './form';
import { Content, Header, Title } from '@components/headers';
import { buildThermalLookupTable } from '@/lib/recommendation';

export const dynamic = 'force-dynamic';

export default async function SalidaPage(): Promise<JSX.Element> {
  const { user, activeProfile } = await getUser();
  const table = await buildThermalLookupTable(user, activeProfile.id);

  return (
    <div>
      <Header>
        <Title>Planificar salida</Title>
      </Header>
      <Content>
        <SalidaForm table={table} />
      </Content>
    </div>
  );
}
