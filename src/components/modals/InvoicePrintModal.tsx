import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  MessageCircle,
  Printer,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import {
  buildInvoiceWhatsAppMessage,
  buildInvoiceWhatsAppUrl,
  getEffectiveInvoiceStatus,
  normalizeWhatsAppPhone,
} from '../../lib/calculations.ts';
import { formatDateID, formatRupiah } from '../../lib/format.ts';
import type { Invoice, InvoiceStatus, Project, Wallet } from '../../types/finance.ts';

const STATUS_LABELS: Record<InvoiceStatus, { label: string; badgeClass: string }> = {
  draft: {
    label: 'Draft',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  terkirim: {
    label: 'Terkirim',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  dp_masuk: {
    label: 'DP Masuk',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  lunas: {
    label: 'Lunas',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  jatuh_tempo: {
    label: 'Jatuh Tempo',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

interface InvoicePrintModalProps {
  invoice: Invoice;
  project?: Project;
  workWallets: Wallet[];
  senderDefaultName?: string;
  initialTab?: 'print' | 'whatsapp';
  onClose: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info' | 'reward') => void;
}

export function InvoicePrintModal({
  invoice,
  project,
  workWallets,
  senderDefaultName,
  initialTab = 'print',
  onClose,
  onNotify,
}: InvoicePrintModalProps) {
  const [activeTab, setActiveTab] = useState<'print' | 'whatsapp'>(initialTab);
  const [selectedWalletId, setSelectedWalletId] = useState<string>(
    workWallets.find((w) => w.kind === 'bank')?.id ?? workWallets[0]?.id ?? '',
  );
  const [senderName, setSenderName] = useState(senderDefaultName ?? '');
  const [waPhone, setWaPhone] = useState('');
  const [copied, setCopied] = useState(false);

  const effectiveStatus = getEffectiveInvoiceStatus(invoice);
  const statusMeta = STATUS_LABELS[effectiveStatus];
  const remaining = Math.max(0, invoice.amount - invoice.paidAmount);
  const selectedWallet = useMemo(
    () => workWallets.find((w) => w.id === selectedWalletId),
    [workWallets, selectedWalletId],
  );

  const normalizedPhone = useMemo(() => normalizeWhatsAppPhone(waPhone), [waPhone]);
  const waMessage = useMemo(
    () =>
      buildInvoiceWhatsAppMessage({
        invoice,
        projectName: project?.name,
        senderName: senderName.trim() || undefined,
        paymentWallet: selectedWallet,
      }),
    [invoice, project?.name, senderName, selectedWallet],
  );
  const waUrl = useMemo(
    () => buildInvoiceWhatsAppUrl(waPhone, waMessage),
    [waPhone, waMessage],
  );

  useEffect(() => {
    document.body.classList.add('invoice-print-active');
    return () => {
      document.body.classList.remove('invoice-print-active');
    };
  }, []);

  const handlePrint = () => {
    window.print();
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      setCopied(true);
      onNotify('Pesan WhatsApp berhasil disalin.', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Gagal menyalin pesan otomatis. Silakan blok teks manual.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau dan kirim ${invoice.invoiceNumber}`}
    >
      <div className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0b1120] sm:rounded-3xl">
        {/* Top Control Bar (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setActiveTab('print')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'print'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              <Printer className="h-3.5 w-3.5" />
              Pratinjau / PDF
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('whatsapp')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'whatsapp'
                  ? 'bg-white text-emerald-700 shadow-xs dark:bg-slate-800 dark:text-emerald-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Kirim WhatsApp
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Tutup pratinjau invoice"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Shared optional sender & payment account config (hidden on print) */}
        <div className="no-print grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800/80 dark:bg-slate-900/40 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Nama Pengirim / Usaha (opsional)
            </label>
            <input
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Mis. Studio Desain Kamu"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <WalletIcon className="h-3 w-3" />
              Rekening / Dompet Kerja Tujuan (opsional)
            </label>
            <select
              value={selectedWalletId}
              onChange={(e) => setSelectedWalletId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Jangan tampilkan rekening</option>
              {workWallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                  {w.accountHint ? ` — ${w.accountHint}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 pb-safe-lg sm:p-6">
          {activeTab === 'print' ? (
            <div className="space-y-4">
              {/* Printable A4 Sheet */}
              <div
                id="invoice-print-area"
                className="mx-auto w-full max-w-[680px] rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm sm:p-10"
              >
                {/* Invoice Header */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-emerald-600 pb-6">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white">
                        SH
                      </span>
                      <span className="text-lg font-bold tracking-tight text-slate-900">
                        {senderName.trim() || 'SakuHarian'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Tagihan resmi • Dibuat dengan SakuHarian
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
                      Invoice
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-slate-900">
                      {invoice.invoiceNumber}
                    </p>
                    <span
                      className={`mt-1.5 inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>
                </div>

                {/* Bill To & Dates */}
                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Ditagihkan Kepada
                    </p>
                    <p className="mt-1 text-base font-bold text-slate-900">
                      {invoice.clientName}
                    </p>
                    {project && (
                      <p className="mt-0.5 text-xs text-slate-600">
                        Proyek: <span className="font-medium">{project.name}</span>
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs sm:text-right">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Tanggal Terbit
                      </p>
                      <p className="mt-1 font-mono font-medium text-slate-800">
                        {formatDateID(invoice.issueDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Jatuh Tempo
                      </p>
                      <p className="mt-1 font-mono font-semibold text-slate-900">
                        {formatDateID(invoice.dueDate)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Line Summary Table */}
                <div className="mt-8 overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Deskripsi</th>
                        <th className="px-4 py-3 text-right">Jumlah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="px-4 py-4">
                          <p className="text-sm font-semibold text-slate-900">
                            {project?.name ?? `Pembayaran ${invoice.invoiceNumber}`}
                          </p>
                          {invoice.note && (
                            <p className="mt-1 text-xs text-slate-500">{invoice.note}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right font-mono text-sm font-semibold tabular-nums text-slate-900">
                          {formatRupiah(invoice.amount, false, { forceVisible: true })}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Totals */}
                <div className="mt-5 flex justify-end">
                  <div className="w-full max-w-xs space-y-2 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Total Tagihan</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {formatRupiah(invoice.amount, false, { forceVisible: true })}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Sudah Dibayar</span>
                      <span className="font-mono font-semibold tabular-nums text-emerald-700">
                        {formatRupiah(invoice.paidAmount, false, { forceVisible: true })}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                      <span>Sisa Tagihan</span>
                      <span className="font-mono tabular-nums text-emerald-700">
                        {remaining > 0 ? formatRupiah(remaining, false, { forceVisible: true }) : 'LUNAS'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Payment Account Info */}
                {selectedWallet && remaining > 0 && (
                  <div className="mt-8 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs">
                    <p className="font-semibold text-emerald-900">
                      Informasi Rekening Tujuan
                    </p>
                    <p className="mt-1 font-medium text-slate-800">{selectedWallet.name}</p>
                    {selectedWallet.accountHint && (
                      <p className="mt-0.5 font-mono text-slate-700">
                        {selectedWallet.accountHint}
                      </p>
                    )}
                    {selectedWallet.cardLast4 && (
                      <p className="mt-0.5 font-mono text-slate-600">
                        No. akhir: •••• {selectedWallet.cardLast4}
                      </p>
                    )}
                  </div>
                )}

                {/* Footer */}
                <div className="mt-10 border-t border-slate-100 pt-4 text-center text-[11px] text-slate-400">
                  Terima kasih atas kepercayaan dan kerja samanya.
                </div>
              </div>

              <div className="no-print flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
                >
                  <Printer className="h-4 w-4" />
                  Cetak / Simpan PDF
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nomor WhatsApp Klien (opsional)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="Contoh: 081234567890 (kosongkan untuk pilih kontak di WA)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {normalizedPhone
                    ? `Akan dinormalisasi ke: +${normalizedPhone}`
                    : 'Format 08... otomatis diubah menjadi 628...'}
                </p>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Pratinjau Pesan
                  </label>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Tersalin' : 'Salin Teks'}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200">
                  {waMessage}
                </pre>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Tutup
                </button>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
                >
                  <MessageCircle className="h-4 w-4" />
                  Kirim via WhatsApp
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
