type ProgressBarProps = {
  value: number;
  max?: number;
  className?: string;
  /** One 3px segment per step (onboarding) instead of a single bar. */
  segments?: boolean;
};

export function ProgressBar({ value, max = 100, className = "", segments = false }: ProgressBarProps) {
  const clamped = Math.min(max, Math.max(0, value));
  const pct = (clamped / max) * 100;

  if (segments) {
    return (
      <div
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className={`flex w-full gap-[5px] ${className}`}
      >
        {Array.from({ length: max }, (_, index) => (
          <span
            key={index}
            className={`h-[3px] flex-1 rounded-[2px] transition-colors motion-reduce:transition-none ${index < clamped ? "bg-white" : "bg-[#2c2c30]"}`}
          />
        ))}
      </div>
    );
  }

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
