import type { Category, Project, Wallet, Workspace } from '../types/finance.ts';
import { getTodayISO } from './format.ts';

export interface ParsedVoiceTransaction {
  transcript: string;
  type: 'pemasukan' | 'pengeluaran';
  amount: number;
  note: string;
  workspace: Workspace;
  walletId?: string;
  categoryId?: string;
  categoryName: string;
  projectId?: string;
  date: string;
  isYesterday: boolean;
  confidence: {
    amount: boolean;
    wallet: boolean;
    category: boolean;
    workspace: boolean;
    date: boolean;
  };
}

export const VOICE_EXAMPLES: Array<{ id: string; text: string; tag: string }> = [
  {
    id: 'vn_makan',
    text: 'Habis beli makan siang 25 ribu pakai GoPay',
    tag: 'Pribadi · GoPay',
  },
  {
    id: 'vn_proyek',
    text: 'Dapat bayaran proyek website 2 juta masuk BNI',
    tag: 'Pekerjaan · BNI',
  },
  {
    id: 'vn_bensin',
    text: 'Isi bensin 50 ribu tunai',
    tag: 'Pribadi · Tunai',
  },
  {
    id: 'vn_domain',
    text: 'Bayar domain 150 ribu buat proyek klien',
    tag: 'Pekerjaan · Domain',
  },
];

function getYesterdayISO(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const INDONESIAN_UNITS: Record<string, number> = {
  nol: 0,
  satu: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
  sepuluh: 10,
  sebelas: 11,
};

function parseIndonesianWordAmount(text: string): number {
  const normalized = text
    .toLowerCase()
    .replace(/\bsetengah\s+juta\b/g, ' 500000 ')
    .replace(/\bsejuta\b/g, ' satu juta ')
    .replace(/\bseribu\b/g, ' satu ribu ')
    .replace(/\bseratus\b/g, ' satu ratus ');

  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  let total = 0;
  let current = 0;
  let sawNumberWord = false;

  for (const tok of tokens) {
    if (tok in INDONESIAN_UNITS) {
      current += INDONESIAN_UNITS[tok];
      sawNumberWord = true;
    } else if (tok === 'belas') {
      const teenBase = current % 10;
      current = current - teenBase + (teenBase > 0 ? teenBase + 10 : 11);
      sawNumberWord = true;
    } else if (tok === 'puluh') {
      const tensBase = current % 10 || 1;
      current = current - (current % 10) + tensBase * 10;
      sawNumberWord = true;
    } else if (tok === 'ratus') {
      const hundredsBase = current % 10 || 1;
      current = current - (current % 10) + hundredsBase * 100;
      sawNumberWord = true;
    } else if (tok === 'ribu') {
      const mult = current > 0 ? current : 1;
      total += mult * 1_000;
      current = 0;
      sawNumberWord = true;
    } else if (tok === 'juta') {
      const mult = current > 0 ? current : 1;
      total += mult * 1_000_000;
      current = 0;
      sawNumberWord = true;
    } else if (/^\d+$/.test(tok) && Number(tok) >= 1000 && !sawNumberWord) {
      // biarkan ditangani extractor angka
      continue;
    } else if (sawNumberWord && (total > 0 || current > 0)) {
      // berhenti setelah blok angka kata selesai agar kata lain tidak merusak hasil
      if (total >= 1_000 || current >= 1_000) break;
      total = 0;
      current = 0;
      sawNumberWord = false;
    }
  }

  const candidate = total + current;
  return candidate >= 500 ? candidate : 0;
}

function extractSpokenAmount(text: string): number {
  const cleaned = text.toLowerCase().replace(/rp\.?\s*/g, '');

  // Kasus khusus "setengah juta"
  if (cleaned.includes('setengah juta')) return 500000;

  // Format angka penuh dengan titik ribuan (mis: 25.000 atau 1.500.000)
  const dotted = cleaned.match(/\b(\d{1,3}(?:\.\d{3})+)\b/);
  if (dotted?.[1]) {
    const val = parseInt(dotted[1].replace(/\./g, ''), 10);
    if (Number.isFinite(val) && val > 0) return val;
  }

  // Format satuan lisan: 1,5 juta / 2 juta / 2jt / 25 ribu / 25rb / 50k
  const unitMatch = cleaned.match(
    /(\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k|ratus|rt)\b/,
  );
  if (unitMatch) {
    const num = parseFloat(unitMatch[1].replace(',', '.'));
    const unit = unitMatch[2];
    if (unit === 'juta' || unit === 'jt') return Math.round(num * 1_000_000);
    if (unit === 'ribu' || unit === 'rb' || unit === 'k') return Math.round(num * 1_000);
    if (unit === 'ratus' || unit === 'rt') return Math.round(num * 100);
  }

  // Format angka kata Bahasa Indonesia majemuk:
  // "tiga puluh lima ribu", "dua ratus lima puluh ribu", "satu juta dua ratus ribu", "tujuh belas ribu lima ratus"
  const spokenWordVal = parseIndonesianWordAmount(cleaned);
  if (spokenWordVal > 0) return spokenWordVal;

  // Fallback angka murni >= 500
  const plain = cleaned.match(/\b(\d{4,})\b/);
  if (plain?.[1]) {
    const val = parseInt(plain[1], 10);
    if (Number.isFinite(val) && val > 0) return val;
  }

  return 0;
}

function cleanDescription(raw: string): string {
  return raw
    .replace(/\b(habis|baru saja|barusan|tadi|tadi pagi|tadi siang|tadi malam|kemarin)\b/gi, '')
    .replace(/\b(beli|bayar|dapat|terima|masuk|pakai|ke|dari|buat|untuk)\b/gi, ' ')
    .replace(/\b(rp\.?\s*)?\d+(?:[.,]\d+)?\s*(juta|jt|ribu|rb|k)?\b/gi, ' ')
    .replace(/\b(gopay|ovo|dana|shopeepay|bca|bni|mandiri|bri|tunai|cash|dompet)\b/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function parseVoiceTranscript(
  rawTranscript: string,
  wallets: Wallet[],
  categories: Category[],
  projects: Project[],
): ParsedVoiceTransaction {
  const transcript = rawTranscript.trim();
  const lower = transcript.toLowerCase();

  // 1. Tanggal (deteksi kata "kemarin")
  const isYesterday = lower.includes('kemarin');
  const date = isYesterday ? getYesterdayISO() : getTodayISO();

  // 2. Nominal lisan
  const amount = extractSpokenAmount(transcript);

  // 3. Tipe (pemasukan / pengeluaran)
  const incomeWords = [
    'dapat',
    'terima',
    'diterima',
    'masuk',
    'gaji',
    'bayaran',
    'dibayar',
    'fee',
    'bonus',
    'cashback',
    'omzet',
    'profit',
    'lunas',
    'dp masuk',
  ];
  const isIncome = incomeWords.some((w) => lower.includes(w));
  const type: 'pemasukan' | 'pengeluaran' = isIncome ? 'pemasukan' : 'pengeluaran';

  // 4. Workspace (deteksi kata kunci Pekerjaan)
  const workKeywords = [
    'proyek',
    'project',
    'klien',
    'client',
    'invoice',
    'domain',
    'hosting',
    'server',
    'vps',
    'website',
    'software',
    'saas',
    'retainer',
    'kantor',
    'freelance',
    'kerja',
    'desain',
  ];
  const isWork = workKeywords.some((k) => lower.includes(k));
  const workspace: Workspace = isWork ? 'pekerjaan' : 'pribadi';

  // 5. Pencocokan Dompet / Kartu (BNI, BCA, Mandiri, GoPay, OVO, DANA, Tunai)
  const walletKeywords: Array<{ tokens: string[]; match: string[] }> = [
    { tokens: ['bni'], match: ['bni'] },
    { tokens: ['bca'], match: ['bca'] },
    { tokens: ['mandiri', 'livin'], match: ['mandiri'] },
    { tokens: ['bri', 'brimo'], match: ['bri'] },
    { tokens: ['gopay', 'go pay', 'go-pay'], match: ['gopay', 'e-wallet', 'ewallet'] },
    { tokens: ['ovo'], match: ['ovo', 'e-wallet', 'ewallet'] },
    { tokens: ['dana'], match: ['dana', 'e-wallet', 'ewallet'] },
    { tokens: ['shopeepay', 'shopee pay'], match: ['shopee', 'e-wallet', 'ewallet'] },
    { tokens: ['tunai', 'cash', 'dompet fisik'], match: ['tunai', 'cash'] },
  ];

  let matchedWallet: Wallet | undefined;
  let walletExplicitlyMatched = false;

  for (const wk of walletKeywords) {
    if (wk.tokens.some((tok) => lower.includes(tok))) {
      walletExplicitlyMatched = true;
      matchedWallet = wallets.find((w) => {
        const hay = `${w.name} ${w.accountHint ?? ''} ${w.cardSkinId ?? ''} ${w.kind}`.toLowerCase();
        return wk.match.some((m) => hay.includes(m));
      });
      if (matchedWallet) break;
    }
  }

  if (!matchedWallet) {
    matchedWallet =
      wallets.find((w) => w.workspace === workspace && w.kind === 'bank') ??
      wallets.find((w) => w.workspace === workspace) ??
      wallets[0];
  }

  // 6. Pencocokan Proyek (opsional)
  let matchedProject: Project | undefined;
  if (isWork) {
    matchedProject =
      projects.find((p) => {
        const words = p.name.toLowerCase().split(/\s+/).filter((w) => w.length >= 4);
        return words.some((w) => lower.includes(w));
      }) ??
      (lower.includes('website') ? projects.find((p) => p.name.toLowerCase().includes('web')) : undefined);
  }

  // 7. Kategori otomatis
  const eligible = categories.filter((c) => c.workspace === workspace && c.type === type);
  const categoryRules: Array<{ rx: RegExp; match: string; fallback: string }> = [
    { rx: /\b(makan|siang|malam|sarapan|kopi|jajan|minum|bakso|nasi|cafe|kafe|resto)\b/, match: 'makan', fallback: 'Makanan & Minuman' },
    { rx: /\b(bensin|bbm|pertamax|pertalite|parkir|tol|grab|gojek|ojol|kereta|transport)\b/, match: 'transport', fallback: 'Transportasi' },
    { rx: /\b(domain|hosting|server|vps|cloud|ssl)\b/, match: 'server', fallback: 'Server & Domain' },
    { rx: /\b(software|figma|adobe|saas|notion|chatgpt|langganan)\b/, match: 'software', fallback: 'Software & Langganan' },
    { rx: /\b(listrik|pln|token|air|pdam|wifi|internet|kuota|pulsa|tagihan)\b/, match: 'tagihan', fallback: 'Tagihan & Utilitas' },
    { rx: /\b(belanja|indomaret|alfamart|supermarket|sepatu|baju|shopee|tokopedia)\b/, match: 'belanja', fallback: 'Belanja Kebutuhan' },
    { rx: /\b(obat|dokter|apotek|vitamin|rumah sakit|sehat|klinik)\b/, match: 'kesehatan', fallback: 'Kesehatan' },
    { rx: /\b(nonton|bioskop|game|netflix|spotify|hiburan|liburan)\b/, match: 'hiburan', fallback: 'Hiburan & Gaya Hidup' },
    { rx: /\b(proyek|website|bayaran|klien|invoice|dp)\b/, match: 'proyek', fallback: 'Pembayaran Proyek' },
    { rx: /\b(gaji|salary|upah|penghasilan)\b/, match: 'penghasilan', fallback: 'Penghasilan Tetap' },
  ];

  let matchedCategory: Category | undefined;
  let fallbackCatName = type === 'pemasukan' ? 'Pemasukan' : 'Lainnya';
  for (const rule of categoryRules) {
    if (rule.rx.test(lower)) {
      fallbackCatName = rule.fallback;
      matchedCategory =
        eligible.find((c) => c.name.toLowerCase().includes(rule.match)) ??
        categories.find((c) => c.type === type && c.name.toLowerCase().includes(rule.match));
      if (matchedCategory) break;
    }
  }
  if (!matchedCategory) {
    matchedCategory = eligible[0] ?? categories.find((c) => c.type === type);
  }

  // 8. Keterangan rapi
  const cleanedNote = cleanDescription(transcript);
  const note =
    cleanedNote.length >= 2
      ? cleanedNote.charAt(0).toUpperCase() + cleanedNote.slice(1)
      : matchedCategory?.name ?? fallbackCatName;

  return {
    transcript,
    type,
    amount,
    note,
    workspace,
    walletId: matchedWallet?.id,
    categoryId: matchedCategory?.id,
    categoryName: matchedCategory?.name ?? fallbackCatName,
    projectId: matchedProject?.id,
    date,
    isYesterday,
    confidence: {
      amount: amount > 0,
      wallet: Boolean(matchedWallet) && (walletExplicitlyMatched || true),
      category: Boolean(matchedCategory),
      workspace: true,
      date: true,
    },
  };
}
