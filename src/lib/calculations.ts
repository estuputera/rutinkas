import type {
  Category,
  Invoice,
  InvoiceStatus,
  Project,
  Transaction,
  Wallet,
  WorkspaceMode,
} from '../types/finance.ts';
import { daysUntilDate, formatMonthLabel, shiftMonthKey } from './format.ts';

export function computeWalletBalances(
  wallets: Wallet[],
  transactions: Transaction[],
): Map<string, number> {
  const balances = new Map<string, number>();
  for (const w of wallets) {
    balances.set(w.id, w.initialBalance);
  }

  for (const tx of transactions) {
    if (tx.type === 'pemasukan') {
      balances.set(tx.walletId, (balances.get(tx.walletId) ?? 0) + tx.amount);
    } else if (tx.type === 'pengeluaran') {
      balances.set(tx.walletId, (balances.get(tx.walletId) ?? 0) - tx.amount);
    } else if (tx.type === 'transfer') {
      balances.set(tx.walletId, (balances.get(tx.walletId) ?? 0) - tx.amount);
      if (tx.toWalletId) {
        balances.set(tx.toWalletId, (balances.get(tx.toWalletId) ?? 0) + tx.amount);
      }
    }
  }

  return balances;
}

export function filterTransactionsByWorkspace(
  transactions: Transaction[],
  mode: WorkspaceMode,
  wallets: Wallet[],
): Transaction[] {
  if (mode === 'semua') return transactions;
  const walletWs = new Map(wallets.map((w) => [w.id, w.workspace]));
  return transactions.filter((tx) => {
    if (tx.workspace === mode) return true;
    if (tx.type === 'transfer') {
      const fromWs = walletWs.get(tx.walletId);
      const toWs = tx.toWalletId ? walletWs.get(tx.toWalletId) : undefined;
      return fromWs === mode || toWs === mode;
    }
    return false;
  });
}

export function computeMonthlySummary(
  transactions: Transaction[],
  wallets: Wallet[],
  monthKey: string,
  mode: WorkspaceMode,
): {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  netCashFlow: number;
  outstandingTalangan: number;
  totalGajiDrawnThisMonth: number;
} {
  const balances = computeWalletBalances(wallets, transactions);
  const totalBalance = wallets
    .filter((w) => mode === 'semua' || w.workspace === mode)
    .reduce((sum, w) => sum + (balances.get(w.id) ?? 0), 0);

  let monthlyIncome = 0;
  let monthlyExpense = 0;
  let totalTalangan = 0;
  let totalReimbursed = 0;
  let totalGajiDrawnThisMonth = 0;

  for (const tx of transactions) {
    if (tx.type === 'transfer') {
      if (tx.transferSubtype === 'talangan_kerja') {
        totalTalangan += tx.amount;
      } else if (tx.transferSubtype === 'reimbursement') {
        totalReimbursed += tx.amount;
      } else if (tx.transferSubtype === 'tarik_gaji' && tx.date.startsWith(monthKey)) {
        totalGajiDrawnThisMonth += tx.amount;
      }
      // Transfer & reimbursement TIDAK terhitung sebagai pemasukan/pengeluaran agar bebas hitung ganda
      continue;
    }

    if (!tx.date.startsWith(monthKey)) continue;
    if (mode !== 'semua' && tx.workspace !== mode) continue;

    if (tx.type === 'pemasukan') {
      monthlyIncome += tx.amount;
    } else if (tx.type === 'pengeluaran') {
      monthlyExpense += tx.amount;
    }
  }

  return {
    totalBalance,
    monthlyIncome,
    monthlyExpense,
    netCashFlow: monthlyIncome - monthlyExpense,
    outstandingTalangan: Math.max(0, totalTalangan - totalReimbursed),
    totalGajiDrawnThisMonth,
  };
}

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  pemasukan: number;
  pengeluaran: number;
  bersih: number;
}

export function computeCashFlowTrend(
  transactions: Transaction[],
  currentMonthKey: string,
  mode: WorkspaceMode,
  monthsCount = 6,
): MonthlyTrendPoint[] {
  const points: MonthlyTrendPoint[] = [];
  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const mk = shiftMonthKey(currentMonthKey, -i);
    let pemasukan = 0;
    let pengeluaran = 0;

    for (const tx of transactions) {
      if (tx.type === 'transfer') continue;
      if (!tx.date.startsWith(mk)) continue;
      if (mode !== 'semua' && tx.workspace !== mode) continue;
      if (tx.type === 'pemasukan') pemasukan += tx.amount;
      if (tx.type === 'pengeluaran') pengeluaran += tx.amount;
    }

    points.push({
      monthKey: mk,
      label: formatMonthLabel(mk, true),
      pemasukan,
      pengeluaran,
      bersih: pemasukan - pengeluaran,
    });
  }
  return points;
}

export interface CategoryBreakdownItem {
  id: string;
  name: string;
  color: string;
  value: number;
  percentage: number;
}

export function computeExpenseBreakdown(
  transactions: Transaction[],
  categories: Category[],
  monthKey: string,
  mode: WorkspaceMode,
): CategoryBreakdownItem[] {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type !== 'pengeluaran') continue;
    if (!tx.date.startsWith(monthKey)) continue;
    if (mode !== 'semua' && tx.workspace !== mode) continue;
    const key = tx.categoryId ?? 'lainnya';
    totals.set(key, (totals.get(key) ?? 0) + tx.amount);
  }

  const grandTotal = Array.from(totals.values()).reduce((sum, v) => sum + v, 0);
  if (grandTotal === 0) return [];

  return Array.from(totals.entries())
    .map(([id, value]) => {
      const cat = categoryMap.get(id);
      return {
        id,
        name: cat?.name ?? 'Tanpa Kategori',
        color: cat?.color ?? '#64748b',
        value,
        percentage: Math.round((value / grandTotal) * 100),
      };
    })
    .sort((a, b) => b.value - a.value);
}

export interface ProjectMetrics {
  project: Project;
  income: number;
  expense: number;
  netProfit: number;
  budgetUsagePercent: number;
  invoiceTotal: number;
  invoicePaid: number;
  invoiceRemaining: number;
}

export function computeProjectMetrics(
  projects: Project[],
  transactions: Transaction[],
  invoices: Invoice[],
): ProjectMetrics[] {
  return projects.map((project) => {
    let income = 0;
    let expense = 0;

    for (const tx of transactions) {
      if (tx.projectId !== project.id) continue;
      if (tx.type === 'pemasukan') income += tx.amount;
      if (tx.type === 'pengeluaran') expense += tx.amount;
    }

    const projectInvoices = invoices.filter((inv) => inv.projectId === project.id);
    const invoiceTotal = projectInvoices.reduce((s, inv) => s + inv.amount, 0);
    const invoicePaid = projectInvoices.reduce((s, inv) => s + inv.paidAmount, 0);
    const invoiceRemaining = Math.max(0, invoiceTotal - invoicePaid);

    const budgetUsagePercent =
      project.budgetLimit > 0 ? Math.round((expense / project.budgetLimit) * 100) : 0;

    return {
      project,
      income,
      expense,
      netProfit: income - expense,
      budgetUsagePercent,
      invoiceTotal,
      invoicePaid,
      invoiceRemaining,
    };
  });
}

export function getEffectiveInvoiceStatus(invoice: Invoice): InvoiceStatus {
  if (invoice.status === 'lunas' || invoice.paidAmount >= invoice.amount) {
    return 'lunas';
  }
  if (invoice.status === 'draft') {
    return 'draft';
  }
  const days = daysUntilDate(invoice.dueDate);
  if (days < 0) {
    return 'jatuh_tempo';
  }
  if (invoice.paidAmount > 0 || invoice.status === 'dp_masuk') {
    return 'dp_masuk';
  }
  return invoice.status;
}

export function getCategoryMonthlySpent(
  transactions: Transaction[],
  categoryId: string,
  monthKey: string,
): number {
  return transactions
    .filter(
      (tx) =>
        tx.type === 'pengeluaran' &&
        tx.categoryId === categoryId &&
        tx.date.startsWith(monthKey),
    )
    .reduce((sum, tx) => sum + tx.amount, 0);
}
