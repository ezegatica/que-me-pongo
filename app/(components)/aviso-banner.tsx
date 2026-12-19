'use client';
import { AlertTriangle, X } from 'lucide-react';
import React, { type JSX } from 'react';

export default function AvisoBanner({ aviso }: { aviso: string }): JSX.Element {
  const [hideAviso, setHideAviso] = React.useState(true);

  React.useEffect(() => {
    const hideAvisoStg = localStorage.getItem('hideAviso');
    if (hideAvisoStg === 'false') {
      setHideAviso(false);
    }
    if (hideAvisoStg === null) {
      localStorage.setItem('hideAviso', 'false');
      setHideAviso(false);
    }
  }, []);

  React.useEffect(() => {
    const lastAviso = localStorage.getItem('lastAviso');
    if (lastAviso && lastAviso !== aviso) {
      setHideAviso(false);
      localStorage.setItem('hideAviso', 'false');
      localStorage.setItem('lastAviso', aviso);
    }
    if (lastAviso === null) {
      localStorage.setItem('lastAviso', aviso);
    }
  }, [hideAviso, aviso]);

  function hideAvisoHandler(): void {
    setHideAviso(true);
    localStorage.setItem('hideAviso', 'true');
    localStorage.setItem('lastAviso', aviso);
  }

  if (!aviso || hideAviso) return <></>;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-xl rounded-lg border border-amber-500/30 bg-amber-950/90 p-3.5 text-amber-100 shadow-lg backdrop-blur-sm">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <p className="flex-1 text-sm leading-5">
          <span className="mr-1.5 font-semibold text-amber-200">Aviso:</span>
          {aviso}
        </p>
        <button
          type="button"
          onClick={hideAvisoHandler}
          className="rounded-md p-1 text-amber-300 hover:bg-amber-900/60"
          aria-label="Cerrar aviso"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
