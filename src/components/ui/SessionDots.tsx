interface SessionDotsProps {
  total: number;
  used: number;
}

export function SessionDots({ total, used }: SessionDotsProps) {
  const capped = Math.min(total, 20);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {Array.from({ length: capped }).map((_, idx) => {
        const isUsed = idx < used;
        return (
          <span
            key={idx}
            title={`Buổi ${idx + 1}: ${isUsed ? 'Đã dùng' : 'Còn lại'}`}
            className={`w-3 h-3 rounded-full transition-colors ${
              isUsed
                ? 'bg-spa-rose border border-spa-rose-deep'
                : 'bg-white border-2 border-spa-rose/40'
            }`}
          />
        );
      })}
      {total > 20 && (
        <span className="text-[11px] text-spa-muted font-medium ml-1">
          +{total - 20}
        </span>
      )}
    </div>
  );
}
