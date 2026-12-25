import { motion } from 'framer-motion';

interface CircularProgressProps {
  value: number;
  max: number;
  color?: string;
  size?: number;
  strokeWidth?: number;
}

export function CircularProgress({
  value,
  max,
  color = '#059669',
  size = 64,
  strokeWidth = 6,
}: CircularProgressProps) {
  const rawPct = max > 0 ? (value / max) * 100 : 0;
  const pct = Math.round(rawPct);
  const clamped = Math.min(100, Math.max(0, rawPct));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-100 dark:text-slate-800"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute font-mono text-[11px] font-semibold tabular-nums text-slate-800 dark:text-slate-200">
        {pct}%
      </span>
    </div>
  );
}
