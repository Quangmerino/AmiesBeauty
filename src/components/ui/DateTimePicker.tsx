import { useMemo, useRef, useState } from 'react';
import { CalendarDays, Clock, ChevronDown } from 'lucide-react';
import { addDays, format, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';
import { Modal } from './Modal';
import { todayISO } from '../../utils/format';

/* ============================================================================
 * BỘ CHỌN NGÀY: chip chọn nhanh (Hôm nay / Ngày mai / các ngày trong tuần)
 * + nút "Ngày khác" mở lịch gốc của iPhone. Luôn hiển thị ngày đầy đủ dễ đọc.
 * ========================================================================== */

function formatLongDate(iso: string): string {
  try {
    const text = format(parseISO(iso), 'EEEE, dd/MM/yyyy', { locale: vi });
    return text.charAt(0).toUpperCase() + text.slice(1);
  } catch {
    return iso;
  }
}

function shortWeekday(d: Date): string {
  const map = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return map[d.getDay()];
}

interface DatePickerFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** future: Hôm nay → +6 ngày (lịch hẹn) · past: Hôm nay ← -6 ngày (ghi nhận thu/chi/check-in) */
  mode?: 'future' | 'past';
  label?: string;
  required?: boolean;
  error?: string | null;
  min?: string;
  max?: string;
}

export function DatePickerField({
  value,
  onChange,
  mode = 'future',
  label,
  required,
  error,
  min,
  max,
}: DatePickerFieldProps) {
  const nativeRef = useRef<HTMLInputElement>(null);
  const today = todayISO();

  const chips = useMemo(() => {
    const base = parseISO(today);
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(base, mode === 'future' ? i : -i);
      const iso = format(d, 'yyyy-MM-dd');
      const top =
        i === 0 ? 'Hôm nay' : i === 1 ? (mode === 'future' ? 'Ngày mai' : 'Hôm qua') : shortWeekday(d);
      return { iso, top, bottom: format(d, 'dd/MM') };
    }).filter((c) => (!min || c.iso >= min) && (!max || c.iso <= max));
  }, [today, mode, min, max]);

  const isChipValue = chips.some((c) => c.iso === value);

  const openNative = () => {
    const el = nativeRef.current;
    if (!el) return;
    try {
      // showPicker có trên Safari 16+ / Chrome; fallback focus+click
      (el as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
    } catch {
      /* ignore */
    }
    el.focus();
    el.click();
  };

  return (
    <div className="min-w-0 space-y-1.5">
      {label && (
        <p className="text-xs font-semibold text-spa-plum">
          {label}
          {required && <span className="text-red-500 ml-0.5">*</span>}
        </p>
      )}

      <div className="flex gap-1.5 overflow-x-auto touch-pan-x no-scrollbar pb-0.5">
        {chips.map((c) => {
          const active = c.iso === value;
          return (
            <button
              key={c.iso}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(c.iso)}
              className={`shrink-0 w-[64px] h-14 rounded-xl border flex flex-col items-center justify-center transition-colors ${
                active
                  ? 'bg-spa-rose text-white border-spa-rose-deep shadow-soft'
                  : 'bg-white text-spa-plum border-spa-border hover:border-spa-rose/50'
              }`}
            >
              <span className={`text-[11px] font-semibold leading-none ${active ? 'text-white/90' : 'text-spa-muted'}`}>
                {c.top}
              </span>
              <span className="text-sm font-bold leading-tight mt-1">{c.bottom}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={openNative}
          aria-pressed={!isChipValue && Boolean(value)}
          className={`relative overflow-hidden shrink-0 w-[64px] h-14 rounded-xl border flex flex-col items-center justify-center transition-colors ${
            !isChipValue && value
              ? 'bg-spa-rose text-white border-spa-rose-deep shadow-soft'
              : 'bg-spa-cream text-spa-plum border-dashed border-spa-border'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          <span className="text-[11px] font-semibold mt-1">Ngày khác</span>
          <input
            ref={nativeRef}
            type="date"
            value={value}
            min={min}
            max={max}
            onChange={(e) => e.target.value && onChange(e.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 pointer-events-none"
            tabIndex={-1}
            aria-hidden
          />
        </button>
      </div>

      <div
        className={`flex items-center gap-2 h-10 px-3 rounded-xl text-sm ${
          error ? 'bg-red-50 text-red-700' : 'bg-spa-cream/70 text-spa-plum'
        }`}
      >
        <CalendarDays className="w-4 h-4 shrink-0 text-spa-rose-deep" />
        <span className="font-semibold truncate">
          {value ? formatLongDate(value) : 'Chưa chọn ngày'}
        </span>
      </div>
      {error && (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/* ============================================================================
 * BỘ CHỌN GIỜ: nút lớn hiển thị giờ → mở bảng chọn khung giờ 30 phút
 * (08:00 → 21:00) + chỉnh lẻ giờ/phút. Khung giờ đã qua (nếu chọn hôm nay) bị mờ.
 * ========================================================================== */

interface TimePickerFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  required?: boolean;
  error?: string | null;
  /** Ngày đang chọn — nếu là hôm nay sẽ làm mờ khung giờ đã qua */
  date?: string;
  startHour?: number;
  endHour?: number;
  stepMinutes?: number;
  /** Danh sách giờ đã có lịch để đánh dấu (VD: ['09:00','10:30']) */
  busyTimes?: string[];
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function TimePickerField({
  value,
  onChange,
  label,
  required,
  error,
  date,
  startHour = 8,
  endHour = 21,
  stepMinutes = 30,
  busyTimes = [],
}: TimePickerFieldProps) {
  const [open, setOpen] = useState(false);
  const [hh, mm] = (value || '09:00').split(':');

  const slots = useMemo(() => {
    const list: string[] = [];
    for (let m = startHour * 60; m <= endHour * 60; m += stepMinutes) {
      list.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
    }
    return list;
  }, [startHour, endHour, stepMinutes]);

  const now = new Date();
  const nowStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const isToday = date === todayISO();

  const groups = [
    { title: 'Buổi sáng', items: slots.filter((s) => s < '12:00') },
    { title: 'Buổi chiều', items: slots.filter((s) => s >= '12:00' && s < '17:00') },
    { title: 'Buổi tối', items: slots.filter((s) => s >= '17:00') },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="min-w-0 space-y-1.5">
      {label && (
        <p className="text-xs font-semibold text-spa-plum">
          {label}
          {required && <span className="text-red-500 ml-0.5">*</span>}
        </p>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`w-full h-11 px-3.5 rounded-xl border bg-white flex items-center justify-between gap-2 text-left transition-colors ${
          error ? 'border-red-300 bg-red-50/40' : 'border-spa-border hover:border-spa-rose/50'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-spa-rose-deep shrink-0" />
          <span className={`text-base font-bold tabular-nums ${value ? 'text-spa-plum' : 'text-spa-muted'}`}>
            {value || '--:--'}
          </span>
        </span>
        <ChevronDown className="w-4 h-4 text-spa-muted shrink-0" />
      </button>
      {error && (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Chọn giờ khách đến">
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.title} className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-spa-muted">{g.title}</p>
              <div className="grid grid-cols-3 min-[360px]:grid-cols-4 gap-2">
                {g.items.map((slot) => {
                  const active = slot === value;
                  const past = isToday && slot < nowStr;
                  const busy = busyTimes.includes(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => {
                        onChange(slot);
                        setOpen(false);
                      }}
                      className={`relative h-11 rounded-xl border text-sm font-bold tabular-nums transition-colors ${
                        active
                          ? 'bg-spa-rose text-white border-spa-rose-deep shadow-soft'
                          : past
                            ? 'bg-stone-50 text-stone-400 border-stone-200'
                            : 'bg-white text-spa-plum border-spa-border hover:border-spa-rose/50'
                      }`}
                    >
                      {slot}
                      {busy && !active && (
                        <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="p-3 rounded-2xl bg-spa-cream border border-spa-border space-y-2">
            <p className="text-xs font-semibold text-spa-plum">Giờ lẻ khác</p>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Giờ"
                value={hh}
                onChange={(e) => onChange(`${e.target.value}:${mm || '00'}`)}
                className="h-11 px-3 rounded-xl border border-spa-border bg-white text-base font-bold tabular-nums"
              >
                {Array.from({ length: 24 }, (_, i) => pad(i)).map((h) => (
                  <option key={h} value={h}>
                    {h} giờ
                  </option>
                ))}
              </select>
              <select
                aria-label="Phút"
                value={mm}
                onChange={(e) => onChange(`${hh || '09'}:${e.target.value}`)}
                className="h-11 px-3 rounded-xl border border-spa-border bg-white text-base font-bold tabular-nums"
              >
                {Array.from({ length: 12 }, (_, i) => pad(i * 5)).map((m) => (
                  <option key={m} value={m}>
                    {m} phút
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full h-11 rounded-xl bg-spa-rose text-white text-sm font-semibold"
            >
              Xong · {value || '--:--'}
            </button>
          </div>

          {busyTimes.length > 0 && (
            <p className="text-xs text-spa-muted flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> Khung giờ đã có lịch hẹn khác
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
