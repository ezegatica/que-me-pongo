'use client';

import React, { type JSX } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
          <CardTitle className="text-base">
            Vos vs. Promedio de usuarios · {profileName}
          </CardTitle>
          <CardDescription>
            Temperatura promedio (°C) en la que usás cada prenda (
            <span className="tabular-nums">{stats.totalUserReports}</span>{' '}
            registros tuyos ·{' '}
            <span className="tabular-nums">{stats.totalGlobalReports}</span>{' '}
            registros globales anónimos).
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
                    strokeDasharray="3 3"
                    stroke="rgba(148,163,184,0.15)"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                    axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
                  />
                  <YAxis
                    unit="°"
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                    axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#171f2e',
                      border: '1px solid #2b3547',
                      borderRadius: '0.5rem',
                      color: '#f9fafb',
                      fontSize: '12px'
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      value !== null && value !== undefined ? `${value}°C` : 'Sin datos',
                      name === 'vos' ? 'Vos' : 'Promedio global'
                    ]}
                  />
                  <Legend
                    formatter={value =>
                      value === 'vos' ? 'Vos' : 'Promedio global'
                    }
                    wrapperStyle={{ fontSize: '12px' }}
                  />
                  <Bar
                    dataKey="vos"
                    fill="#6366f1"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={38}
                  />
                  <Bar
                    dataKey="promedio"
                    fill="#eee7d8"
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
