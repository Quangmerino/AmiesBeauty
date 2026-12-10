import type { ReactNode } from 'react';
import { Sparkles, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BottomNav } from './BottomNav';
import { useApp } from '../../store/AppContext';

interface MobileShellProps {
  title?: string;
  subtitle?: string;
  rightAction?: ReactNode;
  children: ReactNode;
}

export function MobileShell({
  title,
  subtitle,
  rightAction,
  children,
}: MobileShellProps) {
  const { settings } = useApp();

  return (
    <div className="min-h-screen bg-spa-cream flex flex-col items-center">
      <header className="sticky top-0 z-30 w-full bg-spa-cream/95 backdrop-blur-md border-b border-spa-border">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-spa-rose to-spa-rose-deep text-white flex items-center justify-center shadow-soft shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-spa-plum truncate">
                {title || settings.spaName}
              </h1>
              <p className="text-[11px] text-spa-muted truncate">
                {subtitle || settings.spaName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {rightAction || (
              <Link
                to="/book"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-spa-rose-soft text-spa-rose-deep text-xs font-medium border border-spa-border hover:bg-spa-rose/15 transition-colors"
                title="Mở trang đặt lịch công khai cho khách"
              >
                <span>Trang đặt lịch</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="w-full max-w-lg flex-1 px-4 pt-4 pb-24 space-y-4">
        {children}
      </main>

      <BottomNav />
    </div>
  );
}
