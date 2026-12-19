import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  Moon,
  Snowflake,
  Sun
} from 'lucide-react';
import type { WeatherIconName } from '@/lib/weather-types';

const ICON_MAP: Record<WeatherIconName, typeof Sun> = {
  sun: Sun,
  moon: Moon,
  'cloud-sun': CloudSun,
  'cloud-moon': CloudMoon,
  cloud: Cloud,
  'cloud-fog': CloudFog,
  'cloud-drizzle': CloudDrizzle,
  'cloud-rain': CloudRain,
  'cloud-lightning': CloudLightning,
  snowflake: Snowflake
};

export function WeatherIcon({
  name,
  className = 'h-5 w-5'
}: {
  name: WeatherIconName;
  className?: string;
}) {
  const Icon = ICON_MAP[name] ?? Cloud;
  return <Icon className={className} aria-hidden="true" />;
}
