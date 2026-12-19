'use client';

import type { Profile, User } from '@prisma/client';
import {
  Check,
  ExternalLink,
  Flame,
  Loader2,
  LogOut,
  Plus,
  Snowflake,
  Thermometer,
  Trash2
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, { type JSX, useState, useTransition } from 'react';
import { toast } from 'sonner';
import SsoAvatar from '../../(components)/sso-avatar';
import { updateThermalSensitivity, updateUserCity } from './actions';
import { CityPicker } from '@/components/city-picker';
import { PROFILE_ICON_OPTIONS, ProfileIcon } from '@/components/profile-icon';
import { SettingsIntegrations } from '@/components/settings-integrations';
import { ThemeSelector } from '@/components/theme-toggle';
import { Badge } from '@/components/ui/badge';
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
import {
  createProfile,
  deleteProfile,
  switchActiveProfile
} from '@/lib/profile-actions';
import { cn } from '@/lib/utils';
import type { SsoProfile } from '@/lib/auth';
import type { ThermalSensitivity } from '@/lib/recommendation-client';
import type { CityResult } from '@/lib/weather-types';

const MAX_PROFILES = 5;

export default function SettingsForm({
  user,
  profiles,
  activeProfile,
  ssoProfile,
  ssoUrl,
  accountCenterUrl,
  initialPushHour,
  pushEnabled,
  publicApiEnabled
}: {
  user: User;
  profiles: Profile[];
  activeProfile: Profile;
  ssoProfile: SsoProfile | null;
  ssoUrl: string;
  accountCenterUrl: string;
  initialPushHour: number | null;
  pushEnabled: boolean;
  publicApiEnabled: boolean;
}): JSX.Element {
  const router = useRouter();
  const [city, setCity] = useState<CityResult>({
    name: user.cityName,
    country: user.cityCountry,
    lat: user.cityLat,
    lon: user.cityLon
  });
  const [sensitivity, setSensitivity] = useState<ThermalSensitivity>(
    (user.thermalSensitivity as ThermalSensitivity) || 'normal'
  );
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileIcon, setNewProfileIcon] = useState('dumbbell');
  const [loggingOut, setLoggingOut] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSaveCity = (selected: CityResult) => {
    setCity(selected);
    startTransition(async () => {
      const res = await updateUserCity(selected);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Ubicación actualizada a ${selected.name}`);
    });
  };

  const handleSaveSensitivity = (next: ThermalSensitivity) => {
    setSensitivity(next);
    startTransition(async () => {
      const res = await updateThermalSensitivity(next);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success('Sensibilidad térmica guardada');
    });
  };

  const handleCreateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createProfile({
        name: newProfileName,
        icon: newProfileIcon,
        activate: false
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Perfil "${res.data.name}" creado`);
      setNewProfileName('');
    });
  };

  const handleSwitchProfile = (id: number) => {
    startTransition(async () => {
      const res = await switchActiveProfile(id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success('Perfil activo actualizado');
    });
  };

  const handleDeleteProfile = (id: number) => {
    startTransition(async () => {
      const res = await deleteProfile(id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success('Perfil eliminado (sus registros pasaron al principal)');
    });
  };

  const logout = async () => {
    setLoggingOut(true);
    try {
      await Promise.allSettled([
        fetch('/api/auth/logout', { method: 'POST' }),
        fetch(`${ssoUrl.replace(/\/$/, '')}/api/auth/logout`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: '{}'
        })
      ]);
      router.push('/');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Información personal */}
      <Card id="usuario">
        <CardHeader>
          <CardTitle className="text-base">Cuenta (Gati Auth)</CardTitle>
          <CardDescription>
            Tu perfil y seguridad se administran desde el Centro de Cuentas SSO.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SsoAvatar
              avatarType={ssoProfile?.avatarType}
              avatarValue={ssoProfile?.avatarValue}
              avatarUrl={ssoProfile?.avatarUrl}
              size="lg"
              className="h-14 w-14 rounded-xl"
            />
            <div>
              <p className="font-medium text-foreground">
                {ssoProfile?.displayName || user.email || 'Usuario'}
              </p>
              <p className="text-sm text-muted-foreground">
                {ssoProfile?.email || user.email}
              </p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm">
            <a href={accountCenterUrl} target="_blank" rel="noopener noreferrer">
              Administrar cuenta
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Button>
        </CardContent>
      </Card>

      {/* Apariencia */}
      <Card id="apariencia">
        <CardHeader>
          <CardTitle className="text-base">Apariencia</CardTitle>
          <CardDescription>
            Elegí modo claro, oscuro o seguí la configuración de tu dispositivo.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ThemeSelector />
        </CardContent>
      </Card>

      {/* Ubicación */}
      <Card id="ubicacion">
        <CardHeader>
          <CardTitle className="text-base">Ubicación</CardTitle>
          <CardDescription>
            Ciudad usada para tu clima actual, pronóstico y registros diarios.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CityPicker value={city} onSelect={handleSaveCity} />
        </CardContent>
      </Card>

      {/* Sensibilidad térmica */}
      <Card id="sensibilidad">
        <CardHeader>
          <CardTitle className="text-base">Sensibilidad térmica</CardTitle>
          <CardDescription>
            Se usa para calibrar las sugerencias iniciales cuando todavía no
            tenés registros cerca de una temperatura.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {[
            { value: 'cold' as const, label: 'Friolento/a', Icon: Snowflake },
            { value: 'normal' as const, label: 'Normal', Icon: Thermometer },
            { value: 'warm' as const, label: 'Caluroso/a', Icon: Flame }
          ].map(opt => {
            const active = sensitivity === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={isPending}
                onClick={() => handleSaveSensitivity(opt.value)}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-medium transition',
                  active
                    ? 'border-indigo-500 bg-indigo-500/15 text-foreground'
                    : 'border-border bg-secondary/35 text-muted-foreground hover:bg-secondary/70'
                )}
              >
                <opt.Icon className="h-4 w-4" />
                {opt.label}
              </button>
            );
          })}
        </CardContent>
      </Card>

      {/* Perfiles */}
      <Card id="perfiles">
        <CardHeader>
          <CardTitle className="text-base">
            Perfiles ({profiles.length}/{MAX_PROFILES})
          </CardTitle>
          <CardDescription>
            Creá perfiles distintos para situaciones diferentes (Gym, Playa,
            Oficina). Cada uno aprende de sus propios registros.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            {profiles.map(p => {
              const isActive = p.id === activeProfile.id;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/35 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-md bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                      <ProfileIcon name={p.icon} className="h-4 w-4" />
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{p.name}</span>
                      {p.isDefault && (
                        <Badge variant="secondary" className="text-[10px]">
                          Principal
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isActive ? (
                      <Badge variant="success">
                        <Check className="h-3 w-3" />
                        Activo
                      </Badge>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleSwitchProfile(p.id)}
                      >
                        Activar
                      </Button>
                    )}
                    {!p.isDefault && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isPending}
                        onClick={() => handleDeleteProfile(p.id)}
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Eliminar ${p.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {profiles.length < MAX_PROFILES && (
            <form
              onSubmit={handleCreateProfile}
              className="space-y-3 rounded-lg border border-dashed border-border p-3.5"
            >
              <Label htmlFor="settings-new-profile">Agregar perfil</Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="settings-new-profile"
                  value={newProfileName}
                  onChange={e => setNewProfileName(e.target.value)}
                  placeholder="Ej: Gym, Salida, Playa..."
                  className="min-w-[160px] flex-1"
                  required
                  minLength={2}
                  maxLength={60}
                />
                <select
                  value={newProfileIcon}
                  onChange={e => setNewProfileIcon(e.target.value)}
                  aria-label="Ícono del perfil"
                  className="h-9 rounded-md border border-input bg-background px-2.5 text-sm text-foreground"
                >
                  {PROFILE_ICON_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <Button type="submit" disabled={isPending}>
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  Crear
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <SettingsIntegrations
        initialApiKeyPrefix={user.apiKeyPrefix}
        initialPushHour={initialPushHour}
        pushEnabled={pushEnabled}
        publicApiEnabled={publicApiEnabled}
      />

      {/* Cerrar sesión */}
      <Card>
        <CardContent className="flex items-center justify-between gap-4 py-4">
          <p className="text-sm text-muted-foreground">
            Cerrá tu sesión en este dispositivo.
          </p>
          <Button
            type="button"
            variant="destructive"
            disabled={loggingOut}
            onClick={logout}
          >
            {loggingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
            {loggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
