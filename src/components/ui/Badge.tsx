import type { ReactNode } from 'react';

type BadgeVariant = 'default' | 'rose' | 'success' | 'warning' | 'danger' | 'neutral';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: 'bg-spa-rose-soft text-spa-rose-deep border-spa-border',
  rose: 'bg-[#B76E79]/15 text-[#9D4E5D] border-[#B76E79]/30',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  neutral: 'bg-stone-100 text-stone-600 border-stone-200',
};

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export function Badge({ children, variant = 'default', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border shrink-0 whitespace-nowrap max-w-full truncate ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
