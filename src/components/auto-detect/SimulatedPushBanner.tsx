import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, CheckCircle2, Clock, Loader2, Radar, X } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { formatRupiah } from '../../lib/format.ts';

export function SimulatedPushBanner() {
  const { simulatedBanner, dismissSimulatedBanner, setActiveTab } = useFinance();

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[80] flex justify-center px-3 sm:top-4 sm:px-6">
      <AnimatePresence>
        {simulatedBanner && (
          <motion.div
            key={simulatedBanner.id}
            initial={{ opacity: 0, y: -72, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -48, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="pointer-events-auto relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-2xl shadow-slate-900/20 backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/95 dark:shadow-black/55"
          >
            {/* Scanning shimmer bar */}
            {simulatedBanner.phase === 'scanning' && (
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '200%' }}
                transition={{ repeat: Infinity, duration: 1.05, ease: 'linear' }}
                className="pointer-events-none absolute inset-x-0 top-0 h-1 w-1/2 bg-gradient-to-r from-transparent via-indigo-500 to-transparent"
              />
            )}

            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${
                  simulatedBanner.phase === 'saved'
                    ? 'bg-emerald-600'
                    : simulatedBanner.phase === 'queued'
                      ? 'bg-amber-500'
                      : 'bg-indigo-600'
                }`}
              >
                {simulatedBanner.phase === 'scanning' ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : simulatedBanner.phase === 'saved' ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : simulatedBanner.phase === 'queued' ? (
                  <Clock className="h-5 w-5" />
                ) : (
                  <BellRing className="h-5 w-5" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {simulatedBanner.source} • sekarang
                  </p>
                  <button
                    type="button"
                    onClick={dismissSimulatedBanner}
                    className="rounded-lg p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                    aria-label="Tutup notifikasi"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="mt-0.5 line-clamp-2 text-xs font-medium text-slate-800 dark:text-slate-100">
                  {simulatedBanner.rawText}
                </p>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      simulatedBanner.phase === 'saved'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                        : simulatedBanner.phase === 'queued'
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                          : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                    }`}
                  >
                    {simulatedBanner.phase === 'scanning' ? (
                      <>
                        <Radar className="h-3 w-3 animate-pulse" />
                        <span>Membaca notifikasi...</span>
                      </>
                    ) : simulatedBanner.phase === 'saved' ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" />
                        <span>
                          Tercatat {simulatedBanner.parsed.type === 'pemasukan' ? '+' : '-'}
                          {formatRupiah(simulatedBanner.parsed.amount)}
                        </span>
                      </>
                    ) : simulatedBanner.phase === 'queued' ? (
                      <>
                        <Clock className="h-3 w-3" />
                        <span>Masuk antrean review</span>
                      </>
                    ) : (
                      <>
                        <Radar className="h-3 w-3" />
                        <span>
                          Terdeteksi otomatis ({formatRupiah(simulatedBanner.parsed.amount)})
                        </span>
                      </>
                    )}
                  </span>

                  {(simulatedBanner.phase === 'queued' || simulatedBanner.phase === 'saved') && (
                    <button
                      type="button"
                      onClick={() => {
                        dismissSimulatedBanner();
                        setActiveTab(simulatedBanner.phase === 'queued' ? 'deteksi' : 'transaksi');
                      }}
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                    >
                      {simulatedBanner.phase === 'queued' ? 'Review →' : 'Lihat →'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
