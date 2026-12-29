import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Download,
  List,
  Mic,
  Pencil,
  Radar,
  Repeat,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { filterTransactionsByWorkspace } from '../../lib/calculations.ts';
import { MoneyCalendarView } from '../transactions/MoneyCalendarView.tsx';
import {
  exportTransactionsToCsv,
  formatDateID,
  formatRupiah,
  getTransferSubtypeLabel,
} from '../../lib/format.ts';
import type { Transaction, TransactionType } from '../../types/finance.ts';
import { CategoryBadgeIcon } from '../ui/CategoryIcon.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

const PAGE_SIZE = 50;

export function TransactionsView() {
  const {
    state,
    workspaceMode,
    txFilterPreset,
    clearTxFilterPreset,
    openTransactionModal,
    deleteTransaction,
    dueRecurringRules,
    runAllDueRecurring,
    notify,
  } = useFinance();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'semua' | TransactionType>('semua');
  const [walletFilter, setWalletFilter] = useState('semua');
  const [categoryFilter, setCategoryFilter] = useState('semua');
  const [projectFilter, setProjectFilter] = useState('semua');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);

  // Debounce 200ms agar pencarian tetap ringan pada ribuan transaksi
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Terapkan preset filter saat pengguna klik irisan Donut Chart di Dasbor
  useEffect(() => {
    if (!txFilterPreset) return;
    if (txFilterPreset.categoryId) setCategoryFilter(txFilterPreset.categoryId);
    if (txFilterPreset.projectId) setProjectFilter(txFilterPreset.projectId);
    if (txFilterPreset.type) setTypeFilter(txFilterPreset.type);
    if (txFilterPreset.monthKey) {
      const [y, m] = txFilterPreset.monthKey.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      setDateFrom(`${txFilterPreset.monthKey}-01`);
      setDateTo(`${txFilterPreset.monthKey}-${String(lastDay).padStart(2, '0')}`);
    }
    clearTxFilterPreset();
  }, [txFilterPreset, clearTxFilterPreset]);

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

  const filteredTransactions = useMemo(() => {
    const base = filterTransactionsByWorkspace(
      state.transactions,
      workspaceMode,
      state.wallets,
    );
    const q = debouncedSearch.trim().toLowerCase();

    return base
      .filter((tx) => {
        if (typeFilter !== 'semua' && tx.type !== typeFilter) return false;
        if (walletFilter !== 'semua' && tx.walletId !== walletFilter && tx.toWalletId !== walletFilter) {
          return false;
        }
        if (categoryFilter !== 'semua' && tx.categoryId !== categoryFilter) return false;
        if (projectFilter !== 'semua' && tx.projectId !== projectFilter) return false;
        if (dateFrom && tx.date < dateFrom) return false;
        if (dateTo && tx.date > dateTo) return false;

        if (q) {
          const catName = tx.categoryId ? categoryMap.get(tx.categoryId)?.name ?? '' : '';
          const walName = walletMap.get(tx.walletId)?.name ?? '';
          const prjName = tx.projectId ? projectMap.get(tx.projectId)?.name ?? '' : '';
          const subLabel = tx.type === 'transfer' ? getTransferSubtypeLabel(tx.transferSubtype) : '';
          const haystack = `${tx.note} ${catName} ${walName} ${prjName} ${subLabel}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) =>
        a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date),
      );
  }, [
    state.transactions,
    state.wallets,
    workspaceMode,
    debouncedSearch,
    typeFilter,
    walletFilter,
    categoryFilter,
    projectFilter,
    dateFrom,
    dateTo,
    categoryMap,
    walletMap,
    projectMap,
  ]);

  // Reset batch saat filter berubah
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [workspaceMode, debouncedSearch, typeFilter, walletFilter, categoryFilter, projectFilter, dateFrom, dateTo]);

  const paginatedTransactions = useMemo(
    () => filteredTransactions.slice(0, visibleCount),
    [filteredTransactions, visibleCount],
  );
  const remainingCount = Math.max(0, filteredTransactions.length - paginatedTransactions.length);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let transfers = 0;
    for (const tx of filteredTransactions) {
      if (tx.type === 'pemasukan') income += tx.amount;
      else if (tx.type === 'pengeluaran') expense += tx.amount;
      else transfers += tx.amount;
    }
    return { income, expense, transfers };
  }, [filteredTransactions]);

  const hasActiveFilter =
    Boolean(search) ||
    typeFilter !== 'semua' ||
    walletFilter !== 'semua' ||
    categoryFilter !== 'semua' ||
    projectFilter !== 'semua' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const resetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setTypeFilter('semua');
    setWalletFilter('semua');
    setCategoryFilter('semua');
    setProjectFilter('semua');
    setDateFrom('');
    setDateTo('');
    setVisibleCount(PAGE_SIZE);
  };

  const handleExportCsv = () => {
    if (filteredTransactions.length === 0) {
      notify('Tidak ada data transaksi untuk diekspor.', 'info');
      return;
    }
    exportTransactionsToCsv(
      filteredTransactions,
      state.wallets,
      state.categories,
      state.projects,
      `sakuharian-${workspaceMode}-${new Date().toISOString().slice(0, 10)}.csv`,
    );
    notify(`${filteredTransactions.length} baris transaksi berhasil diekspor ke CSV.`);
  };

  return (
    <div className="space-y-5">
      {/* Due Recurring Banner */}
      {dueRecurringRules.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-5 py-3.5 dark:border-amber-900/60 dark:bg-amber-950/35">
          <div className="flex items-center gap-2.5 text-sm text-amber-900 dark:text-amber-200">
            <Repeat className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Terdapat <strong>{dueRecurringRules.length}</strong> jadwal transaksi berulang yang
              sudah jatuh tempo.
            </span>
          </div>
          <button
            type="button"
            onClick={runAllDueRecurring}
            className="whitespace-nowrap rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700"
          >
            Catat Sekarang
          </button>
        </div>
      )}

      {/* Instant Filter Chips & Search Bento Card */}
      <div className="bento-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari catatan, kategori, dompet, atau proyek..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition-colors focus:border-indigo-400 focus:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <X className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'semua', label: 'Semua Tipe' },
              { id: 'pemasukan', label: 'Pemasukan' },
              { id: 'pengeluaran', label: 'Pengeluaran' },
              { id: 'transfer', label: 'Transfer & Talangan' },
            ] as const
          ).map((chip) => {
            const active = typeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setTypeFilter(chip.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? chip.id === 'pemasukan'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : chip.id === 'pengeluaran'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : chip.id === 'transfer'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-slate-900 text-white shadow-xs dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {chip.label}
              </button>
            );
          })}

          {categoryFilter !== 'semua' && (
            <button
              type="button"
              onClick={() => setCategoryFilter('semua')}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
            >
              <span>Kategori: {categoryMap.get(categoryFilter)?.name ?? categoryFilter}</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={walletFilter}
            onChange={(e) => setWalletFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="semua">Semua Dompet</option>
            {state.wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="semua">Semua Kategori</option>
            {state.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.workspace === 'pribadi' ? 'Pribadi' : 'Kerja'})
              </option>
            ))}
          </select>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="semua">Semua Proyek</option>
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            aria-label="Dari tanggal"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            aria-label="Sampai tanggal"
          />
        </div>
      </div>

      {/* Filtered Summary Strip + List/Calendar Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
          <span>
            Hasil: <strong className="font-mono text-slate-900 dark:text-white">{filteredTransactions.length}</strong> transaksi
          </span>
          <span>
            Pemasukan:{' '}
            <strong className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatRupiah(summary.income)}
            </strong>
          </span>
          <span>
            Pengeluaran:{' '}
            <strong className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
              {formatRupiah(summary.expense)}
            </strong>
          </span>
          {summary.transfers > 0 && (
            <span>
              Transfer/Reimbursement:{' '}
              <strong className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                {formatRupiah(summary.transfers)}
              </strong>
            </span>
          )}
        </div>

        <div className="inline-flex items-center rounded-xl border border-slate-200/80 bg-white p-1 dark:border-slate-800 dark:bg-[#0b1120]">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              viewMode === 'list'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Daftar
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              viewMode === 'calendar'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            Kalender
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <MoneyCalendarView
          transactions={filteredTransactions}
          allTransactions={state.transactions}
          wallets={state.wallets}
          categories={state.categories}
          recurringRules={state.recurringRules}
          workspaceMode={workspaceMode}
          onAddTransaction={(defaultDate) =>
            openTransactionModal({
              defaultTab: 'manual',
              defaultType: 'pengeluaran',
              defaultWorkspace: workspaceMode === 'pekerjaan' ? 'pekerjaan' : 'pribadi',
              defaultDate,
            })
          }
          onEditTransaction={(tx) => openTransactionModal({ mode: 'edit', transaction: tx })}
        />
      ) : (
      /* Ledger Table */
      <div className="bento-card overflow-hidden">
        {filteredTransactions.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Tidak ada transaksi yang sesuai filter
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Coba ubah kata kunci pencarian atau catat transaksi baru.
            </p>
            <button
              type="button"
              onClick={() => openTransactionModal()}
              className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600"
            >
              Catat Transaksi
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3.5">Tanggal</th>
                  <th className="px-4 py-3.5">Keterangan &amp; Kategori</th>
                  <th className="px-4 py-3.5">Dompet</th>
                  <th className="px-4 py-3.5">Workspace</th>
                  <th className="px-4 py-3.5 text-right">Nominal</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                <AnimatePresence initial={false}>
                  {paginatedTransactions.map((tx) => {
                    const wallet = walletMap.get(tx.walletId);
                    const toWallet = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
                    const category = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                    const project = tx.projectId ? projectMap.get(tx.projectId) : undefined;
                    const isIncome = tx.type === 'pemasukan';
                    const isTransfer = tx.type === 'transfer';

                    return (
                      <motion.tr
                        key={tx.id}
                        layout
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -16 }}
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                          {formatDateID(tx.date)}
                        </td>
                        <td className="max-w-[300px] px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <CategoryBadgeIcon
                              name={isTransfer ? 'transfer' : category?.name}
                              color={isTransfer ? '#6366f1' : category?.color ?? '#64748b'}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                                  {tx.note ||
                                    (isTransfer
                                      ? getTransferSubtypeLabel(tx.transferSubtype)
                                      : category?.name ?? 'Transaksi')}
                                </span>
                                {tx.isRecurring && (
                                  <Repeat
                                    className="h-3.5 w-3.5 shrink-0 text-slate-400"
                                    aria-label="Transaksi berulang"
                                  />
                                )}
                                {tx.source === 'auto_detect' && (
                                  <span
                                    title={tx.notificationSource ? `Terdeteksi otomatis dari ${tx.notificationSource}` : 'Terdeteksi otomatis'}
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
                              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                                {isTransfer
                                  ? getTransferSubtypeLabel(tx.transferSubtype)
                                  : category?.name ?? '-'}
                                {project && (
                                  <span className="font-medium text-indigo-600 dark:text-indigo-400">
                                    {' '}· {project.name}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                          {isTransfer
                            ? `${wallet?.name ?? '-'} → ${toWallet?.name ?? '-'}`
                            : wallet?.name ?? '-'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-xs font-semibold">
                          <span
                            className={
                              tx.workspace === 'pribadi'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-indigo-700 dark:text-indigo-400'
                            }
                          >
                            {tx.workspace === 'pribadi' ? 'Pribadi' : 'Pekerjaan'}
                          </span>
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums ${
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
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                openTransactionModal({ mode: 'edit', transaction: tx })
                              }
                              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              aria-label="Ubah transaksi"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setTxToDelete(tx)}
                              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                              aria-label="Hapus transaksi"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </tbody>
            </table>
            {filteredTransactions.length > PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>
                  Menampilkan{' '}
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {paginatedTransactions.length}
                  </strong>{' '}
                  dari{' '}
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {filteredTransactions.length}
                  </strong>{' '}
                  transaksi
                </span>
                {remainingCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    Muat Lebih Banyak ({Math.min(PAGE_SIZE, remainingCount)} lagi)
                  </button>
                ) : (
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Semua transaksi telah ditampilkan
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      )}

      <ConfirmDialog
        open={Boolean(txToDelete)}
        title="Hapus transaksi ini?"
        description={`Transaksi senilai ${txToDelete ? formatRupiah(txToDelete.amount) : ''} akan dihapus permanen dan saldo dompet akan dihitung ulang secara otomatis.`}
        confirmLabel="Hapus"
        destructive
        onCancel={() => setTxToDelete(null)}
        onConfirm={() => {
          if (txToDelete) {
            deleteTransaction(txToDelete.id);
            setTxToDelete(null);
          }
        }}
      />
    </div>
  );
}
