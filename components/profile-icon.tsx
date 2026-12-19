import {
  Briefcase,
  Dumbbell,
  Heart,
  Plane,
  Shirt,
  Sparkles,
  Sun,
  Umbrella
} from 'lucide-react';

export const PROFILE_ICON_OPTIONS = [
  { value: 'shirt', label: 'Día a día', Icon: Shirt },
  { value: 'dumbbell', label: 'Gym', Icon: Dumbbell },
  { value: 'briefcase', label: 'Trabajo', Icon: Briefcase },
  { value: 'sun', label: 'Playa / Calor', Icon: Sun },
  { value: 'sparkles', label: 'Salida', Icon: Sparkles },
  { value: 'plane', label: 'Viaje', Icon: Plane },
  { value: 'heart', label: 'Casual', Icon: Heart },
  { value: 'umbrella', label: 'Lluvia', Icon: Umbrella }
] as const;

export type ProfileIconValue = (typeof PROFILE_ICON_OPTIONS)[number]['value'];

export function ProfileIcon({
  name,
  className = 'h-4 w-4'
}: {
  name: string;
  className?: string;
}) {
  const found =
    PROFILE_ICON_OPTIONS.find(item => item.value === name) ??
    PROFILE_ICON_OPTIONS[0];
  const Icon = found.Icon;
  return <Icon className={className} aria-hidden="true" />;
}
