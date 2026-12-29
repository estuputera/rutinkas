import type { Workspace } from '../types/finance.ts';

const DEFAULT_TIMEOUT_MS = 15_000;

export function getApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';
  return raw.replace(/\/+$/, '');
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalizedPath}`;
}

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
  timedOut?: boolean;
  networkError?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {},
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers ?? {}),
    };

    const res = await fetch(buildApiUrl(path), {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    let parsed: unknown = null;
    if (contentType.includes('application/json')) {
      try {
        parsed = await res.json();
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const errorMsg =
        parsed &&
        typeof parsed === 'object' &&
        'error' in parsed &&
        typeof (parsed as { error?: unknown }).error === 'string'
          ? (parsed as { error: string }).error
          : `Permintaan gagal (HTTP ${res.status}).`;
      return {
        ok: false,
        status: res.status,
        data: parsed as T | null,
        error: errorMsg,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: parsed as T | null,
      error: null,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      data: null,
      error: isAbort
        ? 'Koneksi ke server melebihi batas waktu.'
        : 'Server sedang tidak dapat dijangkau.',
      timedOut: isAbort,
      networkError: !isAbort,
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export interface SupabaseStatusResponse {
  configured: boolean;
  hasUrl: boolean;
  hasAnonKey: boolean;
  urlValid?: boolean;
  urlHost: string | null;
}

export function getSupabaseStatusApi() {
  return apiRequest<SupabaseStatusResponse>('/api/supabase/status', {
    method: 'GET',
    timeoutMs: 8_000,
  });
}

export interface SupabaseTestResponse {
  ok: boolean;
  reachable: boolean;
  schemaReady: boolean;
  statusCode?: number;
  message: string;
}

export function testSupabaseApi(url: string, anonKey: string) {
  return apiRequest<SupabaseTestResponse>('/api/supabase/test', {
    method: 'POST',
    body: { url, anonKey },
    timeoutMs: 12_000,
  });
}

export interface ValidateBackupResponse {
  ok: boolean;
  summary?: {
    wallets: number;
    categories: number;
    transactions: number;
  };
  error?: string;
}

export function validateBackupApi(state: unknown) {
  return apiRequest<ValidateBackupResponse>('/api/validate-backup', {
    method: 'POST',
    body: { state },
    timeoutMs: 10_000,
  });
}

export interface ScanReceiptResponse {
  mode?: 'ai' | 'fallback';
  reason?: string;
  error?: string;
  data?: {
    merchant: string;
    date: string;
    totalAmount: number;
    suggestedCategory: string;
    suggestedWorkspace: Workspace;
    items: { name: string; qty: number; price: number }[];
    confidence: 'tinggi' | 'sedang' | 'rendah';
  };
}

export function scanReceiptApi(imageBase64: string, mimeType: string) {
  return apiRequest<ScanReceiptResponse>('/api/scan-receipt', {
    method: 'POST',
    body: { imageBase64, mimeType },
    timeoutMs: 30_000,
  });
}
