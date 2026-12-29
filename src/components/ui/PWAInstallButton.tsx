import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  variant?: 'card' | 'compact';
}

export function PWAInstallButton({ variant = 'card' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (variant === 'compact') {
    if (!isInstallable && !isIOS) return null;
    return (
      <>
        <button
          type="button"
          onClick={() => (isInstallable ? void install() : setShowIOSGuide(true))}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{isInstallable ? 'Pasang Aplikasi' : 'Pasang di iOS'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/55 p-4 backdrop-blur-xs sm:items-center"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 pb-safe shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Pasang di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Tutup panduan"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    1
                  </span>
                  <span>
                    Ketuk ikon <strong className="inline-flex items-center gap-0.5">Bagikan <Share className="inline h-3 w-3" /></strong> di bilah Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    2
                  </span>
                  <span>
                    Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <section className="bento-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
      <div className="flex items-center gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
          <Download className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Pasang SakuHarian (PWA)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isInstallable
              ? 'Tambahkan ke layar utama agar terbuka layar penuh seperti aplikasi native.'
              : isIOS
                ? 'Di Safari iOS: ketuk Bagikan → Tambahkan ke Layar Utama.'
                : 'Akses lewat menu browser (Instal Aplikasi / Tambahkan ke Layar Utama) jika prompt otomatis belum muncul.'}
          </p>
        </div>
      </div>

      {isInstallable ? (
        <button
          type="button"
          onClick={() => void install()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Instal Sekarang</span>
        </button>
      ) : isIOS ? (
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
        >
          <Share className="h-3.5 w-3.5" />
          <span>Cara Pasang iOS</span>
        </button>
      ) : null}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/55 p-4 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 pb-safe shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Pasang di iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Tutup panduan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              1. Ketuk ikon <strong>Bagikan</strong> di bilah Safari.<br />
              2. Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
