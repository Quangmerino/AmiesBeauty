import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function Modal({ open, onClose, title, children, footer }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-xl border border-spa-border max-h-[92vh] flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-200"
      >
        <div className="sm:hidden flex justify-center pt-2.5">
          <div className="w-10 h-1 rounded-full bg-spa-border" />
        </div>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-spa-border shrink-0">
          <h3 className="text-base font-bold text-spa-plum truncate pr-2">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-spa-muted hover:bg-spa-rose-soft hover:text-spa-rose-deep transition-colors shrink-0"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div
          className={`p-5 overflow-y-auto flex-1 space-y-4 ${footer ? '' : 'safe-bottom'}`}
        >
          {children}
        </div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-spa-border bg-white/95 rounded-b-3xl shrink-0 safe-bottom">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
