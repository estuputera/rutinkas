import { describe, expect, it } from 'vitest';
import { computeMonthlySummary, computeWalletBalances } from '../src/lib/calculations.ts';
import type { Transaction, Wallet } from '../src/types/finance.ts';

const wallets: Wallet[] = [
  {
    id: 'w_pribadi',
    name: 'BCA Pribadi',
    kind: 'bank',
    workspace: 'pribadi',
    initialBalance: 1_000_000,
    color: '#005caa',
  },
  {
    id: 'w_kerja',
    name: 'Mandiri Kerja',
    kind: 'bank',
    workspace: 'pekerjaan',
    initialBalance: 5_000_000,
    color: '#003d79',
  },
];

const monthKey = '2026-12';

function makeTx(partial: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amount' | 'walletId' | 'workspace'>): Transaction {
  return {
    date: `${monthKey}-15`,
    note: 'Test',
    createdAt: `${monthKey}-15T10:00:00.000Z`,
    ...partial,
  };
}

describe('calculations', () => {
  it('computes wallet balances across income, expense, and transfer', () => {
    const txs: Transaction[] = [
      makeTx({ id: 't1', type: 'pemasukan', amount: 500_000, walletId: 'w_pribadi', workspace: 'pribadi' }),
      makeTx({ id: 't2', type: 'pengeluaran', amount: 200_000, walletId: 'w_pribadi', workspace: 'pribadi' }),
      makeTx({
        id: 't3',
        type: 'transfer',
        transferSubtype: 'tarik_gaji',
        amount: 1_000_000,
        walletId: 'w_kerja',
        toWalletId: 'w_pribadi',
        workspace: 'pekerjaan',
      }),
    ];

    const balances = computeWalletBalances(wallets, txs);
    expect(balances.get('w_pribadi')).toBe(2_300_000);
    expect(balances.get('w_kerja')).toBe(4_000_000);
  });

  it('excludes all 4 transfer subtypes from monthly income/expense to prevent double counting', () => {
    const txs: Transaction[] = [
      makeTx({ id: 't1', type: 'pemasukan', amount: 2_000_000, walletId: 'w_kerja', workspace: 'pekerjaan' }),
      makeTx({ id: 't2', type: 'pengeluaran', amount: 300_000, walletId: 'w_pribadi', workspace: 'pribadi' }),
      makeTx({
        id: 't3',
        type: 'transfer',
        transferSubtype: 'biasa',
        amount: 100_000,
        walletId: 'w_pribadi',
        toWalletId: 'w_kerja',
        workspace: 'pribadi',
      }),
      makeTx({
        id: 't4',
        type: 'transfer',
        transferSubtype: 'talangan_kerja',
        amount: 250_000,
        walletId: 'w_pribadi',
        toWalletId: 'w_kerja',
        workspace: 'pribadi',
      }),
      makeTx({
        id: 't5',
        type: 'transfer',
        transferSubtype: 'reimbursement',
        amount: 100_000,
        walletId: 'w_kerja',
        toWalletId: 'w_pribadi',
        workspace: 'pekerjaan',
      }),
      makeTx({
        id: 't6',
        type: 'transfer',
        transferSubtype: 'tarik_gaji',
        amount: 500_000,
        walletId: 'w_kerja',
        toWalletId: 'w_pribadi',
        workspace: 'pekerjaan',
      }),
    ];

    const summary = computeMonthlySummary(txs, wallets, monthKey, 'semua');
    expect(summary.monthlyIncome).toBe(2_000_000);
    expect(summary.monthlyExpense).toBe(300_000);
    expect(summary.netCashFlow).toBe(1_700_000);
    expect(summary.outstandingTalangan).toBe(150_000);
    expect(summary.totalGajiDrawnThisMonth).toBe(500_000);
  });
});
