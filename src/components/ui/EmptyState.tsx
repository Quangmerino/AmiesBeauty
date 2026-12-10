import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4 bg-white border border-dashed border-spa-border rounded-2xl">
      <div className="w-12 h-12 rounded-2xl bg-spa-rose-soft text-spa-rose flex items-center justify-center mb-3">
        {icon}
      </div>
      <p className="text-sm font-semibold text-spa-plum">{title}</p>
      {description && (
        <p className="text-xs text-spa-muted mt-1 max-w-xs">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
