import { getAll } from '@vercel/edge-config';

export interface QmpEdgeConfig {
  aviso: string;
  readOnlyMode: boolean;
  maintenanceMessage: string;
  rateLimitMinutes: number;
}

const DEFAULT_CONFIG: QmpEdgeConfig = {
  aviso: '',
  readOnlyMode: false,
  maintenanceMessage: '',
  rateLimitMinutes: 30
};

export async function getQmpEdgeConfig(): Promise<QmpEdgeConfig> {
  try {
    const items = await getAll([
      'aviso_qmp',
      'read_only_mode',
      'maintenance_message',
      'rate_limit_minutes'
    ]);

    const rawAviso = items?.aviso_qmp;
    const rawReadOnly = items?.read_only_mode;
    const rawMaintMsg = items?.maintenance_message;
    const rawRateLimit = Number(items?.rate_limit_minutes);

    const rateLimitMinutes =
      Number.isFinite(rawRateLimit) && rawRateLimit >= 1 && rawRateLimit <= 1440
        ? Math.round(rawRateLimit)
        : 30;

    return {
      aviso: typeof rawAviso === 'string' ? rawAviso : rawAviso ? String(rawAviso) : '',
      readOnlyMode: rawReadOnly === true || rawReadOnly === 'true',
      maintenanceMessage:
        typeof rawMaintMsg === 'string' ? rawMaintMsg : '',
      rateLimitMinutes
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export async function assertWritable(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const cfg = await getQmpEdgeConfig();
  if (cfg.readOnlyMode) {
    return {
      ok: false,
      error:
        cfg.maintenanceMessage.trim() ||
        'La app está temporalmente en modo solo lectura.'
    };
  }
  return { ok: true };
}
