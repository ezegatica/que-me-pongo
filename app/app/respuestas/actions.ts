'use server';

import type { Prisma, Profile, Report } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { prisma } from '../../db';
import { getUser } from '../../utils';
import { assertWritable } from '@/lib/edge-config';
import { isPositiveInt } from '@/lib/security';

export interface ReportFilterInput {
  offset?: number;
  limit?: number;
  profileId?: number | null;
  garment?: string | null; // 'shirt' | 'hoodie' | 'jacket' | 'shorts' | 'pants'
  tempBucket?: 'all' | 'cold' | 'mild' | 'warm';
}

export async function fetchReportsPage(
  filters: ReportFilterInput
): Promise<
  | {
      ok: true;
      data: {
        items: Array<Report & { profile: Profile | null }>;
        hasMore: boolean;
        total: number;
      };
    }
  | { ok: false; error: string }
> {
  try {
    const { user } = await getUser();
    const rawLimit = Number(filters?.limit);
    const rawOffset = Number(filters?.offset);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(50, Math.max(1, Math.floor(rawLimit)))
      : 24;
    const offset = Number.isFinite(rawOffset)
      ? Math.max(0, Math.floor(rawOffset))
      : 0;

    const where: Prisma.ReportWhereInput = { userId: user.id };
    if (isPositiveInt(filters?.profileId)) {
      where.profileId = filters.profileId;
    }
    if (
      filters.garment === 'shirt' ||
      filters.garment === 'hoodie' ||
      filters.garment === 'jacket'
    ) {
      where.upper = filters.garment;
    } else if (filters.garment === 'shorts' || filters.garment === 'pants') {
      where.lower = filters.garment;
    }

    if (filters.tempBucket === 'cold') {
      where.temp = { lt: 14 };
    } else if (filters.tempBucket === 'mild') {
      where.temp = { gte: 14, lte: 22 };
    } else if (filters.tempBucket === 'warm') {
      where.temp = { gt: 22 };
    }

    const [items, total] = await Promise.all([
      prisma.report.findMany({
        where,
        include: { profile: true },
        orderBy: { date: 'desc' },
        skip: offset,
        take: limit
      }),
      prisma.report.count({ where })
    ]);

    return {
      ok: true,
      data: {
        items,
        hasMore: offset + items.length < total,
        total
      }
    };
  } catch (err) {
    console.error('fetchReportsPage error', err);
    return { ok: false, error: 'No se pudieron cargar las respuestas' };
  }
}

export async function deleteReport(
  reportId: number
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    const { user } = await getUser();
    if (!isPositiveInt(reportId)) {
      return { ok: false, error: 'ID de reporte inválido' };
    }

    const report = await prisma.report.findFirst({
      where: { id: reportId, userId: user.id }
    });
    if (!report) {
      return { ok: false, error: 'El reporte no fue encontrado' };
    }

    await prisma.$transaction([
      prisma.report.delete({ where: { id: report.id } }),
      prisma.rawReport.delete({ where: { id: report.rawReportId } })
    ]);

    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('deleteReport error', err);
    return { ok: false, error: 'No se pudo eliminar la respuesta' };
  }
}
