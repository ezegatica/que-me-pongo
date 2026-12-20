import { createHash } from 'crypto';
import type { User } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/app/db';
import { getLower, getUpper, userAnswered } from '@/app/utils';
import { assertWritable, getQmpEdgeConfig } from '@/lib/edge-config';
import {
  buildThermalLookupTable,
  buildThermalTablesForProfiles,
  ensureUserProfiles,
  getPendingComfortFeedback,
  getThermalProfileStats
} from '@/lib/recommendation';
import {
  type LowerType,
  type UpperType,
  computeOutingClient,
  computeTripPackingClient,
  lookupOutfit
} from '@/lib/recommendation-client';
import {
  type DailyWeatherPoint,
  type HourlyWeatherPoint,
  type TripWeatherResult,
  type WeatherBundle,
  wmoCodeToInfo
} from '@/lib/weather-types';

const MCP_PROTOCOL_VERSION = '2025-03-26';

// In-memory sliding-window rate limiters (best-effort per runtime instance;
// DB-backed guards protect qmp_log_outfit and qmp_submit_feedback durably).
const GENERAL_WINDOW_MS = 60_000;
const GENERAL_MAX_REQUESTS = 30;
const WRITE_WINDOW_MS = 15 * 60_000;
const WRITE_MAX_REQUESTS = 5;
const DAILY_LOG_CAP = 10;

const generalBuckets = new Map<string, number[]>();
const writeBuckets = new Map<string, number[]>();

function checkSlidingWindow(
  buckets: Map<string, number[]>,
  key: string,
  windowMs: number,
  maxRequests: number
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (buckets.get(key) ?? []).filter(ts => ts > cutoff);

  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    buckets.set(key, recent);
    return { allowed: false, retryAfterSeconds };
  }

  recent.push(now);
  buckets.set(key, recent);
  return { allowed: true };
}

export function checkGeneralRateLimit(userId: string) {
  return checkSlidingWindow(
    generalBuckets,
    userId,
    GENERAL_WINDOW_MS,
    GENERAL_MAX_REQUESTS
  );
}

function checkWriteRateLimit(userId: string) {
  return checkSlidingWindow(
    writeBuckets,
    userId,
    WRITE_WINDOW_MS,
    WRITE_MAX_REQUESTS
  );
}

export async function authenticateMcpUser(
  request: Request
): Promise<{ user: User } | { status: 401 | 503; error: string }> {
  const cfg = await getQmpEdgeConfig();
  if (!cfg.publicApiEnabled) {
    return {
      status: 503,
      error: 'API personal y MCP temporalmente deshabilitados'
    };
  }

  const authHeader = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const key = match?.[1]?.trim();

  if (!key || !key.startsWith('qmp_')) {
    return {
      status: 401,
      error: 'API key faltante o inválida. Usá Authorization: Bearer qmp_...'
    };
  }

  const hash = createHash('sha256').update(key).digest('hex');
  const user = await prisma.user.findUnique({ where: { apiKeyHash: hash } });
  if (!user) {
    return { status: 401, error: 'API key inválida o revocada' };
  }

  return { user };
}

async function resolveProfileId(
  user: User,
  requestedProfileId: unknown
): Promise<number | null> {
  if (
    requestedProfileId === undefined ||
    requestedProfileId === null ||
    requestedProfileId === ''
  ) {
    return user.activeProfileId;
  }

  const pid = Number(requestedProfileId);
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error('profileId inválido');
  }

  const profile = await prisma.profile.findFirst({
    where: { id: pid, userId: user.id }
  });
  if (!profile) {
    throw new Error('No se encontró ese perfil en tu cuenta');
  }
  return profile.id;
}

async function fetchServerWeather(lat: number, lon: number): Promise<WeatherBundle> {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', lat.toFixed(4));
  url.searchParams.set('longitude', lon.toFixed(4));
  url.searchParams.set(
    'current',
    'temperature_2m,apparent_temperature,relative_humidity_2m,pressure_msl,wind_speed_10m,wind_direction_10m,precipitation,weather_code,is_day'
  );
  url.searchParams.set(
    'hourly',
    'temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,weather_code,is_day'
  );
  url.searchParams.set(
    'daily',
    'temperature_2m_min,temperature_2m_max,apparent_temperature_min,apparent_temperature_max,precipitation_probability_max,weather_code'
  );
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '7');

  const res = await fetch(url.toString(), { next: { revalidate: 900 } });
  if (!res.ok) {
    throw new Error(`No se pudo obtener el clima (Open-Meteo ${res.status})`);
  }

  const data = (await res.json()) as {
    timezone: string;
    utc_offset_seconds: number;
    current: {
      time: string;
      temperature_2m: number;
      apparent_temperature: number;
      relative_humidity_2m: number;
      pressure_msl: number;
      wind_speed_10m: number;
      wind_direction_10m: number;
      precipitation?: number;
      weather_code: number;
      is_day?: number;
    };
    hourly: {
      time: string[];
      temperature_2m: number[];
      apparent_temperature: number[];
      precipitation_probability: number[];
      precipitation?: number[];
      wind_speed_10m?: number[];
      weather_code: number[];
      is_day?: number[];
    };
    daily: {
      time: string[];
      temperature_2m_min: number[];
      temperature_2m_max: number[];
      apparent_temperature_min: number[];
      apparent_temperature_max: number[];
      precipitation_probability_max: number[];
      weather_code: number[];
    };
  };

  const currentIsDay = (data.current.is_day ?? 1) === 1;
  const currentTimePrefix = data.current.time.slice(0, 13);
  const startIdx = Math.max(
    0,
    data.hourly.time.findIndex(t => t.slice(0, 13) >= currentTimePrefix)
  );

  const hourly: HourlyWeatherPoint[] = data.hourly.time
    .slice(startIdx, startIdx + 13)
    .map((time, offset) => {
      const idx = startIdx + offset;
      const isDay = (data.hourly.is_day?.[idx] ?? 1) === 1;
      const code = data.hourly.weather_code[idx] ?? 0;
      return {
        time,
        hourLabel: time.slice(11, 16),
        temp: data.hourly.temperature_2m[idx] ?? data.current.temperature_2m,
        apparentTemp:
          data.hourly.apparent_temperature[idx] ??
          data.current.apparent_temperature,
        precipProb: data.hourly.precipitation_probability[idx] ?? 0,
        precipitation: data.hourly.precipitation?.[idx] ?? 0,
        windSpeed: data.hourly.wind_speed_10m?.[idx] ?? 0,
        weatherCode: code,
        isDay,
        info: wmoCodeToInfo(code, isDay)
      };
    });

  const daily: DailyWeatherPoint[] = data.daily.time.map((date, idx) => {
    const code = data.daily.weather_code[idx] ?? 0;
    return {
      date,
      tempMin: data.daily.temperature_2m_min[idx] ?? data.current.temperature_2m,
      tempMax: data.daily.temperature_2m_max[idx] ?? data.current.temperature_2m,
      apparentMin:
        data.daily.apparent_temperature_min[idx] ??
        data.current.apparent_temperature,
      apparentMax:
        data.daily.apparent_temperature_max[idx] ??
        data.current.apparent_temperature,
      precipProbMax: data.daily.precipitation_probability_max[idx] ?? 0,
      weatherCode: code,
      info: wmoCodeToInfo(code, true)
    };
  });

  return {
    timezone: data.timezone,
    utcOffsetSeconds: data.utc_offset_seconds,
    current: {
      time: data.current.time,
      temp: data.current.temperature_2m,
      apparentTemp: data.current.apparent_temperature,
      humidity: data.current.relative_humidity_2m,
      pressure: data.current.pressure_msl,
      windSpeed: data.current.wind_speed_10m,
      windDeg: data.current.wind_direction_10m,
      precipitation: data.current.precipitation ?? 0,
      weatherCode: data.current.weather_code,
      isDay: currentIsDay,
      info: wmoCodeToInfo(data.current.weather_code, currentIsDay)
    },
    hourly,
    daily
  };
}

interface McpToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (args: Record<string, unknown>, user: User) => Promise<unknown>;
}

const VALID_UPPERS: UpperType[] = ['shirt', 'hoodie', 'jacket'];
const VALID_LOWERS: LowerType[] = ['shorts', 'pants'];
const VALID_FEEDBACK = ['cold', 'ok', 'hot'] as const;

const TOOLS: McpToolDef[] = [
  {
    name: 'qmp_today',
    description:
      'Get current weather for the user’s city and the recommended outfit for right now, plus any pending comfort feedback report.',
    inputSchema: {
      type: 'object',
      properties: {
        profileId: {
          type: 'number',
          description: 'Optional profile ID. Defaults to the user’s active profile.'
        }
      }
    },
    handler: async (args, user) => {
      const profileId = await resolveProfileId(user, args.profileId);
      const [weather, table, pending] = await Promise.all([
        fetchServerWeather(user.cityLat, user.cityLon),
        buildThermalLookupTable(user, profileId),
        getPendingComfortFeedback(user.id)
      ]);
      const rec = lookupOutfit(table, weather.current.apparentTemp);
      const upper = getUpper(rec.upper);
      const lower = getLower(rec.lower);

      return {
        city: `${user.cityName}, ${user.cityCountry}`,
        profile: table.profileName,
        weather: {
          temp: Math.round(weather.current.temp * 10) / 10,
          apparentTemp: Math.round(weather.current.apparentTemp * 10) / 10,
          humidity: Math.round(weather.current.humidity),
          windSpeed: Math.round(weather.current.windSpeed),
          condition: weather.current.info.description,
          precipProbMaxToday: weather.daily[0]?.precipProbMax ?? 0
        },
        recommendation: {
          upper: rec.upper,
          upperLabel: upper.displayName,
          lower: rec.lower,
          lowerLabel: lower.displayName,
          confidence: rec.confidence,
          sampleCount: rec.sampleCount
        },
        pendingFeedback: pending
          ? {
              reportId: pending.id,
              date: pending.date.toISOString(),
              upper: getUpper(pending.upper as UpperType).displayName,
              lower: getLower(pending.lower as LowerType).displayName,
              temp: Math.round(pending.temp * 10) / 10
            }
          : null,
        summary: `En ${user.cityName} (${Math.round(weather.current.apparentTemp)}°C ST, ${weather.current.info.description}): ${upper.displayName} + ${lower.displayName}.`
      };
    }
  },
  {
    name: 'qmp_forecast',
    description:
      'Get the daily weather forecast (1–7 days) with the recommended outfit for each day.',
    inputSchema: {
      type: 'object',
      properties: {
        days: {
          type: 'number',
          minimum: 1,
          maximum: 7,
          description: 'Number of forecast days (1–7, defaults to 5).'
        },
        profileId: {
          type: 'number',
          description: 'Optional profile ID. Defaults to the user’s active profile.'
        }
      }
    },
    handler: async (args, user) => {
      const daysCount = Math.min(
        7,
        Math.max(1, Math.round(Number(args.days) || 5))
      );
      const profileId = await resolveProfileId(user, args.profileId);
      const [weather, table] = await Promise.all([
        fetchServerWeather(user.cityLat, user.cityLon),
        buildThermalLookupTable(user, profileId)
      ]);

      return {
        city: `${user.cityName}, ${user.cityCountry}`,
        profile: table.profileName,
        days: weather.daily.slice(0, daysCount).map(day => {
          const minRec = lookupOutfit(table, day.apparentMin);
          const maxRec = lookupOutfit(table, day.apparentMax);
          return {
            date: day.date,
            tempMin: Math.round(day.tempMin * 10) / 10,
            tempMax: Math.round(day.tempMax * 10) / 10,
            apparentMin: Math.round(day.apparentMin * 10) / 10,
            apparentMax: Math.round(day.apparentMax * 10) / 10,
            precipProbMax: day.precipProbMax,
            condition: day.info.description,
            outfitCoolest: `${getUpper(minRec.upper).displayName} + ${getLower(minRec.lower).displayName}`,
            outfitWarmest: `${getUpper(maxRec.upper).displayName} + ${getLower(maxRec.lower).displayName}`
          };
        })
      };
    }
  },
  {
    name: 'qmp_plan_outing',
    description:
      'Plan an outing of N hours ahead (1–12). Returns starting outfit, coldest-moment outfit, cooling alert, and max precipitation probability.',
    inputSchema: {
      type: 'object',
      properties: {
        hours: {
          type: 'number',
          minimum: 1,
          maximum: 12,
          description: 'How many hours the user will be out (1–12, defaults to 4).'
        },
        profileId: {
          type: 'number',
          description: 'Optional profile ID. Defaults to the user’s active profile.'
        }
      }
    },
    handler: async (args, user) => {
      const hours = Math.min(12, Math.max(1, Math.round(Number(args.hours) || 4)));
      const profileId = await resolveProfileId(user, args.profileId);
      const [weather, table] = await Promise.all([
        fetchServerWeather(user.cityLat, user.cityLon),
        buildThermalLookupTable(user, profileId)
      ]);
      const outing = computeOutingClient(table, weather, hours);
      if (!outing) {
        throw new Error(
          'No pudimos obtener datos horarios del clima en este momento.'
        );
      }
      const needsExtraUpper =
        outing.outfitLowest.upper !== outing.outfitStart.upper;
      const needsExtraLower =
        outing.outfitLowest.lower !== outing.outfitStart.lower;

      return {
        city: `${user.cityName}, ${user.cityCountry}`,
        profile: table.profileName,
        hoursOut: outing.hoursOut,
        tempRangeApparent: {
          min: Math.round(outing.minSegment.apparentTemp * 10) / 10,
          minHour: outing.minSegment.hourLabel,
          max: Math.round(outing.maxSegment.apparentTemp * 10) / 10,
          maxHour: outing.maxSegment.hourLabel
        },
        maxPrecipProb: outing.maxPrecipProb,
        outfitStart: `${getUpper(outing.outfitStart.upper).displayName} + ${getLower(outing.outfitStart.lower).displayName}`,
        outfitColdest: `${getUpper(outing.outfitLowest.upper).displayName} + ${getLower(outing.outfitLowest.lower).displayName}`,
        coolingAlert: needsExtraUpper || needsExtraLower,
        suggestion:
          needsExtraUpper || needsExtraLower
            ? `Más tarde refresca: considerá sumar ${getUpper(outing.outfitLowest.upper).displayName}${needsExtraLower ? ` y ${getLower(outing.outfitLowest.lower).displayName}` : ''}.`
            : 'La temperatura se mantiene pareja durante toda tu salida.'
      };
    }
  },
  {
    name: 'qmp_trips_list',
    description:
      'List the user’s saved trips with dates, duration, cached weather status, and suggested packing list.',
    inputSchema: {
      type: 'object',
      properties: {
        scope: {
          type: 'string',
          enum: ['upcoming', 'past', 'all'],
          description: 'Filter trips by date (defaults to upcoming).'
        }
      }
    },
    handler: async (args, user) => {
      const cfg = await getQmpEdgeConfig();
      if (!cfg.tripsEnabled) {
        throw new Error('La función de Viajes está temporalmente deshabilitada.');
      }

      const scope =
        args.scope === 'past' || args.scope === 'all' ? args.scope : 'upcoming';
      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);

      const where =
        scope === 'upcoming'
          ? { userId: user.id, endDate: { gte: todayStart } }
          : scope === 'past'
          ? { userId: user.id, endDate: { lt: todayStart } }
          : { userId: user.id };

      const [{ profiles, defaultProfile }, trips] = await Promise.all([
        ensureUserProfiles(user.id),
        prisma.trip.findMany({
          where,
          orderBy: { startDate: scope === 'past' ? 'desc' : 'asc' },
          take: 20
        })
      ]);

      const profileIds = trips.map(t => t.profileId ?? defaultProfile.id);
      const tables =
        trips.length > 0
          ? await buildThermalTablesForProfiles(user, profiles, profileIds)
          : {};

      return {
        trips: trips.map(trip => {
          const durationDays =
            Math.max(
              0,
              Math.round(
                (trip.endDate.getTime() - trip.startDate.getTime()) / 86_400_000
              )
            ) + 1;
          const cached = trip.weatherData as unknown as TripWeatherResult | null;
          const table = tables[trip.profileId ?? defaultProfile.id];
          const packing =
            cached && table
              ? computeTripPackingClient(table, cached.days).packing
              : null;

          return {
            id: trip.id,
            name: trip.name,
            city: `${trip.cityName}, ${trip.cityCountry}`,
            startDate: trip.startDate.toISOString().slice(0, 10),
            endDate: trip.endDate.toISOString().slice(0, 10),
            durationDays,
            weatherUpdatedAt: trip.weatherUpdatedAt?.toISOString() ?? null,
            packing
          };
        })
      };
    }
  },
  {
    name: 'qmp_thermal_profile',
    description:
      'Get the user’s thermal profile stats (average temperature per garment and transition thresholds) compared against the anonymous global average.',
    inputSchema: {
      type: 'object',
      properties: {
        profileId: {
          type: 'number',
          description: 'Optional profile ID. Defaults to the user’s active profile.'
        }
      }
    },
    handler: async (args, user) => {
      const profileId = await resolveProfileId(user, args.profileId);
      return getThermalProfileStats(user.id, profileId);
    }
  },
  {
    name: 'qmp_history',
    description:
      'List the user’s recent outfit logs (1–30) and any report currently awaiting comfort feedback.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'number',
          minimum: 1,
          maximum: 30,
          description: 'Maximum number of reports to return (defaults to 10).'
        },
        profileId: {
          type: 'number',
          description: 'Optional profile ID filter.'
        }
      }
    },
    handler: async (args, user) => {
      const limit = Math.min(30, Math.max(1, Math.round(Number(args.limit) || 10)));
      const hasProfileFilter =
        args.profileId !== undefined && args.profileId !== null && args.profileId !== '';
      const profileId = hasProfileFilter
        ? await resolveProfileId(user, args.profileId)
        : undefined;

      const [reports, pending] = await Promise.all([
        prisma.report.findMany({
          where: {
            userId: user.id,
            ...(profileId ? { profileId } : {})
          },
          include: { profile: { select: { name: true } } },
          orderBy: { date: 'desc' },
          take: limit
        }),
        getPendingComfortFeedback(user.id)
      ]);

      return {
        reports: reports.map(r => ({
          id: r.id,
          date: r.date.toISOString(),
          profile: r.profile?.name ?? null,
          upper: r.upper,
          upperLabel: getUpper(r.upper as UpperType).displayName,
          lower: r.lower,
          lowerLabel: getLower(r.lower as LowerType).displayName,
          temp: Math.round(r.temp * 10) / 10,
          apparentTemp:
            r.apparentTemp !== null ? Math.round(r.apparentTemp * 10) / 10 : null,
          comfortFeedback: r.comfortFeedback
        })),
        pendingFeedback: pending
          ? {
              reportId: pending.id,
              date: pending.date.toISOString(),
              upper: getUpper(pending.upper as UpperType).displayName,
              lower: getLower(pending.lower as LowerType).displayName,
              temp: Math.round(pending.temp * 10) / 10
            }
          : null
      };
    }
  },
  {
    name: 'qmp_log_outfit',
    description:
      'Log what the user is wearing right now using live Open-Meteo weather. Enforces read_only_mode, cooldown (rate_limit_minutes), write burst limit (5/15m), and daily cap (10/24h).',
    inputSchema: {
      type: 'object',
      required: ['upper', 'lower'],
      properties: {
        upper: {
          type: 'string',
          enum: VALID_UPPERS,
          description: 'Upper garment: shirt (remera), hoodie (buzo), or jacket (campera).'
        },
        lower: {
          type: 'string',
          enum: VALID_LOWERS,
          description: 'Lower garment: shorts or pants (pantalón).'
        },
        profileId: {
          type: 'number',
          description: 'Optional profile ID. Defaults to the user’s active profile.'
        }
      }
    },
    handler: async (args, user) => {
      const writable = await assertWritable();
      if (!writable.ok) {
        throw new Error(writable.error);
      }

      const writeLimit = checkWriteRateLimit(user.id);
      if (!writeLimit.allowed) {
        throw new Error(
          `Demasiadas acciones de escritura seguidas. Esperá ${writeLimit.retryAfterSeconds} segundos.`
        );
      }

      const upper = args.upper as UpperType;
      const lower = args.lower as LowerType;
      if (!VALID_UPPERS.includes(upper) || !VALID_LOWERS.includes(lower)) {
        throw new Error(
          'Prendas inválidas. upper debe ser shirt|hoodie|jacket y lower debe ser shorts|pants.'
        );
      }

      const cfg = await getQmpEdgeConfig();
      const recent = await userAnswered(user, cfg.rateLimitMinutes);
      if (recent) {
        const elapsedMin = Math.floor(
          (Date.now() - recent.date.getTime()) / 60_000
        );
        const remainingMin = Math.max(1, cfg.rateLimitMinutes - elapsedMin);
        throw new Error(
          `Ya registraste un outfit hace ${elapsedMin} min. Esperá ${remainingMin} min antes de registrar otro.`
        );
      }

      const last24hCount = await prisma.report.count({
        where: {
          userId: user.id,
          date: { gte: new Date(Date.now() - 86_400_000) }
        }
      });
      if (last24hCount >= DAILY_LOG_CAP) {
        throw new Error(
          `Alcanzaste el límite máximo de ${DAILY_LOG_CAP} registros en 24 horas.`
        );
      }

      const requestedPid = await resolveProfileId(user, args.profileId);
      const { profiles, defaultProfile } = await ensureUserProfiles(user.id);
      const targetProfile =
        profiles.find(p => p.id === requestedPid) ?? defaultProfile;

      const weather = await fetchServerWeather(user.cityLat, user.cityLon);
      const now = Date.now();
      const day = Math.floor(now / 86_400_000);
      const date = new Date(now);
      const todayDaily = weather.daily[0];

      const created = await prisma.$transaction(async tx => {
        const rawReport = await tx.rawReport.create({
          data: {
            city: user.cityName,
            city_id: 0,
            country: user.cityCountry,
            lat: user.cityLat,
            lon: user.cityLon,
            humidity: Math.round(weather.current.humidity),
            pressure: Math.round(weather.current.pressure),
            temp: weather.current.temp,
            apparent_temp: weather.current.apparentTemp,
            temp_min: todayDaily?.tempMin ?? weather.current.temp,
            temp_max: todayDaily?.tempMax ?? weather.current.temp,
            precipitation_prob: Math.round(todayDaily?.precipProbMax ?? 0),
            wind_deg: Math.round(weather.current.windDeg),
            wind_speed: Math.round(weather.current.windSpeed),
            weather_code: Math.round(weather.current.weatherCode),
            weather_icon: weather.current.info.icon.slice(0, 32)
          }
        });

        return tx.report.create({
          data: {
            day,
            date,
            dateTz: Math.round(weather.utcOffsetSeconds),
            userId: user.id,
            profileId: targetProfile.id,
            upper,
            lower,
            temp: weather.current.temp,
            apparentTemp: weather.current.apparentTemp,
            rawReportId: rawReport.id
          }
        });
      });

      revalidatePath('/app', 'layout');

      return {
        ok: true,
        reportId: created.id,
        profile: targetProfile.name,
        upper: getUpper(upper).displayName,
        lower: getLower(lower).displayName,
        temp: Math.round(weather.current.temp * 10) / 10,
        apparentTemp: Math.round(weather.current.apparentTemp * 10) / 10,
        nextAllowedInMinutes: cfg.rateLimitMinutes
      };
    }
  },
  {
    name: 'qmp_submit_feedback',
    description:
      'Submit one-time comfort feedback (cold, ok, or hot) for a past report (or the currently pending feedback report). Cannot be submitted more than once for the same report.',
    inputSchema: {
      type: 'object',
      required: ['feedback'],
      properties: {
        feedback: {
          type: 'string',
          enum: [...VALID_FEEDBACK],
          description: 'How the user felt: cold (tuve frío), ok (estuve bien), or hot (tuve calor).'
        },
        reportId: {
          type: 'number',
          description: 'Optional report ID. Defaults to the pending comfort feedback report (2h–48h ago).'
        }
      }
    },
    handler: async (args, user) => {
      const writable = await assertWritable();
      if (!writable.ok) {
        throw new Error(writable.error);
      }

      const writeLimit = checkWriteRateLimit(user.id);
      if (!writeLimit.allowed) {
        throw new Error(
          `Demasiadas acciones de escritura seguidas. Esperá ${writeLimit.retryAfterSeconds} segundos.`
        );
      }

      const feedback = args.feedback as (typeof VALID_FEEDBACK)[number];
      if (!VALID_FEEDBACK.includes(feedback)) {
        throw new Error('feedback inválido. Usá cold, ok o hot.');
      }

      let targetId: number;
      if (args.reportId !== undefined && args.reportId !== null && args.reportId !== '') {
        const parsedId = Number(args.reportId);
        if (!Number.isInteger(parsedId) || parsedId <= 0) {
          throw new Error('reportId inválido');
        }
        const exists = await prisma.report.findFirst({
          where: { id: parsedId, userId: user.id },
          select: { id: true, comfortFeedback: true }
        });
        if (!exists) {
          throw new Error('No se encontró ese registro en tu cuenta');
        }
        if (exists.comfortFeedback !== null) {
          throw new Error(
            'Ese registro ya tiene feedback guardado y no se puede modificar de nuevo.'
          );
        }
        targetId = exists.id;
      } else {
        const pending = await getPendingComfortFeedback(user.id);
        if (!pending) {
          throw new Error(
            'No hay ningún registro pendiente de feedback en este momento.'
          );
        }
        targetId = pending.id;
      }

      // Atomic one-time guard against concurrent duplicate submissions
      const updated = await prisma.report.updateMany({
        where: {
          id: targetId,
          userId: user.id,
          comfortFeedback: null
        },
        data: { comfortFeedback: feedback }
      });

      if (updated.count === 0) {
        throw new Error(
          'Ese registro ya tiene feedback guardado y no se puede modificar de nuevo.'
        );
      }

      revalidatePath('/app', 'layout');

      return {
        ok: true,
        reportId: targetId,
        feedback,
        effect:
          feedback === 'cold'
            ? 'Temperatura efectiva ajustada +2.5 °C para sugerir más abrigo.'
            : feedback === 'hot'
            ? 'Temperatura efectiva ajustada -2.5 °C para sugerir menos abrigo.'
            : 'Registro confirmado con +25% de peso en tu tabla térmica.'
      };
    }
  }
];

export async function handleMcpJsonRpc(
  payload: unknown,
  user: User
): Promise<{ status: number; body: unknown }> {
  if (!payload || typeof payload !== 'object') {
    return {
      status: 400,
      body: {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Invalid Request' }
      }
    };
  }

  const req = payload as {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  };
  const id = req.id ?? null;

  if (req.method === 'notifications/initialized') {
    return { status: 202, body: null };
  }

  if (req.method === 'initialize') {
    return {
      status: 200,
      body: {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'que-me-pongo-mcp', version: '1.0.0' }
        }
      }
    };
  }

  if (req.method === 'ping') {
    return { status: 200, body: { jsonrpc: '2.0', id, result: {} } };
  }

  if (req.method === 'tools/list') {
    return {
      status: 200,
      body: {
        jsonrpc: '2.0',
        id,
        result: {
          tools: TOOLS.map(t => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema
          }))
        }
      }
    };
  }

  if (req.method === 'tools/call') {
    const toolName = typeof req.params?.name === 'string' ? req.params.name : '';
    const toolArgs =
      req.params?.arguments && typeof req.params.arguments === 'object'
        ? (req.params.arguments as Record<string, unknown>)
        : {};
    const tool = TOOLS.find(t => t.name === toolName);
    if (!tool) {
      return {
        status: 200,
        body: {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` }
        }
      };
    }

    try {
      const result = await tool.handler(toolArgs, user);
      return {
        status: 200,
        body: {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
          }
        }
      };
    } catch (err) {
      return {
        status: 200,
        body: {
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [
              {
                type: 'text',
                text:
                  err instanceof Error
                    ? err.message
                    : 'No se pudo ejecutar la herramienta'
              }
            ]
          }
        }
      };
    }
  }

  return {
    status: 200,
    body: {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32601,
        message: `Method not found: ${req.method || 'unknown'}`
      }
    }
  };
}
