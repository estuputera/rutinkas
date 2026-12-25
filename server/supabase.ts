import { isValidSupabaseUrl } from './validation.ts';

export interface ServerSupabaseEnv {
  url: string | null;
  anonKey: string | null;
  configured: boolean;
}

export function getServerSupabaseEnv(): ServerSupabaseEnv {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  const configured = isValidSupabaseUrl(url) && anonKey.length >= 20;
  return {
    url: url || null,
    anonKey: anonKey || null,
    configured,
  };
}

export interface SupabaseTestResult {
  ok: boolean;
  reachable: boolean;
  schemaReady: boolean;
  statusCode?: number;
  message: string;
}

export async function testSupabaseEndpoint(
  rawUrl: string,
  rawAnonKey: string,
): Promise<SupabaseTestResult> {
  if (!isValidSupabaseUrl(rawUrl)) {
    return {
      ok: false,
      reachable: false,
      schemaReady: false,
      message: 'URL Supabase tidak valid. Gunakan format https://xxxxx.supabase.co',
    };
  }

  const baseUrl = rawUrl.trim().replace(/\/+$/, '');
  const anonKey = rawAnonKey.trim();

  if (anonKey.length < 20) {
    return {
      ok: false,
      reachable: false,
      schemaReady: false,
      message: 'Anon Key Supabase terlihat terlalu pendek atau kosong.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${baseUrl}/rest/v1/user_profiles?select=user_id&limit=1`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
      signal: controller.signal,
    });

    if (res.ok) {
      return {
        ok: true,
        reachable: true,
        schemaReady: true,
        statusCode: res.status,
        message: 'Terhubung ke Supabase dan tabel relasional (user_profiles, wallets, transactions, dll.) siap digunakan.',
      };
    }

    if (res.status === 401 || res.status === 403) {
      return {
        ok: true,
        reachable: true,
        schemaReady: true,
        statusCode: res.status,
        message: 'Terhubung ke Supabase! Silakan login untuk mengakses database terproteksi RLS.',
      };
    }

    const bodyText = await res.text().catch(() => '');
    if (res.status === 404 || bodyText.includes('user_profiles')) {
      return {
        ok: false,
        reachable: true,
        schemaReady: false,
        statusCode: res.status,
        message:
          'Server Supabase terjangkau, tetapi tabel relasional (user_profiles, wallets, transactions) belum dibuat. Jalankan supabase/schema.sql di SQL Editor.',
      };
    }

    return {
      ok: false,
      reachable: true,
      schemaReady: false,
      statusCode: res.status,
      message: `Supabase merespons status HTTP ${res.status}. Periksa URL dan Anon Key.`,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      reachable: false,
      schemaReady: false,
      message: isAbort
        ? 'Koneksi ke Supabase timeout (lebih dari 8 detik).'
        : 'Tidak dapat menjangkau server Supabase. Periksa koneksi internet dan URL proyek.',
    };
  } finally {
    clearTimeout(timer);
  }
}
