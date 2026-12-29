import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Flame,
  Leaf,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  computeExpenseBreakdown,
  computeMonthlySummary,
  computeSurvivalRunway,
} from '../../lib/calculations.ts';
import {
  formatMonthLabel,
  formatRupiah,
  formatRupiahCompact,
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from '../../lib/format.ts';
import type {
  BalanceSheetSnapshot,
  Category,
  Transaction,
  Wallet,
} from '../../types/finance.ts';

interface MoneyWrappedModalProps {
  transactions: Transaction[];
  wallets: Wallet[];
  categories: Category[];
  snapshots: BalanceSheetSnapshot[];
  currentStreak: number;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info' | 'reward') => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function MoneyWrappedModal({
  transactions,
  wallets,
  categories,
  snapshots,
  currentStreak,
  onClose,
  onNotify,
}: MoneyWrappedModalProps) {
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [slide, setSlide] = useState(0);
  const [copied, setCopied] = useState(false);

  const TOTAL_SLIDES = 5;

  const stats = useMemo(() => {
    const prevMonth = shiftMonthKey(monthKey, -1);
    const curr = computeMonthlySummary(transactions, wallets, monthKey, 'semua');
    const prev = computeMonthlySummary(transactions, wallets, prevMonth, 'semua');
    const breakdown = computeExpenseBreakdown(transactions, categories, monthKey, 'semua');
    const topCategory = breakdown[0];

    const monthTxs = transactions.filter(
      (tx) => tx.date.startsWith(monthKey) && tx.type !== 'transfer',
    );
    const biggestExpense = monthTxs
      .filter((tx) => tx.type === 'pengeluaran')
      .sort((a, b) => b.amount - a.amount)[0];

    const [y, m] = monthKey.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const todayISO = getTodayISO();
    const personalSpendDates = new Set(
      transactions
        .filter(
          (tx) =>
            tx.date.startsWith(monthKey) &&
            tx.type === 'pengeluaran' &&
            tx.workspace === 'pribadi',
        )
        .map((tx) => tx.date),
    );
    let noSpendDays = 0;
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${monthKey}-${String(d).padStart(2, '0')}`;
      if (iso > todayISO) break;
      if (!personalSpendDates.has(iso)) noSpendDays += 1;
    }

    const savingsRate =
      curr.monthlyIncome > 0
        ? Math.round((curr.netCashFlow / curr.monthlyIncome) * 100)
        : 0;

    const expenseDeltaPct =
      prev.monthlyExpense > 0
        ? Math.round(((curr.monthlyExpense - prev.monthlyExpense) / prev.monthlyExpense) * 100)
        : null;

    const runway = computeSurvivalRunway(wallets, transactions);
    const latestSnapshot = snapshots[snapshots.length - 1];
    const netWorthDisplay = latestSnapshot?.netWorth ?? curr.totalBalance;

    return {
      monthLabel: formatMonthLabel(monthKey),
      prevMonthLabel: formatMonthLabel(prevMonth),
      curr,
      prev,
      topCategory,
      biggestExpense,
      txCount: monthTxs.length,
      noSpendDays,
      savingsRate,
      expenseDeltaPct,
      runway,
      netWorthDisplay,
    };
  }, [monthKey, transactions, wallets, categories, snapshots]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1));
      else if (e.key === 'ArrowLeft') setSlide((s) => Math.max(0, s - 1));
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const summaryText = useMemo(() => {
    const lines = [
      `Money Wrapped ${stats.monthLabel} — SakuHarian`,
      `────────────────────`,
      `• Pemasukan: ${formatRupiah(stats.curr.monthlyIncome)}`,
      `• Pengeluaran: ${formatRupiah(stats.curr.monthlyExpense)}`,
      `• Arus Kas Bersih: ${formatRupiah(stats.curr.netCashFlow, true)}`,
      `• Rasio Hemat: ${stats.savingsRate}%`,
      ...(stats.topCategory
        ? [`• Kategori Terbesar: ${stats.topCategory.name} (${formatRupiah(stats.topCategory.value)} / ${stats.topCategory.percentage}%)`]
        : []),
      `• No-Spend Days Pribadi: ${stats.noSpendDays} hari`,
      `• Streak Pencatatan: ${currentStreak} hari`,
      ...(stats.expenseDeltaPct !== null
        ? [
            `• Pengeluaran vs ${stats.prevMonthLabel}: ${
              stats.expenseDeltaPct <= 0
                ? `${Math.abs(stats.expenseDeltaPct)}% lebih hemat`
                : `${stats.expenseDeltaPct}% lebih tinggi`
            }`,
          ]
        : []),
      `• Net Worth: ${formatRupiah(stats.netWorthDisplay)}`,
      ...(stats.runway.hasHistory && stats.runway.runwayDays !== null
        ? [`• Survival Runway: ${stats.runway.runwayDays} hari`]
        : []),
    ];
    return lines.join('\n');
  }, [stats, currentStreak]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      onNotify('Ringkasan Money Wrapped berhasil disalin.', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Gagal menyalin teks otomatis.', 'error');
    }
  };

  const handleExportPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onNotify('Browser tidak mendukung ekspor gambar Canvas.', 'error');
      return;
    }

    // Background rich dark-emerald gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 1080, 1350);
    bgGrad.addColorStop(0, '#022c22');
    bgGrad.addColorStop(0.5, '#0f172a');
    bgGrad.addColorStop(1, '#064e3b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1080, 1350);

    // Subtle decorative glow orbs
    const orb1 = ctx.createRadialGradient(880, 180, 20, 880, 180, 340);
    orb1.addColorStop(0, 'rgba(16, 185, 129, 0.35)');
    orb1.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, 1080, 1350);

    const orb2 = ctx.createRadialGradient(180, 1140, 20, 180, 1140, 380);
    orb2.addColorStop(0, 'rgba(52, 211, 153, 0.22)');
    orb2.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, 1080, 1350);

    // Brand Header
    ctx.fillStyle = '#6ee7b7';
    ctx.font = 'bold 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('SAKUHARIAN · MONEY WRAPPED', 84, 120);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 68px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(stats.monthLabel, 84, 205);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
    ctx.font = '30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Refleksi singkat perjalanan keuanganmu bulan ini', 84, 260);

    // Hero Net Cash Flow Card
    drawRoundedRect(ctx, 84, 320, 912, 250, 36);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.35)';
    ctx.stroke();

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('ARUS KAS BERSIH', 132, 392);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 66px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillText(formatRupiah(stats.curr.netCashFlow, true), 132, 476);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      `Masuk ${formatRupiahCompact(stats.curr.monthlyIncome)}   ·   Keluar ${formatRupiahCompact(stats.curr.monthlyExpense)}   ·   Hemat ${stats.savingsRate}%`,
      132,
      532,
    );

    // 2x2 Stat Grid
    const cards = [
      {
        label: 'KATEGORI TERBESAR',
        value: stats.topCategory ? stats.topCategory.name : '-',
        sub: stats.topCategory
          ? `${formatRupiahCompact(stats.topCategory.value)} (${stats.topCategory.percentage}%)`
          : 'Belum ada pengeluaran',
      },
      {
        label: 'NO-SPEND DAYS',
        value: `${stats.noSpendDays} hari`,
        sub: `Streak aktif: ${currentStreak} hari`,
      },
      {
        label: `VS ${stats.prevMonthLabel.toUpperCase()}`,
        value:
          stats.expenseDeltaPct === null
            ? 'Bulan Baru'
            : stats.expenseDeltaPct <= 0
              ? `${Math.abs(stats.expenseDeltaPct)}% Hemat`
              : `+${stats.expenseDeltaPct}%`,
        sub:
          stats.expenseDeltaPct === null
            ? 'Belum ada pembanding'
            : stats.expenseDeltaPct <= 0
              ? 'Pengeluaran berhasil ditekan'
              : 'Yuk evaluasi kategori terbesar',
      },
      {
        label: 'NET WORTH & RUNWAY',
        value: formatRupiahCompact(stats.netWorthDisplay),
        sub:
          stats.runway.hasHistory && stats.runway.runwayDays !== null
            ? `Runway ≈ ${stats.runway.runwayDays} hari`
            : 'Catat rutin untuk runway',
      },
    ];

    cards.forEach((card, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = 84 + col * (440 + 32);
      const cy = 620 + row * (240 + 32);
      drawRoundedRect(ctx, cx, cy, 440, 240, 32);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 21px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(card.label, cx + 36, cy + 64);

      ctx.fillStyle = '#ecfdf5';
      ctx.font = 'bold 42px "Plus Jakarta Sans", system-ui, sans-serif';
      const valText = card.value.length > 16 ? `${card.value.slice(0, 15)}…` : card.value;
      ctx.fillText(valText, cx + 36, cy + 136);

      ctx.fillStyle = '#a7f3d0';
      ctx.font = '24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(card.sub, cx + 36, cy + 190);
    });

    // Footer
    ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
    ctx.font = '26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Terus konsisten langkah demi langkah · SakuHarian', 84, 1255);

    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `money-wrapped-${monthKey}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onNotify('Kartu Money Wrapped PNG berhasil diunduh.', 'reward');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Monthly Money Wrapped"
    >
      <div className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-emerald-900/50 bg-[#061814] text-white shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="inline-flex items-center gap-1 rounded-xl bg-white/10 p-1">
            <button
              type="button"
              onClick={() => {
                setMonthKey((m) => shiftMonthKey(m, -1));
                setSlide(0);
              }}
              className="rounded-lg p-1 text-emerald-100 hover:bg-white/15"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[116px] text-center text-xs font-semibold text-white">
              {stats.monthLabel}
            </span>
            <button
              type="button"
              onClick={() => {
                setMonthKey((m) => shiftMonthKey(m, 1));
                setSlide(0);
              }}
              className="rounded-lg p-1 text-emerald-100 hover:bg-white/15"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Tutup Money Wrapped"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Slide Progress Dots */}
        <div className="flex gap-1.5 px-5 pt-4">
          {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSlide(idx)}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                idx === slide ? 'bg-emerald-400' : idx < slide ? 'bg-emerald-700' : 'bg-white/15'
              }`}
              aria-label={`Slide ${idx + 1}`}
            />
          ))}
        </div>

        {/* Slide Body */}
        <div className="relative flex-1 overflow-y-auto overscroll-contain px-6 py-7">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${monthKey}-${slide}`}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.22 }}
              className="min-h-[290px] flex flex-col justify-center"
            >
              {slide === 0 && (
                <div className="space-y-5 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
                      Money Wrapped · {stats.monthLabel}
                    </p>
                    <h3 className="mt-2 font-mono text-4xl font-bold tracking-tight text-white">
                      {formatRupiah(stats.curr.netCashFlow, true)}
                    </h3>
                    <p className="mt-1 text-xs text-slate-300">Arus kas bersih bulan ini</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
                    <div className="rounded-2xl bg-white/8 p-3">
                      <p className="text-[10px] text-slate-400">Masuk</p>
                      <p className="mt-1 font-mono font-bold text-emerald-300">
                        {formatRupiahCompact(stats.curr.monthlyIncome)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white/8 p-3">
                      <p className="text-[10px] text-slate-400">Keluar</p>
                      <p className="mt-1 font-mono font-bold text-rose-300">
                        {formatRupiahCompact(stats.curr.monthlyExpense)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white/8 p-3">
                      <p className="text-[10px] text-slate-400">Hemat</p>
                      <p className="mt-1 font-mono font-bold text-white">
                        {stats.savingsRate}%
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {slide === 1 && (
                <div className="space-y-5 text-center">
                  <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
                    Kategori Pengeluaran Terbesar
                  </p>
                  {stats.topCategory ? (
                    <>
                      <h3 className="text-3xl font-bold text-white">{stats.topCategory.name}</h3>
                      <p className="font-mono text-2xl font-bold text-emerald-300">
                        {formatRupiah(stats.topCategory.value)}
                      </p>
                      <p className="text-xs text-slate-300">
                        Menyumbang <strong>{stats.topCategory.percentage}%</strong> dari seluruh pengeluaran bulan ini.
                      </p>
                    </>
                  ) : (
                    <h3 className="text-xl font-semibold text-slate-200">
                      Belum ada pengeluaran tercatat bulan ini
                    </h3>
                  )}
                  {stats.biggestExpense && (
                    <div className="mx-auto max-w-sm rounded-2xl border border-white/10 bg-white/8 p-3.5 text-left text-xs">
                      <p className="text-[10px] uppercase tracking-wide text-slate-400">
                        Transaksi Tunggal Terbesar
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-white">
                          {stats.biggestExpense.note || 'Pengeluaran'}
                        </span>
                        <span className="shrink-0 font-mono font-bold text-rose-300">
                          {formatRupiah(stats.biggestExpense.amount)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {slide === 2 && (
                <div className="space-y-5 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
                    <Leaf className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
                      Disiplin Harian
                    </p>
                    <h3 className="mt-2 font-mono text-5xl font-bold text-white">
                      {stats.noSpendDays}
                    </h3>
                    <p className="mt-1 text-sm font-medium text-emerald-200">
                      No-Spend Days Pribadi
                    </p>
                  </div>
                  <div className="flex justify-center gap-3 pt-1 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2">
                      <Flame className="h-4 w-4 text-amber-300" />
                      Streak {currentStreak} hari
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2">
                      {stats.txCount} transaksi dicatat
                    </span>
                  </div>
                </div>
              )}

              {slide === 3 && (
                <div className="space-y-5 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
                    {stats.expenseDeltaPct !== null && stats.expenseDeltaPct <= 0 ? (
                      <TrendingDown className="h-6 w-6" />
                    ) : (
                      <TrendingUp className="h-6 w-6" />
                    )}
                  </div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
                    Dibanding {stats.prevMonthLabel}
                  </p>
                  {stats.expenseDeltaPct === null ? (
                    <p className="text-lg font-semibold text-white">
                      Belum ada data bulan sebelumnya untuk dibandingkan.
                    </p>
                  ) : (
                    <>
                      <h3 className="font-mono text-4xl font-bold text-white">
                        {stats.expenseDeltaPct <= 0
                          ? `-${Math.abs(stats.expenseDeltaPct)}%`
                          : `+${stats.expenseDeltaPct}%`}
                      </h3>
                      <p className="mx-auto max-w-xs text-xs leading-relaxed text-slate-300">
                        {stats.expenseDeltaPct <= 0
                          ? `Mantap! Pengeluaranmu lebih hemat ${Math.abs(stats.expenseDeltaPct)}% dibanding bulan lalu.`
                          : `Pengeluaran naik ${stats.expenseDeltaPct}% dari bulan lalu. Yuk cek kembali kategori terbesar sebagai bahan evaluasi santai.`}
                      </p>
                    </>
                  )}
                  <div className="mx-auto grid max-w-xs grid-cols-2 gap-2 text-xs">
                    <div className="rounded-2xl bg-white/8 p-3">
                      <p className="text-[10px] text-slate-400">{stats.prevMonthLabel}</p>
                      <p className="mt-1 font-mono font-semibold text-slate-200">
                        {formatRupiahCompact(stats.prev.monthlyExpense)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white/8 p-3">
                      <p className="text-[10px] text-slate-400">{stats.monthLabel}</p>
                      <p className="mt-1 font-mono font-semibold text-emerald-300">
                        {formatRupiahCompact(stats.curr.monthlyExpense)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {slide === 4 && (
                <div className="space-y-5 text-center">
                  <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
                    Kekayaan &amp; Daya Tahan
                  </p>
                  <div>
                    <p className="text-xs text-slate-400">Net Worth Terakhir</p>
                    <h3 className="mt-1 font-mono text-4xl font-bold text-white">
                      {formatRupiah(stats.netWorthDisplay)}
                    </h3>
                  </div>
                  <div className="mx-auto max-w-xs rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                    <p className="text-[11px] text-emerald-200">Survival Runway Pribadi</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-emerald-300">
                      {stats.runway.hasHistory && stats.runway.runwayDays !== null
                        ? `${stats.runway.runwayDays} hari`
                        : '—'}
                    </p>
                  </div>
                  <p className="mx-auto max-w-xs text-xs leading-relaxed text-slate-300">
                    Setiap catatan kecil membangun kejelasan besar. Sampai jumpa di evaluasi bulan berikutnya!
                  </p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Navigation + Export Actions */}
        <div className="space-y-3 border-t border-white/10 bg-black/25 px-4 py-3.5 pb-safe-lg sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={slide === 0}
              onClick={() => setSlide((s) => Math.max(0, s - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Sebelumnya
            </button>
            <span className="font-mono text-[11px] text-slate-400">
              {slide + 1} / {TOTAL_SLIDES}
            </span>
            <button
              type="button"
              disabled={slide === TOTAL_SLIDES - 1}
              onClick={() => setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-35"
            >
              Lanjut
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Tersalin' : 'Salin Teks'}
            </button>
            <button
              type="button"
              onClick={handleExportPng}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
