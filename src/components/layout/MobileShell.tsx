import type { ReactNode } from 'react';
import { Newspaper, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BottomNav } from './BottomNav';
import { useApp } from '../../store/AppContext';

interface MobileShellProps {
  title?: string;
  subtitle?: string;
  rightAction?: ReactNode;
  showNewsShortcut?: boolean;
  children: ReactNode;
}

export function MobileShell({
  title,
  subtitle,
  rightAction,
  showNewsShortcut = false,
  children,
}: MobileShellProps) {
  const { settings } = useApp();

  return (
    <div className="min-h-[100dvh] bg-spa-cream flex flex-col items-center">
      <header className="sticky top-0 z-30 w-full bg-spa-cream/95 backdrop-blur-md border-b border-spa-border safe-top">
        <div className="max-w-lg mx-auto px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-spa-rose to-spa-rose-deep text-white flex items-center justify-center shadow-soft shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-spa-plum truncate">
                {title || settings.spaName}
              </h1>
              <p className="text-xs text-spa-muted truncate">
                {subtitle || settings.spaName}
              </p>
            </div>
          </div>
          {(showNewsShortcut || rightAction) && (
            <div className="flex items-center gap-2 shrink-0">
              {showNewsShortcut && (
                <Link
                  to="/news"
                  aria-label="Tin tức chuyên ngành"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/90 border border-spa-border text-spa-rose-deep"
                >
                  <Newspaper className="w-4 h-4" />
                </Link>
              )}
              {rightAction}
            </div>
          )}
        </div>
      </header>

      <main className="w-full max-w-lg flex-1 min-w-0 px-3.5 sm:px-4 pt-3.5 sm:pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] space-y-4">
        {children}
      </main>

      <BottomNav />
    </div>
  );
}
