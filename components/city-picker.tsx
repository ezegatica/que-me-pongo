'use client';

import { Check, Loader2, LocateFixed, Search } from 'lucide-react';
import React, { type JSX, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { formattedStringByCity } from '@/app/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';
import {
  reverseSearchCityClient,
  searchCityClient
} from '@/lib/weather-client';
import type { CityResult } from '@/lib/weather-types';

export function CityPicker({
  value,
  onSelect,
  placeholder = 'Buscar ciudad...'
}: {
  value: CityResult | null;
  onSelect: (city: CityResult) => void;
  placeholder?: string;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CityResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await searchCityClient(trimmed);
        setResults(data);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, open]);

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      toast.error('Tu navegador no soporta geolocalización');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async pos => {
        try {
          const city = await reverseSearchCityClient(
            pos.coords.latitude,
            pos.coords.longitude
          );
          if (city) {
            onSelect(city);
            setOpen(false);
            toast.success(`Ubicación detectada: ${formattedStringByCity(city)}`);
          } else {
            toast.error('No se pudo identificar tu ciudad');
          }
        } catch {
          toast.error('Error al buscar tu ubicación');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        toast.error('No diste permiso para acceder a tu ubicación');
      }
    );
  };

  return (
    <div className="flex gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="flex-1 justify-between font-normal"
          >
            <span className="truncate">
              {value ? formattedStringByCity(value) : placeholder}
            </span>
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Escribí una ciudad (ej: Córdoba, Madrid)..."
              className="pl-8"
            />
          </div>
          <div className="mt-2 max-h-56 overflow-y-auto">
            {loading && (
              <div className="flex items-center justify-center py-4 text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                Buscando...
              </div>
            )}
            {!loading && query.trim().length >= 2 && results.length === 0 && (
              <p className="py-3 text-center text-xs text-muted-foreground">
                No encontramos ciudades con ese nombre.
              </p>
            )}
            {!loading &&
              results.map(city => {
                const isSelected =
                  value &&
                  Math.abs(value.lat - city.lat) < 0.01 &&
                  Math.abs(value.lon - city.lon) < 0.01;
                return (
                  <button
                    key={`${city.lat}-${city.lon}-${city.name}`}
                    type="button"
                    onClick={() => {
                      onSelect(city);
                      setOpen(false);
                      setQuery('');
                    }}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm transition hover:bg-accent"
                  >
                    <span className="truncate">
                      {formattedStringByCity(city)}
                    </span>
                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0 text-indigo-500" />
                    )}
                  </button>
                );
              })}
            {!loading && query.trim().length < 2 && (
              <p className="py-3 text-center text-xs text-muted-foreground">
                Escribí al menos 2 letras para buscar.
              </p>
            )}
          </div>
        </PopoverContent>
      </Popover>

      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={locating}
        onClick={handleGeolocate}
        title="Usar mi ubicación actual"
        aria-label="Usar mi ubicación actual"
      >
        {locating ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <LocateFixed className="h-4 w-4" />
        )}
      </Button>
    </div>
  );
}
