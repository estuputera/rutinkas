import type {
  Category,
  Project,
  ReceiptScanResult,
  TransactionType,
  Wallet,
  Workspace,
} from '../types/finance.ts';
import { getTodayISO } from './format.ts';

export interface ParsedSmartTransaction {
  amount: number;
  type: TransactionType;
  workspace: Workspace;
  walletId?: string;
  categoryId?: string;
  projectId?: string;
  date: string;
  note: string;
  detectedHints: string[];
}

function getRelativeISO(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Parser NLP ringan berbahasa Indonesia untuk input cepat seperti:
 * "makan siang 25rb gopay", "bayar domain 150k proyek website", "terima dp kopi 5jt mandiri"
 */
export function parseSmartInput(
  rawText: string,
  wallets: Wallet[],
  categories: Category[],
  projects: Project[],
): ParsedSmartTransaction {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const detectedHints: string[] = [];

  // 1. Deteksi nominal (jt / juta / rb / ribu / k / angka penuh)
  let amount = 0;
  let matchedAmountToken = '';

  const amountRegex =
    /(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k)\b|(?:rp\.?\s*)?\b(\d{1,3}(?:\.\d{3})+|\d{4,})\b/i;
  const match = text.match(amountRegex);
  if (match) {
    matchedAmountToken = match[0];
    if (match[1] && match[2]) {
      const normalized = match[1].replace(',', '.');
      const num = parseFloat(normalized);
      const unit = match[2].toLowerCase();
      if (unit === 'juta' || unit === 'jt' || unit === 'm') {
        amount = Math.round(num * 1_000_000);
      } else {
        amount = Math.round(num * 1_000);
      }
    } else if (match[3]) {
      amount = parseInt(match[3].replace(/[^\d]/g, ''), 10) || 0;
    }
    if (amount > 0) {
      detectedHints.push('Nominal');
    }
  }

  // 2. Deteksi tanggal ("kemarin", "lusa", "hari ini")
  let date = getTodayISO();
  if (/\bkemarin\b/.test(lower)) {
    date = getRelativeISO(-1);
    detectedHints.push('Kemarin');
  } else if (/\bbesok\b/.test(lower)) {
    date = getRelativeISO(1);
    detectedHints.push('Besok');
  } else if (/\bhari ini\b/.test(lower)) {
    date = getTodayISO();
  }

  // 3. Deteksi tipe transaksi
  let type: TransactionType = 'pengeluaran';
  const incomeKeywords = [
    'terima',
    'dapat',
    'gaji',
    'pemasukan',
    'masuk',
    'transfer masuk',
    'pelunasan',
    'dp masuk',
    'dp ',
    'bonus',
    'cashback',
    'bayaran',
    'fee',
  ];
  const transferKeywords = ['pindah saldo', 'transfer ke', 'top up', 'topup', 'tarik gaji', 'reimburse'];

  if (incomeKeywords.some((k) => lower.includes(k))) {
    type = 'pemasukan';
    detectedHints.push('Pemasukan');
  } else if (transferKeywords.some((k) => lower.includes(k))) {
    type = 'transfer';
    detectedHints.push('Transfer');
  }

  // 4. Deteksi proyek
  let matchedProject: Project | undefined;
  for (const prj of projects) {
    const tokens = prj.name
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 4 && !['website', 'aplikasi', 'redesign', 'proyek', 'project'].includes(t));
    if (lower.includes(prj.name.toLowerCase())) {
      matchedProject = prj;
      break;
    }
    if (tokens.some((t) => lower.includes(t))) {
      matchedProject = prj;
      break;
    }
  }

  // Fallback jika ada kata "proyek website" / "website" / "landing"
  if (!matchedProject && /\b(proyek|project|klien|client|website|domain|hosting|server|figma|aws|vercel|invoice|dp)\b/.test(lower)) {
    if (lower.includes('website') || lower.includes('web')) {
      matchedProject = projects.find((p) => p.name.toLowerCase().includes('web'));
    } else if (lower.includes('klinik') || lower.includes('booking')) {
      matchedProject = projects.find((p) => p.name.toLowerCase().includes('klinik'));
    } else if (lower.includes('brand') || lower.includes('kemasan') || lower.includes('logo')) {
      matchedProject = projects.find((p) => p.name.toLowerCase().includes('brand'));
    }
  }

  // 5. Deteksi workspace
  const workKeywords = [
    'proyek',
    'project',
    'klien',
    'client',
    'domain',
    'hosting',
    'server',
    'vps',
    'aws',
    'vercel',
    'figma',
    'adobe',
    'software',
    'saas',
    'langganan tools',
    'subkontraktor',
    'freelancer',
    'meeting klien',
    'operasional',
    'kantor',
    'invoice',
    'retainer',
    'dp ',
    'kerja',
    'bisnis',
  ];
  const isWork = Boolean(matchedProject) || workKeywords.some((k) => lower.includes(k));
  const workspace: Workspace = isWork ? 'pekerjaan' : 'pribadi';
  if (isWork) {
    detectedHints.push('Pekerjaan');
  }
  if (matchedProject) {
    detectedHints.push(`Proyek: ${matchedProject.name}`);
  }

  // 6. Deteksi dompet
  let matchedWallet: Wallet | undefined;
  const walletAliases: Array<{ pattern: RegExp; matchWallet: (w: Wallet) => boolean }> = [
    { pattern: /\b(gopay|ovo|dana|shopeepay|ewallet|e-wallet|qris)\b/, matchWallet: (w) => w.kind === 'ewallet' || w.name.toLowerCase().includes('wallet') },
    { pattern: /\b(tunai|cash|dompet fisik|uang cash)\b/, matchWallet: (w) => w.kind === 'tunai' || w.name.toLowerCase().includes('tunai') },
    { pattern: /\b(mandiri|operasional|rekening kerja)\b/, matchWallet: (w) => w.name.toLowerCase().includes('operasional') || (w.accountHint ?? '').toLowerCase().includes('mandiri') },
    { pattern: /\b(bca|rekening utama)\b/, matchWallet: (w) => w.name.toLowerCase().includes('utama') || (w.accountHint ?? '').toLowerCase().includes('bca') },
    { pattern: /\b(tabungan|darurat|deposito)\b/, matchWallet: (w) => w.kind === 'tabungan' && w.workspace === workspace },
    { pattern: /\b(pajak|alat|cadangan)\b/, matchWallet: (w) => w.name.toLowerCase().includes('pajak') },
  ];

  for (const w of wallets) {
    if (lower.includes(w.name.toLowerCase())) {
      matchedWallet = w;
      break;
    }
  }
  if (!matchedWallet) {
    for (const rule of walletAliases) {
      if (rule.pattern.test(lower)) {
        matchedWallet = wallets.find(rule.matchWallet);
        if (matchedWallet) break;
      }
    }
  }
  if (!matchedWallet) {
    matchedWallet = wallets.find((w) => w.workspace === workspace) ?? wallets[0];
  } else {
    detectedHints.push(`Dompet: ${matchedWallet.name}`);
  }

  // 7. Deteksi kategori
  let matchedCategory: Category | undefined;
  if (type !== 'transfer') {
    const eligible = categories.filter((c) => c.workspace === workspace && c.type === type);
    const catRules: Array<{ pattern: RegExp; keyword: string }> = [
      { pattern: /\b(makan|minum|kopi|coffee|sarapan|siang|malam|jajan|snack|boba|teh|bakso|nasi|resto|cafe|kafe|indomaret|alfamart)\b/, keyword: 'makan' },
      { pattern: /\b(bensin|pertamina|shell|parkir|tol|grab|gojek|ojek|ojol|kereta|mrt|transjakarta|transport|service motor)\b/, keyword: 'transport' },
      { pattern: /\b(listrik|pln|pdam|air|internet|wifi|indihome|kuota|pulsa|telkomsel|bpjs|sewa|kos|tagihan)\b/, keyword: 'tagihan' },
      { pattern: /\b(belanja|sabun|skincare|baju|sepatu|shopee|tokped|tokopedia|kebutuhan)\b/, keyword: 'belanja' },
      { pattern: /\b(nonton|bioskop|game|netflix|spotify|hiburan|jalan|liburan)\b/, keyword: 'hiburan' },
      { pattern: /\b(obat|apotek|dokter|klinik|rs|vitamin|kesehatan)\b/, keyword: 'kesehatan' },
      { pattern: /\b(domain|hosting|server|vps|aws|gcp|cloudflare|vercel|ssl|email bisnis)\b/, keyword: 'server' },
      { pattern: /\b(figma|adobe|notion|chatgpt|cursor|software|saas|license|lisensi|langganan|tools)\b/, keyword: 'software' },
      { pattern: /\b(subkontraktor|freelancer|copywriter|ilustrator|editor|vendor)\b/, keyword: 'subkontraktor' },
      { pattern: /\b(meeting|klien|akomodasi|transport kerja|coworking)\b/, keyword: 'meeting' },
      { pattern: /\b(retainer|konsultasi|maintenance)\b/, keyword: 'retainer' },
      { pattern: /\b(gaji|salary|upah)\b/, keyword: 'penghasilan' },
      { pattern: /\b(bonus|cashback|hadiah|reward)\b/, keyword: 'cashback' },
    ];

    for (const rule of catRules) {
      if (rule.pattern.test(lower)) {
        matchedCategory = eligible.find((c) => c.name.toLowerCase().includes(rule.keyword));
        if (matchedCategory) break;
      }
    }
    if (!matchedCategory) {
      matchedCategory = eligible[0] ?? categories.find((c) => c.type === type);
    } else {
      detectedHints.push(`Kategori: ${matchedCategory.name}`);
    }
  }

  // 8. Bersihkan catatan agar rapi (huruf kapital awal)
  let cleanNote = text;
  if (matchedAmountToken) {
    cleanNote = cleanNote.replace(matchedAmountToken, '').replace(/\s{2,}/g, ' ').trim();
  }
  cleanNote = cleanNote.replace(/\b(kemarin|hari ini|besok)\b/gi, '').replace(/\s{2,}/g, ' ').trim();
  if (cleanNote.length > 0) {
    cleanNote = cleanNote.charAt(0).toUpperCase() + cleanNote.slice(1);
  } else {
    cleanNote = matchedCategory?.name ?? 'Transaksi cepat';
  }

  return {
    amount,
    type,
    workspace,
    walletId: matchedWallet?.id,
    categoryId: matchedCategory?.id,
    projectId: workspace === 'pekerjaan' ? matchedProject?.id : undefined,
    date,
    note: cleanNote,
    detectedHints,
  };
}

export interface SampleReceiptPreset {
  id: string;
  label: string;
  merchant: string;
  totalAmount: number;
  suggestedCategory: string;
  suggestedWorkspace: Workspace;
  items: { name: string; qty: number; price: number }[];
}

export const SAMPLE_RECEIPTS: SampleReceiptPreset[] = [
  {
    id: 'fore_coffee',
    label: 'Nota Kafe (Fore Coffee)',
    merchant: 'Fore Coffee - Senopati',
    totalAmount: 78000,
    suggestedCategory: 'Makanan & Minuman',
    suggestedWorkspace: 'pribadi',
    items: [
      { name: 'Iced Aren Latte (L)', qty: 1, price: 32000 },
      { name: 'Butter Croissant', qty: 1, price: 28000 },
      { name: 'Pajak & Layanan (PB1)', qty: 1, price: 18000 },
    ],
  },
  {
    id: 'indomaret',
    label: 'Struk Belanja (Indomaret)',
    merchant: 'Indomaret Fresh',
    totalAmount: 142500,
    suggestedCategory: 'Belanja Kebutuhan',
    suggestedWorkspace: 'pribadi',
    items: [
      { name: 'Air Mineral Galon 19L', qty: 1, price: 22500 },
      { name: 'Susu UHT Full Cream 1L', qty: 2, price: 42000 },
      { name: 'Sabun & Kebutuhan Rumah', qty: 1, price: 54000 },
      { name: 'Roti Tawar Gandum', qty: 1, price: 24000 },
    ],
  },
  {
    id: 'niagahoster',
    label: 'Invoice Domain (Kerja)',
    merchant: 'Niagahoster / Cloud Hosting',
    totalAmount: 249000,
    suggestedCategory: 'Server & Domain',
    suggestedWorkspace: 'pekerjaan',
    items: [
      { name: 'Perpanjangan Domain .com', qty: 1, price: 189000 },
      { name: 'Biaya Layanan & PPN 11%', qty: 1, price: 60000 },
    ],
  },
  {
    id: 'pertamina',
    label: 'Struk BBM (Pertamina)',
    merchant: 'SPBU Pertamina 31.124',
    totalAmount: 100000,
    suggestedCategory: 'Transportasi',
    suggestedWorkspace: 'pribadi',
    items: [{ name: 'Pertamax RON 92 (7,6L)', qty: 1, price: 100000 }],
  },
];

/**
 * Fallback simulasi pintar saat API key belum dikonfigurasi atau pengguna mencoba nota contoh.
 */
export function buildFallbackReceiptResult(
  presetId?: string,
  fileName?: string,
  notice?: string,
): ReceiptScanResult {
  let chosen = SAMPLE_RECEIPTS[0];
  if (presetId) {
    chosen = SAMPLE_RECEIPTS.find((s) => s.id === presetId) ?? SAMPLE_RECEIPTS[0];
  } else if (fileName) {
    const f = fileName.toLowerCase();
    if (f.includes('bensin') || f.includes('spbu') || f.includes('pertamina') || f.includes('bbm')) {
      chosen = SAMPLE_RECEIPTS[3];
    } else if (f.includes('domain') || f.includes('hosting') || f.includes('server') || f.includes('invoice')) {
      chosen = SAMPLE_RECEIPTS[2];
    } else if (f.includes('indo') || f.includes('alfa') || f.includes('super') || f.includes('mart') || f.includes('belanja')) {
      chosen = SAMPLE_RECEIPTS[1];
    } else {
      const idx = fileName.length % SAMPLE_RECEIPTS.length;
      chosen = SAMPLE_RECEIPTS[idx];
    }
  }

  return {
    merchant: chosen.merchant,
    date: getTodayISO(),
    totalAmount: chosen.totalAmount,
    suggestedCategory: chosen.suggestedCategory,
    suggestedWorkspace: chosen.suggestedWorkspace,
    items: chosen.items,
    confidence: 'sedang',
    source: 'fallback',
    fallbackNotice:
      notice ??
      'Mode Simulasi Pintar aktif — Anda bisa mengedit seluruh hasil ekstraksi sebelum menyimpan.',
  };
}
