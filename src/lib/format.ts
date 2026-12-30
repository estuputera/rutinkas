import type {
  Category,
  Project,
  RecurringFrequency,
  Transaction,
  TransferSubtype,
  Wallet,
} from '../types/finance.ts';

let globalPrivacyHidden = false;

export function setPrivacyMode(hidden: boolean): void {
  globalPrivacyHidden = hidden;
}

export function isPrivacyModeEnabled(): boolean {
  return globalPrivacyHidden;
}

export function formatRupiah(
  amount: number,
  showSign = false,
  options?: { forceVisible?: boolean },
): string {
  if (globalPrivacyHidden && !options?.forceVisible) {
    return 'Rp ••••••';
  }
  const abs = Math.round(Math.abs(amount));
  const formatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(abs);
  if (amount < 0) {
    return `-Rp ${formatted}`;
  }
  if (showSign && amount > 0) {
    return `+Rp ${formatted}`;
  }
  return `Rp ${formatted}`;
}

export function formatRupiahCompact(
  amount: number,
  options?: { forceVisible?: boolean },
): string {
  if (globalPrivacyHidden && !options?.forceVisible) {
    return 'Rp •••';
  }
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (abs >= 1_000_000) {
    const val = abs / 1_000_000;
    const str = val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace('.', ',');
    return `${sign}Rp ${str}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}Rp ${Math.round(abs)}`;
}

export function parseRupiahInput(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

export function formatNumberInput(value: number | string): string {
  const digits = String(value).replace(/\D/g, '');
  if (!digits) return '';
  return new Intl.NumberFormat('id-ID').format(parseInt(digits, 10));
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayISO().slice(0, 7);
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1 + deltaMonths, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatDateID(isoDate: string): string {
  if (!isoDate) return '-';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatMonthLabel(monthKey: string, short = false): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  return new Intl.DateTimeFormat('id-ID', {
    month: short ? 'short' : 'long',
    year: short ? '2-digit' : 'numeric',
  }).format(date);
}

export function daysUntilDate(isoDate: string): number {
  const today = getTodayISO();
  const [ty, tm, td] = today.split('-').map(Number);
  const [dy, dm, dd] = isoDate.split('-').map(Number);
  const tDate = new Date(ty, tm - 1, td);
  const dDate = new Date(dy, dm - 1, dd);
  return Math.round((dDate.getTime() - tDate.getTime()) / (1000 * 60 * 60 * 24));
}

export function advanceRecurringDate(isoDate: string, frequency: RecurringFrequency): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  if (frequency === 'mingguan') {
    date.setDate(date.getDate() + 7);
  } else if (frequency === 'bulanan') {
    const targetMonthIndex = m; // 0-indexed next month = m
    const lastDayOfTarget = new Date(y, targetMonthIndex + 1, 0).getDate();
    date.setFullYear(y, targetMonthIndex, Math.min(d, lastDayOfTarget));
  } else {
    const lastDayOfTarget = new Date(y + 1, m, 0).getDate();
    date.setFullYear(y + 1, m - 1, Math.min(d, lastDayOfTarget));
  }
  const ny = date.getFullYear();
  const nm = String(date.getMonth() + 1).padStart(2, '0');
  const nd = String(date.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getTransferSubtypeLabel(subtype?: TransferSubtype): string {
  switch (subtype) {
    case 'talangan_kerja':
      return 'Talangan Pribadi → Kerja';
    case 'reimbursement':
      return 'Reimbursement (Kerja → Pribadi)';
    case 'tarik_gaji':
      return 'Tarik Gaji ke Pribadi';
    default:
      return 'Transfer Antar Dompet';
  }
}

export function escapeCsvCell(value: string | number | undefined): string {
  const text = String(value ?? '');
  if (text.includes(',') || text.includes('"') || text.includes('\n') || text.includes('\r')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function exportTransactionsToCsv(
  transactions: Transaction[],
  wallets: Wallet[],
  categories: Category[],
  projects: Project[],
  fileName = 'laporan-transaksi-sakuharian.csv',
): void {
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
  const projectMap = new Map(projects.map((p) => [p.id, p.name]));

  const headers = [
    'Tanggal',
    'Tipe',
    'Jenis Transfer',
    'Workspace',
    'Dompet Asal',
    'Dompet Tujuan',
    'Kategori',
    'Proyek',
    'Nominal (Rp)',
    'Catatan',
  ];

  const rows = transactions.map((tx) => [
    tx.date,
    tx.type === 'pemasukan'
      ? 'Pemasukan'
      : tx.type === 'pengeluaran'
        ? 'Pengeluaran'
        : 'Transfer',
    tx.type === 'transfer' ? getTransferSubtypeLabel(tx.transferSubtype) : '',
    tx.workspace === 'pribadi' ? 'Pribadi' : 'Pekerjaan',
    walletMap.get(tx.walletId) ?? '-',
    tx.toWalletId ? walletMap.get(tx.toWalletId) ?? '-' : '',
    tx.categoryId ? categoryMap.get(tx.categoryId) ?? '-' : '',
    tx.projectId ? projectMap.get(tx.projectId) ?? '-' : '',
    tx.amount,
    tx.note,
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
