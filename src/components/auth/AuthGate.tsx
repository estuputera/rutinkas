import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  AlertTriangle,
  Database,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { createSeedState } from '../../data/seedData.ts';
import {
  getCurrentSession,
  getSupabaseClient,
  getSupabaseConfig,
  saveManualSupabaseConfig,
  sendPasswordResetEmail,
  signInWithEmail,
  signOutSupabase,
  signUpWithEmail,
  testSupabaseConnection,
  updateUserPassword,
  type SupabaseRuntimeConfig,
} from '../../lib/supabase.ts';
import {
  fetchAllFinanceDataFromSupabase,
  replaceAllUserDatabaseInSupabase,
} from '../../lib/supabaseDb.ts';
import type { FinanceState } from '../../types/finance.ts';

interface AuthContextValue {
  user: User;
  config: SupabaseRuntimeConfig;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthGate');
  }
  return ctx;
}

interface AuthGateProps {
  children: (params: { user: User; initialState: FinanceState }) => React.ReactNode;
}

export const AuthGate: React.FC<AuthGateProps> = ({ children }) => {
  const [config, setConfig] = useState<SupabaseRuntimeConfig | null>(() => getSupabaseConfig());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [initialState, setInitialState] = useState<FinanceState | null>(null);
  const [loadingDb, setLoadingDb] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);

  // Setup config inputs (if .env not configured)
  const [urlInput, setUrlInput] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [setupMsg, setSetupMsg] = useState<string | null>(null);
  const [testingSetup, setTestingSetup] = useState(false);

  // Login / Register / Forgot / Recovery form
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [isRecoveringPassword, setIsRecoveringPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  // Pantau session Supabase Auth
  useEffect(() => {
    if (!config) {
      setAuthReady(true);
      setUser(null);
      setInitialState(null);
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setAuthReady(true);
      return;
    }

    let active = true;
    getCurrentSession().then((sess) => {
      if (!active) return;
      setUser(sess?.user ?? null);
      setAuthReady(true);
    });

    const { data: listener } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveringPassword(true);
        setAuthError(null);
        setAuthInfo('Tautan terverifikasi! Silakan buat password baru untuk akun Anda.');
      }
      setUser((prev) => {
        const nextUser = nextSession?.user ?? null;
        if (prev && nextUser && prev.id === nextUser.id && prev.email === nextUser.email) {
          return prev;
        }
        return nextUser;
      });
      if (!nextSession?.user) {
        loadedUserIdRef.current = null;
        setInitialState(null);
        setDbError(null);
        setIsRecoveringPassword(false);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [config]);

  const loadUserDatabase = useCallback(async (uid: string) => {
    setLoadingDb(true);
    setDbError(null);
    try {
      const result = await fetchAllFinanceDataFromSupabase(uid);
      if (result.exists) {
        loadedUserIdRef.current = uid;
        setInitialState(result.state);
      } else {
        // Pengguna baru: inisialisasi database relasional dengan data contoh awal
        const seed = createSeedState();
        await replaceAllUserDatabaseInSupabase(uid, seed);
        loadedUserIdRef.current = uid;
        setInitialState(seed);
      }
    } catch (err) {
      loadedUserIdRef.current = null;
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memuat database dari Supabase.';
      setDbError(msg);
      setInitialState(null);
    } finally {
      setLoadingDb(false);
    }
  }, []);

  const currentUserId = user?.id ?? null;

  useEffect(() => {
    if (!currentUserId) return;
    if (loadedUserIdRef.current === currentUserId) return;
    void loadUserDatabase(currentUserId);
  }, [currentUserId, loadUserDatabase]);

  const handleSignOut = useCallback(async () => {
    await signOutSupabase();
    loadedUserIdRef.current = null;
    setUser(null);
    setInitialState(null);
  }, []);

  const handleSaveSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || !keyInput.trim()) {
      setSetupMsg('Project URL dan Anon Public Key wajib diisi.');
      return;
    }
    setTestingSetup(true);
    setSetupMsg(null);
    const res = await testSupabaseConnection(urlInput, keyInput);
    setTestingSetup(false);
    if (!res.ok) {
      setSetupMsg(res.message);
      return;
    }
    saveManualSupabaseConfig(urlInput, keyInput);
    setConfig(getSupabaseConfig());
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);

    if (mode === 'forgot') {
      if (!email.trim()) {
        setAuthError('Masukkan alamat email akun Anda terlebih dahulu.');
        return;
      }
      setSubmitting(true);
      const res = await sendPasswordResetEmail(email.trim());
      setSubmitting(false);
      if (res.error) {
        setAuthError(res.error);
      } else {
        setAuthInfo(
          'Tautan reset password telah dikirim ke email Anda. Cek kotak masuk atau folder spam, lalu buka tautan tersebut di perangkat ini.',
        );
      }
      return;
    }

    if (!email.trim() || password.length < 6) {
      setAuthError('Masukkan email yang valid dan password minimal 6 karakter.');
      return;
    }
    setSubmitting(true);
    if (mode === 'login') {
      const res = await signInWithEmail(email.trim(), password);
      if (res.error) setAuthError(res.error);
    } else {
      const res = await signUpWithEmail(email.trim(), password);
      if (res.error) setAuthError(res.error);
      else if (res.needsConfirmation) {
        setAuthInfo('Akun berhasil dibuat! Cek email Anda untuk verifikasi lalu silakan masuk.');
        setMode('login');
      }
    }
    setSubmitting(false);
  };

  const handlePasswordRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    if (newPassword.length < 6) {
      setAuthError('Password baru minimal harus 6 karakter.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setAuthError('Konfirmasi password baru tidak sama.');
      return;
    }
    setSubmitting(true);
    const res = await updateUserPassword(newPassword);
    setSubmitting(false);
    if (res.error) {
      setAuthError(res.error);
      return;
    }
    setNewPassword('');
    setConfirmNewPassword('');
    setIsRecoveringPassword(false);
    setAuthInfo(null);
  };

  // 1. Menunggu inisialisasi session
  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] p-6 dark:bg-slate-950">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm font-medium text-slate-700 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          <Loader2 className="h-4.5 w-4.5 animate-spin text-emerald-600" />
          <span>Menghubungkan ke Supabase...</span>
        </div>
      </div>
    );
  }

  // 2. Supabase belum dikonfigurasi
  if (!config) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] p-4 dark:bg-slate-950">
        <form
          onSubmit={handleSaveSetup}
          className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-7"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                Setup Supabase SakuHarian
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mode Full Supabase memerlukan koneksi proyek Anda.
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Project URL
              </label>
              <input
                type="url"
                required
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://xxxxx.supabase.co"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Anon Public Key
              </label>
              <input
                type="password"
                required
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="eyJhbGciOiJIUzI1NiIs..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          {setupMsg && (
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              {setupMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={testingSetup}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {testingSetup && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Hubungkan &amp; Lanjutkan</span>
          </button>
        </form>
      </div>
    );
  }

  // 2b. Mode Reset Password Baru (setelah klik link email PASSWORD_RECOVERY)
  if (isRecoveringPassword) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] p-4 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Buat Password Baru
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {user?.email ?? 'Pemulihan akun SakuHarian'}
              </p>
            </div>
          </div>

          <form onSubmit={handlePasswordRecoverySubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Password Baru
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Ulangi Password Baru
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Ketik ulang password baru"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            {authError && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                {authError}
              </p>
            )}
            {authInfo && (
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                {authInfo}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Simpan Password Baru</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsRecoveringPassword(false);
                setAuthError(null);
                setAuthInfo(null);
              }}
              className="w-full rounded-xl py-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Batal &amp; Lanjutkan ke Aplikasi
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 3. Belum login -> Tampilkan layar Login / Daftar / Lupa Password
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] p-4 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-2xl bg-[#171f2e] shadow-sm ring-1 ring-slate-200 dark:ring-slate-700">
              <img
                src="/assets/aistudio/Generated_Image_December_25__2026_-_12_41PM_3ff57cd6.jpg"
                alt="Logo SakuHarian"
                className="h-full w-full scale-[1.48] object-cover"
              />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                SakuHarian
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Database penuh di Supabase · Aman &amp; lintas perangkat
              </p>
            </div>
          </div>

          {mode !== 'forgot' ? (
            <div className="mt-6 flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {(['login', 'register'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setAuthError(null);
                    setAuthInfo(null);
                  }}
                  className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-all ${
                    mode === m
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {m === 'login' ? 'Masuk' : 'Daftar Akun'}
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-6 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                Reset Password Akun
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                Masukkan email terdaftar, lalu kami akan mengirimkan tautan untuk mengatur ulang password Anda.
              </p>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setAuthError(null);
                        setAuthInfo(null);
                      }}
                      className="text-[11px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                    >
                      Lupa password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
            )}

            {authError && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                {authError}
              </p>
            )}
            {authInfo && (
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                {authInfo}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {mode === 'login'
                  ? 'Masuk ke Akun'
                  : mode === 'register'
                    ? 'Buat Akun Baru'
                    : 'Kirim Tautan Reset'}
              </span>
            </button>

            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setAuthError(null);
                  setAuthInfo(null);
                }}
                className="w-full rounded-xl py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                ← Kembali ke halaman Masuk
              </button>
            )}
          </form>

          <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Seluruh data tersimpan langsung di Supabase (RLS)</span>
          </div>
        </div>
      </div>
    );
  }

  // 4. Error saat memuat tabel relasional dari Supabase
  if (dbError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] p-4 dark:bg-slate-950">
        <div className="w-full max-w-lg rounded-3xl border border-rose-200 bg-white p-6 shadow-xl dark:border-rose-900/60 dark:bg-slate-900">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Gagal Memuat Database Supabase
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {dbError}
              </p>
              <p className="mt-2.5 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Pastikan Anda sudah menjalankan file <code className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">supabase/schema.sql</code> versi terbaru di <strong>Supabase Dashboard → SQL Editor</strong>.
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadUserDatabase(user.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Coba Lagi</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Keluar Akun
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 5. Sedang memuat data dari Supabase
  if (loadingDb || !initialState) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] p-6 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-slate-200 bg-white px-8 py-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Memuat Database Supabase
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user.email}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, config, signOut: handleSignOut }}>
      {children({ user, initialState })}
    </AuthContext.Provider>
  );
};
