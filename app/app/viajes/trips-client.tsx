'use client';

import type { Profile } from '@prisma/client';
import {
  CalendarDays,
  CloudRain,
  Loader2,
  MapPin,
  Plus,
  Trash2
} from 'lucide-react';
import React, { type JSX, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { createTrip, deleteTrip } from './actions';
import { getDayLong, getUpper, getLower, round } from '@/app/utils';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { PackingList, TripDayRecommendation } from '@/lib/recommendation';
import type { CityResult, TripWeatherResult } from '@/lib/weather';

export interface EnrichedTrip {
  id: number;
  name: string;
  cityName: string;
  cityCountry: string;
  startDateIso: string;
  endDateIso: string;
  isPast: boolean;
  profileName: string | null;
  weather: TripWeatherResult;
  dayRecommendations: TripDayRecommendation[];
  packing: PackingList;
}

function TripCard({ trip }: { trip: EnrichedTrip }): JSX.Element {
  const [isPending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleDelete = () => {
    startTransition(async () => {
      try {
        await deleteTrip(trip.id);
        toast.success('Viaje eliminado');
        setConfirmOpen(false);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'No se pudo eliminar el viaje'
        );
      }
    });
  };

  const packingItems = [
    { label: 'Remeras', qty: trip.packing.shirt },
    { label: 'Buzos', qty: trip.packing.hoodie },
    { label: 'Camperas', qty: trip.packing.jacket },
    { label: 'Shorts', qty: trip.packing.shorts },
    { label: 'Pantalones', qty: trip.packing.pants }
  ].filter(i => i.qty > 0);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base">{trip.name}</CardTitle>
              {!trip.isPast && trip.weather.isHistoricalEstimate && (
                <Badge variant="warning">
                  Estimación histórica (pronóstico real en{' '}
                  {trip.weather.daysUntilLiveForecast} días)
                </Badge>
              )}
              {!trip.isPast && !trip.weather.isHistoricalEstimate && (
                <Badge variant="success">Pronóstico real</Badge>
              )}
              {trip.packing.rainAlert && (
                <Badge variant="sky">
                  <CloudRain className="h-3 w-3" />
                  {trip.packing.rainyDays}{' '}
                  {trip.packing.rainyDays === 1 ? 'día' : 'días'} con lluvia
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
                {getDayLong(trip.startDateIso)} → {getDayLong(trip.endDateIso)}
              </span>
              {trip.profileName && <span>· Perfil: {trip.profileName}</span>}
            </CardDescription>
          </div>

          <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive"
                aria-label="Eliminar viaje"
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
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="rounded-lg border border-border bg-secondary/35 p-3.5">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Valija sugerida
          </p>
          <div className="flex flex-wrap gap-2">
            {packingItems.map(item => (
              <span
                key={item.label}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-sm"
              >
                <strong className="tabular-nums text-indigo-300">
                  {item.qty}×
                </strong>
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </div>

        {trip.dayRecommendations.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {trip.dayRecommendations.map(dr => (
              <div
                key={dr.day.date}
                className="flex min-w-[116px] flex-col items-center gap-1 rounded-lg border border-border bg-secondary/25 p-3 text-center"
              >
                <span className="text-[11px] font-medium capitalize text-muted-foreground">
                  {getDayLong(dr.day.date)}
                </span>
                <WeatherIcon
                  name={dr.day.info.icon}
                  className="h-5 w-5 text-indigo-300"
                />
                <span className="text-sm font-semibold tabular-nums">
                  {round(dr.day.tempMin)}° / {round(dr.day.tempMax)}°
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {getUpper(dr.recommendedUpper).shortName} ·{' '}
                  {getLower(dr.recommendedLower).shortName}
                </span>
                {dr.day.precipProbMax >= 30 && (
                  <span className="text-[10px] tabular-nums text-sky-400">
                    {dr.day.precipProbMax}% lluvia
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function TripsClient({
  trips,
  profiles,
  activeProfileId
}: {
  trips: EnrichedTrip[];
  profiles: Profile[];
  activeProfileId: number;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [city, setCity] = useState<CityResult | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [profileId, setProfileId] = useState<number>(activeProfileId);
  const [isPending, startTransition] = useTransition();

  const upcoming = trips.filter(t => !t.isPast);
  const past = trips.filter(t => t.isPast);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!city) {
      toast.error('Elegí una ciudad de destino');
      return;
    }
    startTransition(async () => {
      try {
        await createTrip({
          name,
          cityName: city.name,
          cityCountry: city.country,
          cityLat: city.lat,
          cityLon: city.lon,
          startDate,
          endDate,
          profileId
        });
        toast.success('Viaje guardado');
        setName('');
        setCity(null);
        setOpen(false);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'No se pudo guardar el viaje'
        );
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Guardá tus próximos viajes para ver el pronóstico y la valija
          sugerida según tus preferencias.
        </p>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" />
              Nuevo viaje
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Programar viaje</DialogTitle>
              <DialogDescription>
                Si faltan 16 días o menos usamos el pronóstico real. Si falta
                más, mostramos el histórico del año pasado como referencia.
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
                    className="flex h-9 w-full rounded-md border border-input bg-background/60 px-3 py-1 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                  onClick={() => setOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Guardar viaje
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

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
            upcoming.map(trip => <TripCard key={trip.id} trip={trip} />)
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
            past.map(trip => <TripCard key={trip.id} trip={trip} />)
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
