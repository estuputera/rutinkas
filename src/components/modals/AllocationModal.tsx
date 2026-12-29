import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Calculator, X } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { formatRupiah } from '../../lib/format.ts';

export function AllocationModal() {
  const {
    state,
    allocationSuggestion,
    dismissAllocationSuggestion,
    applyAllocationSuggestion,
  } = useFinance();

  const [targetWalletId, setTargetWalletId] = useState('');
  const [taxFundId, setTaxFundId] = useState('');
  const [equipFundId, setEquipFundId] = useState('');

  useEffect(() => {
    if (!allocationSuggestion) return;
    const savingsWork = state.wallets.find(
      (w) => w.workspace === 'pekerjaan' && w.kind === 'tabungan',
    );
    const otherWork = state.wallets.find(
      (w) => w.workspace === 'pekerjaan' && w.id !== allocationSuggestion.walletId,
    );
    setTargetWalletId(savingsWork?.id ?? otherWork?.id ?? '');

    const taxFund = state.sinkingFunds.find(
      (f) => f.name.toLowerCase().includes('pajak') || f.category.toLowerCase().includes('pajak'),
    );
    const equipFund = state.sinkingFunds.find(
      (f) =>
        f.name.toLowerCase().includes('laptop') ||
        f.name.toLowerCase().includes('alat') ||
        f.category.toLowerCase().includes('peralatan'),
    );
    setTaxFundId(taxFund?.id ?? '');
    setEquipFundId(equipFund?.id ?? '');
  }, [allocationSuggestion, state.wallets, state.sinkingFunds]);

  const totalSuggested = allocationSuggestion
    ? allocationSuggestion.taxAmount + allocationSuggestion.equipmentAmount
    : 0;

  return (
    <AnimatePresence>
      {allocationSuggestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="alloc-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={dismissAllocationSuggestion}
          />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            className="relative max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-indigo-200/80 bg-white p-6 pb-safe-lg shadow-2xl dark:border-indigo-900/60 dark:bg-[#0b1120] sm:rounded-3xl sm:pb-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <Calculator className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="alloc-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
                    Saran Alokasi Otomatis
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Dari pemasukan kerja {formatRupiah(allocationSuggestion.sourceAmount)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissAllocationSuggestion}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/60">
              {allocationSuggestion.taxPercent > 0 && (
                <div className="flex items-center justify-between px-4 py-3 text-sm">
                  <div>
                    <p className="font-medium text-slate-800 dark:text-slate-200">Dana Pajak / Cadangan</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{allocationSuggestion.taxPercent}%</p>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                    {formatRupiah(allocationSuggestion.taxAmount)}
                  </span>
                </div>
              )}
              {allocationSuggestion.equipmentPercent > 0 && (
                <div className="flex items-center justify-between px-4 py-3 text-sm">
                  <div>
                    <p className="font-medium text-slate-800 dark:text-slate-200">Modal / Peralatan</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{allocationSuggestion.equipmentPercent}%</p>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                    {formatRupiah(allocationSuggestion.equipmentAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between bg-white px-4 py-3 text-sm dark:bg-[#0b1120]">
                <p className="font-medium text-slate-700 dark:text-slate-300">Sisa Bersih Siap Pakai</p>
                <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatRupiah(allocationSuggestion.netUsable)}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Pindahkan total {formatRupiah(totalSuggested)} ke dompet
                </label>
                <select
                  value={targetWalletId}
                  onChange={(e) => setTargetWalletId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="">Jangan buat transfer dompet</option>
                  {state.wallets
                    .filter((w) => w.id !== allocationSuggestion.walletId)
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                </select>
              </div>

              {state.sinkingFunds.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {allocationSuggestion.taxPercent > 0 && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Target Pajak
                      </label>
                      <select
                        value={taxFundId}
                        onChange={(e) => setTaxFundId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="">Tidak dipilih</option>
                        {state.sinkingFunds.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {allocationSuggestion.equipmentPercent > 0 && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Target Alat
                      </label>
                      <select
                        value={equipFundId}
                        onChange={(e) => setEquipFundId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="">Tidak dipilih</option>
                        {state.sinkingFunds.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={dismissAllocationSuggestion}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                Nanti Saja
              </button>
              <button
                type="button"
                onClick={() =>
                  applyAllocationSuggestion(
                    targetWalletId,
                    taxFundId || undefined,
                    equipFundId || undefined,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <span>Terapkan Alokasi</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
