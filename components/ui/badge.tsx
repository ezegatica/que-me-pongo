import { type VariantProps, cva } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-indigo-500/30 bg-indigo-500/15 text-indigo-200',
        secondary: 'border-border bg-secondary text-secondary-foreground',
        destructive: 'border-red-500/30 bg-red-500/15 text-red-200',
        success: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-200',
        warning: 'border-amber-500/30 bg-amber-500/15 text-amber-200',
        sky: 'border-sky-500/30 bg-sky-500/15 text-sky-200',
        outline: 'border-border text-foreground'
      }
    },
    defaultVariants: {
      variant: 'default'
    }
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
