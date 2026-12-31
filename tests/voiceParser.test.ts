import { describe, expect, it } from 'vitest';
import { parseVoiceTranscript } from '../src/lib/voiceParser.ts';
import type { Category, Project, Wallet } from '../src/types/finance.ts';

const wallets: Wallet[] = [
  { id: 'w_gopay', name: 'GoPay', kind: 'ewallet', workspace: 'pribadi', initialBalance: 0, color: '#00aa13' },
  { id: 'w_bni', name: 'BNI Kerja', kind: 'bank', workspace: 'pekerjaan', initialBalance: 0, color: '#006677' },
];

const categories: Category[] = [
  { id: 'c_makan', name: 'Makanan & Minuman', type: 'pengeluaran', workspace: 'pribadi', color: '#ef4444' },
  { id: 'c_proyek', name: 'Pembayaran Proyek', type: 'pemasukan', workspace: 'pekerjaan', color: '#10b981' },
];

const projects: Project[] = [];

describe('voiceParser', () => {
  it.each([
    ['beli makan siang tiga puluh lima ribu pakai gopay', 35_000],
    ['belanja bulanan dua ratus lima puluh ribu', 250_000],
    ['dapat bayaran proyek satu juta dua ratus ribu masuk bni', 1_200_000],
    ['beli kopi tujuh belas ribu lima ratus', 17_500],
    ['terima bonus setengah juta', 500_000],
    ['bayar parkir 25rb gopay', 25_000],
  ])('parses Indonesian spoken amount: "%s" -> %d', (transcript, expected) => {
    const res = parseVoiceTranscript(transcript, wallets, categories, projects);
    expect(res.amount).toBe(expected);
  });

  it('detects income and workspace from spoken cues', () => {
    const res = parseVoiceTranscript('dapat bayaran proyek satu juta dua ratus ribu masuk bni', wallets, categories, projects);
    expect(res.type).toBe('pemasukan');
    expect(res.workspace).toBe('pekerjaan');
    expect(res.walletId).toBe('w_bni');
  });
});
