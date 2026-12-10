import type { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}

export function Card({ children, className = '', onClick }: CardProps) {
  const interactive = onClick
    ? 'cursor-pointer active:scale-[0.99] transition-transform'
    : '';
  return (
    <div
      onClick={onClick}
      className={`bg-white border border-spa-border rounded-2xl shadow-soft p-4 ${interactive} ${className}`}
    >
      {children}
    </div>
  );
}
