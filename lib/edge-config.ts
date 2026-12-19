import { getAll } from '@vercel/edge-config';

export interface QmpEdgeConfig {
  aviso: string;
  readOnlyMode: boolean;
  maintenanceMessage: string;
  rateLimitMinutes: number;
  tripsEnabled: boolean;
  pushEnabled: boolean;
  publicApiEnabled: boolean;
}

const DEFAULT_CONFIG: QmpEdgeConfig = {
  aviso: '',
  readOnlyMode: false,
  maintenanceMessage: '',
  rateLimitMinutes: 30,
  tripsEnabled: true,
  pushEnabled: true,
  publicApiEnabled: true
};

function parseBool(value: unknown, fallback: boolean): boolean {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return fallback;
}

export async function getQmpEdgeConfig(): Promise<QmpEdgeConfig> {
  try {
    const items = await getAll([
      'aviso_qmp',
      'read_only_mode',
      'maintenance_message',
      'rate_limit_minutes',
      'trips_enabled',
      'push_enabled',
      'public_api_enabled'
    ]);

    const rawAviso = items?.aviso_qmp;
    const rawMaintMsg = items?.maintenance_message;
    const rawRateLimit = Number(items?.rate_limit_minutes);

    const rateLimitMinutes =
      Number.isFinite(rawRateLimit) && rawRateLimit >= 1 && rawRateLimit <= 1440
        ? Math.round(rawRateLimit)
        : 30;

    return {
      aviso:
        typeof rawAviso === 'string'
          ? rawAviso
          : rawAviso
          ? String(rawAviso)
          : '',
      readOnlyMode: parseBool(items?.read_only_mode, false),
      maintenanceMessage: typeof rawMaintMsg === 'string' ? rawMaintMsg : '',
      rateLimitMinutes,
      tripsEnabled: parseBool(items?.trips_enabled, true),
      pushEnabled: parseBool(items?.push_enabled, true),
      publicApiEnabled: parseBool(items?.public_api_enabled, true)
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
