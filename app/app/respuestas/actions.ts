'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '../../db';
import { getUser } from '../../utils';

export async function deleteReport(reportId: number): Promise<void> {
  const { user } = await getUser();
  const report = await prisma.report
    .findUniqueOrThrow({ where: { id: reportId } })
    .catch(() => {
      throw new Error('El reporte no fue encontrado');
    });

  if (report.userId !== user.id) {
    throw new Error('No tienes permisos para realizar esta acción');
  }

  await prisma.$transaction([
    prisma.report.delete({ where: { id: reportId } }),
    prisma.rawReport.delete({ where: { id: report.rawReportId } })
  ]);

  revalidatePath('/app', 'layout');
}
