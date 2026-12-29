import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import { testSupabaseApi } from './apiClient.ts';

export const SUPABASE_CONFIG_KEY = 'sakuharian_supabase_config_v1';

export interface SupabaseRuntimeConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'manual';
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

  // Utamakan proxy backend /api/supabase/test melalui API client terpusat
  const backendRes = await testSupabaseApi(cleanUrl, cleanKey);
  if (backendRes.data && typeof backendRes.data.ok === 'boolean' && typeof backendRes.data.message === 'string') {
    return {
      ok: backendRes.data.ok,
      reachable: Boolean(backendRes.data.reachable),
      schemaReady: Boolean(backendRes.data.schemaReady),
      message: backendRes.data.message,
    };
  }

  // Fallback langsung ke REST API Supabase (tabel relasional aktif: user_profiles)
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(`${cleanUrl}/rest/v1/user_profiles?select=user_id&limit=1`, {
      method: 'GET',
      headers: {
        apikey: cleanKey,
        Authorization: `Bearer ${cleanKey}`,
      },
      signal: controller.signal,
    });
    if (res.ok || res.status === 401 || res.status === 403) {
      return {
        ok: true,
        reachable: true,
        schemaReady: true,
        message: 'Terhubung ke Supabase! Silakan login untuk mengakses 9 tabel relasional terproteksi RLS.',
      };
    }
    if (res.status === 404) {
      return {
        ok: false,
        reachable: true,
        schemaReady: false,
        message:
          'Tabel relasional (user_profiles, wallets, transactions, dll.) belum ditemukan. Jalankan supabase/schema.sql di SQL Editor.',
      };
    }
    return {
      ok: false,
      reachable: true,
      schemaReady: false,
      message: `Supabase merespons HTTP ${res.status}. Periksa URL dan Anon Key.`,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      reachable: false,
      schemaReady: false,
      message: isAbort
        ? 'Koneksi ke Supabase melebihi batas waktu.'
        : 'Tidak dapat terhubung ke URL Supabase tersebut.',
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function getCurrentSession(): Promise<Session | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session ?? null;
}

export function translateAuthError(rawMessage: string): string {
  const msg = rawMessage.toLowerCase();
  if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
    return 'Email atau password salah. Periksa kembali lalu coba lagi.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Email belum diverifikasi. Silakan cek kotak masuk atau folder spam Anda.';
  }
  if (msg.includes('user already registered') || msg.includes('already exists')) {
    return 'Email ini sudah terdaftar. Silakan masuk atau gunakan fitur Lupa Password.';
  }
  if (msg.includes('password should be at least') || msg.includes('weak password')) {
    return 'Password terlalu pendek. Gunakan minimal 6 karakter.';
  }
  if (msg.includes('new password should be different')) {
    return 'Password baru harus berbeda dari password sebelumnya.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests') || msg.includes('security purposes')) {
    return 'Terlalu banyak percobaan dalam waktu singkat. Tunggu sebentar lalu coba lagi.';
  }
  if (msg.includes('invalid email') || msg.includes('unable to validate email')) {
    return 'Format email tidak valid. Pastikan penulisan email sudah benar.';
  }
  if (msg.includes('token has expired') || msg.includes('otp expired') || msg.includes('link is invalid')) {
    return 'Tautan reset password sudah kedaluwarsa. Silakan minta tautan baru.';
  }
  if (msg.includes('network') || msg.includes('failed to fetch')) {
    return 'Tidak dapat menghubungi server autentikasi. Periksa koneksi internet Anda.';
  }
  return rawMessage;
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<{ user: User | null; error: string | null }> {
  const client = getSupabaseClient();
  if (!client) return { user: null, error: 'Supabase belum dikonfigurasi.' };
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) return { user: null, error: translateAuthError(error.message) };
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
  if (error) {
    return { user: null, needsConfirmation: false, error: translateAuthError(error.message) };
  }
  return {
    user: data.user,
    needsConfirmation: Boolean(data.user && !data.session),
    error: null,
  };
}

export async function sendPasswordResetEmail(
  email: string,
): Promise<{ error: string | null }> {
  const client = getSupabaseClient();
  if (!client) return { error: 'Supabase belum dikonfigurasi.' };
  const redirectTo =
    typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo,
  });
  if (error) return { error: translateAuthError(error.message) };
  return { error: null };
}

export async function updateUserPassword(
  newPassword: string,
): Promise<{ error: string | null }> {
  const client = getSupabaseClient();
  if (!client) return { error: 'Supabase belum dikonfigurasi.' };
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) return { error: translateAuthError(error.message) };
  return { error: null };
}

export async function signOutSupabase(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}
