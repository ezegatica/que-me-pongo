import React, { type JSX } from 'react';
import { PronosticoClient } from './pronostico-client';
import { Content, Header, Title } from '@components/headers';

export default function Pronostico(): JSX.Element {
  return (
    <div>
      <Header>
        <Title>Pronóstico</Title>
      </Header>
      <Content>
        <PronosticoClient />
      </Content>
    </div>
  );
}
