import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { FinanceState } from '../types/finance.ts';

export const SUPABASE_CONFIG_KEY = 'sakuharian_supabase_config_v1';
export const SUPABASE_AUTO_SYNC_KEY = 'sakuharian_supabase_autosync_v1';

export interface SupabaseRuntimeConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'manual';
}

export interface RemoteSnapshotMeta {
  updatedAt: string;
  version: number;
  deviceLabel: string | null;
  txCount: number;
  walletCount: number;
}

export interface SyncHistoryItem {
  id: string;
  action: 'push' | 'pull' | 'auto_push';
  device_label: string | null;
  tx_count: number;
  wallet_count: number;
  created_at: string;
}

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

function readEnvConfig(): { url: string; anonKey: string } | null {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
  if (url && anonKey) {
    return { url, anonKey };
  }
  return null;
}

export function getSupabaseConfig(): SupabaseRuntimeConfig | null {
  const envCfg = readEnvConfig();
  if (envCfg) {
    return { ...envCfg, source: 'env' };
  }
  try {
    const raw = localStorage.getItem(SUPABASE_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { url?: string; anonKey?: string };
    const url = parsed.url?.trim() || '';
    const anonKey = parsed.anonKey?.trim() || '';
    if (!url || !anonKey) return null;
    return { url, anonKey, source: 'manual' };
  } catch {
    return null;
  }
}

export function saveManualSupabaseConfig(url: string, anonKey: string): void {
  const payload = {
    url: url.trim().replace(/\/+$/, ''),
    anonKey: anonKey.trim(),
  };
  localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify(payload));
  cachedClient = null;
  cachedKey = '';
}

export function clearManualSupabaseConfig(): void {
  localStorage.removeItem(SUPABASE_CONFIG_KEY);
  cachedClient = null;
  cachedKey = '';
}

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  const cacheSig = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedKey === cacheSig) {
    return cachedClient;
  }
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedKey = cacheSig;
  return cachedClient;
}

export function getDeviceLabel(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/android/i.test(ua)) return 'Android Browser';
  if (/iphone|ipad/i.test(ua)) return 'iOS Browser';
  if (/windows/i.test(ua)) return 'Windows Web';
  if (/macintosh/i.test(ua)) return 'Mac Web';
  return 'Web Browser';
}

export async function testSupabaseConnection(
  url: string,
  anonKey: string,
): Promise<{
  ok: boolean;
  reachable: boolean;
  schemaReady: boolean;
  message: string;
}> {
  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = anonKey.trim();

  // Utamakan proxy backend /api/supabase/test jika tersedia
  try {
    const res = await fetch('/api/supabase/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: cleanUrl, anonKey: cleanKey }),
    });
    if (res.headers.get('content-type')?.includes('application/json')) {
      const data = (await res.json()) as {
        ok?: boolean;
        reachable?: boolean;
        schemaReady?: boolean;
        message?: string;
      };
      if (typeof data.ok === 'boolean' && typeof data.message === 'string') {
        return {
          ok: data.ok,
          reachable: Boolean(data.reachable),
          schemaReady: Boolean(data.schemaReady),
          message: data.message,
        };
      }
    }
  } catch {
    // Fallback ke cek langsung dari browser (misal hosting statis tanpa Express)
  }

  try {
    const res = await fetch(`${cleanUrl}/rest/v1/user_finance_states?select=user_id&limit=1`, {
      method: 'GET',
      headers: {
        apikey: cleanKey,
        Authorization: `Bearer ${cleanKey}`,
      },
    });
    if (res.ok || res.status === 401 || res.status === 403) {
      return {
        ok: true,
        reachable: true,
        schemaReady: true,
        message: 'Terhubung ke Supabase! Silakan login untuk sinkronisasi data.',
      };
    }
    if (res.status === 404) {
      return {
        ok: false,
        reachable: true,
        schemaReady: false,
        message: 'Tabel user_finance_states belum ditemukan. Jalankan supabase/schema.sql di SQL Editor.',
      };
    }
    return {
      ok: false,
      reachable: true,
      schemaReady: false,
      message: `Supabase merespons HTTP ${res.status}. Periksa URL dan Anon Key.`,
    };
  } catch {
    return {
      ok: false,
      reachable: false,
      schemaReady: false,
      message: 'Tidak dapat terhubung ke URL Supabase tersebut.',
    };
  }
}

export async function getCurrentSession(): Promise<Session | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session ?? null;
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<{ user: User | null; error: string | null }> {
  const client = getSupabaseClient();
  if (!client) return { user: null, error: 'Supabase belum dikonfigurasi.' };
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) return { user: null, error: error.message };
  return { user: data.user, error: null };
}

export async function signUpWithEmail(
  email: string,
  password: string,
): Promise<{ user: User | null; needsConfirmation: boolean; error: string | null }> {
  const client = getSupabaseClient();
  if (!client) {
    return { user: null, needsConfirmation: false, error: 'Supabase belum dikonfigurasi.' };
  }
  const { data, error } = await client.auth.signUp({ email, password });
  if (error) return { user: null, needsConfirmation: false, error: error.message };
  return {
    user: data.user,
    needsConfirmation: Boolean(data.user && !data.session),
    error: null,
  };
}

export async function signOutSupabase(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function getRemoteSnapshotMeta(userId: string): Promise<RemoteSnapshotMeta | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from('user_finance_states')
    .select('updated_at, version, device_label, tx_count, wallet_count')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    updatedAt: data.updated_at as string,
    version: (data.version as number) ?? 1,
    deviceLabel: (data.device_label as string | null) ?? null,
    txCount: (data.tx_count as number) ?? 0,
    walletCount: (data.wallet_count as number) ?? 0,
  };
}

export async function pushFinanceStateToSupabase(
  userId: string,
  state: FinanceState,
  action: 'push' | 'auto_push' = 'push',
): Promise<{ ok: boolean; updatedAt?: string; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase belum dikonfigurasi.' };

  const deviceLabel = getDeviceLabel();
  const txCount = state.transactions.length;
  const walletCount = state.wallets.length;

  const { data, error } = await client
    .from('user_finance_states')
    .upsert(
      {
        user_id: userId,
        state,
        version: state.version ?? 1,
        device_label: deviceLabel,
        tx_count: txCount,
        wallet_count: walletCount,
      },
      { onConflict: 'user_id' },
    )
    .select('updated_at')
    .single();

  if (error) {
    return { ok: false, error: error.message };
  }

  // Mirror riwayat transaksi terbaru (opsional, tidak menggagalkan push utama)
  if (state.transactions.length > 0) {
    const mirrorRows = state.transactions.slice(0, 500).map((tx) => ({
      id: tx.id,
      user_id: userId,
      tx_date: tx.date,
      amount: Math.round(tx.amount),
      tx_type: tx.type,
      workspace: tx.workspace,
      wallet_id: tx.walletId ?? null,
      category_id: tx.categoryId ?? null,
      project_id: tx.projectId ?? null,
      note: tx.note ?? '',
      source: tx.source ?? 'manual',
    }));
    await client
      .from('transactions_mirror')
      .upsert(mirrorRows, { onConflict: 'user_id,id' })
      .then(() => undefined, () => undefined);
  }

  // Catat log sinkronisasi singkat (hanya saat push manual atau sukses)
  await client
    .from('sync_history')
    .insert({
      user_id: userId,
      action,
      device_label: deviceLabel,
      tx_count: txCount,
      wallet_count: walletCount,
    })
    .then(() => undefined, () => undefined);

  return { ok: true, updatedAt: data?.updated_at as string | undefined };
}

export async function pullFinanceStateFromSupabase(
  userId: string,
): Promise<{
  ok: boolean;
  state?: FinanceState;
  updatedAt?: string;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase belum dikonfigurasi.' };

  const { data, error } = await client
    .from('user_finance_states')
    .select('state, updated_at, tx_count, wallet_count')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  if (!data || !data.state) {
    return { ok: false, error: 'Belum ada data tersimpan di Supabase untuk akun ini.' };
  }

  const candidate = data.state as Partial<FinanceState>;
  if (
    !Array.isArray(candidate.wallets) ||
    !Array.isArray(candidate.categories) ||
    !Array.isArray(candidate.transactions)
  ) {
    return { ok: false, error: 'Format data di cloud tidak sesuai.' };
  }

  await client
    .from('sync_history')
    .insert({
      user_id: userId,
      action: 'pull',
      device_label: getDeviceLabel(),
      tx_count: candidate.transactions.length,
      wallet_count: candidate.wallets.length,
    })
    .then(() => undefined, () => undefined);

  return {
    ok: true,
    state: candidate as FinanceState,
    updatedAt: data.updated_at as string,
  };
}

export async function fetchSyncHistory(userId: string): Promise<SyncHistoryItem[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from('sync_history')
    .select('id, action, device_label, tx_count, wallet_count, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(6);
  if (error || !data) return [];
  return data as SyncHistoryItem[];
}
