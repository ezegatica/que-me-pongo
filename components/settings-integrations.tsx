'use client';

import {
  Bell,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Send,
  Trash2
} from 'lucide-react';
import React, { type JSX, useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  deletePushSubscription,
  generatePersonalApiKey,
  revokePersonalApiKey,
  savePushSubscription,
  sendTestPush
} from '@/app/app/settings/actions';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function SettingsIntegrations({
  initialApiKeyPrefix,
  initialPushHour,
  pushEnabled = true,
  publicApiEnabled = true
}: {
  initialApiKeyPrefix: string | null;
  initialPushHour: number | null;
  pushEnabled?: boolean;
  publicApiEnabled?: boolean;
}): JSX.Element {
  const [apiKeyPrefix, setApiKeyPrefix] = useState(initialApiKeyPrefix);
  const [newApiKey, setNewApiKey] = useState<string | null>(null);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushEndpoint, setPushEndpoint] = useState<string | null>(null);
  const [pushHour, setPushHour] = useState(initialPushHour ?? 8);
  const [isPending, startTransition] = useTransition();

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    const supported =
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window;
    setPushSupported(supported);
    if (!supported) return;

    navigator.serviceWorker
      .getRegistration('/sw.js')
      .then(reg => reg?.pushManager.getSubscription())
      .then(sub => {
        if (sub) setPushEndpoint(sub.endpoint);
      })
      .catch(() => {});
  }, []);

  const handleGenerateKey = () => {
    startTransition(async () => {
      const res = await generatePersonalApiKey();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setNewApiKey(res.data.apiKey);
      setApiKeyPrefix(res.data.prefix);
      toast.success('API key generada. Copiala ahora.');
    });
  };

  const handleRevokeKey = () => {
    startTransition(async () => {
      const res = await revokePersonalApiKey();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setNewApiKey(null);
      setApiKeyPrefix(null);
      toast.success('API key revocada');
    });
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copiado`);
    } catch {
      toast.error('No se pudo copiar al portapapeles');
    }
  };

  const handleEnablePush = () => {
    if (!vapidPublicKey) {
      toast.error('Falta configurar NEXT_PUBLIC_VAPID_PUBLIC_KEY en Vercel');
      return;
    }
    startTransition(async () => {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          toast.error('No diste permiso para recibir notificaciones');
          return;
        }
        const reg = await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource
        });
        const json = sub.toJSON();
        const res = await savePushSubscription({
          endpoint: sub.endpoint,
          p256dh: json.keys?.p256dh || '',
          auth: json.keys?.auth || '',
          hour: pushHour,
          tzOffset: -new Date().getTimezoneOffset()
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setPushEndpoint(sub.endpoint);
        toast.success(`Notificación matutina activa a las ${pushHour}:00`);
      } catch {
        toast.error('No se pudo suscribir a notificaciones push');
      }
    });
  };

  const handleDisablePush = () => {
    startTransition(async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js');
        const sub = await reg?.pushManager.getSubscription();
        const endpoint = pushEndpoint || sub?.endpoint;
        if (sub) await sub.unsubscribe();
        if (endpoint) {
          await deletePushSubscription(endpoint);
        }
        setPushEndpoint(null);
        toast.success('Notificación matutina desactivada');
      } catch {
        toast.error('No se pudo desactivar la notificación');
      }
    });
  };

  const handleTestPush = () => {
    if (!pushEndpoint) return;
    startTransition(async () => {
      const res = await sendTestPush(pushEndpoint);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success('Notificación de prueba enviada');
    });
  };

  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://qmp.ezegatica.com';
  const endpointPreview = `${origin}/api/v1/today`;
  const mcpEndpointPreview = `${origin}/api/mcp`;
  const mcpConfigSnippet = newApiKey
    ? JSON.stringify(
        {
          mcpServers: {
            'que-me-pongo': {
              url: mcpEndpointPreview,
              headers: {
                Authorization: `Bearer ${newApiKey}`
              }
            }
          }
        },
        null,
        2
      )
    : null;

  return (
    <>
      {/* Notificación matutina */}
      <Card id="notificaciones">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            Notificación matutina
          </CardTitle>
          <CardDescription>
            Recibí una push diaria en la PWA con el pronóstico del día y el
            outfit recomendado antes de salir.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!pushEnabled ? (
            <p className="text-sm text-muted-foreground">
              Las notificaciones push están temporalmente deshabilitadas.
            </p>
          ) : !pushSupported ? (
            <p className="text-sm text-muted-foreground">
              Este navegador no soporta notificaciones Web Push (en iPhone hay
              que instalarla como PWA primero).
            </p>
          ) : !vapidPublicKey ? (
            <p className="text-sm text-muted-foreground">
              Para habilitar push, configurá{' '}
              <code className="rounded bg-secondary px-1 py-0.5 text-xs">
                NEXT_PUBLIC_VAPID_PUBLIC_KEY
              </code>
              ,{' '}
              <code className="rounded bg-secondary px-1 py-0.5 text-xs">
                VAPID_PRIVATE_KEY
              </code>{' '}
              y{' '}
              <code className="rounded bg-secondary px-1 py-0.5 text-xs">
                CRON_SECRET
              </code>{' '}
              en Vercel.
            </p>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="push-hour">Hora</Label>
                <select
                  id="push-hour"
                  value={pushHour}
                  onChange={e => setPushHour(Number(e.target.value))}
                  className="flex h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
                >
                  {[6, 7, 8, 9, 10, 11, 12].map(h => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </div>
              <Button
                type="button"
                disabled={isPending}
                onClick={handleEnablePush}
              >
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {pushEndpoint ? 'Actualizar hora' : 'Activar'}
              </Button>
              {pushEndpoint && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending}
                    onClick={handleTestPush}
                  >
                    <Send className="h-4 w-4" />
                    Probar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isPending}
                    onClick={handleDisablePush}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    Desactivar
                  </Button>
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* API personal / Shortcuts / MCP */}
      <Card id="api">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            Atajos, API personal y MCP
          </CardTitle>
          <CardDescription>
            Usá tu API key en iOS Shortcuts/widgets o conectala como servidor
            MCP en Claude, Cursor o Antigravity para consultar y registrar desde
            el chat.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!publicApiEnabled && (
            <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              La API personal y el servidor MCP están temporalmente
              deshabilitados.
            </p>
          )}
          <div className="space-y-2">
            <div className="space-y-1">
              <Label htmlFor="rest-endpoint" className="text-xs text-muted-foreground">
                REST (Shortcuts)
              </Label>
              <div className="flex gap-2">
                <Input
                  id="rest-endpoint"
                  readOnly
                  value={endpointPreview}
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => void handleCopy(endpointPreview, 'Endpoint REST')}
                  aria-label="Copiar endpoint REST"
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="mcp-endpoint" className="text-xs text-muted-foreground">
                MCP (Asistentes IA)
              </Label>
              <div className="flex gap-2">
                <Input
                  id="mcp-endpoint"
                  readOnly
                  value={mcpEndpointPreview}
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => void handleCopy(mcpEndpointPreview, 'Endpoint MCP')}
                  aria-label="Copiar endpoint MCP"
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          {newApiKey && mcpConfigSnippet && (
            <div className="space-y-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3">
              <div className="space-y-2">
                <p className="text-xs font-medium text-emerald-800 dark:text-emerald-200">
                  Guardá esta clave ahora, no se vuelve a mostrar:
                </p>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={newApiKey}
                    className="font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => void handleCopy(newApiKey, 'API key')}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-emerald-500/25 pt-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-emerald-800 dark:text-emerald-200">
                    Configuración MCP lista para pegar:
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void handleCopy(mcpConfigSnippet, 'Config MCP')
                    }
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copiar config MCP
                  </Button>
                </div>
                <pre className="overflow-x-auto rounded-md border border-emerald-500/25 bg-background/80 p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
                  {mcpConfigSnippet}
                </pre>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {apiKeyPrefix && (
              <span className="rounded-md border border-border bg-secondary/50 px-2.5 py-1 font-mono text-xs text-muted-foreground">
                {apiKeyPrefix}••••••••
              </span>
            )}
            <Button
              type="button"
              size="sm"
              variant={apiKeyPrefix ? 'outline' : 'default'}
              disabled={isPending}
              onClick={handleGenerateKey}
            >
              {apiKeyPrefix ? 'Regenerar clave' : 'Generar API key'}
            </Button>
            {apiKeyPrefix && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isPending}
                onClick={handleRevokeKey}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
                Revocar
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            REST acepta{' '}
            <code className="rounded bg-secondary px-1 py-0.5">
              Authorization: Bearer qmp_...
            </code>{' '}
            o <code className="rounded bg-secondary px-1 py-0.5">?key=</code>.
            MCP usa solo{' '}
            <code className="rounded bg-secondary px-1 py-0.5">
              Authorization: Bearer qmp_...
            </code>{' '}
            (con rate limits y protección anti-duplicados para registros y
            feedback).
          </p>
        </CardContent>
      </Card>

      {/* Exportar mis datos */}
      <Card id="exportar">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Download className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            Exportar mis datos
          </CardTitle>
          <CardDescription>
            Descargá tus respuestas, perfiles y viajes en formato JSON o CSV.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <a href="/api/export?format=json" download>
              <Download className="h-4 w-4" />
              Descargar JSON
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href="/api/export?format=csv" download>
              <Download className="h-4 w-4" />
              Descargar CSV
            </a>
          </Button>
        </CardContent>
      </Card>
    </>
  );
}
