import { describe, expect, it } from 'vitest';
import { parseSmartInput } from '../src/lib/smartParser.ts';
import type { Category, Project, Wallet } from '../src/types/finance.ts';

const wallets: Wallet[] = [
  { id: 'w_gopay', name: 'GoPay', kind: 'ewallet', workspace: 'pribadi', initialBalance: 0, color: '#00aa13' },
  { id: 'w_mandiri', name: 'Mandiri Kerja', kind: 'bank', workspace: 'pekerjaan', initialBalance: 0, color: '#003d79' },
];

const categories: Category[] = [
  { id: 'c_makan', name: 'Makanan & Minuman', type: 'pengeluaran', workspace: 'pribadi', color: '#ef4444' },
  { id: 'c_server', name: 'Server & Domain', type: 'pengeluaran', workspace: 'pekerjaan', color: '#6366f1' },
  { id: 'c_proyek', name: 'Pembayaran Proyek', type: 'pemasukan', workspace: 'pekerjaan', color: '#10b981' },
];

const projects: Project[] = [
  {
    id: 'p_web',
    name: 'Website Kopi Senja',
    clientName: 'Kopi Senja',
    contractValue: 10_000_000,
    budgetLimit: 2_000_000,
    status: 'aktif',
    color: '#6366f1',
    notes: '',
    createdAt: '2026-12-01T00:00:00.000Z',
  },
];

describe('smartParser', () => {
  it('parses rb, k, jt, and plain numeric amounts', () => {
    expect(parseSmartInput('makan siang 25rb gopay', wallets, categories, projects).amount).toBe(25_000);
    expect(parseSmartInput('bayar domain 150k proyek website', wallets, categories, projects).amount).toBe(150_000);
    expect(parseSmartInput('terima dp kopi 5jt mandiri', wallets, categories, projects).amount).toBe(5_000_000);
    expect(parseSmartInput('beli bensin 50000', wallets, categories, projects).amount).toBe(50_000);
  });

  it('detects income and matches project', () => {
    const res = parseSmartInput('terima dp kopi 5jt mandiri', wallets, categories, projects);
    expect(res.type).toBe('pemasukan');
    expect(res.walletId).toBe('w_mandiri');
    expect(res.projectId).toBe('p_web');
  });
});
