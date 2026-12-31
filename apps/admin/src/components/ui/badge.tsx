import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/format';

const badgeVariants = cva(
  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-5 transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground shadow-sm',
        secondary:
          'border-border/70 bg-secondary/80 text-secondary-foreground',
        success:
          'border-emerald-200/90 bg-emerald-50 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/70 dark:text-emerald-300',
        warning:
          'border-amber-200/90 bg-amber-50 text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/70 dark:text-amber-300',
        destructive:
          'border-red-200/90 bg-red-50 text-red-800 dark:border-red-800/50 dark:bg-red-950/70 dark:text-red-300',
        info: 'border-sky-200/90 bg-sky-50 text-sky-800 dark:border-sky-800/50 dark:bg-sky-950/70 dark:text-sky-300',
        blue: 'border-primary/25 bg-primary/10 text-primary',
        outline: 'border-border bg-background/60 text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

const DOT_TONES: Record<NonNullable<VariantProps<typeof badgeVariants>['variant']>, string> = {
  default: 'bg-primary-foreground',
  secondary: 'bg-muted-foreground',
  success: 'bg-emerald-500 dark:bg-emerald-400',
  warning: 'bg-amber-500 dark:bg-amber-400',
  destructive: 'bg-red-500 dark:bg-red-400',
  info: 'bg-sky-500 dark:bg-sky-400',
  blue: 'bg-primary',
  outline: 'bg-foreground/60',
};

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({ className, variant = 'default', dot = false, children, ...props }: BadgeProps) {
  const safeVariant = variant ?? 'default';
  return (
    <div className={cn(badgeVariants({ variant: safeVariant }), className)} {...props}>
      {dot && (
        <span
          aria-hidden="true"
          className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT_TONES[safeVariant])}
        />
      )}
      {children}
    </div>
  );
}
