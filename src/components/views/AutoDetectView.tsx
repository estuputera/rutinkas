import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BatteryCharging,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  Radar,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import {
  getNativeNotifBridge,
  isNativePlatform,
  type NotifPermissionStatus,
} from '../../lib/nativeNotifBridge.ts';
import {
  formatNumberInput,
  formatRupiah,
  parseRupiahInput,
} from '../../lib/format.ts';
import {
  NOTIFICATION_SOURCES,
  PRESET_NOTIFICATIONS,
  type NotificationSourceId,
} from '../../lib/notificationParser.ts';
import type { DetectedNotificationLog, Workspace } from '../../types/finance.ts';
import { AutoDetectFlowDemo } from '../auto-detect/AutoDetectFlowDemo.tsx';

export function AutoDetectView() {
  const {
    state,
    updateAutoDetectSettings,
    toggleAutoDetectSource,
    setMerchantCategoryRule,
    deleteMerchantCategoryRule,
    simulateIncomingNotification,
    approveDetectedLog,
    ignoreDetectedLog,
    clearResolvedDetectedLogs,
    notify,
  } = useFinance();

  const { autoDetect } = state;

  const [customSource, setCustomSource] = useState<NotificationSourceId>('BCA');
  const [customText, setCustomText] = useState('');

  // Modal edit cepat sebelum menyetujui item antrean review
  const [editingLog, setEditingLog] = useState<DetectedNotificationLog | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editWorkspace, setEditWorkspace] = useState<Workspace>('pribadi');
  const [editWalletId, setEditWalletId] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editProjectId, setEditProjectId] = useState('');
  const [rememberMerchantRule, setRememberMerchantRule] = useState(true);

  // Status bridge native (hanya aktif saat dibungkus APK/Capacitor)
  const nativeMode = useMemo(() => isNativePlatform(), []);
  const [nativePerm, setNativePerm] = useState<NotifPermissionStatus | null>(null);

  useEffect(() => {
    if (!nativeMode) return;
    const bridge = getNativeNotifBridge();
    if (!bridge) {
      setNativePerm({ granted: false, restrictedSettingsLikely: true, batteryUnrestricted: false });
      return;
    }
    let active = true;
    const refreshPerm = () => {
      bridge
        .checkPermission()
        .then((status) => {
          if (active) setNativePerm(status);
        })
        .catch(() => {
          if (active) setNativePerm({ granted: false, restrictedSettingsLikely: true });
        });
    };

    refreshPerm();
    const onFocus = () => refreshPerm();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshPerm();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [nativeMode]);

  const handleNativeAction = async (
    action: 'permission' | 'app_details' | 'battery' | 'post_notif',
  ) => {
    const bridge = getNativeNotifBridge();
    if (!bridge) {
      notify('Plugin native NotifListener belum tersedia di build APK ini.', 'info');
      return;
    }
    try {
      if (action === 'post_notif' && bridge.requestPostNotifications) {
        const res = await bridge.requestPostNotifications();
        setNativePerm((prev) => ({
          granted: prev?.granted ?? false,
          batteryUnrestricted: prev?.batteryUnrestricted,
          restrictedSettingsLikely: prev?.restrictedSettingsLikely,
          postNotifGranted: res.granted,
        }));
        notify(
          res.granted
            ? 'Izin notifikasi balasan Android diaktifkan!'
            : 'Izin notifikasi ditolak. Aktifkan manual di Info Aplikasi.',
          res.granted ? 'success' : 'info',
        );
        return;
      }
      if (action === 'app_details') {
        await (bridge.openAppDetailsSettings?.() ?? bridge.openPermissionSettings());
      } else if (action === 'battery') {
        await (bridge.openBatteryOptimizationSettings?.() ?? bridge.openPermissionSettings());
      } else {
        await bridge.openPermissionSettings();
      }
      const updated = await bridge.checkPermission().catch(() => null);
      if (updated) setNativePerm(updated);
    } catch {
      notify('Tidak dapat membuka pengaturan sistem Android secara otomatis.', 'error');
    }
  };

  const pendingLogs = useMemo(
    () => autoDetect.logs.filter((l) => l.status === 'menunggu'),
    [autoDetect.logs],
  );

  const openEditModal = (log: DetectedNotificationLog) => {
    setEditingLog(log);
    setEditAmount(formatNumberInput(log.parsed.amount));
    setEditNote(log.parsed.note);
    setEditWorkspace(log.parsed.suggestedWorkspace);
    setEditWalletId(log.parsed.suggestedWalletId ?? state.wallets[0]?.id ?? '');
    setEditCategoryId(log.parsed.suggestedCategoryId ?? '');
    setEditProjectId(log.parsed.suggestedProjectId ?? '');
    setRememberMerchantRule(Boolean(log.parsed.merchant && log.parsed.merchant !== 'Transaksi Notifikasi'));
  };

  const handleConfirmEditApprove = () => {
    if (!editingLog) return;
    if (
      rememberMerchantRule &&
      editCategoryId &&
      editingLog.parsed.merchant &&
      editingLog.parsed.merchant !== 'Transaksi Notifikasi'
    ) {
      setMerchantCategoryRule(editingLog.parsed.merchant, editCategoryId);
    }
    approveDetectedLog(editingLog.id, {
      amount: Math.max(1, parseRupiahInput(editAmount)),
      note: editNote.trim() || editingLog.parsed.note,
      workspace: editWorkspace,
      walletId: editWalletId || state.wallets[0]?.id,
      categoryId: editCategoryId || undefined,
      projectId: editWorkspace === 'pekerjaan' ? editProjectId || undefined : undefined,
    });
    setEditingLog(null);
  };

  const handleRunCustomSimulation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customText.trim()) return;
    simulateIncomingNotification({
      sourceHint: customSource,
      text: customText.trim(),
    });
    setCustomText('');
  };

  const editCategories = useMemo(
    () =>
      editingLog
        ? state.categories.filter(
            (c) => c.workspace === editWorkspace && c.type === editingLog.parsed.type,
          )
        : [],
    [state.categories, editWorkspace, editingLog],
  );

  return (
    <div className="space-y-6">
      {/* Hero Banner & Onboarding 3 Langkah */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-emerald-950 p-6 text-white shadow-lg shadow-slate-900/15 dark:from-indigo-950 dark:via-slate-900 dark:to-emerald-950 sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-12 -left-12 h-48 w-48 rounded-full bg-indigo-400/25 blur-3xl" />

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold backdrop-blur-xs">
                <span
                  className={`h-2 w-2 rounded-full ${
                    autoDetect.enabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'
                  }`}
                />
                <span>
                  {autoDetect.enabled
                    ? nativeMode
                      ? 'Mode Native Real-Time Aktif'
                      : 'Aktif Mendengarkan (Simulasi)'
                    : 'Deteksi Dijeda'}
                </span>
              </div>
              {!nativeMode && (
                <span className="rounded-full border border-amber-300/40 bg-amber-500/20 px-3 py-1 text-[11px] font-semibold text-amber-200">
                  Mode Web (Simulasi)
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
              Deteksi Otomatis dari Notifikasi Bank &amp; E-Wallet
            </h2>
            <p className="mt-1.5 text-sm text-slate-200/90">
              Setiap notifikasi pembayaran masuk/keluar langsung dibaca otomatis, dicocokkan ke
              dompet dan workspace (Pribadi/Pekerjaan), lalu siap dicatat tanpa ketik manual.
            </p>
            {!nativeMode && (
              <a
                href="https://github.com/estuputera/rutinkas/releases/tag/apk-latest"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm transition-colors hover:bg-emerald-400"
              >
                <BellRing className="h-3.5 w-3.5" />
                <span>Pasang APK Android untuk Deteksi Otomatis Asli</span>
              </a>
            )}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 backdrop-blur-xs">
            <span className="text-xs font-semibold text-white">
              {autoDetect.enabled ? 'Aktif' : 'Nonaktif'}
            </span>
            <span className="relative inline-flex h-6 w-11 shrink-0 items-center">
              <input
                type="checkbox"
                checked={autoDetect.enabled}
                onChange={(e) => updateAutoDetectSettings({ enabled: e.target.checked })}
                className="peer sr-only"
              />
              <span className="h-6 w-11 rounded-full bg-white/25 transition-colors peer-checked:bg-emerald-500" />
              <span className="absolute left-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
            </span>
          </label>
        </div>

        {/* 3-Step Onboarding Strip */}
        <div className="relative mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            {
              no: '1',
              title: 'Aktifkan Izin Notifikasi',
              desc: 'Toggle izin baca notifikasi bank & e-wallet favoritmu.',
              icon: BellRing,
            },
            {
              no: '2',
              title: 'Transaksi Terdeteksi Otomatis',
              desc: autoDetect.enabled
                ? 'Status: Aktif Mendengarkan di perangkat ini.'
                : 'Aktifkan saklar utama untuk mulai memantau.',
              icon: Radar,
            },
            {
              no: '3',
              title: 'Langsung Tercatat Rapi',
              desc: 'Masuk antrean review atau langsung update saldo.',
              icon: CheckCircle2,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.no}
                className="flex items-start gap-3 rounded-2xl border border-white/12 bg-white/8 p-3.5 backdrop-blur-xs"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-emerald-300">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">
                    {item.no}. {item.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Status Izin Native Aktif */}
      {nativeMode && nativePerm?.granted && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-emerald-300/80 bg-emerald-50/85 p-5 dark:border-emerald-800/70 dark:bg-emerald-950/30">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                Izin Akses Notifikasi Android Aktif
              </h3>
              <p className="mt-0.5 text-xs text-emerald-800/90 dark:text-emerald-200/90">
                {nativePerm.batteryUnrestricted
                  ? 'Layanan pendengar notifikasi bank & baterai Tanpa Batas sudah aktif sepenuhnya.'
                  : 'Akses notifikasi sudah aktif. Disarankan setel baterai ke Tanpa Batas (Unrestricted) agar tidak dihentikan sistem.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!nativePerm.postNotifGranted && (
              <button
                type="button"
                onClick={() => void handleNativeAction('post_notif')}
                className="rounded-xl border border-emerald-400 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
              >
                Izinkan Notifikasi Balasan
              </button>
            )}
            {!nativePerm.batteryUnrestricted && (
              <button
                type="button"
                onClick={() => void handleNativeAction('battery')}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Atur Baterai Unrestricted
              </button>
            )}
          </div>
        </section>
      )}

      {/* Panduan 2 Langkah Android 13+ (Hanya tampil di mode native saat izin belum aktif) */}
      {nativeMode && nativePerm && !nativePerm.granted && (
        <section className="rounded-3xl border border-amber-300/80 bg-amber-50/85 p-5 dark:border-amber-800/70 dark:bg-amber-950/30 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                Panduan Izin Android 13+ (Mode Native)
              </h3>
              <p className="mt-0.5 text-xs text-amber-800/90 dark:text-amber-200/90">
                Agar SakuHarian dapat membaca notifikasi transaksi secara otomatis tanpa terhenti oleh sistem Android:
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-white p-4 dark:border-amber-900/60 dark:bg-slate-900/80">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  1. Izinkan Pengaturan Terbatas (Allow Restricted Settings)
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                  Buka Info Aplikasi → ketuk ikon titik tiga (⋮) di kanan atas → pilih <strong>Allow restricted settings</strong>, lalu aktifkan Akses Notifikasi.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleNativeAction('app_details')}
                  className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                >
                  Buka Info Aplikasi
                </button>
                <button
                  type="button"
                  onClick={() => void handleNativeAction('permission')}
                  className="rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700"
                >
                  Buka Akses Notifikasi
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-white p-4 dark:border-amber-900/60 dark:bg-slate-900/80">
              <div>
                <div className="flex items-center gap-1.5">
                  <BatteryCharging className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    2. Setel Baterai ke Tanpa Batas (Unrestricted)
                  </p>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                  Matikan optimasi baterai agar layanan pendengar notifikasi tidak dimatikan di latar belakang oleh Android.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleNativeAction('battery')}
                className="self-start rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
              >
                Atur Baterai Unrestricted
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-white/80 px-4 py-3 text-[11px] text-slate-700 dark:border-amber-900/50 dark:bg-slate-900/60 dark:text-slate-300">
            <span>
              <strong>Tips Xiaomi / Oppo / Vivo / Samsung:</strong> Aktifkan <em>Autostart / Mulai Otomatis</em> &amp; kunci aplikasi di Recent Apps agar pembaca notifikasi tidak dimatikan.
            </span>
            {nativePerm.postNotifGranted === false && (
              <button
                type="button"
                onClick={() => void handleNativeAction('post_notif')}
                className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
              >
                Minta Izin Notifikasi (Android 13+)
              </button>
            )}
          </div>
        </section>
      )}

      {/* 4-Step Animated Interactive Demo (dilipat saat mode Native APK) */}
      {nativeMode ? (
        <details className="bento-card overflow-hidden p-4 sm:p-5">
          <summary className="cursor-pointer text-sm font-bold text-slate-900 dark:text-white">
            Uji Coba Manual &amp; Demo Alur 4 Langkah
          </summary>
          <div className="mt-4">
            <AutoDetectFlowDemo />
          </div>
        </details>
      ) : (
        <AutoDetectFlowDemo />
      )}

      {/* Konfigurasi Mode, Daftar Sumber & Catatan Privasi */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="bento-card space-y-5 p-5 sm:p-6 lg:col-span-7">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Mode Pencatatan Notifikasi
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Pilih apakah transaksi hasil deteksi ditinjau dulu atau langsung tersimpan.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => updateAutoDetectSettings({ mode: 'tanya_dulu' })}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  autoDetect.mode === 'tanya_dulu'
                    ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30 dark:bg-indigo-950/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Tanya Dulu (Antrean Review)
                  </span>
                  <Clock className="h-4 w-4 text-indigo-500" />
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Aman &amp; terkontrol. Anda bisa cek atau ubah kategori sebelum disimpan.
                </p>
              </button>

              <button
                type="button"
                onClick={() => updateAutoDetectSettings({ mode: 'otomatis' })}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  autoDetect.mode === 'otomatis'
                    ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30 dark:bg-emerald-950/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Simpan Otomatis
                  </span>
                  <Zap className="h-4 w-4 text-emerald-500" />
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Langsung masuk riwayat transaksi &amp; potong saldo dompet seketika.
                </p>
              </button>
            </div>
          </div>

          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Sumber Aplikasi Dipantau ({autoDetect.enabledSources.length}/
                {NOTIFICATION_SOURCES.length})
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {NOTIFICATION_SOURCES.map((src) => {
                const enabled = autoDetect.enabledSources.includes(src.id);
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => toggleAutoDetectSource(src.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                      enabled
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: enabled ? '#10b981' : '#94a3b8' }}
                    />
                    <span>{src.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exact Privacy Note */}
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/60 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="space-y-1">
              <p className="text-xs leading-relaxed text-emerald-900 dark:text-emerald-200">
                Fitur ini hanya membaca teks notifikasi transaksi di perangkat Anda. Data tidak
                dibagikan dan tidak digunakan untuk mengakses rekening bank Anda.
              </p>
              <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                Arsitektur parser siap dihubungkan ke layanan Android{' '}
                <code className="font-mono">NotificationListenerService</code>.
              </p>
            </div>
          </div>
        </div>

        {/* Real-Time Notification Simulator Panel */}
        <div className="bento-card flex flex-col justify-between gap-4 p-5 sm:p-6 lg:col-span-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Uji Coba Deteksi Notifikasi
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Klik contoh notifikasi atau ketik teks sendiri untuk melihat banner notifikasi
              masuk &amp; parsing otomatis secara real-time.
            </p>

            <div className="mt-3.5 grid grid-cols-1 gap-2">
              {PRESET_NOTIFICATIONS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    simulateIncomingNotification({
                      sourceHint: preset.source,
                      text: preset.text,
                    })
                  }
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-left text-xs transition-all hover:border-indigo-300 hover:bg-indigo-50/70 active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/40"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white">{preset.hintLabel}</p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {preset.text}
                    </p>
                  </div>
                  <Send className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleRunCustomSimulation} className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Kirim Teks Notifikasi Kustom
            </label>
            <div className="flex gap-2">
              <select
                value={customSource}
                onChange={(e) => setCustomSource(e.target.value as NotificationSourceId)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {NOTIFICATION_SOURCES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <input
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Mis: Pembayaran Rp45.000 di Warteg"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>Simulasikan Notifikasi Masuk</span>
            </button>
          </form>
        </div>
      </section>

      {/* Aturan Auto-Kategori per Merchant */}
      {Object.keys(autoDetect.merchantCategoryRules ?? {}).length > 0 && (
        <section className="bento-card p-5 sm:p-6">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Aturan Auto-Kategori Merchant ({Object.keys(autoDetect.merchantCategoryRules ?? {}).length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Notifikasi dari merchant berikut akan otomatis memakai kategori pilihanmu.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.entries(autoDetect.merchantCategoryRules ?? {}).map(([merchant, catId]) => {
              const catName = state.categories.find((c) => c.id === catId)?.name ?? 'Kategori';
              return (
                <span
                  key={merchant}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200"
                >
                  <span className="capitalize font-semibold">{merchant}</span>
                  <span>→ {catName}</span>
                  <button
                    type="button"
                    onClick={() => deleteMerchantCategoryRule(merchant)}
                    className="ml-1 rounded p-0.5 text-indigo-500 hover:bg-indigo-200/60 dark:hover:bg-indigo-900"
                    aria-label={`Hapus aturan ${merchant}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              );
            })}
          </div>
        </section>
      )}

      {/* Antrean Review (Pending Items) */}
      <section className="bento-card p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Antrean Review ({pendingLogs.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Transaksi terdeteksi yang menunggu konfirmasi Anda sebelum masuk saldo.
            </p>
          </div>
        </div>

        {pendingLogs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Antrean bersih! Coba klik tombol di panel Uji Coba untuk mensimulasikan notifikasi baru.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <AnimatePresence initial={false}>
              {pendingLogs.map((log) => {
                const isIncome = log.parsed.type === 'pemasukan';
                return (
                  <motion.div
                    key={log.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 dark:border-amber-900/60 dark:bg-amber-950/20"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white dark:bg-indigo-600">
                          {log.parsed.source}
                        </span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {log.parsed.merchant}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          · {log.parsed.suggestedCategoryName} ·{' '}
                          {log.parsed.suggestedWorkspace === 'pekerjaan' ? 'Pekerjaan' : 'Pribadi'}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {log.rawText}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono text-sm font-bold tabular-nums ${
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {formatRupiah(log.parsed.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => approveDetectedLog(log.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Setujui</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(log)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => ignoreDetectedLog(log.id)}
                        className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                        aria-label="Abaikan notifikasi"
                      >
                        <XCircle className="h-4 w-4" />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* Log Notifikasi Terakhir Terdeteksi */}
      <section className="bento-card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Notifikasi Terakhir Terdeteksi ({autoDetect.logs.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Riwayat teks asli notifikasi, hasil baca otomatis, dan status pencatatannya.
            </p>
          </div>
          {autoDetect.logs.some((l) => l.status !== 'menunggu') && (
            <button
              type="button"
              onClick={clearResolvedDetectedLogs}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Bersihkan Log Selesai</span>
            </button>
          )}
        </div>

        {autoDetect.logs.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            Belum ada log notifikasi terdeteksi.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {autoDetect.logs.slice(0, 12).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-slate-400">{log.timeLabel}</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {log.parsed.source}
                    </span>
                    <span className="truncate text-slate-500 dark:text-slate-400">
                      {log.rawText}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Hasil baca: {log.parsed.merchant} ·{' '}
                    <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                      {formatRupiah(log.parsed.amount)}
                    </span>{' '}
                    · {log.parsed.suggestedCategoryName}
                  </p>
                </div>

                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    log.status === 'tercatat'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : log.status === 'menunggu'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {log.status === 'tercatat'
                    ? 'Tercatat'
                    : log.status === 'menunggu'
                      ? 'Menunggu'
                      : 'Diabaikan'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal Edit Cepat sebelum Setujui */}
      <AnimatePresence>
        {editingLog && (
          <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/55 backdrop-blur-xs sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-slate-200 bg-white p-6 pb-safe-lg shadow-2xl dark:border-slate-800 dark:bg-[#0b1120] sm:rounded-3xl sm:pb-6"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Ubah Sebelum Simpan
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingLog(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Nominal (Rp)
                  </label>
                  <input
                    inputMode="numeric"
                    value={editAmount}
                    onChange={(e) => setEditAmount(formatNumberInput(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Keterangan / Catatan
                  </label>
                  <input
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Workspace
                    </label>
                    <select
                      value={editWorkspace}
                      onChange={(e) => {
                        const nextWs = e.target.value as Workspace;
                        setEditWorkspace(nextWs);
                        if (editingLog) {
                          const firstCat = state.categories.find(
                            (c) => c.workspace === nextWs && c.type === editingLog.parsed.type,
                          );
                          setEditCategoryId(firstCat?.id ?? '');
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="pribadi">Pribadi</option>
                      <option value="pekerjaan">Pekerjaan</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Dompet
                    </label>
                    <select
                      value={editWalletId}
                      onChange={(e) => setEditWalletId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      {state.wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Kategori
                  </label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">Otomatis</option>
                    {editCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                {editWorkspace === 'pekerjaan' && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Tag Proyek (Opsional)
                    </label>
                    <select
                      value={editProjectId}
                      onChange={(e) => setEditProjectId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="">Tanpa proyek</option>
                      {state.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {editCategoryId && editingLog.parsed.merchant !== 'Transaksi Notifikasi' && (
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-3 py-2 text-xs text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
                    <input
                      type="checkbox"
                      checked={rememberMerchantRule}
                      onChange={(e) => setRememberMerchantRule(e.target.checked)}
                      className="h-4 w-4 rounded border-indigo-300 text-indigo-600"
                    />
                    <span>
                      Selalu kategorikan <strong>{editingLog.parsed.merchant}</strong> ke{' '}
                      <strong>
                        {state.categories.find((c) => c.id === editCategoryId)?.name ?? 'kategori ini'}
                      </strong>
                    </span>
                  </label>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingLog(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmEditApprove}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    Setujui &amp; Simpan
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
