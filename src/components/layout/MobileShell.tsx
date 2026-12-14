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
          {(showNewsShortcut || rightAction) && (
            <div className="flex items-center gap-2 shrink-0">
              {showNewsShortcut && (
                <Link
                  to="/news"
                  aria-label="Tin tức chuyên ngành"
                  className="p-2 rounded-xl bg-white/90 border border-spa-border text-spa-rose-deep"
                >
                  <Newspaper className="w-4 h-4" />
                </Link>
              )}
              {rightAction}
            </div>
          )}
        </div>
      </header>

      <main className="w-full max-w-lg flex-1 px-4 pt-4 pb-24 space-y-4">
        {children}
      </main>

      <BottomNav />
    </div>
  );
}
