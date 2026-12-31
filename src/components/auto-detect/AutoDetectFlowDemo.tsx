import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BellRing,
  Check,
  CheckCircle2,
  Play,
  Radar,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wallet as WalletIcon,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { getCardSkinById } from '../../data/cardSkins.ts';
import { formatRupiah } from '../../lib/format.ts';
import {
  NOTIFICATION_SOURCES,
  parseBankNotification,
  type NotificationSourceId,
} from '../../lib/notificationParser.ts';
import { BankCardVisual } from '../ui/BankCardVisual.tsx';

const DEMO_BANKS: NotificationSourceId[] = [
  'BNI',
  'BCA',
  'Mandiri',
  'BRI',
  'GoPay',
  'OVO',
  'DANA',
];

const DEMO_SAMPLES: Record<
  NotificationSourceId,
  { header: string; rawText: string; merchant: string; amount: number; categoryLabel: string; note: string }
> = {
  BNI: {
    header: 'BANK BNI • sekarang',
    rawText: 'BANK BNI: Rp75.000 KELUAR - Pembayaran di INDOMARET',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  BCA: {
    header: 'BANK BCA • sekarang',
    rawText: 'BCA: Pembayaran Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  Mandiri: {
    header: 'BANK MANDIRI • sekarang',
    rawText: 'Mandiri: Pembayaran Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  BRI: {
    header: 'BANK BRI • sekarang',
    rawText: 'BRI: Pembayaran Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  Jago: {
    header: 'BANK JAGO • sekarang',
    rawText: 'Jago: Pembayaran QRIS Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  Blu: {
    header: 'BLU BY BCA • sekarang',
    rawText: 'blu: Pembayaran QRIS Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  SeaBank: {
    header: 'SEABANK • sekarang',
    rawText: 'SeaBank: Pembayaran QRIS Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  Jenius: {
    header: 'JENIUS • sekarang',
    rawText: 'Jenius: Pembayaran Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  CIMB: {
    header: 'CIMB NIAGA • sekarang',
    rawText: 'OCTO Mobile: Pembayaran Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  GoPay: {
    header: 'GOPAY • sekarang',
    rawText: 'GoPay: Pembayaran QRIS Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  OVO: {
    header: 'OVO • sekarang',
    rawText: 'OVO: Pembayaran Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  DANA: {
    header: 'DANA • sekarang',
    rawText: 'DANA: Pembayaran Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  ShopeePay: {
    header: 'SHOPEEPAY • sekarang',
    rawText: 'ShopeePay: Pembayaran Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
  QRIS: {
    header: 'QRIS • sekarang',
    rawText: 'QRIS: Pembayaran Rp75.000 di Indomaret berhasil',
    merchant: 'INDOMARET',
    amount: 75000,
    categoryLabel: 'Belanja',
    note: 'Indomaret — Belanja',
  },
};

const STEP_META = [
  {
    step: 1 as const,
    title: 'Notifikasi Bank Masuk',
    desc: 'Kartu bank dipakai, notif langsung muncul',
  },
  {
    step: 2 as const,
    title: 'Terdeteksi Otomatis',
    desc: 'Nominal & keterangan terbaca sendiri',
  },
  {
    step: 3 as const,
    title: 'Masuk ke Input Dompet',
    desc: 'Form terisi otomatis — tinggal cek & simpan',
  },
  {
    step: 4 as const,
    title: 'Tercatat Rapi!',
    desc: 'Semua transaksi terpantau dalam 1 aplikasi',
  },
];

export function AutoDetectFlowDemo() {
  const {
    state,
    updateAutoDetectSettings,
    commitDemoAutoTransaction,
    notify,
  } = useFinance();

  const [selectedBank, setSelectedBank] = useState<NotificationSourceId>('BNI');
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [filledCount, setFilledCount] = useState(0); // 0..4 for step 3 sequential autofill
  const [isPlaying, setIsPlaying] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);

  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => clearTimers, []);

  // Resolve card skin from user's matching wallet (so Card Skin Picker changes reflect here too!)
  const matchedWallet = useMemo(() => {
    const key = selectedBank.toLowerCase();
    return state.wallets.find(
      (w) =>
        w.name.toLowerCase().includes(key) ||
        (w.accountHint ?? '').toLowerCase().includes(key) ||
        (w.cardSkinId ?? '').toLowerCase().includes(key),
    );
  }, [state.wallets, selectedBank]);

  const activeSkin = useMemo(() => {
    if (matchedWallet?.cardSkinId) {
      const custom = getCardSkinById(matchedWallet.cardSkinId);
      if (custom) return custom;
    }
    const meta = NOTIFICATION_SOURCES.find((s) => s.id === selectedBank);
    return getCardSkinById(meta?.defaultSkinId) ?? getCardSkinById('bni_taplus_muda')!;
  }, [matchedWallet, selectedBank]);

  const activeLast4 = matchedWallet?.cardLast4 ?? activeSkin.defaultLast4;
  const sample = DEMO_SAMPLES[selectedBank];

  const startSimulation = (bankOverride?: NotificationSourceId) => {
    clearTimers();
    if (bankOverride) setSelectedBank(bankOverride);
    setSavedOnce(false);
    setIsPlaying(true);
    setStep(1);
    setFilledCount(0);

    // Step 1 -> Step 2 (scan beam)
    timersRef.current.push(
      window.setTimeout(() => {
        setStep(2);
      }, 1600),
    );

    // Step 2 -> Step 3 (Input Dompet + sequential 4-field fill)
    timersRef.current.push(
      window.setTimeout(() => {
        setStep(3);
        setFilledCount(0);
      }, 3200),
    );
    timersRef.current.push(window.setTimeout(() => setFilledCount(1), 3650));
    timersRef.current.push(window.setTimeout(() => setFilledCount(2), 4100));
    timersRef.current.push(window.setTimeout(() => setFilledCount(3), 4550));
    timersRef.current.push(window.setTimeout(() => setFilledCount(4), 5000));

    // Step 3 -> Step 4 (button morphs + spring pop-up confirmation)
    timersRef.current.push(
      window.setTimeout(() => {
        setStep(4);
        setIsPlaying(false);
      }, 5750),
    );
  };

  const jumpToStep = (target: 1 | 2 | 3 | 4) => {
    clearTimers();
    setIsPlaying(false);
    setStep(target);
    setFilledCount(target >= 3 ? 4 : 0);
  };

  const handleSaveSimulatedTransaction = () => {
    if (savedOnce) {
      notify('Transaksi simulasi ini sudah tercatat di riwayat.', 'info');
      return;
    }
    const parsed = parseBankNotification(
      { sourceHint: selectedBank, text: sample.rawText },
      state.wallets,
      state.categories,
      state.projects,
    );
    // Pastikan nominal & deskripsi akurat sesuai demo
    const normalized = {
      ...parsed,
      amount: sample.amount,
      merchant: 'Indomaret',
      note: sample.note,
      source: selectedBank,
      type: 'pengeluaran' as const,
    };
    commitDemoAutoTransaction(normalized, matchedWallet?.id);
    setSavedOnce(true);
  };

  const activeStepMeta = STEP_META[step - 1];

  return (
    <section className="bento-card overflow-hidden p-5 sm:p-6">
      {/* Header & Explanatory Copy */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800/80">
        <div className="max-w-2xl">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Alur 4 Langkah Interaktif</span>
          </div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Simulasi &amp; Demo Deteksi Otomatis
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:text-sm">
            Cukup aktifkan izin notifikasi sekali. Setiap ada uang masuk atau keluar dari
            bank/e-wallet, aplikasi langsung membaca nominal, keterangan, dan waktunya dari
            notifikasi, lalu mengisinya otomatis ke form Input Dompet sesuai dompet asal
            transaksi. Jadi tidak perlu catat manual, tidak lupa, dan semua terpantau rapi
            dalam satu aplikasi.
          </p>
        </div>

        {/* Toggle Izin & Putar Simulasi */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => updateAutoDetectSettings({ enabled: !state.autoDetect.enabled })}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              state.autoDetect.enabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                state.autoDetect.enabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`}
            />
            <span>Aktifkan Izin Notifikasi</span>
          </button>

          <button
            type="button"
            onClick={() => startSimulation()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.97] dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            {step === 4 && !isPlaying ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Putar Ulang</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>{isPlaying ? 'Memutar...' : 'Putar Simulasi'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Layout: Controls + Steps on Left, Smartphone Mockup on Right */}
      <div className="mt-6 grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
        {/* Left: Bank Switcher & 4-Step Timeline */}
        <div className="space-y-5 lg:col-span-6">
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              Pilih Bank / E-Wallet untuk Simulasi
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_BANKS.map((bank) => {
                const active = selectedBank === bank;
                return (
                  <button
                    key={bank}
                    type="button"
                    onClick={() => {
                      setSelectedBank(bank);
                      setSavedOnce(false);
                      if (!isPlaying && step === 4) setStep(1);
                    }}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {bank}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              Tampilan kartu otomatis mengikuti desain pilihanmu di menu Dompet ({activeSkin.bank} {activeSkin.name}).
            </p>
          </div>

          {/* Interactive 4 Steps Timeline */}
          <div className="space-y-2.5">
            {STEP_META.map((item) => {
              const isCurrent = step === item.step;
              const isDone = step > item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => jumpToStep(item.step)}
                  className={`flex w-full items-start gap-3.5 rounded-2xl border p-3.5 text-left transition-all ${
                    isCurrent
                      ? 'border-emerald-300 bg-emerald-50/70 shadow-sm dark:border-emerald-700/70 dark:bg-emerald-950/35'
                      : isDone
                        ? 'border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/50'
                        : 'border-slate-200/60 bg-white hover:bg-slate-50 dark:border-slate-800/80 dark:bg-[#0b1120] dark:hover:bg-slate-900/70'
                  }`}
                >
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold transition-colors ${
                      isDone
                        ? 'bg-emerald-600 text-white'
                        : isCurrent
                          ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {isDone ? <Check className="h-4 w-4" /> : item.step}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-bold ${
                        isCurrent
                          ? 'text-emerald-800 dark:text-emerald-300'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      Langkah {item.step} — {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Smartphone Mockup Frame */}
        <div className="flex flex-col items-center lg:col-span-6">
          <div className="relative w-full max-w-[332px] rounded-[2.6rem] border-[6px] border-slate-900 bg-slate-950 p-2 shadow-2xl shadow-slate-900/25 dark:border-slate-700 dark:shadow-black/60">
            {/* Notch */}
            <div className="mx-auto mb-2 flex h-5 w-24 items-center justify-center rounded-full bg-slate-900 dark:bg-slate-800">
              <span className="h-1.5 w-8 rounded-full bg-slate-700" />
            </div>

            {/* Phone Screen */}
            <div className="relative min-h-[452px] overflow-hidden rounded-[2rem] bg-slate-100 p-3.5 dark:bg-[#0b1120]">
              {/* Status Bar */}
              <div className="mb-3 flex items-center justify-between px-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular-nums">09:41</span>
                <span className="flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3 text-emerald-500" />
                  <span>{activeStepMeta.title}</span>
                </span>
              </div>

              <AnimatePresence mode="wait">
                {step <= 2 ? (
                  <motion.div
                    key="phone-stage-notif"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.25 }}
                    className="space-y-4"
                  >
                    {/* Card with contactless pulse */}
                    <div className="pt-1">
                      <BankCardVisual
                        skin={activeSkin}
                        last4={activeLast4}
                        subtitle={activeSkin.tier}
                        showContactlessPulse={step === 1}
                      />
                    </div>

                    {/* Bank & E-Wallet Row */}
                    <div className="flex items-center justify-between gap-1 rounded-2xl bg-white px-2.5 py-2 shadow-xs dark:bg-slate-900/80">
                      {DEMO_BANKS.map((b) => (
                        <span
                          key={b}
                          className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold transition-colors ${
                            b === selectedBank
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {b === 'Mandiri' ? 'MDR' : b === 'GoPay' ? 'GP' : b}
                        </span>
                      ))}
                    </div>

                    {/* Sliding Notification Banner */}
                    <motion.div
                      initial={{ y: -24, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                      className={`relative overflow-hidden rounded-2xl border bg-white p-3.5 shadow-lg dark:bg-slate-900 ${
                        step === 2
                          ? 'border-emerald-400 ring-2 ring-emerald-400/40 dark:border-emerald-500'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {/* Laser scan beam in Step 2 */}
                      {step === 2 && (
                        <motion.div
                          initial={{ y: -8 }}
                          animate={{ y: 112 }}
                          transition={{ repeat: Infinity, duration: 1.1, ease: 'easeInOut' }}
                          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#10b981]"
                        />
                      )}

                      <div className="flex items-start gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-indigo-600">
                          <BellRing className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            {sample.header}
                          </p>
                          <p className="mt-0.5 font-mono text-sm font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                            Rp75.000 KELUAR
                          </p>
                          <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                            Pembayaran di {sample.merchant}
                          </p>

                          <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                            <Radar className={`h-3 w-3 ${step === 2 ? 'animate-spin' : ''}`} />
                            <span>
                              {step === 2 ? 'Membaca nominal & toko...' : 'Terdeteksi otomatis'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </motion.div>

                    {/* Extracted chips in Step 2 */}
                    <AnimatePresence>
                      {step === 2 && (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          className="grid grid-cols-2 gap-2"
                        >
                          {[
                            { k: 'Nominal', v: 'Rp75.000' },
                            { k: 'Merchant', v: 'Indomaret' },
                            { k: 'Kategori', v: 'Belanja' },
                            { k: 'Dompet', v: `${selectedBank} •••${activeLast4}` },
                          ].map((pill, i) => (
                            <motion.div
                              key={pill.k}
                              initial={{ opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ delay: i * 0.08 }}
                              className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 dark:border-emerald-900 dark:bg-emerald-950/40"
                            >
                              <p className="text-[9px] font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                                {pill.k}
                              </p>
                              <p className="truncate font-mono text-[11px] font-bold tabular-nums text-slate-900 dark:text-white">
                                {pill.v}
                              </p>
                            </motion.div>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                ) : (
                  <motion.div
                    key="phone-stage-form"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.28 }}
                    className="relative space-y-3"
                  >
                    <p className="text-center text-[11px] font-bold text-slate-800 dark:text-slate-100">
                      Transaksi Baru dari Notifikasi Bank
                    </p>

                    {/* Mini card visual + wallet icon */}
                    <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                      <div className="w-20 shrink-0">
                        <BankCardVisual skin={activeSkin} last4={activeLast4} compact />
                      </div>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                        <WalletIcon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                          Terhubung ke
                        </p>
                        <p className="truncate font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                          Dompet: {selectedBank} •••{activeLast4}
                        </p>
                      </div>
                    </div>

                    {/* 4 Auto-Filling Fields */}
                    <div className="space-y-2">
                      {[
                        { label: 'NOMINAL (KELUAR)', value: 'Rp75.000', mono: true },
                        { label: 'KETERANGAN', value: sample.note, mono: false },
                        { label: 'KATEGORI', value: sample.categoryLabel, mono: false },
                        { label: 'TANGGAL & WAKTU', value: 'Hari ini, 09:41', mono: true },
                      ].map((field, idx) => {
                        const filled = filledCount > idx || step === 4;
                        return (
                          <motion.div
                            key={field.label}
                            animate={{
                              borderColor: filled
                                ? 'rgba(16, 185, 129, 0.55)'
                                : 'rgba(148, 163, 184, 0.25)',
                            }}
                            className="flex items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 dark:bg-slate-900"
                          >
                            <div className="min-w-0">
                              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                                {field.label}
                              </p>
                              <p
                                className={`truncate text-xs font-semibold transition-opacity ${
                                  field.mono ? 'font-mono tabular-nums' : ''
                                } ${
                                  filled
                                    ? 'text-slate-900 opacity-100 dark:text-white'
                                    : 'text-slate-300 opacity-60 dark:text-slate-600'
                                }`}
                              >
                                {filled ? field.value : 'Menunggu...'}
                              </p>
                            </div>
                            <AnimatePresence>
                              {filled && (
                                <motion.span
                                  initial={{ scale: 0, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white"
                                >
                                  <Check className="h-3 w-3" />
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </motion.div>
                        );
                      })}
                    </div>

                    {/* Morphing Button: SIMPAN TRANSAKSI -> SIMPAN OTOMATIS */}
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={handleSaveSimulatedTransaction}
                      className={`mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold tracking-wide text-white shadow-md transition-colors ${
                        step === 4
                          ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500'
                          : 'bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600'
                      }`}
                    >
                      {step === 4 ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{savedOnce ? 'SUDAH DISIMPAN KE RIWAYAT' : 'SIMPAN OTOMATIS'}</span>
                        </>
                      ) : (
                        <span>SIMPAN TRANSAKSI</span>
                      )}
                    </motion.button>

                    {/* Step 4 Spring Pop-up Confirmation Card */}
                    <AnimatePresence>
                      {step === 4 && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.78, y: 16 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                          className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3 text-center shadow-lg dark:border-emerald-700 dark:bg-emerald-950/90"
                        >
                          <div className="mx-auto mb-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm">
                            <Check className="h-5 w-5" />
                          </div>
                          <p className="font-mono text-sm font-extrabold tabular-nums text-emerald-800 dark:text-emerald-200">
                            Tercatat! {formatRupiah(sample.amount)}
                          </p>
                          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            Indomaret • {sample.categoryLabel}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Chips below mockup */}
          <p className="mt-4 rounded-full border border-slate-200/80 bg-white px-4 py-1.5 text-center text-[11px] font-semibold text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            Tanpa catat manual • Anti lupa • Real-time
          </p>
        </div>
      </div>
    </section>
  );
}
