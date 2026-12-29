import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowRightLeft, X } from 'lucide-react';

export interface ReassignOption {
  id: string;
  label: string;
}

export interface ReassignUsageSummary {
  transactions: number;
  recurringRules: number;
  templates: number;
  sinkingFunds?: number;
  total: number;
}

interface ReassignDeleteModalProps {
  open: boolean;
  entityLabel: 'kategori' | 'dompet';
  itemName: string;
  usage: ReassignUsageSummary;
  options: ReassignOption[];
  note?: string;
  onCancel: () => void;
  onConfirm: (replacementId?: string) => void;
}

export function ReassignDeleteModal({
  open,
  entityLabel,
  itemName,
  usage,
  options,
  note,
  onCancel,
  onConfirm,
}: ReassignDeleteModalProps) {
  const [selectedId, setSelectedId] = useState('');

  useEffect(() => {
    if (open) {
      setSelectedId(options[0]?.id ?? '');
    }
  }, [open, options]);

  const needsReassign = usage.total > 0;
  const canConfirm = !needsReassign || Boolean(selectedId);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[75] flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reassign-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={onCancel}
          />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 pb-safe shadow-2xl dark:border-slate-800 dark:bg-[#0b1120] sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    needsReassign
                      ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                      : 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                  }`}
                >
                  {needsReassign ? (
                    <ArrowRightLeft className="h-5 w-5" />
                  ) : (
                    <AlertTriangle className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h3
                    id="reassign-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    {needsReassign
                      ? `Pindahkan & Hapus ${entityLabel === 'kategori' ? 'Kategori' : 'Dompet'}`
                      : `Hapus ${entityLabel === 'kategori' ? 'Kategori' : 'Dompet'}?`}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {needsReassign
                      ? `"${itemName}" masih digunakan. Pilih ${entityLabel} pengganti agar seluruh riwayat & jadwal tetap rapi.`
                      : `"${itemName}" belum dipakai di data mana pun dan akan dihapus permanen.`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCancel}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Tutup dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {needsReassign && (
              <div className="mt-4 space-y-3.5">
                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs dark:border-amber-900/60 dark:bg-amber-950/30 sm:grid-cols-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700/80 dark:text-amber-300/80">
                      Transaksi
                    </p>
                    <p className="font-mono text-sm font-bold text-amber-900 dark:text-amber-100">
                      {usage.transactions}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700/80 dark:text-amber-300/80">
                      Berulang
                    </p>
                    <p className="font-mono text-sm font-bold text-amber-900 dark:text-amber-100">
                      {usage.recurringRules}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700/80 dark:text-amber-300/80">
                      Template
                    </p>
                    <p className="font-mono text-sm font-bold text-amber-900 dark:text-amber-100">
                      {usage.templates}
                    </p>
                  </div>
                  {typeof usage.sinkingFunds === 'number' && usage.sinkingFunds > 0 && (
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700/80 dark:text-amber-300/80">
                        Target
                      </p>
                      <p className="font-mono text-sm font-bold text-amber-900 dark:text-amber-100">
                        {usage.sinkingFunds}
                      </p>
                    </div>
                  )}
                </div>

                {options.length > 0 ? (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Pindahkan semua data ke {entityLabel} pengganti
                    </label>
                    <select
                      value={selectedId}
                      onChange={(e) => setSelectedId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      {options.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                    Belum ada {entityLabel} pengganti yang tersedia. Buat {entityLabel} baru terlebih dahulu sebelum menghapus ini.
                  </p>
                )}

                {note && (
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {note}
                  </p>
                )}
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 sm:text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!canConfirm}
                onClick={() => onConfirm(needsReassign ? selectedId : undefined)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
              >
                {needsReassign ? 'Pindahkan & Hapus' : 'Hapus'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
