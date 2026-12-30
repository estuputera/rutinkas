import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Cloud,
  CloudOff,
  Compass,
  Eye,
  EyeOff,
  Flame,
  FolderKanban,
  LayoutDashboard,
  Loader2,
  Menu,
  Mic,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PiggyBank,
  Plus,
  Radar,
  ScanLine,
  Settings,
  Sparkles,
  Sun,
  Trophy,
  Wallet,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { evaluateChallenge } from '../../lib/gamification.ts';
import { useAuth } from '../auth/AuthGate.tsx';
import { PWAInstallButton } from '../ui/PWAInstallButton.tsx';
import type { NavTab, WorkspaceMode } from '../../types/finance.ts';

interface NavItem {
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Ringkasan', shortLabel: 'Beranda', icon: LayoutDashboard },
  { id: 'transaksi', label: 'Transaksi', shortLabel: 'Transaksi', icon: ArrowLeftRight },
  { id: 'proyek', label: 'Proyek & Invoice', shortLabel: 'Proyek', icon: FolderKanban },
  { id: 'deteksi', label: 'Deteksi Otomatis', shortLabel: 'Deteksi', icon: Radar },
  { id: 'introspeksi', label: 'Introspeksi', shortLabel: 'Evaluasi', icon: Compass },
  { id: 'misi', label: 'Misi & Reward', shortLabel: 'Misi', icon: Trophy },
  { id: 'anggaran', label: 'Anggaran & Target', shortLabel: 'Target', icon: PiggyBank },
  { id: 'dompet', label: 'Dompet & Kantong', shortLabel: 'Dompet', icon: Wallet },
  { id: 'pengaturan', label: 'Pengaturan', shortLabel: 'Atur', icon: Settings },
];

const MOBILE_BOTTOM_IDS: NavTab[] = ['dashboard', 'transaksi', 'proyek', 'misi', 'dompet'];

const WORKSPACE_OPTIONS: { id: WorkspaceMode; label: string }[] = [
  { id: 'semua', label: 'Semua' },
  { id: 'pribadi', label: 'Pribadi' },
  { id: 'pekerjaan', label: 'Pekerjaan' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    state,
    activeTab,
    setActiveTab,
    workspaceMode,
    setWorkspaceMode,
    theme,
    toggleTheme,
    hideBalances,
    toggleHideBalances,
    openTransactionModal,
    dueRecurringRules,
    currentStreak,
    pendingAutoDetectCount,
    dbSyncStatus,
    pendingQueueCount,
    flushDbSync,
  } = useFinance();
  const { user: cloudUser } = useAuth();

  const claimableCount = state.gamification.challenges.filter(
    (c) => c.status !== 'claimed' && evaluateChallenge(c, state).isComplete,
  ).length;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);

  const activeNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  // Keyboard shortcut: tekan "N" untuk membuka modal tambah transaksi cepat
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openTransactionModal({
          defaultType: 'pengeluaran',
          defaultWorkspace: workspaceMode === 'pekerjaan' ? 'pekerjaan' : 'pribadi',
        });
      } else if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        toggleHideBalances();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openTransactionModal, workspaceMode, toggleHideBalances]);

  const handleNavClick = (id: NavTab) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  const renderSegmentedSwitcher = (groupId: string, fullWidth = false) => (
    <div
      className={`relative inline-flex items-center rounded-full border border-slate-200/80 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-slate-900 ${
        fullWidth ? 'w-full' : ''
      }`}
      role="tablist"
      aria-label="Filter mode ruang kerja"
    >
      {WORKSPACE_OPTIONS.map((opt) => {
        const isActive = workspaceMode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => setWorkspaceMode(opt.id)}
            className={`relative z-10 whitespace-nowrap shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              fullWidth ? 'flex-1 text-center' : ''
            } ${
              isActive
                ? opt.id === 'pekerjaan'
                  ? 'text-indigo-700 dark:text-indigo-300'
                  : opt.id === 'pribadi'
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={groupId}
                transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-800 dark:ring-slate-700"
              />
            )}
            {opt.label}
          </button>
        );
      })}
    </div>
  );

  const sidebarWidthClass = sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-64';
  const mainPadClass = sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-64';

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100 lg:flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:flex-col lg:border-r lg:border-slate-200/80 lg:bg-white lg:transition-[width] lg:duration-200 dark:lg:border-slate-800/80 dark:lg:bg-[#0b1120] ${sidebarWidthClass}`}
      >
        <div
          className={`flex h-16 items-center border-b border-slate-100 dark:border-slate-800/80 ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl bg-[#171f2e] shadow-sm ring-1 ring-slate-200/70 dark:ring-slate-700/70">
              <img
                src="/assets/aistudio/Generated_Image_December_25__2026_-_12_41PM_3ff57cd6.jpg"
                alt="Logo SakuHarian"
                className="h-full w-full scale-[1.48] object-cover"
              />
            </div>
            {!sidebarCollapsed && (
              <span className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white">
                SakuHarian
              </span>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Ciutkan sidebar"
              title="Ciutkan sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Perluas sidebar"
              title="Perluas sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-4" aria-label="Menu utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const showDueBadge = item.id === 'transaksi' && dueRecurringRules.length > 0;
            const showMissionBadge = item.id === 'misi' && claimableCount > 0;
            const showDetectBadge = item.id === 'deteksi' && pendingAutoDetectCount > 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`group relative z-10 flex w-full items-center rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sidebarCollapsed ? 'justify-center p-2.5' : 'justify-between gap-3 px-3 py-2.5'
                } ${
                  isActive
                    ? item.id === 'misi'
                      ? 'text-amber-700 dark:text-amber-300'
                      : workspaceMode === 'pekerjaan'
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : workspaceMode === 'pribadi'
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-slate-900 dark:text-white'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className={`absolute inset-0 -z-10 rounded-xl ${
                      item.id === 'misi'
                        ? 'bg-amber-50 ring-1 ring-amber-200/70 dark:bg-amber-950/50 dark:ring-amber-800/60'
                        : workspaceMode === 'pekerjaan'
                          ? 'bg-indigo-50 dark:bg-indigo-950/60'
                          : workspaceMode === 'pribadi'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50'
                            : 'bg-slate-100 dark:bg-slate-800/90'
                    }`}
                  />
                )}
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4.5 w-4.5 shrink-0 ${
                      isActive
                        ? item.id === 'misi'
                          ? 'text-amber-500 dark:text-amber-400'
                          : workspaceMode === 'pekerjaan'
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : workspaceMode === 'pribadi'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-white'
                        : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                    }`}
                  />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </span>
                {!sidebarCollapsed && showDueBadge && (
                  <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                    {dueRecurringRules.length}
                  </span>
                )}
                {!sidebarCollapsed && showMissionBadge && (
                  <span className="rounded-md bg-gradient-to-r from-amber-500 to-orange-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white shadow-xs">
                    {claimableCount}
                  </span>
                )}
                {!sidebarCollapsed && showDetectBadge && (
                  <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white shadow-xs">
                    {pendingAutoDetectCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-3 dark:border-slate-800/80">
          {!sidebarCollapsed ? (
            <div className="space-y-2.5">
              <PWAInstallButton variant="compact" />
              <button
                type="button"
                onClick={toggleTheme}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <span className="flex items-center gap-2">
                  {theme === 'dark' ? (
                    <Moon className="h-3.5 w-3.5 text-indigo-400" />
                  ) : (
                    <Sun className="h-3.5 w-3.5 text-amber-500" />
                  )}
                  <span>{theme === 'dark' ? 'Mode Gelap' : 'Mode Terang'}</span>
                </span>
                <span className="text-[11px] text-slate-400">Ubah</span>
              </button>
              <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
                Tekan <kbd className="rounded border border-slate-200 px-1 py-0.5 font-mono text-[10px] dark:border-slate-700">N</kbd> untuk catat cepat
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
              className="flex w-full items-center justify-center rounded-xl p-2.5 text-slate-500 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              className="absolute inset-y-0 left-0 flex w-72 max-w-[82vw] flex-col border-r border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]"
            >
              <div className="pt-safe flex min-h-16 items-center justify-between border-b border-slate-100 px-4 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 shrink-0 overflow-hidden rounded-xl bg-[#171f2e] shadow-sm ring-1 ring-slate-200/70 dark:ring-slate-700/70">
                    <img
                      src="/assets/aistudio/Generated_Image_December_25__2026_-_12_41PM_3ff57cd6.jpg"
                      alt="Logo SakuHarian"
                      className="h-full w-full scale-[1.48] object-cover"
                    />
                  </div>
                  <span className="text-base font-bold text-slate-900 dark:text-white">
                    SakuHarian
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Tutup menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 overflow-y-auto overscroll-contain p-3">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                          : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="space-y-2.5 border-t border-slate-100 p-4 pb-safe dark:border-slate-800">
                <PWAInstallButton variant="compact" />
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {theme === 'dark' ? (
                    <>
                      <Sun className="h-4 w-4 text-amber-400" />
                      <span>Ganti ke Mode Terang</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-4 w-4 text-indigo-600" />
                      <span>Ganti ke Mode Gelap</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Wrapper */}
      <div className={`flex min-h-screen flex-1 flex-col transition-[padding] duration-200 ${mainPadClass}`}>
        {/* Glassmorphic Header */}
        <header className="no-print glass-surface pt-safe sticky top-0 z-20 flex min-h-16 items-center justify-between gap-4 border-b border-slate-200/70 px-4 dark:border-slate-800/70 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
              {activeNav.label}
            </h1>
          </div>

          <div className="hidden md:flex items-center">
            {renderSegmentedSwitcher('workspace-pill-desktop', false)}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (dbSyncStatus === 'error' || dbSyncStatus === 'offline') {
                  void flushDbSync();
                } else {
                  handleNavClick('pengaturan');
                }
              }}
              title={
                dbSyncStatus === 'saving'
                  ? 'Menyimpan perubahan ke Supabase...'
                  : dbSyncStatus === 'offline'
                    ? `Offline — ${pendingQueueCount > 0 ? `${pendingQueueCount} perubahan di antrean lokal. ` : ''}Klik untuk coba kirim ulang`
                    : dbSyncStatus === 'error'
                      ? 'Gagal sinkron ke Supabase. Klik untuk coba lagi'
                      : `Tersimpan di Supabase (${state.settings.displayName || cloudUser.email})`
              }
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                dbSyncStatus === 'saving'
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : dbSyncStatus === 'offline'
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : dbSyncStatus === 'error'
                      ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              {dbSyncStatus === 'saving' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : dbSyncStatus === 'offline' ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : dbSyncStatus === 'error' ? (
                <CloudOff className="h-3.5 w-3.5" />
              ) : (
                <Cloud className="h-3.5 w-3.5" />
              )}
              <span className="hidden xl:inline">
                {dbSyncStatus === 'saving'
                  ? 'Menyimpan...'
                  : dbSyncStatus === 'offline'
                    ? 'Offline (Antrean Lokal)'
                    : dbSyncStatus === 'error'
                      ? 'Gagal Sinkron (Coba Lagi)'
                      : 'Tersimpan'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('misi')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/90 px-2.5 py-1.5 text-xs font-bold text-amber-700 transition-transform hover:scale-[1.03] active:scale-[0.97] dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300"
              title="Lihat Streak & Misi"
            >
              <motion.span
                animate={{ scale: [1, 1.15, 1] }}
                transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
                className="flex"
              >
                <Flame className="h-3.5 w-3.5 fill-amber-500 text-orange-500" />
              </motion.span>
              <span className="font-mono tabular-nums">{currentStreak}</span>
            </button>
            <button
              type="button"
              onClick={toggleHideBalances}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
                hideBalances
                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'border-slate-200/80 bg-white/80 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
              aria-label={hideBalances ? 'Tampilkan nominal uang' : 'Sembunyikan nominal uang'}
              title={hideBalances ? 'Tampilkan nominal uang (Tekan H)' : 'Sembunyikan nominal uang (Tekan H)'}
            >
              {hideBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              <span className="hidden xl:inline">{hideBalances ? 'Tersembunyi' : 'Privasi'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Ganti tema"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() =>
                openTransactionModal({
                  defaultTab: 'smart',
                  defaultType: 'pengeluaran',
                  defaultWorkspace: workspaceMode === 'pekerjaan' ? 'pekerjaan' : 'pribadi',
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.97] dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap shrink-0 sm:px-4 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Catat Transaksi</span>
              <span className="sm:hidden">Catat</span>
            </button>
          </div>
        </header>

        {/* Mobile Segmented Switcher Strip */}
        <div className="border-b border-slate-200/70 bg-white/80 px-4 py-2 backdrop-blur-sm dark:border-slate-800/70 dark:bg-[#0b1120]/80 md:hidden">
          {renderSegmentedSwitcher('workspace-pill-mobile', true)}
        </div>

        {/* Animated Main Viewport */}
        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-5 pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-7 lg:pb-24">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Quick Add Floating Action Button (FAB) */}
      <div className="no-print fab-safe-bottom fixed right-4 z-40 flex flex-col items-end gap-2.5 lg:right-7">
        <AnimatePresence>
          {fabOpen && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.92 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="flex flex-col items-end gap-2"
            >
              {[
                {
                  key: 'scan',
                  label: 'Scan Nota (OCR)',
                  tab: 'scan' as const,
                  type: 'pengeluaran' as const,
                  icon: ScanLine,
                  tone: 'text-indigo-600 dark:text-indigo-400',
                },
                {
                  key: 'voice',
                  label: 'Voice Note (VN)',
                  tab: 'voice' as const,
                  type: 'pengeluaran' as const,
                  icon: Mic,
                  tone: 'text-rose-600 dark:text-rose-400',
                },
                {
                  key: 'smart',
                  label: 'Teks Cepat',
                  tab: 'smart' as const,
                  type: 'pengeluaran' as const,
                  icon: Zap,
                  tone: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  key: 'template',
                  label: 'Template 1-Klik',
                  tab: 'template' as const,
                  type: 'pengeluaran' as const,
                  icon: Sparkles,
                  tone: 'text-amber-500 dark:text-amber-400',
                },
                {
                  key: 'transfer',
                  label: 'Transfer / Talangan',
                  tab: 'manual' as const,
                  type: 'transfer' as const,
                  icon: ArrowLeftRight,
                  tone: 'text-indigo-600 dark:text-indigo-400',
                },
                {
                  key: 'pemasukan',
                  label: 'Pemasukan',
                  tab: 'manual' as const,
                  type: 'pemasukan' as const,
                  icon: ArrowDownLeft,
                  tone: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  key: 'pengeluaran',
                  label: 'Pengeluaran Manual',
                  tab: 'manual' as const,
                  type: 'pengeluaran' as const,
                  icon: ArrowUpRight,
                  tone: 'text-rose-600 dark:text-rose-400',
                },
              ].map((action, idx) => {
                const Icon = action.icon;
                return (
                  <motion.button
                    key={action.key}
                    type="button"
                    initial={{ opacity: 0, y: 10, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.94 }}
                    transition={{ delay: idx * 0.025, duration: 0.16 }}
                    whileHover={{ x: -3 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      setFabOpen(false);
                      openTransactionModal({
                        defaultTab: action.tab,
                        defaultType: action.type,
                        defaultWorkspace: workspaceMode === 'pekerjaan' ? 'pekerjaan' : 'pribadi',
                      });
                    }}
                    className="glass-surface inline-flex items-center gap-2.5 rounded-full border border-slate-200/80 px-4 py-2 text-xs font-semibold text-slate-800 shadow-lg dark:border-slate-700 dark:text-slate-100"
                  >
                    <Icon className={`h-4 w-4 ${action.tone}`} />
                    <span>{action.label}</span>
                  </motion.button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-center gap-2.5">
          {/* Mini 1-Click Voice Note Mic Button */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => {
              setFabOpen(false);
              openTransactionModal({
                defaultTab: 'voice',
                defaultType: 'pengeluaran',
                defaultWorkspace: workspaceMode === 'pekerjaan' ? 'pekerjaan' : 'pribadi',
              });
            }}
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-indigo-600 text-white shadow-lg shadow-rose-500/25 transition-shadow hover:shadow-xl"
            aria-label="Catat transaksi dengan suara (Voice Note)"
            title="Rekam Voice Note (VN)"
          >
            <Mic className="h-5 w-5" />
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => setFabOpen((v) => !v)}
            className="flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-900 text-white shadow-xl shadow-slate-900/20 transition-shadow hover:shadow-2xl dark:from-indigo-500 dark:to-violet-600 dark:shadow-indigo-950/50"
            aria-label="Tambah transaksi cepat"
            title="Tambah transaksi cepat (Tekan N)"
          >
            <motion.span
              animate={{ rotate: fabOpen ? 45 : 0 }}
              transition={{ type: 'spring', stiffness: 460, damping: 28 }}
              className="flex"
            >
              <Plus className="h-6 w-6" />
            </motion.span>
          </motion.button>
        </div>
      </div>

      {/* Glassmorphic Mobile Bottom Navigation */}
      <nav
        className="no-print glass-surface fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200/80 px-1 pt-1.5 pb-safe dark:border-slate-800/80 lg:hidden"
        aria-label="Navigasi bawah"
      >
        {NAV_ITEMS.filter((i) => MOBILE_BOTTOM_IDS.includes(i.id)).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`relative flex min-w-[60px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors ${
                isActive
                  ? item.id === 'misi'
                    ? 'text-amber-600 dark:text-amber-400'
                    : workspaceMode === 'pekerjaan'
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-active-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                  className={`absolute inset-x-2 -top-1.5 h-0.5 rounded-full ${
                    item.id === 'misi'
                      ? 'bg-amber-500'
                      : workspaceMode === 'pekerjaan'
                        ? 'bg-indigo-600 dark:bg-indigo-400'
                        : 'bg-emerald-600 dark:bg-emerald-400'
                  }`}
                />
              )}
              <Icon className="h-4.5 w-4.5" />
              <span className="whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
