import React, { type JSX } from 'react';
import { prisma } from '../../db';
import { getUser } from '../../utils';
import ReportCard from './card';
import { ThermalProfileChart } from './thermal-profile-chart';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getThermalProfileStats } from '@/lib/recommendation';

export default async function RespuestasLista(): Promise<JSX.Element> {
  const { user, activeProfile } = await getUser();

  const [respuestas, thermalStats] = await Promise.all([
    prisma.report.findMany({
      where: { userId: user.id },
      include: { profile: true },
      orderBy: { date: 'desc' },
      take: 50
    }),
    getThermalProfileStats(user.id, activeProfile.id)
  ]);

  return (
    <Tabs defaultValue="history">
      <TabsList>
        <TabsTrigger value="history">
          Historial ({respuestas.length})
        </TabsTrigger>
        <TabsTrigger value="thermal">Mi perfil térmico</TabsTrigger>
      </TabsList>

      <TabsContent value="history">
        {respuestas.length === 0 ? (
          <p className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            Todavía no tenés respuestas registradas.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {respuestas.map(respuesta => (
              <ReportCard report={respuesta} key={respuesta.id} />
            ))}
          </div>
        )}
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
