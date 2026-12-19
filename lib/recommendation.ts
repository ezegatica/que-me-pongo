import type { Profile, Report, User } from '@prisma/client';
import { prisma } from '@/app/db';
import type {
  ConfidenceLevel,
  LowerType,
  OutfitRecommendation,
  ThermalLookupTable,
  ThermalSensitivity,
  UpperType
} from './recommendation-client';

export type {
  ConfidenceLevel,
  LowerType,
  OutingRecommendation,
  OutfitRecommendation,
  PackingList,
  ThermalLookupTable,
  ThermalSensitivity,
  TripDayRecommendation,
  UpperType
} from './recommendation-client';

export interface GarmentStat {
  key: UpperType | LowerType;
  category: 'upper' | 'lower';
  label: string;
  userAvg: number | null;
  userMin: number | null;
  userMax: number | null;
  userCount: number;
  globalAvg: number | null;
  globalCount: number;
}

export interface ThresholdItem {
  label: string;
  temp: number | null;
  globalTemp: number | null;
}

export interface ThermalProfileStats {
  totalUserReports: number;
  totalGlobalReports: number;
  garments: GarmentStat[];
  thresholds: ThresholdItem[];
}

export const MAX_PROFILES_PER_USER = 5;
const TABLE_MIN_TEMP = -10;
const TABLE_MAX_TEMP = 45;

function sensitivityOffset(sensitivity: string): number {
  if (sensitivity === 'cold') return 2.5;
  if (sensitivity === 'warm') return -2.5;
  return 0;
}

function heuristicOutfit(
  apparentTemp: number,
  sensitivity: string
): { upper: UpperType; lower: LowerType } {
  const adjusted = apparentTemp - sensitivityOffset(sensitivity);
  let upper: UpperType;
  if (adjusted >= 22) {
    upper = 'shirt';
  } else if (adjusted >= 14) {
    upper = 'hoodie';
  } else {
    upper = 'jacket';
  }
  const lower: LowerType = adjusted >= 23 ? 'shorts' : 'pants';
  return { upper, lower };
}

export async function ensureUserProfiles(userId: string): Promise<{
  profiles: Profile[];
  defaultProfile: Profile;
}> {
  let profiles = await prisma.profile.findMany({
    where: { userId },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }]
  });

  if (profiles.length === 0) {
    const created = await prisma.profile.create({
      data: {
        userId,
        name: 'Día a día',
        icon: 'shirt',
        isDefault: true
      }
    });

    await prisma.user.update({
      where: { id: userId },
      data: { activeProfileId: created.id }
    });

    await prisma.report.updateMany({
      where: { userId, profileId: null },
      data: { profileId: created.id }
    });

    profiles = [created];
  }

  const defaultProfile = profiles.find(p => p.isDefault) ?? profiles[0];
  return { profiles, defaultProfile };
}

interface ReportWithRaw extends Report {
  rawReport: {
    wind_speed: number;
    humidity: number;
    apparent_temp: number | null;
  };
}

function computeWeightedRecommendation(
  reports: ReportWithRaw[],
  targetApparentTemp: number
): {
  upper: UpperType;
  lower: LowerType;
  confidence: ConfidenceLevel;
  sampleCount: number;
  avgTemp: number;
} | null {
  if (reports.length === 0) return null;

  const sigma = 2.5;
  const twoSigmaSq = 2 * sigma * sigma;
  const now = Date.now();

  const upperScores: Record<UpperType, number> = {
    shirt: 0,
    hoodie: 0,
    jacket: 0
  };
  const lowerScores: Record<LowerType, number> = {
    shorts: 0,
    pants: 0
  };

  let totalWeight = 0;
  let nearbyCount = 0;
  let weightedTempSum = 0;

  for (const r of reports) {
    const feedbackShift =
      r.comfortFeedback === 'cold'
        ? 2.5
        : r.comfortFeedback === 'hot'
        ? -2.5
        : 0;
    const baseTemp = r.apparentTemp ?? r.rawReport.apparent_temp ?? r.temp;
    const effectiveTemp = baseTemp + feedbackShift;

    const deltaT = targetApparentTemp - effectiveTemp;
    if (Math.abs(deltaT) <= 3.5) {
      nearbyCount += 1;
    }

    const thermalWeight = Math.exp(-(deltaT * deltaT) / twoSigmaSq);
    if (thermalWeight < 0.04) continue;

    const daysAgo = Math.max(0, (now - r.date.getTime()) / 86_400_000);
    const recencyWeight = Math.max(0.25, Math.exp(-daysAgo / 365));
    const feedbackBoost = r.comfortFeedback === 'ok' ? 1.25 : 1;

    const w = thermalWeight * recencyWeight * feedbackBoost;
    totalWeight += w;
    weightedTempSum += effectiveTemp * w;

    if (r.upper === 'shirt' || r.upper === 'hoodie' || r.upper === 'jacket') {
      upperScores[r.upper] += w;
    }
    if (r.lower === 'shorts' || r.lower === 'pants') {
      lowerScores[r.lower] += w;
    }
  }

  if (totalWeight < 0.25 || nearbyCount === 0) return null;

  const upper = (Object.entries(upperScores) as [UpperType, number][]).sort(
    (a, b) => b[1] - a[1]
  )[0][0];
  const lower = (Object.entries(lowerScores) as [LowerType, number][]).sort(
    (a, b) => b[1] - a[1]
  )[0][0];

  const confidence: ConfidenceLevel =
    nearbyCount >= 8 ? 'high' : nearbyCount >= 3 ? 'medium' : 'low';

  return {
    upper,
    lower,
    confidence,
    sampleCount: nearbyCount,
    avgTemp: Math.round((weightedTempSum / totalWeight) * 10) / 10
  };
}

function buildTableFromReports({
  sensitivity,
  profile,
  defaultProfile,
  primaryReports,
  defaultReports
}: {
  sensitivity: string;
  profile: Profile;
  defaultProfile: Profile;
  primaryReports: ReportWithRaw[];
  defaultReports: ReportWithRaw[];
}): ThermalLookupTable {
  const entries: Record<string, OutfitRecommendation> = {};
  const isSecondary = profile.id !== defaultProfile.id;

  for (let t = TABLE_MIN_TEMP; t <= TABLE_MAX_TEMP; t++) {
    const primaryResult = computeWeightedRecommendation(primaryReports, t);
    if (primaryResult && (!isSecondary || primaryReports.length >= 3)) {
      entries[String(t)] = {
        ...primaryResult,
        isInitialSuggestion: false,
        usedFallbackProfile: false,
        fallbackProfileName: null
      };
      continue;
    }

    if (isSecondary) {
      const defaultResult = computeWeightedRecommendation(defaultReports, t);
      if (defaultResult) {
        entries[String(t)] = {
          ...defaultResult,
          isInitialSuggestion: false,
          usedFallbackProfile: true,
          fallbackProfileName: defaultProfile.name
        };
        continue;
      }
    } else if (primaryResult) {
      entries[String(t)] = {
        ...primaryResult,
        isInitialSuggestion: false,
        usedFallbackProfile: false,
        fallbackProfileName: null
      };
      continue;
    }

    const fallback = heuristicOutfit(t, sensitivity);
    entries[String(t)] = {
      ...fallback,
      confidence: 'initial',
      sampleCount: 0,
      avgTemp: null,
      isInitialSuggestion: true,
      usedFallbackProfile: false,
      fallbackProfileName: null
    };
  }

  return {
    minTemp: TABLE_MIN_TEMP,
    maxTemp: TABLE_MAX_TEMP,
    profileName: profile.name,
    entries
  };
}

export async function buildThermalLookupTable(
  user: User,
  profileId: number | null
): Promise<ThermalLookupTable> {
  const { profiles, defaultProfile } = await ensureUserProfiles(user.id);
  const selectedProfile =
    profiles.find(p => p.id === profileId) ?? defaultProfile;

  const relevantIds =
    selectedProfile.id === defaultProfile.id
      ? [defaultProfile.id]
      : [selectedProfile.id, defaultProfile.id];

  const allReports = await prisma.report.findMany({
    where: { userId: user.id, profileId: { in: relevantIds } },
    include: {
      rawReport: {
        select: { wind_speed: true, humidity: true, apparent_temp: true }
      }
    },
    orderBy: { date: 'desc' },
    take: 400
  });

  const primaryReports = allReports.filter(
    r => r.profileId === selectedProfile.id
  );
  const defaultReports = allReports.filter(
    r => r.profileId === defaultProfile.id
  );

  return buildTableFromReports({
    sensitivity: user.thermalSensitivity,
    profile: selectedProfile,
    defaultProfile,
    primaryReports,
    defaultReports
  });
}

export async function buildThermalTablesForProfiles(
  user: User,
  profiles: Profile[],
  profileIds: number[]
): Promise<Record<number, ThermalLookupTable>> {
  const defaultProfile = profiles.find(p => p.isDefault) ?? profiles[0];
  const uniqueIds = Array.from(new Set([...profileIds, defaultProfile.id]));

  // Single query for all referenced profiles (eliminates N+1 completely)
  const allReports = await prisma.report.findMany({
    where: { userId: user.id, profileId: { in: uniqueIds } },
    include: {
      rawReport: {
        select: { wind_speed: true, humidity: true, apparent_temp: true }
      }
    },
    orderBy: { date: 'desc' },
    take: 600
  });

  const byProfile = new Map<number, ReportWithRaw[]>();
  for (const r of allReports) {
    if (r.profileId === null) continue;
    const list = byProfile.get(r.profileId) ?? [];
    list.push(r);
    byProfile.set(r.profileId, list);
  }

  const defaultReports = byProfile.get(defaultProfile.id) ?? [];
  const tables: Record<number, ThermalLookupTable> = {};

  for (const pid of uniqueIds) {
    const profile = profiles.find(p => p.id === pid) ?? defaultProfile;
    tables[pid] = buildTableFromReports({
      sensitivity: user.thermalSensitivity,
      profile,
      defaultProfile,
      primaryReports: byProfile.get(profile.id) ?? [],
      defaultReports
    });
  }

  return tables;
}

export async function getPendingComfortFeedback(
  userId: string
): Promise<(Report & { profile: Profile | null }) | null> {
  const now = Date.now();
  const minAge = new Date(now - 2 * 60 * 60 * 1000);
  const maxAge = new Date(now - 48 * 60 * 60 * 1000);

  return prisma.report.findFirst({
    where: {
      userId,
      comfortFeedback: null,
      date: {
        lte: minAge,
        gte: maxAge
      }
    },
    include: { profile: true },
    orderBy: { date: 'desc' }
  });
}

function midpoint(a: number | null, b: number | null): number | null {
  if (a === null || b === null) return null;
  return Math.round(((a + b) / 2) * 10) / 10;
}

export async function getThermalProfileStats(
  userId: string,
  profileId: number | null
): Promise<ThermalProfileStats> {
  const whereUser = profileId ? { userId, profileId } : { userId };

  const [
    userUpper,
    userLower,
    globalUpper,
    globalLower,
    totalUserReports,
    totalGlobalReports
  ] = await Promise.all([
    prisma.report.groupBy({
      by: ['upper'],
      where: whereUser,
      _avg: { temp: true },
      _min: { temp: true },
      _max: { temp: true },
      _count: { _all: true }
    }),
    prisma.report.groupBy({
      by: ['lower'],
      where: whereUser,
      _avg: { temp: true },
      _min: { temp: true },
      _max: { temp: true },
      _count: { _all: true }
    }),
    prisma.report.groupBy({
      by: ['upper'],
      _avg: { temp: true },
      _count: { _all: true }
    }),
    prisma.report.groupBy({
      by: ['lower'],
      _avg: { temp: true },
      _count: { _all: true }
    }),
    prisma.report.count({ where: whereUser }),
    prisma.report.count()
  ]);

  const round1 = (v: number | null | undefined) =>
    v === null || v === undefined ? null : Math.round(v * 10) / 10;

  const uUpperMap = new Map(userUpper.map(r => [r.upper, r]));
  const uLowerMap = new Map(userLower.map(r => [r.lower, r]));
  const gUpperMap = new Map(globalUpper.map(r => [r.upper, r]));
  const gLowerMap = new Map(globalLower.map(r => [r.lower, r]));

  const garmentDefs: Array<{
    key: UpperType | LowerType;
    category: 'upper' | 'lower';
    label: string;
  }> = [
    { key: 'jacket', category: 'upper', label: 'Campera' },
    { key: 'hoodie', category: 'upper', label: 'Buzo' },
    { key: 'shirt', category: 'upper', label: 'Remera' },
    { key: 'pants', category: 'lower', label: 'Pantalón' },
    { key: 'shorts', category: 'lower', label: 'Shorts' }
  ];

  const garments: GarmentStat[] = garmentDefs.map(def => {
    const u =
      def.category === 'upper'
        ? uUpperMap.get(def.key)
        : uLowerMap.get(def.key);
    const g =
      def.category === 'upper'
        ? gUpperMap.get(def.key)
        : gLowerMap.get(def.key);
    return {
      ...def,
      userAvg: round1(u?._avg.temp),
      userMin: round1(u?._min.temp),
      userMax: round1(u?._max.temp),
      userCount: u?._count._all ?? 0,
      globalAvg: round1(g?._avg.temp),
      globalCount: g?._count._all ?? 0
    };
  });

  const findStat = (k: UpperType | LowerType) =>
    garments.find(g => g.key === k)!;

  const jacket = findStat('jacket');
  const hoodie = findStat('hoodie');
  const shirt = findStat('shirt');
  const pants = findStat('pants');
  const shorts = findStat('shorts');

  const thresholds: ThresholdItem[] = [
    {
      label: 'Remera → Buzo',
      temp: midpoint(shirt.userAvg, hoodie.userAvg),
      globalTemp: midpoint(shirt.globalAvg, hoodie.globalAvg)
    },
    {
      label: 'Buzo → Campera',
      temp: midpoint(hoodie.userAvg, jacket.userAvg),
      globalTemp: midpoint(hoodie.globalAvg, jacket.globalAvg)
    },
    {
      label: 'Shorts → Pantalón',
      temp: midpoint(shorts.userAvg, pants.userAvg),
      globalTemp: midpoint(shorts.globalAvg, pants.globalAvg)
    }
  ];

  return {
    totalUserReports,
    totalGlobalReports,
    garments,
    thresholds
  };
}
