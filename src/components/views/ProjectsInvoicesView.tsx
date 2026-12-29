import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Clock,
  FileText,
  FolderPlus,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import {
  computeProjectMetrics,
  getEffectiveInvoiceStatus,
} from '../../lib/calculations.ts';
import {
  daysUntilDate,
  formatDateID,
  formatNumberInput,
  formatRupiah,
  getTodayISO,
  parseRupiahInput,
} from '../../lib/format.ts';
import type {
  Invoice,
  InvoiceStatus,
  Project,
  ProjectStatus,
} from '../../types/finance.ts';
import { InvoicePrintModal } from '../modals/InvoicePrintModal.tsx';
import { AnimatedRupiah } from '../ui/AnimatedRupiah.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

const INVOICE_STATUS_META: Record<InvoiceStatus, { label: string; className: string }> = {
  draft: {
    label: 'Draft',
    className:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  terkirim: {
    label: 'Terkirim',
    className:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900',
  },
  dp_masuk: {
    label: 'DP Masuk',
    className:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900',
  },
  lunas: {
    label: 'Lunas',
    className:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900',
  },
  jatuh_tempo: {
    label: 'Jatuh Tempo',
    className:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900',
  },
};

const PROJECT_COLORS = ['#4f46e5', '#2563eb', '#0ea5e9', '#0d9488', '#7c3aed'];

export function ProjectsInvoicesView() {
  const {
    state,
    openTransactionModal,
    addProject,
    updateProject,
    deleteProject,
    addInvoice,
    updateInvoice,
    deleteInvoice,
    recordInvoicePayment,
    notify,
  } = useFinance();

  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'semua' | InvoiceStatus>('semua');
  const [projectModal, setProjectModal] = useState<{ open: boolean; editing?: Project }>({
    open: false,
  });
  const [invoiceModal, setInvoiceModal] = useState<{ open: boolean; editing?: Invoice }>({
    open: false,
  });
  const [paymentModal, setPaymentModal] = useState<Invoice | null>(null);
  const [shareModal, setShareModal] = useState<{
    invoice: Invoice;
    tab: 'print' | 'whatsapp';
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'project' | 'invoice';
    id: string;
    label: string;
  } | null>(null);

  // Project Form State
  const [prjName, setPrjName] = useState('');
  const [prjClient, setPrjClient] = useState('');
  const [prjContract, setPrjContract] = useState('');
  const [prjBudget, setPrjBudget] = useState('');
  const [prjStatus, setPrjStatus] = useState<ProjectStatus>('aktif');
  const [prjColor, setPrjColor] = useState(PROJECT_COLORS[0]);
  const [prjNotes, setPrjNotes] = useState('');

  // Invoice Form State
  const [invNumber, setInvNumber] = useState('');
  const [invProjectId, setInvProjectId] = useState('');
  const [invClient, setInvClient] = useState('');
  const [invAmount, setInvAmount] = useState('');
  const [invPaid, setInvPaid] = useState('');
  const [invIssueDate, setInvIssueDate] = useState(getTodayISO());
  const [invDueDate, setInvDueDate] = useState(getTodayISO());
  const [invStatus, setInvStatus] = useState<InvoiceStatus>('terkirim');
  const [invNote, setInvNote] = useState('');

  // Payment Form State
  const [payAmount, setPayAmount] = useState('');
  const [payWalletId, setPayWalletId] = useState('');
  const [payDate, setPayDate] = useState(getTodayISO());
  const [payNote, setPayNote] = useState('');

  const projectMetrics = useMemo(
    () => computeProjectMetrics(state.projects, state.transactions, state.invoices),
    [state.projects, state.transactions, state.invoices],
  );

  const enrichedInvoices = useMemo(() => {
    const projectMap = new Map(state.projects.map((p) => [p.id, p]));
    return state.invoices
      .map((inv) => ({
        invoice: inv,
        project: projectMap.get(inv.projectId),
        effectiveStatus: getEffectiveInvoiceStatus(inv),
        daysLeft: daysUntilDate(inv.dueDate),
        remaining: Math.max(0, inv.amount - inv.paidAmount),
      }))
      .filter(
        (item) =>
          invoiceStatusFilter === 'semua' || item.effectiveStatus === invoiceStatusFilter,
      )
      .sort((a, b) => a.invoice.dueDate.localeCompare(b.invoice.dueDate));
  }, [state.invoices, state.projects, invoiceStatusFilter]);

  const kpis = useMemo(() => {
    const totalProfit = projectMetrics.reduce((s, m) => s + m.netProfit, 0);
    const totalReceivables = state.invoices.reduce((s, inv) => {
      const eff = getEffectiveInvoiceStatus(inv);
      if (eff === 'lunas' || eff === 'draft') return s;
      return s + Math.max(0, inv.amount - inv.paidAmount);
    }, 0);
    const overdueCount = state.invoices.filter(
      (inv) => getEffectiveInvoiceStatus(inv) === 'jatuh_tempo',
    ).length;
    const activeCount = state.projects.filter((p) => p.status === 'aktif').length;
    return { totalProfit, totalReceivables, overdueCount, activeCount };
  }, [projectMetrics, state.invoices, state.projects]);

  const openProjectForm = (editing?: Project) => {
    if (editing) {
      setPrjName(editing.name);
      setPrjClient(editing.clientName);
      setPrjContract(formatNumberInput(editing.contractValue));
      setPrjBudget(formatNumberInput(editing.budgetLimit));
      setPrjStatus(editing.status);
      setPrjColor(editing.color);
      setPrjNotes(editing.notes);
    } else {
      setPrjName('');
      setPrjClient('');
      setPrjContract('');
      setPrjBudget('');
      setPrjStatus('aktif');
      setPrjColor(PROJECT_COLORS[state.projects.length % PROJECT_COLORS.length]);
      setPrjNotes('');
    }
    setProjectModal({ open: true, editing });
  };

  const handleProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prjName.trim() || !prjClient.trim()) return;
    const data = {
      name: prjName.trim(),
      clientName: prjClient.trim(),
      contractValue: parseRupiahInput(prjContract),
      budgetLimit: parseRupiahInput(prjBudget),
      status: prjStatus,
      color: prjColor,
      notes: prjNotes.trim(),
    };
    if (projectModal.editing) {
      updateProject(projectModal.editing.id, data);
    } else {
      addProject(data);
    }
    setProjectModal({ open: false });
  };

  const openInvoiceForm = (editing?: Invoice, defaultProjectId?: string) => {
    if (editing) {
      setInvNumber(editing.invoiceNumber);
      setInvProjectId(editing.projectId);
      setInvClient(editing.clientName);
      setInvAmount(formatNumberInput(editing.amount));
      setInvPaid(formatNumberInput(editing.paidAmount));
      setInvIssueDate(editing.issueDate);
      setInvDueDate(editing.dueDate);
      setInvStatus(editing.status);
      setInvNote(editing.note);
    } else {
      const targetPrj =
        state.projects.find((p) => p.id === defaultProjectId) ?? state.projects[0];
      const currentYear = new Date().getFullYear();
      const yearPrefix = `INV-${currentYear}-`;
      const maxSeq = state.invoices.reduce((max, inv) => {
        if (!inv.invoiceNumber.startsWith(yearPrefix)) return max;
        const seq = parseInt(inv.invoiceNumber.slice(yearPrefix.length), 10);
        return Number.isFinite(seq) && seq > max ? seq : max;
      }, 0);
      setInvNumber(`${yearPrefix}${String(maxSeq + 1).padStart(3, '0')}`);
      setInvProjectId(targetPrj?.id ?? '');
      setInvClient(targetPrj?.clientName ?? '');
      setInvAmount('');
      setInvPaid('0');
      setInvIssueDate(getTodayISO());
      const due = new Date();
      due.setDate(due.getDate() + 14);
      setInvDueDate(due.toISOString().slice(0, 10));
      setInvStatus('terkirim');
      setInvNote('');
    }
    setInvoiceModal({ open: true, editing });
  };

  const handleInvoiceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseRupiahInput(invAmount);
    if (!invNumber.trim() || !invClient.trim() || amount <= 0) return;

    const paidAmount = Math.min(amount, parseRupiahInput(invPaid));
    const status = paidAmount >= amount ? 'lunas' : invStatus;

    const data = {
      invoiceNumber: invNumber.trim(),
      projectId: invProjectId,
      clientName: invClient.trim(),
      amount,
      paidAmount,
      issueDate: invIssueDate,
      dueDate: invDueDate,
      status,
      note: invNote.trim(),
    };

    if (invoiceModal.editing) {
      updateInvoice(invoiceModal.editing.id, data);
    } else {
      addInvoice(data);
    }
    setInvoiceModal({ open: false });
  };

  const openPayment = (inv: Invoice) => {
    const remaining = Math.max(0, inv.amount - inv.paidAmount);
    const workWallet =
      state.wallets.find((w) => w.workspace === 'pekerjaan' && w.kind === 'bank') ??
      state.wallets.find((w) => w.workspace === 'pekerjaan') ??
      state.wallets[0];
    setPayAmount(formatNumberInput(remaining));
    setPayWalletId(workWallet?.id ?? '');
    setPayDate(getTodayISO());
    setPayNote(`Pembayaran ${inv.invoiceNumber} — ${inv.clientName}`);
    setPaymentModal(inv);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModal) return;
    const amount = parseRupiahInput(payAmount);
    if (amount <= 0 || !payWalletId) return;
    recordInvoicePayment(paymentModal.id, amount, payWalletId, payDate, payNote);
    setPaymentModal(null);
  };

  // Inline Status Update langsung lewat dropdown badge
  const handleInlineStatusChange = (invoice: Invoice, nextStatus: InvoiceStatus) => {
    if (nextStatus === 'lunas' && invoice.paidAmount < invoice.amount) {
      openPayment(invoice);
      return;
    }
    updateInvoice(invoice.id, { status: nextStatus });
  };

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Lacak profit bersih proyek, piutang jatuh tempo, dan ubah status invoice langsung di tabel.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openProjectForm()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>Proyek Baru</span>
          </button>
          <button
            type="button"
            onClick={() => openInvoiceForm()}
            disabled={state.projects.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
          >
            <FileText className="h-4 w-4" />
            <span>Buat Invoice</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="bento-card p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Profit Bersih</span>
          <p
            className={`mt-2.5 text-2xl font-bold ${
              kpis.totalProfit >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            <AnimatedRupiah value={kpis.totalProfit} showSign />
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Pemasukan − biaya operasional
          </p>
        </div>

        <div className="bento-card p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Piutang Klien</span>
          <p className="mt-2.5 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
            <AnimatedRupiah value={kpis.totalReceivables} />
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Belum dibayar (di luar draft)
          </p>
        </div>

        <div className="bento-card p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Invoice Jatuh Tempo</span>
          <p
            className={`mt-2.5 font-mono text-2xl font-bold tabular-nums ${
              kpis.overdueCount > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {kpis.overdueCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {kpis.overdueCount > 0 ? 'Perlu segera ditindaklanjuti' : 'Semua tagihan terkendali'}
          </p>
        </div>

        <div className="bento-card p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Proyek Aktif</span>
          <p className="mt-2.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {kpis.activeCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Dari total {state.projects.length} proyek tercatat
          </p>
        </div>
      </section>

      {/* Projects Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Daftar Proyek &amp; Profitabilitas
          </h2>
          {state.settings.autoAllocationEnabled && (
            <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              Alokasi otomatis: {state.settings.taxAllocationPercent}% pajak ·{' '}
              {state.settings.equipmentAllocationPercent}% modal
            </span>
          )}
        </div>

        {projectMetrics.length === 0 ? (
          <div className="bento-card border-dashed px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Belum ada proyek yang dibuat
            </p>
            <button
              type="button"
              onClick={() => openProjectForm()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Tambah Proyek Pertama
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {projectMetrics.map(({ project, income, expense, netProfit, invoiceRemaining }) => (
              <div key={project.id} className="bento-card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: project.color }}
                        />
                        <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                          {project.name}
                        </h3>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {project.clientName} ·{' '}
                        <span
                          className={
                            project.status === 'aktif'
                              ? 'font-medium text-indigo-600 dark:text-indigo-400'
                              : 'font-medium text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {project.status === 'aktif' ? 'Aktif' : 'Selesai'}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openProjectForm(project)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        aria-label="Ubah proyek"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ kind: 'project', id: project.id, label: project.name })
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                        aria-label="Hapus proyek"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-3 border-y border-slate-100 py-3 dark:border-slate-800">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Pemasukan</p>
                      <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-sm">
                        {formatRupiah(income)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Biaya Ops</p>
                      <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400 sm:text-sm">
                        {formatRupiah(expense)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Profit Bersih</p>
                      <p
                        className={`mt-0.5 font-mono text-xs font-semibold tabular-nums sm:text-sm ${
                          netProfit >= 0
                            ? 'text-slate-900 dark:text-white'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {formatRupiah(netProfit)}
                      </p>
                    </div>
                  </div>

                  {project.budgetLimit > 0 && (
                    <div className="mt-3.5">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="text-slate-500 dark:text-slate-400">Batas Biaya Operasional</span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {formatRupiah(expense)} / {formatRupiah(project.budgetLimit)}
                        </span>
                      </div>
                      <ProgressBar value={expense} max={project.budgetLimit} mode="budget" showLabel />
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {invoiceRemaining > 0
                      ? `Piutang: ${formatRupiah(invoiceRemaining)}`
                      : 'Tidak ada piutang tersisa'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        openTransactionModal({
                          defaultType: 'pengeluaran',
                          defaultWorkspace: 'pekerjaan',
                          defaultProjectId: project.id,
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-800 dark:text-rose-400 dark:hover:bg-rose-950/50"
                    >
                      + Biaya
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openTransactionModal({
                          defaultType: 'pemasukan',
                          defaultWorkspace: 'pekerjaan',
                          defaultProjectId: project.id,
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
                    >
                      + Pemasukan
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Invoices & Inline Status Update Table */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Daftar Piutang &amp; Invoice Klien
          </h2>
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
            {(
              [
                { id: 'semua', label: 'Semua' },
                { id: 'jatuh_tempo', label: 'Jatuh Tempo' },
                { id: 'dp_masuk', label: 'DP Masuk' },
                { id: 'terkirim', label: 'Terkirim' },
                { id: 'draft', label: 'Draft' },
                { id: 'lunas', label: 'Lunas' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setInvoiceStatusFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all whitespace-nowrap ${
                  invoiceStatusFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bento-card overflow-hidden">
          {enrichedInvoices.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Tidak ada invoice pada status ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5">Invoice</th>
                    <th className="px-4 py-3.5">Klien &amp; Proyek</th>
                    <th className="px-4 py-3.5">Jatuh Tempo</th>
                    <th className="px-4 py-3.5">Status (Klik Ubah)</th>
                    <th className="px-4 py-3.5 text-right">Total Tagihan</th>
                    <th className="px-4 py-3.5 text-right">Sisa Piutang</th>
                    <th className="px-5 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {enrichedInvoices.map(
                    ({ invoice, project, effectiveStatus, daysLeft, remaining }) => {
                      const meta = INVOICE_STATUS_META[effectiveStatus];
                      const isOverdue = effectiveStatus === 'jatuh_tempo';
                      const isNearDue =
                        effectiveStatus !== 'lunas' &&
                        effectiveStatus !== 'draft' &&
                        !isOverdue &&
                        daysLeft <= 7;

                      return (
                        <tr
                          key={invoice.id}
                          className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                            isOverdue
                              ? 'bg-rose-50/35 dark:bg-rose-950/15'
                              : isNearDue
                                ? 'bg-amber-50/25 dark:bg-amber-950/15'
                                : ''
                          }`}
                        >
                          <td className="whitespace-nowrap px-5 py-3.5">
                            <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {invoice.invoiceNumber}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Terbit {formatDateID(invoice.issueDate)}
                            </p>
                          </td>
                          <td className="max-w-[230px] px-4 py-3.5">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                              {invoice.clientName}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {project?.name ?? '-'}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <p className="font-mono text-xs text-slate-700 dark:text-slate-300">
                              {formatDateID(invoice.dueDate)}
                            </p>
                            {effectiveStatus !== 'lunas' && effectiveStatus !== 'draft' && (
                              <p
                                className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium ${
                                  isOverdue
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : isNearDue
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-400'
                                }`}
                              >
                                {isOverdue ? (
                                  <AlertCircle className="h-3 w-3" />
                                ) : (
                                  <Clock className="h-3 w-3" />
                                )}
                                {isOverdue
                                  ? `Lewat ${Math.abs(daysLeft)} hari`
                                  : daysLeft === 0
                                    ? 'Hari ini'
                                    : `${daysLeft} hari lagi`}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <select
                              value={effectiveStatus}
                              onChange={(e) =>
                                handleInlineStatusChange(invoice, e.target.value as InvoiceStatus)
                              }
                              aria-label={`Ubah status ${invoice.invoiceNumber}`}
                              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold outline-none transition-all duration-300 ease-out active:scale-[0.97] ${meta.className}`}
                            >
                              <option value="draft">Draft</option>
                              <option value="terkirim">Terkirim</option>
                              <option value="dp_masuk">DP Masuk</option>
                              <option value="lunas">Lunas</option>
                              <option value="jatuh_tempo">Jatuh Tempo</option>
                            </select>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                            {formatRupiah(invoice.amount)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                            {remaining > 0 ? formatRupiah(remaining) : '-'}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              {effectiveStatus !== 'lunas' && (
                                <button
                                  type="button"
                                  onClick={() => openPayment(invoice)}
                                  className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
                                >
                                  Bayar
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setShareModal({ invoice, tab: 'print' })}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                aria-label={`Pratinjau dan cetak PDF ${invoice.invoiceNumber}`}
                                title="Pratinjau / Cetak PDF"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setShareModal({ invoice, tab: 'whatsapp' })}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-400"
                                aria-label={`Kirim ${invoice.invoiceNumber} via WhatsApp`}
                                title="Kirim via WhatsApp"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openInvoiceForm(invoice)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                aria-label="Ubah invoice"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    kind: 'invoice',
                                    id: invoice.id,
                                    label: invoice.invoiceNumber,
                                  })
                                }
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                                aria-label="Hapus invoice"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    },
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Project Modal */}
      {projectModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-6 pb-safe-lg shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {projectModal.editing ? 'Ubah Proyek' : 'Tambah Proyek Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setProjectModal({ open: false })}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleProjectSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Nama Proyek</label>
                <input
                  required
                  value={prjName}
                  onChange={(e) => setPrjName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Nama Klien</label>
                <input
                  required
                  value={prjClient}
                  onChange={(e) => setPrjClient(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Nilai Kontrak (Rp)</label>
                  <input
                    inputMode="numeric"
                    value={prjContract}
                    onChange={(e) => setPrjContract(formatNumberInput(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Batas Biaya Ops (Rp)</label>
                  <input
                    inputMode="numeric"
                    value={prjBudget}
                    onChange={(e) => setPrjBudget(formatNumberInput(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Status</label>
                  <select
                    value={prjStatus}
                    onChange={(e) => setPrjStatus(e.target.value as ProjectStatus)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="selesai">Selesai</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Warna</label>
                  <div className="flex items-center gap-2 pt-2">
                    {PROJECT_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setPrjColor(color)}
                        className={`h-6 w-6 rounded-full ${
                          prjColor === color ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : ''
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Catatan</label>
                <textarea
                  rows={2}
                  value={prjNotes}
                  onChange={(e) => setPrjNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProjectModal({ open: false })}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Modal */}
      {invoiceModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-6 pb-safe-lg shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {invoiceModal.editing ? 'Ubah Invoice' : 'Buat Invoice Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setInvoiceModal({ open: false })}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleInvoiceSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">No. Invoice</label>
                  <input
                    required
                    value={invNumber}
                    onChange={(e) => setInvNumber(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Status</label>
                  <select
                    value={invStatus}
                    onChange={(e) => setInvStatus(e.target.value as InvoiceStatus)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="draft">Draft</option>
                    <option value="terkirim">Terkirim</option>
                    <option value="dp_masuk">DP Masuk</option>
                    <option value="lunas">Lunas</option>
                    <option value="jatuh_tempo">Jatuh Tempo</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Proyek</label>
                <select
                  value={invProjectId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setInvProjectId(pid);
                    const p = state.projects.find((item) => item.id === pid);
                    if (p) setInvClient(p.clientName);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  {state.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Nama Klien</label>
                <input
                  required
                  value={invClient}
                  onChange={(e) => setInvClient(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Total Tagihan (Rp)</label>
                  <input
                    required
                    inputMode="numeric"
                    value={invAmount}
                    onChange={(e) => setInvAmount(formatNumberInput(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Sudah Dibayar (Rp)</label>
                  <input
                    inputMode="numeric"
                    value={invPaid}
                    onChange={(e) => setInvPaid(formatNumberInput(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Tanggal Terbit</label>
                  <input
                    type="date"
                    value={invIssueDate}
                    onChange={(e) => setInvIssueDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Jatuh Tempo</label>
                  <input
                    type="date"
                    value={invDueDate}
                    onChange={(e) => setInvDueDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Catatan</label>
                <input
                  value={invNote}
                  onChange={(e) => setInvNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInvoiceModal({ open: false })}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Simpan Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {paymentModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-6 pb-safe-lg shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Catat Pembayaran Invoice
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {paymentModal.invoiceNumber} · Sisa{' '}
                  {formatRupiah(Math.max(0, paymentModal.amount - paymentModal.paidAmount))}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handlePaymentSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Nominal Diterima (Rp)
                </label>
                <input
                  required
                  inputMode="numeric"
                  value={payAmount}
                  onChange={(e) => setPayAmount(formatNumberInput(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Masuk ke Dompet</label>
                  <select
                    value={payWalletId}
                    onChange={(e) => setPayWalletId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    {state.wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Tanggal</label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Catatan</label>
                <input
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Catat Pembayaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {shareModal && (
        <InvoicePrintModal
          invoice={shareModal.invoice}
          project={state.projects.find((p) => p.id === shareModal.invoice.projectId)}
          workWallets={state.wallets.filter((w) => w.workspace === 'pekerjaan')}
          senderDefaultName={state.settings.displayName}
          initialTab={shareModal.tab}
          onClose={() => setShareModal(null)}
          onNotify={notify}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus ${deleteTarget?.kind === 'project' ? 'proyek' : 'invoice'}?`}
        description={
          deleteTarget?.kind === 'project'
            ? `Proyek "${deleteTarget.label}" beserta daftar invoice terkait akan dihapus.`
            : `Invoice "${deleteTarget?.label}" akan dihapus permanen.`
        }
        confirmLabel="Hapus"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget?.kind === 'project') deleteProject(deleteTarget.id);
          else if (deleteTarget?.kind === 'invoice') deleteInvoice(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
