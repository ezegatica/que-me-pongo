import type { Profile, Report, User } from '@prisma/client';
import { prisma } from '@/app/db';
import type {
  DailyWeatherPoint,
  HourlyWeatherPoint,
  WeatherBundle
} from '@/lib/weather';

export type UpperType = 'shirt' | 'hoodie' | 'jacket';
export type LowerType = 'shorts' | 'pants';
export type ThermalSensitivity = 'cold' | 'normal' | 'warm';
export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'initial';

export interface OutfitRecommendation {
  upper: UpperType;
  lower: LowerType;
  confidence: ConfidenceLevel;
  sampleCount: number;
  avgTemp: number | null;
  isInitialSuggestion: boolean;
  usedFallbackProfile: boolean;
  fallbackProfileName: string | null;
}

export interface OutingRecommendation {
  hoursOut: number;
  hourly: HourlyWeatherPoint[];
  startTemp: number;
  startApparentTemp: number;
  minSegment: HourlyWeatherPoint;
  maxSegment: HourlyWeatherPoint;
  maxPrecipProb: number;
  outfitStart: OutfitRecommendation;
  outfitLowest: OutfitRecommendation;
  outfitHighest: OutfitRecommendation;
}

export interface TripDayRecommendation {
  day: DailyWeatherPoint;
  outfitMin: OutfitRecommendation;
  outfitMax: OutfitRecommendation;
  recommendedUpper: UpperType;
  recommendedLower: LowerType;
}

export interface PackingList {
  shirt: number;
  hoodie: number;
  jacket: number;
  shorts: number;
  pants: number;
  rainAlert: boolean;
  rainyDays: number;
}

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

function sensitivityOffset(sensitivity: string): number {
  if (sensitivity === 'cold') return 2.5;
  if (sensitivity === 'warm') return -2.5;
  return 0;
}

function heuristicOutfit(
  apparentTemp: number,
  sensitivity: string
): { upper: UpperType; lower: LowerType } {
  // Cold-sensitive users feel ~2.5°C colder, so we subtract offset before comparing thresholds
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
  targetApparentTemp: number,
  windSpeed?: number,
  humidity?: number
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
    // If user later reported they were cold/hot in this outfit, shift its effective temperature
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

    // Gentle similarity weight for wind and humidity when available
    let conditionWeight = 1;
    if (windSpeed !== undefined) {
      const windDiff = Math.abs(windSpeed - r.rawReport.wind_speed);
      conditionWeight *= Math.max(0.75, 1 - windDiff / 120);
    }
    if (humidity !== undefined) {
      const humDiff = Math.abs(humidity - r.rawReport.humidity);
      conditionWeight *= Math.max(0.85, 1 - humDiff / 300);
    }

    // Verified comfortable reports count slightly more
    const feedbackBoost = r.comfortFeedback === 'ok' ? 1.25 : 1;

    const w = thermalWeight * recencyWeight * conditionWeight * feedbackBoost;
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

export async function recommendOutfitForConditions({
  user,
  profileId,
  apparentTemp,
  windSpeed,
  humidity
}: {
  user: User;
  profileId: number | null;
  apparentTemp: number;
  windSpeed?: number;
  humidity?: number;
}): Promise<OutfitRecommendation> {
  const { profiles, defaultProfile } = await ensureUserProfiles(user.id);
  const selectedProfile =
    profiles.find(p => p.id === profileId) ?? defaultProfile;

  const loadReports = (pid: number) =>
    prisma.report.findMany({
      where: { userId: user.id, profileId: pid },
      include: {
        rawReport: {
          select: { wind_speed: true, humidity: true, apparent_temp: true }
        }
      },
      orderBy: { date: 'desc' },
      take: 300
    });

  const primaryReports = await loadReports(selectedProfile.id);
  const primaryResult = computeWeightedRecommendation(
    primaryReports,
    apparentTemp,
    windSpeed,
    humidity
  );

  if (
    primaryResult &&
    (selectedProfile.id === defaultProfile.id || primaryReports.length >= 3)
  ) {
    return {
      ...primaryResult,
      isInitialSuggestion: false,
      usedFallbackProfile: false,
      fallbackProfileName: null
    };
  }

  // Fallback to default profile when a secondary profile has fewer than 3 reports
  if (selectedProfile.id !== defaultProfile.id) {
    const defaultReports = await loadReports(defaultProfile.id);
    const defaultResult = computeWeightedRecommendation(
      defaultReports,
      apparentTemp,
      windSpeed,
      humidity
    );
    if (defaultResult) {
      return {
        ...defaultResult,
        isInitialSuggestion: false,
        usedFallbackProfile: true,
        fallbackProfileName: defaultProfile.name
      };
    }
  } else if (primaryResult) {
    return {
      ...primaryResult,
      isInitialSuggestion: false,
      usedFallbackProfile: false,
      fallbackProfileName: null
    };
  }

  // Initial heuristic suggestion when user has no nearby records yet
  const fallback = heuristicOutfit(apparentTemp, user.thermalSensitivity);
  return {
    ...fallback,
    confidence: 'initial',
    sampleCount: 0,
    avgTemp: null,
    isInitialSuggestion: true,
    usedFallbackProfile: false,
    fallbackProfileName: null
  };
}

export async function recommendForOuting(
  user: User,
  profileId: number | null,
  weather: WeatherBundle,
  hoursOutRaw: number
): Promise<OutingRecommendation> {
  const hoursOut = Math.min(12, Math.max(1, Math.round(hoursOutRaw)));
  const slice = weather.hourly.slice(0, hoursOut + 1);
  const safeSlice = slice.length > 0 ? slice : weather.hourly.slice(0, 1);

  const minSegment = safeSlice.reduce((min, cur) =>
    cur.apparentTemp < min.apparentTemp ? cur : min
  );
  const maxSegment = safeSlice.reduce((max, cur) =>
    cur.apparentTemp > max.apparentTemp ? cur : max
  );
  const maxPrecipProb = safeSlice.reduce(
    (max, cur) => Math.max(max, cur.precipProb),
    0
  );

  const [outfitStart, outfitLowest, outfitHighest] = await Promise.all([
    recommendOutfitForConditions({
      user,
      profileId,
      apparentTemp: weather.current.apparentTemp,
      windSpeed: weather.current.windSpeed,
      humidity: weather.current.humidity
    }),
    recommendOutfitForConditions({
      user,
      profileId,
      apparentTemp: minSegment.apparentTemp,
      windSpeed: minSegment.windSpeed
    }),
    recommendOutfitForConditions({
      user,
      profileId,
      apparentTemp: maxSegment.apparentTemp,
      windSpeed: maxSegment.windSpeed
    })
  ]);

  return {
    hoursOut,
    hourly: safeSlice,
    startTemp: weather.current.temp,
    startApparentTemp: weather.current.apparentTemp,
    minSegment,
    maxSegment,
    maxPrecipProb,
    outfitStart,
    outfitLowest,
    outfitHighest
  };
}

const UPPER_WARMTH: Record<UpperType, number> = {
  shirt: 0,
  hoodie: 1,
  jacket: 2
};

export async function recommendForTrip(
  user: User,
  profileId: number | null,
  days: DailyWeatherPoint[]
): Promise<{
  dayRecommendations: TripDayRecommendation[];
  packing: PackingList;
}> {
  const dayRecommendations = await Promise.all(
    days.map(async day => {
      const [outfitMin, outfitMax] = await Promise.all([
        recommendOutfitForConditions({
          user,
          profileId,
          apparentTemp: day.apparentMin
        }),
        recommendOutfitForConditions({
          user,
          profileId,
          apparentTemp: day.apparentMax
        })
      ]);
      // Choose the warmer upper layer so the user doesn't get caught cold
      const recommendedUpper =
        UPPER_WARMTH[outfitMin.upper] >= UPPER_WARMTH[outfitMax.upper]
          ? outfitMin.upper
          : outfitMax.upper;
      const recommendedLower: LowerType =
        outfitMax.lower === 'shorts' && outfitMin.lower === 'shorts'
          ? 'shorts'
          : outfitMax.lower === 'shorts' && day.apparentMin >= 15
          ? 'shorts'
          : 'pants';

      return {
        day,
        outfitMin,
        outfitMax,
        recommendedUpper,
        recommendedLower
      };
    })
  );

  const totalDays = Math.max(1, dayRecommendations.length);
  let hoodieDays = 0;
  let jacketDays = 0;
  let shortsDays = 0;
  let pantsDays = 0;
  let rainyDays = 0;

  for (const dr of dayRecommendations) {
    if (dr.outfitMin.upper === 'hoodie' || dr.outfitMax.upper === 'hoodie') {
      hoodieDays += 1;
    }
    if (dr.outfitMin.upper === 'jacket' || dr.outfitMax.upper === 'jacket') {
      jacketDays += 1;
    }
    if (dr.recommendedLower === 'shorts') {
      shortsDays += 1;
    } else {
      pantsDays += 1;
    }
    if (dr.day.precipProbMax >= 40) {
      rainyDays += 1;
    }
  }

  // Every day needs a base shirt; hoodies/jackets are reused across days
  const packing: PackingList = {
    shirt: Math.min(totalDays, 10),
    hoodie:
      hoodieDays === 0 ? 0 : Math.min(3, Math.max(1, Math.ceil(hoodieDays / 3))),
    jacket: jacketDays === 0 ? 0 : Math.min(2, Math.ceil(jacketDays / 5)),
    shorts:
      shortsDays === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil(shortsDays / 2))),
    pants:
      pantsDays === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil(pantsDays / 3))),
    rainAlert: rainyDays > 0,
    rainyDays
  };

  return { dayRecommendations, packing };
}

export async function getPendingComfortFeedback(
  userId: string
): Promise<(Report & { profile: Profile | null }) | null> {
  const now = Date.now();
  const minAge = new Date(now - 2 * 60 * 60 * 1000); // At least 2h ago
  const maxAge = new Date(now - 48 * 60 * 60 * 1000); // Within last 48h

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
