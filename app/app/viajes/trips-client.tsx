'use client';

import type { Profile } from '@prisma/client';
import {
  CalendarDays,
  Check,
  Clock,
  CloudRain,
  Link2Off,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  Trash2
} from 'lucide-react';
import React, {
  type JSX,
  useEffect,
  useMemo,
  useState,
  useTransition
} from 'react';
import { toast } from 'sonner';
import {
  createTrip,
  deleteTrip,
  saveTripWeather,
  toggleTripShare,
  updateTrip
} from './actions';
import { getDayLong, getLower, getUpper, round } from '@/app/utils';
import { CityPicker } from '@/components/city-picker';
import { WeatherIcon } from '@/components/weather-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  type ThermalLookupTable,
  computeTripPackingClient
} from '@/lib/recommendation-client';
import { fetchTripForecastClient } from '@/lib/weather-client';
import type { CityResult, TripWeatherResult } from '@/lib/weather-types';

export interface SerializedTrip {
  id: number;
  name: string;
  cityName: string;
  cityCountry: string;
  cityLat: number;
  cityLon: number;
  startDateIso: string;
  endDateIso: string;
  durationDays: number;
  isPast: boolean;
  profileId: number | null;
  profileName: string | null;
  shareToken: string | null;
  cachedWeather: TripWeatherResult | null;
  weatherUpdatedAt: string | null;
}

const MAX_TRIP_DAYS = 60;
const STALE_FORECAST_MS = 6 * 60 * 60 * 1000; // 6h

function formatUpdatedAt(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (diffMin < 1) return 'hace un momento';
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;
  return d.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function shouldAutoFetchWeather(trip: SerializedTrip): boolean {
  if (!trip.cachedWeather || !trip.weatherUpdatedAt) return true;
  if (trip.cachedWeather.missingDates?.length) return true;
  if (trip.isPast) return false;

  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const startUtc = new Date(`${trip.startDateIso}T00:00:00.000Z`);
  const maxLiveDate = new Date(todayUtc.getTime() + 15 * 86_400_000);
  const inLiveWindow = startUtc <= maxLiveDate;

  // Pure historical estimate while still >16 days away never changes
  if (!inLiveWindow && trip.cachedWeather.isHistoricalEstimate) {
    return false;
  }

  // If it was historical and now entered the 16-day live forecast window, refresh
  if (inLiveWindow && trip.cachedWeather.isHistoricalEstimate) {
    return true;
  }

  const ageMs = Date.now() - new Date(trip.weatherUpdatedAt).getTime();
  return ageMs > STALE_FORECAST_MS;
}

function TripFormDialog({
  open,
  onOpenChange,
  profiles,
  defaultProfileId,
  editingTrip
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profiles: Profile[];
  defaultProfileId: number;
  editingTrip?: SerializedTrip | null;
}): JSX.Element {
  const today = new Date().toISOString().slice(0, 10);
  const [name, setName] = useState(editingTrip?.name ?? '');
  const [city, setCity] = useState<CityResult | null>(
    editingTrip
      ? {
          name: editingTrip.cityName,
          country: editingTrip.cityCountry,
          lat: editingTrip.cityLat,
          lon: editingTrip.cityLon
        }
      : null
  );
  const [startDate, setStartDate] = useState(
    editingTrip?.startDateIso ?? today
  );
  const [endDate, setEndDate] = useState(editingTrip?.endDateIso ?? today);
  const [profileId, setProfileId] = useState<number>(
    editingTrip?.profileId ?? defaultProfileId
  );
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    if (editingTrip) {
      setName(editingTrip.name);
      setCity({
        name: editingTrip.cityName,
        country: editingTrip.cityCountry,
        lat: editingTrip.cityLat,
        lon: editingTrip.cityLon
      });
      setStartDate(editingTrip.startDateIso);
      setEndDate(editingTrip.endDateIso);
      setProfileId(editingTrip.profileId ?? defaultProfileId);
    } else {
      setName('');
      setCity(null);
      setStartDate(today);
      setEndDate(today);
      setProfileId(defaultProfileId);
    }
  }, [open, editingTrip, defaultProfileId, today]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!city) {
      toast.error('Elegí una ciudad de destino');
      return;
    }

    const s = new Date(`${startDate}T00:00:00.000Z`);
    const en = new Date(`${endDate}T23:59:59.000Z`);
    if (en < s) {
      toast.error('La fecha de regreso debe ser posterior a la de ida');
      return;
    }
    if ((en.getTime() - s.getTime()) / 86_400_000 > MAX_TRIP_DAYS) {
      toast.error(`El viaje puede durar como máximo ${MAX_TRIP_DAYS} días`);
      return;
    }

    const payload = {
      name,
      cityName: city.name,
      cityCountry: city.country,
      cityLat: city.lat,
      cityLon: city.lon,
      startDate,
      endDate,
      profileId
    };

    startTransition(async () => {
      const res = editingTrip
        ? await updateTrip(editingTrip.id, payload)
        : await createTrip(payload);

      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(editingTrip ? 'Viaje actualizado' : 'Viaje guardado');
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {editingTrip ? 'Editar viaje' : 'Programar viaje'}
          </DialogTitle>
          <DialogDescription>
            Dentro de los próximos 16 días mostramos pronóstico real. Los días
            posteriores se completan con el histórico del año pasado.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="trip-name">Nombre del viaje</Label>
            <Input
              id="trip-name"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Ej: Vacaciones Bariloche"
              required
              minLength={2}
              maxLength={100}
            />
          </div>

          <div className="space-y-2">
            <Label>Destino</Label>
            <CityPicker
              value={city}
              onSelect={setCity}
              placeholder="Buscar ciudad destino..."
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="trip-start">Ida</Label>
              <Input
                id="trip-start"
                type="date"
                value={startDate}
                onChange={e => {
                  setStartDate(e.target.value);
                  if (e.target.value > endDate) setEndDate(e.target.value);
                }}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="trip-end">Regreso</Label>
              <Input
                id="trip-end"
                type="date"
                value={endDate}
                min={startDate}
                onChange={e => setEndDate(e.target.value)}
                required
              />
            </div>
          </div>

          {profiles.length > 1 && (
            <div className="space-y-2">
              <Label htmlFor="trip-profile">Perfil para recomendar</Label>
              <select
                id="trip-profile"
                value={profileId}
                onChange={e => setProfileId(Number(e.target.value))}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {profiles.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingTrip ? 'Guardar cambios' : 'Guardar viaje'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TripCard({
  trip,
  table,
  onEdit
}: {
  trip: SerializedTrip;
  table: ThermalLookupTable;
  onEdit: (trip: SerializedTrip) => void;
}): JSX.Element {
  const [weather, setWeather] = useState<TripWeatherResult | null>(
    trip.cachedWeather
  );
  const [updatedAt, setUpdatedAt] = useState<string | null>(
    trip.weatherUpdatedAt
  );
  const [loading, setLoading] = useState(!trip.cachedWeather);
  const [error, setError] = useState<string | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(trip.shareToken);
  const [packed, setPacked] = useState<Record<string, boolean>>({});
  const [isPending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    setWeather(trip.cachedWeather);
    setUpdatedAt(trip.weatherUpdatedAt);
    setShareToken(trip.shareToken);
  }, [trip.cachedWeather, trip.weatherUpdatedAt, trip.shareToken]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`qmp-packed:${trip.id}`);
      if (raw) setPacked(JSON.parse(raw) as Record<string, boolean>);
    } catch {
      // ignore storage errors
    }
  }, [trip.id]);

  const togglePacked = (label: string) => {
    setPacked(prev => {
      const next = { ...prev, [label]: !prev[label] };
      try {
        window.localStorage.setItem(
          `qmp-packed:${trip.id}`,
          JSON.stringify(next)
        );
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleShare = () => {
    startTransition(async () => {
      const res = await toggleTripShare(trip.id, false);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const token = res.data.shareToken;
      setShareToken(token);
      if (token && typeof window !== 'undefined') {
        const shareUrl = `${window.location.origin}/viaje/${token}`;
        try {
          await navigator.clipboard.writeText(shareUrl);
          toast.success('Enlace copiado para compartir');
        } catch {
          toast.success(`Enlace listo: ${shareUrl}`);
        }
      }
    });
  };

  const handleRevokeShare = () => {
    startTransition(async () => {
      const res = await toggleTripShare(trip.id, true);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setShareToken(null);
      toast.success('Enlace compartido desactivado');
    });
  };

  const loadForecast = async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTripForecastClient(
        trip.cityLat,
        trip.cityLon,
        trip.startDateIso,
        trip.endDateIso,
        force
      );
      setWeather(res);

      // Persist in Neon only when we actually have valid day readings
      if (res.days.length > 0) {
        const saved = await saveTripWeather(trip.id, res);
        if (saved.ok) {
          setUpdatedAt(saved.data.weatherUpdatedAt);
        }
      }
      if (force) {
        toast.success('Clima del viaje actualizado');
      }
    } catch {
      setError('No pudimos obtener el clima de este viaje.');
      if (force) {
        toast.error('No pudimos actualizar el clima del viaje');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (shouldAutoFetchWeather(trip)) {
      void loadForecast(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    trip.id,
    trip.cityLat,
    trip.cityLon,
    trip.startDateIso,
    trip.endDateIso
  ]);

  const computed = useMemo(() => {
    if (!weather) return null;
    return computeTripPackingClient(table, weather.days);
  }, [table, weather]);

  const handleDelete = () => {
    startTransition(async () => {
      const res = await deleteTrip(trip.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success('Viaje eliminado');
      setConfirmOpen(false);
    });
  };

  const packingItems = computed
    ? [
        { label: 'Remeras', qty: computed.packing.shirt },
        { label: 'Buzos', qty: computed.packing.hoodie },
        { label: 'Camperas', qty: computed.packing.jacket },
        { label: 'Shorts', qty: computed.packing.shorts },
        { label: 'Pantalones', qty: computed.packing.pants }
      ].filter(i => i.qty > 0)
    : [];

  const updatedLabel = formatUpdatedAt(updatedAt);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base">{trip.name}</CardTitle>
              {!trip.isPast && weather?.isHistoricalEstimate && (
                <Badge variant="warning">
                  Histórico (pronóstico real en{' '}
                  {weather.daysUntilLiveForecast} días)
                </Badge>
              )}
              {!trip.isPast && weather?.hasMixedHistorical && (
                <Badge variant="default">Pronóstico real + histórico</Badge>
              )}
              {!trip.isPast &&
                weather &&
                !weather.isHistoricalEstimate &&
                !weather.hasMixedHistorical && (
                  <Badge variant="success">Pronóstico real</Badge>
                )}
              {computed?.packing.rainAlert && (
                <Badge variant="sky">
                  <CloudRain className="h-3 w-3" />
                  {computed.packing.rainyDays}{' '}
                  {computed.packing.rainyDays === 1 ? 'día' : 'días'} con lluvia
                </Badge>
              )}
            </div>
            <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {trip.cityName}, {trip.cityCountry}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <CalendarDays className="h-3.5 w-3.5" />
                {getDayLong(trip.startDateIso)} → {getDayLong(trip.endDateIso)}{' '}
                ·{' '}
                <strong className="font-medium text-foreground">
                  {trip.durationDays}{' '}
                  {trip.durationDays === 1 ? 'día' : 'días'}
                </strong>
              </span>
              {trip.profileName && <span>· Perfil: {trip.profileName}</span>}
            </CardDescription>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleShare}
              disabled={isPending}
              className={
                shareToken
                  ? 'text-indigo-600 hover:text-indigo-700 dark:text-indigo-300'
                  : 'text-muted-foreground hover:text-foreground'
              }
              aria-label="Compartir viaje"
              title={
                shareToken ? 'Copiar enlace compartido' : 'Compartir viaje'
              }
            >
              <Share2 className="h-4 w-4" />
            </Button>
            {shareToken && (
              <Button
                variant="ghost"
                size="icon"
                onClick={handleRevokeShare}
                disabled={isPending}
                className="text-muted-foreground hover:text-destructive"
                aria-label="Dejar de compartir"
                title="Dejar de compartir"
              >
                <Link2Off className="h-4 w-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void loadForecast(true)}
              disabled={loading}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Actualizar pronóstico"
              title="Actualizar pronóstico"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onEdit(trip)}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Editar viaje"
              title="Editar viaje"
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
              <DialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-destructive"
                  aria-label="Eliminar viaje"
                  title="Eliminar viaje"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Eliminar viaje</DialogTitle>
                  <DialogDescription>
                    ¿Querés eliminar &quot;{trip.name}&quot;? Esta acción no se
                    puede deshacer.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setConfirmOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={isPending}
                    onClick={handleDelete}
                  >
                    {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Eliminar
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading && !weather && (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        )}

        {error && !weather && (
          <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/35 p-3.5 text-sm">
            <span className="text-muted-foreground">{error}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadForecast(true)}
            >
              Reintentar
            </Button>
          </div>
        )}

        {computed && (
          <>
            <div className="rounded-lg border border-border bg-secondary/35 p-3.5">
              <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Valija sugerida
              </p>
              <div className="flex flex-wrap gap-2">
                {packingItems.map(item => {
                  const isPacked = Boolean(packed[item.label]);
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => togglePacked(item.label)}
                      className={
                        isPacked
                          ? 'inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-sm text-emerald-800 transition dark:text-emerald-200'
                          : 'inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-sm transition hover:border-indigo-500/40'
                      }
                    >
                      <strong
                        className={
                          isPacked
                            ? 'tabular-nums opacity-75'
                            : 'tabular-nums text-indigo-600 dark:text-indigo-300'
                        }
                      >
                        {item.qty}×
                      </strong>
                      <span className={isPacked ? 'line-through opacity-80' : ''}>
                        {item.label}
                      </span>
                      {isPacked && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {weather?.missingDates && weather.missingDates.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                <span>
                  No se pudo obtener el clima para{' '}
                  {weather.missingDates.length}{' '}
                  {weather.missingDates.length === 1 ? 'día' : 'días'} (
                  {weather.missingDates.join(', ')}). Esos días no se incluyeron
                  en la valija.
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void loadForecast(true)}
                  disabled={loading}
                >
                  Reintentar
                </Button>
              </div>
            )}

            {computed.dayRecommendations.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {computed.dayRecommendations.map(dr => (
                  <div
                    key={dr.day.date}
                    className="flex min-w-[118px] flex-col items-center gap-1 rounded-lg border border-border bg-secondary/25 p-3 text-center"
                  >
                    <span className="text-[11px] font-medium capitalize text-muted-foreground">
                      {getDayLong(dr.day.date)}
                    </span>
                    <WeatherIcon
                      name={dr.day.info.icon}
                      className="h-5 w-5 text-indigo-500 dark:text-indigo-300"
                    />
                    <span className="text-sm font-semibold tabular-nums">
                      {round(dr.day.tempMin)}° / {round(dr.day.tempMax)}°
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {getUpper(dr.recommendedUpper).shortName} ·{' '}
                      {getLower(dr.recommendedLower).shortName}
                    </span>
                    <div className="flex items-center gap-1">
                      {dr.day.precipProbMax >= 30 && (
                        <span className="text-[10px] tabular-nums text-sky-600 dark:text-sky-400">
                          {dr.day.precipProbMax}% lluvia
                        </span>
                      )}
                      {dr.day.isHistorical &&
                        !weather?.isHistoricalEstimate && (
                          <span
                            className="rounded bg-amber-500/15 px-1 text-[9px] font-medium text-amber-700 dark:text-amber-300"
                            title="Estimado con datos del año pasado"
                          >
                            Hist.
                          </span>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {updatedLabel && (
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Clock className="h-3 w-3" />
                <span>Última actualización de clima: {updatedLabel}</span>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function TripsClient({
  trips,
  profiles,
  activeProfileId,
  thermalTables
}: {
  trips: SerializedTrip[];
  profiles: Profile[];
  activeProfileId: number;
  thermalTables: Record<number, ThermalLookupTable>;
}): JSX.Element {
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<SerializedTrip | null>(null);

  const upcoming = trips.filter(t => !t.isPast);
  const past = trips.filter(t => t.isPast);
  const fallbackTable = thermalTables[activeProfileId];

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Nuevo viaje
        </Button>
      </div>

      <TripFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        profiles={profiles}
        defaultProfileId={activeProfileId}
      />

      <TripFormDialog
        open={Boolean(editingTrip)}
        onOpenChange={o => {
          if (!o) setEditingTrip(null);
        }}
        profiles={profiles}
        defaultProfileId={activeProfileId}
        editingTrip={editingTrip}
      />

      <Tabs defaultValue="upcoming">
        <TabsList>
          <TabsTrigger value="upcoming">
            Próximos ({upcoming.length})
          </TabsTrigger>
          <TabsTrigger value="past">Pasados ({past.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="upcoming" className="space-y-4">
          {upcoming.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Todavía no tenés viajes programados. Tocá &quot;Nuevo
                viaje&quot; para agregar uno.
              </CardContent>
            </Card>
          ) : (
            upcoming.map(trip => (
              <TripCard
                key={trip.id}
                trip={trip}
                table={
                  (trip.profileId && thermalTables[trip.profileId]) ||
                  fallbackTable
                }
                onEdit={setEditingTrip}
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="past" className="space-y-4">
          {past.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No hay viajes pasados registrados.
              </CardContent>
            </Card>
          ) : (
            past.map(trip => (
              <TripCard
                key={trip.id}
                trip={trip}
                table={
                  (trip.profileId && thermalTables[trip.profileId]) ||
                  fallbackTable
                }
                onEdit={setEditingTrip}
              />
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
