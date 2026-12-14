import { formatVND } from '../../utils/format';

interface QuickAmountOption {
  label: string;
  value: number;
}

interface CurrencyHelperProps {
  amount: number;
  presets?: QuickAmountOption[];
  onSelect?: (value: number) => void;
}

export function CurrencyHelper({ amount, presets, onSelect }: CurrencyHelperProps) {
  return (
    <div className="mt-1 space-y-1.5">
      <p className="text-[11px] font-semibold text-spa-rose-deep">
        = {formatVND(amount || 0)}
      </p>
      {presets && presets.length > 0 && onSelect && (
        <div className="flex flex-wrap gap-1">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onSelect(p.value)}
              className="px-2 py-0.5 rounded-lg bg-spa-cream border border-spa-border text-[11px] font-semibold text-spa-plum hover:border-spa-rose"
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
