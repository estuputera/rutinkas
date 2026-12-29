import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  HeartOff,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import {
  daysUntilDate,
  formatDateID,
  formatNumberInput,
  formatRupiah,
  parseRupiahInput,
} from '../../lib/format.ts';
import type { WishlistCoolingDays, WishlistItem } from '../../types/finance.ts';
import { ProgressBar } from '../ui/ProgressBar.tsx';

const COOLING_OPTIONS: Array<{ days: WishlistCoolingDays; label: string; hint: string }> = [
  { days: 7, label: '7 Hari', hint: 'Barang kecil / lifestyle' },
  { days: 14, label: '14 Hari', hint: 'Kebutuhan menengah' },
  { days: 30, label: '30 Hari', hint: 'Pembelian besar' },
];

export function WishlistCoolingSection() {
  const {
    state,
    addWishlistItem,
    decideWishlistItem,
    deleteWishlistItem,
    openTransactionModal,
  } = useFinance();

  const items = useMemo(
    () => state.introspection.wishlistItems ?? [],
    [state.introspection.wishlistItems],
  );
  const personalWallets = useMemo(
    () => state.wallets.filter((w) => w.workspace === 'pribadi'),
    [state.wallets],
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [coolingDays, setCoolingDays] = useState<WishlistCoolingDays>(14);
  const [walletId, setWalletId] = useState(personalWallets[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [statusTab, setStatusTab] = useState<'cooling' | 'history'>('cooling');

  const stats = useMemo(() => {
    const active = items.filter((w) => w.status === 'cooling');
    const cancelled = items.filter((w) => w.status === 'cancelled');
    const bought = items.filter((w) => w.status === 'bought');
    const savedTotal = cancelled.reduce((s, w) => s + w.estimatedPrice, 0);
    const activeTotal = active.reduce((s, w) => s + w.estimatedPrice, 0);
    return { active, cancelled, bought, savedTotal, activeTotal };
  }, [items]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseRupiahInput(priceInput);
    if (!title.trim() || price <= 0) return;
    addWishlistItem({
      title: title.trim(),
      estimatedPrice: price,
      coolingDays,
      walletId: walletId || undefined,
      note: note.trim() || undefined,
    });
    setTitle('');
    setPriceInput('');
    setNote('');
    setCoolingDays(14);
    setModalOpen(false);
  };

  const handleBuy = (item: WishlistItem) => {
    decideWishlistItem(item.id, 'bought');
    openTransactionModal({
      defaultTab: 'manual',
      defaultType: 'pengeluaran',
      defaultWorkspace: 'pribadi',
      defaultAmount: item.estimatedPrice,
      defaultWalletId: item.walletId ?? personalWallets[0]?.id,
      defaultNote: item.title,
    });
  };

  const visibleItems =
    statusTab === 'cooling'
      ? stats.active
      : [...stats.cancelled, ...stats.bought].sort((a, b) =>
          (b.decidedAt ?? b.createdAt).localeCompare(a.decidedAt ?? a.createdAt),
        );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Wishlist Cooling-Off (Anti Impulsif)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tunda keinginan selama 7, 14, atau 30 hari sebelum memutuskan membeli
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setWalletId(personalWallets[0]?.id ?? '');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Tahan Keinginan
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="bento-card flex items-center justify-between p-4">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Menunggu Keputusan</p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {stats.active.length} item
            </p>
          </div>
          <Clock className="h-5 w-5 text-amber-500" />
        </div>
        <div className="bento-card flex items-center justify-between p-4">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Nominal Tertahan</p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {formatRupiah(stats.activeTotal)}
            </p>
          </div>
          <ShoppingBag className="h-5 w-5 text-slate-400" />
        </div>
        <div className="bento-card flex items-center justify-between border-emerald-200/80 bg-emerald-50/60 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/25">
          <div>
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              Uang Terselamatkan
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatRupiah(stats.savedTotal)}
            </p>
          </div>
          <Sparkles className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setStatusTab('cooling')}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            statusTab === 'cooling'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          Masa Tunggu ({stats.active.length})
        </button>
        <button
          type="button"
          onClick={() => setStatusTab('history')}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            statusTab === 'history'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          Keputusan Selesai ({stats.cancelled.length + stats.bought.length})
        </button>
      </div>

      {visibleItems.length === 0 ? (
        <div className="bento-card border-dashed px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {statusTab === 'cooling'
              ? 'Belum ada barang dalam masa tunggu'
              : 'Belum ada riwayat keputusan wishlist'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {statusTab === 'cooling'
              ? 'Sebelum checkout barang yang belum mendesak, tahan dulu di sini agar keuangan tetap tenang.'
              : 'Barang yang kamu batalkan atau putuskan beli akan tercatat di sini.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleItems.map((item) => {
            const daysRemaining = daysUntilDate(item.unlockDate);
            const elapsed = Math.max(0, item.coolingDays - Math.max(0, daysRemaining));
            const isUnlocked = daysRemaining <= 0;

            return (
              <div key={item.id} className="bento-card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                          item.status === 'cancelled'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : item.status === 'bought'
                              ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              : isUnlocked
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {item.status === 'cancelled' ? (
                          <>
                            <HeartOff className="h-3 w-3" />
                            Batal Beli (Hemat!)
                          </>
                        ) : item.status === 'bought' ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Sudah Dibeli
                          </>
                        ) : isUnlocked ? (
                          <>
                            <Sparkles className="h-3 w-3" />
                            Masa Tunggu Selesai
                          </>
                        ) : (
                          <>
                            <Clock className="h-3 w-3" />
                            Sisa {daysRemaining} hari lagi
                          </>
                        )}
                      </span>
                      <h3 className="mt-2 truncate text-sm font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-800 dark:text-slate-100">
                        {formatRupiah(item.estimatedPrice)}
                      </p>
                      {item.note && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {item.note}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => deleteWishlistItem(item.id)}
                      className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/50"
                      aria-label={`Hapus ${item.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {item.status === 'cooling' && (
                    <div className="mt-3.5 space-y-1.5">
                      <ProgressBar
                        value={elapsed}
                        max={item.coolingDays}
                        mode="goal"
                        customColor={isUnlocked ? '#059669' : '#d97706'}
                        heightClass="h-2"
                      />
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span>Ditahan {formatDateID(item.createdAt)}</span>
                        <span>Keputusan {formatDateID(item.unlockDate)}</span>
                      </div>
                    </div>
                  )}
                </div>

                {item.status === 'cooling' ? (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => decideWishlistItem(item.id, 'cancelled')}
                      className="flex-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      Tidak Jadi Beli
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBuy(item)}
                      className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600"
                    >
                      Beli &amp; Catat
                    </button>
                  </div>
                ) : (
                  <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-400 dark:border-slate-800">
                    Diputuskan pada {formatDateID(item.decidedAt ?? item.createdAt)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah Wishlist */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-slate-200 bg-white p-5 pb-safe-lg shadow-2xl dark:border-slate-800 dark:bg-[#0b1120] sm:rounded-3xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Tahan Keinginan (Cooling-Off)
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Nama Barang / Keinginan
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Mis. Mechanical Keyboard baru"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  autoFocus
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Estimasi Harga (Rp)
                </label>
                <input
                  required
                  inputMode="numeric"
                  value={priceInput}
                  onChange={(e) => setPriceInput(formatNumberInput(e.target.value))}
                  placeholder="0"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-base font-bold tabular-nums text-slate-900 outline-none focus:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Durasi Masa Tunggu
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {COOLING_OPTIONS.map((opt) => (
                    <button
                      key={opt.days}
                      type="button"
                      onClick={() => setCoolingDays(opt.days)}
                      className={`rounded-xl border px-2.5 py-2 text-center transition-colors ${
                        coolingDays === opt.days
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <p className="text-xs font-bold">{opt.label}</p>
                      <p className="mt-0.5 text-[10px] opacity-75">{opt.hint}</p>
                    </button>
                  ))}
                </div>
              </div>
              {personalWallets.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Rencana Dompet (opsional)
                  </label>
                  <select
                    value={walletId}
                    onChange={(e) => setWalletId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">Pilih nanti</option>
                    {personalWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Alasan ingin beli (opsional)
                </label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Cek lagi nanti apakah benar-benar butuh"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Masukkan Masa Tunggu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
