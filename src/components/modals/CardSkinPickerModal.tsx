import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Globe, Search, X } from 'lucide-react';
import {
  BANK_ORDER,
  CARD_SKINS,
  type CardSkin,
  type CardSkinType,
} from '../../data/cardSkins.ts';
import { BankCardVisual } from '../ui/BankCardVisual.tsx';

interface CardSkinPickerModalProps {
  open: boolean;
  initialSkinId?: string;
  customLast4?: string;
  walletName?: string;
  onClose: () => void;
  onConfirm: (skin: CardSkin) => void;
}

const TYPE_FILTER_OPTIONS: Array<{ value: 'semua' | CardSkinType; label: string }> = [
  { value: 'semua', label: 'Semua Jenis' },
  { value: 'tunai', label: 'Cash / Tunai' },
  { value: 'debit', label: 'Debit' },
  { value: 'kredit', label: 'Kredit' },
  { value: 'ewallet', label: 'E-Wallet' },
];

export function CardSkinPickerModal({
  open,
  initialSkinId,
  customLast4,
  walletName,
  onClose,
  onConfirm,
}: CardSkinPickerModalProps) {
  const [selectedId, setSelectedId] = useState<string>(initialSkinId || CARD_SKINS[0].id);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'semua' | CardSkinType>('semua');
  const [regionFilter, setRegionFilter] = useState<'Indonesia'>('Indonesia');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedId(initialSkinId || CARD_SKINS[0].id);
      setQuery('');
      setSearchOpen(false);
      setTypeFilter('semua');
    }
  }, [open, initialSkinId]);

  useEffect(() => {
    if (searchOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [searchOpen]);

  const groupedSkins = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BANK_ORDER.map((bank) => {
      const items = CARD_SKINS.filter((skin) => {
        if (skin.bank !== bank) return false;
        if (skin.region !== regionFilter) return false;
        if (typeFilter !== 'semua' && skin.type !== typeFilter) return false;
        if (q) {
          const hay = `${skin.bank} ${skin.name} ${skin.tier ?? ''} ${skin.network} ${skin.type}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      return { bank, items };
    }).filter((group) => group.items.length > 0);
  }, [query, typeFilter, regionFilter]);

  const selectedSkin =
    CARD_SKINS.find((s) => s.id === selectedId) ?? CARD_SKINS[0];

  const handleConfirm = () => {
    onConfirm(selectedSkin);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pilih Tampilan Kartu"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          {/* Modal Sheet */}
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0b1120] sm:rounded-3xl"
          >
            {/* Header: X (kiri) | Judul (tengah) | ✓ (kanan) */}
            <header className="glass-surface sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/70 px-4 py-3.5 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4.5 w-4.5" />
              </button>

              <div className="min-w-0 px-2 text-center">
                <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">
                  Pilih Tampilan Kartu
                </h2>
                {walletName && (
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    Untuk dompet: {walletName}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleConfirm}
                aria-label="Konfirmasi pilihan kartu"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm transition-all hover:bg-emerald-500 active:scale-95"
              >
                <Check className="h-5 w-5" />
              </button>
            </header>

            {/* Search & Filter Toolbar */}
            <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-3 dark:border-slate-800/80 dark:bg-slate-900/60 sm:px-5">
              <div className="flex flex-wrap items-center gap-2">
                {/* Expandable Search */}
                <div className="flex items-center gap-2 flex-1 min-w-[160px]">
                  <button
                    type="button"
                    onClick={() => {
                      if (searchOpen && query) {
                        setQuery('');
                      } else {
                        setSearchOpen((v) => !v);
                      }
                    }}
                    aria-label="Cari bank atau varian kartu"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                      searchOpen
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-600 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <Search className="h-4 w-4" />
                  </button>
                  <AnimatePresence initial={false}>
                    {searchOpen ? (
                      <motion.div
                        key="search-input"
                        initial={{ opacity: 0, width: 0 }}
                        animate={{ opacity: 1, width: '100%' }}
                        exit={{ opacity: 0, width: 0 }}
                        transition={{ duration: 0.18 }}
                        className="relative flex-1 overflow-hidden"
                      >
                        <input
                          ref={inputRef}
                          type="text"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder="Cari BNI, BCA, GoPay, Xpresi..."
                          className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 pr-8 text-xs text-slate-900 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        {query && (
                          <button
                            type="button"
                            onClick={() => setQuery('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </motion.div>
                    ) : (
                      <motion.button
                        key="search-hint"
                        type="button"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setSearchOpen(true)}
                        className="truncate text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                      >
                        Cari bank atau varian kartu...
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>

                {/* Dropdown Filter Jenis Kartu */}
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'semua' | CardSkinType)}
                  aria-label="Filter jenis kartu"
                  className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {TYPE_FILTER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {/* Dropdown Wilayah */}
                <div className="relative inline-flex items-center">
                  <Globe className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={regionFilter}
                    onChange={(e) => setRegionFilter(e.target.value as 'Indonesia')}
                    aria-label="Filter negara atau wilayah"
                    className="h-9 rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs font-medium text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <option value="Indonesia">Indonesia</option>
                  </select>
                </div>
              </div>
            </div>

            {/* 2-Column Scrollable Grid Grouped by Bank */}
            <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
              {groupedSkins.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 px-6 py-12 text-center dark:border-slate-800">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Desain kartu tidak ditemukan
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Coba kata kunci lain atau ubah filter jenis kartu.
                  </p>
                </div>
              ) : (
                groupedSkins.map((group) => (
                  <section key={group.bank} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800/80">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {group.bank}
                      </h3>
                      <span className="font-mono text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                        {group.items.length} varian
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
                      {group.items.map((skin) => {
                        const isSelected = selectedId === skin.id;
                        return (
                          <motion.button
                            key={skin.id}
                            type="button"
                            whileHover={{ y: -2 }}
                            whileTap={{ scale: 0.97 }}
                            onClick={() => setSelectedId(skin.id)}
                            className="group flex flex-col items-stretch text-left focus:outline-none"
                          >
                            <div className="relative">
                              <BankCardVisual
                                skin={skin}
                                last4={isSelected && customLast4 ? customLast4 : skin.defaultLast4}
                                compact
                                selected={isSelected}
                              />
                              <AnimatePresence>
                                {isSelected && (
                                  <motion.span
                                    initial={{ scale: 0.5, opacity: 0 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    exit={{ scale: 0.5, opacity: 0 }}
                                    transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                                    className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md ring-2 ring-white dark:ring-slate-900"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </motion.span>
                                )}
                              </AnimatePresence>
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-1 px-0.5">
                              <span
                                className={`truncate text-xs font-semibold transition-colors ${
                                  isSelected
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-700 group-hover:text-slate-900 dark:text-slate-300 dark:group-hover:text-white'
                                }`}
                              >
                                {skin.name}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] uppercase text-slate-400">
                                {skin.type === 'ewallet' ? 'EW' : skin.type}
                              </span>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </div>

            {/* Footer Selected Preview Bar */}
            <footer className="flex items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80 sm:px-6">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Desain terpilih
                </p>
                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {selectedSkin.bank} — {selectedSkin.name}
                </p>
              </div>
              <button
                type="button"
                onClick={handleConfirm}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500"
              >
                <Check className="h-4 w-4" />
                <span>Gunakan Kartu</span>
              </button>
            </footer>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
