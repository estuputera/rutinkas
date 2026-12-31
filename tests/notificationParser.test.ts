import { describe, expect, it } from 'vitest';
import { parseBankNotification } from '../src/lib/notificationParser.ts';
import type { Category, Project, Wallet } from '../src/types/finance.ts';

const wallets: Wallet[] = [
  { id: 'w_jago', name: 'Bank Jago', kind: 'bank', workspace: 'pribadi', initialBalance: 0, color: '#f59e0b' },
  { id: 'w_blu', name: 'Blu by BCA', kind: 'bank', workspace: 'pribadi', initialBalance: 0, color: '#0ea5e9' },
  { id: 'w_seabank', name: 'SeaBank', kind: 'bank', workspace: 'pribadi', initialBalance: 0, color: '#f97316' },
  { id: 'w_jenius', name: 'Jenius', kind: 'bank', workspace: 'pribadi', initialBalance: 0, color: '#0284c7' },
  { id: 'w_cimb', name: 'CIMB Niaga', kind: 'bank', workspace: 'pribadi', initialBalance: 0, color: '#b91c1c' },
  { id: 'w_bca', name: 'BCA', kind: 'bank', workspace: 'pribadi', initialBalance: 0, color: '#005caa' },
];

const categories: Category[] = [
  { id: 'c_makan', name: 'Makanan & Minuman', type: 'pengeluaran', workspace: 'pribadi', color: '#ef4444' },
  { id: 'c_belanja', name: 'Belanja Kebutuhan', type: 'pengeluaran', workspace: 'pribadi', color: '#f59e0b' },
  { id: 'c_proyek', name: 'Pembayaran Proyek', type: 'pemasukan', workspace: 'pekerjaan', color: '#10b981' },
];

const projects: Project[] = [];

describe('notificationParser', () => {
  it.each([
    ['com.jago.digitalBanking', 'Jago: Pembayaran QRIS Rp45.000 di Kopi Kenangan berhasil', 'Jago', 45_000],
    ['com.bcadigital.blu', 'blu: Pembayaran Rp30.000 di Alfamart berhasil', 'Blu', 30_000],
    ['id.co.bankbkemobile.digitalbank', 'SeaBank: Pembayaran Rp120.000 di Indomaret berhasil', 'SeaBank', 120_000],
    ['com.btpn.dc', 'Jenius: Transaksi Rp85.000 di Starbucks berhasil', 'Jenius', 85_000],
    ['id.co.cimbniaga.mobile.android', 'OCTO Mobile: Pembayaran Rp200.000 di Superindo berhasil', 'CIMB', 200_000],
  ])('detects dedicated Indonesian digital bank source %s -> %s', (pkg, text, expectedSource, expectedAmount) => {
    const parsed = parseBankNotification(
      { packageName: pkg, text, postedAt: '2026-12-31T08:30:00.000Z' },
      wallets,
      categories,
      projects,
    );
    expect(parsed.source).toBe(expectedSource);
    expect(parsed.amount).toBe(expectedAmount);
    expect(parsed.type).toBe('pengeluaran');
  });

  it('prioritizes custom merchantCategoryRules over keyword rules', () => {
    const parsed = parseBankNotification(
      { packageName: 'com.bca', text: 'BCA: Pembayaran Rp22.000 di WARUNG BU SITI berhasil' },
      wallets,
      categories,
      projects,
      { 'warung bu siti': 'c_makan' },
    );
    expect(parsed.suggestedCategoryId).toBe('c_makan');
    expect(parsed.suggestedCategoryName).toBe('Makanan & Minuman');
  });
});
