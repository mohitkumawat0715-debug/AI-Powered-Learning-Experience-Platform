'use client';

interface JobReadinessRingProps {
  percent: number;
  label?: string;
}

export function JobReadinessRing({ percent, label }: JobReadinessRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-center gap-2">
      <div className="relative flex h-28 w-28 items-center justify-center">
        <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="9"
            className="text-secondary"
          />
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="text-primary transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-extrabold text-foreground">
            {clamped}%
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Ready
          </span>
        </div>
      </div>
      <p className="text-center text-xs font-semibold text-foreground">
        {label ?? `You are ${clamped}% Job Ready`}
      </p>
    </div>
  );
}
