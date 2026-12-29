import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  Coffee,
  Fuel,
  Mic,
  Plus,
  Repeat,
  ScanLine,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Utensils,
  Wifi,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import {
  formatNumberInput,
  formatRupiah,
  getTodayISO,
  parseRupiahInput,
} from '../../lib/format.ts';
import { scanReceiptApi } from '../../lib/apiClient.ts';
import {
  SAMPLE_RECEIPTS,
  buildFallbackReceiptResult,
  parseSmartInput,
} from '../../lib/smartParser.ts';
import type {
  QuickAddTab,
  ReceiptScanResult,
  RecurringFrequency,
  TransactionTemplate,
  TransactionType,
  TransferSubtype,
  Workspace,
} from '../../types/finance.ts';
import { VoiceNotePanel } from './VoiceNotePanel.tsx';

const TRANSFER_SUBTYPES: {
  id: TransferSubtype;
  label: string;
  desc: string;
}[] = [
  {
    id: 'biasa',
    label: 'Transfer Biasa',
    desc: 'Pindah saldo antar dompet dalam ruang kerja yang sama.',
  },
  {
    id: 'talangan_kerja',
    label: 'Talangan Pribadi ke Kerja',
    desc: 'Ditalangi uang pribadi, dicatat terpisah agar tidak hitung ganda.',
  },
  {
    id: 'reimbursement',
    label: 'Reimbursement (Kerja → Pribadi)',
    desc: 'Pengembalian dana talangan ke rekening pribadi.',
  },
  {
    id: 'tarik_gaji',
    label: 'Tarik Gaji ke Pribadi',
    desc: 'Penarikan profit kerja sebagai gaji pribadi (bukan biaya operasional).',
  },
];

const QUICK_TABS: {
  id: QuickAddTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'scan', label: 'Scan Nota', icon: ScanLine },
  { id: 'voice', label: 'Voice Note', icon: Mic },
  { id: 'smart', label: 'Teks Cepat', icon: Zap },
  { id: 'template', label: 'Template', icon: Sparkles },
  { id: 'manual', label: 'Manual', icon: SlidersHorizontal },
];

const SMART_EXAMPLES = [
  'makan siang 25rb gopay',
  'bayar domain 150k proyek website',
  'bensin pertamina 50rb tunai',
  'terima dp proyek kopi 5jt mandiri',
];

function renderTemplateIcon(key?: TransactionTemplate['iconKey']) {
  switch (key) {
    case 'coffee':
      return Coffee;
    case 'fuel':
      return Fuel;
    case 'food':
      return Utensils;
    case 'wifi':
      return Wifi;
    case 'tools':
      return Wrench;
    case 'shopping':
      return ShoppingBag;
    case 'briefcase':
      return Briefcase;
    default:
      return Zap;
  }
}

export function TransactionModal() {
  const {
    state,
    transactionModal,
    closeTransactionModal,
    addTransaction,
    updateTransaction,
    addTemplate,
    deleteTemplate,
  } = useFinance();

  const [activeMode, setActiveMode] = useState<QuickAddTab>('manual');

  // Form Manual State
  const [type, setType] = useState<TransactionType>('pengeluaran');
  const [transferSubtype, setTransferSubtype] = useState<TransferSubtype>('biasa');
  const [workspace, setWorkspace] = useState<Workspace>('pribadi');
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [note, setNote] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [frequency, setFrequency] = useState<RecurringFrequency>('bulanan');
  const [error, setError] = useState('');

  // Scan Nota State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ReceiptScanResult | null>(null);
  const [scanWorkspace, setScanWorkspace] = useState<Workspace>('pribadi');
  const [scanWalletId, setScanWalletId] = useState('');
  const [scanCategoryId, setScanCategoryId] = useState('');
  const [scanProjectId, setScanProjectId] = useState('');
  const [scanAmountInput, setScanAmountInput] = useState('');
  const [scanMerchant, setScanMerchant] = useState('');
  const [scanDate, setScanDate] = useState(getTodayISO());
  const [scanError, setScanError] = useState('');

  // Smart Quick Input State
  const [smartText, setSmartText] = useState('');
  const [smartFlashDone, setSmartFlashDone] = useState(false);

  // Template State
  const [templateFlashId, setTemplateFlashId] = useState<string | null>(null);
  const [showAddTemplate, setShowAddTemplate] = useState(false);
  const [tplLabel, setTplLabel] = useState('');
  const [tplAmount, setTplAmount] = useState('');
  const [tplWorkspace, setTplWorkspace] = useState<Workspace>('pribadi');
  const [tplWalletId, setTplWalletId] = useState('');
  const [tplCategoryId, setTplCategoryId] = useState('');
  const [tplIconKey, setTplIconKey] = useState<TransactionTemplate['iconKey']>('coffee');

  const isEdit = transactionModal?.mode === 'edit' && Boolean(transactionModal.transaction);
  const walletsRef = useRef(state.wallets);
  const categoriesRef = useRef(state.categories);
  walletsRef.current = state.wallets;
  categoriesRef.current = state.categories;

  useEffect(() => {
    if (!transactionModal) return;
    setError('');
    setScanError('');
    setScanResult(null);
    setScanPreviewUrl(null);
    setIsScanning(false);
    setSmartText('');
    setSmartFlashDone(false);
    setTemplateFlashId(null);
    setShowAddTemplate(false);

    if (transactionModal.mode === 'edit' && transactionModal.transaction) {
      setActiveMode('manual');
      const tx = transactionModal.transaction;
      setType(tx.type);
      setTransferSubtype(tx.transferSubtype ?? 'biasa');
      setWorkspace(tx.workspace);
      setAmountInput(formatNumberInput(tx.amount));
      setDate(tx.date);
      setWalletId(tx.walletId);
      setToWalletId(tx.toWalletId ?? '');
      setCategoryId(tx.categoryId ?? '');
      setProjectId(tx.projectId ?? '');
      setNote(tx.note);
      setIsRecurring(false);
      setFrequency('bulanan');
    } else {
      setActiveMode(transactionModal.defaultTab ?? 'smart');
      const initType = transactionModal.defaultType ?? 'pengeluaran';
      const initSub = transactionModal.defaultTransferSubtype ?? 'biasa';
      const initWs =
        initSub === 'talangan_kerja'
          ? 'pribadi'
          : initSub === 'tarik_gaji' || initSub === 'reimbursement'
            ? 'pekerjaan'
            : transactionModal.defaultWorkspace ?? 'pribadi';

      setType(initType);
      setTransferSubtype(initSub);
      setWorkspace(initWs);
      setAmountInput(
        transactionModal.defaultAmount ? formatNumberInput(transactionModal.defaultAmount) : '',
      );
      setDate(transactionModal.defaultDate ?? getTodayISO());
      setProjectId(transactionModal.defaultProjectId ?? '');
      setNote(transactionModal.defaultNote ?? '');
      setIsRecurring(false);
      setFrequency('bulanan');

      const latestWallets = walletsRef.current;
      const latestCategories = categoriesRef.current;
      const pribadiWallet = latestWallets.find((w) => w.workspace === 'pribadi');
      const kerjaWallet = latestWallets.find((w) => w.workspace === 'pekerjaan');

      if (initSub === 'talangan_kerja') {
        setWalletId(transactionModal.defaultWalletId ?? pribadiWallet?.id ?? latestWallets[0]?.id ?? '');
        setToWalletId(transactionModal.defaultToWalletId ?? kerjaWallet?.id ?? latestWallets[1]?.id ?? '');
      } else if (initSub === 'tarik_gaji' || initSub === 'reimbursement') {
        setWalletId(transactionModal.defaultWalletId ?? kerjaWallet?.id ?? latestWallets[0]?.id ?? '');
        setToWalletId(transactionModal.defaultToWalletId ?? pribadiWallet?.id ?? latestWallets[1]?.id ?? '');
      } else {
        const wsWallet = latestWallets.find((w) => w.workspace === initWs) ?? latestWallets[0];
        const altWallet = latestWallets.find((w) => w.id !== wsWallet?.id);
        setWalletId(transactionModal.defaultWalletId ?? wsWallet?.id ?? '');
        setToWalletId(transactionModal.defaultToWalletId ?? altWallet?.id ?? '');
      }

      if (initType !== 'transfer') {
        const cat = latestCategories.find((c) => c.type === initType && c.workspace === initWs);
        setCategoryId(cat?.id ?? '');
      } else {
        setCategoryId('');
      }

      setTplWalletId(pribadiWallet?.id ?? latestWallets[0]?.id ?? '');
      setTplCategoryId(
        latestCategories.find((c) => c.workspace === 'pribadi' && c.type === 'pengeluaran')?.id ?? '',
      );
    }
  }, [transactionModal]);

  const filteredCategories = useMemo(
    () =>
      state.categories.filter(
        (c) => c.workspace === workspace && c.type === (type === 'pemasukan' ? 'pemasukan' : 'pengeluaran'),
      ),
    [state.categories, workspace, type],
  );

  useEffect(() => {
    if (type === 'transfer') return;
    if (!filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0]?.id ?? '');
    }
  }, [filteredCategories, categoryId, type]);

  const scanCategories = useMemo(
    () => state.categories.filter((c) => c.workspace === scanWorkspace && c.type === 'pengeluaran'),
    [state.categories, scanWorkspace],
  );

  useEffect(() => {
    if (scanResult && !scanCategories.some((c) => c.id === scanCategoryId)) {
      setScanCategoryId(scanCategories[0]?.id ?? '');
    }
  }, [scanCategories, scanCategoryId, scanResult]);

  const smartParsed = useMemo(
    () => parseSmartInput(smartText, state.wallets, state.categories, state.projects),
    [smartText, state.wallets, state.categories, state.projects],
  );

  const applyScanResultToForm = (result: ReceiptScanResult) => {
    setScanResult(result);
    setScanMerchant(result.merchant);
    setScanDate(result.date);
    setScanAmountInput(formatNumberInput(result.totalAmount));
    setScanWorkspace(result.suggestedWorkspace);

    const matchingWallet =
      state.wallets.find((w) => w.workspace === result.suggestedWorkspace) ?? state.wallets[0];
    setScanWalletId(matchingWallet?.id ?? '');

    const matchingCat =
      state.categories.find(
        (c) =>
          c.workspace === result.suggestedWorkspace &&
          c.type === 'pengeluaran' &&
          c.name.toLowerCase().includes(result.suggestedCategory.toLowerCase().split(' ')[0]),
      ) ??
      state.categories.find(
        (c) => c.workspace === result.suggestedWorkspace && c.type === 'pengeluaran',
      );
    setScanCategoryId(matchingCat?.id ?? '');
    setScanProjectId('');
  };

  const runReceiptSampleScan = (presetId: string) => {
    setScanError('');
    setScanResult(null);
    setScanPreviewUrl(`sample:${presetId}`);
    setIsScanning(true);

    window.setTimeout(() => {
      const result = buildFallbackReceiptResult(
        presetId,
        undefined,
        'Pratinjau Nota Contoh (Mode Simulasi Pintar) — edit nominal atau kategori jika perlu.',
      );
      setIsScanning(false);
      applyScanResultToForm(result);
    }, 1100);
  };

  const handleReceiptFileSelected = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setScanError('Mohon unggah file gambar (JPG, PNG, atau WEBP).');
      return;
    }
    if (file.size > 7 * 1024 * 1024) {
      setScanError('Ukuran foto terlalu besar (maksimal 7 MB).');
      return;
    }

    setScanError('');
    setScanResult(null);
    setIsScanning(true);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      setScanPreviewUrl(dataUrl);

      try {
        const apiRes = await scanReceiptApi(dataUrl, file.type || 'image/jpeg');
        const payload = apiRes.data;

        await new Promise((r) => window.setTimeout(r, 900));

        if (apiRes.ok && payload?.mode === 'ai' && payload.data) {
          applyScanResultToForm({
            ...payload.data,
            source: 'ai',
          });
        } else {
          const notice =
            payload?.reason === 'missing_key'
              ? 'Mode Simulasi Pintar aktif (API Vision server belum dikonfigurasi) — hasil dapat diedit bebas sebelum disimpan.'
              : payload?.error ||
                apiRes.error ||
                'Layanan OCR sementara tidak terjangkau, beralih ke Mode Simulasi Pintar.';
          applyScanResultToForm(buildFallbackReceiptResult(undefined, file.name, notice));
        }
      } catch {
        await new Promise((r) => window.setTimeout(r, 800));
        applyScanResultToForm(
          buildFallbackReceiptResult(
            undefined,
            file.name,
            'Koneksi OCR tidak tersedia, menggunakan Mode Simulasi Pintar.',
          ),
        );
      } finally {
        setIsScanning(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveScanResult = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseRupiahInput(scanAmountInput);
    if (amount <= 0) {
      setScanError('Nominal nota harus lebih dari Rp 0.');
      return;
    }
    if (!scanWalletId) {
      setScanError('Pilih dompet sumber terlebih dahulu.');
      return;
    }
    addTransaction({
      date: scanDate,
      amount,
      type: 'pengeluaran',
      workspace: scanWorkspace,
      walletId: scanWalletId,
      categoryId: scanCategoryId || undefined,
      projectId: scanWorkspace === 'pekerjaan' && scanProjectId ? scanProjectId : undefined,
      note: scanMerchant.trim() || 'Belanja (Scan Nota)',
      source: 'scan',
    });
    closeTransactionModal();
  };

  const handleSaveSmartInput = (e: React.FormEvent) => {
    e.preventDefault();
    if (!smartText.trim() || smartParsed.amount <= 0) {
      setError('Tulis nominal di kalimat, contoh: "makan siang 25rb gopay".');
      return;
    }
    const targetWallet = smartParsed.walletId ?? state.wallets[0]?.id;
    if (!targetWallet) {
      setError('Buat dompet terlebih dahulu.');
      return;
    }
    const altWallet = state.wallets.find((w) => w.id !== targetWallet)?.id;
    if (smartParsed.type === 'transfer' && !altWallet) {
      setError('Minimal perlu 2 dompet untuk mencatat transfer.');
      return;
    }
    setError('');
    setSmartFlashDone(true);

    window.setTimeout(() => {
      addTransaction({
        date: smartParsed.date,
        amount: smartParsed.amount,
        type: smartParsed.type,
        transferSubtype: smartParsed.type === 'transfer' ? 'biasa' : undefined,
        workspace: smartParsed.workspace,
        walletId: targetWallet,
        toWalletId: smartParsed.type === 'transfer' ? altWallet : undefined,
        categoryId: smartParsed.type !== 'transfer' ? smartParsed.categoryId : undefined,
        projectId: smartParsed.projectId,
        note: smartParsed.note,
        source: 'smart',
      });
      closeTransactionModal();
    }, 320);
  };

  const handleUseTemplate = (tpl: TransactionTemplate) => {
    setTemplateFlashId(tpl.id);
    window.setTimeout(() => {
      addTransaction({
        date: getTodayISO(),
        amount: tpl.amount,
        type: tpl.type,
        workspace: tpl.workspace,
        walletId: tpl.walletId,
        categoryId: tpl.categoryId,
        note: tpl.note || tpl.label,
        source: 'template',
      });
      closeTransactionModal();
    }, 280);
  };

  const handleCreateTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseRupiahInput(tplAmount);
    if (!tplLabel.trim() || amt <= 0) return;
    addTemplate({
      label: tplLabel.trim(),
      amount: amt,
      type: 'pengeluaran',
      workspace: tplWorkspace,
      walletId: tplWalletId || state.wallets[0]?.id || '',
      categoryId: tplCategoryId || state.categories[0]?.id || '',
      note: tplLabel.trim(),
      color: tplWorkspace === 'pekerjaan' ? '#4f46e5' : '#f59e0b',
      iconKey: tplIconKey,
    });
    setTplLabel('');
    setTplAmount('');
    setShowAddTemplate(false);
  };

  const handleSubtypeChange = (nextSub: TransferSubtype) => {
    setTransferSubtype(nextSub);
    const pribadiWallet = state.wallets.find((w) => w.workspace === 'pribadi');
    const kerjaWallet = state.wallets.find((w) => w.workspace === 'pekerjaan');

    if (nextSub === 'talangan_kerja') {
      setWorkspace('pribadi');
      if (pribadiWallet) setWalletId(pribadiWallet.id);
      if (kerjaWallet) setToWalletId(kerjaWallet.id);
    } else if (nextSub === 'tarik_gaji' || nextSub === 'reimbursement') {
      setWorkspace('pekerjaan');
      if (kerjaWallet) setWalletId(kerjaWallet.id);
      if (pribadiWallet) setToWalletId(pribadiWallet.id);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseRupiahInput(amountInput);
    if (amount <= 0) {
      setError('Masukkan nominal transaksi lebih dari Rp 0.');
      return;
    }
    if (!walletId) {
      setError('Pilih dompet sumber terlebih dahulu.');
      return;
    }
    if (type === 'transfer') {
      if (!toWalletId || toWalletId === walletId) {
        setError('Dompet tujuan transfer harus berbeda dengan dompet asal.');
        return;
      }
    } else if (!categoryId) {
      setError('Pilih kategori transaksi.');
      return;
    }

    const payload = {
      date,
      amount,
      type,
      transferSubtype: type === 'transfer' ? transferSubtype : undefined,
      workspace,
      walletId,
      toWalletId: type === 'transfer' ? toWalletId : undefined,
      categoryId: type !== 'transfer' ? categoryId : undefined,
      projectId: workspace === 'pekerjaan' && projectId ? projectId : undefined,
      note: note.trim(),
    };

    if (isEdit && transactionModal?.transaction) {
      updateTransaction(transactionModal.transaction.id, payload);
    } else {
      addTransaction(payload, {
        enabled: isRecurring && type !== 'transfer',
        frequency,
        title: note.trim(),
      });
    }
    closeTransactionModal();
  };

  const activeSampleReceipt = scanPreviewUrl?.startsWith('sample:')
    ? SAMPLE_RECEIPTS.find((s) => s.id === scanPreviewUrl.replace('sample:', ''))
    : undefined;

  return (
    <AnimatePresence>
      {transactionModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tx-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeTransactionModal}
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 44, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="relative max-h-[92dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0b1120] sm:rounded-3xl"
          >
            {/* Header */}
            <div className="sticky top-0 z-20 border-b border-slate-100 bg-white/95 px-5 pt-4 pb-3 backdrop-blur-md dark:border-slate-800 dark:bg-[#0b1120]/95 sm:px-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 id="tx-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                    {isEdit ? 'Ubah Transaksi' : 'Catat Transaksi Super Cepat'}
                  </h2>
                  {!isEdit && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Pilih cara paling santai — dapatkan poin streak harianmu
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closeTransactionModal}
                  className="rounded-xl p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  aria-label="Tutup modal"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* 4-Tab Segmented Control with layoutId */}
              {!isEdit && (
                <div
                  className="mt-3.5 grid grid-cols-5 gap-1 rounded-2xl border border-slate-200/70 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-slate-900"
                  role="tablist"
                  aria-label="Mode pencatatan"
                >
                  {QUICK_TABS.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setError('');
                          setActiveMode(tab.id);
                        }}
                        className={`relative z-10 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 whitespace-nowrap rounded-xl px-1.5 py-2 text-[10px] sm:text-[11px] font-semibold transition-colors ${
                          active
                            ? tab.id === 'scan'
                              ? 'text-indigo-700 dark:text-indigo-300'
                              : tab.id === 'voice'
                                ? 'text-rose-700 dark:text-rose-300'
                                : tab.id === 'smart'
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : tab.id === 'template'
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : 'text-slate-900 dark:text-white'
                            : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="quick-add-tab-pill"
                            transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                            className="absolute inset-0 -z-10 rounded-xl bg-white shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-800 dark:ring-slate-700"
                          />
                        )}
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{tab.id === 'voice' ? 'VN' : tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-5 pb-safe-lg sm:p-6">
              <AnimatePresence mode="wait">
                {/* TAB 1: SCAN NOTA (OCR + LASER BEAM ANIMATION) */}
                {activeMode === 'scan' && !isEdit && (
                  <motion.div
                    key="tab-scan"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleReceiptFileSelected(e.target.files?.[0])}
                    />
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => handleReceiptFileSelected(e.target.files?.[0])}
                    />

                    {/* Upload / Camera Dropzone */}
                    {!scanPreviewUrl && (
                      <div className="space-y-4">
                        <div className="rounded-3xl border-2 border-dashed border-indigo-200/90 bg-indigo-50/40 p-6 text-center dark:border-indigo-900/70 dark:bg-indigo-950/20">
                          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-500/25">
                            <ScanLine className="h-6 w-6" />
                          </div>
                          <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                            Unggah atau Foto Nota / Struk
                          </h3>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Total, tanggal, merchant, &amp; kategori otomatis terbaca
                          </p>
                          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => cameraInputRef.current?.click()}
                              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-transform hover:bg-indigo-700 active:scale-[0.97]"
                            >
                              <Camera className="h-4 w-4" />
                              Ambil Foto
                            </button>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-xs transition-transform hover:bg-slate-50 active:scale-[0.97] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              <Upload className="h-4 w-4" />
                              Pilih Galeri
                            </button>
                          </div>
                        </div>

                        <div>
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            Atau Coba Nota Contoh Instan
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {SAMPLE_RECEIPTS.map((sample) => (
                              <motion.button
                                key={sample.id}
                                type="button"
                                whileHover={{ y: -2 }}
                                whileTap={{ scale: 0.98 }}
                                onClick={() => runReceiptSampleScan(sample.id)}
                                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-800"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                    {sample.label}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {sample.suggestedCategory}
                                  </p>
                                </div>
                                <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                                  {formatRupiah(sample.totalAmount)}
                                </span>
                              </motion.button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Preview with Laser Scanning Beam */}
                    {scanPreviewUrl && (
                      <div className="space-y-4">
                        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-slate-800">
                          {activeSampleReceipt ? (
                            <div className="flex min-h-[190px] flex-col justify-between bg-gradient-to-b from-slate-50 to-slate-100 p-5 font-mono text-xs text-slate-800">
                              <div className="border-b border-dashed border-slate-300 pb-2 text-center">
                                <p className="text-sm font-bold tracking-tight">
                                  {activeSampleReceipt.merchant}
                                </p>
                                <p className="text-[10px] text-slate-500">
                                  STRUK SIMULASI · {getTodayISO()}
                                </p>
                              </div>
                              <div className="my-3 space-y-1.5">
                                {activeSampleReceipt.items.map((it) => (
                                  <div key={it.name} className="flex justify-between gap-2 text-[11px]">
                                    <span className="truncate">
                                      {it.qty}x {it.name}
                                    </span>
                                    <span className="shrink-0 tabular-nums">
                                      {formatRupiah(it.price)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                              <div className="flex justify-between border-t border-dashed border-slate-300 pt-2 text-sm font-bold">
                                <span>TOTAL</span>
                                <span className="tabular-nums">
                                  {formatRupiah(activeSampleReceipt.totalAmount)}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <img
                              src={scanPreviewUrl}
                              alt="Pratinjau nota yang dipindai"
                              className="max-h-56 w-full object-contain"
                            />
                          )}

                          {/* Animated Laser Scanning Beam Overlay */}
                          <AnimatePresence>
                            {isScanning && (
                              <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="absolute inset-0 bg-indigo-950/35 backdrop-blur-[1px]"
                              >
                                <motion.div
                                  initial={{ top: '4%' }}
                                  animate={{ top: ['4%', '92%', '4%'] }}
                                  transition={{
                                    repeat: Infinity,
                                    duration: 1.5,
                                    ease: 'easeInOut',
                                  }}
                                  className="absolute inset-x-3 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_16px_4px_rgba(52,211,153,0.75)]"
                                />
                                <div className="absolute inset-x-0 bottom-3 flex justify-center">
                                  <span className="inline-flex items-center gap-2 rounded-full bg-slate-900/90 px-3.5 py-1.5 text-[11px] font-semibold text-emerald-300 shadow-lg">
                                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                                    Memindai nominal &amp; item nota...
                                  </span>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>

                          {/* Success Checkmark Reveal */}
                          <AnimatePresence>
                            {!isScanning && scanResult && (
                              <motion.div
                                initial={{ opacity: 0, scale: 0.7 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                                className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white shadow-lg"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Terbaca
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setScanPreviewUrl(null);
                              setScanResult(null);
                            }}
                            className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
                          >
                            Ganti foto nota
                          </button>
                          {scanResult && (
                            <span
                              className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                                scanResult.source === 'ai'
                                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {scanResult.source === 'ai'
                                ? 'Hasil OCR Gemini Vision'
                                : 'Mode Simulasi Pintar'}
                            </span>
                          )}
                        </div>

                        {scanResult && !isScanning && (
                          <motion.form
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.25 }}
                            onSubmit={handleSaveScanResult}
                            className="space-y-3.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                          >
                            {scanResult.fallbackNotice && (
                              <p className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-[11px] leading-snug text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
                                {scanResult.fallbackNotice}
                              </p>
                            )}

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                  Nama Toko / Merchant
                                </label>
                                <input
                                  type="text"
                                  value={scanMerchant}
                                  onChange={(e) => setScanMerchant(e.target.value)}
                                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                  Total Nota (Rp)
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={scanAmountInput}
                                  onChange={(e) => setScanAmountInput(formatNumberInput(e.target.value))}
                                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                  Tanggal
                                </label>
                                <input
                                  type="date"
                                  value={scanDate}
                                  onChange={(e) => setScanDate(e.target.value)}
                                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                  Ruang Kerja
                                </label>
                                <div className="grid grid-cols-2 gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                                  {(['pribadi', 'pekerjaan'] as const).map((ws) => (
                                    <button
                                      key={ws}
                                      type="button"
                                      onClick={() => setScanWorkspace(ws)}
                                      className={`rounded-lg py-1 text-[11px] font-semibold capitalize transition-colors ${
                                        scanWorkspace === ws
                                          ? ws === 'pekerjaan'
                                            ? 'bg-indigo-600 text-white'
                                            : 'bg-emerald-600 text-white'
                                          : 'text-slate-500 dark:text-slate-400'
                                      }`}
                                    >
                                      {ws}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                  Dompet
                                </label>
                                <select
                                  value={scanWalletId}
                                  onChange={(e) => setScanWalletId(e.target.value)}
                                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                >
                                  {state.wallets.map((w) => (
                                    <option key={w.id} value={w.id}>
                                      {w.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                  Kategori
                                </label>
                                <select
                                  value={scanCategoryId}
                                  onChange={(e) => setScanCategoryId(e.target.value)}
                                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                >
                                  {scanCategories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            {scanWorkspace === 'pekerjaan' && (
                              <div>
                                <label className="mb-1 block text-[11px] font-medium text-indigo-700 dark:text-indigo-400">
                                  Tag Proyek (Opsional)
                                </label>
                                <select
                                  value={scanProjectId}
                                  onChange={(e) => setScanProjectId(e.target.value)}
                                  className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-indigo-900 dark:bg-slate-900 dark:text-white"
                                >
                                  <option value="">Umum / Tanpa Proyek</option>
                                  {state.projects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {scanResult.items.length > 0 && (
                              <div className="rounded-xl bg-white/80 p-2.5 text-[11px] dark:bg-slate-900/70">
                                <p className="mb-1 font-semibold text-slate-500">
                                  Rincian Item Terdeteksi ({scanResult.items.length})
                                </p>
                                <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                                  {scanResult.items.slice(0, 5).map((item, idx) => (
                                    <li key={`${item.name}-${idx}`} className="flex justify-between gap-2">
                                      <span className="truncate">
                                        {item.qty}× {item.name}
                                      </span>
                                      <span className="font-mono tabular-nums">
                                        {formatRupiah(item.price)}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {scanError && (
                              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                                {scanError}
                              </p>
                            )}

                            <button
                              type="submit"
                              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-sm transition-transform hover:bg-emerald-700 active:scale-[0.98]"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              Simpan Hasil Scan
                            </button>
                          </motion.form>
                        )}
                      </div>
                    )}

                    {scanError && !scanResult && (
                      <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
                        {scanError}
                      </p>
                    )}
                  </motion.div>
                )}

                {/* TAB 1b: VOICE NOTE (VN / INPUT SUARA) */}
                {activeMode === 'voice' && !isEdit && (
                  <motion.div
                    key="tab-voice"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                  >
                    <VoiceNotePanel onSaved={closeTransactionModal} />
                  </motion.div>
                )}

                {/* TAB 2: INPUT TEKS CEPAT (NLP) */}
                {activeMode === 'smart' && !isEdit && (
                  <motion.form
                    key="tab-smart"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleSaveSmartInput}
                    className="space-y-4"
                  >
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        Ketik transaksi dengan bahasa santai
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={smartText}
                          onChange={(e) => {
                            setSmartText(e.target.value);
                            if (error) setError('');
                          }}
                          placeholder='Contoh: "makan siang 25rb gopay"'
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 pr-11 text-sm font-medium text-slate-900 outline-none transition-all focus:border-emerald-500 focus:bg-white focus:ring-3 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          autoFocus
                        />
                        <Zap className="pointer-events-none absolute right-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-emerald-500" />
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {SMART_EXAMPLES.map((ex) => (
                          <button
                            key={ex}
                            type="button"
                            onClick={() => setSmartText(ex)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-emerald-800 dark:hover:text-emerald-300"
                          >
                            {ex}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Live Detected Preview Card */}
                    <AnimatePresence mode="wait">
                      {smartText.trim().length > 0 && (
                        <motion.div
                          key={smartParsed.amount > 0 ? 'valid-preview' : 'empty-preview'}
                          initial={{ opacity: 0, y: 8, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.18 }}
                          className={`rounded-2xl border p-4 ${
                            smartParsed.amount > 0
                              ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/70 dark:bg-emerald-950/25'
                              : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                Deteksi Otomatis
                              </p>
                              <p className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-white">
                                {smartParsed.note}
                              </p>
                            </div>
                            <p
                              className={`shrink-0 font-mono text-lg font-bold tabular-nums ${
                                smartParsed.type === 'pemasukan'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : smartParsed.type === 'transfer'
                                    ? 'text-indigo-600 dark:text-indigo-400'
                                    : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {smartParsed.amount > 0
                                ? formatRupiah(smartParsed.amount, smartParsed.type === 'pemasukan')
                                : 'Rp ?'}
                            </p>
                          </div>

                          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-medium">
                            <span className="rounded-md bg-white px-2 py-0.5 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
                              {smartParsed.type === 'pemasukan'
                                ? 'Pemasukan'
                                : smartParsed.type === 'transfer'
                                  ? 'Transfer'
                                  : 'Pengeluaran'}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 ${
                                smartParsed.workspace === 'pekerjaan'
                                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                              }`}
                            >
                              {smartParsed.workspace === 'pekerjaan' ? 'Pekerjaan' : 'Pribadi'}
                            </span>
                            <span className="rounded-md bg-white px-2 py-0.5 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
                              {state.wallets.find((w) => w.id === smartParsed.walletId)?.name ?? 'Dompet'}
                            </span>
                            {smartParsed.categoryId && (
                              <span className="rounded-md bg-white px-2 py-0.5 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
                                {state.categories.find((c) => c.id === smartParsed.categoryId)?.name}
                              </span>
                            )}
                            {smartParsed.projectId && (
                              <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-white">
                                {state.projects.find((p) => p.id === smartParsed.projectId)?.name}
                              </span>
                            )}
                            <span className="rounded-md bg-white px-2 py-0.5 text-slate-500 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700">
                              {smartParsed.date}
                            </span>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {error && (
                      <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
                        {error}
                      </p>
                    )}

                    <motion.button
                      type="submit"
                      whileTap={{ scale: 0.98 }}
                      className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold text-white shadow-sm transition-colors ${
                        smartFlashDone
                          ? 'bg-emerald-500'
                          : 'bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                      }`}
                    >
                      {smartFlashDone ? (
                        <motion.span
                          initial={{ scale: 0.5 }}
                          animate={{ scale: 1 }}
                          transition={{ type: 'spring', stiffness: 520, damping: 20 }}
                          className="inline-flex items-center gap-2"
                        >
                          <CheckCircle2 className="h-4.5 w-4.5" />
                          Tersimpan!
                        </motion.span>
                      ) : (
                        <>
                          <Zap className="h-4 w-4" />
                          Simpan Cepat
                        </>
                      )}
                    </motion.button>
                  </motion.form>
                )}

                {/* TAB 3: TEMPLATE 1-KLIK */}
                {activeMode === 'template' && !isEdit && (
                  <motion.div
                    key="tab-template"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Ketuk sekali untuk mencatat transaksi rutin
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowAddTemplate((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {showAddTemplate ? 'Tutup' : 'Template Baru'}
                      </button>
                    </div>

                    <AnimatePresence>
                      {showAddTemplate && (
                        <motion.form
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          onSubmit={handleCreateTemplate}
                          className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/40 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/20"
                        >
                          <div className="grid grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              placeholder="Nama (mis: Parkir)"
                              value={tplLabel}
                              onChange={(e) => setTplLabel(e.target.value)}
                              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                              required
                            />
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="Nominal (Rp)"
                              value={tplAmount}
                              onChange={(e) => setTplAmount(formatNumberInput(e.target.value))}
                              className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                              required
                            />
                            <select
                              value={tplWorkspace}
                              onChange={(e) => {
                                const nextWs = e.target.value as Workspace;
                                setTplWorkspace(nextWs);
                                const firstCat = state.categories.find(
                                  (c) => c.type === 'pengeluaran' && c.workspace === nextWs,
                                );
                                setTplCategoryId(firstCat?.id ?? '');
                              }}
                              className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            >
                              <option value="pribadi">Pribadi</option>
                              <option value="pekerjaan">Pekerjaan</option>
                            </select>
                            <select
                              value={tplWalletId}
                              onChange={(e) => setTplWalletId(e.target.value)}
                              className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            >
                              {state.wallets.map((w) => (
                                <option key={w.id} value={w.id}>
                                  {w.name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={tplCategoryId}
                              onChange={(e) => setTplCategoryId(e.target.value)}
                              className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            >
                              {state.categories
                                .filter((c) => c.type === 'pengeluaran' && c.workspace === tplWorkspace)
                                .map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                            </select>
                            <select
                              value={tplIconKey}
                              onChange={(e) => setTplIconKey(e.target.value as TransactionTemplate['iconKey'])}
                              className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            >
                              <option value="coffee">Ikon Kopi</option>
                              <option value="food">Ikon Makan</option>
                              <option value="fuel">Ikon Bensin</option>
                              <option value="wifi">Ikon Kuota</option>
                              <option value="tools">Ikon Tools</option>
                              <option value="shopping">Ikon Belanja</option>
                            </select>
                          </div>
                          <button
                            type="submit"
                            className="mt-3 w-full rounded-xl bg-amber-500 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-600"
                          >
                            Simpan Template
                          </button>
                        </motion.form>
                      )}
                    </AnimatePresence>

                    {state.templates.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        Belum ada template rutin. Klik &ldquo;Template Baru&rdquo; untuk membuat shortcut 1-klik.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                        {state.templates.map((tpl) => {
                          const Icon = renderTemplateIcon(tpl.iconKey);
                          const isFlashing = templateFlashId === tpl.id;
                          return (
                            <motion.div
                              key={tpl.id}
                              layout
                              whileHover={{ y: -2 }}
                              whileTap={{ scale: 0.96 }}
                              className={`group relative overflow-hidden rounded-2xl border p-3.5 transition-colors ${
                                isFlashing
                                  ? 'border-emerald-400 bg-emerald-50 dark:border-emerald-600 dark:bg-emerald-950/40'
                                  : 'border-slate-200/80 bg-white hover:border-amber-300 dark:border-slate-800 dark:bg-slate-900/70'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => deleteTemplate(tpl.id)}
                                className="absolute right-2 top-2 rounded-lg p-1 text-slate-300 opacity-0 transition-opacity hover:bg-rose-50 hover:text-rose-500 group-hover:opacity-100 dark:hover:bg-rose-950/60"
                                aria-label={`Hapus template ${tpl.label}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUseTemplate(tpl)}
                                className="flex w-full flex-col items-start text-left"
                              >
                                <div
                                  className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-xs"
                                  style={{ backgroundColor: isFlashing ? '#10b981' : tpl.color }}
                                >
                                  {isFlashing ? <Check className="h-4.5 w-4.5" /> : <Icon className="h-4.5 w-4.5" />}
                                </div>
                                <span className="mt-2.5 truncate w-full text-xs font-bold text-slate-900 dark:text-slate-100">
                                  {isFlashing ? 'Tercatat!' : tpl.label}
                                </span>
                                <span className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                                  {formatRupiah(tpl.amount)}
                                </span>
                              </button>
                            </motion.div>
                          );
                        })}
                      </div>
                    )}
                  </motion.div>
                )}

                {/* TAB 4: FORM MANUAL LENGKAP */}
                {(activeMode === 'manual' || isEdit) && (
                  <motion.form
                    key="tab-manual"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleManualSubmit}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-900">
                      {(
                        [
                          { id: 'pengeluaran', label: 'Pengeluaran', active: 'text-rose-600 dark:text-rose-400' },
                          { id: 'pemasukan', label: 'Pemasukan', active: 'text-emerald-600 dark:text-emerald-400' },
                          { id: 'transfer', label: 'Transfer', active: 'text-indigo-600 dark:text-indigo-400' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setType(opt.id)}
                          className={`rounded-xl py-2 text-xs font-semibold transition-all sm:text-sm ${
                            type === opt.id
                              ? `bg-white shadow-xs dark:bg-slate-800 ${opt.active}`
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        Nominal (Rupiah)
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-slate-400">
                          Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={amountInput}
                          onChange={(e) => setAmountInput(formatNumberInput(e.target.value))}
                          placeholder="0"
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 font-mono text-2xl font-bold tabular-nums text-slate-900 outline-none transition-colors focus:border-indigo-400 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          autoFocus
                        />
                      </div>
                    </div>

                    {type === 'transfer' && (
                      <div className="space-y-2 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                        <label className="block text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                          Jenis Transfer / Reimbursement
                        </label>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {TRANSFER_SUBTYPES.map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => handleSubtypeChange(sub.id)}
                              className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                                transferSubtype === sub.id
                                  ? 'border-indigo-500 bg-white text-indigo-900 shadow-xs dark:bg-slate-900 dark:text-indigo-200'
                                  : 'border-slate-200 bg-white/70 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400'
                              }`}
                            >
                              <p className="text-xs font-semibold">{sub.label}</p>
                            </button>
                          ))}
                        </div>
                        <p className="text-[11px] leading-relaxed text-indigo-700 dark:text-indigo-300">
                          {TRANSFER_SUBTYPES.find((s) => s.id === transferSubtype)?.desc}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          Ruang Kerja
                        </label>
                        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                          <button
                            type="button"
                            onClick={() => setWorkspace('pribadi')}
                            className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
                              workspace === 'pribadi'
                                ? 'bg-white text-emerald-700 shadow-xs dark:bg-slate-800 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Pribadi
                          </button>
                          <button
                            type="button"
                            onClick={() => setWorkspace('pekerjaan')}
                            className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
                              workspace === 'pekerjaan'
                                ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-800 dark:text-indigo-400'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Pekerjaan
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          Tanggal
                        </label>
                        <input
                          type="date"
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className={`grid grid-cols-1 gap-3.5 ${type === 'transfer' ? 'sm:grid-cols-2' : ''}`}>
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          {type === 'transfer' ? 'Dompet Asal' : 'Dompet / Kantong'}
                        </label>
                        <select
                          value={walletId}
                          onChange={(e) => setWalletId(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        >
                          {state.wallets.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.workspace === 'pribadi' ? 'Pribadi' : 'Kerja'})
                            </option>
                          ))}
                        </select>
                      </div>

                      {type === 'transfer' && (
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                            Dompet Tujuan
                          </label>
                          <select
                            value={toWalletId}
                            onChange={(e) => setToWalletId(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          >
                            {state.wallets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} ({w.workspace === 'pribadi' ? 'Pribadi' : 'Kerja'})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {type !== 'transfer' && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          Kategori
                        </label>
                        <select
                          value={categoryId}
                          onChange={(e) => setCategoryId(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        >
                          {filteredCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {workspace === 'pekerjaan' && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-indigo-700 dark:text-indigo-400">
                          Tag Proyek (Opsional)
                        </label>
                        <select
                          value={projectId}
                          onChange={(e) => setProjectId(e.target.value)}
                          className="w-full rounded-xl border border-indigo-200 bg-indigo-50/40 px-3 py-2.5 text-sm text-slate-900 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-white"
                        >
                          <option value="">Umum / Tanpa Proyek Khusus</option>
                          {state.projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} — {p.clientName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        Catatan
                      </label>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Contoh: Belanja mingguan atau pembayaran termin klien"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    {!isEdit && type !== 'transfer' && (
                      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                        <label className="flex cursor-pointer items-center justify-between gap-3">
                          <span className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                            <Repeat className="h-3.5 w-3.5 text-slate-500" />
                            Jadikan transaksi berulang
                          </span>
                          <input
                            type="checkbox"
                            checked={isRecurring}
                            onChange={(e) => setIsRecurring(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />
                        </label>
                        {isRecurring && (
                          <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                            <span className="text-xs text-slate-600 dark:text-slate-400">Frekuensi:</span>
                            <div className="flex flex-1 gap-1">
                              {(['mingguan', 'bulanan', 'tahunan'] as const).map((freq) => (
                                <button
                                  key={freq}
                                  type="button"
                                  onClick={() => setFrequency(freq)}
                                  className={`flex-1 rounded-lg px-2 py-1 text-xs font-medium capitalize transition-colors ${
                                    frequency === freq
                                      ? 'bg-slate-900 text-white dark:bg-indigo-600'
                                      : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                  }`}
                                >
                                  {freq}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {error && (
                      <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
                        {error}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={closeTransactionModal}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        Batal
                      </button>
                      <motion.button
                        type="submit"
                        whileTap={{ scale: 0.97 }}
                        className={`rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition-colors ${
                          type === 'pemasukan'
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : type === 'pengeluaran'
                              ? 'bg-rose-600 hover:bg-rose-700'
                              : 'bg-indigo-600 hover:bg-indigo-700'
                        }`}
                      >
                        {isEdit ? 'Simpan Perubahan' : 'Simpan Transaksi'}
                      </motion.button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
