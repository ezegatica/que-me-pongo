'use client';

import type { Report } from '@prisma/client';
import { Loader2, Pencil, Trash2 } from 'lucide-react';
import React, { type JSX, useState, useTransition } from 'react';
import { toast } from 'sonner';
import WeatherForm from '../(form)/form';
import { deleteReport } from './actions';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';

export default function ActionButtons({
  report
}: {
  report: Report;
}): JSX.Element {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleDelete = () => {
    startTransition(async () => {
      try {
        await deleteReport(report.id);
        toast.success('Respuesta eliminada');
        setDeleteOpen(false);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'No se pudo eliminar'
        );
      }
    });
  };

  return (
    <div className="flex border-t border-border">
      <button
        type="button"
        onClick={() => setEditOpen(true)}
        className="flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-muted-foreground transition hover:bg-secondary/50 hover:text-foreground"
      >
        <Pencil className="h-3.5 w-3.5" />
        Editar
      </button>
      <div className="w-px bg-border" />
      <button
        type="button"
        onClick={() => setDeleteOpen(true)}
        className="flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-muted-foreground transition hover:bg-red-500/10 hover:text-red-300"
      >
        <Trash2 className="h-3.5 w-3.5" />
        Eliminar
      </button>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar respuesta</DialogTitle>
            <DialogDescription>
              Corregí las prendas que registraste para este momento.
            </DialogDescription>
          </DialogHeader>
          <WeatherForm report={report} onSubmit={() => setEditOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar respuesta</DialogTitle>
            <DialogDescription>
              ¿Estás seguro? Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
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
  );
}
