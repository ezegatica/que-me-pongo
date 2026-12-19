import type { Profile, Report } from '@prisma/client';
import React, { type JSX } from 'react';
import {
  Clothes,
  type LowerType,
  type UpperType,
  getDay,
  getHour
} from '../../utils';
import ActionButtons from './action-buttons';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

const FEEDBACK_BADGE: Record<
  string,
  { label: string; variant: 'sky' | 'success' | 'warning' }
> = {
  cold: { label: 'Frío', variant: 'sky' },
  ok: { label: 'Justo', variant: 'success' },
  hot: { label: 'Calor', variant: 'warning' }
};

export default function ReportCard({
  report
}: {
  report: Report & { profile?: Profile | null };
}): JSX.Element {
  const localDate = new Date(report.date.getTime() + report.dateTz * 1000);
  const formattedDate = getDay(localDate);
  const formattedHour = getHour(localDate);

  const upper = Clothes.Upper[report.upper as UpperType];
  const lower = Clothes.Lower[report.lower as LowerType];
  const fb = report.comfortFeedback
    ? FEEDBACK_BADGE[report.comfortFeedback]
    : null;

  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="flex-1 space-y-2 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-muted-foreground tabular-nums">
            <span className="font-medium text-foreground">{formattedDate}</span>{' '}
            · {formattedHour}
          </div>
          <Badge variant="default" className="tabular-nums">
            {Math.round(report.apparentTemp ?? report.temp)}°C
          </Badge>
        </div>

        <p className="text-sm font-medium text-foreground">
          {upper.displayName} + {lower.displayName}
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          {report.profile && (
            <Badge variant="secondary" className="text-[11px]">
              {report.profile.name}
            </Badge>
          )}
          {fb && (
            <Badge variant={fb.variant} className="text-[11px]">
              {fb.label}
            </Badge>
          )}
        </div>
      </div>

      <ActionButtons report={report} />
    </Card>
  );
}
