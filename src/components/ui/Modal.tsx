import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /**
   * Khi true: không đóng bằng chạm nền / phím ESC (VD: đang lưu, form đã nhập liệu).
   * Nút X vẫn đóng được nhưng sẽ hỏi xác nhận nếu confirmCloseMessage được cung cấp.
   */
  busy?: boolean;
  confirmCloseMessage?: string;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  busy = false,
  confirmCloseMessage,
}: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  const requestClose = (source: 'backdrop' | 'esc' | 'button') => {
    if (busy && source !== 'button') return;
    if (confirmCloseMessage && !window.confirm(confirmCloseMessage)) return;
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    // Khóa cuộn nền (kể cả iOS Safari)
    const { body } = document;
    const scrollY = window.scrollY;
    const prev = {
      overflow: body.style.overflow,
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
    };
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.width = '100%';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose('esc');
    };
    document.addEventListener('keydown', onKey);
    panelRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', onKey);
      body.style.overflow = prev.overflow;
      body.style.position = prev.position;
      body.style.top = prev.top;
      body.style.width = prev.width;
      window.scrollTo(0, scrollY);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50"
      onClick={() => requestClose('backdrop')}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-xl border border-spa-border max-h-[92dvh] flex flex-col overflow-hidden outline-none animate-in fade-in slide-in-from-bottom-4 duration-200"
      >
        <div className="sm:hidden flex justify-center pt-2.5">
          <div className="w-10 h-1 rounded-full bg-spa-border" />
        </div>
        <div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-spa-border shrink-0">
          <h3 id={titleId} className="text-base font-bold text-spa-plum truncate">
            {title}
          </h3>
          <button
            type="button"
            onClick={() => requestClose('button')}
            disabled={busy}
            className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-spa-muted hover:bg-spa-rose-soft hover:text-spa-rose-deep transition-colors shrink-0 disabled:opacity-40"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div
          className={`p-4 sm:p-5 overflow-y-auto overscroll-contain touch-pan-y flex-1 min-w-0 space-y-4 ${footer ? '' : 'safe-bottom'}`}
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {children}
        </div>
        {footer && (
          <div className="px-4 sm:px-5 pt-3 pb-3 border-t border-spa-border bg-white shrink-0 safe-bottom">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/** Chân modal chuẩn: [Hủy] [Hành động chính] luôn cùng chiều cao 44px */
export function ModalActions({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2">{children}</div>;
}
