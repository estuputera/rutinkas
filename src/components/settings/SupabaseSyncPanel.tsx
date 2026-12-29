import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../auth/AuthGate.tsx';
import { useFinance } from '../../context/FinanceContext.tsx';

function formatTimeID(iso: string | null): string {
  if (!iso) return 'Belum ada';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function SupabaseSyncPanel() {
  const { user, config, signOut } = useAuth();
  const {
    state,
    dbSyncStatus,
    dbSyncError,
    dbLastSavedAt,
    pendingQueueCount,
    flushDbSync,
  } = useFinance();

  const host = (() => {
    try {
      return new URL(config.url).host;
    } catch {
      return config.url;
    }
  })();

  const statusBadge =
    dbSyncStatus === 'saving'
      ? {
          label: 'Menyimpan...',
          cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
          Icon: Loader2,
        }
      : dbSyncStatus === 'offline'
        ? {
            label: `Offline (Antrean Lokal${pendingQueueCount > 0 ? ` · ${pendingQueueCount}` : ''})`,
            cls: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
            Icon: WifiOff,
          }
        : dbSyncStatus === 'error'
          ? {
              label: 'Gagal Sinkron (Coba Lagi)',
              cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
              Icon: AlertTriangle,
            }
          : {
              label: 'Tersimpan · Full Supabase',
              cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
              Icon: CheckCircle2,
            };

  const StatusIcon = statusBadge.Icon;

  const tablesSummary = [
    { name: 'transactions', count: state.transactions.length, label: 'Transaksi' },
    { name: 'wallets', count: state.wallets.length, label: 'Dompet' },
    { name: 'categories', count: state.categories.length, label: 'Kategori' },
    { name: 'projects', count: state.projects.length, label: 'Proyek' },
    { name: 'invoices', count: state.invoices.length, label: 'Invoice' },
    { name: 'sinking_funds', count: state.sinkingFunds.length, label: 'Target Tabungan' },
    { name: 'recurring_rules', count: state.recurringRules.length, label: 'Jadwal Rutin' },
    { name: 'transaction_templates', count: state.templates.length, label: 'Template' },
  ];

  return (
    <section className="bento-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Database Supabase (Full Cloud)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Seluruh perubahan disimpan ke 9 tabel relasional Supabase dengan antrean lokal ringan di <code className="font-mono">localStorage</code> hanya saat offline.
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${statusBadge.cls}`}
        >
          <StatusIcon className={`h-3.5 w-3.5 ${dbSyncStatus === 'saving' ? 'animate-spin' : ''}`} />
          <span>{statusBadge.label}</span>
        </span>
      </div>

      {/* Info Akun & Host */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
            {user.email}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              RLS Aktif
            </span>
            <span>·</span>
            <span className="font-mono">{host}</span>
            <span>·</span>
            <span>Simpan terakhir: {formatTimeID(dbLastSavedAt)}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void flushDbSync()}
            disabled={dbSyncStatus === 'saving'}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${dbSyncStatus === 'saving' ? 'animate-spin' : ''}`} />
            <span>Simpan Ulang</span>
          </button>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      {dbSyncError && (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
          Error sinkronisasi: {dbSyncError}
        </p>
      )}

      {/* Ringkasan Tabel Relasional */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {tablesSummary.map((tbl) => (
          <div
            key={tbl.name}
            className="rounded-xl border border-slate-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/60"
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{tbl.label}</p>
            <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
              {tbl.count}
            </p>
            <p className="truncate font-mono text-[10px] text-slate-400">{tbl.name}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
