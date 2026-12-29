import { useMemo, useState } from 'react';
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Leaf,
  Plus,
  Repeat,
  TrendingUp,
} from 'lucide-react';
import { computeWalletBalances } from '../../lib/calculations.ts';
import {
  advanceRecurringDate,
  formatDateID,
  formatMonthLabel,
  formatRupiah,
  formatRupiahCompact,
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from '../../lib/format.ts';
import type {
  Category,
  RecurringRule,
  Transaction,
  Wallet,
  WorkspaceMode,
} from '../../types/finance.ts';
import { CategoryBadgeIcon } from '../ui/CategoryIcon.tsx';

interface ProjectedRecurringItem {
  rule: RecurringRule;
  date: string;
}

interface MoneyCalendarViewProps {
  transactions: Transaction[];
  allTransactions: Transaction[];
  wallets: Wallet[];
  categories: Category[];
  recurringRules: RecurringRule[];
  workspaceMode: WorkspaceMode;
  onAddTransaction: (defaultDate?: string) => void;
  onEditTransaction: (tx: Transaction) => void;
}

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export function MoneyCalendarView({
  transactions,
  allTransactions,
  wallets,
  categories,
  recurringRules,
  workspaceMode,
  onAddTransaction,
  onEditTransaction,
}: MoneyCalendarViewProps) {
  const todayISO = getTodayISO();
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [selectedDate, setSelectedDate] = useState(todayISO);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );
  const walletMap = useMemo(
    () => new Map(wallets.map((w) => [w.id, w])),
    [wallets],
  );

  const calendarData = useMemo(() => {
    const [year, month] = monthKey.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const firstDayJS = new Date(year, month - 1, 1).getDay(); // 0 = Sun
    const leadingBlanks = (firstDayJS + 6) % 7; // Convert to Mon = 0
    const monthStart = `${monthKey}-01`;
    const monthEnd = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`;

    const txByDate = new Map<string, Transaction[]>();
    const incomeByDate = new Map<string, number>();
    const expenseByDate = new Map<string, number>();
    const personalExpenseByDate = new Map<string, number>();

    for (const tx of transactions) {
      if (!tx.date.startsWith(monthKey)) continue;
      const list = txByDate.get(tx.date) ?? [];
      list.push(tx);
      txByDate.set(tx.date, list);

      if (tx.type === 'pemasukan') {
        incomeByDate.set(tx.date, (incomeByDate.get(tx.date) ?? 0) + tx.amount);
      } else if (tx.type === 'pengeluaran') {
        expenseByDate.set(tx.date, (expenseByDate.get(tx.date) ?? 0) + tx.amount);
      }
    }

    // No-spend days always track personal expenses regardless of current filter
    for (const tx of allTransactions) {
      if (!tx.date.startsWith(monthKey)) continue;
      if (tx.type === 'pengeluaran' && tx.workspace === 'pribadi') {
        personalExpenseByDate.set(
          tx.date,
          (personalExpenseByDate.get(tx.date) ?? 0) + tx.amount,
        );
      }
    }

    // Project active recurring rules within this month (>= todayISO)
    const projectedByDate = new Map<string, ProjectedRecurringItem[]>();
    let projectedIncome = 0;
    let projectedExpense = 0;

    for (const rule of recurringRules) {
      if (!rule.active) continue;
      if (workspaceMode !== 'semua' && rule.workspace !== workspaceMode) continue;
      let cursor = rule.nextDate;
      let safety = 0;
      while (cursor && cursor <= monthEnd && safety < 60) {
        if (cursor >= monthStart && cursor >= todayISO) {
          const list = projectedByDate.get(cursor) ?? [];
          list.push({ rule, date: cursor });
          projectedByDate.set(cursor, list);
          if (rule.type === 'pemasukan') projectedIncome += rule.amount;
          else projectedExpense += rule.amount;
        }
        const next = advanceRecurringDate(cursor, rule.frequency);
        if (next <= cursor) break;
        cursor = next;
        safety += 1;
      }
    }

    const days: Array<{
      iso: string;
      dayNum: number;
      isToday: boolean;
      isFuture: boolean;
      isNoSpend: boolean;
      income: number;
      expense: number;
      txs: Transaction[];
      projected: ProjectedRecurringItem[];
    }> = [];

    let noSpendCount = 0;

    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${monthKey}-${String(d).padStart(2, '0')}`;
      const isToday = iso === todayISO;
      const isFuture = iso > todayISO;
      const personalExp = personalExpenseByDate.get(iso) ?? 0;
      const isNoSpend = !isFuture && personalExp === 0;
      if (isNoSpend) noSpendCount += 1;

      days.push({
        iso,
        dayNum: d,
        isToday,
        isFuture,
        isNoSpend,
        income: incomeByDate.get(iso) ?? 0,
        expense: expenseByDate.get(iso) ?? 0,
        txs: txByDate.get(iso) ?? [],
        projected: projectedByDate.get(iso) ?? [],
      });
    }

    const balances = computeWalletBalances(wallets, allTransactions);
    const currentBalance = wallets
      .filter((w) => workspaceMode === 'semua' || w.workspace === workspaceMode)
      .reduce((sum, w) => sum + (balances.get(w.id) ?? 0), 0);
    const projectedEndBalance = currentBalance + projectedIncome - projectedExpense;

    return {
      leadingBlanks,
      days,
      noSpendCount,
      projectedIncome,
      projectedExpense,
      currentBalance,
      projectedEndBalance,
    };
  }, [monthKey, transactions, allTransactions, wallets, recurringRules, workspaceMode, todayISO]);

  const activeDay =
    calendarData.days.find((d) => d.iso === selectedDate) ??
    calendarData.days.find((d) => d.isToday) ??
    calendarData.days[0];

  const isCurrentOrFutureMonth = monthKey >= getCurrentMonthKey();

  return (
    <div className="space-y-4">
      {/* Header Controls & Projection Strip */}
      <div className="bento-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              className="rounded-xl p-1.5 text-slate-500 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[136px] text-center text-xs font-semibold text-slate-900 dark:text-white">
              {formatMonthLabel(monthKey)}
            </span>
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              className="rounded-xl p-1.5 text-slate-500 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Leaf className="h-3.5 w-3.5" />
              {calendarData.noSpendCount} No-Spend Day
            </span>
            {isCurrentOrFutureMonth && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Proyeksi Akhir:{' '}
                <strong className="font-mono tabular-nums">
                  {formatRupiahCompact(calendarData.projectedEndBalance)}
                </strong>
              </span>
            )}
          </div>
        </div>

        {/* Legend */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Leaf className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
            No-Spend Pribadi
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Pemasukan
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Pengeluaran
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full border border-dashed border-amber-500 bg-amber-400/40" />
            Proyeksi Berulang
          </span>
        </div>

        {/* Calendar Grid */}
        <div className="mt-4">
          <div className="grid grid-cols-7 gap-1 pb-2 text-center text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            {WEEKDAYS.map((wd) => (
              <span key={wd}>{wd}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {Array.from({ length: calendarData.leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} className="min-h-[60px] sm:min-h-[76px]" />
            ))}

            {calendarData.days.map((day) => {
              const isSelected = activeDay?.iso === day.iso;
              const hasProjected = day.projected.length > 0;
              return (
                <button
                  key={day.iso}
                  type="button"
                  onClick={() => setSelectedDate(day.iso)}
                  className={`flex min-h-[60px] flex-col items-start justify-between rounded-2xl border p-1.5 text-left transition-all sm:min-h-[76px] sm:p-2 ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400 dark:border-emerald-500 dark:bg-emerald-950/35'
                      : day.isToday
                        ? 'border-emerald-300 bg-white dark:border-emerald-800 dark:bg-slate-900'
                        : 'border-slate-100 bg-slate-50/50 hover:bg-slate-100/70 dark:border-slate-800/70 dark:bg-slate-900/40 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-0.5">
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums sm:text-xs ${
                        day.isToday
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : day.isFuture
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {day.dayNum}
                    </span>
                    {day.isNoSpend && (
                      <span
                        title="No-Spend Day (Rp 0 pengeluaran pribadi)"
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/70 dark:text-emerald-300"
                      >
                        <Leaf className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex w-full flex-col gap-0.5">
                    {day.income > 0 && (
                      <span className="truncate font-mono text-[9px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-[10px]">
                        +{formatRupiahCompact(day.income).replace('Rp ', '')}
                      </span>
                    )}
                    {day.expense > 0 && (
                      <span className="truncate font-mono text-[9px] font-semibold tabular-nums text-rose-600 dark:text-rose-400 sm:text-[10px]">
                        -{formatRupiahCompact(day.expense).replace('Rp ', '')}
                      </span>
                    )}
                    {hasProjected && (
                      <span className="inline-flex items-center gap-0.5 truncate font-mono text-[9px] font-medium text-amber-700 dark:text-amber-300 sm:text-[10px]">
                        <Repeat className="h-2.5 w-2.5 shrink-0" />
                        <span className="hidden sm:inline">{day.projected.length} jadwal</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Day Detail Card */}
      {activeDay && (
        <div className="bento-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800/80">
            <div className="flex items-center gap-2">
              <CalendarCheck className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {formatDateID(activeDay.iso)}
                  {activeDay.isToday && (
                    <span className="ml-2 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                      Hari Ini
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeDay.isNoSpend
                    ? 'Hebat! Tidak ada pengeluaran pribadi di tanggal ini.'
                    : `${activeDay.txs.length} transaksi tercatat${
                        activeDay.projected.length > 0
                          ? ` · ${activeDay.projected.length} proyeksi berulang`
                          : ''
                      }`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onAddTransaction(activeDay.iso)}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Catat
            </button>
          </div>

          {activeDay.txs.length === 0 && activeDay.projected.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
              Belum ada transaksi atau proyeksi berulang pada tanggal ini.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {activeDay.txs.map((tx) => {
                const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                const wal = walletMap.get(tx.walletId);
                const isIncome = tx.type === 'pemasukan';
                const isTransfer = tx.type === 'transfer';
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onEditTransaction(tx)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:bg-slate-800/70"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CategoryBadgeIcon
                        name={isTransfer ? 'transfer' : cat?.name}
                        color={isTransfer ? '#6366f1' : cat?.color ?? '#64748b'}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {tx.note || cat?.name || 'Transaksi'}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {wal?.name ?? '-'} · {tx.workspace === 'pribadi' ? 'Pribadi' : 'Pekerjaan'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-xs font-bold tabular-nums ${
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
                    </span>
                  </button>
                );
              })}

              {activeDay.projected.map((item) => (
                <div
                  key={`${item.rule.id}-${item.date}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-amber-300 bg-amber-50/60 px-3.5 py-2.5 text-xs dark:border-amber-800/80 dark:bg-amber-950/25"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Repeat className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-amber-900 dark:text-amber-200">
                        {item.rule.title}
                      </p>
                      <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                        Proyeksi berulang ({item.rule.frequency})
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-mono font-semibold tabular-nums ${
                      item.rule.type === 'pemasukan'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {item.rule.type === 'pemasukan'
                      ? formatRupiah(item.rule.amount, true)
                      : `-${formatRupiah(item.rule.amount)}`}
                  </span>
                </div>
              ))}
            </div>
          )}

          {isCurrentOrFutureMonth &&
            (calendarData.projectedIncome > 0 || calendarData.projectedExpense > 0) && (
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-[11px] dark:bg-slate-900/60">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Saldo Saat Ini</span>
                  <p className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatRupiahCompact(calendarData.currentBalance)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Net Proyeksi</span>
                  <p
                    className={`mt-0.5 font-mono font-semibold tabular-nums ${
                      calendarData.projectedIncome - calendarData.projectedExpense >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatRupiahCompact(
                      calendarData.projectedIncome - calendarData.projectedExpense,
                    )}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-slate-500 dark:text-slate-400">Proyeksi Akhir</span>
                  <p className="mt-0.5 font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatRupiahCompact(calendarData.projectedEndBalance)}
                  </p>
                </div>
              </div>
            )}
        </div>
      )}
    </div>
  );
}
