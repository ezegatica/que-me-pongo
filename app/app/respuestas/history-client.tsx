'use client';

import type { Profile, Report } from '@prisma/client';
import { Loader2 } from 'lucide-react';
import React, { type JSX, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { fetchReportsPage } from './actions';
import ReportCard from './card';
import { Button } from '@/components/ui/button';

const PAGE_SIZE = 24;

export function HistoryClient({
  initialItems,
  initialHasMore,
  initialTotal,
  profiles
}: {
  initialItems: Array<Report & { profile: Profile | null }>;
  initialHasMore: boolean;
  initialTotal: number;
  profiles: Profile[];
}): JSX.Element {
  const [items, setItems] = useState(initialItems);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [total, setTotal] = useState(initialTotal);
  const [profileId, setProfileId] = useState<string>('all');
  const [garment, setGarment] = useState<string>('all');
  const [tempBucket, setTempBucket] = useState<'all' | 'cold' | 'mild' | 'warm'>('all');
  const [isPending, startTransition] = useTransition();

  const applyFilters = (next: {
    profileId?: string;
    garment?: string;
    tempBucket?: 'all' | 'cold' | 'mild' | 'warm';
  }) => {
    const pid = next.profileId ?? profileId;
    const g = next.garment ?? garment;
    const tb = next.tempBucket ?? tempBucket;
    setProfileId(pid);
    setGarment(g);
    setTempBucket(tb);

    startTransition(async () => {
      const res = await fetchReportsPage({
        offset: 0,
        limit: PAGE_SIZE,
        profileId: pid === 'all' ? null : Number(pid),
        garment: g === 'all' ? null : g,
        tempBucket: tb
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setItems(res.data.items);
      setHasMore(res.data.hasMore);
      setTotal(res.data.total);
    });
  };

  const loadMore = () => {
    startTransition(async () => {
      const res = await fetchReportsPage({
        offset: items.length,
        limit: PAGE_SIZE,
        profileId: profileId === 'all' ? null : Number(profileId),
        garment: garment === 'all' ? null : garment,
        tempBucket
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setItems(prev => [...prev, ...res.data.items]);
      setHasMore(res.data.hasMore);
      setTotal(res.data.total);
    });
  };

  const selectCls =
    'h-9 rounded-md border border-input bg-background px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {profiles.length > 1 && (
          <select
            aria-label="Filtrar por perfil"
            value={profileId}
            onChange={e => applyFilters({ profileId: e.target.value })}
            className={selectCls}
          >
            <option value="all">Todos los perfiles</option>
            {profiles.map(p => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filtrar por prenda"
          value={garment}
          onChange={e => applyFilters({ garment: e.target.value })}
          className={selectCls}
        >
          <option value="all">Todas las prendas</option>
          <option value="shirt">Remera</option>
          <option value="hoodie">Buzo</option>
          <option value="jacket">Campera</option>
          <option value="shorts">Shorts</option>
          <option value="pants">Pantalón</option>
        </select>

        <select
          aria-label="Filtrar por temperatura"
          value={tempBucket}
          onChange={e =>
            applyFilters({
              tempBucket: e.target.value as 'all' | 'cold' | 'mild' | 'warm'
            })
          }
          className={selectCls}
        >
          <option value="all">Todas las temperaturas</option>
          <option value="cold">Frío (&lt; 14°C)</option>
          <option value="mild">Templado (14–22°C)</option>
          <option value="warm">Calor (&gt; 22°C)</option>
        </select>

        <span className="ml-auto text-xs tabular-nums text-muted-foreground">
          {total} {total === 1 ? 'resultado' : 'resultados'}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No hay respuestas que coincidan con esos filtros.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(respuesta => (
            <ReportCard report={respuesta} key={respuesta.id} />
          ))}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={loadMore}
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Cargar más ({total - items.length} restantes)
          </Button>
        </div>
      )}
    </div>
  );
}
