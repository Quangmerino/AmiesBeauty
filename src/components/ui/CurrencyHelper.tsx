import { formatVND } from '../../utils/format';
import { Button } from './form';

interface QuickAmountOption {
  label: string;
  value: number;
}

interface CurrencyHelperProps {
  amount: number;
  presets?: QuickAmountOption[];
  onSelect?: (value: number) => void;
  /** Hiện dòng "= 1.500.000 ₫". Tắt khi đã dùng MoneyInput (ô nhập đã tự định dạng). */
  showAmount?: boolean;
}

/** Dòng hiển thị số tiền bằng chữ số + các nút chọn nhanh (36px) dùng kèm MoneyInput */
export function CurrencyHelper({ amount, presets, onSelect, showAmount = true }: CurrencyHelperProps) {
  const hasPresets = Boolean(presets && presets.length > 0 && onSelect);
  if (!showAmount && !hasPresets) return null;
  return (
    <div className="space-y-1.5">
      {showAmount && (
        <p className="text-xs font-semibold text-spa-rose-deep">= {formatVND(amount || 0)}</p>
      )}
      {hasPresets && (
        <div className="flex flex-wrap gap-2">
          {presets!.map((p) => (
            <Button
              key={p.label}
              size="sm"
              variant={amount === p.value && p.value > 0 ? 'soft' : 'outline'}
              onClick={() => onSelect!(p.value)}
            >
              {p.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
