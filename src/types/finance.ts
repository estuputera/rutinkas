import type { NotificationSourceId, ParsedNotificationResult } from '../lib/notificationParser.ts';

export type Workspace = 'pribadi' | 'pekerjaan';
export type WorkspaceMode = 'semua' | Workspace;

export type NavTab =
  | 'dashboard'
  | 'transaksi'
  | 'proyek'
  | 'deteksi'
  | 'introspeksi'
  | 'anggaran'
  | 'misi'
  | 'dompet'
  | 'pengaturan';

export type WalletKind = 'bank' | 'tunai' | 'ewallet' | 'tabungan';

export interface Wallet {
  id: string;
  name: string;
  kind: WalletKind;
  workspace: Workspace;
  initialBalance: number;
  color: string;
  accountHint?: string;
  cardSkinId?: string;
  cardLast4?: string;
}

export type TransactionType = 'pemasukan' | 'pengeluaran' | 'transfer';

export type TransferSubtype =
  | 'biasa'
  | 'talangan_kerja'
  | 'reimbursement'
  | 'tarik_gaji';

export interface Category {
  id: string;
  name: string;
  type: 'pemasukan' | 'pengeluaran';
  workspace: Workspace;
  color: string;
  monthlyBudget?: number; // Khusus pengeluaran pribadi
}

export type TransactionSource = 'manual' | 'scan' | 'smart' | 'template' | 'auto_detect' | 'voice_note';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // integer Rupiah
  type: TransactionType;
  transferSubtype?: TransferSubtype;
  workspace: Workspace;
  walletId: string;
  toWalletId?: string;
  categoryId?: string;
  projectId?: string;
  invoiceId?: string;
  note: string;
  isRecurring?: boolean;
  recurringRuleId?: string;
  source?: TransactionSource;
  notificationSource?: string;
  createdAt: string;
}

export type RecurringFrequency = 'mingguan' | 'bulanan' | 'tahunan';

export interface RecurringRule {
  id: string;
  title: string;
  amount: number;
  type: 'pemasukan' | 'pengeluaran';
  workspace: Workspace;
  walletId: string;
  categoryId: string;
  projectId?: string;
  frequency: RecurringFrequency;
  nextDate: string; // YYYY-MM-DD
  active: boolean;
}

export type ProjectStatus = 'aktif' | 'selesai';

export interface Project {
  id: string;
  name: string;
  clientName: string;
  contractValue: number;
  budgetLimit: number; // batas biaya operasional
  status: ProjectStatus;
  color: string;
  notes: string;
  createdAt: string;
}

export type InvoiceStatus =
  | 'draft'
  | 'terkirim'
  | 'dp_masuk'
  | 'lunas'
  | 'jatuh_tempo';

export interface Invoice {
  id: string;
  invoiceNumber: string;
  projectId: string;
  clientName: string;
  amount: number;
  paidAmount: number;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  status: InvoiceStatus;
  note: string;
}

export interface SinkingFund {
  id: string;
  name: string;
  workspace: Workspace;
  targetAmount: number;
  currentAmount: number;
  targetDate: string; // YYYY-MM-DD
  walletId?: string;
  color: string;
  category: string;
}

export type ThemeMode = 'light' | 'dark';

export interface Settings {
  displayName?: string;
  autoAllocationEnabled: boolean;
  taxAllocationPercent: number;
  equipmentAllocationPercent: number;
  activeWorkspace: WorkspaceMode;
  theme: ThemeMode;
  autoSaveVoice?: boolean;
  hideBalances?: boolean;
}

export interface TransactionFilterPreset {
  categoryId?: string;
  projectId?: string;
  type?: 'semua' | TransactionType;
  monthKey?: string;
}

export type QuickAddTab = 'scan' | 'voice' | 'smart' | 'template' | 'manual';

export interface ReceiptLineItem {
  name: string;
  qty: number;
  price: number;
}

export interface ReceiptScanResult {
  merchant: string;
  date: string;
  totalAmount: number;
  suggestedCategory: string;
  suggestedWorkspace: Workspace;
  items: ReceiptLineItem[];
  confidence: 'tinggi' | 'sedang' | 'rendah';
  source: 'ai' | 'fallback';
  fallbackNotice?: string;
}

export interface TransactionTemplate {
  id: string;
  label: string;
  amount: number;
  type: 'pemasukan' | 'pengeluaran';
  workspace: Workspace;
  walletId: string;
  categoryId: string;
  note: string;
  color: string;
  iconKey?: 'coffee' | 'fuel' | 'food' | 'wifi' | 'tools' | 'zap' | 'shopping' | 'briefcase';
}

export type ChallengeKind =
  | 'streak'
  | 'no_spend'
  | 'budget_cap'
  | 'project_save'
  | 'custom';

export interface Challenge {
  id: string;
  title: string;
  description: string;
  kind: ChallengeKind;
  targetValue: number;
  currentValue: number;
  unitLabel: string;
  rewardPoints: number;
  deadline?: string;
  status: 'active' | 'completed' | 'claimed';
  categoryKeyword?: string;
  /** Anti-cheat: tanggal ISO (YYYY-MM-DD) yang sudah lolos verifikasi check-in harian (maks 1x/hari) */
  checkedDates?: string[];
  /** Tanggal mulai tantangan (YYYY-MM-DD) */
  startedAt?: string;
}

export type RewardUnlockType = 'points' | 'savings' | 'streak';

export interface SelfReward {
  id: string;
  title: string;
  costAmount: number;
  unlockType: RewardUnlockType;
  requiredPoints?: number;
  requiredStreak?: number;
  savedAmount?: number;
  targetSavings?: number;
  claimed: boolean;
  claimedAt?: string;
  note?: string;
  color: string;
}

export interface GamificationState {
  points: number;
  streakFreezes: number;
  maxStreak: number;
  lastLoggedDate?: string;
  loggedDates: string[]; // YYYY-MM-DD
  challenges: Challenge[];
  rewards: SelfReward[];
  rewardPocketBalance: number;
  linkedRewardType?: 'wallet' | 'fund';
  linkedRewardWalletId?: string;
  linkedRewardFundId?: string;
  starterPackV2Applied?: boolean;
  cashWalletSeeded?: boolean;
}

export type AutoDetectMode = 'tanya_dulu' | 'otomatis';
export type DetectedNotificationStatus = 'menunggu' | 'tercatat' | 'diabaikan';

export interface DetectedNotificationLog {
  id: string;
  rawText: string;
  receivedAt: string; // ISO
  timeLabel: string;
  parsed: ParsedNotificationResult;
  status: DetectedNotificationStatus;
  linkedTransactionId?: string;
}

export interface AutoDetectState {
  enabled: boolean;
  mode: AutoDetectMode;
  enabledSources: NotificationSourceId[];
  logs: DetectedNotificationLog[];
  merchantCategoryRules?: Record<string, string>; // key: merchant lowercase, value: categoryId
}

export interface SimulatedPushBanner {
  id: string;
  source: NotificationSourceId;
  rawText: string;
  parsed: ParsedNotificationResult;
  phase: 'scanning' | 'detected' | 'saved' | 'queued';
}

export interface BalanceSheetAssets {
  kasRekening: number;
  sahamIndeks: number;
  reksaDana: number;
  kripto: number;
  properti: number;
  lainnya: number;
}

export interface BalanceSheetSnapshot {
  id: string;
  monthKey: string; // YYYY-MM
  snapshotDate: string; // YYYY-MM-DD
  assets: BalanceSheetAssets;
  liabilities: number;
  netWorth: number;
  causeNote: string;
  nextMonthFocus: string;
}

export type AgeHorizonProfile = 'panjang' | 'menengah' | 'pendek';

export interface AuditChecklistState {
  bebasTawaranPalsu: boolean;
  cekBiayaPengelolaan: boolean;
  lunasiUtangKonsumtif: boolean;
  kartuKreditLunas: boolean;
}

export interface RentVsBuyInputs {
  monthlyRent: number;
  homePrice: number;
  annualMortgageRatePct: number;
  annualTaxAndMaintenancePct: number;
}

export type WishlistCoolingDays = 7 | 14 | 30;
export type WishlistStatus = 'cooling' | 'bought' | 'cancelled';

export interface WishlistItem {
  id: string;
  title: string;
  estimatedPrice: number;
  coolingDays: WishlistCoolingDays;
  createdAt: string; // YYYY-MM-DD
  unlockDate: string; // YYYY-MM-DD
  categoryId?: string;
  walletId?: string;
  note?: string;
  status: WishlistStatus;
  decidedAt?: string;
}

export interface IntrospectionState {
  cutOffDay: number;
  spendingCapAmount: number;
  spendingCapWalletId?: string;
  autoInvestMonthlyAmount: number;
  autoInvestDay: number;
  investedThisMonth: boolean;
  monthlyExtraSavingsTarget?: number;
  extraSavingsDoneMonth?: string; // YYYY-MM
  monthlyReviewDoneMonth?: string; // YYYY-MM
  horizonProfile: AgeHorizonProfile;
  checklist: AuditChecklistState;
  rentVsBuy: RentVsBuyInputs;
  snapshots: BalanceSheetSnapshot[];
  wishlistItems?: WishlistItem[];
}

export interface FinanceState {
  version: number;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  recurringRules: RecurringRule[];
  projects: Project[];
  invoices: Invoice[];
  sinkingFunds: SinkingFund[];
  templates: TransactionTemplate[];
  gamification: GamificationState;
  autoDetect: AutoDetectState;
  introspection: IntrospectionState;
  settings: Settings;
}

export interface TransactionModalPreset {
  mode: 'create' | 'edit';
  defaultTab?: QuickAddTab;
  transaction?: Transaction;
  defaultType?: TransactionType;
  defaultTransferSubtype?: TransferSubtype;
  defaultWorkspace?: Workspace;
  defaultWalletId?: string;
  defaultToWalletId?: string;
  defaultProjectId?: string;
  defaultAmount?: number;
  defaultNote?: string;
  defaultDate?: string;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info' | 'reward';
}

export type DbSyncStatus = 'saved' | 'saving' | 'offline' | 'error';

export interface AllocationSuggestion {
  sourceAmount: number;
  sourceNote: string;
  walletId: string;
  taxAmount: number;
  taxPercent: number;
  equipmentAmount: number;
  equipmentPercent: number;
  netUsable: number;
}
