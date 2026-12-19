import React, { type JSX } from 'react';
import { prisma } from '../../db';
import { getUser } from '../../utils';
import { HistoryClient } from './history-client';
import { ThermalProfileChart } from './thermal-profile-chart';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getThermalProfileStats } from '@/lib/recommendation';

const INITIAL_LIMIT = 24;

export default async function RespuestasLista(): Promise<JSX.Element> {
  const { user, profiles, activeProfile } = await getUser();

  const [respuestas, totalCount, thermalStats] = await Promise.all([
    prisma.report.findMany({
      where: { userId: user.id },
      include: { profile: true },
      orderBy: { date: 'desc' },
      take: INITIAL_LIMIT
    }),
    prisma.report.count({ where: { userId: user.id } }),
    getThermalProfileStats(user.id, activeProfile.id)
  ]);

  return (
    <Tabs defaultValue="history">
      <TabsList>
        <TabsTrigger value="history">Historial ({totalCount})</TabsTrigger>
        <TabsTrigger value="thermal">Mi perfil térmico</TabsTrigger>
      </TabsList>

      <TabsContent value="history">
        <HistoryClient
          initialItems={respuestas}
          initialHasMore={respuestas.length < totalCount}
          initialTotal={totalCount}
          profiles={profiles}
        />
      </TabsContent>

      <TabsContent value="thermal">
        <ThermalProfileChart
          stats={thermalStats}
          profileName={activeProfile.name}
        />
      </TabsContent>
    </Tabs>
  );
}
