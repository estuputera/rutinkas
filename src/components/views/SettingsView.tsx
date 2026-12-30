import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Download,
  Eye,
  EyeOff,
  Moon,
  Pencil,
  Play,
  Plus,
  Radar,
  Repeat,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { createEmptyState } from '../../data/seedData.ts';
import { useFinance } from '../../context/FinanceContext.tsx';
import { validateBackupApi } from '../../lib/apiClient.ts';
import { formatDateID, formatRupiah } from '../../lib/format.ts';
import { isValidFinanceStateShape } from '../../lib/offlineQueue.ts';
import type { Category, FinanceState, Workspace } from '../../types/finance.ts';
import { useAuth } from '../auth/AuthGate.tsx';
import { ReassignDeleteModal } from '../modals/ReassignDeleteModal.tsx';
import { SupabaseSyncPanel } from '../settings/SupabaseSyncPanel.tsx';
import { CategoryBadgeIcon } from '../ui/CategoryIcon.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
import { PWAInstallButton } from '../ui/PWAInstallButton.tsx';

const CAT_COLORS = [
  '#f43f5e',
  '#fb923c',
  '#eab308',
  '#059669',
  '#0ea5e9',
  '#4f46e5',
  '#a855f7',
  '#64748b',
];

function normalizeImportedState(raw: FinanceState): FinanceState {
  const base = createEmptyState();
  return {
    version: typeof raw.version === 'number' ? raw.version : base.version,
    wallets: Array.isArray(raw.wallets) ? raw.wallets : base.wallets,
    categories: Array.isArray(raw.categories) ? raw.categories : base.categories,
    transactions: Array.isArray(raw.transactions) ? raw.transactions : base.transactions,
    recurringRules: Array.isArray(raw.recurringRules) ? raw.recurringRules : base.recurringRules,
    projects: Array.isArray(raw.projects) ? raw.projects : base.projects,
    invoices: Array.isArray(raw.invoices) ? raw.invoices : base.invoices,
    sinkingFunds: Array.isArray(raw.sinkingFunds) ? raw.sinkingFunds : base.sinkingFunds,
    templates: Array.isArray(raw.templates) ? raw.templates : base.templates,
    settings: {
      ...base.settings,
      ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}),
    },
    gamification: {
      ...base.gamification,
      ...(raw.gamification && typeof raw.gamification === 'object' ? raw.gamification : {}),
      loggedDates: Array.isArray(raw.gamification?.loggedDates) ? raw.gamification.loggedDates : base.gamification.loggedDates,
      challenges: Array.isArray(raw.gamification?.challenges) ? raw.gamification.challenges : base.gamification.challenges,
      rewards: Array.isArray(raw.gamification?.rewards) ? raw.gamification.rewards : base.gamification.rewards,
    },
    autoDetect: {
      ...base.autoDetect,
      ...(raw.autoDetect && typeof raw.autoDetect === 'object' ? raw.autoDetect : {}),
      enabledSources: Array.isArray(raw.autoDetect?.enabledSources) ? raw.autoDetect.enabledSources : base.autoDetect.enabledSources,
      logs: Array.isArray(raw.autoDetect?.logs) ? raw.autoDetect.logs : base.autoDetect.logs,
    },
    introspection: {
      ...base.introspection,
      ...(raw.introspection && typeof raw.introspection === 'object' ? raw.introspection : {}),
      checklist: {
        ...base.introspection.checklist,
        ...(raw.introspection?.checklist && typeof raw.introspection.checklist === 'object'
          ? raw.introspection.checklist
          : {}),
      },
      rentVsBuy: {
        ...base.introspection.rentVsBuy,
        ...(raw.introspection?.rentVsBuy && typeof raw.introspection.rentVsBuy === 'object'
          ? raw.introspection.rentVsBuy
          : {}),
      },
      snapshots: Array.isArray(raw.introspection?.snapshots) ? raw.introspection.snapshots : base.introspection.snapshots,
      wishlistItems: Array.isArray(raw.introspection?.wishlistItems) ? raw.introspection.wishlistItems : base.introspection.wishlistItems,
    },
  };
}

export function SettingsView() {
  const { user: cloudUser } = useAuth();
  const {
    state,
    theme,
    toggleTheme,
    hideBalances,
    toggleHideBalances,
    setActiveTab,
    pendingAutoDetectCount,
    updateAutoDetectSettings,
    updateSettings,
    addCategory,
    updateCategory,
    getCategoryUsage,
    deleteCategory,
    runRecurringRule,
    toggleRecurringRule,
    deleteRecurringRule,
    resetToSeedData,
    clearAllData,
    replaceState,
    notify,
  } = useFinance();

  const importFileRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState(state.settings.displayName ?? '');
  useEffect(() => {
    setDisplayName(state.settings.displayName ?? '');
  }, [state.settings.displayName]);

  const [taxPct, setTaxPct] = useState(String(state.settings.taxAllocationPercent));
  const [equipPct, setEquipPct] = useState(String(state.settings.equipmentAllocationPercent));

  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<'pengeluaran' | 'pemasukan'>('pengeluaran');
  const [newCatWs, setNewCatWs] = useState<Workspace>('pribadi');
  const [newCatColor, setNewCatColor] = useState(CAT_COLORS[0]);

  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatType, setEditCatType] = useState<'pengeluaran' | 'pemasukan'>('pengeluaran');
  const [editCatColor, setEditCatColor] = useState(CAT_COLORS[0]);

  const [confirmReset, setConfirmReset] = useState<'seed' | 'clear' | null>(null);
  const [catToDelete, setCatToDelete] = useState<Category | null>(null);

  const catDeleteUsage = useMemo(
    () =>
      catToDelete
        ? getCategoryUsage(catToDelete.id)
        : { transactions: 0, recurringRules: 0, templates: 0, total: 0 },
    [catToDelete, getCategoryUsage],
  );

  const catReplacementOptions = useMemo(() => {
    if (!catToDelete) return [];
    const sameTypeAndWs = state.categories.filter(
      (c) =>
        c.id !== catToDelete.id &&
        c.type === catToDelete.type &&
        c.workspace === catToDelete.workspace,
    );
    const sameType = state.categories.filter(
      (c) => c.id !== catToDelete.id && c.type === catToDelete.type,
    );
    const pool =
      sameTypeAndWs.length > 0
        ? sameTypeAndWs
        : sameType.length > 0
          ? sameType
          : state.categories.filter((c) => c.id !== catToDelete.id);

    return pool.map((c) => ({
      id: c.id,
      label: `${c.name} (${c.workspace === 'pribadi' ? 'Pribadi' : 'Kerja'} · ${c.type === 'pemasukan' ? 'Masuk' : 'Keluar'})`,
    }));
  }, [catToDelete, state.categories]);

  const handleSaveDisplayName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = displayName.trim();
    updateSettings({ displayName: cleaned || undefined });
    setDisplayName(cleaned);
  };

  const openEditCategory = (cat: Category) => {
    setEditingCat(cat);
    setEditCatName(cat.name);
    setEditCatType(cat.type);
    setEditCatColor(cat.color);
  };

  const handleSaveEditCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat || !editCatName.trim()) return;
    updateCategory(editingCat.id, {
      name: editCatName.trim(),
      type: editCatType,
      color: editCatColor,
    });
    setEditingCat(null);
  };

  const handleSaveAllocation = (e: React.FormEvent) => {
    e.preventDefault();
    const t = Math.min(100, Math.max(0, Number(taxPct) || 0));
    const eq = Math.min(100, Math.max(0, Number(equipPct) || 0));
    updateSettings({
      taxAllocationPercent: t,
      equipmentAllocationPercent: eq,
    });
    setTaxPct(String(t));
    setEquipPct(String(eq));
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    addCategory({
      name: newCatName.trim(),
      type: newCatType,
      workspace: newCatWs,
      color: newCatColor,
    });
    setNewCatName('');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sakuharian-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('File backup JSON berhasil diunduh.', 'success');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;

      // Utamakan validasi struktur lewat backend /api/validate-backup
      const validationRes = await validateBackupApi(parsed);
      if (validationRes.ok && validationRes.data?.ok) {
        if (!isValidFinanceStateShape(parsed)) {
          notify('Format file backup JSON tidak valid.', 'error');
          return;
        }
        replaceState(
          normalizeImportedState(parsed as FinanceState),
          `Backup tervalidasi server & dipulihkan (${parsed.transactions.length} transaksi).`,
        );
        return;
      }

      // Jika server menolak (4xx), tampilkan alasan spesifik dari server
      if (validationRes.status >= 400 && validationRes.status < 500) {
        notify(validationRes.error || 'Struktur file backup JSON tidak valid.', 'error');
        return;
      }

      // Fallback validasi skema di sisi klien bila server offline / tidak terjangkau
      if (!isValidFinanceStateShape(parsed)) {
        notify('Format file backup JSON tidak valid.', 'error');
        return;
      }
      replaceState(
        normalizeImportedState(parsed as FinanceState),
        `Backup dipulihkan dengan validasi lokal (${parsed.transactions.length} transaksi).`,
      );
    } catch {
      notify('Gagal membaca file JSON backup.', 'error');
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* 00. Profil Pengguna (disimpan di user_profiles.settings JSONB) */}
      <section className="bento-card p-5 sm:p-6">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <User className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Profil Pengguna
            </h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {cloudUser.email}
            </p>
          </div>
        </div>
        <form onSubmit={handleSaveDisplayName} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Nama Tampilan
            </label>
            <input
              type="text"
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 sm:text-sm"
          >
            Simpan Nama
          </button>
        </form>
      </section>

      {/* 0. Tema Tampilan (Light / Dark Mode) */}
      <section className="bento-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-amber-400">
            {theme === 'dark' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Tema Tampilan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Saat ini menggunakan {theme === 'dark' ? 'Mode Gelap (Obsidian)' : 'Mode Terang (Soft Slate)'}.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          {theme === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
        </button>
      </section>

      {/* 0.1 Mode Privasi (Sembunyikan Nominal Uang) */}
      <section className="bento-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="flex items-center gap-3.5">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              hideBalances
                ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
            }`}
          >
            {hideBalances ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Mode Privasi (Sembunyikan Tampilan Uang)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {hideBalances
                ? 'Nominal saldo dan transaksi disamarkan (Rp ••••••). Cetak PDF invoice & ekspor CSV tetap menampilkan angka asli.'
                : 'Aktifkan untuk menyamarkan seluruh angka Rupiah di layar saat membuka aplikasi di tempat umum.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleHideBalances}
          className={`rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
            hideBalances
              ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          {hideBalances ? 'Tampilkan Nominal' : 'Sembunyikan Nominal'}
        </button>
      </section>

      {/* 0a. Pasang Aplikasi (PWA) */}
      <PWAInstallButton variant="card" />

      {/* 0b. Pintasan Deteksi Otomatis Notifikasi */}
      <section className="bento-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Radar className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Deteksi Otomatis Notifikasi Bank &amp; E-Wallet
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {pendingAutoDetectCount > 0
                ? `${pendingAutoDetectCount} notifikasi menunggu review.`
                : state.autoDetect.enabled
                  ? 'Aktif mendengarkan & siap mencatat otomatis.'
                  : 'Saat ini sedang dijeda.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => updateAutoDetectSettings({ enabled: !state.autoDetect.enabled })}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              state.autoDetect.enabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {state.autoDetect.enabled ? 'Aktif' : 'Nonaktif'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('deteksi')}
            className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            Kelola &amp; Demo →
          </button>
        </div>
      </section>

      {/* 0c. Sinkronisasi Cloud Supabase */}
      <SupabaseSyncPanel />

      {/* 1. Alokasi Otomatis Pemasukan Kerja */}
      <section className="bento-card p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Alokasi Otomatis Pemasukan Kerja
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Tampilkan kalkulasi saran penyisihan pajak/cadangan dan modal alat setiap ada
              pembayaran proyek masuk.
            </p>
          </div>
          <label className="relative inline-flex cursor-pointer items-center shrink-0">
            <input
              type="checkbox"
              checked={state.settings.autoAllocationEnabled}
              onChange={(e) =>
                updateSettings({ autoAllocationEnabled: e.target.checked })
              }
              className="peer sr-only"
            />
            <div className="h-6 w-11 rounded-full bg-slate-200 transition-colors peer-checked:bg-indigo-600 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5 dark:bg-slate-700" />
          </label>
        </div>

        <form onSubmit={handleSaveAllocation} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Dana Pajak / Cadangan (%)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={taxPct}
              onChange={(e) => setTaxPct(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Modal / Alat Kerja (%)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={equipPct}
              onChange={(e) => setEquipPct(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              Simpan Persentase
            </button>
          </div>
        </form>
      </section>

      {/* 2. Kategori yang Dapat Disesuaikan */}
      <section className="bento-card p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Kategori Transaksi
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Tambah, ubah, atau hapus kategori (dengan opsi pindah/gabung transaksi) sesuai kebutuhan.
        </p>

        <form onSubmit={handleAddCategory} className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="Nama kategori baru..."
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-4"
          />
          <select
            value={newCatWs}
            onChange={(e) => setNewCatWs(e.target.value as Workspace)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3"
          >
            <option value="pribadi">Pribadi</option>
            <option value="pekerjaan">Pekerjaan</option>
          </select>
          <select
            value={newCatType}
            onChange={(e) => setNewCatType(e.target.value as 'pengeluaran' | 'pemasukan')}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:col-span-3"
          >
            <option value="pengeluaran">Pengeluaran</option>
            <option value="pemasukan">Pemasukan</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 sm:col-span-2"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah</span>
          </button>
        </form>

        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Warna:</span>
          {CAT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setNewCatColor(c)}
              className={`h-5 w-5 rounded-full ${
                newCatColor === c ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : ''
              }`}
              style={{ backgroundColor: c }}
              aria-label={`Warna ${c}`}
            />
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(['pribadi', 'pekerjaan'] as const).map((ws) => {
            const list = state.categories.filter((c) => c.workspace === ws);
            return (
              <div
                key={ws}
                className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <h3
                  className={`mb-2.5 text-xs font-semibold ${
                    ws === 'pribadi'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-indigo-700 dark:text-indigo-400'
                  }`}
                >
                  {ws === 'pribadi' ? 'Kategori Pribadi' : 'Kategori Pekerjaan'} ({list.length})
                </h3>
                <ul className="divide-y divide-slate-200/60 dark:divide-slate-800">
                  {list.map((cat) => (
                    <li key={cat.id} className="flex items-center justify-between gap-2 py-2">
                      <span className="flex min-w-0 items-center gap-2.5 text-xs text-slate-800 dark:text-slate-200">
                        <CategoryBadgeIcon name={cat.name} color={cat.color} size="sm" />
                        <span className="truncate font-medium">{cat.name}</span>
                        <span className="text-[11px] text-slate-400">
                          · {cat.type === 'pemasukan' ? 'Masuk' : 'Keluar'}
                        </span>
                      </span>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => openEditCategory(cat)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          aria-label={`Ubah ${cat.name}`}
                          title="Ubah kategori"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCatToDelete(cat)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          aria-label={`Hapus ${cat.name}`}
                          title="Hapus kategori"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Jadwal Transaksi Berulang */}
      <section className="bento-card p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Repeat className="h-4.5 w-4.5 text-slate-500 dark:text-slate-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Jadwal Transaksi Berulang
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Kelola langganan bulanan, tagihan rutin, atau pemasukan tetap Anda.
        </p>

        {state.recurringRules.length === 0 ? (
          <p className="mt-4 text-xs text-slate-400">
            Belum ada jadwal transaksi berulang.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {state.recurringRules.map((rule) => (
              <li
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-900 dark:text-slate-100">{rule.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {rule.frequency} · Jadwal berikutnya {formatDateID(rule.nextDate)} ·{' '}
                    <span
                      className={
                        rule.workspace === 'pribadi'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-indigo-600 dark:text-indigo-400'
                      }
                    >
                      {rule.workspace === 'pribadi' ? 'Pribadi' : 'Pekerjaan'}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    {formatRupiah(rule.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => runRecurringRule(rule.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Play className="h-3 w-3" />
                    <span>Catat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleRecurringRule(rule.id)}
                    className={`rounded-lg px-2 py-1 text-xs font-medium ${
                      rule.active
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {rule.active ? 'Aktif' : 'Jeda'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRecurringRule(rule.id)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 4. Backup JSON & Reset Data Contoh */}
      <section className="rounded-3xl border border-rose-200/80 bg-rose-50/50 p-5 dark:border-rose-900/50 dark:bg-rose-950/20 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Backup Lokal (JSON) &amp; Reset Data Contoh
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Seluruh perubahan tersimpan langsung ke database Supabase Anda. Unduh cadangan JSON,
          pulihkan dari file, atau reset data contoh kapan saja.
        </p>

        <input
          ref={importFileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleImportJson}
        />

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => importFileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset('seed')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset ke Data Contoh</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset('clear')}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Hapus Data Contoh / Kosongkan</span>
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmReset === 'seed'}
        title="Muat ulang data contoh?"
        description="Seluruh perubahan Anda saat ini akan diganti dengan data contoh realistis Bahasa Indonesia."
        confirmLabel="Reset Data Contoh"
        onCancel={() => setConfirmReset(null)}
        onConfirm={() => {
          resetToSeedData();
          setConfirmReset(null);
        }}
      />

      <ConfirmDialog
        open={confirmReset === 'clear'}
        title="Hapus semua data contoh?"
        description="Semua transaksi, proyek, invoice, dan target tabungan akan dihapus agar Anda bisa memulai pencatatan dari saldo nol."
        confirmLabel="Hapus Semua"
        destructive
        onCancel={() => setConfirmReset(null)}
        onConfirm={() => {
          clearAllData();
          setConfirmReset(null);
        }}
      />

      {/* Modal Edit Kategori */}
      <AnimatePresence>
        {editingCat && (
          <div
            className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-cat-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-950/55 backdrop-blur-xs"
              onClick={() => setEditingCat(null)}
            />
            <motion.form
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.96 }}
              onSubmit={handleSaveEditCategory}
              className="relative max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-slate-200 bg-white p-6 pb-safe-lg shadow-2xl dark:border-slate-800 dark:bg-[#0b1120] sm:rounded-3xl sm:pb-6"
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <h3
                  id="edit-cat-title"
                  className="text-base font-bold text-slate-900 dark:text-white"
                >
                  Edit Kategori
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingCat(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Tutup modal edit kategori"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Nama Kategori
                  </label>
                  <input
                    required
                    value={editCatName}
                    onChange={(e) => setEditCatName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Tipe Transaksi
                  </label>
                  <select
                    value={editCatType}
                    onChange={(e) =>
                      setEditCatType(e.target.value as 'pengeluaran' | 'pemasukan')
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="pengeluaran">Pengeluaran</option>
                    <option value="pemasukan">Pemasukan</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Warna
                  </label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {CAT_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setEditCatColor(c)}
                        className={`h-7 w-7 rounded-full transition-transform ${
                          editCatColor === c
                            ? 'scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: c }}
                        aria-label={`Pilih warna ${c}`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingCat(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 sm:text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 sm:text-sm"
                >
                  Simpan Perubahan
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      <ReassignDeleteModal
        open={Boolean(catToDelete)}
        entityLabel="kategori"
        itemName={catToDelete?.name ?? ''}
        usage={catDeleteUsage}
        options={catReplacementOptions}
        note="Seluruh transaksi, jadwal berulang, dan template terkait akan dipindahkan otomatis ke kategori pengganti."
        onCancel={() => setCatToDelete(null)}
        onConfirm={(replacementId) => {
          if (catToDelete) {
            const ok = deleteCategory(catToDelete.id, replacementId);
            if (ok) setCatToDelete(null);
          }
        }}
      />
    </div>
  );
}
