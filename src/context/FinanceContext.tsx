import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AllocationSuggestion,
  AuditChecklistState,
  AutoDetectMode,
  AutoDetectState,
  BalanceSheetAssets,
  BalanceSheetSnapshot,
  Category,
  Challenge,
  DbSyncStatus,
  DetectedNotificationLog,
  FinanceState,
  GamificationState,
  IntrospectionState,
  Invoice,
  NavTab,
  Project,
  RecurringRule,
  SelfReward,
  Settings,
  SimulatedPushBanner,
  SinkingFund,
  ThemeMode,
  ToastItem,
  Transaction,
  TransactionFilterPreset,
  TransactionModalPreset,
  TransactionTemplate,
  Wallet,
  WishlistCoolingDays,
  WishlistItem,
  WorkspaceMode,
} from '../types/finance.ts';
import {
  clonePresetChallenges,
  clonePresetRewards,
  createEmptyState,
  createSeedState,
  DEFAULT_CASH_WALLET,
  DEFAULT_MONTHLY_TARGETS,
} from '../data/seedData.ts';
import {
  advanceRecurringDate,
  formatRupiah,
  generateId,
  getTodayISO,
  setPrivacyMode,
} from '../lib/format.ts';
import {
  computeCurrentStreak,
  evaluateChallenge,
  triggerConfetti,
} from '../lib/gamification.ts';
import {
  parseBankNotification,
  type IncomingNotificationPayload,
  type NotificationSourceId,
  type ParsedNotificationResult,
} from '../lib/notificationParser.ts';

import {
  clearOfflineQueue,
  isNetworkLikeError,
  loadOfflineQueue,
  saveOfflineQueue,
} from '../lib/offlineQueue.ts';
import {
  emitNativeLocalNotification,
  getNativeNotifBridge,
  type NativeNotificationAction,
} from '../lib/nativeNotifBridge.ts';
import { findDuplicateTransaction } from '../lib/duplicateDetector.ts';
import {
  fetchAllFinanceDataFromSupabase,
  replaceAllUserDatabaseInSupabase,
  subscribeFinanceRealtime,
  syncFinanceDiffToSupabase,
} from '../lib/supabaseDb.ts';
import { useToast } from './ToastContext.tsx';

interface FinanceContextValue {
  state: FinanceState;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  hideBalances: boolean;
  toggleHideBalances: () => void;
  txFilterPreset: TransactionFilterPreset | null;
  clearTxFilterPreset: () => void;
  navigateToTransactions: (preset?: TransactionFilterPreset) => void;

  // Modal Transaksi Cepat
  transactionModal: TransactionModalPreset | null;
  openTransactionModal: (preset?: Partial<TransactionModalPreset>) => void;
  closeTransactionModal: () => void;

  // Saran Alokasi Otomatis
  allocationSuggestion: AllocationSuggestion | null;
  dismissAllocationSuggestion: () => void;
  applyAllocationSuggestion: (toWalletId: string, taxFundId?: string, equipFundId?: string) => void;

  // Toasts
  toasts: ToastItem[];
  notify: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;

  // CRUD Dompet
  addWallet: (data: Omit<Wallet, 'id'>) => Wallet;
  updateWallet: (id: string, data: Partial<Omit<Wallet, 'id'>>) => void;
  getWalletUsage: (id: string) => {
    transactions: number;
    recurringRules: number;
    templates: number;
    sinkingFunds: number;
    total: number;
  };
  deleteWallet: (id: string, replacementWalletId?: string) => boolean;

  // CRUD Kategori
  addCategory: (data: Omit<Category, 'id'>) => Category;
  updateCategory: (id: string, data: Partial<Omit<Category, 'id'>>) => void;
  getCategoryUsage: (id: string) => {
    transactions: number;
    recurringRules: number;
    templates: number;
    total: number;
  };
  deleteCategory: (id: string, replacementCategoryId?: string) => boolean;

  // CRUD Transaksi
  addTransaction: (
    data: Omit<Transaction, 'id' | 'createdAt'>,
    recurringOption?: { enabled: boolean; frequency: RecurringRule['frequency']; title?: string },
  ) => Transaction;
  updateTransaction: (id: string, data: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => void;
  deleteTransaction: (id: string) => void;

  // Transaksi Berulang
  dueRecurringRules: RecurringRule[];
  runRecurringRule: (ruleId: string) => void;
  runAllDueRecurring: () => void;
  toggleRecurringRule: (ruleId: string) => void;
  deleteRecurringRule: (ruleId: string) => void;

  // CRUD Proyek
  addProject: (data: Omit<Project, 'id' | 'createdAt'>) => Project;
  updateProject: (id: string, data: Partial<Omit<Project, 'id' | 'createdAt'>>) => void;
  deleteProject: (id: string) => void;

  // CRUD Invoice
  addInvoice: (data: Omit<Invoice, 'id'>) => Invoice;
  updateInvoice: (id: string, data: Partial<Omit<Invoice, 'id'>>) => void;
  deleteInvoice: (id: string) => void;
  recordInvoicePayment: (
    invoiceId: string,
    amount: number,
    walletId: string,
    date: string,
    note?: string,
  ) => void;

  // Target Tabungan (Sinking Funds)
  addSinkingFund: (data: Omit<SinkingFund, 'id'>) => SinkingFund;
  updateSinkingFund: (id: string, data: Partial<Omit<SinkingFund, 'id'>>) => void;
  deleteSinkingFund: (id: string) => void;
  adjustSinkingFund: (
    fundId: string,
    deltaAmount: number,
    walletId?: string,
    createTransferLog?: boolean,
  ) => void;

  // Template 1-Klik
  addTemplate: (data: Omit<TransactionTemplate, 'id'>) => TransactionTemplate;
  deleteTemplate: (id: string) => void;

  // Gamifikasi: Streak, Challenge & Self-Reward
  currentStreak: number;
  loggedToday: boolean;
  needsStreakFreeze: boolean;
  useStreakFreeze: () => void;
  addChallenge: (data: Omit<Challenge, 'id' | 'status'>) => Challenge;
  incrementChallenge: (id: string, delta?: number) => void;
  checkInChallenge: (id: string) => boolean;
  deleteChallenge: (id: string) => void;
  claimChallenge: (id: string) => void;
  addReward: (data: Omit<SelfReward, 'id' | 'claimed'>) => SelfReward;
  deleteReward: (id: string) => void;
  linkRewardPocket: (config: {
    type?: 'wallet' | 'fund';
    walletId?: string;
    fundId?: string;
  }) => void;
  depositRewardPocket: (amount: number, sourceWalletId?: string) => void;
  depositToReward: (rewardId: string, amount: number, sourceWalletId?: string) => void;
  claimReward: (
    id: string,
    options?: { recordExpense?: boolean; sourceWalletId?: string },
  ) => boolean;
  applyStarterMissionsPack: (options?: { includeMonthlyTargets?: boolean }) => void;

  // Deteksi Otomatis Notifikasi Bank & E-Wallet
  pendingAutoDetectCount: number;
  simulatedBanner: SimulatedPushBanner | null;
  dismissSimulatedBanner: () => void;
  updateAutoDetectSettings: (partial: Partial<Pick<AutoDetectState, 'enabled' | 'mode'>>) => void;
  toggleAutoDetectSource: (sourceId: NotificationSourceId) => void;
  setMerchantCategoryRule: (merchant: string, categoryId: string) => void;
  deleteMerchantCategoryRule: (merchant: string) => void;
  simulateIncomingNotification: (
    payload: IncomingNotificationPayload,
    options?: { forceMode?: AutoDetectMode },
  ) => ParsedNotificationResult;
  approveDetectedLog: (
    logId: string,
    overrides?: Partial<Omit<Transaction, 'id' | 'createdAt'>>,
  ) => void;
  ignoreDetectedLog: (logId: string) => void;
  clearResolvedDetectedLogs: () => void;
  commitDemoAutoTransaction: (parsed: ParsedNotificationResult, walletIdOverride?: string) => Transaction;

  // Introspeksi & Balance Sheet
  updateIntrospection: (partial: Partial<IntrospectionState>) => void;
  toggleAuditChecklist: (key: keyof AuditChecklistState) => void;
  saveBalanceSheetSnapshot: (input: {
    monthKey: string;
    assets: BalanceSheetAssets;
    liabilities: number;
    causeNote: string;
    nextMonthFocus: string;
  }) => BalanceSheetSnapshot;
  deleteBalanceSheetSnapshot: (id: string) => void;

  // Wishlist Cooling-Off (disimpan dalam introspection JSONB)
  addWishlistItem: (input: {
    title: string;
    estimatedPrice: number;
    coolingDays: WishlistCoolingDays;
    categoryId?: string;
    walletId?: string;
    note?: string;
  }) => WishlistItem;
  decideWishlistItem: (id: string, status: 'bought' | 'cancelled') => void;
  deleteWishlistItem: (id: string) => void;

  // Pengaturan & Data
  updateSettings: (partial: Partial<Settings>) => void;
  resetToSeedData: () => void;
  clearAllData: () => void;
  replaceState: (nextState: FinanceState, message?: string) => void;
  // Status Database Supabase
  userId: string;
  dbSyncStatus: DbSyncStatus;
  dbSyncError: string | null;
  dbLastSavedAt: string | null;
  pendingQueueCount: number;
  flushDbSync: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{
  children: React.ReactNode;
  userId: string;
  initialState: FinanceState;
}> = ({ children, userId, initialState }) => {
  const { toasts, notify, dismissToast } = useToast();
  const initialQueue = useMemo(() => loadOfflineQueue(userId), [userId]);

  const [state, setState] = useState<FinanceState>(() => initialQueue?.state ?? initialState);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [transactionModal, setTransactionModal] = useState<TransactionModalPreset | null>(null);
  const [allocationSuggestion, setAllocationSuggestion] = useState<AllocationSuggestion | null>(null);
  const [txFilterPreset, setTxFilterPreset] = useState<TransactionFilterPreset | null>(null);
  const [simulatedBanner, setSimulatedBanner] = useState<SimulatedPushBanner | null>(null);

  const [pendingQueueCount, setPendingQueueCount] = useState<number>(
    () => initialQueue?.pendingMutations ?? 0,
  );
  const [dbSyncStatus, setDbSyncStatus] = useState<DbSyncStatus>(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
    return initialQueue ? 'offline' : 'saved';
  });
  const [dbSyncError, setDbSyncError] = useState<string | null>(null);
  const [dbLastSavedAt, setDbLastSavedAt] = useState<string | null>(() => new Date().toISOString());

  const stateRef = useRef<FinanceState>(initialQueue?.state ?? initialState);
  stateRef.current = state;
  const lastSyncedStateRef = useRef<FinanceState>(initialState);
  const syncTimerRef = useRef<number | null>(null);
  const realtimeTimerRef = useRef<number | null>(null);
  const skipNextDiffRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const lastLocalWriteAtRef = useRef(0);
  const pendingQueueCountRef = useRef(initialQueue?.pendingMutations ?? 0);
  pendingQueueCountRef.current = pendingQueueCount;

  const commitDiffToCloud = useCallback(
    async (
      prev: FinanceState,
      next: FinanceState,
      options?: { silentOfflineToast?: boolean; fromQueueFlush?: boolean },
    ) => {
      if (prev === next && pendingQueueCountRef.current === 0) return;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const queued = saveOfflineQueue(userId, next, 1);
        if (queued) {
          setPendingQueueCount(loadOfflineQueue(userId)?.pendingMutations ?? 1);
          setDbSyncStatus('offline');
          setDbSyncError('Tidak ada koneksi internet. Perubahan disimpan di antrean lokal.');
          if (!options?.silentOfflineToast) {
            notify('Offline — perubahan disimpan ke antrean lokal.', 'info');
          }
        } else {
          setDbSyncStatus('offline');
          setDbSyncError('Penyimpanan lokal browser penuh atau diblokir. Jangan tutup tab hingga koneksi kembali.');
          notify('Offline & penyimpanan lokal penuh — jangan tutup halaman sebelum online.', 'error');
        }
        return;
      }

      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setDbSyncStatus('saving');
      setDbSyncError(null);

      try {
        await syncFinanceDiffToSupabase(userId, prev, next);
        lastSyncedStateRef.current = next;
        lastLocalWriteAtRef.current = Date.now();
        if (stateRef.current === next) {
          clearOfflineQueue(userId);
          setPendingQueueCount(0);
          setDbSyncStatus('saved');
          setDbLastSavedAt(new Date().toISOString());
          if (options?.fromQueueFlush) {
            notify('Antrean offline berhasil disinkronkan ke Supabase.', 'success');
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menyimpan perubahan ke Supabase.';
        if (isNetworkLikeError(err)) {
          const queued = saveOfflineQueue(userId, stateRef.current, 1);
          if (queued) {
            setPendingQueueCount(loadOfflineQueue(userId)?.pendingMutations ?? 1);
            setDbSyncError('Koneksi terputus. Perubahan masuk antrean lokal.');
          } else {
            setDbSyncError('Koneksi terputus & penyimpanan lokal penuh. Jangan tutup tab sebelum online.');
          }
          setDbSyncStatus('offline');
        } else {
          setDbSyncStatus('error');
          setDbSyncError(msg);
          notify('Gagal sinkron ke Supabase. Klik status di header untuk coba lagi.', 'error');
        }
      } finally {
        syncInFlightRef.current = false;
        // Jika ada mutasi baru selama proses sync berlangsung, segera jadwalkan sinkronisasi lanjutan
        if (
          stateRef.current !== lastSyncedStateRef.current &&
          (typeof navigator === 'undefined' || navigator.onLine !== false)
        ) {
          if (syncTimerRef.current) {
            window.clearTimeout(syncTimerRef.current);
          }
          syncTimerRef.current = window.setTimeout(() => {
            syncTimerRef.current = null;
            void commitDiffToCloud(lastSyncedStateRef.current, stateRef.current, {
              silentOfflineToast: true,
              fromQueueFlush: pendingQueueCountRef.current > 0,
            });
          }, 250);
        }
      }
    },
    [userId, notify],
  );

  const flushDbSync = useCallback(async () => {
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    const prev = lastSyncedStateRef.current;
    const queued = loadOfflineQueue(userId);
    const curr = stateRef.current !== prev ? stateRef.current : (queued?.state ?? stateRef.current);
    const wasQueued = Boolean(queued);
    if (prev === curr && !wasQueued) {
      setDbSyncStatus(
        typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saved',
      );
      return;
    }
    await commitDiffToCloud(prev, curr, {
      fromQueueFlush: wasQueued,
      silentOfflineToast: false,
    });
  }, [commitDiffToCloud, userId]);

  // Debounced auto-sync 500ms (tetap dipertahankan)
  useEffect(() => {
    if (skipNextDiffRef.current) {
      skipNextDiffRef.current = false;
      return;
    }
    if (state === lastSyncedStateRef.current && pendingQueueCountRef.current === 0) return;

    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      saveOfflineQueue(userId, state, 1);
      setPendingQueueCount(loadOfflineQueue(userId)?.pendingMutations ?? 1);
      setDbSyncStatus('offline');
      return;
    }

    setDbSyncStatus('saving');
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void commitDiffToCloud(lastSyncedStateRef.current, stateRef.current, {
        silentOfflineToast: true,
        fromQueueFlush: pendingQueueCountRef.current > 0,
      });
    }, 500);

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [state, userId, commitDiffToCloud]);

  // Deteksi event online / offline & auto-flush antrean lokal
  useEffect(() => {
    const handleOnline = () => {
      const queued = loadOfflineQueue(userId);
      if (queued || stateRef.current !== lastSyncedStateRef.current) {
        void flushDbSync();
      } else {
        setDbSyncStatus('saved');
        setDbSyncError(null);
      }
    };
    const handleOffline = () => {
      if (stateRef.current !== lastSyncedStateRef.current) {
        saveOfflineQueue(userId, stateRef.current, 1);
        setPendingQueueCount(loadOfflineQueue(userId)?.pendingMutations ?? 1);
      }
      setDbSyncStatus('offline');
      notify('Koneksi terputus — perubahan akan disimpan di antrean lokal.', 'info');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [userId, flushDbSync, notify]);

  // Supabase Realtime listener dengan debounce & loop guard
  useEffect(() => {
    if (!userId) return;
    const unsubscribe = subscribeFinanceRealtime(userId, () => {
      // Abaikan echo perubahan lokal sendiri dalam jendela 2.5 detik
      if (Date.now() - lastLocalWriteAtRef.current < 2500) return;
      // Jangan timpa perubahan lokal yang sedang disimpan / masih di antrean offline
      if (syncInFlightRef.current || pendingQueueCountRef.current > 0) return;
      if (stateRef.current !== lastSyncedStateRef.current) return;

      if (realtimeTimerRef.current) {
        window.clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = window.setTimeout(async () => {
        realtimeTimerRef.current = null;
        if (syncInFlightRef.current || pendingQueueCountRef.current > 0) return;
        if (stateRef.current !== lastSyncedStateRef.current) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

        try {
          const remote = await fetchAllFinanceDataFromSupabase(userId);
          if (!remote.exists) return;
          if (syncInFlightRef.current || stateRef.current !== lastSyncedStateRef.current) return;
          skipNextDiffRef.current = true;
          lastSyncedStateRef.current = remote.state;
          setState(remote.state);
          setDbLastSavedAt(new Date().toISOString());
          setDbSyncStatus('saved');
        } catch {
          // Diamkan kegagalan refresh pasif agar tidak mengganggu aktivitas user
        }
      }, 900);
    });

    return () => {
      if (realtimeTimerRef.current) {
        window.clearTimeout(realtimeTimerRef.current);
      }
      unsubscribe();
    };
  }, [userId]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.theme]);

  const workspaceMode = state.settings.activeWorkspace;
  const theme = state.settings.theme;
  const hideBalances = Boolean(state.settings.hideBalances);
  setPrivacyMode(hideBalances);

  const setWorkspaceMode = useCallback((mode: WorkspaceMode) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, activeWorkspace: mode },
    }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: prev.settings.theme === 'dark' ? 'light' : 'dark',
      },
    }));
  }, []);

  const toggleHideBalances = useCallback(() => {
    setState((prev) => {
      const nextHidden = !prev.settings.hideBalances;
      setPrivacyMode(nextHidden);
      return {
        ...prev,
        settings: {
          ...prev.settings,
          hideBalances: nextHidden,
        },
      };
    });
  }, []);

  const navigateToTransactions = useCallback((preset?: TransactionFilterPreset) => {
    setTxFilterPreset(preset ?? null);
    setActiveTab('transaksi');
  }, []);

  const clearTxFilterPreset = useCallback(() => {
    setTxFilterPreset(null);
  }, []);

  const openTransactionModal = useCallback(
    (preset?: Partial<TransactionModalPreset>) => {
      setTransactionModal({
        mode: preset?.mode ?? 'create',
        defaultTab: preset?.defaultTab,
        transaction: preset?.transaction,
        defaultType: preset?.defaultType ?? 'pengeluaran',
        defaultTransferSubtype: preset?.defaultTransferSubtype,
        defaultWorkspace:
          preset?.defaultWorkspace ??
          (workspaceMode === 'semua' ? 'pribadi' : workspaceMode),
        defaultWalletId: preset?.defaultWalletId,
        defaultToWalletId: preset?.defaultToWalletId,
        defaultProjectId: preset?.defaultProjectId,
        defaultAmount: preset?.defaultAmount,
        defaultNote: preset?.defaultNote,
        defaultDate: preset?.defaultDate,
      });
    },
    [workspaceMode],
  );

  const closeTransactionModal = useCallback(() => {
    setTransactionModal(null);
  }, []);

  const maybeTriggerAllocation = useCallback(
    (amount: number, walletId: string, note: string, settings: Settings) => {
      if (!settings.autoAllocationEnabled || amount <= 0) return;
      const taxPct = Math.max(0, settings.taxAllocationPercent);
      const equipPct = Math.max(0, settings.equipmentAllocationPercent);
      if (taxPct + equipPct <= 0) return;

      const taxAmount = Math.round((amount * taxPct) / 100);
      const equipmentAmount = Math.round((amount * equipPct) / 100);
      setAllocationSuggestion({
        sourceAmount: amount,
        sourceNote: note || 'Pemasukan Pekerjaan',
        walletId,
        taxAmount,
        taxPercent: taxPct,
        equipmentAmount,
        equipmentPercent: equipPct,
        netUsable: Math.max(0, amount - taxAmount - equipmentAmount),
      });
    },
    [],
  );

  const dismissAllocationSuggestion = useCallback(() => {
    setAllocationSuggestion(null);
  }, []);

  const applyAllocationSuggestion = useCallback(
    (toWalletId: string, taxFundId?: string, equipFundId?: string) => {
      if (!allocationSuggestion) return;
      const totalAlloc = allocationSuggestion.taxAmount + allocationSuggestion.equipmentAmount;
      if (totalAlloc <= 0) {
        setAllocationSuggestion(null);
        return;
      }

      setState((prev) => {
        const shouldTransfer = Boolean(toWalletId && toWalletId !== allocationSuggestion.walletId);
        const newTx: Transaction[] = shouldTransfer
          ? [
              {
                id: generateId('tx'),
                date: getTodayISO(),
                amount: totalAlloc,
                type: 'transfer',
                transferSubtype: 'biasa',
                workspace: 'pekerjaan',
                walletId: allocationSuggestion.walletId,
                toWalletId,
                note: `Alokasi otomatis (${allocationSuggestion.taxPercent}% pajak, ${allocationSuggestion.equipmentPercent}% modal) — ${allocationSuggestion.sourceNote}`,
                createdAt: new Date().toISOString(),
              },
            ]
          : [];

        // Cegah hitung ganda: hanya tambah saldo sinking fund bila dompet tertautnya cocok dengan toWalletId
        // (atau jika tidak ada transfer dompet dan sinking fund tertaut ke dompet asal / tanpa dompet)
        const updatedFunds = prev.sinkingFunds.map((fund) => {
          const matchesTargetWallet = shouldTransfer
            ? !fund.walletId || fund.walletId === toWalletId
            : !fund.walletId || fund.walletId === allocationSuggestion.walletId;

          if (!matchesTargetWallet) return fund;

          if (fund.id === taxFundId && allocationSuggestion.taxAmount > 0) {
            return {
              ...fund,
              walletId: fund.walletId ?? (shouldTransfer ? toWalletId : allocationSuggestion.walletId),
              currentAmount: fund.currentAmount + allocationSuggestion.taxAmount,
            };
          }
          if (fund.id === equipFundId && allocationSuggestion.equipmentAmount > 0) {
            return {
              ...fund,
              walletId: fund.walletId ?? (shouldTransfer ? toWalletId : allocationSuggestion.walletId),
              currentAmount: fund.currentAmount + allocationSuggestion.equipmentAmount,
            };
          }
          return fund;
        });

        return {
          ...prev,
          transactions: [...newTx, ...prev.transactions],
          sinkingFunds: updatedFunds,
        };
      });

      setAllocationSuggestion(null);
      notify('Alokasi dana pajak & modal berhasil dicatat.');
    },
    [allocationSuggestion, notify],
  );

  // Dompet
  const addWallet = useCallback(
    (data: Omit<Wallet, 'id'>): Wallet => {
      const created: Wallet = { ...data, id: generateId('w') };
      setState((prev) => ({ ...prev, wallets: [...prev.wallets, created] }));
      notify(`Dompet "${created.name}" berhasil ditambahkan.`);
      return created;
    },
    [notify],
  );

  const updateWallet = useCallback(
    (id: string, data: Partial<Omit<Wallet, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        wallets: prev.wallets.map((w) => (w.id === id ? { ...w, ...data } : w)),
      }));
      notify('Informasi dompet diperbarui.');
    },
    [notify],
  );

  const getWalletUsage = useCallback(
    (id: string) => {
      const transactions = state.transactions.filter(
        (tx) => tx.walletId === id || tx.toWalletId === id,
      ).length;
      const recurringRules = state.recurringRules.filter((r) => r.walletId === id).length;
      const templates = state.templates.filter((t) => t.walletId === id).length;
      const sinkingFunds = state.sinkingFunds.filter((f) => f.walletId === id).length;
      return {
        transactions,
        recurringRules,
        templates,
        sinkingFunds,
        total: transactions + recurringRules + templates + sinkingFunds,
      };
    },
    [state.transactions, state.recurringRules, state.templates, state.sinkingFunds],
  );

  const deleteWallet = useCallback(
    (id: string, replacementWalletId?: string): boolean => {
      const usage = getWalletUsage(id);
      if (usage.total > 0) {
        if (
          !replacementWalletId ||
          replacementWalletId === id ||
          !state.wallets.some((w) => w.id === replacementWalletId)
        ) {
          notify('Pilih dompet pengganti sebelum menghapus dompet yang masih digunakan.', 'error');
          return false;
        }
      }

      const targetName = replacementWalletId
        ? state.wallets.find((w) => w.id === replacementWalletId)?.name
        : undefined;

      setState((prev) => ({
        ...prev,
        wallets: prev.wallets.filter((w) => w.id !== id),
        transactions: replacementWalletId
          ? prev.transactions.map((tx) => {
              const nextWalletId = tx.walletId === id ? replacementWalletId : tx.walletId;
              const nextToWalletId =
                tx.toWalletId === id ? replacementWalletId : tx.toWalletId;
              if (nextWalletId === tx.walletId && nextToWalletId === tx.toWalletId) return tx;
              return { ...tx, walletId: nextWalletId, toWalletId: nextToWalletId };
            })
          : prev.transactions,
        recurringRules: replacementWalletId
          ? prev.recurringRules.map((r) =>
              r.walletId === id ? { ...r, walletId: replacementWalletId } : r,
            )
          : prev.recurringRules,
        templates: replacementWalletId
          ? prev.templates.map((t) =>
              t.walletId === id ? { ...t, walletId: replacementWalletId } : t,
            )
          : prev.templates,
        sinkingFunds: replacementWalletId
          ? prev.sinkingFunds.map((f) =>
              f.walletId === id ? { ...f, walletId: replacementWalletId } : f,
            )
          : prev.sinkingFunds,
        introspection: {
          ...prev.introspection,
          ...(prev.introspection.spendingCapWalletId === id
            ? { spendingCapWalletId: replacementWalletId || undefined }
            : {}),
          ...(prev.introspection.wishlistItems?.some((item) => item.walletId === id)
            ? {
                wishlistItems: prev.introspection.wishlistItems.map((item) =>
                  item.walletId === id
                    ? { ...item, walletId: replacementWalletId || undefined }
                    : item,
                ),
              }
            : {}),
        },
        gamification:
          prev.gamification.linkedRewardWalletId === id
            ? replacementWalletId
              ? { ...prev.gamification, linkedRewardWalletId: replacementWalletId }
              : {
                  ...prev.gamification,
                  linkedRewardType: undefined,
                  linkedRewardWalletId: undefined,
                }
            : prev.gamification,
      }));

      notify(
        usage.total > 0 && targetName
          ? `Data dipindahkan ke "${targetName}" dan dompet berhasil dihapus.`
          : 'Dompet berhasil dihapus.',
      );
      return true;
    },
    [getWalletUsage, state.wallets, notify],
  );

  // Kategori
  const addCategory = useCallback(
    (data: Omit<Category, 'id'>): Category => {
      const created: Category = { ...data, id: generateId('cat') };
      setState((prev) => ({ ...prev, categories: [...prev.categories, created] }));
      notify(`Kategori "${created.name}" berhasil ditambahkan.`);
      return created;
    },
    [notify],
  );

  const updateCategory = useCallback(
    (id: string, data: Partial<Omit<Category, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === id ? { ...c, ...data } : c)),
      }));
      notify('Kategori diperbarui.');
    },
    [notify],
  );

  const getCategoryUsage = useCallback(
    (id: string) => {
      const transactions = state.transactions.filter((tx) => tx.categoryId === id).length;
      const recurringRules = state.recurringRules.filter((r) => r.categoryId === id).length;
      const templates = state.templates.filter((t) => t.categoryId === id).length;
      return {
        transactions,
        recurringRules,
        templates,
        total: transactions + recurringRules + templates,
      };
    },
    [state.transactions, state.recurringRules, state.templates],
  );

  const deleteCategory = useCallback(
    (id: string, replacementCategoryId?: string): boolean => {
      const usage = getCategoryUsage(id);
      if (usage.total > 0) {
        if (
          !replacementCategoryId ||
          replacementCategoryId === id ||
          !state.categories.some((c) => c.id === replacementCategoryId)
        ) {
          notify('Pilih kategori pengganti sebelum menghapus kategori yang masih digunakan.', 'error');
          return false;
        }
      }

      const targetName = replacementCategoryId
        ? state.categories.find((c) => c.id === replacementCategoryId)?.name
        : undefined;

      setState((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
        transactions: replacementCategoryId
          ? prev.transactions.map((tx) =>
              tx.categoryId === id ? { ...tx, categoryId: replacementCategoryId } : tx,
            )
          : prev.transactions,
        recurringRules: replacementCategoryId
          ? prev.recurringRules.map((r) =>
              r.categoryId === id ? { ...r, categoryId: replacementCategoryId } : r,
            )
          : prev.recurringRules,
        templates: replacementCategoryId
          ? prev.templates.map((t) =>
              t.categoryId === id ? { ...t, categoryId: replacementCategoryId } : t,
            )
          : prev.templates,
        introspection: prev.introspection.wishlistItems?.some((item) => item.categoryId === id)
          ? {
              ...prev.introspection,
              wishlistItems: prev.introspection.wishlistItems.map((item) =>
                item.categoryId === id
                  ? { ...item, categoryId: replacementCategoryId || undefined }
                  : item,
              ),
            }
          : prev.introspection,
      }));

      notify(
        usage.total > 0 && targetName
          ? `Data dipindahkan ke "${targetName}" dan kategori berhasil dihapus.`
          : 'Kategori berhasil dihapus.',
      );
      return true;
    },
    [getCategoryUsage, state.categories, notify],
  );

  // Transaksi
  const addTransaction = useCallback(
    (
      data: Omit<Transaction, 'id' | 'createdAt'>,
      recurringOption?: { enabled: boolean; frequency: RecurringRule['frequency']; title?: string },
    ): Transaction => {
      let recurringRuleId: string | undefined;
      let newRule: RecurringRule | undefined;

      if (
        recurringOption?.enabled &&
        data.type !== 'transfer' &&
        data.categoryId
      ) {
        recurringRuleId = generateId('rec');
        newRule = {
          id: recurringRuleId,
          title: recurringOption.title?.trim() || data.note || 'Transaksi Berulang',
          amount: data.amount,
          type: data.type,
          workspace: data.workspace,
          walletId: data.walletId,
          categoryId: data.categoryId,
          projectId: data.projectId,
          frequency: recurringOption.frequency,
          nextDate: advanceRecurringDate(data.date, recurringOption.frequency),
          active: true,
        };
      }

      const created: Transaction = {
        ...data,
        id: generateId('tx'),
        isRecurring: Boolean(recurringOption?.enabled && data.type !== 'transfer'),
        recurringRuleId,
        createdAt: new Date().toISOString(),
      };

      const today = getTodayISO();
      const alreadyLoggedToday = state.gamification.loggedDates.includes(today);

      setState((prev) => {
        const nextLoggedDates = prev.gamification.loggedDates.includes(today)
          ? prev.gamification.loggedDates
          : [...prev.gamification.loggedDates, today];
        const { currentStreak: nextStreak } = computeCurrentStreak(nextLoggedDates, true);
        const earnedPoints = alreadyLoggedToday ? 5 : 15;

        return {
          ...prev,
          transactions: [created, ...prev.transactions],
          recurringRules: newRule ? [newRule, ...prev.recurringRules] : prev.recurringRules,
          gamification: {
            ...prev.gamification,
            points: prev.gamification.points + earnedPoints,
            lastLoggedDate: today,
            loggedDates: nextLoggedDates,
            maxStreak: Math.max(prev.gamification.maxStreak, nextStreak),
          },
        };
      });

      const baseMsg =
        data.type === 'transfer'
          ? 'Transfer saldo berhasil dicatat'
          : data.type === 'pemasukan'
            ? 'Pemasukan berhasil dicatat'
            : 'Pengeluaran berhasil dicatat';

      notify(
        alreadyLoggedToday ? `${baseMsg} (+5 Poin)` : `${baseMsg} · Streak hari ini aktif! (+15 Poin)`,
        alreadyLoggedToday ? 'success' : 'reward',
      );

      if (created.type === 'pemasukan' && created.workspace === 'pekerjaan') {
        maybeTriggerAllocation(created.amount, created.walletId, created.note, state.settings);
      }

      return created;
    },
    [notify, maybeTriggerAllocation, state.settings, state.gamification.loggedDates],
  );

  const updateTransaction = useCallback(
    (id: string, data: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) => (tx.id === id ? { ...tx, ...data } : tx)),
      }));
      notify('Transaksi berhasil diperbarui.');
    },
    [notify],
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((tx) => tx.id !== id),
      }));
      notify('Transaksi dihapus.');
    },
    [notify],
  );

  // Transaksi Berulang
  const dueRecurringRules = useMemo(() => {
    const today = getTodayISO();
    return state.recurringRules.filter((rule) => rule.active && rule.nextDate <= today);
  }, [state.recurringRules]);

  const runRecurringRule = useCallback(
    (ruleId: string) => {
      const rule = state.recurringRules.find((r) => r.id === ruleId);
      if (!rule) return;
      const newTx: Transaction = {
        id: generateId('tx'),
        date: rule.nextDate,
        amount: rule.amount,
        type: rule.type,
        workspace: rule.workspace,
        walletId: rule.walletId,
        categoryId: rule.categoryId,
        projectId: rule.projectId,
        note: `${rule.title} (Otomatis Berulang)`,
        isRecurring: true,
        recurringRuleId: rule.id,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        transactions: [newTx, ...prev.transactions],
        recurringRules: prev.recurringRules.map((r) =>
          r.id === ruleId
            ? { ...r, nextDate: advanceRecurringDate(r.nextDate, r.frequency) }
            : r,
        ),
      }));
      notify(`Transaksi berulang "${rule.title}" berhasil dicatat.`);
    },
    [state.recurringRules, notify],
  );

  const runAllDueRecurring = useCallback(() => {
    const today = getTodayISO();
    const due = state.recurringRules.filter((r) => r.active && r.nextDate <= today);
    if (due.length === 0) return;

    const newTxs: Transaction[] = [];
    const nextDatesMap = new Map<string, string>();
    let workIncomeTotal = 0;
    let workIncomeWalletId = '';
    let workIncomeNote = '';

    for (const rule of due) {
      let cursor = rule.nextDate;
      let count = 0;
      const MAX_CATCHUP = 12;

      while (cursor <= today && count < MAX_CATCHUP) {
        newTxs.push({
          id: generateId('tx'),
          date: cursor,
          amount: rule.amount,
          type: rule.type,
          workspace: rule.workspace,
          walletId: rule.walletId,
          categoryId: rule.categoryId,
          projectId: rule.projectId,
          note: `${rule.title} (Otomatis Berulang)`,
          isRecurring: true,
          recurringRuleId: rule.id,
          createdAt: new Date().toISOString(),
        });

        if (rule.type === 'pemasukan' && rule.workspace === 'pekerjaan') {
          workIncomeTotal += rule.amount;
          workIncomeWalletId = rule.walletId;
          workIncomeNote = rule.title;
        }

        const advanced = advanceRecurringDate(cursor, rule.frequency);
        if (advanced <= cursor) break;
        cursor = advanced;
        count += 1;
      }

      nextDatesMap.set(rule.id, cursor);
    }

    setState((prev) => ({
      ...prev,
      transactions: [...newTxs, ...prev.transactions],
      recurringRules: prev.recurringRules.map((r) => {
        const nextDate = nextDatesMap.get(r.id);
        return nextDate ? { ...r, nextDate } : r;
      }),
    }));

    notify(`${newTxs.length} transaksi berulang berhasil dicatat.`);

    if (workIncomeTotal > 0 && workIncomeWalletId) {
      maybeTriggerAllocation(
        workIncomeTotal,
        workIncomeWalletId,
        workIncomeNote || 'Pemasukan Pekerjaan Berulang',
        state.settings,
      );
    }
  }, [state.recurringRules, state.settings, notify, maybeTriggerAllocation]);

  const toggleRecurringRule = useCallback((ruleId: string) => {
    setState((prev) => ({
      ...prev,
      recurringRules: prev.recurringRules.map((r) =>
        r.id === ruleId ? { ...r, active: !r.active } : r,
      ),
    }));
  }, []);

  const deleteRecurringRule = useCallback(
    (ruleId: string) => {
      setState((prev) => ({
        ...prev,
        recurringRules: prev.recurringRules.filter((r) => r.id !== ruleId),
      }));
      notify('Jadwal transaksi berulang dihapus.');
    },
    [notify],
  );

  // Proyek
  const addProject = useCallback(
    (data: Omit<Project, 'id' | 'createdAt'>): Project => {
      const created: Project = {
        ...data,
        id: generateId('prj'),
        createdAt: getTodayISO(),
      };
      setState((prev) => ({ ...prev, projects: [created, ...prev.projects] }));
      notify(`Proyek "${created.name}" berhasil dibuat.`);
      return created;
    },
    [notify],
  );

  const updateProject = useCallback(
    (id: string, data: Partial<Omit<Project, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === id ? { ...p, ...data } : p)),
      }));
      notify('Proyek berhasil diperbarui.');
    },
    [notify],
  );

  const deleteProject = useCallback(
    (id: string) => {
      setState((prev) => {
        const deletedInvoiceIds = new Set(
          prev.invoices.filter((inv) => inv.projectId === id).map((inv) => inv.id),
        );
        return {
          ...prev,
          projects: prev.projects.filter((p) => p.id !== id),
          invoices: prev.invoices.filter((inv) => inv.projectId !== id),
          transactions: prev.transactions.map((tx) => {
            const clearPrj = tx.projectId === id;
            const clearInv = Boolean(tx.invoiceId && deletedInvoiceIds.has(tx.invoiceId));
            if (!clearPrj && !clearInv) return tx;
            return {
              ...tx,
              projectId: clearPrj ? undefined : tx.projectId,
              invoiceId: clearInv ? undefined : tx.invoiceId,
            };
          }),
          recurringRules: prev.recurringRules.map((r) =>
            r.projectId === id ? { ...r, projectId: undefined } : r,
          ),
        };
      });
      notify('Proyek dan invoice terkait telah dihapus.');
    },
    [notify],
  );

  // Invoice
  const addInvoice = useCallback(
    (data: Omit<Invoice, 'id'>): Invoice => {
      const created: Invoice = { ...data, id: generateId('inv') };
      setState((prev) => ({ ...prev, invoices: [created, ...prev.invoices] }));
      notify(`Invoice ${created.invoiceNumber} berhasil dibuat.`);
      return created;
    },
    [notify],
  );

  const updateInvoice = useCallback(
    (id: string, data: Partial<Omit<Invoice, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        invoices: prev.invoices.map((inv) => (inv.id === id ? { ...inv, ...data } : inv)),
      }));
      notify('Status invoice diperbarui.');
    },
    [notify],
  );

  const deleteInvoice = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        invoices: prev.invoices.filter((inv) => inv.id !== id),
        transactions: prev.transactions.map((tx) =>
          tx.invoiceId === id ? { ...tx, invoiceId: undefined } : tx,
        ),
      }));
      notify('Invoice dihapus.');
    },
    [notify],
  );

  const recordInvoicePayment = useCallback(
    (invoiceId: string, amount: number, walletId: string, date: string, note?: string) => {
      const inv = state.invoices.find((i) => i.id === invoiceId);
      if (!inv || amount <= 0) return;

      const nextPaid = inv.paidAmount + amount;
      const isFullyPaid = nextPaid >= inv.amount;
      const workIncomeCat =
        state.categories.find((c) => c.workspace === 'pekerjaan' && c.type === 'pemasukan') ??
        state.categories.find((c) => c.type === 'pemasukan');

      const txNote =
        note?.trim() ||
        `Pembayaran ${inv.invoiceNumber} (${isFullyPaid ? 'Lunas' : 'DP'}) — ${inv.clientName}`;

      const newTx: Transaction = {
        id: generateId('tx'),
        date,
        amount,
        type: 'pemasukan',
        workspace: 'pekerjaan',
        walletId,
        categoryId: workIncomeCat?.id,
        projectId: inv.projectId,
        invoiceId: inv.id,
        note: txNote,
        createdAt: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        invoices: prev.invoices.map((i) =>
          i.id === invoiceId
            ? {
                ...i,
                paidAmount: Math.min(i.amount, nextPaid),
                status: isFullyPaid ? 'lunas' : 'dp_masuk',
              }
            : i,
        ),
        transactions: [newTx, ...prev.transactions],
      }));

      notify(
        isFullyPaid
          ? `Invoice ${inv.invoiceNumber} lunas & pemasukan dicatat.`
          : `Pembayaran DP untuk ${inv.invoiceNumber} berhasil dicatat.`,
      );

      maybeTriggerAllocation(amount, walletId, txNote, state.settings);
    },
    [state.invoices, state.categories, state.settings, notify, maybeTriggerAllocation],
  );

  // Target Tabungan
  const addSinkingFund = useCallback(
    (data: Omit<SinkingFund, 'id'>): SinkingFund => {
      const created: SinkingFund = { ...data, id: generateId('sf') };
      setState((prev) => ({ ...prev, sinkingFunds: [...prev.sinkingFunds, created] }));
      notify(`Target "${created.name}" berhasil dibuat.`);
      return created;
    },
    [notify],
  );

  const updateSinkingFund = useCallback(
    (id: string, data: Partial<Omit<SinkingFund, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        sinkingFunds: prev.sinkingFunds.map((f) => (f.id === id ? { ...f, ...data } : f)),
      }));
      notify('Target tabungan diperbarui.');
    },
    [notify],
  );

  const deleteSinkingFund = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        sinkingFunds: prev.sinkingFunds.filter((f) => f.id !== id),
        gamification:
          prev.gamification.linkedRewardFundId === id
            ? {
                ...prev.gamification,
                linkedRewardType: undefined,
                linkedRewardFundId: undefined,
              }
            : prev.gamification,
      }));
      notify('Target tabungan dihapus.');
    },
    [notify],
  );

  const adjustSinkingFund = useCallback(
    (
      fundId: string,
      deltaAmount: number,
      walletId?: string,
      createTransferLog = false,
    ) => {
      const fund = state.sinkingFunds.find((f) => f.id === fundId);
      if (!fund || deltaAmount === 0) return;

      const updatedAmount = Math.max(0, fund.currentAmount + deltaAmount);
      const newTxs: Transaction[] = [];

      if (createTransferLog && walletId && fund.walletId && walletId !== fund.walletId) {
        newTxs.push({
          id: generateId('tx'),
          date: getTodayISO(),
          amount: Math.abs(deltaAmount),
          type: 'transfer',
          transferSubtype: 'biasa',
          workspace: fund.workspace,
          walletId: deltaAmount > 0 ? walletId : fund.walletId,
          toWalletId: deltaAmount > 0 ? fund.walletId : walletId,
          note: `${deltaAmount > 0 ? 'Setor' : 'Tarik'} target tabungan: ${fund.name}`,
          createdAt: new Date().toISOString(),
        });
      }

      setState((prev) => ({
        ...prev,
        sinkingFunds: prev.sinkingFunds.map((f) =>
          f.id === fundId ? { ...f, currentAmount: updatedAmount } : f,
        ),
        transactions: [...newTxs, ...prev.transactions],
      }));

      notify(
        deltaAmount > 0
          ? `Setoran ke "${fund.name}" berhasil ditambahkan.`
          : `Penarikan dari "${fund.name}" berhasil dicatat.`,
      );
    },
    [state.sinkingFunds, notify],
  );

  // Template Transaksi 1-Klik
  const addTemplate = useCallback(
    (data: Omit<TransactionTemplate, 'id'>): TransactionTemplate => {
      const created: TransactionTemplate = { ...data, id: generateId('tpl') };
      setState((prev) => ({ ...prev, templates: [...prev.templates, created] }));
      notify(`Template "${created.label}" ditambahkan.`);
      return created;
    },
    [notify],
  );

  const deleteTemplate = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        templates: prev.templates.filter((t) => t.id !== id),
      }));
      notify('Template dihapus.');
    },
    [notify],
  );

  // Gamifikasi: Streak, Challenge & Self-Reward
  const streakMeta = useMemo(
    () => computeCurrentStreak(state.gamification.loggedDates, state.gamification.streakFreezes > 0),
    [state.gamification.loggedDates, state.gamification.streakFreezes],
  );

  const useStreakFreeze = useCallback(() => {
    if (state.gamification.streakFreezes <= 0) {
      notify('Streak Freeze sudah habis bulan ini.', 'error');
      return;
    }
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const y = yesterdayDate.getFullYear();
    const m = String(yesterdayDate.getMonth() + 1).padStart(2, '0');
    const d = String(yesterdayDate.getDate()).padStart(2, '0');
    const yesterdayISO = `${y}-${m}-${d}`;

    setState((prev) => ({
      ...prev,
      gamification: {
        ...prev.gamification,
        streakFreezes: Math.max(0, prev.gamification.streakFreezes - 1),
        loggedDates: prev.gamification.loggedDates.includes(yesterdayISO)
          ? prev.gamification.loggedDates
          : [...prev.gamification.loggedDates, yesterdayISO],
      },
    }));
    notify('Streak Freeze berhasil digunakan! Streak harianmu aman.', 'reward');
  }, [state.gamification.streakFreezes, notify]);

  const addChallenge = useCallback(
    (data: Omit<Challenge, 'id' | 'status'>): Challenge => {
      const created: Challenge = {
        ...data,
        id: generateId('ch'),
        status: data.currentValue >= data.targetValue ? 'completed' : 'active',
      };
      setState((prev) => ({
        ...prev,
        gamification: {
          ...prev.gamification,
          challenges: [created, ...prev.gamification.challenges],
        },
      }));
      notify(`Tantangan "${created.title}" aktif!`);
      return created;
    },
    [notify],
  );

  const checkInChallenge = useCallback(
    (id: string): boolean => {
      const current = state.gamification.challenges.find((ch) => ch.id === id);
      if (!current || current.status === 'claimed') return false;

      const evalResult = evaluateChallenge(current, state);
      if (evalResult.mode !== 'daily_checkin') {
        notify('Tantangan ini diverifikasi otomatis dari data transaksi nyata.', 'info');
        return false;
      }
      if (evalResult.blockedReason) {
        notify(evalResult.blockedReason, 'error');
        return false;
      }
      if (evalResult.alreadyCheckedInToday) {
        notify('Check-in hari ini sudah tercatat. Kembali lagi besok untuk melanjutkan!', 'info');
        return false;
      }
      if (!evalResult.canCheckInToday) return false;

      const todayISO = getTodayISO();
      const nextCheckedDates = Array.from(new Set([...(current.checkedDates ?? []), todayISO]));
      const nextVal = Math.min(current.targetValue, nextCheckedDates.length);
      const justCompleted = nextVal >= current.targetValue;

      setState((prev) => ({
        ...prev,
        gamification: {
          ...prev.gamification,
          challenges: prev.gamification.challenges.map((ch) => {
            if (ch.id !== id || ch.status === 'claimed') return ch;
            const mergedDates = Array.from(new Set([...(ch.checkedDates ?? []), todayISO]));
            const updatedVal = Math.min(ch.targetValue, mergedDates.length);
            return {
              ...ch,
              checkedDates: mergedDates,
              currentValue: updatedVal,
              status: updatedVal >= ch.targetValue ? 'completed' : 'active',
            };
          }),
        },
      }));

      if (justCompleted) {
        triggerConfetti('celebration');
        notify(`Tantangan "${current.title}" selesai & terverifikasi! Klaim poin hadiahmu.`, 'reward');
      } else {
        notify(
          `Check-in harian "${current.title}" tercatat (${nextVal}/${current.targetValue} ${current.unitLabel}).`,
          'success',
        );
      }
      return true;
    },
    [state, notify],
  );

  // Alias kompatibilitas: arahkan ke checkInChallenge anti-curang (maks 1x/hari)
  const incrementChallenge = useCallback(
    (id: string) => {
      checkInChallenge(id);
    },
    [checkInChallenge],
  );

  const deleteChallenge = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        gamification: {
          ...prev.gamification,
          challenges: prev.gamification.challenges.filter((ch) => ch.id !== id),
        },
      }));
      notify('Tantangan dihapus.');
    },
    [notify],
  );

  const claimChallenge = useCallback(
    (id: string) => {
      const target = state.gamification.challenges.find((ch) => ch.id === id);
      if (!target || target.status === 'claimed') return;

      const evalResult = evaluateChallenge(target, state);
      if (!evalResult.isComplete) {
        notify(
          evalResult.blockedReason ||
            'Syarat tantangan belum terpenuhi secara terverifikasi.',
          'error',
        );
        return;
      }

      setState((prev) => ({
        ...prev,
        gamification: {
          ...prev.gamification,
          points: prev.gamification.points + target.rewardPoints,
          challenges: prev.gamification.challenges.map((ch) =>
            ch.id === id ? { ...ch, currentValue: ch.targetValue, status: 'claimed' } : ch,
          ),
        },
      }));
      triggerConfetti('gold');
      notify(`Selamat! +${target.rewardPoints} Poin dari "${target.title}" berhasil diklaim!`, 'reward');
    },
    [state, notify],
  );

  const addReward = useCallback(
    (data: Omit<SelfReward, 'id' | 'claimed'>): SelfReward => {
      const created: SelfReward = { ...data, id: generateId('rw'), claimed: false };
      setState((prev) => ({
        ...prev,
        gamification: {
          ...prev.gamification,
          rewards: [created, ...prev.gamification.rewards],
        },
      }));
      notify(`Self-Reward "${created.title}" ditambahkan ke katalog.`);
      return created;
    },
    [notify],
  );

  const deleteReward = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        gamification: {
          ...prev.gamification,
          rewards: prev.gamification.rewards.filter((rw) => rw.id !== id),
        },
      }));
      notify('Self-Reward dihapus.');
    },
    [notify],
  );

  const linkRewardPocket = useCallback(
    (config: { type?: 'wallet' | 'fund'; walletId?: string; fundId?: string }) => {
      setState((prev) => ({
        ...prev,
        gamification: {
          ...prev.gamification,
          linkedRewardType: config.type,
          linkedRewardWalletId: config.type === 'wallet' ? config.walletId : undefined,
          linkedRewardFundId: config.type === 'fund' ? config.fundId : undefined,
        },
      }));
      if (config.type === 'wallet' && config.walletId) {
        const w = state.wallets.find((item) => item.id === config.walletId);
        notify(`Kantong Self-Reward ditautkan ke dompet "${w?.name ?? 'Dompet'}".`, 'success');
      } else if (config.type === 'fund' && config.fundId) {
        const f = state.sinkingFunds.find((item) => item.id === config.fundId);
        notify(`Kantong Self-Reward ditautkan ke target "${f?.name ?? 'Tabungan'}".`, 'success');
      } else {
        notify('Kantong Self-Reward beralih ke mode lokal.');
      }
    },
    [state.wallets, state.sinkingFunds, notify],
  );

  const depositRewardPocket = useCallback(
    (amount: number, sourceWalletId?: string) => {
      if (amount <= 0) return;

      const gamNow = state.gamification;
      const targetWalletIdNow =
        gamNow.linkedRewardType === 'wallet' && gamNow.linkedRewardWalletId
          ? gamNow.linkedRewardWalletId
          : gamNow.linkedRewardType === 'fund' && gamNow.linkedRewardFundId
            ? state.sinkingFunds.find((f) => f.id === gamNow.linkedRewardFundId)?.walletId
            : undefined;
      const willTransfer = Boolean(
        sourceWalletId && targetWalletIdNow && sourceWalletId !== targetWalletIdNow,
      );

      setState((prev) => {
        const gam = prev.gamification;
        const linkedType = gam.linkedRewardType;
        const targetWalletId =
          linkedType === 'wallet' && gam.linkedRewardWalletId
            ? gam.linkedRewardWalletId
            : linkedType === 'fund' && gam.linkedRewardFundId
              ? prev.sinkingFunds.find((f) => f.id === gam.linkedRewardFundId)?.walletId
              : undefined;

        const nextTransactions = [...prev.transactions];
        if (sourceWalletId && targetWalletId && sourceWalletId !== targetWalletId) {
          nextTransactions.unshift({
            id: generateId('tx'),
            date: getTodayISO(),
            amount,
            type: 'transfer',
            transferSubtype: 'biasa',
            workspace: 'pribadi',
            walletId: sourceWalletId,
            toWalletId: targetWalletId,
            note: 'Setor ke Kantong Self-Reward',
            createdAt: new Date().toISOString(),
          });
        }

        const nextSinkingFunds =
          linkedType === 'fund' && gam.linkedRewardFundId
            ? prev.sinkingFunds.map((f) =>
                f.id === gam.linkedRewardFundId
                  ? { ...f, currentAmount: f.currentAmount + amount }
                  : f,
              )
            : prev.sinkingFunds;

        const isLinked =
          (linkedType === 'wallet' && Boolean(gam.linkedRewardWalletId)) ||
          (linkedType === 'fund' && Boolean(gam.linkedRewardFundId));

        return {
          ...prev,
          transactions: nextTransactions,
          sinkingFunds: nextSinkingFunds,
          gamification: {
            ...gam,
            rewardPocketBalance: isLinked
              ? gam.rewardPocketBalance
              : gam.rewardPocketBalance + amount,
          },
        };
      });

      notify(
        willTransfer
          ? 'Transfer ke Kantong Self-Reward berhasil dicatat (bukan pengeluaran).'
          : 'Saldo Kantong Self-Reward bertambah!',
        'reward',
      );
    },
    [state.gamification, state.sinkingFunds, notify],
  );

  const depositToReward = useCallback(
    (rewardId: string, amount: number, sourceWalletId?: string) => {
      if (amount <= 0) return;

      const gamNow = state.gamification;
      const targetWalletIdNow =
        gamNow.linkedRewardType === 'wallet' && gamNow.linkedRewardWalletId
          ? gamNow.linkedRewardWalletId
          : gamNow.linkedRewardType === 'fund' && gamNow.linkedRewardFundId
            ? state.sinkingFunds.find((f) => f.id === gamNow.linkedRewardFundId)?.walletId
            : undefined;
      const willTransfer = Boolean(
        sourceWalletId && targetWalletIdNow && sourceWalletId !== targetWalletIdNow,
      );

      setState((prev) => {
        const gam = prev.gamification;
        const rw = gam.rewards.find((r) => r.id === rewardId);
        const linkedType = gam.linkedRewardType;
        const targetWalletId =
          linkedType === 'wallet' && gam.linkedRewardWalletId
            ? gam.linkedRewardWalletId
            : linkedType === 'fund' && gam.linkedRewardFundId
              ? prev.sinkingFunds.find((f) => f.id === gam.linkedRewardFundId)?.walletId
              : undefined;

        const nextTransactions = [...prev.transactions];
        if (sourceWalletId && targetWalletId && sourceWalletId !== targetWalletId) {
          nextTransactions.unshift({
            id: generateId('tx'),
            date: getTodayISO(),
            amount,
            type: 'transfer',
            transferSubtype: 'biasa',
            workspace: 'pribadi',
            walletId: sourceWalletId,
            toWalletId: targetWalletId,
            note: `Tabungan Self-Reward: ${rw?.title ?? 'Reward'}`,
            createdAt: new Date().toISOString(),
          });
        }

        const nextSinkingFunds =
          linkedType === 'fund' && gam.linkedRewardFundId
            ? prev.sinkingFunds.map((f) =>
                f.id === gam.linkedRewardFundId
                  ? { ...f, currentAmount: f.currentAmount + amount }
                  : f,
              )
            : prev.sinkingFunds;

        const isLinked =
          (linkedType === 'wallet' && Boolean(gam.linkedRewardWalletId)) ||
          (linkedType === 'fund' && Boolean(gam.linkedRewardFundId));

        return {
          ...prev,
          transactions: nextTransactions,
          sinkingFunds: nextSinkingFunds,
          gamification: {
            ...gam,
            rewardPocketBalance: isLinked
              ? gam.rewardPocketBalance
              : gam.rewardPocketBalance + amount,
            rewards: gam.rewards.map((item) =>
              item.id === rewardId
                ? { ...item, savedAmount: (item.savedAmount ?? 0) + amount }
                : item,
            ),
          },
        };
      });

      notify(
        willTransfer
          ? 'Tabungan Self-Reward ditransfer dari dompet asal (bebas hitung ganda).'
          : 'Tabungan Self-Reward bertambah!',
        'reward',
      );
    },
    [state.gamification, state.sinkingFunds, notify],
  );

  const claimReward = useCallback(
    (
      id: string,
      options?: { recordExpense?: boolean; sourceWalletId?: string },
    ): boolean => {
      const rw = state.gamification.rewards.find((r) => r.id === id);
      if (!rw || rw.claimed) return false;

      if (rw.unlockType === 'points') {
        const req = rw.requiredPoints ?? 0;
        if (state.gamification.points < req) {
          notify(`Poin belum cukup. Butuh ${req} poin untuk klaim reward ini.`, 'error');
          return false;
        }
      } else if (rw.unlockType === 'streak') {
        const req = rw.requiredStreak ?? 0;
        if (streakMeta.currentStreak < req) {
          notify(`Streak belum tercapai. Butuh ${req} hari beruntun.`, 'error');
          return false;
        }
      } else if (rw.unlockType === 'savings') {
        const target = rw.targetSavings ?? rw.costAmount;
        if ((rw.savedAmount ?? 0) < target) {
          notify('Tabungan reward ini belum penuh. Yuk tambah saldo sedikit lagi!', 'error');
          return false;
        }
      }

      setState((prev) => {
        const gam = prev.gamification;
        const isSavingsReward = rw.unlockType === 'savings';
        const deductAmount = isSavingsReward ? Math.max(0, rw.targetSavings ?? rw.costAmount) : 0;
        const linkedFundId =
          isSavingsReward && gam.linkedRewardType === 'fund' ? gam.linkedRewardFundId : undefined;
        const linkedWalletId =
          isSavingsReward && gam.linkedRewardType === 'wallet'
            ? gam.linkedRewardWalletId
            : linkedFundId
              ? prev.sinkingFunds.find((f) => f.id === linkedFundId)?.walletId
              : undefined;

        const nextSinkingFunds = linkedFundId
          ? prev.sinkingFunds.map((f) =>
              f.id === linkedFundId
                ? { ...f, currentAmount: Math.max(0, f.currentAmount - deductAmount) }
                : f,
            )
          : prev.sinkingFunds;

        const nextTransactions = [...prev.transactions];
        if (isSavingsReward && options?.recordExpense) {
          const rewardCat =
            prev.categories.find(
              (c) =>
                c.type === 'pengeluaran' &&
                c.workspace === 'pribadi' &&
                (c.name.toLowerCase().includes('reward') ||
                  c.name.toLowerCase().includes('hiburan')),
            ) ?? prev.categories.find((c) => c.type === 'pengeluaran' && c.workspace === 'pribadi');
          const walletIdForExpense =
            options.sourceWalletId ||
            linkedWalletId ||
            prev.wallets.find((w) => w.workspace === 'pribadi')?.id ||
            prev.wallets[0]?.id ||
            '';
          if (walletIdForExpense) {
            nextTransactions.unshift({
              id: generateId('tx'),
              date: getTodayISO(),
              amount: rw.costAmount,
              type: 'pengeluaran',
              workspace: 'pribadi',
              walletId: walletIdForExpense,
              categoryId: rewardCat?.id,
              note: `Self-Reward: ${rw.title}`,
              createdAt: new Date().toISOString(),
            });
          }
        }

        return {
          ...prev,
          transactions: nextTransactions,
          sinkingFunds: nextSinkingFunds,
          gamification: {
            ...gam,
            points:
              rw.unlockType === 'points'
                ? Math.max(0, gam.points - (rw.requiredPoints ?? 0))
                : gam.points,
            rewardPocketBalance: isSavingsReward
              ? Math.max(0, gam.rewardPocketBalance - deductAmount)
              : gam.rewardPocketBalance,
            rewards: gam.rewards.map((item) =>
              item.id === id
                ? {
                    ...item,
                    claimed: true,
                    claimedAt: getTodayISO(),
                    ...(isSavingsReward ? { savedAmount: 0 } : {}),
                  }
                : item,
            ),
          },
        };
      });
      triggerConfetti('gold');
      notify(`Yay! "${rw.title}" berhasil diklaim. Nikmati hasil disiplinmu!`, 'reward');
      return true;
    },
    [state.gamification.rewards, state.gamification.points, streakMeta.currentStreak, notify],
  );

  const applyStarterMissionsPack = useCallback(
    (options?: { includeMonthlyTargets?: boolean; silent?: boolean }) => {
      const presetChallenges = clonePresetChallenges();
      const presetRewards = clonePresetRewards();

      setState((prev) => {
        const existingChIds = new Set(prev.gamification.challenges.map((c) => c.id));
        const existingChTitles = new Set(
          prev.gamification.challenges.map((c) => c.title.trim().toLowerCase()),
        );
        const missingChallenges = presetChallenges.filter(
          (c) => !existingChIds.has(c.id) && !existingChTitles.has(c.title.trim().toLowerCase()),
        );

        const existingRwIds = new Set(prev.gamification.rewards.map((r) => r.id));
        const existingRwTitles = new Set(
          prev.gamification.rewards.map((r) => r.title.trim().toLowerCase()),
        );
        const missingRewards = presetRewards.filter(
          (r) => !existingRwIds.has(r.id) && !existingRwTitles.has(r.title.trim().toLowerCase()),
        );

        return {
          ...prev,
          gamification: {
            ...prev.gamification,
            starterPackV2Applied: true,
            challenges: [...prev.gamification.challenges, ...missingChallenges],
            rewards: [...prev.gamification.rewards, ...missingRewards],
          },
          introspection: options?.includeMonthlyTargets
            ? {
                ...prev.introspection,
                spendingCapAmount: DEFAULT_MONTHLY_TARGETS.spendingCapAmount,
                autoInvestMonthlyAmount: DEFAULT_MONTHLY_TARGETS.autoInvestMonthlyAmount,
                monthlyExtraSavingsTarget: DEFAULT_MONTHLY_TARGETS.monthlyExtraSavingsTarget,
              }
            : {
                ...prev.introspection,
                monthlyExtraSavingsTarget:
                  prev.introspection.monthlyExtraSavingsTarget ??
                  DEFAULT_MONTHLY_TARGETS.monthlyExtraSavingsTarget,
              },
        };
      });

      if (!options?.silent) {
        notify(
          options?.includeMonthlyTargets
            ? '10 Tantangan, 10 Self-Reward & Target Bulanan (Rp1jt / Rp100rb) diterapkan dan disinkronkan ke Supabase!'
            : '10 Tantangan & 10 Self-Reward disinkronkan ke Supabase!',
          'reward',
        );
      }
    },
    [notify],
  );

  // Otomatis sinkronkan 10 Tantangan & 10 Self-Reward ke akun Supabase lama sekali saja (non-destruktif)
  useEffect(() => {
    if (state.gamification.starterPackV2Applied) return;
    applyStarterMissionsPack({ includeMonthlyTargets: false, silent: true });
  }, [state.gamification.starterPackV2Applied, applyStarterMissionsPack]);

  // Otomatis pastikan dompet "Cash" (tunai) tersedia sekali untuk akun yang belum memilikinya
  useEffect(() => {
    if (state.gamification.cashWalletSeeded) return;
    setState((prev) => {
      const hasCashWallet = prev.wallets.some(
        (w) =>
          w.kind === 'tunai' ||
          w.name.trim().toLowerCase() === 'cash' ||
          w.name.trim().toLowerCase().includes('cash'),
      );
      return {
        ...prev,
        wallets: hasCashWallet ? prev.wallets : [...prev.wallets, { ...DEFAULT_CASH_WALLET }],
        gamification: {
          ...prev.gamification,
          cashWalletSeeded: true,
        },
      };
    });
  }, [state.gamification.cashWalletSeeded]);

  // Deteksi Otomatis Notifikasi Bank & E-Wallet
  const pendingAutoDetectCount = useMemo(
    () => state.autoDetect.logs.filter((l) => l.status === 'menunggu').length,
    [state.autoDetect.logs],
  );

  const dismissSimulatedBanner = useCallback(() => {
    setSimulatedBanner(null);
  }, []);

  const updateAutoDetectSettings = useCallback(
    (partial: Partial<Pick<AutoDetectState, 'enabled' | 'mode'>>) => {
      setState((prev) => ({
        ...prev,
        autoDetect: { ...prev.autoDetect, ...partial },
      }));
      if (partial.enabled === true) {
        notify('Deteksi otomatis notifikasi aktif mendengarkan.', 'success');
      } else if (partial.enabled === false) {
        notify('Deteksi otomatis dijeda.', 'info');
      } else if (partial.mode) {
        notify(
          partial.mode === 'otomatis'
            ? 'Mode diubah ke Simpan Otomatis.'
            : 'Mode diubah ke Tanya Dulu (Antrean Review).',
          'info',
        );
      }
    },
    [notify],
  );

  const setMerchantCategoryRule = useCallback(
    (merchant: string, categoryId: string) => {
      const key = merchant.trim().toLowerCase();
      if (!key || !categoryId) return;
      const catName = state.categories.find((c) => c.id === categoryId)?.name ?? 'Kategori';
      setState((prev) => ({
        ...prev,
        autoDetect: {
          ...prev.autoDetect,
          merchantCategoryRules: {
            ...(prev.autoDetect.merchantCategoryRules ?? {}),
            [key]: categoryId,
          },
        },
      }));
      notify(`Aturan disimpan: "${merchant.trim()}" → ${catName}.`, 'success');
    },
    [state.categories, notify],
  );

  const deleteMerchantCategoryRule = useCallback(
    (merchant: string) => {
      const key = merchant.trim().toLowerCase();
      setState((prev) => {
        const nextRules = { ...(prev.autoDetect.merchantCategoryRules ?? {}) };
        delete nextRules[key];
        return {
          ...prev,
          autoDetect: {
            ...prev.autoDetect,
            merchantCategoryRules: nextRules,
          },
        };
      });
      notify(`Aturan auto-kategori untuk "${merchant}" dihapus.`, 'info');
    },
    [notify],
  );

  const toggleAutoDetectSource = useCallback((sourceId: NotificationSourceId) => {
    setState((prev) => {
      const exists = prev.autoDetect.enabledSources.includes(sourceId);
      const next = exists
        ? prev.autoDetect.enabledSources.filter((s) => s !== sourceId)
        : [...prev.autoDetect.enabledSources, sourceId];
      return {
        ...prev,
        autoDetect: { ...prev.autoDetect, enabledSources: next },
      };
    });
  }, []);

  const appendAutoDetectedTransaction = useCallback(
    (parsed: ParsedNotificationResult, overrides?: Partial<Omit<Transaction, 'id' | 'createdAt'>>): Transaction => {
      const candidateWalletId = overrides?.walletId ?? parsed.suggestedWalletId;
      const validWalletId =
        candidateWalletId && state.wallets.some((w) => w.id === candidateWalletId)
          ? candidateWalletId
          : (state.wallets[0]?.id ?? '');

      const candidateCategoryId = overrides?.categoryId ?? parsed.suggestedCategoryId;
      const validCategoryId =
        candidateCategoryId && state.categories.some((c) => c.id === candidateCategoryId)
          ? candidateCategoryId
          : undefined;

      const candidateProjectId = overrides?.projectId ?? parsed.suggestedProjectId;
      const validProjectId =
        candidateProjectId && state.projects.some((p) => p.id === candidateProjectId)
          ? candidateProjectId
          : undefined;

      const created: Transaction = {
        id: generateId('tx'),
        date: overrides?.date ?? parsed.date ?? getTodayISO(),
        amount: overrides?.amount ?? (parsed.amount > 0 ? parsed.amount : 10000),
        type: overrides?.type ?? parsed.type,
        workspace: overrides?.workspace ?? parsed.suggestedWorkspace,
        walletId: validWalletId,
        categoryId: validCategoryId,
        projectId: validProjectId,
        note: overrides?.note ?? parsed.note,
        source: 'auto_detect',
        notificationSource: parsed.source,
        createdAt: new Date().toISOString(),
      };

      const today = getTodayISO();
      const alreadyLoggedToday = state.gamification.loggedDates.includes(today);

      setState((prev) => {
        const nextLoggedDates = prev.gamification.loggedDates.includes(today)
          ? prev.gamification.loggedDates
          : [...prev.gamification.loggedDates, today];
        const { currentStreak: nextStreak } = computeCurrentStreak(nextLoggedDates, true);
        return {
          ...prev,
          transactions: [created, ...prev.transactions],
          gamification: {
            ...prev.gamification,
            points: prev.gamification.points + (alreadyLoggedToday ? 5 : 15),
            lastLoggedDate: today,
            loggedDates: nextLoggedDates,
            maxStreak: Math.max(prev.gamification.maxStreak, nextStreak),
          },
        };
      });

      return created;
    },
    [state.wallets, state.categories, state.projects, state.gamification.loggedDates],
  );

  const simulateIncomingNotification = useCallback(
    (
      payload: IncomingNotificationPayload,
      options?: { forceMode?: AutoDetectMode },
    ): ParsedNotificationResult => {
      const parsed = parseBankNotification(
        payload,
        state.wallets,
        state.categories,
        state.projects,
        state.autoDetect.merchantCategoryRules,
      );

      if (!state.autoDetect.enabled) {
        notify(
          'Deteksi otomatis sedang dijeda. Aktifkan saklar utama untuk memantau notifikasi.',
          'info',
        );
        return parsed;
      }

      if (!state.autoDetect.enabledSources.includes(parsed.source)) {
        notify(
          `Sumber ${parsed.source} sedang dinonaktifkan. Aktifkan terlebih dahulu untuk memantau notifikasi.`,
          'info',
        );
        return parsed;
      }

      const effectiveMode = options?.forceMode ?? state.autoDetect.mode;
      const bannerId = generateId('bnr');
      const logId = generateId('ndlog');

      setSimulatedBanner({
        id: bannerId,
        source: parsed.source,
        rawText: parsed.rawText,
        parsed,
        phase: 'scanning',
      });

      window.setTimeout(() => {
        setSimulatedBanner((curr) =>
          curr && curr.id === bannerId ? { ...curr, phase: 'detected' } : curr,
        );
      }, 650);

      window.setTimeout(() => {
        const targetWalletId = parsed.suggestedWalletId ?? state.wallets[0]?.id ?? '';
        const dup =
          parsed.amount > 0 && targetWalletId
            ? findDuplicateTransaction(stateRef.current.transactions, {
                amount: parsed.amount,
                walletId: targetWalletId,
                date: parsed.date || getTodayISO(),
                type: parsed.type,
              })
            : null;

        if (dup) {
          const newLog: DetectedNotificationLog = {
            id: logId,
            rawText: parsed.rawText,
            receivedAt: new Date().toISOString(),
            timeLabel: parsed.timeLabel,
            parsed,
            status: 'menunggu',
          };
          setState((prev) => ({
            ...prev,
            autoDetect: {
              ...prev.autoDetect,
              logs: [newLog, ...prev.autoDetect.logs].slice(0, 40),
            },
          }));
          setSimulatedBanner((curr) =>
            curr && curr.id === bannerId ? { ...curr, phase: 'queued' } : curr,
          );
          notify(
            `Potensi duplikat terdeteksi (${formatRupiah(parsed.amount)} di ${parsed.merchant}). Masuk antrean review.`,
            'info',
          );
          void emitNativeLocalNotification({
            title: `Duplikat? ${parsed.source} · ${formatRupiah(parsed.amount)}`,
            body: `Transaksi serupa terdeteksi dalam 3 menit di ${parsed.merchant}. Pilih Simpan atau Abaikan.`,
            mode: 'ask_confirm',
            logId,
          });
          return;
        }

        if (effectiveMode === 'otomatis' && parsed.amount > 0) {
          const created = appendAutoDetectedTransaction(parsed);
          const newLog: DetectedNotificationLog = {
            id: logId,
            rawText: parsed.rawText,
            receivedAt: new Date().toISOString(),
            timeLabel: parsed.timeLabel,
            parsed,
            status: 'tercatat',
            linkedTransactionId: created.id,
          };
          setState((prev) => ({
            ...prev,
            autoDetect: {
              ...prev.autoDetect,
              logs: [newLog, ...prev.autoDetect.logs].slice(0, 40),
            },
          }));
          setSimulatedBanner((curr) =>
            curr && curr.id === bannerId ? { ...curr, phase: 'saved' } : curr,
          );
          const signPrefix = parsed.type === 'pemasukan' ? '+' : '-';
          const summaryMsg = `Tercatat Otomatis: ${signPrefix}${formatRupiah(parsed.amount)} • ${parsed.merchant} (${parsed.source})`;
          notify(summaryMsg, 'reward');
          void emitNativeLocalNotification({
            title: 'Tercatat Otomatis',
            body: `${signPrefix}${formatRupiah(parsed.amount)} • ${parsed.merchant} (${parsed.source})`,
            mode: 'auto_saved',
            logId,
            transactionId: created.id,
          });
        } else {
          const newLog: DetectedNotificationLog = {
            id: logId,
            rawText: parsed.rawText,
            receivedAt: new Date().toISOString(),
            timeLabel: parsed.timeLabel,
            parsed,
            status: 'menunggu',
          };
          setState((prev) => ({
            ...prev,
            autoDetect: {
              ...prev.autoDetect,
              logs: [newLog, ...prev.autoDetect.logs].slice(0, 40),
            },
          }));
          setSimulatedBanner((curr) =>
            curr && curr.id === bannerId ? { ...curr, phase: 'queued' } : curr,
          );
          notify(
            `Notifikasi ${parsed.source} terdeteksi & masuk antrean review.`,
            'info',
          );
          void emitNativeLocalNotification({
            title: `Transaksi Terdeteksi: ${formatRupiah(parsed.amount)}`,
            body: `Di ${parsed.merchant} (${parsed.source}) — ketuk Simpan atau Abaikan.`,
            mode: 'ask_confirm',
            logId,
          });
        }
      }, 1350);

      window.setTimeout(() => {
        setSimulatedBanner((curr) => (curr && curr.id === bannerId ? null : curr));
      }, 4800);

      return parsed;
    },
    [
      state.wallets,
      state.categories,
      state.projects,
      state.autoDetect.enabled,
      state.autoDetect.enabledSources,
      state.autoDetect.mode,
      state.autoDetect.merchantCategoryRules,
      appendAutoDetectedTransaction,
      notify,
    ],
  );

  const seenNativeNotifIdsRef = useRef<Set<string>>(new Set());
  const simulateNotifRef = useRef<
    ((payload: IncomingNotificationPayload) => ParsedNotificationResult) | null
  >(null);
  simulateNotifRef.current = simulateIncomingNotification;
  const approveDetectedLogRef = useRef<
    ((logId: string, overrides?: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => void) | null
  >(null);
  const ignoreDetectedLogRef = useRef<((logId: string) => void) | null>(null);
  const deleteTransactionRef = useRef<((id: string) => void) | null>(null);
  deleteTransactionRef.current = deleteTransaction;

  // Hubungkan pendengar notifikasi native Android (Capacitor NotificationListenerService)
  useEffect(() => {
    if (!state.autoDetect.enabled) return;
    const bridge = getNativeNotifBridge();
    if (!bridge) return;

    let active = true;
    let cleanup: (() => void) | undefined;
    let cleanupActions: (() => void) | undefined;

    bridge
      .startListening((captured) => {
        if (!active) return;
        if (captured.id && seenNativeNotifIdsRef.current.has(captured.id)) return;
        if (captured.id) {
          seenNativeNotifIdsRef.current.add(captured.id);
          if (seenNativeNotifIdsRef.current.size > 200) {
            const first = seenNativeNotifIdsRef.current.values().next().value;
            if (first) seenNativeNotifIdsRef.current.delete(first);
          }
        }
        simulateNotifRef.current?.({
          packageName: captured.packageName,
          title: captured.title,
          text: captured.text,
          postedAt: captured.postedAt,
        });
      })
      .then((unsub) => {
        if (!active) {
          unsub();
        } else {
          cleanup = unsub;
        }
      })
      .catch(() => {
        // abaikan bila plugin native belum siap
      });

    if (bridge.startActionListening) {
      bridge
        .startActionListening((act: NativeNotificationAction) => {
          if (!active) return;
          if (act.action === 'save' && act.logId) {
            approveDetectedLogRef.current?.(act.logId);
          } else if (act.action === 'ignore' && act.logId) {
            ignoreDetectedLogRef.current?.(act.logId);
          } else if (act.action === 'undo' && act.transactionId) {
            deleteTransactionRef.current?.(act.transactionId);
          }
        })
        .then((unsub) => {
          if (!active) unsub();
          else cleanupActions = unsub;
        })
        .catch(() => {
          // abaikan bila listener aksi belum tersedia
        });
    }

    return () => {
      active = false;
      cleanup?.();
      cleanupActions?.();
    };
  }, [state.autoDetect.enabled]);

  // Jadwalkan pengingat Streak harian 20:00 di perangkat Android bila belum mencatat hari ini
  useEffect(() => {
    const bridge = getNativeNotifBridge();
    if (!bridge?.scheduleDailyStreakReminder) return;
    void bridge.scheduleDailyStreakReminder({
      enabled: !streakMeta.loggedToday,
      hour: 20,
      minute: 0,
      title: 'Jaga Streak SakuHarian!',
      body: 'Belum ada transaksi tercatat hari ini. Yuk catat 1 transaksi agar streak tetap menyala!',
    });
  }, [streakMeta.loggedToday]);

  // Peringatan anggaran kategori & Spending Cap saat menyentuh 80% / 100%
  const alertedBudgetKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const currentMonth = getTodayISO().slice(0, 7);
    const storageKey = `sakuharian_budget_alerts_${userId}_${currentMonth}`;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        for (const k of JSON.parse(saved) as string[]) alertedBudgetKeysRef.current.add(k);
      }
    } catch {
      // ignore storage error
    }

    const triggerAlert = (key: string, title: string, body: string, tone: 'info' | 'error') => {
      if (alertedBudgetKeysRef.current.has(key)) return;
      alertedBudgetKeysRef.current.add(key);
      try {
        localStorage.setItem(storageKey, JSON.stringify(Array.from(alertedBudgetKeysRef.current)));
      } catch {
        // ignore storage error
      }
      notify(`${title}: ${body}`, tone);
      void emitNativeLocalNotification({ title, body, mode: 'alert' });
    };

    // 1. Spending Cap bulanan
    const cap = state.introspection.spendingCapAmount;
    if (cap > 0) {
      const spentCap = state.transactions
        .filter(
          (tx) =>
            tx.type === 'pengeluaran' &&
            tx.date.startsWith(currentMonth) &&
            (state.introspection.spendingCapWalletId
              ? tx.walletId === state.introspection.spendingCapWalletId
              : tx.workspace === 'pribadi'),
        )
        .reduce((sum, tx) => sum + tx.amount, 0);
      const pct = Math.round((spentCap / cap) * 100);
      if (pct >= 100) {
        triggerAlert(
          `cap_100_${currentMonth}`,
          'Spending Cap 100% Tercapai',
          `Pengeluaran bulan ini (${formatRupiah(spentCap)}) sudah menyentuh batas ${formatRupiah(cap)}.`,
          'error',
        );
      } else if (pct >= 80) {
        triggerAlert(
          `cap_80_${currentMonth}`,
          'Spending Cap Mencapai 80%',
          `Pengeluaran bulan ini (${formatRupiah(spentCap)}) sudah ${pct}% dari batas ${formatRupiah(cap)}.`,
          'info',
        );
      }
    }

    // 2. Anggaran per kategori pribadi
    for (const cat of state.categories) {
      if (cat.workspace !== 'pribadi' || cat.type !== 'pengeluaran' || !cat.monthlyBudget) continue;
      const spent = state.transactions
        .filter(
          (tx) => tx.type === 'pengeluaran' && tx.categoryId === cat.id && tx.date.startsWith(currentMonth),
        )
        .reduce((sum, tx) => sum + tx.amount, 0);
      const pct = Math.round((spent / cat.monthlyBudget) * 100);
      if (pct >= 100) {
        triggerAlert(
          `cat_${cat.id}_100_${currentMonth}`,
          `Anggaran ${cat.name} Penuh (100%)`,
          `Sudah terpakai ${formatRupiah(spent)} dari batas ${formatRupiah(cat.monthlyBudget)}.`,
          'error',
        );
      } else if (pct >= 80) {
        triggerAlert(
          `cat_${cat.id}_80_${currentMonth}`,
          `Anggaran ${cat.name} ${pct}%`,
          `Sudah terpakai ${formatRupiah(spent)} dari batas ${formatRupiah(cat.monthlyBudget)}.`,
          'info',
        );
      }
    }
  }, [
    state.transactions,
    state.categories,
    state.introspection.spendingCapAmount,
    state.introspection.spendingCapWalletId,
    userId,
    notify,
  ]);

  const approveDetectedLog = useCallback(
    (logId: string, overrides?: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => {
      const target = state.autoDetect.logs.find((l) => l.id === logId);
      if (!target || target.status === 'tercatat') return;

      const created = appendAutoDetectedTransaction(target.parsed, overrides);
      setState((prev) => ({
        ...prev,
        autoDetect: {
          ...prev.autoDetect,
          logs: prev.autoDetect.logs.map((l) =>
            l.id === logId ? { ...l, status: 'tercatat', linkedTransactionId: created.id } : l,
          ),
        },
      }));
      notify(
        `Tercatat: ${created.type === 'pemasukan' ? '+' : '-'}${formatRupiah(created.amount)} dari ${target.parsed.source}`,
        'reward',
      );
    },
    [state.autoDetect.logs, appendAutoDetectedTransaction, notify],
  );

  const ignoreDetectedLog = useCallback(
    (logId: string) => {
      setState((prev) => ({
        ...prev,
        autoDetect: {
          ...prev.autoDetect,
          logs: prev.autoDetect.logs.map((l) =>
            l.id === logId ? { ...l, status: 'diabaikan' } : l,
          ),
        },
      }));
      notify('Notifikasi diabaikan.', 'info');
    },
    [notify],
  );
  approveDetectedLogRef.current = approveDetectedLog;
  ignoreDetectedLogRef.current = ignoreDetectedLog;

  const clearResolvedDetectedLogs = useCallback(() => {
    setState((prev) => ({
      ...prev,
      autoDetect: {
        ...prev.autoDetect,
        logs: prev.autoDetect.logs.filter((l) => l.status === 'menunggu'),
      },
    }));
    notify('Riwayat log selesai dibersihkan.', 'info');
  }, [notify]);

  const commitDemoAutoTransaction = useCallback(
    (parsed: ParsedNotificationResult, walletIdOverride?: string): Transaction => {
      const created = appendAutoDetectedTransaction(parsed, {
        walletId: walletIdOverride ?? parsed.suggestedWalletId,
      });
      const newLog: DetectedNotificationLog = {
        id: generateId('ndlog'),
        rawText: parsed.rawText,
        receivedAt: new Date().toISOString(),
        timeLabel: parsed.timeLabel,
        parsed,
        status: 'tercatat',
        linkedTransactionId: created.id,
      };
      setState((prev) => ({
        ...prev,
        autoDetect: {
          ...prev.autoDetect,
          logs: [newLog, ...prev.autoDetect.logs].slice(0, 40),
        },
      }));
      notify(
        `Simulasi disimpan! ${created.type === 'pemasukan' ? '+' : '-'}${formatRupiah(created.amount)} (${parsed.source})`,
        'reward',
      );
      return created;
    },
    [appendAutoDetectedTransaction, notify],
  );

  // Introspeksi & Balance Sheet
  const updateIntrospection = useCallback((partial: Partial<IntrospectionState>) => {
    setState((prev) => ({
      ...prev,
      introspection: {
        ...prev.introspection,
        ...partial,
      },
    }));
  }, []);

  // Wishlist Cooling-Off
  const addWishlistItem = useCallback(
    (input: {
      title: string;
      estimatedPrice: number;
      coolingDays: WishlistCoolingDays;
      categoryId?: string;
      walletId?: string;
      note?: string;
    }): WishlistItem => {
      const todayISO = getTodayISO();
      const [y, m, d] = todayISO.split('-').map(Number);
      const unlockDateObj = new Date(y, (m || 1) - 1, (d || 1) + input.coolingDays);
      const unlockDate = `${unlockDateObj.getFullYear()}-${String(
        unlockDateObj.getMonth() + 1,
      ).padStart(2, '0')}-${String(unlockDateObj.getDate()).padStart(2, '0')}`;

      const created: WishlistItem = {
        id: generateId('wl'),
        title: input.title.trim(),
        estimatedPrice: Math.max(0, Math.round(input.estimatedPrice)),
        coolingDays: input.coolingDays,
        createdAt: todayISO,
        unlockDate,
        categoryId: input.categoryId,
        walletId: input.walletId,
        note: input.note?.trim() || undefined,
        status: 'cooling',
      };

      setState((prev) => ({
        ...prev,
        introspection: {
          ...prev.introspection,
          wishlistItems: [created, ...(prev.introspection.wishlistItems ?? [])],
        },
      }));
      notify(`"${created.title}" masuk masa tunggu ${input.coolingDays} hari.`, 'info');
      return created;
    },
    [notify],
  );

  const decideWishlistItem = useCallback(
    (id: string, status: 'bought' | 'cancelled') => {
      const target = (state.introspection.wishlistItems ?? []).find((w) => w.id === id);
      if (!target) return;

      setState((prev) => ({
        ...prev,
        introspection: {
          ...prev.introspection,
          wishlistItems: (prev.introspection.wishlistItems ?? []).map((item) =>
            item.id === id ? { ...item, status, decidedAt: getTodayISO() } : item,
          ),
        },
      }));

      if (status === 'cancelled') {
        triggerConfetti('gold');
        notify(
          `Keputusan bijak! Kamu menghemat ${formatRupiah(target.estimatedPrice)} dari "${target.title}".`,
          'reward',
        );
      } else {
        notify(`"${target.title}" ditandai dibeli. Silakan catat pengeluarannya.`, 'success');
      }
    },
    [state.introspection.wishlistItems, notify],
  );

  const deleteWishlistItem = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        introspection: {
          ...prev.introspection,
          wishlistItems: (prev.introspection.wishlistItems ?? []).filter((w) => w.id !== id),
        },
      }));
      notify('Item wishlist dihapus.');
    },
    [notify],
  );

  const toggleAuditChecklist = useCallback((key: keyof AuditChecklistState) => {
    setState((prev) => ({
      ...prev,
      introspection: {
        ...prev.introspection,
        checklist: {
          ...prev.introspection.checklist,
          [key]: !prev.introspection.checklist[key],
        },
      },
    }));
  }, []);

  const saveBalanceSheetSnapshot = useCallback(
    (input: {
      monthKey: string;
      assets: BalanceSheetAssets;
      liabilities: number;
      causeNote: string;
      nextMonthFocus: string;
    }): BalanceSheetSnapshot => {
      const totalAssets =
        input.assets.kasRekening +
        input.assets.sahamIndeks +
        input.assets.reksaDana +
        input.assets.kripto +
        input.assets.properti +
        input.assets.lainnya;
      const netWorth = totalAssets - Math.max(0, input.liabilities);
      const snapshot: BalanceSheetSnapshot = {
        id: generateId('bs'),
        monthKey: input.monthKey,
        snapshotDate: getTodayISO(),
        assets: input.assets,
        liabilities: Math.max(0, input.liabilities),
        netWorth,
        causeNote: input.causeNote.trim(),
        nextMonthFocus: input.nextMonthFocus.trim(),
      };

      setState((prev) => {
        const filtered = prev.introspection.snapshots.filter(
          (s) => s.monthKey !== input.monthKey,
        );
        const nextSnapshots = [...filtered, snapshot].sort((a, b) =>
          a.monthKey.localeCompare(b.monthKey),
        );
        return {
          ...prev,
          introspection: {
            ...prev.introspection,
            snapshots: nextSnapshots,
          },
          gamification: {
            ...prev.gamification,
            points: prev.gamification.points + 25,
          },
        };
      });

      notify('Snapshot Balance Sheet bulanan tersimpan! (+25 Poin)', 'reward');
      return snapshot;
    },
    [notify],
  );

  const deleteBalanceSheetSnapshot = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        introspection: {
          ...prev.introspection,
          snapshots: prev.introspection.snapshots.filter((s) => s.id !== id),
        },
      }));
      notify('Snapshot bulanan dihapus.', 'info');
    },
    [notify],
  );

  // Settings & Reset
  const updateSettings = useCallback(
    (partial: Partial<Settings>) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...partial },
      }));
      notify('Pengaturan disimpan.');
    },
    [notify],
  );

  const resetToSeedData = useCallback(() => {
    const fresh = createSeedState();
    skipNextDiffRef.current = true;
    setState(fresh);
    setAllocationSuggestion(null);
    setSimulatedBanner(null);
    setDbSyncStatus('saving');
    syncInFlightRef.current = true;
    replaceAllUserDatabaseInSupabase(userId, fresh)
      .then(() => {
        lastSyncedStateRef.current = fresh;
        lastLocalWriteAtRef.current = Date.now();
        clearOfflineQueue(userId);
        setPendingQueueCount(0);
        setDbSyncStatus('saved');
        setDbSyncError(null);
        setDbLastSavedAt(new Date().toISOString());
        notify('Data contoh berhasil dimuat ulang ke Supabase.');
      })
      .catch((err) => {
        const offline = isNetworkLikeError(err);
        if (offline) {
          saveOfflineQueue(userId, fresh, 1);
          setPendingQueueCount(loadOfflineQueue(userId)?.pendingMutations ?? 1);
        }
        setDbSyncStatus(offline ? 'offline' : 'error');
        setDbSyncError(err instanceof Error ? err.message : 'Gagal reset database.');
        notify(
          offline
            ? 'Offline — reset data menunggu koneksi untuk disinkronkan.'
            : 'Gagal mereset data di Supabase.',
          offline ? 'info' : 'error',
        );
      })
      .finally(() => {
        syncInFlightRef.current = false;
      });
  }, [notify, userId]);

  const clearAllData = useCallback(() => {
    const empty = createEmptyState();
    skipNextDiffRef.current = true;
    setState(empty);
    setAllocationSuggestion(null);
    setSimulatedBanner(null);
    setDbSyncStatus('saving');
    syncInFlightRef.current = true;
    replaceAllUserDatabaseInSupabase(userId, empty)
      .then(() => {
        lastSyncedStateRef.current = empty;
        lastLocalWriteAtRef.current = Date.now();
        clearOfflineQueue(userId);
        setPendingQueueCount(0);
        setDbSyncStatus('saved');
        setDbSyncError(null);
        setDbLastSavedAt(new Date().toISOString());
        notify('Semua data di Supabase telah dihapus.');
      })
      .catch((err) => {
        const offline = isNetworkLikeError(err);
        if (offline) {
          saveOfflineQueue(userId, empty, 1);
          setPendingQueueCount(loadOfflineQueue(userId)?.pendingMutations ?? 1);
        }
        setDbSyncStatus(offline ? 'offline' : 'error');
        setDbSyncError(err instanceof Error ? err.message : 'Gagal mengosongkan database.');
        notify(
          offline
            ? 'Offline — pengosongan data menunggu koneksi untuk disinkronkan.'
            : 'Gagal menghapus data di Supabase.',
          offline ? 'info' : 'error',
        );
      })
      .finally(() => {
        syncInFlightRef.current = false;
      });
  }, [notify, userId]);

  const replaceState = useCallback(
    (nextState: FinanceState, message?: string) => {
      skipNextDiffRef.current = true;
      setState(nextState);
      setAllocationSuggestion(null);
      setSimulatedBanner(null);
      setDbSyncStatus('saving');
      syncInFlightRef.current = true;
      replaceAllUserDatabaseInSupabase(userId, nextState)
        .then(() => {
          lastSyncedStateRef.current = nextState;
          lastLocalWriteAtRef.current = Date.now();
          clearOfflineQueue(userId);
          setPendingQueueCount(0);
          setDbSyncStatus('saved');
          setDbSyncError(null);
          setDbLastSavedAt(new Date().toISOString());
          if (message) notify(message, 'success');
        })
        .catch((err) => {
          const offline = isNetworkLikeError(err);
          if (offline) {
            saveOfflineQueue(userId, nextState, 1);
            setPendingQueueCount(loadOfflineQueue(userId)?.pendingMutations ?? 1);
          }
          setDbSyncStatus(offline ? 'offline' : 'error');
          setDbSyncError(err instanceof Error ? err.message : 'Gagal mengganti data di Supabase.');
          notify(
            offline
              ? 'Offline — data import disimpan sementara di antrean lokal.'
              : 'Gagal menyimpan data import ke Supabase.',
            offline ? 'info' : 'error',
          );
        })
        .finally(() => {
          syncInFlightRef.current = false;
        });
    },
    [notify, userId],
  );

  const value: FinanceContextValue = {
    state,
    activeTab,
    setActiveTab,
    workspaceMode,
    setWorkspaceMode,
    theme,
    toggleTheme,
    hideBalances,
    toggleHideBalances,
    txFilterPreset,
    clearTxFilterPreset,
    navigateToTransactions,
    transactionModal,
    openTransactionModal,
    closeTransactionModal,
    allocationSuggestion,
    dismissAllocationSuggestion,
    applyAllocationSuggestion,
    toasts,
    notify,
    dismissToast,
    addWallet,
    updateWallet,
    getWalletUsage,
    deleteWallet,
    addCategory,
    updateCategory,
    getCategoryUsage,
    deleteCategory,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    dueRecurringRules,
    runRecurringRule,
    runAllDueRecurring,
    toggleRecurringRule,
    deleteRecurringRule,
    addProject,
    updateProject,
    deleteProject,
    addInvoice,
    updateInvoice,
    deleteInvoice,
    recordInvoicePayment,
    addSinkingFund,
    updateSinkingFund,
    deleteSinkingFund,
    adjustSinkingFund,
    addTemplate,
    deleteTemplate,
    currentStreak: streakMeta.currentStreak,
    loggedToday: streakMeta.loggedToday,
    needsStreakFreeze: streakMeta.needsFreeze,
    useStreakFreeze,
    addChallenge,
    incrementChallenge,
    checkInChallenge,
    deleteChallenge,
    claimChallenge,
    addReward,
    deleteReward,
    linkRewardPocket,
    depositRewardPocket,
    depositToReward,
    claimReward,
    applyStarterMissionsPack,
    pendingAutoDetectCount,
    simulatedBanner,
    dismissSimulatedBanner,
    updateAutoDetectSettings,
    toggleAutoDetectSource,
    setMerchantCategoryRule,
    deleteMerchantCategoryRule,
    simulateIncomingNotification,
    approveDetectedLog,
    ignoreDetectedLog,
    clearResolvedDetectedLogs,
    commitDemoAutoTransaction,
    updateIntrospection,
    toggleAuditChecklist,
    saveBalanceSheetSnapshot,
    deleteBalanceSheetSnapshot,
    addWishlistItem,
    decideWishlistItem,
    deleteWishlistItem,
    updateSettings,
    resetToSeedData,
    clearAllData,
    replaceState,
    userId,
    dbSyncStatus,
    dbSyncError,
    dbLastSavedAt,
    pendingQueueCount,
    flushDbSync,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error('useFinance must be used inside FinanceProvider');
  }
  return ctx;
}
