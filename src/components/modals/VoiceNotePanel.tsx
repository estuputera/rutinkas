import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Square,
  Sparkles,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { getCardSkinById, getDefaultSkinForWallet } from '../../data/cardSkins.ts';
import {
  formatNumberInput,
  formatRupiah,
  getTodayISO,
  parseRupiahInput,
} from '../../lib/format.ts';
import {
  VOICE_EXAMPLES,
  parseVoiceTranscript,
} from '../../lib/voiceParser.ts';
import type { Workspace } from '../../types/finance.ts';
import { BankCardVisual } from '../ui/BankCardVisual.tsx';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function formatTimer(seconds: number): string {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function VoiceNotePanel({ onSaved }: { onSaved: () => void }) {
  const { state, addTransaction, updateSettings, notify } = useFinance();

  const [status, setStatus] = useState<'idle' | 'recording' | 'paused' | 'done'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [speechSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [fallbackText, setFallbackText] = useState('');
  const [micNotice, setMicNotice] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  // Override fields untuk edit cepat
  const [editAmount, setEditAmount] = useState('');
  const [editType, setEditType] = useState<'pemasukan' | 'pengeluaran'>('pengeluaran');
  const [editWorkspace, setEditWorkspace] = useState<Workspace>('pribadi');
  const [editWalletId, setEditWalletId] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editDate, setEditDate] = useState(getTodayISO());

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<number | null>(null);
  const simTyperRef = useRef<number | null>(null);
  const finalTextRef = useRef('');
  const autoSaveTriggeredRef = useRef(false);
  const handleSaveRef = useRef<(useParsedDirectly?: boolean) => void>(() => {});

  const autoSaveVoice = Boolean(state.settings.autoSaveVoice);

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (simTyperRef.current !== null) {
      window.clearInterval(simTyperRef.current);
      simTyperRef.current = null;
    }
  };

  const stopRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopTimer();
      stopRecognition();
    };
  }, []);

  const parsed = useMemo(
    () =>
      parseVoiceTranscript(
        transcript,
        state.wallets,
        state.categories,
        state.projects,
      ),
    [transcript, state.wallets, state.categories, state.projects],
  );

  // Sinkronkan field edit saat transkripsi baru terbaca
  useEffect(() => {
    if (!transcript.trim()) return;
    setEditAmount(parsed.amount > 0 ? formatNumberInput(parsed.amount) : '');
    setEditType(parsed.type);
    setEditWorkspace(parsed.workspace);
    setEditWalletId(parsed.walletId ?? state.wallets[0]?.id ?? '');
    setEditCategoryId(parsed.categoryId ?? '');
    setEditNote(parsed.note);
    setEditDate(parsed.date);
  }, [parsed, transcript, state.wallets]);

  const startTimer = () => {
    stopTimer();
    timerRef.current = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
  };

  const startListening = () => {
    setMicNotice('');
    autoSaveTriggeredRef.current = false;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicNotice(
        'Browser ini belum mendukung rekaman suara otomatis. Gunakan tombol "Coba Contoh VN" di bawah untuk langsung mencoba.',
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = 'id-ID';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = event.results[i][0]?.transcript ?? '';
          if (event.results[i].isFinal) {
            finalTextRef.current = `${finalTextRef.current} ${piece}`.trim();
          } else {
            interim += piece;
          }
        }
        setTranscript(`${finalTextRef.current} ${interim}`.trim());
      };

      rec.onerror = (event: { error: string }) => {
        stopTimer();
        setStatus('idle');
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMicNotice(
            'Izin mikrofon ditolak. Aktifkan izin di browser atau tekan "Coba Contoh VN" di bawah.',
          );
        } else {
          setMicNotice(
            'Tidak bisa menangkap suara saat ini. Coba ulangi atau pilih salah satu contoh VN.',
          );
        }
      };

      rec.onend = () => {
        stopTimer();
        setStatus((curr) => (curr === 'recording' ? 'done' : curr));
      };

      recognitionRef.current = rec;
      rec.start();
      setStatus('recording');
      startTimer();
    } catch {
      setMicNotice(
        'Mikrofon tidak tersedia di perangkat ini. Gunakan "Coba Contoh VN" di bawah.',
      );
    }
  };

  const handleTogglePause = () => {
    if (status === 'recording') {
      stopRecognition();
      stopTimer();
      setStatus('paused');
    } else if (status === 'paused') {
      startListening();
    }
  };

  const handleStop = () => {
    stopRecognition();
    stopTimer();
    setStatus('done');
  };

  const handleReset = () => {
    stopRecognition();
    stopTimer();
    finalTextRef.current = '';
    autoSaveTriggeredRef.current = false;
    setTranscript('');
    setSeconds(0);
    setStatus('idle');
    setIsEditing(false);
    setMicNotice('');
  };

  const runSimulatedVoicePreset = (text: string) => {
    stopRecognition();
    stopTimer();
    setMicNotice('');
    setIsEditing(false);
    autoSaveTriggeredRef.current = false;
    finalTextRef.current = '';
    setTranscript('');
    setSeconds(0);
    setStatus('recording');
    startTimer();

    const words = text.split(' ');
    let idx = 0;
    simTyperRef.current = window.setInterval(() => {
      idx += 1;
      const chunk = words.slice(0, idx).join(' ');
      setTranscript(chunk);
      if (idx >= words.length) {
        if (simTyperRef.current !== null) {
          window.clearInterval(simTyperRef.current);
          simTyperRef.current = null;
        }
        finalTextRef.current = text;
        stopTimer();
        setStatus('done');
      }
    }, 150);
  };

  const handleSave = (useParsedDirectly = false) => {
    const finalAmount = useParsedDirectly ? parsed.amount : parseRupiahInput(editAmount);
    const finalWalletId = useParsedDirectly ? parsed.walletId : editWalletId;
    const finalType = useParsedDirectly ? parsed.type : editType;
    const finalWorkspace = useParsedDirectly ? parsed.workspace : editWorkspace;
    const finalCategoryId = useParsedDirectly ? parsed.categoryId : editCategoryId;
    const finalNote = (useParsedDirectly ? parsed.note : editNote).trim() || 'Transaksi Voice Note';
    const finalDate = useParsedDirectly ? parsed.date : editDate;

    if (finalAmount <= 0) {
      notify('Sebutkan atau isi nominal transaksi terlebih dahulu.', 'error');
      return;
    }
    if (!finalWalletId) {
      notify('Pilih dompet terlebih dahulu.', 'error');
      return;
    }

    addTransaction({
      date: finalDate,
      amount: finalAmount,
      type: finalType,
      workspace: finalWorkspace,
      walletId: finalWalletId,
      categoryId: finalCategoryId || undefined,
      projectId: finalWorkspace === 'pekerjaan' ? parsed.projectId : undefined,
      note: finalNote,
      source: 'voice_note',
    });

    notify(
      `Voice Note tersimpan! ${finalType === 'pemasukan' ? '+' : '-'}${formatRupiah(finalAmount)}`,
      'reward',
    );
    onSaved();
  };

  useEffect(() => {
    handleSaveRef.current = handleSave;
  });

  // Simpan Otomatis ketika selesai merekam & toggle aktif
  useEffect(() => {
    if (
      status !== 'done' ||
      !autoSaveVoice ||
      !transcript.trim() ||
      parsed.amount <= 0 ||
      !parsed.walletId ||
      autoSaveTriggeredRef.current
    ) {
      return;
    }
    autoSaveTriggeredRef.current = true;
    const t = window.setTimeout(() => {
      handleSaveRef.current(true);
    }, 650);
    return () => window.clearTimeout(t);
  }, [status, autoSaveVoice, transcript, parsed.amount, parsed.walletId]);

  const activeWallet = state.wallets.find((w) => w.id === (editWalletId || parsed.walletId));
  const walletSkin = activeWallet
    ? getCardSkinById(activeWallet.cardSkinId) ??
      getDefaultSkinForWallet(
        activeWallet.name,
        activeWallet.kind,
        activeWallet.workspace,
        activeWallet.accountHint,
      )
    : undefined;

  const eligibleCategories = state.categories.filter(
    (c) => c.workspace === editWorkspace && c.type === editType,
  );

  useEffect(() => {
    if (!transcript.trim()) return;
    if (!eligibleCategories.some((c) => c.id === editCategoryId)) {
      setEditCategoryId(eligibleCategories[0]?.id ?? '');
    }
  }, [eligibleCategories, editCategoryId, transcript]);

  const WAVE_HEIGHTS = [16, 28, 42, 24, 48, 32, 20, 40, 26, 18, 36, 22];

  return (
    <div className="space-y-4">
      {/* Top toggle Simpan Otomatis */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
            Simpan Otomatis setelah rekam
          </p>
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            Bahasa pengenalan suara: Indonesia (<span className="font-mono">id-ID</span>)
          </p>
        </div>
        <label className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center">
          <input
            type="checkbox"
            checked={autoSaveVoice}
            onChange={(e) => updateSettings({ autoSaveVoice: e.target.checked })}
            className="peer sr-only"
          />
          <span className="h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-emerald-600 dark:bg-slate-700" />
          <span className="absolute left-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
        </label>
      </div>

      {/* Recorder Center Stage */}
      <div className="relative overflow-hidden rounded-3xl border border-indigo-200/70 bg-gradient-to-br from-indigo-50/70 via-white to-emerald-50/60 p-5 text-center dark:border-indigo-900/60 dark:from-indigo-950/35 dark:via-slate-900/80 dark:to-emerald-950/25">
        {/* Waveform / Equalizer */}
        <div className="mb-3 flex h-12 items-center justify-center gap-1" aria-hidden="true">
          {WAVE_HEIGHTS.map((h, i) => (
            <motion.span
              key={i}
              animate={
                status === 'recording'
                  ? {
                      scaleY: [0.3, 1, 0.45, 0.85, 0.3],
                      opacity: [0.55, 1, 0.7, 0.95, 0.55],
                    }
                  : { scaleY: 0.22, opacity: 0.35 }
              }
              transition={
                status === 'recording'
                  ? {
                      repeat: Infinity,
                      duration: 0.7 + (i % 4) * 0.16,
                      delay: i * 0.04,
                      ease: 'easeInOut',
                    }
                  : { duration: 0.25 }
              }
              style={{ height: `${h}px`, transformOrigin: 'center' }}
              className={`w-1.5 rounded-full ${
                status === 'recording'
                  ? 'bg-gradient-to-t from-indigo-600 via-emerald-500 to-teal-400'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            />
          ))}
        </div>

        {/* Big Mic Button with Pulse Ring */}
        <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
          <AnimatePresence>
            {status === 'recording' && (
              <>
                <motion.span
                  initial={{ scale: 0.9, opacity: 0.65 }}
                  animate={{ scale: 1.55, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ repeat: Infinity, duration: 1.4, ease: 'easeOut' }}
                  className="absolute inset-0 rounded-full bg-rose-500/40"
                />
                <motion.span
                  initial={{ scale: 0.9, opacity: 0.5 }}
                  animate={{ scale: 1.32, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ repeat: Infinity, duration: 1.4, delay: 0.35, ease: 'easeOut' }}
                  className="absolute inset-0 rounded-full bg-indigo-500/35"
                />
              </>
            )}
          </AnimatePresence>

          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.93 }}
            onClick={
              status === 'recording'
                ? handleStop
                : status === 'paused'
                  ? handleTogglePause
                  : startListening
            }
            aria-label={status === 'recording' ? 'Berhenti merekam' : 'Mulai rekam suara'}
            className={`relative z-10 flex h-18 w-18 items-center justify-center rounded-full text-white shadow-xl transition-colors ${
              status === 'recording'
                ? 'bg-gradient-to-br from-rose-500 to-red-600 shadow-rose-500/30'
                : 'bg-gradient-to-br from-indigo-600 to-emerald-600 shadow-indigo-500/30'
            }`}
          >
            {status === 'recording' ? (
              <Square className="h-6 w-6 fill-white" />
            ) : speechSupported ? (
              <Mic className="h-7 w-7" />
            ) : (
              <MicOff className="h-7 w-7" />
            )}
          </motion.button>
        </div>

        {/* Timer & Control Row */}
        <p className="mt-3 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
          {formatTimer(seconds)}
        </p>
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {status === 'recording'
            ? 'Mendengarkan... tekan berhenti jika selesai'
            : status === 'paused'
              ? 'Rekaman dijeda'
              : status === 'done'
                ? 'Transkripsi selesai — periksa hasil di bawah'
                : 'Tekan mikrofon untuk mulai bicara'}
        </p>

        {(status === 'recording' || status === 'paused' || transcript) && (
          <div className="mt-3 flex items-center justify-center gap-2">
            {(status === 'recording' || status === 'paused') && (
              <button
                type="button"
                onClick={handleTogglePause}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {status === 'recording' ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Jeda</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Lanjut</span>
                  </>
                )}
              </button>
            )}
            {status === 'recording' && (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                <Square className="h-3 w-3 fill-white" />
                <span>Berhenti</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Ulangi</span>
            </button>
          </div>
        )}

        {micNotice && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
            {micNotice}
          </p>
        )}

        {/* Live Transcript Bubble */}
        {transcript && (
          <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-2.5 text-left dark:border-slate-700 dark:bg-slate-900/90">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Teks Suara Terbaca
            </p>
            <p className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-white">
              “{transcript}”
            </p>
          </div>
        )}
      </div>

      {/* Mode Fallback Teks Cepat saat Web Speech API tidak didukung */}
      {!speechSupported && (
        <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50/75 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/30">
          <p className="text-[11px] font-medium leading-relaxed text-amber-900 dark:text-amber-200">
            Browser atau WebView ini belum mendukung pengenalan suara otomatis. Ketik kalimat transaksi di bawah atau pilih contoh 1-klik:
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={fallbackText}
              onChange={(e) => setFallbackText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && fallbackText.trim()) {
                  e.preventDefault();
                  const clean = fallbackText.trim();
                  finalTextRef.current = clean;
                  setTranscript(clean);
                  setStatus('done');
                  setMicNotice('');
                }
              }}
              placeholder='Contoh: "beli kopi 25rb gopay"'
              className="min-w-0 flex-1 rounded-xl border border-amber-300/80 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-amber-800 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => {
                const clean = fallbackText.trim();
                if (!clean) return;
                finalTextRef.current = clean;
                setTranscript(clean);
                setStatus('done');
                setMicNotice('');
              }}
              className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Proses
            </button>
          </div>
        </div>
      )}

      {/* Mode Fallback / Contoh Panduan Ucap ("Coba Contoh VN") */}
      <div>
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
          <span>Coba Contoh VN (1-Klik)</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {VOICE_EXAMPLES.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => runSimulatedVoicePreset(ex.text)}
              className="rounded-2xl border border-slate-200/80 bg-white p-2.5 text-left transition-all hover:border-indigo-300 hover:bg-indigo-50/50 active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
            >
              <p className="text-xs font-semibold leading-snug text-slate-800 dark:text-slate-100">
                “{ex.text}”
              </p>
              <span className="mt-1 inline-block text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                {ex.tag} →
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Hasil Deteksi + Checkmarks + Wallet Card Skin */}
      <AnimatePresence>
        {transcript.trim() && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="space-y-3 rounded-3xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/70 dark:bg-emerald-950/25"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Check className="h-3.5 w-3.5" />
                </span>
                <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  Hasil Deteksi Voice Note
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing((v) => !v)}
                className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                {isEditing ? 'Selesai Edit' : 'Edit Cepat'}
              </button>
            </div>

            {!isEditing ? (
              <div className="space-y-2.5">
                {/* Matched Wallet Card Skin Preview */}
                {walletSkin && activeWallet && (
                  <div className="flex items-center gap-3 rounded-2xl border border-white/80 bg-white/90 p-2.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
                    <div className="w-22 shrink-0">
                      <BankCardVisual
                        skin={walletSkin}
                        last4={activeWallet.cardLast4 ?? walletSkin.defaultLast4}
                        compact
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                        Dompet Terdeteksi
                      </p>
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {activeWallet.name}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {walletSkin.bank} •••{activeWallet.cardLast4 ?? walletSkin.defaultLast4}
                      </p>
                    </div>
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white"
                    >
                      <Check className="h-3 w-3" />
                    </motion.span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      label: `NOMINAL (${editType.toUpperCase()})`,
                      value: parseRupiahInput(editAmount) > 0 ? formatRupiah(parseRupiahInput(editAmount)) : 'Belum terbaca',
                      ok: parseRupiahInput(editAmount) > 0,
                      mono: true,
                    },
                    {
                      label: 'WORKSPACE',
                      value: editWorkspace === 'pekerjaan' ? 'Pekerjaan' : 'Pribadi',
                      ok: true,
                      mono: false,
                    },
                    {
                      label: 'KATEGORI',
                      value:
                        state.categories.find((c) => c.id === editCategoryId)?.name ??
                        parsed.categoryName,
                      ok: true,
                      mono: false,
                    },
                    {
                      label: 'TANGGAL',
                      value: parsed.isYesterday ? `Kemarin (${editDate})` : editDate,
                      ok: true,
                      mono: true,
                    },
                  ].map((item, idx) => (
                    <motion.div
                      key={item.label}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.06 }}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 shadow-xs dark:bg-slate-900"
                    >
                      <div className="min-w-0">
                        <p className="text-[9px] font-bold uppercase text-slate-400">
                          {item.label}
                        </p>
                        <p
                          className={`truncate text-xs font-bold ${
                            item.mono ? 'font-mono tabular-nums' : ''
                          } ${
                            item.ok
                              ? 'text-slate-900 dark:text-white'
                              : 'text-rose-500'
                          }`}
                        >
                          {item.value}
                        </p>
                      </div>
                      {item.ok && (
                        <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </motion.div>
                  ))}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 shadow-xs dark:bg-slate-900">
                  <div className="min-w-0">
                    <p className="text-[9px] font-bold uppercase text-slate-400">KETERANGAN</p>
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                      {editNote}
                    </p>
                  </div>
                  <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                    <Check className="h-3 w-3" />
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 rounded-2xl bg-white p-3.5 dark:bg-slate-900">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Tipe
                    </label>
                    <select
                      value={editType}
                      onChange={(e) => setEditType(e.target.value as 'pemasukan' | 'pengeluaran')}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="pengeluaran">Pengeluaran</option>
                      <option value="pemasukan">Pemasukan</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Nominal (Rp)
                    </label>
                    <input
                      inputMode="numeric"
                      value={editAmount}
                      onChange={(e) => setEditAmount(formatNumberInput(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Workspace
                    </label>
                    <select
                      value={editWorkspace}
                      onChange={(e) => setEditWorkspace(e.target.value as Workspace)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="pribadi">Pribadi</option>
                      <option value="pekerjaan">Pekerjaan</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Dompet
                    </label>
                    <select
                      value={editWalletId}
                      onChange={(e) => setEditWalletId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {state.wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Kategori
                    </label>
                    <select
                      value={editCategoryId}
                      onChange={(e) => setEditCategoryId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {eligibleCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Tanggal
                    </label>
                    <input
                      type="date"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                    Keterangan
                  </label>
                  <input
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleSave(false)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Simpan Transaksi Voice Note</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
