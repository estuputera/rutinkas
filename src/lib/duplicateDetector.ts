import type { Transaction } from '../types/finance.ts';

export const DUPLICATE_WINDOW_MS = 3 * 60 * 1000; // 3 menit

export interface DuplicateCandidateInput {
  amount: number;
  walletId: string;
  date: string;
  type?: Transaction['type'];
  timestampMs?: number;
}

/**
 * Mencari transaksi duplikat dengan nominal sama + dompet sama + selisih waktu <= 3 menit.
 */
export function findDuplicateTransaction(
  existing: Transaction[],
  candidate: DuplicateCandidateInput,
  windowMs = DUPLICATE_WINDOW_MS,
): Transaction | null {
  const targetTime = candidate.timestampMs ?? Date.now();
  const targetAmount = Math.round(candidate.amount);
  if (targetAmount <= 0 || !candidate.walletId) return null;

  for (const tx of existing) {
    if (Math.round(tx.amount) !== targetAmount) continue;
    if (tx.walletId !== candidate.walletId) continue;
    if (candidate.type && tx.type !== candidate.type) continue;
    if (candidate.date && tx.date !== candidate.date) continue;

    const txTime = Date.parse(tx.createdAt);
    if (!Number.isFinite(txTime)) continue;
    if (Math.abs(targetTime - txTime) <= windowMs) {
      return tx;
    }
  }

  return null;
}
