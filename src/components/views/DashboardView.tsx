import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Flame,
  Mic,
  Radar,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wallet as WalletIcon,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinance } from '../../context/FinanceContext.tsx';
import {
  computeCashFlowTrend,
  computeDailySafeToSpend,
  computeExpenseBreakdown,
  computeMonthlySummary,
  computeSurvivalRunway,
  filterTransactionsByWorkspace,
  getCategoryMonthlySpent,
  getEffectiveInvoiceStatus,
} from '../../lib/calculations.ts';
import {
  daysUntilDate,
  formatDateID,
  formatMonthLabel,
  formatRupiah,
  formatRupiahCompact,
  getCurrentMonthKey,
  getTransferSubtypeLabel,
  shiftMonthKey,
} from '../../lib/format.ts';
import { computeUserLevel, evaluateChallenge } from '../../lib/gamification.ts';
import { AnimatedCounter } from '../ui/AnimatedCounter.tsx';
import { AnimatedRupiah } from '../ui/AnimatedRupiah.tsx';
import { CategoryBadgeIcon } from '../ui/CategoryIcon.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

const bentoStagger = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

const bentoItem = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export function DashboardView() {
  const {
    state,
    theme,
    workspaceMode,
    setActiveTab,
    navigateToTransactions,
    openTransactionModal,
    currentStreak,
    loggedToday,
    pendingAutoDetectCount,
  } = useFinance();

  const levelInfo = useMemo(
    () => computeUserLevel(state.gamification.points),
    [state.gamification.points],
  );
  const claimableChallenges = useMemo(
    () =>
      state.gamification.challenges.filter(
        (c) => c.status !== 'claimed' && evaluateChallenge(c, state).isComplete,
      ).length,
    [state],
  );

  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey());
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');

  const summary = useMemo(
    () =>
      computeMonthlySummary(
        state.transactions,
        state.wallets,
        selectedMonth,
        workspaceMode,
      ),
    [state.transactions, state.wallets, selectedMonth, workspaceMode],
  );

  const trendData = useMemo(
    () => computeCashFlowTrend(state.transactions, selectedMonth, workspaceMode, 6),
    [state.transactions, selectedMonth, workspaceMode],
  );

  const expenseBreakdown = useMemo(
    () =>
      computeExpenseBreakdown(
        state.transactions,
        state.categories,
        selectedMonth,
        workspaceMode,
      ),
    [state.transactions, state.categories, selectedMonth, workspaceMode],
  );

  const dailySafe = useMemo(
    () =>
      computeDailySafeToSpend(
        state.transactions,
        state.recurringRules,
        state.introspection.spendingCapAmount,
        state.introspection.spendingCapWalletId,
      ),
    [
      state.transactions,
      state.recurringRules,
      state.introspection.spendingCapAmount,
      state.introspection.spendingCapWalletId,
    ],
  );

  const survivalRunway = useMemo(
    () => computeSurvivalRunway(state.wallets, state.transactions),
    [state.wallets, state.transactions],
  );

  const walletMap = useMemo(
    () => new Map(state.wallets.map((w) => [w.id, w])),
    [state.wallets],
  );
  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories],
  );
  const projectMap = useMemo(
    () => new Map(state.projects.map((p) => [p.id, p])),
    [state.projects],
  );

  const recentTransactions = useMemo(() => {
    const filtered = filterTransactionsByWorkspace(
      state.transactions,
      workspaceMode,
      state.wallets,
    );
    return [...filtered]
      .sort((a, b) =>
        a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date),
      )
      .slice(0, 7);
  }, [state.transactions, workspaceMode, state.wallets]);

  const urgentInvoices = useMemo(() => {
    if (workspaceMode === 'pribadi') return [];
    return state.invoices
      .map((inv) => ({
        invoice: inv,
        effectiveStatus: getEffectiveInvoiceStatus(inv),
        daysLeft: daysUntilDate(inv.dueDate),
      }))
      .filter((item) => item.effectiveStatus !== 'lunas' && item.effectiveStatus !== 'draft')
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 4);
  }, [state.invoices, workspaceMode]);

  const budgetHighlights = useMemo(() => {
    if (workspaceMode === 'pekerjaan') return [];
    return state.categories
      .filter(
        (c) =>
          c.workspace === 'pribadi' &&
          c.type === 'pengeluaran' &&
          (c.monthlyBudget ?? 0) > 0,
      )
      .map((cat) => {
        const spent = getCategoryMonthlySpent(state.transactions, cat.id, selectedMonth);
        const pct = Math.round((spent / (cat.monthlyBudget ?? 1)) * 100);
        return { category: cat, spent, budget: cat.monthlyBudget ?? 0, pct };
      })
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 4);
  }, [state.categories, state.transactions, selectedMonth, workspaceMode]);

  const totalExpenseThisMonth = expenseBreakdown.reduce((s, item) => s + item.value, 0);
  const savingsRate =
    summary.monthlyIncome > 0
      ? Math.round((summary.netCashFlow / summary.monthlyIncome) * 100)
      : 0;

  const isDark = theme === 'dark';
  const gridColor = isDark ? '#1e293b' : '#f1f5f9';
  const axisColor = isDark ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    borderColor: isDark ? '#334155' : '#e2e8f0',
    color: isDark ? '#f8fafc' : '#0f172a',
    borderRadius: '14px',
    boxShadow: isDark
      ? '0 10px 28px rgba(0, 0, 0, 0.45)'
      : '0 8px 24px rgba(15, 23, 42, 0.08)',
    fontSize: '12px',
  };

  const handleCategoryDrilldown = (categoryId: string) => {
    navigateToTransactions({
      categoryId,
      type: 'pengeluaran',
      monthKey: selectedMonth,
    });
  };

  return (
    <div className="space-y-6">
      {/* Subtle Context & Month Selector Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Ringkasan arus kas{' '}
          <span
            className={`font-semibold ${
              workspaceMode === 'pekerjaan'
                ? 'text-indigo-600 dark:text-indigo-400'
                : workspaceMode === 'pribadi'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-800 dark:text-slate-200'
            }`}
          >
            {workspaceMode === 'semua'
              ? 'Semua Ruang Kerja'
              : workspaceMode === 'pribadi'
                ? 'Pribadi'
                : 'Pekerjaan & Proyek'}
          </span>
        </p>

        <div className="inline-flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-[#0b1120]">
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
            className="rounded-xl p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[136px] text-center text-xs font-semibold text-slate-800 dark:text-slate-200">
            {formatMonthLabel(selectedMonth)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
            className="rounded-xl p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bento Grid: Hero KPI Row */}
      <motion.section
        variants={bentoStagger}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-12"
      >
        {/* Hero Total Saldo Card */}
        <motion.div
          variants={bentoItem}
          whileHover={{ y: -2 }}
          transition={{ duration: 0.18 }}
          className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-6 text-white shadow-lg shadow-slate-900/10 dark:from-indigo-950 dark:via-slate-900 dark:to-slate-950 sm:col-span-2 xl:col-span-4"
        >
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-emerald-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-10 -left-10 h-36 w-36 rounded-full bg-indigo-500/25 blur-3xl" />

          <div className="relative flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">Total Saldo Aktif</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 backdrop-blur-xs">
              <WalletIcon className="h-4.5 w-4.5 text-emerald-300" />
            </div>
          </div>

          <p className="relative mt-4 text-3xl font-bold tracking-tight">
            <AnimatedRupiah value={summary.totalBalance} />
          </p>

          <div className="relative mt-4 flex items-center justify-between text-xs text-slate-300">
            <span>
              {state.wallets.filter((w) => workspaceMode === 'semua' || w.workspace === workspaceMode).length}{' '}
              dompet terhubung
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('dompet')}
              className="inline-flex items-center gap-1 font-medium text-emerald-300 transition-colors hover:text-emerald-200"
            >
              <span>Kelola</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>

        {/* Pemasukan Bulan Ini */}
        <motion.div
          variants={bentoItem}
          whileHover={{ y: -2 }}
          transition={{ duration: 0.18 }}
          className="bento-card flex flex-col justify-between p-5 xl:col-span-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pemasukan Bulan Ini
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <ArrowDownLeft className="h-4.5 w-4.5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
            <AnimatedRupiah value={summary.monthlyIncome} />
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Bebas hitung ganda transfer
          </p>
        </motion.div>

        {/* Pengeluaran Bulan Ini */}
        <motion.div
          variants={bentoItem}
          whileHover={{ y: -2 }}
          transition={{ duration: 0.18 }}
          className="bento-card flex flex-col justify-between p-5 xl:col-span-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pengeluaran Bulan Ini
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <ArrowUpRight className="h-4.5 w-4.5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-rose-600 dark:text-rose-400">
            <AnimatedRupiah value={summary.monthlyExpense} />
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {expenseBreakdown.length} kategori aktif
          </p>
        </motion.div>

        {/* Arus Kas Bersih */}
        <motion.div
          variants={bentoItem}
          whileHover={{ y: -2 }}
          transition={{ duration: 0.18 }}
          className="bento-card flex flex-col justify-between p-5 xl:col-span-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Arus Kas Bersih
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <ArrowLeftRight className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-3 text-lg font-bold tracking-tight sm:text-xl ${
              summary.netCashFlow >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            <AnimatedRupiah value={summary.netCashFlow} showSign />
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {summary.monthlyIncome > 0
              ? `Rasio hemat ${savingsRate}%`
              : summary.netCashFlow >= 0
                ? 'Surplus'
                : 'Defisit'}
          </p>
        </motion.div>
      </motion.section>

      {/* Aman Jajan Hari Ini (Daily Safe-to-Spend) & Survival Runway */}
      {workspaceMode === 'pekerjaan' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#0b1120] dark:text-slate-400">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              Indikator <strong>Aman Jajan Hari Ini</strong> &amp; <strong>Survival Runway</strong> khusus menghitung arus kas pribadi.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('introspeksi')}
            className="whitespace-nowrap font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
          >
            Buka Introspeksi →
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Daily Safe-to-Spend Card */}
          <div
            className={`bento-card relative overflow-hidden p-5 lg:col-span-7 ${
              dailySafe.configured && dailySafe.isDeficit
                ? 'border-amber-200/90 bg-gradient-to-br from-amber-50/70 via-white to-slate-50 dark:border-amber-900/60 dark:from-amber-950/25 dark:via-[#0b1120] dark:to-[#0b1120]'
                : 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/50 dark:border-emerald-900/60 dark:from-emerald-950/30 dark:via-[#0b1120] dark:to-teal-950/20'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    dailySafe.configured && dailySafe.isDeficit
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                      : 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                  }`}
                >
                  <Sparkles className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Aman Jajan Hari Ini
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {dailySafe.configured
                      ? `Sisa ${dailySafe.daysLeftInclusive} hari di ${formatMonthLabel(dailySafe.monthKey)} (termasuk hari ini)`
                      : 'Atur batas belanja bulanan agar jatah harian terhitung otomatis'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('introspeksi')}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {dailySafe.configured ? 'Ubah Spending Cap' : 'Atur Spending Cap'}
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            {!dailySafe.configured ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-emerald-200 bg-white/70 px-4 py-3.5 dark:border-emerald-900/70 dark:bg-slate-900/40">
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Spending Cap pribadi belum diatur. Tetapkan batas belanja bulanan untuk melihat jatah aman harianmu.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('introspeksi')}
                  className="whitespace-nowrap rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
                >
                  Ke Introspeksi
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p
                    className={`text-2xl font-bold tracking-tight sm:text-3xl ${
                      dailySafe.isDeficit
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    <AnimatedRupiah value={Math.max(0, dailySafe.dailySafeAmount)} />
                    <span className="ml-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                      / hari
                    </span>
                  </p>
                  {dailySafe.isDeficit && (
                    <span className="rounded-lg bg-amber-100/90 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                      Selisih {formatRupiah(dailySafe.dailySafeAmount)}/hari
                    </span>
                  )}
                </div>

                {dailySafe.isDeficit ? (
                  <p className="text-xs leading-relaxed text-amber-800/90 dark:text-amber-200/90">
                    Batas belanja bulan ini sedang terlewati sementara. Tidak masalah — tahan dulu pengeluaran non-esensial agar ritme kembali nyaman.
                  </p>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Hemat hari ini → jatah besok ikut naik.
                  </p>
                )}

                <div className="grid grid-cols-1 gap-2 rounded-2xl bg-white/80 p-3 text-[11px] ring-1 ring-slate-200/70 dark:bg-slate-900/50 dark:ring-slate-800 sm:grid-cols-3">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Sisa Cap</span>
                    <p className="mt-0.5 font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                      {formatRupiah(dailySafe.remainingCap)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">
                      Tagihan Berulang ({dailySafe.upcomingRecurringCount})
                    </span>
                    <p className="mt-0.5 font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                      -{formatRupiah(dailySafe.upcomingRecurringTotal)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Terpakai Bulan Ini</span>
                    <p className="mt-0.5 font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                      {formatRupiah(dailySafe.spentThisMonth)} / {formatRupiah(dailySafe.spendingCapAmount)}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Survival Runway Card */}
          <div className="bento-card flex flex-col justify-between p-5 lg:col-span-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Survival Runway
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Daya tahan dana likuid pribadi
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('dompet')}
                  className="text-[11px] font-semibold text-teal-700 hover:underline dark:text-teal-400"
                >
                  Dompet →
                </button>
              </div>

              {survivalRunway.hasHistory && survivalRunway.runwayDays !== null ? (
                <div className="mt-4">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                      <AnimatedCounter value={survivalRunway.runwayDays} />
                    </span>
                    <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                      hari
                    </span>
                    <span className="ml-auto rounded-lg bg-teal-50 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                      ≈ {String(survivalRunway.runwayMonths ?? 0).replace('.', ',')} bulan
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Estimasi tanpa pemasukan baru berdasarkan rata-rata {survivalRunway.monthsSampled} bulan pengeluaran pribadi terakhir.
                  </p>
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
                  Belum ada riwayat pengeluaran pribadi untuk menghitung runway. Catat pengeluaran pertamamu agar estimasi daya tahan muncul.
                </div>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-[11px] dark:border-slate-800/80">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Saldo Likuid Pribadi</span>
                <p className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatRupiah(survivalRunway.liquidPersonalBalance)}
                </p>
              </div>
              <div className="text-right">
                <span className="text-slate-500 dark:text-slate-400">Rata-rata / Bulan</span>
                <p className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {survivalRunway.hasHistory
                    ? formatRupiah(survivalRunway.avgMonthlyPersonalExpense)
                    : '-'}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Talangan / Tarik Gaji Strip */}
      {(summary.outstandingTalangan > 0 || summary.totalGajiDrawnThisMonth > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200/70 bg-indigo-50/70 px-5 py-3.5 text-sm dark:border-indigo-900/60 dark:bg-indigo-950/35">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-slate-700 dark:text-slate-300">
            {summary.outstandingTalangan > 0 && (
              <span>
                Talangan Pribadi → Kerja belum diganti:{' '}
                <strong className="font-mono font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {formatRupiah(summary.outstandingTalangan)}
                </strong>
              </span>
            )}
            {summary.totalGajiDrawnThisMonth > 0 && (
              <span className="text-xs text-slate-600 dark:text-slate-400">
                Tarik gaji bulan ini:{' '}
                <strong className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-200">
                  {formatRupiah(summary.totalGajiDrawnThisMonth)}
                </strong>
              </span>
            )}
          </div>
          {summary.outstandingTalangan > 0 && (
            <button
              type="button"
              onClick={() =>
                openTransactionModal({
                  defaultType: 'transfer',
                  defaultTransferSubtype: 'reimbursement',
                  defaultWorkspace: 'pekerjaan',
                  defaultAmount: summary.outstandingTalangan,
                  defaultNote: 'Pelunasan talangan operasional ke rekening pribadi',
                })
              }
              className="whitespace-nowrap rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 dark:hover:bg-indigo-500"
            >
              Catat Reimbursement
            </button>
          )}
        </div>
      )}

      {/* Bento Charts Row */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Cash Flow Trend Chart (Area / Bar toggle) */}
        <div className="bento-card p-5 sm:p-6 lg:col-span-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Tren Arus Kas (6 Bulan Terakhir)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hover untuk melihat detail pemasukan, pengeluaran &amp; selisih
              </p>
            </div>
            <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
              {(['area', 'bar'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setChartType(t)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                    chartType === t
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {t === 'area' ? 'Area' : 'Batang'}
                </button>
              ))}
            </div>
          </div>

          <div className="h-68 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'area' ? (
                <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: axisColor, fontSize: 12 }} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickFormatter={(v) => formatRupiahCompact(Number(v)).replace('Rp ', '')}
                  />
                  <Tooltip
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                    contentStyle={tooltipStyle}
                  />
                  <Area
                    type="monotone"
                    dataKey="pemasukan"
                    name="Pemasukan"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#incomeGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="pengeluaran"
                    name="Pengeluaran"
                    stroke="#f43f5e"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#expenseGrad)"
                  />
                </AreaChart>
              ) : (
                <BarChart data={trendData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: axisColor, fontSize: 12 }} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickFormatter={(v) => formatRupiahCompact(Number(v)).replace('Rp ', '')}
                  />
                  <Tooltip
                    cursor={{ fill: isDark ? 'rgba(30,41,59,0.5)' : '#f8fafc' }}
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                    contentStyle={tooltipStyle}
                  />
                  <Bar dataKey="pemasukan" name="Pemasukan" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="pengeluaran" name="Pengeluaran" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={26} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Clickable Interactive Donut Chart */}
        <div className="bento-card p-5 sm:p-6 lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Komposisi Pengeluaran
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Klik kategori untuk memfilter riwayat transaksi
            </p>
          </div>

          {expenseBreakdown.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 text-center dark:border-slate-800 dark:bg-slate-900/40">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Belum ada pengeluaran bulan ini
              </p>
              <button
                type="button"
                onClick={() => openTransactionModal({ defaultType: 'pengeluaran' })}
                className="mt-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Catat Pengeluaran
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div className="relative h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={84}
                      paddingAngle={3}
                      onClick={(_entry, index) => {
                        const target = expenseBreakdown[index];
                        if (target?.id) handleCategoryDrilldown(target.id);
                      }}
                      className="cursor-pointer outline-none"
                    >
                      {expenseBreakdown.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, _name, item) => [
                        `${formatRupiah(Number(value ?? 0))} (${item.payload.percentage}%)`,
                        String(item.payload.name),
                      ]}
                      contentStyle={tooltipStyle}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[11px] text-slate-400">Total</span>
                  <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatRupiahCompact(totalExpenseThisMonth)}
                  </span>
                </div>
              </div>

              <ul className="space-y-1.5 text-xs">
                {expenseBreakdown.slice(0, 6).map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleCategoryDrilldown(item.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/80"
                    >
                      <span className="flex min-w-0 items-center gap-2 text-slate-700 dark:text-slate-300">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate font-medium">{item.name}</span>
                      </span>
                      <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                        {item.percentage}%
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Bento Bottom Split: Recent Transactions + Watchlists */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="bento-card overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800/80 sm:px-6">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Transaksi Terbaru
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('transaksi')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition-colors hover:text-indigo-700 dark:text-indigo-400"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Belum ada transaksi tercatat.
              </p>
              <button
                type="button"
                onClick={() => openTransactionModal()}
                className="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-indigo-600"
              >
                Catat Transaksi Pertama
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {recentTransactions.map((tx) => {
                const wallet = walletMap.get(tx.walletId);
                const toWallet = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
                const category = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                const project = tx.projectId ? projectMap.get(tx.projectId) : undefined;

                const isIncome = tx.type === 'pemasukan';
                const isTransfer = tx.type === 'transfer';

                return (
                  <li
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 sm:px-6"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <CategoryBadgeIcon
                        name={isTransfer ? 'transfer' : category?.name}
                        color={isTransfer ? '#6366f1' : category?.color ?? '#64748b'}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {tx.note ||
                              (isTransfer
                                ? getTransferSubtypeLabel(tx.transferSubtype)
                                : category?.name ?? 'Transaksi')}
                          </p>
                          {tx.source === 'auto_detect' && (
                            <span
                              title={tx.notificationSource ? `Auto-Detect dari ${tx.notificationSource}` : 'Auto-Detect'}
                              className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                            >
                              <Radar className="h-2.5 w-2.5" />
                              <span>Auto-Detect</span>
                            </span>
                          )}
                          {tx.source === 'voice_note' && (
                            <span
                              title="Dicatat melalui Voice Note"
                              className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                            >
                              <Mic className="h-2.5 w-2.5" />
                              <span>Voice Note</span>
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span>{formatDateID(tx.date)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {isTransfer
                              ? `${wallet?.name ?? '-'} → ${toWallet?.name ?? '-'}`
                              : wallet?.name ?? '-'}
                          </span>
                          {project && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-indigo-600 dark:text-indigo-400">
                                {project.name}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isTransfer
                              ? 'text-indigo-600 dark:text-indigo-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isIncome
                          ? formatRupiah(tx.amount, true)
                          : isTransfer
                            ? formatRupiah(tx.amount)
                            : `-${formatRupiah(tx.amount)}`}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">
                        {tx.workspace === 'pribadi' ? 'Pribadi' : 'Pekerjaan'}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right Side Panel */}
        <div className="space-y-5 lg:col-span-5">
          {/* Compact Gamification Streak & Misi Widget */}
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => setActiveTab('misi')}
            className="w-full overflow-hidden rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50 via-white to-orange-50/70 p-5 text-left shadow-sm transition-shadow hover:shadow-md dark:border-amber-900/60 dark:from-amber-950/40 dark:via-[#0b1120] dark:to-orange-950/30"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/25">
                  <motion.span
                    animate={{ scale: [1, 1.14, 1], rotate: [0, -4, 3, 0] }}
                    transition={{ repeat: Infinity, duration: 2.5, ease: 'easeInOut' }}
                    className="flex"
                  >
                    <Flame className="h-5.5 w-5.5 fill-yellow-200 text-yellow-100" />
                  </motion.span>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    Streak &amp; Misi · Lv.{levelInfo.level} {levelInfo.title}
                  </p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">
                    <AnimatedCounter value={currentStreak} suffix=" hari" />
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 font-mono text-xs font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                  <Trophy className="h-3 w-3" />
                  <AnimatedCounter value={state.gamification.points} />
                </span>
                <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  {claimableChallenges > 0
                    ? `${claimableChallenges} misi siap klaim →`
                    : loggedToday
                      ? 'Streak aman →'
                      : 'Catat hari ini →'}
                </p>
              </div>
            </div>
            <div className="mt-3.5">
              <ProgressBar
                value={state.gamification.points - levelInfo.minPoints}
                max={Math.max(1, levelInfo.nextLevelPoints - levelInfo.minPoints)}
                mode="challenge"
                heightClass="h-2"
                tooltipDetail={`${levelInfo.progressPercent}% menuju level berikutnya`}
              />
            </div>
          </motion.button>

          {/* Compact Deteksi Otomatis Banner */}
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => setActiveTab('deteksi')}
            className="flex w-full items-center justify-between gap-3 rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white to-indigo-50/60 p-4 text-left shadow-sm transition-shadow hover:shadow-md dark:border-emerald-900/60 dark:from-emerald-950/35 dark:via-[#0b1120] dark:to-indigo-950/30"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
                <Radar className="h-5 w-5" />
                {state.autoDetect.enabled && (
                  <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-400 animate-pulse dark:border-slate-900" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                  Deteksi Otomatis Notifikasi
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {pendingAutoDetectCount > 0
                    ? `${pendingAutoDetectCount} transaksi menunggu review`
                    : state.autoDetect.enabled
                      ? 'Aktif mendengarkan bank & e-wallet'
                      : 'Aktifkan untuk catat tanpa manual'}
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-bold ${
                pendingAutoDetectCount > 0
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
              }`}
            >
              {pendingAutoDetectCount > 0 ? 'Review →' : 'Buka →'}
            </span>
          </motion.button>

          {/* Compact Introspeksi & Balance Sheet Card */}
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => setActiveTab('introspeksi')}
            className="flex w-full items-center justify-between gap-3 rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 p-4 text-left shadow-sm transition-shadow hover:shadow-md dark:border-indigo-900/60 dark:from-indigo-950/35 dark:via-[#0b1120] dark:to-slate-900/60"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
                <Compass className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                  Introspeksi &amp; Balance Sheet
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  Net Worth{' '}
                  <span className="font-mono font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                    {formatRupiahCompact(
                      state.introspection.snapshots[state.introspection.snapshots.length - 1]
                        ?.netWorth ?? summary.totalBalance,
                    )}
                  </span>{' '}
                  · Cut-off tgl {state.introspection.cutOffDay}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-xl bg-indigo-100 px-2.5 py-1 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              Evaluasi →
            </span>
          </motion.button>

          {urgentInvoices.length > 0 && (
            <div className="bento-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800/80">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Piutang &amp; Invoice Aktif
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('proyek')}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                >
                  Kelola
                </button>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {urgentInvoices.map(({ invoice, effectiveStatus, daysLeft }) => {
                  const remaining = Math.max(0, invoice.amount - invoice.paidAmount);
                  const isOverdue = effectiveStatus === 'jatuh_tempo';
                  const isNearDue = !isOverdue && daysLeft <= 7;

                  return (
                    <li key={invoice.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {invoice.clientName}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {invoice.invoiceNumber}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              isOverdue
                                ? 'text-rose-600 dark:text-rose-400'
                                : isNearDue
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            {isOverdue
                              ? `Telat ${Math.abs(daysLeft)} hari`
                              : daysLeft === 0
                                ? 'Hari ini'
                                : `${daysLeft} hari lagi`}
                          </span>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatRupiah(remaining)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {budgetHighlights.length > 0 && (
            <div className="bento-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800/80">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Pantauan Anggaran Pribadi
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('anggaran')}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                >
                  Detail
                </button>
              </div>
              <div className="space-y-4 p-5">
                {budgetHighlights.map(({ category, spent, budget }) => (
                  <div key={category.id}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {category.name}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatRupiahCompact(spent)} / {formatRupiahCompact(budget)}
                      </span>
                    </div>
                    <ProgressBar value={spent} max={budget} mode="budget" showLabel />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
