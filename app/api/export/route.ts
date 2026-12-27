import { getSession } from '@gati/auth/nextjs';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/app/db';
import { getDay, getHour, getUser } from '@/app/utils';
import { gatiAuthConfig } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let s = String(value);
  // Neutralize spreadsheet formula injection (CWE-1236) while preserving real negative numbers
  if (
    typeof value === 'string' &&
    s.length > 0 &&
    /^[=+\-@\t\r]/.test(s) &&
    !/^-?\d+(\.\d+)?$/.test(s)
  ) {
    s = `'${s}`;
  }
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const session = await getSession(gatiAuthConfig);
  if (!session) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const { user, profiles } = await getUser();
    const format = req.nextUrl.searchParams.get('format') === 'csv' ? 'csv' : 'json';
    const dateSlug = new Date().toISOString().slice(0, 10);

    const reports = await prisma.report.findMany({
      where: { userId: user.id },
      include: { profile: true, rawReport: true },
      orderBy: { date: 'desc' }
    });

    if (format === 'csv') {
      const header = [
        'fecha',
        'hora',
        'perfil',
        'temperatura_c',
        'sensacion_termica_c',
        'arriba',
        'abajo',
        'feedback',
        'ciudad'
      ].join(',');

      const lines = reports.map(r => {
        const localDate = new Date(r.date.getTime() + r.dateTz * 1000);
        return [
          csvCell(getDay(localDate)),
          csvCell(getHour(localDate)),
          csvCell(r.profile?.name ?? ''),
          csvCell(r.temp),
          csvCell(r.apparentTemp ?? r.rawReport.apparent_temp ?? ''),
          csvCell(r.upper),
          csvCell(r.lower),
          csvCell(r.comfortFeedback ?? ''),
          csvCell(`${r.rawReport.city}, ${r.rawReport.country}`)
        ].join(',');
      });

      const csv = `\uFEFF${[header, ...lines].join('\n')}`;
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="qmp-respuestas-${dateSlug}.csv"`,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff'
        }
      });
    }

    const trips = await prisma.trip.findMany({
      where: { userId: user.id },
      orderBy: { startDate: 'asc' },
      select: {
        id: true,
        name: true,
        cityName: true,
        cityCountry: true,
        cityLat: true,
        cityLon: true,
        startDate: true,
        endDate: true,
        profileId: true
      }
    });

    const payload = {
      exportedAt: new Date().toISOString(),
      user: {
        cityName: user.cityName,
        cityCountry: user.cityCountry,
        cityLat: user.cityLat,
        cityLon: user.cityLon,
        thermalSensitivity: user.thermalSensitivity
      },
      profiles: profiles.map(p => ({
        id: p.id,
        name: p.name,
        icon: p.icon,
        isDefault: p.isDefault
      })),
      reports: reports.map(r => ({
        date: r.date.toISOString(),
        profile: r.profile?.name ?? null,
        temp: r.temp,
        apparentTemp: r.apparentTemp,
        upper: r.upper,
        lower: r.lower,
        comfortFeedback: r.comfortFeedback,
        city: r.rawReport.city,
        country: r.rawReport.country
      })),
      trips
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="qmp-datos-${dateSlug}.json"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch (err) {
    console.error('export error', err);
    return NextResponse.json(
      { error: 'No se pudieron exportar los datos' },
      { status: 500 }
    );
  }
}
