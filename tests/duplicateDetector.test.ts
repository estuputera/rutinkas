import { describe, expect, it } from 'vitest';
import { findDuplicateTransaction } from '../src/lib/duplicateDetector.ts';
import type { Transaction } from '../src/types/finance.ts';

const baseTx: Transaction = {
  id: 'tx_1',
  type: 'pengeluaran',
  amount: 75_000,
  walletId: 'w_bni',
  workspace: 'pribadi',
  date: '2026-12-31',
  note: 'Indomaret',
  createdAt: '2026-12-31T10:00:00.000Z',
};

describe('duplicateDetector', () => {
  it('flags duplicate within 3 minutes with same amount and wallet', () => {
    const dup = findDuplicateTransaction([baseTx], {
      amount: 75_000,
      walletId: 'w_bni',
      date: '2026-12-31',
      type: 'pengeluaran',
      timestampMs: Date.parse('2026-12-31T10:02:30.000Z'),
    });
    expect(dup?.id).toBe('tx_1');
  });

  it('ignores transaction outside 3-minute window or different wallet', () => {
    expect(
      findDuplicateTransaction([baseTx], {
        amount: 75_000,
        walletId: 'w_bni',
        date: '2026-12-31',
        type: 'pengeluaran',
        timestampMs: Date.parse('2026-12-31T10:04:00.000Z'),
      }),
    ).toBeNull();

    expect(
      findDuplicateTransaction([baseTx], {
        amount: 75_000,
        walletId: 'w_bca',
        date: '2026-12-31',
        type: 'pengeluaran',
        timestampMs: Date.parse('2026-12-31T10:01:00.000Z'),
      }),
    ).toBeNull();
  });
});
