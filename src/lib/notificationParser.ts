import type { Category, Project, Wallet, Workspace } from '../types/finance.ts';
import { getTodayISO } from './format.ts';

export type NotificationSourceId =
  | 'BCA'
  | 'Mandiri'
  | 'BRI'
  | 'BNI'
  | 'Jago'
  | 'Blu'
  | 'SeaBank'
  | 'Jenius'
  | 'CIMB'
  | 'GoPay'
  | 'OVO'
  | 'DANA'
  | 'ShopeePay'
  | 'QRIS';

export interface NotificationSourceMeta {
  id: NotificationSourceId;
  label: string;
  packageHint: string; // Android NotificationListenerService package name reference
  kind: 'bank' | 'ewallet' | 'qris';
  accent: string;
  defaultSkinId: string;
}

export const NOTIFICATION_SOURCES: NotificationSourceMeta[] = [
  { id: 'BNI', label: 'BNI', packageHint: 'src.com.bni', kind: 'bank', accent: '#006677', defaultSkinId: 'bni_taplus_muda' },
  { id: 'BCA', label: 'BCA', packageHint: 'com.bca', kind: 'bank', accent: '#005caa', defaultSkinId: 'bca_blue_gpn' },
  { id: 'Mandiri', label: 'Mandiri', packageHint: 'id.bmri.livin', kind: 'bank', accent: '#003d79', defaultSkinId: 'mandiri_gold' },
  { id: 'BRI', label: 'BRI', packageHint: 'id.co.bri.brimo', kind: 'bank', accent: '#00529c', defaultSkinId: 'bri_britama' },
  { id: 'Jago', label: 'Bank Jago', packageHint: 'com.jago.digitalBanking', kind: 'bank', accent: '#f59e0b', defaultSkinId: 'bca_gold_mc' },
  { id: 'Blu', label: 'Blu by BCA', packageHint: 'com.bcadigital.blu', kind: 'bank', accent: '#0ea5e9', defaultSkinId: 'bca_xpresi' },
  { id: 'SeaBank', label: 'SeaBank', packageHint: 'id.co.bankbkemobile.digitalbank', kind: 'bank', accent: '#f97316', defaultSkinId: 'ewallet_shopeepay' },
  { id: 'Jenius', label: 'Jenius', packageHint: 'com.btpn.dc', kind: 'bank', accent: '#0284c7', defaultSkinId: 'bca_blue_mc' },
  { id: 'CIMB', label: 'CIMB Niaga', packageHint: 'id.co.cimbniaga.mobile.android', kind: 'bank', accent: '#b91c1c', defaultSkinId: 'mandiri_platinum' },
  { id: 'GoPay', label: 'GoPay', packageHint: 'com.gojek.app', kind: 'ewallet', accent: '#00aa13', defaultSkinId: 'ewallet_gopay' },
  { id: 'OVO', label: 'OVO', packageHint: 'ovo.id', kind: 'ewallet', accent: '#4c3494', defaultSkinId: 'ewallet_ovo' },
  { id: 'DANA', label: 'DANA', packageHint: 'id.dana', kind: 'ewallet', accent: '#118eea', defaultSkinId: 'ewallet_dana' },
  { id: 'ShopeePay', label: 'ShopeePay', packageHint: 'com.shopee.id', kind: 'ewallet', accent: '#ee4d2d', defaultSkinId: 'ewallet_shopeepay' },
  { id: 'QRIS', label: 'QRIS', packageHint: 'any.qris.channel', kind: 'qris', accent: '#334155', defaultSkinId: 'bca_platinum_gpn' },
];

/**
 * Kontrak payload standar untuk integrasi masa depan dengan
 * Android NotificationListenerService (onNotificationPosted).
 */
export interface IncomingNotificationPayload {
  packageName?: string;
  sourceHint?: NotificationSourceId;
  title?: string;
  text: string;
  postedAt?: string; // ISO timestamp
}

export interface ParsedNotificationResult {
  source: NotificationSourceId;
  type: 'pemasukan' | 'pengeluaran';
  amount: number;
  merchant: string;
  note: string;
  suggestedWalletId?: string;
  suggestedCategoryId?: string;
  suggestedCategoryName: string;
  suggestedWorkspace: Workspace;
  suggestedProjectId?: string;
  date: string;
  timeLabel: string;
  rawText: string;
  confidence: 'tinggi' | 'sedang' | 'rendah';
}

export const PRESET_NOTIFICATIONS: Array<{
  id: string;
  source: NotificationSourceId;
  text: string;
  hintLabel: string;
}> = [
  {
    id: 'preset_bca_indomaret',
    source: 'BCA',
    hintLabel: 'BCA · Indomaret',
    text: 'BCA: Pembayaran Rp75.000 di Indomaret berhasil',
  },
  {
    id: 'preset_gopay_kopi',
    source: 'GoPay',
    hintLabel: 'GoPay QRIS · Kopi',
    text: 'GoPay: Pembayaran QRIS Rp28.000 ke Kopi Kenangan berhasil',
  },
  {
    id: 'preset_mandiri_klien',
    source: 'Mandiri',
    hintLabel: 'Mandiri · Transfer Masuk',
    text: 'Mandiri: Transfer masuk Rp2.500.000 dari Klien Website berhasil',
  },
  {
    id: 'preset_dana_pln',
    source: 'DANA',
    hintLabel: 'DANA · PLN Token',
    text: 'DANA: Pembayaran Rp50.000 di PLN/Token Listrik berhasil',
  },
  {
    id: 'preset_ovo_bensin',
    source: 'OVO',
    hintLabel: 'OVO · Bensin',
    text: 'OVO: Transfer keluar Rp120.000 untuk Bensin Pertamina',
  },
  {
    id: 'preset_bni_indomaret',
    source: 'BNI',
    hintLabel: 'BNI · Indomaret',
    text: 'BANK BNI: Rp75.000 KELUAR - Pembayaran di INDOMARET',
  },
];

function formatCurrentTimeLabel(iso?: string): string {
  const dt = iso ? new Date(iso) : new Date();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function detectSource(payload: IncomingNotificationPayload): NotificationSourceId {
  if (payload.sourceHint) return payload.sourceHint;
  const hay = `${payload.packageName ?? ''} ${payload.title ?? ''} ${payload.text}`.toLowerCase();

  if (hay.includes('jago') || hay.includes('com.jago')) return 'Jago';
  if (hay.includes('blu by bca') || hay.includes('bcadigital') || /\bblu\b/.test(hay)) return 'Blu';
  if (hay.includes('seabank') || hay.includes('bankbke')) return 'SeaBank';
  if (hay.includes('jenius') || hay.includes('com.btpn.dc')) return 'Jenius';
  if (hay.includes('cimb') || hay.includes('octo mobile') || hay.includes('octo')) return 'CIMB';
  if (hay.includes('bni') || hay.includes('src.com.bni') || hay.includes('wondr')) return 'BNI';
  if (hay.includes('bca') || hay.includes('com.bca')) return 'BCA';
  if (hay.includes('mandiri') || hay.includes('livin') || hay.includes('bmri')) return 'Mandiri';
  if (hay.includes('bri') || hay.includes('brimo')) return 'BRI';
  if (hay.includes('gopay') || hay.includes('gojek')) return 'GoPay';
  if (hay.includes('ovo')) return 'OVO';
  if (hay.includes('dana')) return 'DANA';
  if (hay.includes('shopeepay') || hay.includes('shopee')) return 'ShopeePay';
  if (hay.includes('qris')) return 'QRIS';
  return 'BCA';
}

function extractAmount(text: string): number {
  const patterns = [
    /(?:rp\.?|idr)\s*(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{1,2})?/i,
    /(\d{1,3}(?:\.\d{3})+)/,
    /(\d+(?:[.,]\d+)?)\s*(jt|juta|rb|ribu|k)\b/i,
  ];

  for (const regex of patterns) {
    const m = text.match(regex);
    if (!m) continue;
    if (m[2]) {
      const num = parseFloat(m[1].replace(',', '.'));
      const unit = m[2].toLowerCase();
      if (unit === 'jt' || unit === 'juta') return Math.round(num * 1_000_000);
      return Math.round(num * 1_000);
    }
    const rawNum = m[1].replace(/[^\d]/g, '');
    const parsed = parseInt(rawNum, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

function extractMerchant(text: string): string {
  const patterns = [
    /\b(?:di|ke|dari|untuk|at|to|from)\s+([A-Za-z0-9/&.'’\- ]{2,42}?)(?:\s+(?:berhasil|sukses|pada|tgl|rp\.?|idr|sebesar|ref|via)\b|[,.!]|$)/i,
  ];
  for (const rx of patterns) {
    const m = text.match(rx);
    if (m?.[1]) {
      const cleaned = m[1].replace(/\s{2,}/g, ' ').trim();
      if (cleaned.length >= 2) {
        return cleaned
          .split(' ')
          .map((w) => (w.length <= 3 && w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
          .join(' ');
      }
    }
  }
  return 'Transaksi Notifikasi';
}

export function parseBankNotification(
  payload: IncomingNotificationPayload,
  wallets: Wallet[],
  categories: Category[],
  projects: Project[],
  merchantCategoryRules?: Record<string, string>,
): ParsedNotificationResult {
  const rawText = payload.text.trim();
  const lower = `${payload.title ?? ''} ${rawText}`.toLowerCase();
  const source = detectSource(payload);
  const amount = extractAmount(rawText);

  // Deteksi tipe transaksi
  const incomeKeywords = [
    'transfer masuk',
    'menerima',
    'diterima',
    'top up masuk',
    'topup masuk',
    'uang masuk',
    'gaji',
    'saldo masuk',
    'kredit masuk',
    'masuk',
  ];
  const expenseKeywords = [
    'pembayaran',
    'transfer keluar',
    'keluar',
    'bayar',
    'qris',
    'pembelian',
    'debit',
    'berhasil',
  ];
  const isIncome =
    incomeKeywords.some((k) => lower.includes(k)) && !lower.includes('keluar');
  const type: 'pemasukan' | 'pengeluaran' = isIncome
    ? 'pemasukan'
    : expenseKeywords.some((k) => lower.includes(k))
      ? 'pengeluaran'
      : 'pengeluaran';

  const merchant = extractMerchant(rawText);

  // Deteksi proyek & workspace berbasis kata kunci (sesuai pilihan user)
  const workKeywords = [
    'klien',
    'client',
    'website',
    'domain',
    'hosting',
    'server',
    'vps',
    'aws',
    'vercel',
    'figma',
    'software',
    'saas',
    'proyek',
    'project',
    'invoice',
    'retainer',
    'operasional',
    'niagahoster',
    'cloudflare',
    'adobe',
    'kantor',
  ];
  const isWork = workKeywords.some((k) => lower.includes(k));
  const suggestedWorkspace: Workspace = isWork ? 'pekerjaan' : 'pribadi';

  let matchedProject: Project | undefined;
  if (isWork) {
    matchedProject =
      projects.find((p) => {
        const words = p.name.toLowerCase().split(/\s+/).filter((w) => w.length >= 4);
        return words.some((w) => lower.includes(w));
      }) ??
      (lower.includes('website') ? projects.find((p) => p.name.toLowerCase().includes('web')) : undefined);
  }

  // Pencocokan dompet berdasarkan sumber notifikasi
  const srcLower = source.toLowerCase();
  let matchedWallet = wallets.find(
    (w) =>
      w.name.toLowerCase().includes(srcLower) ||
      (w.accountHint ?? '').toLowerCase().includes(srcLower) ||
      (w.cardSkinId ?? '').toLowerCase().includes(srcLower),
  );
  if (!matchedWallet) {
    if (['gopay', 'ovo', 'dana', 'shopeepay'].includes(srcLower)) {
      matchedWallet = wallets.find((w) => w.kind === 'ewallet');
    } else if (suggestedWorkspace === 'pekerjaan') {
      matchedWallet = wallets.find((w) => w.workspace === 'pekerjaan' && w.kind === 'bank');
    } else {
      matchedWallet = wallets.find((w) => w.workspace === 'pribadi' && w.kind === 'bank');
    }
  }
  if (!matchedWallet) {
    matchedWallet = wallets[0];
  }

  // Rekomendasi kategori otomatis
  const eligible = categories.filter((c) => c.workspace === suggestedWorkspace && c.type === type);
  const rules: Array<{ pattern: RegExp; match: string; fallbackLabel: string }> = [
    { pattern: /\b(kopi|coffee|kenangan|fore|starbucks|gofood|grabfood|makan|minum|resto|cafe|kafe|nasi|bakso|boba|jajan)\b/, match: 'makan', fallbackLabel: 'Makanan & Minuman' },
    { pattern: /\b(indomaret|alfamart|superindo|hypermart|belanja|shopee|tokopedia|lazada)\b/, match: 'belanja', fallbackLabel: 'Belanja Kebutuhan' },
    { pattern: /\b(pln|token|listrik|pdam|air|wifi|indihome|internet|pulsa|kuota|bpjs|tagihan)\b/, match: 'tagihan', fallbackLabel: 'Tagihan & Utilitas' },
    { pattern: /\b(bensin|pertamina|shell|spbu|bbm|tol|parkir|grab|gojek|ojol|kereta|mrt|transport)\b/, match: 'transport', fallbackLabel: 'Transportasi' },
    { pattern: /\b(domain|hosting|server|vps|aws|cloudflare|vercel|ssl)\b/, match: 'server', fallbackLabel: 'Server & Domain' },
    { pattern: /\b(figma|adobe|saas|software|notion|chatgpt|langganan)\b/, match: 'software', fallbackLabel: 'Software & Langganan' },
    { pattern: /\b(klien|client|website|proyek|project|invoice)\b/, match: 'proyek', fallbackLabel: 'Pembayaran Proyek' },
    { pattern: /\b(retainer|konsultasi|maintenance)\b/, match: 'retainer', fallbackLabel: 'Retainer & Konsultasi' },
    { pattern: /\b(gaji|salary|upah)\b/, match: 'penghasilan', fallbackLabel: 'Penghasilan Tetap' },
  ];

  let matchedCategory: Category | undefined;
  let fallbackCategoryLabel = type === 'pemasukan' ? 'Pemasukan Lain' : 'Belanja';

  // Prioritaskan aturan auto-kategori per merchant yang disimpan pengguna
  if (merchantCategoryRules) {
    const merchantKey = merchant.trim().toLowerCase();
    const mappedCatId =
      merchantCategoryRules[merchantKey] ??
      Object.entries(merchantCategoryRules).find(
        ([k]) => k && (merchantKey.includes(k) || lower.includes(k)),
      )?.[1];
    if (mappedCatId) {
      const ruleCat = categories.find((c) => c.id === mappedCatId);
      if (ruleCat) {
        matchedCategory = ruleCat;
        fallbackCategoryLabel = ruleCat.name;
      }
    }
  }

  if (!matchedCategory) {
    for (const r of rules) {
      if (r.pattern.test(lower)) {
        fallbackCategoryLabel = r.fallbackLabel;
        matchedCategory =
          eligible.find((c) => c.name.toLowerCase().includes(r.match)) ??
          categories.find((c) => c.type === type && c.name.toLowerCase().includes(r.match));
        if (matchedCategory) break;
      }
    }
  }
  if (!matchedCategory) {
    matchedCategory = eligible[0] ?? categories.find((c) => c.type === type);
  }

  const note =
    type === 'pemasukan'
      ? `Transfer masuk dari ${merchant}`
      : `${merchant} — ${matchedCategory?.name.split(' ')[0] ?? fallbackCategoryLabel}`;

  return {
    source,
    type,
    amount,
    merchant,
    note,
    suggestedWalletId: matchedWallet?.id,
    suggestedCategoryId: matchedCategory?.id,
    suggestedCategoryName: matchedCategory?.name ?? fallbackCategoryLabel,
    suggestedWorkspace,
    suggestedProjectId: matchedProject?.id,
    date: payload.postedAt ? payload.postedAt.slice(0, 10) : getTodayISO(),
    timeLabel: formatCurrentTimeLabel(payload.postedAt),
    rawText,
    confidence: amount > 0 && merchant !== 'Transaksi Notifikasi' ? 'tinggi' : amount > 0 ? 'sedang' : 'rendah',
  };
}
