import React, { type JSX } from 'react';
import SalidaForm from './form';
import { Content, Header, Title } from '@components/headers';

export default function SalidaPage(): JSX.Element {
  return (
    <div>
      <Header>
        <Title>Planificar salida</Title>
      </Header>
      <Content>
        <SalidaForm />
      </Content>
    </div>
  );
}
