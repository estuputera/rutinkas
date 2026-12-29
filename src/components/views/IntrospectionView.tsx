import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarClock,
  Check,
  Calculator,
  Compass,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet as WalletIcon,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinance } from '../../context/FinanceContext.tsx';
import { computeMonthlySummary, computeWalletBalances } from '../../lib/calculations.ts';
import {
  formatMonthLabel,
  formatNumberInput,
  formatRupiah,
  formatRupiahCompact,
  getCurrentMonthKey,
  parseRupiahInput,
} from '../../lib/format.ts';
import type { AgeHorizonProfile, AuditChecklistState } from '../../types/finance.ts';
import { MoneyWrappedModal } from '../introspection/MoneyWrappedModal.tsx';
import { AnimatedRupiah } from '../ui/AnimatedRupiah.tsx';

function getDaysUntilCutOff(cutOffDay: number): number {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const safeDay = Math.min(28, Math.max(1, cutOffDay));
  let target = new Date(y, m, safeDay);
  const today = new Date(y, m, now.getDate());
  if (target < today) {
    target = new Date(y, m + 1, safeDay);
  }
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

const AUDIT_ITEMS: Array<{
  key: keyof AuditChecklistState;
  title: string;
  desc: string;
}> = [
  {
    key: 'bebasTawaranPalsu',
    title: 'Bebas dari tawaran tidak masuk akal',
    desc: 'Hindari money game, robot trading ilegal, atau janji profit tetap tinggi tanpa risiko.',
  },
  {
    key: 'cekBiayaPengelolaan',
    title: 'Sudah cek biaya pengelolaan (management fee)',
    desc: 'Periksa prospektus produk (misal: reksa dana) agar biaya tidak menggerus hasil jangka panjang.',
  },
  {
    key: 'lunasiUtangKonsumtif',
    title: 'Utang Konsumtif (Prinsip 3L / Leverage)',
    desc: 'Prioritaskan melunasi utang konsumtif berbunga tinggi dulu sebelum menambah risiko investasi.',
  },
  {
    key: 'kartuKreditLunas',
    title: 'Kartu Kredit diperlakukan seperti kartu debit',
    desc: 'Selalu bayar penuh setiap jatuh tempo agar bebas bunga dan tetap menikmati poin reward.',
  },
];

const HORIZON_META: Record<
  AgeHorizonProfile,
  { label: string; range: string; guidance: string; color: string }
> = {
  panjang: {
    label: 'Horizon Panjang (10+ tahun)',
    range: 'Usia muda / dana pensiun panjang',
    guidance:
      'Waktu pemulihan sangat panjang sehingga lebih fleksibel menempatkan porsi besar pada aset bertumbuh seperti indeks saham atau sebagian kecil kripto.',
    color: 'text-emerald-600 dark:text-emerald-400',
  },
  menengah: {
    label: 'Horizon Menengah (3–10 tahun)',
    range: 'Dana pendidikan / DP rumah menengah',
    guidance:
      'Seimbangkan antara pertumbuhan dan stabilitas lewat kombinasi reksa dana indeks, obligasi negara, dan pasar uang.',
    color: 'text-indigo-600 dark:text-indigo-400',
  },
  pendek: {
    label: 'Horizon Pendek (< 3 tahun)',
    range: 'Dana darurat / kebutuhan dekat',
    guidance:
      'Utamakan keamanan dan likuiditas (kas, deposito, reksa dana pasar uang). Hindari instrumen yang fluktuatif.',
    color: 'text-amber-600 dark:text-amber-400',
  },
};

export function IntrospectionView() {
  const {
    state,
    theme,
    updateIntrospection,
    toggleAuditChecklist,
    saveBalanceSheetSnapshot,
    deleteBalanceSheetSnapshot,
    currentStreak,
    notify,
  } = useFinance();

  const intro = state.introspection;
  const currentMonth = getCurrentMonthKey();
  const [wrappedOpen, setWrappedOpen] = useState(false);

  const walletBalances = useMemo(
    () => computeWalletBalances(state.wallets, state.transactions),
    [state.wallets, state.transactions],
  );
  const totalWalletCash = useMemo(
    () => Array.from(walletBalances.values()).reduce((sum, v) => sum + v, 0),
    [walletBalances],
  );

  const monthSummary = useMemo(
    () => computeMonthlySummary(state.transactions, state.wallets, currentMonth, 'semua'),
    [state.transactions, state.wallets, currentMonth],
  );

  const latestSnapshot = intro.snapshots[intro.snapshots.length - 1];
  const prevSnapshot = intro.snapshots.length >= 2 ? intro.snapshots[intro.snapshots.length - 2] : undefined;
  const daysToCutOff = getDaysUntilCutOff(intro.cutOffDay);

  // Form snapshot bulanan
  const [snapMonth, setSnapMonth] = useState(currentMonth);
  const [kasInput, setKasInput] = useState(
    formatNumberInput(latestSnapshot?.assets.kasRekening ?? totalWalletCash),
  );
  const [sahamInput, setSahamInput] = useState(
    formatNumberInput(latestSnapshot?.assets.sahamIndeks ?? 0),
  );
  const [reksaInput, setReksaInput] = useState(
    formatNumberInput(latestSnapshot?.assets.reksaDana ?? 0),
  );
  const [kriptoInput, setKriptoInput] = useState(
    formatNumberInput(latestSnapshot?.assets.kripto ?? 0),
  );
  const [propertiInput, setPropertiInput] = useState(
    formatNumberInput(latestSnapshot?.assets.properti ?? 0),
  );
  const [lainnyaInput, setLainnyaInput] = useState(
    formatNumberInput(latestSnapshot?.assets.lainnya ?? 0),
  );
  const [liabInput, setLiabInput] = useState(
    formatNumberInput(latestSnapshot?.liabilities ?? 0),
  );
  const [causeNote, setCauseNote] = useState('');
  const [nextMonthFocus, setNextMonthFocus] = useState('');
  const [showSnapshotForm, setShowSnapshotForm] = useState(false);

  // Spending Cap perhitungan real-time (bisa dikaitkan ke dompet khusus atau seluruh pengeluaran pribadi)
  const spentForCap = useMemo(() => {
    const txs = state.transactions.filter(
      (tx) =>
        tx.type === 'pengeluaran' &&
        tx.date.startsWith(currentMonth) &&
        (intro.spendingCapWalletId
          ? tx.walletId === intro.spendingCapWalletId
          : tx.workspace === 'pribadi'),
    );
    return txs.reduce((sum, tx) => sum + tx.amount, 0);
  }, [state.transactions, currentMonth, intro.spendingCapWalletId]);

  const capAmount = Math.max(1, intro.spendingCapAmount);
  const capPct = Math.round((spentForCap / capAmount) * 100);
  const surplusToInvest = Math.max(0, monthSummary.monthlyIncome - intro.spendingCapAmount);

  // Chart tren Net Worth
  const netWorthChartData = useMemo(
    () =>
      intro.snapshots.map((s) => ({
        label: formatMonthLabel(s.monthKey).split(' ')[0],
        netWorth: s.netWorth,
        aset:
          s.assets.kasRekening +
          s.assets.sahamIndeks +
          s.assets.reksaDana +
          s.assets.kripto +
          s.assets.properti +
          s.assets.lainnya,
      })),
    [intro.snapshots],
  );

  const liveDraftTotalAssets =
    parseRupiahInput(kasInput) +
    parseRupiahInput(sahamInput) +
    parseRupiahInput(reksaInput) +
    parseRupiahInput(kriptoInput) +
    parseRupiahInput(propertiInput) +
    parseRupiahInput(lainnyaInput);
  const liveDraftNetWorth = liveDraftTotalAssets - parseRupiahInput(liabInput);

  const latestTotalAssets = latestSnapshot
    ? latestSnapshot.assets.kasRekening +
      latestSnapshot.assets.sahamIndeks +
      latestSnapshot.assets.reksaDana +
      latestSnapshot.assets.kripto +
      latestSnapshot.assets.properti +
      latestSnapshot.assets.lainnya
    : totalWalletCash;
  const latestLiabilities = latestSnapshot?.liabilities ?? 0;
  const currentNetWorth = latestSnapshot?.netWorth ?? totalWalletCash;
  const netWorthDelta = prevSnapshot ? currentNetWorth - prevSnapshot.netWorth : 0;

  // Rent vs Buy Unrecoverable Cost calculator
  const rentMonthlyUnrecoverable = intro.rentVsBuy.monthlyRent;
  const buyMonthlyInterest = Math.round(
    (intro.rentVsBuy.homePrice * (intro.rentVsBuy.annualMortgageRatePct / 100)) / 12,
  );
  const buyMonthlyTaxMaint = Math.round(
    (intro.rentVsBuy.homePrice * (intro.rentVsBuy.annualTaxAndMaintenancePct / 100)) / 12,
  );
  const buyMonthlyUnrecoverable = buyMonthlyInterest + buyMonthlyTaxMaint;
  const rentCheaperBy = buyMonthlyUnrecoverable - rentMonthlyUnrecoverable;

  const checkedCount = Object.values(intro.checklist).filter(Boolean).length;
  const isDark = theme === 'dark';

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    saveBalanceSheetSnapshot({
      monthKey: snapMonth,
      assets: {
        kasRekening: parseRupiahInput(kasInput),
        sahamIndeks: parseRupiahInput(sahamInput),
        reksaDana: parseRupiahInput(reksaInput),
        kripto: parseRupiahInput(kriptoInput),
        properti: parseRupiahInput(propertiInput),
        lainnya: parseRupiahInput(lainnyaInput),
      },
      liabilities: parseRupiahInput(liabInput),
      causeNote,
      nextMonthFocus,
    });
    setCauseNote('');
    setNextMonthFocus('');
    setShowSnapshotForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Hero Summary: Net Worth + Cut-Off Countdown */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-emerald-950 to-indigo-950 p-6 text-white shadow-lg shadow-slate-900/15 sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-indigo-400/25 blur-3xl" />

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold backdrop-blur-xs">
              <Compass className="h-3.5 w-3.5 text-emerald-300" />
              <span>Framework “Cara Ngatur Duit Tanpa Ribet”</span>
            </div>
            <p className="text-xs text-slate-300">Kekayaan Bersih Saat Ini (Net Worth)</p>
            <p className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
              <AnimatedRupiah value={currentNetWorth} />
            </p>
            {prevSnapshot && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>
                  {netWorthDelta >= 0 ? '+' : ''}
                  {formatRupiah(netWorthDelta)} dibanding bulan lalu
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-col items-start gap-2 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-xs sm:items-end">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <CalendarClock className="h-4 w-4" />
              <span>
                {daysToCutOff === 0
                  ? 'Hari ini jadwal evaluasi!'
                  : `${daysToCutOff} hari menuju cut-off`}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-200">
              <span>Cut-off rutin tanggal</span>
              <input
                type="number"
                min={1}
                max={28}
                value={intro.cutOffDay}
                onChange={(e) => {
                  const v = Math.min(28, Math.max(1, Number(e.target.value) || 25));
                  updateIntrospection({ cutOffDay: v });
                }}
                className="w-12 rounded-lg border border-white/25 bg-white/10 px-2 py-1 text-center font-mono text-xs font-bold tabular-nums text-white outline-none"
              />
            </div>
            <div className="mt-1 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setWrappedOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-white/20"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Money Wrapped
              </button>
              <button
                type="button"
                onClick={() => {
                  setKasInput(formatNumberInput(totalWalletCash));
                  setShowSnapshotForm((v) => !v);
                }}
                className="rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400"
              >
                {showSnapshotForm ? 'Tutup Form Snapshot' : 'Catat Snapshot Bulanan'}
              </button>
            </div>
          </div>
        </div>

        {/* Mini Asset vs Liability Breakdown */}
        <div className="relative mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Total Aset', value: latestTotalAssets, tone: 'text-white' },
            { label: 'Liabilitas / Utang', value: latestLiabilities, tone: 'text-rose-300' },
            { label: 'Spending Cap', value: intro.spendingCapAmount, tone: 'text-amber-300' },
            { label: 'Checklist Audit', value: `${checkedCount}/4 Aman`, tone: 'text-emerald-300', isText: true },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-white/10 bg-white/8 px-3.5 py-2.5 backdrop-blur-xs"
            >
              <p className="text-[10px] uppercase tracking-wide text-slate-300">{stat.label}</p>
              <p className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${stat.tone}`}>
                {stat.isText ? stat.value : formatRupiahCompact(Number(stat.value))}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Form Snapshot Bulanan + Jurnal Introspeksi */}
      <AnimatePresence>
        {showSnapshotForm && (
          <motion.form
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={handleSaveSnapshot}
            className="bento-card space-y-4 border-emerald-200/80 p-5 dark:border-emerald-900/60 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Catat Snapshot Balance Sheet &amp; Jurnal
              </h3>
              <span className="font-mono text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                Estimasi Net Worth: {formatRupiah(liveDraftNetWorth)}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Bulan Snapshot
                </label>
                <input
                  type="month"
                  value={snapMonth}
                  onChange={(e) => setSnapMonth(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Kas / Rekening (Rp)
                </label>
                <input
                  inputMode="numeric"
                  value={kasInput}
                  onChange={(e) => setKasInput(formatNumberInput(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Saham / Indeks (Rp)
                </label>
                <input
                  inputMode="numeric"
                  value={sahamInput}
                  onChange={(e) => setSahamInput(formatNumberInput(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Reksa Dana (Rp)
                </label>
                <input
                  inputMode="numeric"
                  value={reksaInput}
                  onChange={(e) => setReksaInput(formatNumberInput(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Kripto (Rp)
                </label>
                <input
                  inputMode="numeric"
                  value={kriptoInput}
                  onChange={(e) => setKriptoInput(formatNumberInput(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Properti (Rp)
                </label>
                <input
                  inputMode="numeric"
                  value={propertiInput}
                  onChange={(e) => setPropertiInput(formatNumberInput(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Aset Lainnya (Rp)
                </label>
                <input
                  inputMode="numeric"
                  value={lainnyaInput}
                  onChange={(e) => setLainnyaInput(formatNumberInput(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-rose-600 dark:text-rose-400">
                  Total Liabilitas / Utang (Rp)
                </label>
                <input
                  inputMode="numeric"
                  value={liabInput}
                  onChange={(e) => setLiabInput(formatNumberInput(e.target.value))}
                  className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 font-mono text-xs tabular-nums dark:border-rose-900 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Apa penyebab utama Net Worth bulan ini naik/turun?
                </label>
                <textarea
                  rows={2}
                  value={causeNote}
                  onChange={(e) => setCauseNote(e.target.value)}
                  placeholder="Contoh: Pembayaran klien tepat waktu & tidak ada belanja impulsif..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Apa 1 hal yang ingin diperbaiki bulan depan?
                </label>
                <textarea
                  rows={2}
                  value={nextMonthFocus}
                  onChange={(e) => setNextMonthFocus(e.target.value)}
                  placeholder="Contoh: Konsisten setor investasi otomatis setiap tanggal 26..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSnapshotForm(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Simpan Snapshot (+25 Poin)
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Pilar 1 & 2: Grafik Net Worth + Spending Cap */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Grafik Tren Net Worth */}
        <div className="bento-card p-5 sm:p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                1. Tren Net Worth (Balance Sheet)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total Aset dikurangi Liabilitas setiap bulan
              </p>
            </div>
          </div>

          {netWorthChartData.length === 0 ? (
            <div className="flex h-56 items-center justify-center rounded-2xl border border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-800">
              Belum ada snapshot. Klik “Catat Snapshot Bulanan” untuk memulai.
            </div>
          ) : (
            <div className="h-58 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={netWorthChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="nwGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? '#1e293b' : '#f1f5f9'} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: isDark ? '#94a3b8' : '#64748b', fontSize: 12 }} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: isDark ? '#94a3b8' : '#64748b', fontSize: 11 }}
                    tickFormatter={(v) => formatRupiahCompact(Number(v)).replace('Rp ', '')}
                  />
                  <Tooltip
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                    contentStyle={{
                      backgroundColor: isDark ? '#0f172a' : '#fff',
                      borderColor: isDark ? '#334155' : '#e2e8f0',
                      borderRadius: '14px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="netWorth"
                    name="Net Worth"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fill="url(#nwGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Riwayat Jurnal Introspeksi Bulanan */}
          <div className="mt-5 space-y-2.5">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Jurnal Introspeksi Bulanan ({intro.snapshots.length})
            </p>
            {[...intro.snapshots].reverse().map((snap) => (
              <div
                key={snap.id}
                className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatMonthLabel(snap.monthKey)}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatRupiah(snap.netWorth)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteBalanceSheetSnapshot(snap.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/60"
                      aria-label="Hapus snapshot"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {snap.causeNote && (
                  <p className="mt-1.5 text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">Penyebab:</span>{' '}
                    {snap.causeNote}
                  </p>
                )}
                {snap.nextMonthFocus && (
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">Fokus bulan depan:</span>{' '}
                    {snap.nextMonthFocus}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Pilar 2: Spending Cap */}
        <div className="bento-card flex flex-col justify-between gap-4 p-5 sm:p-6 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  2. Spending Cap (Bukan 50/30/20)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tetapkan satu batas nominal tetap untuk pengeluaran bulanan.
                </p>
              </div>
              <WalletIcon className="h-5 w-5 shrink-0 text-emerald-500" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Batas Tetap / Bulan (Rp)
                </label>
                <input
                  inputMode="numeric"
                  value={formatNumberInput(intro.spendingCapAmount)}
                  onChange={(e) =>
                    updateIntrospection({
                      spendingCapAmount: Math.max(0, parseRupiahInput(e.target.value)),
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Dompet Pengeluaran Khusus
                </label>
                <select
                  value={intro.spendingCapWalletId ?? ''}
                  onChange={(e) =>
                    updateIntrospection({ spendingCapWalletId: e.target.value || undefined })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="">Semua Pengeluaran Pribadi</option>
                  {state.wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Real-time Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Terpakai bulan ini
                </span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    capPct >= 100
                      ? 'text-rose-600 dark:text-rose-400'
                      : capPct >= 80
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {formatRupiah(spentForCap)} ({capPct}%)
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: Math.min(1, spentForCap / capAmount) }}
                  transition={{ type: 'spring', stiffness: 200, damping: 28 }}
                  style={{ transformOrigin: 'left' }}
                  className={`h-full w-full rounded-full ${
                    capPct >= 100
                      ? 'bg-rose-500'
                      : capPct >= 80
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                />
              </div>
            </div>

            {/* Surplus Siap Investasi */}
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/35">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Surplus Siap Investasi</span>
              </div>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
                {formatRupiah(surplusToInvest)}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-emerald-800/90 dark:text-emerald-200/90">
                Jaga Spending Cap tetap sama agar kenaikan penghasilan otomatis jadi investasi.
              </p>
            </div>
          </div>

          <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 dark:bg-slate-900/70 dark:text-slate-400">
            Catatan positif: Pengeluaran hobi atau keinginan pribadi <strong>tetap boleh</strong>{' '}
            tanpa rasa bersalah selama masih berada di dalam Spending Cap.
          </p>
        </div>
      </section>

      {/* Pilar 3 & 4: Otomasi Investasi + Audit Risiko */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Pilar 3: Otomasi Investasi & Profil Usia */}
        <div className="bento-card space-y-4 p-5 sm:p-6 lg:col-span-5">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              3. Otomasi Investasi &amp; Horizon Waktu
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Utamakan <em>Time in the Market</em> dibanding menebak waktu terbaik pasar.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Setor Rutin / Bulan (Rp)
              </label>
              <input
                inputMode="numeric"
                value={formatNumberInput(intro.autoInvestMonthlyAmount)}
                onChange={(e) =>
                  updateIntrospection({
                    autoInvestMonthlyAmount: Math.max(0, parseRupiahInput(e.target.value)),
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Tanggal
              </label>
              <input
                type="number"
                min={1}
                max={28}
                value={intro.autoInvestDay}
                onChange={(e) =>
                  updateIntrospection({
                    autoInvestDay: Math.min(28, Math.max(1, Number(e.target.value) || 26)),
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Profil Usia / Horizon */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Profil Horizon Waktu / Usia
            </label>
            <select
              value={intro.horizonProfile}
              onChange={(e) =>
                updateIntrospection({ horizonProfile: e.target.value as AgeHorizonProfile })
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {(Object.keys(HORIZON_META) as AgeHorizonProfile[]).map((k) => (
                <option key={k} value={k}>
                  {HORIZON_META[k].label} — {HORIZON_META[k].range}
                </option>
              ))}
            </select>
            <p className={`mt-2 text-xs leading-relaxed ${HORIZON_META[intro.horizonProfile].color}`}>
              {HORIZON_META[intro.horizonProfile].guidance}
            </p>
          </div>

          {/* Monthly Discipline Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !intro.investedThisMonth;
              updateIntrospection({ investedThisMonth: next });
              if (next) notify('Hebat! Konsistensi setor rutin bulan ini tercatat.', 'reward');
            }}
            className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-all ${
              intro.investedThisMonth
                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/40'
                : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/60'
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors ${
                intro.investedThisMonth
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
              }`}
            >
              {intro.investedThisMonth && <Check className="h-4 w-4" />}
            </span>
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Sudah setor investasi rutin bulan ini tanpa menunggu harga ‘paling pas’?
            </span>
          </button>
        </div>

        {/* Pilar 4: Audit Risiko & Cek Biaya */}
        <div className="bento-card space-y-4 p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                4. Audit Risiko &amp; Cek Biaya (“Jangan Sampai Kehilangan Uang”)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Checklist wajib sebelum mengambil keputusan keuangan atau produk baru.
              </p>
            </div>
            <ShieldAlert className="h-5 w-5 shrink-0 text-amber-500" />
          </div>

          <div className="space-y-2.5">
            {AUDIT_ITEMS.map((item) => {
              const checked = intro.checklist[item.key];
              return (
                <motion.button
                  key={item.key}
                  type="button"
                  whileTap={{ scale: 0.99 }}
                  onClick={() => toggleAuditChecklist(item.key)}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                    checked
                      ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/25'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50'
                  }`}
                >
                  <motion.span
                    animate={{ scale: checked ? [1, 1.18, 1] : 1 }}
                    transition={{ duration: 0.22 }}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors ${
                      checked
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </motion.span>
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-bold ${
                        checked
                          ? 'text-emerald-800 dark:text-emerald-300'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {item.desc}
                    </p>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Kalkulator Sederhana "Sewa vs Beli Rumah" (Unrecoverable Cost) */}
      <section className="bento-card p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <Calculator className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Kalkulator “Sewa vs Beli Rumah” (Unrecoverable Cost)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bandingkan biaya bulanan yang benar-benar tidak kembali sebagai bahan introspeksi objektif.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Biaya Sewa / Bulan (Rp)
              </label>
              <input
                inputMode="numeric"
                value={formatNumberInput(intro.rentVsBuy.monthlyRent)}
                onChange={(e) =>
                  updateIntrospection({
                    rentVsBuy: {
                      ...intro.rentVsBuy,
                      monthlyRent: Math.max(0, parseRupiahInput(e.target.value)),
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Harga Rumah Incaran (Rp)
              </label>
              <input
                inputMode="numeric"
                value={formatNumberInput(intro.rentVsBuy.homePrice)}
                onChange={(e) =>
                  updateIntrospection({
                    rentVsBuy: {
                      ...intro.rentVsBuy,
                      homePrice: Math.max(0, parseRupiahInput(e.target.value)),
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Bunga KPR / Biaya Modal (% / thn)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={20}
                value={intro.rentVsBuy.annualMortgageRatePct}
                onChange={(e) =>
                  updateIntrospection({
                    rentVsBuy: {
                      ...intro.rentVsBuy,
                      annualMortgageRatePct: Math.max(0, Number(e.target.value) || 0),
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Pajak &amp; Perawatan (% / thn)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={10}
                value={intro.rentVsBuy.annualTaxAndMaintenancePct}
                onChange={(e) =>
                  updateIntrospection({
                    rentVsBuy: {
                      ...intro.rentVsBuy,
                      annualTaxAndMaintenancePct: Math.max(0, Number(e.target.value) || 0),
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-indigo-200/70 bg-indigo-50/60 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30 lg:col-span-5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                  Biaya Hangus Sewa
                </p>
                <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {formatRupiah(rentMonthlyUnrecoverable)}
                </p>
                <p className="text-[10px] text-slate-500">per bulan</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                  Biaya Hangus Beli
                </p>
                <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-rose-600 dark:text-rose-400">
                  {formatRupiah(buyMonthlyUnrecoverable)}
                </p>
                <p className="text-[10px] text-slate-500">bunga + pajak/rawat</p>
              </div>
            </div>
            <p className="rounded-xl bg-white/90 px-3 py-2 text-xs font-medium text-slate-700 dark:bg-slate-900/80 dark:text-slate-200">
              {rentCheaperBy > 0 ? (
                <>
                  Secara biaya hangus, <strong>menyewa lebih hemat {formatRupiah(rentCheaperBy)}/bulan</strong> — selisihnya bisa diinvestasikan.
                </>
              ) : (
                <>
                  Secara biaya hangus, <strong>membeli lebih hemat {formatRupiah(Math.abs(rentCheaperBy))}/bulan</strong> dibanding tarif sewa saat ini.
                </>
              )}
            </p>
          </div>
        </div>
      </section>

      {wrappedOpen && (
        <MoneyWrappedModal
          transactions={state.transactions}
          wallets={state.wallets}
          categories={state.categories}
          snapshots={intro.snapshots}
          currentStreak={currentStreak}
          onClose={() => setWrappedOpen(false)}
          onNotify={notify}
        />
      )}
    </div>
  );
}
