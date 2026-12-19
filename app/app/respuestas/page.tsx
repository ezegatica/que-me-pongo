import React, { type JSX, Suspense } from 'react';
import RespuestasLista from './respuestas-lista';
import { Content, Header, RightText, Title } from '@components/headers';
import { Skeleton } from '@/components/ui/skeleton';

export const dynamic = 'force-dynamic';

export default function MisRespuestas(): JSX.Element {
  return (
    <div>
      <Header>
        <Title>Mis respuestas</Title>
        <RightText>Últimas 50 respuestas y perfil térmico</RightText>
      </Header>
      <Content>
        <Suspense
          fallback={
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-36 rounded-xl" />
              ))}
            </div>
          }
        >
          <RespuestasLista />
        </Suspense>
      </Content>
    </div>
  );
}
