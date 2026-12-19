import { ShieldAlert } from 'lucide-react';
import React, { type JSX } from 'react';
import AvisoBanner from '../(components)/aviso-banner';
import OnboarderBanner from '../(components)/onboarder-banner';
import { getUser } from '../utils';
import { getQmpEdgeConfig } from '@/lib/edge-config';

export default async function Banners(): Promise<JSX.Element> {
  const [{ user }, edgeConfig] = await Promise.all([
    getUser(),
    getQmpEdgeConfig()
  ]);

  return (
    <>
      {edgeConfig.readOnlyMode && (
        <div className="border-b border-amber-500/35 bg-amber-500/10 px-4 py-2.5 sm:px-6 lg:px-8 lg:pr-[21rem] xl:pr-[25.5rem]">
          <div className="flex items-center gap-2 text-sm text-amber-900 dark:text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Modo solo lectura:</strong>{' '}
              {edgeConfig.maintenanceMessage.trim() ||
                'Temporalmente no se permiten guardar cambios ni crear registros.'}
            </span>
          </div>
        </div>
      )}
      <OnboarderBanner user={user} />
      <AvisoBanner aviso={edgeConfig.aviso} />
    </>
  );
}
