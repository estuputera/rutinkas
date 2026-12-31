import { describe, expect, it } from 'vitest';
import { isValidFinanceStateObject, isValidSupabaseUrl, sanitizeScanPayload } from '../server/validation.ts';

describe('server validation', () => {
  it('validates required and optional arrays in isValidFinanceStateObject', () => {
    expect(
      isValidFinanceStateObject({
        wallets: [],
        categories: [],
        transactions: [],
        projects: [],
        invoices: [],
        recurringRules: [],
        sinkingFunds: [],
        templates: [],
      }),
    ).toBe(true);

    expect(isValidFinanceStateObject({ wallets: [], categories: [], transactions: [], projects: 'bad' })).toBe(false);
    expect(isValidFinanceStateObject({ wallets: [], categories: [], transactions: [], invoices: {} })).toBe(false);
    expect(isValidFinanceStateObject({ wallets: [], categories: [] })).toBe(false);
  });

  it('validates Supabase URL safely', () => {
    expect(isValidSupabaseUrl('https://abc.supabase.co')).toBe(true);
    expect(isValidSupabaseUrl('http://localhost:54321')).toBe(true);
    expect(isValidSupabaseUrl('not-a-url')).toBe(false);
    expect(isValidSupabaseUrl('')).toBe(false);
  });

  it('sanitizes scan payload safely', () => {
    const out = sanitizeScanPayload({
      merchant: '  Indomaret  ',
      totalAmount: 75000.6,
      date: '2026-12-31',
      suggestedWorkspace: 'PRIBADI',
      items: [{ name: 'Roti', qty: 2, price: 15000 }, { name: '', price: 1000 }],
      confidence: 'tinggi',
    });
    expect(out.merchant).toBe('Indomaret');
    expect(out.totalAmount).toBe(75001);
    expect(out.items).toHaveLength(1);
    expect(out.confidence).toBe('tinggi');
  });
});
