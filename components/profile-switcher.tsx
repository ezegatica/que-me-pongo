'use client';

import type { Profile } from '@prisma/client';
import { Check, ChevronsUpDown, Loader2, Plus } from 'lucide-react';
import React, { type JSX, useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  PROFILE_ICON_OPTIONS,
  ProfileIcon
} from '@/components/profile-icon';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createProfile, switchActiveProfile } from '@/lib/profile-actions';
import { cn } from '@/lib/utils';

const MAX_PROFILES = 5;

export function ProfileSwitcher({
  profiles,
  activeProfile,
  onAfterSelect
}: {
  profiles: Profile[];
  activeProfile: Profile;
  onAfterSelect?: () => void;
}): JSX.Element {
  const [isPending, startTransition] = useTransition();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState<string>('dumbbell');

  const canCreate = profiles.length < MAX_PROFILES;

  const handleSelect = (profileId: number) => {
    if (profileId === activeProfile.id) {
      onAfterSelect?.();
      return;
    }
    startTransition(async () => {
      try {
        await switchActiveProfile(profileId);
        const found = profiles.find(p => p.id === profileId);
        toast.success(`Perfil activo: ${found?.name ?? ''}`);
        onAfterSelect?.();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'No se pudo cambiar el perfil'
        );
      }
    });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const created = await createProfile({
          name: newName,
          icon: newIcon,
          activate: true
        });
        toast.success(`Perfil "${created.name}" creado y activado`);
        setNewName('');
        setDialogOpen(false);
        onAfterSelect?.();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'No se pudo crear el perfil'
        );
      }
    });
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={isPending}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-secondary/60 px-3 py-2 text-left text-sm transition hover:bg-secondary disabled:opacity-60"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-500/15 text-indigo-300">
                {isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ProfileIcon name={activeProfile.icon} className="h-3.5 w-3.5" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Perfil
                </p>
                <p className="truncate font-medium leading-tight text-foreground">
                  {activeProfile.name}
                </p>
              </div>
            </div>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60">
          <DropdownMenuLabel>
            Tus perfiles ({profiles.length}/{MAX_PROFILES})
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {profiles.map(p => (
            <DropdownMenuItem key={p.id} onSelect={() => handleSelect(p.id)}>
              <ProfileIcon
                name={p.icon}
                className="h-4 w-4 shrink-0 text-muted-foreground"
              />
              <span className="flex-1 truncate">{p.name}</span>
              {p.id === activeProfile.id && (
                <Check className="h-4 w-4 shrink-0 text-indigo-400" />
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={!canCreate}
            onSelect={() => {
              if (canCreate) setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4 text-indigo-400" />
            <span>
              {canCreate ? 'Nuevo perfil' : 'Límite de 5 perfiles alcanzado'}
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuevo perfil</DialogTitle>
            <DialogDescription>
              Separá tus recomendaciones por ocasión (Gym, Playa, Oficina, etc.).
              Podés tener hasta {MAX_PROFILES} perfiles.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-profile-name">Nombre</Label>
              <Input
                id="new-profile-name"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                placeholder="Ej: Gym, Salida, Playa..."
                required
                minLength={2}
                maxLength={60}
              />
            </div>
            <div className="space-y-2">
              <Label>Ícono</Label>
              <div className="grid grid-cols-4 gap-2">
                {PROFILE_ICON_OPTIONS.map(opt => {
                  const Icon = opt.Icon;
                  const active = newIcon === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setNewIcon(opt.value)}
                      className={cn(
                        'flex flex-col items-center gap-1 rounded-lg border p-2.5 text-xs transition',
                        active
                          ? 'border-indigo-500 bg-indigo-500/15 text-indigo-200'
                          : 'border-border bg-secondary/40 text-muted-foreground hover:bg-secondary'
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Crear perfil
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
