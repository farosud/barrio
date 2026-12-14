type ProgressBarProps = {
  value: number;
  max?: number;
  className?: string;
};

export function ProgressBar({ value, max = 100, className = "" }: ProgressBarProps) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));

  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={`h-[3px] w-full overflow-hidden rounded-full bg-[#2c2c30] ${className}`}
    >
      <div
        className="h-full rounded-full bg-white transition-[width] motion-reduce:transition-none"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
