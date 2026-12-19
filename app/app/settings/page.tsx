import React, { type JSX } from 'react';
import { prisma } from '@/app/db';
import { getUser } from '../../utils';
import SettingsForm from './settings-form';
import { getAccountCenterUrl, getSsoProfile, getSsoUrl } from '@/lib/auth';
import { getQmpEdgeConfig } from '@/lib/edge-config';
import { Content, Header, Title } from '@components/headers';

export const dynamic = 'force-dynamic';

export default async function Configuracion(): Promise<JSX.Element> {
  const { user, profiles, activeProfile } = await getUser();
  const [ssoProfile, pushSub, edgeConfig] = await Promise.all([
    getSsoProfile(),
    prisma.pushSubscription.findFirst({
      where: { userId: user.id, enabled: true },
      orderBy: { createdAt: 'desc' }
    }),
    getQmpEdgeConfig()
  ]);

  return (
    <div>
      <Header>
        <Title>Configuración</Title>
      </Header>
      <Content>
        <SettingsForm
          user={user}
          profiles={profiles}
          activeProfile={activeProfile}
          ssoProfile={ssoProfile}
          ssoUrl={getSsoUrl()}
          accountCenterUrl={getAccountCenterUrl()}
          initialPushHour={pushSub?.hour ?? null}
          pushEnabled={edgeConfig.pushEnabled}
          publicApiEnabled={edgeConfig.publicApiEnabled}
        />
      </Content>
    </div>
  );
}
