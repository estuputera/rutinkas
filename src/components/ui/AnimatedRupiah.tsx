import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useFinance } from '../../context/FinanceContext.tsx';
import { formatRupiah } from '../../lib/format.ts';

interface AnimatedRupiahProps {
  value: number;
  showSign?: boolean;
  className?: string;
}

export function AnimatedRupiah({ value, showSign = false, className = '' }: AnimatedRupiahProps) {
  const { hideBalances } = useFinance();
  const prefersReduced = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(value);
  const prevRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    if (hideBalances || prefersReduced || start === end) {
      setDisplayValue(end);
      prevRef.current = end;
      return;
    }

    const duration = 380;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // easeOutExpo snappy curve
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const current = Math.round(start + (end - start) * eased);
      setDisplayValue(current);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        prevRef.current = end;
      }
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      prevRef.current = end;
    };
  }, [value, prefersReduced, hideBalances]);

  return (
    <span
      className={`font-mono tabular-nums ${className}`}
      aria-label={hideBalances ? 'Nominal disembunyikan' : undefined}
    >
      {hideBalances ? 'Rp ••••••' : formatRupiah(displayValue, showSign)}
    </span>
  );
}
