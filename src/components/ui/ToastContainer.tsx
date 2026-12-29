import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, Sparkles, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  return (
    <div
      className="no-print fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2 lg:bottom-7 lg:left-6 lg:translate-x-0 lg:items-start"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const Icon =
            toast.tone === 'error'
              ? AlertCircle
              : toast.tone === 'info'
                ? Info
                : toast.tone === 'reward'
                  ? Sparkles
                  : CheckCircle2;
          const colorClass =
            toast.tone === 'error'
              ? 'border-rose-200 bg-rose-50/95 text-rose-900 dark:border-rose-900 dark:bg-rose-950/90 dark:text-rose-100'
              : toast.tone === 'info'
                ? 'border-indigo-200 bg-indigo-50/95 text-indigo-900 dark:border-indigo-900 dark:bg-indigo-950/90 dark:text-indigo-100'
                : toast.tone === 'reward'
                  ? 'border-amber-300 bg-gradient-to-r from-amber-50/95 to-yellow-50/95 text-amber-950 dark:border-amber-700/80 dark:from-amber-950/95 dark:to-yellow-950/90 dark:text-amber-100'
                  : 'border-emerald-200 bg-emerald-50/95 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/90 dark:text-emerald-100';
          const iconClass =
            toast.tone === 'error'
              ? 'text-rose-600 dark:text-rose-400'
              : toast.tone === 'info'
                ? 'text-indigo-600 dark:text-indigo-400'
                : toast.tone === 'reward'
                  ? 'text-amber-500 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400';

          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: -24, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 460, damping: 30 }}
              className={`relative flex max-w-sm items-start gap-2.5 overflow-hidden rounded-2xl border px-4 py-3 text-sm font-medium shadow-xl backdrop-blur-md ${colorClass}`}
            >
              <motion.span
                initial={{ scale: 0.6, rotate: -12 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                className="mt-0.5 shrink-0"
              >
                <Icon className={`h-4 w-4 ${iconClass}`} />
              </motion.span>
              <span className="flex-1 leading-snug">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="rounded-md p-0.5 opacity-60 transition-opacity hover:opacity-100"
                aria-label="Tutup notifikasi"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <motion.div
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: 3.6, ease: 'linear' }}
                className={`absolute inset-x-0 bottom-0 h-0.5 origin-left opacity-45 ${
                  toast.tone === 'error'
                    ? 'bg-rose-500'
                    : toast.tone === 'info'
                      ? 'bg-indigo-500'
                      : toast.tone === 'reward'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                }`}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
