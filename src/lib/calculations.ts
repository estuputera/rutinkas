import type {
  Category,
  Invoice,
  InvoiceStatus,
  Project,
  RecurringRule,
  Transaction,
  Wallet,
  WorkspaceMode,
} from '../types/finance.ts';
import {
  advanceRecurringDate,
  daysUntilDate,
  formatDateID,
  formatMonthLabel,
  formatRupiah,
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from './format.ts';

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

export interface DailySafeToSpendResult {
  configured: boolean;
  monthKey: string;
  spendingCapAmount: number;
  spentThisMonth: number;
  remainingCap: number;
  upcomingRecurringTotal: number;
  upcomingRecurringCount: number;
  poolAfterRecurring: number;
  daysLeftInclusive: number;
  dailySafeAmount: number;
  isDeficit: boolean;
}

export function computeDailySafeToSpend(
  transactions: Transaction[],
  recurringRules: RecurringRule[],
  spendingCapAmount: number,
  spendingCapWalletId?: string,
  referenceDateISO?: string,
): DailySafeToSpendResult {
  const todayISO = referenceDateISO ?? getTodayISO();
  const monthKey = todayISO.slice(0, 7) || getCurrentMonthKey();
  const [year, month, day] = todayISO.split('-').map(Number);
  const daysInMonth = year && month ? new Date(year, month, 0).getDate() : 30;
  const currentDay = day || 1;
  const daysLeftInclusive = Math.max(1, daysInMonth - currentDay + 1);
  const monthEndISO = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`;

  if (!spendingCapAmount || spendingCapAmount <= 0) {
    return {
      configured: false,
      monthKey,
      spendingCapAmount: 0,
      spentThisMonth: 0,
      remainingCap: 0,
      upcomingRecurringTotal: 0,
      upcomingRecurringCount: 0,
      poolAfterRecurring: 0,
      daysLeftInclusive,
      dailySafeAmount: 0,
      isDeficit: false,
    };
  }

  const spentThisMonth = transactions
    .filter(
      (tx) =>
        tx.type === 'pengeluaran' &&
        tx.date.startsWith(monthKey) &&
        (spendingCapWalletId
          ? tx.walletId === spendingCapWalletId
          : tx.workspace === 'pribadi'),
    )
    .reduce((sum, tx) => sum + tx.amount, 0);

  const remainingCap = spendingCapAmount - spentThisMonth;

  let upcomingRecurringTotal = 0;
  let upcomingRecurringCount = 0;

  for (const rule of recurringRules) {
    if (!rule.active || rule.type !== 'pengeluaran' || rule.workspace !== 'pribadi') continue;
    let nextDate = rule.nextDate;
    let safety = 0;
    while (nextDate && nextDate <= monthEndISO && safety < 6) {
      if (nextDate >= todayISO) {
        upcomingRecurringTotal += rule.amount;
        upcomingRecurringCount += 1;
      }
      const advanced = advanceRecurringDate(nextDate, rule.frequency);
      if (advanced <= nextDate) break;
      nextDate = advanced;
      safety += 1;
    }
  }

  const poolAfterRecurring = remainingCap - upcomingRecurringTotal;
  const dailySafeAmount = Math.floor(poolAfterRecurring / daysLeftInclusive);

  return {
    configured: true,
    monthKey,
    spendingCapAmount,
    spentThisMonth,
    remainingCap,
    upcomingRecurringTotal,
    upcomingRecurringCount,
    poolAfterRecurring,
    daysLeftInclusive,
    dailySafeAmount,
    isDeficit: dailySafeAmount < 0,
  };
}

export interface SurvivalRunwayResult {
  liquidPersonalBalance: number;
  avgMonthlyPersonalExpense: number;
  monthsSampled: number;
  sampledMonths: string[];
  hasHistory: boolean;
  runwayDays: number | null;
  runwayMonths: number | null;
}

const LIQUID_WALLET_KINDS = new Set<Wallet['kind']>(['bank', 'tunai', 'ewallet', 'tabungan']);

export function computeSurvivalRunway(
  wallets: Wallet[],
  transactions: Transaction[],
): SurvivalRunwayResult {
  const balances = computeWalletBalances(wallets, transactions);
  const liquidPersonalBalance = wallets
    .filter((w) => w.workspace === 'pribadi' && LIQUID_WALLET_KINDS.has(w.kind))
    .reduce((sum, w) => sum + (balances.get(w.id) ?? 0), 0);

  const expenseByMonth = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type !== 'pengeluaran' || tx.workspace !== 'pribadi') continue;
    const mk = tx.date.slice(0, 7);
    if (!mk || mk.length !== 7) continue;
    expenseByMonth.set(mk, (expenseByMonth.get(mk) ?? 0) + tx.amount);
  }

  const activeMonths = Array.from(expenseByMonth.entries())
    .filter(([, total]) => total > 0)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 3);

  if (activeMonths.length === 0) {
    return {
      liquidPersonalBalance,
      avgMonthlyPersonalExpense: 0,
      monthsSampled: 0,
      sampledMonths: [],
      hasHistory: false,
      runwayDays: null,
      runwayMonths: null,
    };
  }

  const totalSampledExpense = activeMonths.reduce((sum, [, val]) => sum + val, 0);
  const avgMonthlyPersonalExpense = Math.round(totalSampledExpense / activeMonths.length);
  if (avgMonthlyPersonalExpense <= 0) {
    return {
      liquidPersonalBalance,
      avgMonthlyPersonalExpense: 0,
      monthsSampled: activeMonths.length,
      sampledMonths: activeMonths.map(([mk]) => mk),
      hasHistory: false,
      runwayDays: null,
      runwayMonths: null,
    };
  }

  const runwayDays = Math.max(0, Math.round((liquidPersonalBalance / avgMonthlyPersonalExpense) * 30));
  const runwayMonths = Math.round((runwayDays / 30) * 10) / 10;

  return {
    liquidPersonalBalance,
    avgMonthlyPersonalExpense,
    monthsSampled: activeMonths.length,
    sampledMonths: activeMonths.map(([mk]) => mk),
    hasHistory: true,
    runwayDays,
    runwayMonths,
  };
}

export function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('08')) return `62${digits.slice(1)}`;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8') && digits.length >= 8) return `62${digits}`;
  return digits;
}

export function buildInvoiceWhatsAppMessage(params: {
  invoice: Invoice;
  projectName?: string;
  senderName?: string;
  paymentWallet?: Wallet;
}): string {
  const { invoice, projectName, senderName, paymentWallet } = params;
  const remaining = Math.max(0, invoice.amount - invoice.paidAmount);
  const isPaid = getEffectiveInvoiceStatus(invoice) === 'lunas' || remaining === 0;

  const lines: string[] = [
    `Halo ${invoice.clientName},`,
    '',
    isPaid
      ? `Terima kasih atas pembayaran untuk invoice berikut:`
      : `Berikut rincian tagihan invoice kami:`,
    `• No. Invoice: ${invoice.invoiceNumber}`,
    ...(projectName ? [`• Proyek: ${projectName}`] : []),
    `• Total Tagihan: ${formatRupiah(invoice.amount, false, { forceVisible: true })}`,
    ...(invoice.paidAmount > 0 ? [`• Sudah Dibayar: ${formatRupiah(invoice.paidAmount, false, { forceVisible: true })}`] : []),
    ...(isPaid
      ? [`• Status: LUNAS`]
      : [
          `• Sisa Pembayaran: *${formatRupiah(remaining, false, { forceVisible: true })}*`,
          `• Jatuh Tempo: ${formatDateID(invoice.dueDate)}`,
        ]),
  ];

  if (!isPaid && paymentWallet) {
    lines.push('');
    lines.push('Pembayaran dapat ditransfer ke:');
    lines.push(`• ${paymentWallet.name}${paymentWallet.accountHint ? ` — ${paymentWallet.accountHint}` : ''}`);
    if (paymentWallet.cardLast4) {
      lines.push(`• Akhir nomor/rek: •••• ${paymentWallet.cardLast4}`);
    }
  }

  if (invoice.note) {
    lines.push('');
    lines.push(`Catatan: ${invoice.note}`);
  }

  lines.push('');
  lines.push(senderName ? `Terima kasih,\n${senderName}` : 'Terima kasih atas kerja samanya.');
  return lines.join('\n');
}

export function buildInvoiceWhatsAppUrl(phoneRaw: string, message: string): string {
  const normalized = normalizeWhatsAppPhone(phoneRaw);
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

