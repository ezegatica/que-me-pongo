'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '../../db';
import { getUser } from '../../utils';

export async function deleteReport(
  reportId: number
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { user } = await getUser();
    const report = await prisma.report.findUnique({ where: { id: reportId } });
    if (!report) {
      return { ok: false, error: 'El reporte no fue encontrado' };
    }
    if (report.userId !== user.id) {
      return { ok: false, error: 'No tienes permisos para realizar esta acción' };
    }

    await prisma.$transaction([
      prisma.report.delete({ where: { id: reportId } }),
      prisma.rawReport.delete({ where: { id: report.rawReportId } })
    ]);

    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('deleteReport error', err);
    return { ok: false, error: 'No se pudo eliminar la respuesta' };
  }
}
