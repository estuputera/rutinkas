import type { FinanceState } from '../types/finance.ts';

const QUEUE_KEY_PREFIX = 'sakuharian_offline_queue_v1:';

export interface OfflineQueueEntry {
  userId: string;
  state: FinanceState;
  queuedAt: string;
  pendingMutations: number;
}

function getStorageKey(userId: string): string {
  return `${QUEUE_KEY_PREFIX}${userId}`;
}

export function isValidFinanceStateShape(raw: unknown): raw is FinanceState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const candidate = raw as Partial<FinanceState>;
  return (
    Array.isArray(candidate.wallets) &&
    Array.isArray(candidate.categories) &&
    Array.isArray(candidate.transactions)
  );
}

export function loadOfflineQueue(userId: string): OfflineQueueEntry | null {
  if (typeof localStorage === 'undefined' || !userId) return null;
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineQueueEntry>;
    if (!parsed || parsed.userId !== userId || !isValidFinanceStateShape(parsed.state)) {
      return null;
    }
    return {
      userId: parsed.userId,
      state: parsed.state,
      queuedAt: typeof parsed.queuedAt === 'string' ? parsed.queuedAt : new Date().toISOString(),
      pendingMutations:
        typeof parsed.pendingMutations === 'number' && parsed.pendingMutations > 0
          ? parsed.pendingMutations
          : 1,
    };
  } catch {
    return null;
  }
}

export function saveOfflineQueue(
  userId: string,
  state: FinanceState,
  pendingMutations = 1,
): boolean {
  if (typeof localStorage === 'undefined' || !userId) return false;
  try {
    const existing = loadOfflineQueue(userId);
    const entry: OfflineQueueEntry = {
      userId,
      state,
      queuedAt: new Date().toISOString(),
      pendingMutations: existing ? existing.pendingMutations + Math.max(1, pendingMutations) : Math.max(1, pendingMutations),
    };
    localStorage.setItem(getStorageKey(userId), JSON.stringify(entry));
    return true;
  } catch {
    // Storage penuh atau diblokir oleh mode privat browser
    return false;
  }
}

export function clearOfflineQueue(userId: string): void {
  if (typeof localStorage === 'undefined' || !userId) return;
  try {
    localStorage.removeItem(getStorageKey(userId));
  } catch {
    // ignore storage errors
  }
}

export function isNetworkLikeError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('offline')
  );
}
