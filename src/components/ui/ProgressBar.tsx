import { motion } from 'framer-motion';
import { formatRupiah } from '../../lib/format.ts';

interface ProgressBarProps {
  value: number;
  max: number;
  mode?: 'budget' | 'goal' | 'challenge';
  customColor?: string;
  showLabel?: boolean;
  heightClass?: string;
  tooltipDetail?: string;
}

export function getBudgetStatusMeta(percent: number): {
  label: string;
  barClass: string;
  textClass: string;
} {
  if (percent > 100) {
    return {
      label: 'Melebihi Batas',
      barClass: 'bg-gradient-to-r from-rose-500 to-rose-600',
      textClass: 'text-rose-600 dark:text-rose-400',
    };
  }
  if (percent >= 80) {
    return {
      label: 'Mendekati Batas',
      barClass: 'bg-gradient-to-r from-amber-400 to-amber-500',
      textClass: 'text-amber-600 dark:text-amber-400',
    };
  }
  return {
    label: 'Aman',
    barClass: 'bg-gradient-to-r from-emerald-500 to-teal-500',
    textClass: 'text-emerald-600 dark:text-emerald-400',
  };
}

export function ProgressBar({
  value,
  max,
  mode = 'budget',
  customColor,
  showLabel = false,
  heightClass = 'h-2.5',
  tooltipDetail,
}: ProgressBarProps) {
  const percent = max > 0 ? Math.round((value / max) * 100) : 0;
  const clampedScale = Math.min(1, Math.max(0, percent / 100));
  const remaining = max - value;

  const statusMeta = getBudgetStatusMeta(percent);
  const barStyle =
    (mode === 'goal' || mode === 'challenge') && customColor
      ? { backgroundColor: customColor }
      : undefined;

  const barClassName =
    mode === 'challenge'
      ? customColor
        ? ''
        : percent >= 100
          ? 'bg-gradient-to-r from-amber-400 via-yellow-400 to-emerald-400'
          : 'bg-gradient-to-r from-amber-400 to-amber-500'
      : mode === 'goal'
        ? customColor
          ? ''
          : 'bg-gradient-to-r from-emerald-500 to-teal-500'
        : statusMeta.barClass;

  const computedTooltip =
    tooltipDetail ??
    (mode === 'budget'
      ? remaining >= 0
        ? `Sisa anggaran: ${formatRupiah(remaining)} (${percent}% terpakai)`
        : `Melebihi batas ${formatRupiah(Math.abs(remaining))} (${percent}%)`
      : mode === 'challenge'
        ? percent >= 100
          ? 'Tantangan selesai! Klaim hadiah poinmu.'
          : `Progres ${percent}% selesai`
        : remaining > 0
          ? `Kurang ${formatRupiah(remaining)} menuju target`
          : 'Target telah tercapai!');

  return (
    <div className="group relative w-full">
      <div
        className={`w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${heightClass}`}
      >
        <motion.div
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: clampedScale }}
          viewport={{ once: true, amount: 'some' }}
          animate={{ scaleX: clampedScale }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className={`${heightClass} origin-left rounded-full transition-colors duration-300 ${barClassName}`}
          style={barStyle}
        />
      </div>

      {/* Interactive hover tooltip */}
      <div className="pointer-events-none absolute -top-9 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 dark:bg-slate-700">
        {computedTooltip}
      </div>

      {showLabel && (
        <div className="mt-1.5 flex items-center justify-between text-xs">
          <span
            className={
              mode === 'budget'
                ? `font-medium ${statusMeta.textClass}`
                : mode === 'challenge'
                  ? percent >= 100
                    ? 'font-semibold text-amber-600 dark:text-amber-400'
                    : 'text-slate-600 dark:text-slate-400'
                  : 'text-slate-600 dark:text-slate-400'
            }
          >
            {mode === 'budget'
              ? statusMeta.label
              : percent >= 100
                ? mode === 'challenge'
                  ? 'Siap Diklaim'
                  : 'Target Tercapai'
                : 'Dalam Progres'}
          </span>
          <span className="font-mono font-medium tabular-nums text-slate-600 dark:text-slate-400">
            {percent}%
          </span>
        </div>
      )}
    </div>
  );
}
