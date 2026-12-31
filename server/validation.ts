export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export const MAX_BASE64_LENGTH = 9_500_000; // ~7 MB binary image

export interface SanitizedReceiptPayload {
  merchant: string;
  date: string;
  totalAmount: number;
  suggestedCategory: string;
  suggestedWorkspace: 'pribadi' | 'pekerjaan';
  items: { name: string; qty: number; price: number }[];
  confidence: 'tinggi' | 'sedang' | 'rendah';
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeDate(raw: unknown): string {
  if (typeof raw !== 'string') return getTodayISO();
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return getTodayISO();
}

export function sanitizeScanPayload(raw: Record<string, unknown>): SanitizedReceiptPayload {
  const merchant =
    typeof raw.merchant === 'string' && raw.merchant.trim()
      ? raw.merchant.trim().slice(0, 100)
      : 'Toko / Merchant';

  const parsedTotal = Number(raw.totalAmount);
  const totalAmount =
    Number.isFinite(parsedTotal) && parsedTotal > 0 ? Math.round(parsedTotal) : 0;

  const suggestedCategory =
    typeof raw.suggestedCategory === 'string' && raw.suggestedCategory.trim()
      ? raw.suggestedCategory.trim().slice(0, 80)
      : 'Makanan & Minuman';

  const wsRaw =
    typeof raw.suggestedWorkspace === 'string'
      ? raw.suggestedWorkspace.toLowerCase().trim()
      : 'pribadi';
  const suggestedWorkspace: 'pribadi' | 'pekerjaan' =
    wsRaw === 'pekerjaan' ? 'pekerjaan' : 'pribadi';

  const items = Array.isArray(raw.items)
    ? raw.items
        .slice(0, 12)
        .map((item) => {
          if (!item || typeof item !== 'object') return null;
          const record = item as Record<string, unknown>;
          const name =
            typeof record.name === 'string' ? record.name.trim().slice(0, 80) : '';
          const price = Number(record.price);
          const qty = Number(record.qty);
          if (!name || !Number.isFinite(price) || price < 0) return null;
          return {
            name,
            qty: Number.isFinite(qty) && qty > 0 ? Math.min(999, Math.round(qty)) : 1,
            price: Math.round(price),
          };
        })
        .filter((x): x is { name: string; qty: number; price: number } => x !== null)
    : [];

  const confRaw =
    typeof raw.confidence === 'string' ? raw.confidence.toLowerCase().trim() : 'sedang';
  const confidence: 'tinggi' | 'sedang' | 'rendah' =
    confRaw === 'tinggi' || confRaw === 'rendah' ? confRaw : 'sedang';

  return {
    merchant,
    date: normalizeDate(raw.date),
    totalAmount,
    suggestedCategory,
    suggestedWorkspace,
    items,
    confidence,
  };
}

export function isValidSupabaseUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export function isValidFinanceStateObject(raw: unknown): raw is Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const rec = raw as Record<string, unknown>;
  const requiredArrays = ['wallets', 'categories', 'transactions'] as const;
  if (!requiredArrays.every((k) => Array.isArray(rec[k]))) return false;

  const optionalArrays = [
    'projects',
    'invoices',
    'recurringRules',
    'sinkingFunds',
    'templates',
  ] as const;
  for (const key of optionalArrays) {
    if (key in rec && rec[key] !== undefined && !Array.isArray(rec[key])) {
      return false;
    }
  }
  return true;
}
