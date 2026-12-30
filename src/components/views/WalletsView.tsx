import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Palette,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import {
  getCardSkinById,
  getDefaultSkinForWallet,
  type CardSkin,
} from '../../data/cardSkins.ts';
import { computeWalletBalances } from '../../lib/calculations.ts';
import {
  formatNumberInput,
  formatRupiah,
  parseRupiahInput,
} from '../../lib/format.ts';
import type { Wallet, WalletKind, Workspace } from '../../types/finance.ts';
import { CardSkinPickerModal } from '../modals/CardSkinPickerModal.tsx';
import { ReassignDeleteModal } from '../modals/ReassignDeleteModal.tsx';
import { BankCardVisual } from '../ui/BankCardVisual.tsx';

const WALLET_KIND_LABELS: Record<WalletKind, string> = {
  bank: 'Rekening Bank',
  tunai: 'Tunai',
  ewallet: 'E-Wallet',
  tabungan: 'Tabungan / Darurat',
};

export function WalletsView() {
  const {
    state,
    workspaceMode,
    openTransactionModal,
    addWallet,
    updateWallet,
    getWalletUsage,
    deleteWallet,
    notify,
  } = useFinance();

  const [walletModal, setWalletModal] = useState<{ open: boolean; editing?: Wallet }>({
    open: false,
  });
  const [name, setName] = useState('');
  const [kind, setKind] = useState<WalletKind>('bank');
  const [workspace, setWorkspace] = useState<Workspace>('pribadi');
  const [initialBalance, setInitialBalance] = useState('0');
  const [accountHint, setAccountHint] = useState('');
  const [cardSkinId, setCardSkinId] = useState<string>('bca_blue_gpn');
  const [cardLast4, setCardLast4] = useState<string>('4821');
  const [walletToDelete, setWalletToDelete] = useState<Wallet | null>(null);

  // State modal Pilih Tampilan Kartu (bisa untuk kartu existing atau form dompet baru)
  const [skinPicker, setSkinPicker] = useState<{
    open: boolean;
    mode: 'wallet' | 'form';
    wallet?: Wallet;
    initialSkinId: string;
    last4?: string;
  }>({ open: false, mode: 'wallet', initialSkinId: 'bca_blue_gpn' });

  const balances = useMemo(
    () => computeWalletBalances(state.wallets, state.transactions),
    [state.wallets, state.transactions],
  );

  const walletDeleteUsage = useMemo(
    () =>
      walletToDelete
        ? getWalletUsage(walletToDelete.id)
        : { transactions: 0, recurringRules: 0, templates: 0, sinkingFunds: 0, total: 0 },
    [walletToDelete, getWalletUsage],
  );

  const walletReplacementOptions = useMemo(() => {
    if (!walletToDelete) return [];
    const sameWs = state.wallets.filter(
      (w) => w.id !== walletToDelete.id && w.workspace === walletToDelete.workspace,
    );
    const otherWs = state.wallets.filter(
      (w) => w.id !== walletToDelete.id && w.workspace !== walletToDelete.workspace,
    );
    return [...sameWs, ...otherWs].map((w) => ({
      id: w.id,
      label: `${w.name} (${w.workspace === 'pribadi' ? 'Pribadi' : 'Kerja'})`,
    }));
  }, [walletToDelete, state.wallets]);

  const pribadiWallets = state.wallets.filter((w) => w.workspace === 'pribadi');
  const kerjaWallets = state.wallets.filter((w) => w.workspace === 'pekerjaan');

  const pribadiTotal = pribadiWallets.reduce((s, w) => s + (balances.get(w.id) ?? 0), 0);
  const kerjaTotal = kerjaWallets.reduce((s, w) => s + (balances.get(w.id) ?? 0), 0);

  const openCashPresetForm = () => {
    const cashSkin = getCardSkinById('cash_100k') ?? getCardSkinById('cash_tunai')!;
    setName('Cash');
    setKind('tunai');
    setWorkspace(workspaceMode === 'pekerjaan' ? 'pekerjaan' : 'pribadi');
    setInitialBalance('0');
    setAccountHint('Uang tunai di dompet fisik');
    setCardSkinId(cashSkin.id);
    setCardLast4(cashSkin.defaultLast4);
    setWalletModal({ open: true });
  };
  const resolveWalletSkin = (wallet: Wallet): CardSkin =>
    getCardSkinById(wallet.cardSkinId) ??
    getDefaultSkinForWallet(wallet.name, wallet.kind, wallet.workspace, wallet.accountHint);

  const openForm = (editing?: Wallet) => {
    if (editing) {
      const skin = resolveWalletSkin(editing);
      setName(editing.name);
      setKind(editing.kind);
      setWorkspace(editing.workspace);
      setInitialBalance(formatNumberInput(editing.initialBalance));
      setAccountHint(editing.accountHint ?? '');
      setCardSkinId(skin.id);
      setCardLast4(editing.cardLast4 ?? skin.defaultLast4);
    } else {
      const defaultSkin =
        workspaceMode === 'pekerjaan'
          ? getCardSkinById('mandiri_gold')!
          : getCardSkinById('bca_blue_gpn')!;
      setName('');
      setKind('bank');
      setWorkspace(workspaceMode === 'pekerjaan' ? 'pekerjaan' : 'pribadi');
      setInitialBalance('0');
      setAccountHint('');
      setCardSkinId(defaultSkin.id);
      setCardLast4(defaultSkin.defaultLast4);
    }
    setWalletModal({ open: true, editing });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const chosenSkin = getCardSkinById(cardSkinId) ?? getCardSkinById('bca_blue_gpn')!;
    const cleanedLast4 =
      kind === 'tunai' || chosenSkin.type === 'tunai'
        ? chosenSkin.defaultLast4
        : cardLast4.replace(/\D/g, '').slice(-4) || chosenSkin.defaultLast4;
    const payload = {
      name: name.trim(),
      kind,
      workspace,
      initialBalance: parseRupiahInput(initialBalance),
      accountHint: accountHint.trim() || undefined,
      color: chosenSkin.brandColor,
      cardSkinId: chosenSkin.id,
      cardLast4: cleanedLast4,
    };
    if (walletModal.editing) {
      updateWallet(walletModal.editing.id, payload);
    } else {
      addWallet(payload);
    }
    setWalletModal({ open: false });
  };

  const handleOpenSkinPickerForWallet = (wallet: Wallet) => {
    const skin = resolveWalletSkin(wallet);
    setSkinPicker({
      open: true,
      mode: 'wallet',
      wallet,
      initialSkinId: skin.id,
      last4: wallet.cardLast4 ?? skin.defaultLast4,
    });
  };

  const handleConfirmSkin = (skin: CardSkin) => {
    if (skinPicker.mode === 'wallet' && skinPicker.wallet) {
      const nextLast4 =
        skin.type === 'tunai'
          ? skin.defaultLast4
          : skinPicker.wallet.cardLast4 === 'CASH' || skinPicker.wallet.cardLast4 === '100K'
            ? skin.defaultLast4
            : (skinPicker.wallet.cardLast4 ?? skin.defaultLast4);
      updateWallet(skinPicker.wallet.id, {
        cardSkinId: skin.id,
        color: skin.brandColor,
        cardLast4: nextLast4,
        ...(skin.type === 'tunai' ? { kind: 'tunai' as WalletKind } : {}),
      });
      notify(`Tampilan kartu "${skinPicker.wallet.name}" diganti ke ${skin.bank} ${skin.name}.`, 'success');
    } else {
      setCardSkinId(skin.id);
      if (skin.type === 'tunai') {
        setKind('tunai');
        setCardLast4(skin.defaultLast4);
      } else if (!cardLast4 || cardLast4 === 'CASH' || cardLast4 === '100K') {
        setCardLast4(skin.defaultLast4);
      }
    }
    setSkinPicker((prev) => ({ ...prev, open: false }));
  };

  const previewSkin =
    getCardSkinById(cardSkinId) ?? getCardSkinById('bca_blue_gpn')!;

  const renderWalletCard = (wallet: Wallet) => {
    const balance = balances.get(wallet.id) ?? 0;
    const skin = resolveWalletSkin(wallet);
    const digits = wallet.cardLast4 ?? skin.defaultLast4;

    return (
      <motion.div
        key={wallet.id}
        whileHover={{ y: -4 }}
        whileTap={{ scale: 0.99 }}
        transition={{ type: 'spring', stiffness: 400, damping: 28 }}
        className="bento-card flex flex-col gap-3 p-3.5 sm:p-4"
      >
        <BankCardVisual
          skin={skin}
          last4={digits}
          label={wallet.name}
          subtitle={`${WALLET_KIND_LABELS[wallet.kind]} · ${wallet.workspace === 'pribadi' ? 'Pribadi' : 'Kerja'}`}
          balanceLabel={formatRupiah(balance)}
        />

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
              {wallet.name}
            </h3>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {skin.bank} · {skin.name}
            </p>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => openForm(wallet)}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Ubah dompet"
              title="Ubah dompet"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setWalletToDelete(wallet)}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
              aria-label="Hapus dompet"
              title="Hapus dompet"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => handleOpenSkinPickerForWallet(wallet)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Palette className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
            <span>Ganti Tampilan Kartu</span>
          </button>
          <button
            type="button"
            onClick={() =>
              openTransactionModal({
                defaultType: 'transfer',
                defaultWalletId: wallet.id,
                defaultWorkspace: wallet.workspace,
              })
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-2.5 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Transfer</span>
          </button>
        </div>
      </motion.div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Kustomisasi tampilan kartu debit &amp; e-wallet asli agar rekening pribadi dan kerja mudah dibedakan.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              openTransactionModal({
                defaultType: 'transfer',
                defaultTransferSubtype: 'talangan_kerja',
              })
            }
            className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300 whitespace-nowrap"
          >
            Talangan Pribadi → Kerja
          </button>
          <button
            type="button"
            onClick={() =>
              openTransactionModal({
                defaultType: 'transfer',
                defaultTransferSubtype: 'tarik_gaji',
              })
            }
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300 whitespace-nowrap"
          >
            Tarik Gaji → Pribadi
          </button>
          <button
            type="button"
            onClick={openCashPresetForm}
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300 whitespace-nowrap"
          >
            + Dompet Cash
          </button>
          <button
            type="button"
            onClick={() => openForm()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Dompet Baru</span>
          </button>
        </div>
      </div>

      {workspaceMode !== 'pekerjaan' && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Dompet Pribadi</h2>
            <span className="font-mono text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              Total {formatRupiah(pribadiTotal)}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pribadiWallets.map(renderWalletCard)}
          </div>
        </section>
      )}

      {workspaceMode !== 'pribadi' && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Dompet Pekerjaan &amp; Bisnis
            </h2>
            <span className="font-mono text-sm font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              Total {formatRupiah(kerjaTotal)}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {kerjaWallets.map(renderWalletCard)}
          </div>
        </section>
      )}

      {/* Modal Tambah / Ubah Dompet */}
      {walletModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-slate-200 bg-white p-6 pb-safe-lg shadow-2xl dark:border-slate-800 dark:bg-[#0b1120] sm:rounded-3xl sm:pb-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {walletModal.editing ? 'Ubah Dompet' : 'Tambah Dompet / Kantong'}
              </h3>
              <button
                type="button"
                onClick={() => setWalletModal({ open: false })}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Live Card Preview */}
            <div className="mb-4 space-y-2.5">
              <BankCardVisual
                skin={previewSkin}
                last4={cardLast4 || previewSkin.defaultLast4}
                label={name.trim() || 'Nama Dompet'}
                subtitle={`${WALLET_KIND_LABELS[kind]} · ${workspace === 'pribadi' ? 'Pribadi' : 'Kerja'}`}
                balanceLabel={formatRupiah(parseRupiahInput(initialBalance))}
              />
              <button
                type="button"
                onClick={() =>
                  setSkinPicker({
                    open: true,
                    mode: 'form',
                    initialSkinId: previewSkin.id,
                    last4: cardLast4 || previewSkin.defaultLast4,
                  })
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 py-2 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300"
              >
                <Palette className="h-3.5 w-3.5" />
                <span>Pilih Tampilan Kartu ({previewSkin.bank} — {previewSkin.name})</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Nama Akun</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: BNI Taplus Harian"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Jenis</label>
                  <select
                    value={kind}
                    onChange={(e) => {
                      const nextKind = e.target.value as WalletKind;
                      setKind(nextKind);
                      if (nextKind === 'tunai') {
                        const currSkin = getCardSkinById(cardSkinId);
                        if (!currSkin || currSkin.type !== 'tunai') {
                          setCardSkinId('cash_100k');
                          setCardLast4('100K');
                        }
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="bank">Rekening Bank</option>
                    <option value="tunai">Tunai</option>
                    <option value="ewallet">E-Wallet</option>
                    <option value="tabungan">Tabungan / Darurat</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Ruang Kerja</label>
                  <select
                    value={workspace}
                    onChange={(e) => setWorkspace(e.target.value as Workspace)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="pribadi">Pribadi</option>
                    <option value="pekerjaan">Pekerjaan</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Saldo Awal (Rp)</label>
                  <input
                    inputMode="numeric"
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(formatNumberInput(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    {kind === 'tunai' ? 'Label Kartu' : '4 Digit Akhir'}
                  </label>
                  {kind === 'tunai' ? (
                    <div className="flex h-[38px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-2 font-mono text-xs font-bold text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300">
                      {previewSkin.id === 'cash_100k' ? 'Rp 100K' : 'CASH'}
                    </div>
                  ) : (
                    <input
                      maxLength={4}
                      inputMode="numeric"
                      value={cardLast4}
                      onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="1234"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  )}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Keterangan Singkat</label>
                <input
                  value={accountHint}
                  onChange={(e) => setAccountHint(e.target.value)}
                  placeholder="Contoh: Bank BNI ·••1234"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWalletModal({ open: false })}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-indigo-600"
                >
                  Simpan Dompet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pilih Tampilan Kartu */}
      <CardSkinPickerModal
        open={skinPicker.open}
        initialSkinId={skinPicker.initialSkinId}
        customLast4={skinPicker.last4}
        walletName={skinPicker.mode === 'wallet' ? skinPicker.wallet?.name : name || 'Dompet Baru'}
        onClose={() => setSkinPicker((prev) => ({ ...prev, open: false }))}
        onConfirm={handleConfirmSkin}
      />

      <ReassignDeleteModal
        open={Boolean(walletToDelete)}
        entityLabel="dompet"
        itemName={walletToDelete?.name ?? ''}
        usage={walletDeleteUsage}
        options={walletReplacementOptions}
        note="Seluruh transaksi (termasuk dompet asal/tujuan transfer), jadwal berulang, template, dan target tabungan terkait akan dipindahkan otomatis."
        onCancel={() => setWalletToDelete(null)}
        onConfirm={(replacementId) => {
          if (walletToDelete) {
            const ok = deleteWallet(walletToDelete.id, replacementId);
            if (ok) setWalletToDelete(null);
          }
        }}
      />
    </div>
  );
}
