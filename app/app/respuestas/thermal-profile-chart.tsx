'use client';

import { useTheme } from 'next-themes';
import React, { type JSX, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import type { ThermalProfileStats } from '@/lib/recommendation';

export function ThermalProfileChart({
  stats,
  profileName
}: {
  stats: ThermalProfileStats;
  profileName: string;
}): JSX.Element {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isLight = mounted && resolvedTheme === 'light';
  const chartData = stats.garments.map(g => ({
    label: g.label,
    vos: g.userAvg,
    promedio: g.globalAvg,
    userCount: g.userCount,
    globalCount: g.globalCount
  }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {stats.thresholds.map(t => (
          <Card key={t.label}>
            <CardHeader className="pb-2">
              <CardDescription>{t.label}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {t.temp !== null ? `${t.temp}°C` : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Promedio global:{' '}
              <span className="tabular-nums text-foreground">
                {t.globalTemp !== null ? `${t.globalTemp}°C` : '—'}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">
              Vos vs. Promedio de usuarios · {profileName}
            </CardTitle>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: isLight ? '#4f46e5' : '#6366f1' }}
                />
                Vos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: isLight ? '#64748b' : '#eee7d8' }}
                />
                Promedio global
              </span>
            </div>
          </div>
          <CardDescription>
            Temperatura promedio (°C) por prenda (
            <span className="tabular-nums">{stats.totalUserReports}</span>{' '}
            tuyos ·{' '}
            <span className="tabular-nums">{stats.totalGlobalReports}</span>{' '}
            globales anónimos).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {stats.totalUserReports === 0 && stats.totalGlobalReports === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Todavía no hay suficientes datos para armar el gráfico.
            </p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="3 3"
                    stroke={
                      isLight
                        ? 'rgba(15,23,42,0.08)'
                        : 'rgba(148,163,184,0.12)'
                    }
                  />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{
                      fill: isLight ? '#475569' : '#9ca3af',
                      fontSize: 12
                    }}
                  />
                  <YAxis
                    unit="°"
                    tickLine={false}
                    axisLine={false}
                    tick={{
                      fill: isLight ? '#475569' : '#9ca3af',
                      fontSize: 12
                    }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isLight ? '#ffffff' : '#171f2e',
                      border: isLight
                        ? '1px solid #d5dbe5'
                        : '1px solid #2b3547',
                      borderRadius: '0.5rem',
                      color: isLight ? '#0f172a' : '#f9fafb',
                      fontSize: '12px'
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      value !== null && value !== undefined
                        ? `${value}°C`
                        : 'Sin datos',
                      name === 'vos' ? 'Vos' : 'Promedio global'
                    ]}
                  />
                  <Bar
                    dataKey="vos"
                    fill={isLight ? '#4f46e5' : '#6366f1'}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={38}
                  />
                  <Bar
                    dataKey="promedio"
                    fill={isLight ? '#64748b' : '#eee7d8'}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={38}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
