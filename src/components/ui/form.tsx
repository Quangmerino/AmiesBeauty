import {
  forwardRef,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { Loader2 } from 'lucide-react';

/**
 * BỘ UI CHUẨN — dùng thống nhất cho toàn bộ app
 * - Ô nhập / select / nút chính: cao 44px (h-11), bo góc rounded-xl
 * - Nút phụ cỡ nhỏ: cao 36px (h-9)
 * - Nút icon: 40×40px (đủ vùng chạm trên iPhone)
 * - Chữ trong ô nhập: 16px trên mobile (chống Safari tự zoom)
 */

const CONTROL_BASE =
  'block w-full min-w-0 h-11 px-3.5 rounded-xl border bg-white text-base sm:text-sm text-spa-plum placeholder:text-spa-muted/70 ' +
  'transition-colors focus:outline-none focus:ring-2 focus:ring-spa-rose/35 focus:border-spa-rose ' +
  'disabled:bg-stone-50 disabled:text-spa-muted disabled:cursor-not-allowed';

function controlBorder(invalid?: boolean) {
  return invalid ? 'border-red-300 bg-red-50/40' : 'border-spa-border';
}

/* ---------------------------------- FIELD --------------------------------- */

interface FieldProps {
  label?: ReactNode;
  htmlFor?: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string | null;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  action,
  className = '',
  children,
}: FieldProps) {
  return (
    <div className={`min-w-0 space-y-1.5 ${className}`}>
      {(label || action) && (
        <div className="flex items-center justify-between gap-2 min-h-[20px]">
          {label && (
            <label htmlFor={htmlFor} className="text-xs font-semibold text-spa-plum leading-snug min-w-0 break-words">
              {label}
              {required && <span className="text-red-500 ml-0.5">*</span>}
            </label>
          )}
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
      {error ? (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-spa-muted">{hint}</p>
      ) : null}
    </div>
  );
}

/** Lưới 2 cột tự xuống 1 cột trên màn hình hẹp để tránh ép/đè ô nhập */
export function FieldRow({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return (
    <div
      className={`grid gap-3 min-w-0 ${
        cols === 3 ? 'grid-cols-3' : 'grid-cols-1 min-[400px]:grid-cols-2'
      }`}
    >
      {children}
    </div>
  );
}

/* --------------------------------- INPUTS --------------------------------- */

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  leftIcon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { invalid, leftIcon, className = '', ...rest },
  ref
) {
  if (leftIcon) {
    return (
      <div className="relative min-w-0 w-full">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-spa-muted pointer-events-none">
          {leftIcon}
        </span>
        <input
          ref={ref}
          aria-invalid={invalid || undefined}
          className={`${CONTROL_BASE} ${controlBorder(invalid)} pl-10 ${className}`}
          {...rest}
        />
      </div>
    );
  }
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={`${CONTROL_BASE} ${controlBorder(invalid)} ${className}`}
      {...rest}
    />
  );
});

/** Ô nhập số tiền: chỉ nhận số nguyên, bàn phím số trên iPhone */
interface MoneyInputProps extends Omit<InputProps, 'value' | 'onChange' | 'type'> {
  value: number;
  onValueChange: (value: number) => void;
}

export function MoneyInput({ value, onValueChange, ...rest }: MoneyInputProps) {
  return (
    <Input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={value ? value.toLocaleString('vi-VN') : ''}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '');
        onValueChange(digits ? Math.min(Number(digits), 999_999_999_999) : 0);
      }}
      placeholder={rest.placeholder ?? '0'}
      {...rest}
    />
  );
}

/** Ô nhập số nguyên dương (số buổi, chu kỳ ngày...) */
interface NumberInputProps extends Omit<InputProps, 'value' | 'onChange' | 'type'> {
  value: number;
  onValueChange: (value: number) => void;
}

export function NumberInput({ value, onValueChange, ...rest }: NumberInputProps) {
  return (
    <Input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={Number.isFinite(value) && value > 0 ? String(value) : ''}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '');
        onValueChange(digits ? Number(digits) : 0);
      }}
      {...rest}
    />
  );
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { invalid, className = '', children, ...rest },
  ref
) {
  return (
    <select
      ref={ref}
      aria-invalid={invalid || undefined}
      className={`${CONTROL_BASE} ${controlBorder(invalid)} pr-9 appearance-none bg-no-repeat bg-[right_0.75rem_center] bg-[length:16px_16px] ${className}`}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236E5D64' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
      }}
      {...rest}
    >
      {children}
    </select>
  );
});

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid, className = '', rows = 3, ...rest },
  ref
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={`${CONTROL_BASE} ${controlBorder(invalid)} h-auto min-h-[88px] py-2.5 leading-relaxed resize-none ${className}`}
      {...rest}
    />
  );
});

/* --------------------------------- BUTTONS -------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success' | 'soft';
type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white shadow-soft hover:brightness-105',
  secondary: 'bg-spa-cream text-spa-plum border border-spa-border hover:bg-spa-rose-soft',
  outline: 'bg-white text-spa-plum border border-spa-border hover:bg-spa-cream',
  ghost: 'bg-transparent text-spa-muted hover:bg-spa-cream hover:text-spa-plum',
  danger: 'bg-white text-red-600 border border-red-200 hover:bg-red-50',
  success: 'bg-emerald-600 text-white shadow-soft hover:bg-emerald-700',
  soft: 'bg-spa-rose-soft text-spa-rose-deep hover:bg-spa-rose/15',
};

const SIZE: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-11 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-5 text-base gap-2 rounded-xl',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  loading?: boolean;
  leftIcon?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  block,
  loading,
  leftIcon,
  className = '',
  disabled,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold whitespace-nowrap select-none transition active:scale-[0.98] disabled:opacity-55 disabled:pointer-events-none ${VARIANT[variant]} ${SIZE[size]} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : leftIcon}
      {children && <span className="truncate">{children}</span>}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'default' | 'danger' | 'soft' | 'ghost';
  children: ReactNode;
}

const ICON_VARIANT = {
  default: 'bg-white border border-spa-border text-spa-plum hover:bg-spa-cream',
  danger: 'bg-white border border-red-200 text-red-600 hover:bg-red-50',
  soft: 'bg-spa-rose-soft text-spa-rose-deep',
  ghost: 'text-spa-muted hover:bg-spa-cream hover:text-spa-plum',
};

/** Nút chỉ có icon: luôn 40×40px + aria-label bắt buộc */
export function IconButton({
  label,
  variant = 'default',
  className = '',
  children,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-xl transition active:scale-95 disabled:opacity-50 ${ICON_VARIANT[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Nhóm nút chọn 1 (VD: Chuyển khoản / Tiền mặt) */
interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: ReactNode }[];
  ariaLabel?: string;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="grid gap-1 p-1 rounded-xl bg-spa-cream border border-spa-border"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={`h-9 px-1.5 min-[375px]:px-2 rounded-lg text-[11px] min-[375px]:text-xs font-semibold truncate transition-colors ${
              active
                ? 'bg-white text-spa-rose-deep shadow-sm border border-spa-rose/30'
                : 'text-spa-muted hover:text-spa-plum'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/** Chip bật/tắt (tag tình trạng da, nhóm dịch vụ...) */
export function ToggleChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-9 px-3 rounded-full text-xs font-medium border transition-colors ${
        active
          ? 'bg-spa-rose text-white border-spa-rose-deep'
          : 'bg-white text-spa-muted border-spa-border hover:border-spa-rose/50'
      }`}
    >
      {children}
    </button>
  );
}

/** Ô checkbox có vùng chạm lớn */
export function CheckboxRow({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className="flex items-start gap-3 min-h-[44px] py-2 cursor-pointer select-none"
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 w-5 h-5 shrink-0 accent-spa-rose"
      />
      <span className="text-sm text-spa-plum leading-snug">{children}</span>
    </label>
  );
}
