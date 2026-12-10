interface ProgressBarProps {
  value: number;
  max: number;
  colorClass?: string;
  bgClass?: string;
  heightClass?: string;
}

export function ProgressBar({
  value,
  max,
  colorClass = 'bg-spa-rose',
  bgClass = 'bg-spa-rose-soft',
  heightClass = 'h-2',
}: ProgressBarProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={`w-full ${bgClass} rounded-full overflow-hidden ${heightClass}`}>
      <div
        className={`${colorClass} ${heightClass} rounded-full transition-all duration-300`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
