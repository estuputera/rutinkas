import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import {
  computeProjectMetrics,
  getCategoryMonthlySpent,
} from '../../lib/calculations.ts';
import {
  daysUntilDate,
  formatDateID,
  formatMonthLabel,
  formatNumberInput,
  formatRupiah,
  getCurrentMonthKey,
  parseRupiahInput,
  shiftMonthKey,
} from '../../lib/format.ts';
import type { Category, Project, SinkingFund, Workspace } from '../../types/finance.ts';
import { WishlistCoolingSection } from '../budgets/WishlistCoolingSection.tsx';
import { CategoryBadgeIcon } from '../ui/CategoryIcon.tsx';
import { CircularProgress } from '../ui/CircularProgress.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

const FUND_COLORS = ['#059669', '#0ea5e9', '#4f46e5', '#7c3aed', '#d97706', '#e11d48'];

export function BudgetsGoalsView() {
  const {
    state,
    workspaceMode,
    updateCategory,
    updateProject,
    addSinkingFund,
    updateSinkingFund,
    deleteSinkingFund,
    adjustSinkingFund,
  } = useFinance();

  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey());
  const [editingBudgetCat, setEditingBudgetCat] = useState<Category | null>(null);
  const [budgetInput, setBudgetInput] = useState('');
  const [editingBudgetProject, setEditingBudgetProject] = useState<Project | null>(null);
  const [projectBudgetInput, setProjectBudgetInput] = useState('');

  const [fundModal, setFundModal] = useState<{ open: boolean; editing?: SinkingFund }>({
    open: false,
  });
  const [fundName, setFundName] = useState('');
  const [fundCategory, setFundCategory] = useState('Darurat');
  const [fundWorkspace, setFundWorkspace] = useState<Workspace>('pribadi');
  const [fundTarget, setFundTarget] = useState('');
  const [fundCurrent, setFundCurrent] = useState('');
  const [fundDate, setFundDate] = useState('');
  const [fundWalletId, setFundWalletId] = useState('');
  const [fundColor, setFundColor] = useState(FUND_COLORS[0]);

  const [adjustModal, setAdjustModal] = useState<{
    fund: SinkingFund;
    direction: 'add' | 'withdraw';
  } | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustWalletId, setAdjustWalletId] = useState('');
  const [createTransferLog, setCreateTransferLog] = useState(true);

  const [fundToDelete, setFundToDelete] = useState<SinkingFund | null>(null);

  const personalExpenseCategories = useMemo(
    () =>
      state.categories.filter(
        (c) => c.workspace === 'pribadi' && c.type === 'pengeluaran',
      ),
    [state.categories],
  );

  const projectMetrics = useMemo(
    () => computeProjectMetrics(state.projects, state.transactions, state.invoices),
    [state.projects, state.transactions, state.invoices],
  );

  const visibleFunds = useMemo(
    () =>
      state.sinkingFunds.filter(
        (f) => workspaceMode === 'semua' || f.workspace === workspaceMode,
      ),
    [state.sinkingFunds, workspaceMode],
  );

  const totalBudget = personalExpenseCategories.reduce(
    (sum, c) => sum + (c.monthlyBudget ?? 0),
    0,
  );
  const totalBudgetSpent = personalExpenseCategories.reduce(
    (sum, c) =>
      sum + getCategoryMonthlySpent(state.transactions, c.id, selectedMonth),
    0,
  );

  const openBudgetEditor = (cat: Category) => {
    setEditingBudgetCat(cat);
    setBudgetInput(cat.monthlyBudget ? formatNumberInput(cat.monthlyBudget) : '');
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBudgetCat) return;
    updateCategory(editingBudgetCat.id, {
      monthlyBudget: parseRupiahInput(budgetInput),
    });
    setEditingBudgetCat(null);
  };

  const handleSaveProjectBudget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBudgetProject) return;
    updateProject(editingBudgetProject.id, {
      budgetLimit: parseRupiahInput(projectBudgetInput),
    });
    setEditingBudgetProject(null);
  };

  const openFundForm = (editing?: SinkingFund) => {
    if (editing) {
      setFundName(editing.name);
      setFundCategory(editing.category);
      setFundWorkspace(editing.workspace);
      setFundTarget(formatNumberInput(editing.targetAmount));
      setFundCurrent(formatNumberInput(editing.currentAmount));
      setFundDate(editing.targetDate);
      setFundWalletId(editing.walletId ?? '');
      setFundColor(editing.color);
    } else {
      setFundName('');
      setFundCategory(workspaceMode === 'pekerjaan' ? 'Peralatan' : 'Darurat');
      setFundWorkspace(workspaceMode === 'pekerjaan' ? 'pekerjaan' : 'pribadi');
      setFundTarget('');
      setFundCurrent('0');
      const d = new Date();
      d.setMonth(d.getMonth() + 6);
      setFundDate(d.toISOString().slice(0, 10));
      setFundWalletId(state.wallets[0]?.id ?? '');
      setFundColor(FUND_COLORS[state.sinkingFunds.length % FUND_COLORS.length]);
    }
    setFundModal({ open: true, editing });
  };

  const handleFundSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmount = parseRupiahInput(fundTarget);
    if (!fundName.trim() || targetAmount <= 0) return;

    const payload = {
      name: fundName.trim(),
      category: fundCategory.trim() || 'Umum',
      workspace: fundWorkspace,
      targetAmount,
      currentAmount: parseRupiahInput(fundCurrent),
      targetDate: fundDate,
      walletId: fundWalletId || undefined,
      color: fundColor,
    };

    if (fundModal.editing) {
      updateSinkingFund(fundModal.editing.id, payload);
    } else {
      addSinkingFund(payload);
    }
    setFundModal({ open: false });
  };

  const openAdjust = (fund: SinkingFund, direction: 'add' | 'withdraw') => {
    setAdjustModal({ fund, direction });
    setAdjustAmount('');
    const sourceWallet =
      state.wallets.find(
        (w) => w.workspace === fund.workspace && w.id !== fund.walletId,
      ) ?? state.wallets.find((w) => w.id !== fund.walletId);
    setAdjustWalletId(sourceWallet?.id ?? '');
    setCreateTransferLog(Boolean(sourceWallet && fund.walletId && sourceWallet.id !== fund.walletId));
  };

  const handleAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModal) return;
    const raw = parseRupiahInput(adjustAmount);
    if (raw <= 0) return;
    const delta = adjustModal.direction === 'add' ? raw : -raw;
    adjustSinkingFund(adjustModal.fund.id, delta, adjustWalletId || undefined, createTransferLog);
    setAdjustModal(null);
  };

  return (
    <div className="space-y-7">
      {/* Personal Monthly Budgets */}
      {workspaceMode !== 'pekerjaan' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Anggaran Bulanan Pribadi
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Terpakai{' '}
                <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {formatRupiah(totalBudgetSpent)}
                </strong>{' '}
                dari batas{' '}
                <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {formatRupiah(totalBudget)}
                </strong>
              </p>
            </div>

            <div className="inline-flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 dark:border-slate-800 dark:bg-[#0b1120]">
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[126px] text-center text-xs font-semibold text-slate-800 dark:text-slate-200">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {personalExpenseCategories.map((cat) => {
              const spent = getCategoryMonthlySpent(state.transactions, cat.id, selectedMonth);
              const budget = cat.monthlyBudget ?? 0;
              return (
                <div key={cat.id} className="bento-card p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <CategoryBadgeIcon name={cat.name} color={cat.color} size="sm" />
                      <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {cat.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openBudgetEditor(cat)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Atur</span>
                    </button>
                  </div>

                  <div className="mb-2 flex items-baseline justify-between text-xs">
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatRupiah(spent)}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {budget > 0 ? `Batas ${formatRupiah(budget)}` : 'Belum ada batas'}
                    </span>
                  </div>

                  {budget > 0 ? (
                    <ProgressBar value={spent} max={budget} mode="budget" showLabel />
                  ) : (
                    <p className="text-xs text-slate-400">
                      Klik &ldquo;Atur&rdquo; untuk menetapkan batas anggaran bulanan.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Project Cost Limits */}
      {workspaceMode !== 'pribadi' && projectMetrics.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Batas Biaya Operasional Proyek
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hover progress bar untuk melihat sisa anggaran tiap proyek.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {projectMetrics.map(({ project, expense }) => (
              <div key={project.id} className="bento-card p-5">
                <div className="mb-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {project.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{project.clientName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBudgetProject(project);
                      setProjectBudgetInput(
                        project.budgetLimit ? formatNumberInput(project.budgetLimit) : '',
                      );
                    }}
                    className="rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                  >
                    Ubah Batas
                  </button>
                </div>
                <div className="mb-2 flex items-baseline justify-between text-xs">
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatRupiah(expense)}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Batas {formatRupiah(project.budgetLimit)}
                  </span>
                </div>
                <ProgressBar
                  value={expense}
                  max={project.budgetLimit || 1}
                  mode="budget"
                  showLabel
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sinking Funds with Circular Progress Rings */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Kantong Target Tabungan (Sinking Funds)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Visualisasi progres melingkar &amp; sisa hari menuju target tabungan Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openFundForm()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Target Baru</span>
          </button>
        </div>

        {visibleFunds.length === 0 ? (
          <div className="bento-card border-dashed px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Belum ada kantong target tabungan
            </p>
            <button
              type="button"
              onClick={() => openFundForm()}
              className="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-indigo-600"
            >
              Buat Target Pertama
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {visibleFunds.map((fund) => {
              const remaining = Math.max(0, fund.targetAmount - fund.currentAmount);
              const daysLeft = daysUntilDate(fund.targetDate);
              return (
                <div key={fund.id} className="bento-card p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <CircularProgress
                        value={fund.currentAmount}
                        max={fund.targetAmount}
                        color={fund.color}
                        size={68}
                        strokeWidth={6}
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {fund.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {fund.category} ·{' '}
                          <span
                            className={
                              fund.workspace === 'pribadi'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-indigo-600 dark:text-indigo-400'
                            }
                          >
                            {fund.workspace === 'pribadi' ? 'Pribadi' : 'Pekerjaan'}
                          </span>
                        </p>
                        <p className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatRupiah(fund.currentAmount)}
                        </p>
                        <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          Target {formatRupiah(fund.targetAmount)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openFundForm(fund)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                        aria-label="Ubah target"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFundToDelete(fund)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                        aria-label="Hapus target"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4">
                    <ProgressBar
                      value={fund.currentAmount}
                      max={fund.targetAmount}
                      mode="goal"
                      customColor={fund.color}
                      tooltipDetail={
                        remaining > 0
                          ? `Kurang ${formatRupiah(remaining)} · ${daysLeft >= 0 ? `${daysLeft} hari tersisa` : `Lewat ${Math.abs(daysLeft)} hari`}`
                          : 'Target telah tercapai!'
                      }
                      heightClass="h-2"
                    />
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDateID(fund.targetDate)} ·{' '}
                      {daysLeft >= 0 ? `${daysLeft} hari lagi` : `Lewat ${Math.abs(daysLeft)} hari`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openAdjust(fund, 'withdraw')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Minus className="h-3 w-3" />
                        <span>Tarik</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAdjust(fund, 'add')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Setor</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Wishlist Cooling-Off (7/14/30 hari) */}
      {workspaceMode !== 'pekerjaan' && <WishlistCoolingSection />}

      {/* Modals */}
      {editingBudgetCat && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Atur Anggaran Bulanan</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{editingBudgetCat.name}</p>
            <form onSubmit={handleSaveBudget} className="mt-4 space-y-4">
              <input
                inputMode="numeric"
                value={budgetInput}
                onChange={(e) => setBudgetInput(formatNumberInput(e.target.value))}
                placeholder="0"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                autoFocus
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBudgetCat(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button type="submit" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-indigo-600">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingBudgetProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Ubah Batas Biaya Proyek</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{editingBudgetProject.name}</p>
            <form onSubmit={handleSaveProjectBudget} className="mt-4 space-y-4">
              <input
                inputMode="numeric"
                value={projectBudgetInput}
                onChange={(e) => setProjectBudgetInput(formatNumberInput(e.target.value))}
                placeholder="0"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                autoFocus
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBudgetProject(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {fundModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {fundModal.editing ? 'Ubah Target Tabungan' : 'Target Tabungan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFundModal({ open: false })}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleFundSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Nama Target</label>
                <input
                  required
                  value={fundName}
                  onChange={(e) => setFundName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Ruang Kerja</label>
                  <select
                    value={fundWorkspace}
                    onChange={(e) => setFundWorkspace(e.target.value as Workspace)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="pribadi">Pribadi</option>
                    <option value="pekerjaan">Pekerjaan</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Kategori</label>
                  <input
                    value={fundCategory}
                    onChange={(e) => setFundCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Target (Rp)</label>
                  <input
                    required
                    inputMode="numeric"
                    value={fundTarget}
                    onChange={(e) => setFundTarget(formatNumberInput(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Terkumpul (Rp)</label>
                  <input
                    inputMode="numeric"
                    value={fundCurrent}
                    onChange={(e) => setFundCurrent(formatNumberInput(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Target Tanggal</label>
                  <input
                    type="date"
                    value={fundDate}
                    onChange={(e) => setFundDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Dompet Penyimpan</label>
                  <select
                    value={fundWalletId}
                    onChange={(e) => setFundWalletId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">Tanpa tautan</option>
                    {state.wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                {FUND_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setFundColor(c)}
                    className={`h-6 w-6 rounded-full ${
                      fundColor === c ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFundModal({ open: false })}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button type="submit" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-indigo-600">
                  Simpan Target
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {adjustModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {adjustModal.direction === 'add' ? 'Setor ke Target' : 'Tarik dari Target'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{adjustModal.fund.name}</p>
            <form onSubmit={handleAdjustSubmit} className="mt-4 space-y-3.5">
              <input
                required
                inputMode="numeric"
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(formatNumberInput(e.target.value))}
                placeholder="0"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                autoFocus
              />
              {adjustModal.fund.walletId && (
                <>
                  <select
                    value={adjustWalletId}
                    onChange={(e) => setAdjustWalletId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">Hanya perbarui saldo target</option>
                    {state.wallets
                      .filter((w) => w.id !== adjustModal.fund.walletId)
                      .map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                  </select>
                  {adjustWalletId && (
                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <input
                        type="checkbox"
                        checked={createTransferLog}
                        onChange={(e) => setCreateTransferLog(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      Catat sebagai transfer antar dompet otomatis
                    </label>
                  )}
                </>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustModal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={`rounded-xl px-4 py-2 text-sm font-semibold text-white ${
                    adjustModal.direction === 'add' ? 'bg-emerald-600' : 'bg-slate-900 dark:bg-indigo-600'
                  }`}
                >
                  {adjustModal.direction === 'add' ? 'Setor Dana' : 'Tarik Dana'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(fundToDelete)}
        title="Hapus target tabungan?"
        description={`Target "${fundToDelete?.name}" akan dihapus dari daftar Sinking Funds (saldo dompet tidak berubah).`}
        confirmLabel="Hapus"
        destructive
        onCancel={() => setFundToDelete(null)}
        onConfirm={() => {
          if (fundToDelete) deleteSinkingFund(fundToDelete.id);
          setFundToDelete(null);
        }}
      />
    </div>
  );
}
