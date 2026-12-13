'use server';

import React, { type JSX } from 'react';
import { getUser } from '../../utils';
import SettingsForm from './settings-form';
import { getAccountCenterUrl, getSsoProfile, getSsoUrl } from '@/lib/auth';
import { Content, Header, Title } from '@components/headers';

export default async function Configuracion(): Promise<JSX.Element> {
  const { user } = await getUser();
  const ssoProfile = await getSsoProfile();

  return (
    <div>
      <Header>
        <Title>Configuración</Title>
      </Header>
      <Content>
        <SettingsForm
          user={user}
          ssoProfile={ssoProfile}
          ssoUrl={getSsoUrl()}
          accountCenterUrl={getAccountCenterUrl()}
        />
      </Content>
    </div>
  );
}
