import type {
  DailyWeatherPoint,
  HourlyWeatherPoint,
  WeatherBundle
} from './weather-types';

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

export interface ThermalLookupTable {
  minTemp: number;
  maxTemp: number;
  profileName: string;
  entries: Record<string, OutfitRecommendation>;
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

const UPPER_WARMTH: Record<UpperType, number> = {
  shirt: 0,
  hoodie: 1,
  jacket: 2
};

export function lookupOutfit(
  table: ThermalLookupTable,
  apparentTemp: number
): OutfitRecommendation {
  const clamped = Math.max(
    table.minTemp,
    Math.min(table.maxTemp, Math.round(apparentTemp))
  );
  return (
    table.entries[String(clamped)] ??
    table.entries['20'] ?? {
      upper: 'hoodie',
      lower: 'pants',
      confidence: 'initial',
      sampleCount: 0,
      avgTemp: null,
      isInitialSuggestion: true,
      usedFallbackProfile: false,
      fallbackProfileName: null
    }
  );
}

export function computeOutingClient(
  table: ThermalLookupTable,
  weather: WeatherBundle,
  hoursOutRaw: number
): OutingRecommendation | null {
  const hoursOut = Math.min(12, Math.max(1, Math.round(hoursOutRaw)));
  const slice = weather.hourly.slice(0, hoursOut + 1);
  const safeSlice = slice.length > 0 ? slice : weather.hourly.slice(0, 1);
  if (safeSlice.length === 0) return null;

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

  return {
    hoursOut,
    hourly: safeSlice,
    startTemp: weather.current.temp,
    startApparentTemp: weather.current.apparentTemp,
    minSegment,
    maxSegment,
    maxPrecipProb,
    outfitStart: lookupOutfit(table, weather.current.apparentTemp),
    outfitLowest: lookupOutfit(table, minSegment.apparentTemp),
    outfitHighest: lookupOutfit(table, maxSegment.apparentTemp)
  };
}

export function computeTripPackingClient(
  table: ThermalLookupTable,
  days: DailyWeatherPoint[]
): {
  dayRecommendations: TripDayRecommendation[];
  packing: PackingList;
} {
  const dayRecommendations: TripDayRecommendation[] = days.map(day => {
    const outfitMin = lookupOutfit(table, day.apparentMin);
    const outfitMax = lookupOutfit(table, day.apparentMax);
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
  });

  const totalDays = Math.max(1, dayRecommendations.length);
  let hoodieDays = 0;
  let jacketDays = 0;
  let shortsDays = 0;
  let pantsDays = 0;
  let rainyDays = 0;

  for (const dr of dayRecommendations) {
    const needsJacket =
      dr.outfitMin.upper === 'jacket' || dr.outfitMax.upper === 'jacket';
    const needsHoodie =
      needsJacket ||
      dr.outfitMin.upper === 'hoodie' ||
      dr.outfitMax.upper === 'hoodie';
    if (needsHoodie) {
      hoodieDays += 1;
    }
    if (needsJacket) {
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

  const packing: PackingList = {
    shirt: Math.min(totalDays, 10),
    hoodie:
      hoodieDays === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil(hoodieDays / 3))),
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
