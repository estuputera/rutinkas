import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Coins,
  Flame,
  Gift,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { DEFAULT_MONTHLY_TARGETS } from '../../data/seedData.ts';
import { computeWalletBalances } from '../../lib/calculations.ts';
import {
  formatNumberInput,
  formatRupiah,
  getCurrentMonthKey,
  parseRupiahInput,
} from '../../lib/format.ts';
import {
  computeUserLevel,
  evaluateChallenge,
  getWeeklyCalendar,
} from '../../lib/gamification.ts';
import type { ChallengeKind, RewardUnlockType, SelfReward } from '../../types/finance.ts';
import { AnimatedCounter } from '../ui/AnimatedCounter.tsx';
import { AnimatedRupiah } from '../ui/AnimatedRupiah.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export function MissionsRewardsView() {
  const {
    state,
    currentStreak,
    loggedToday,
    needsStreakFreeze,
    useStreakFreeze,
    addChallenge,
    checkInChallenge,
    deleteChallenge,
    claimChallenge,
    addReward,
    deleteReward,
    linkRewardPocket,
    depositRewardPocket,
    depositToReward,
    claimReward,
    applyStarterMissionsPack,
    updateIntrospection,
    setActiveTab,
    openTransactionModal,
  } = useFinance();

  const gam = state.gamification;
  const intro = state.introspection;
  const currentMonth = getCurrentMonthKey();
  const levelInfo = useMemo(() => computeUserLevel(gam.points), [gam.points]);
  const weeklyDays = useMemo(() => getWeeklyCalendar(gam.loggedDates), [gam.loggedDates]);

  const personalSpentThisMonth = useMemo(
    () =>
      state.transactions
        .filter(
          (tx) =>
            tx.type === 'pengeluaran' &&
            tx.date.startsWith(currentMonth) &&
            (intro.spendingCapWalletId
              ? tx.walletId === intro.spendingCapWalletId
              : tx.workspace === 'pribadi'),
        )
        .reduce((sum, tx) => sum + tx.amount, 0),
    [state.transactions, currentMonth, intro.spendingCapWalletId],
  );

  const hasNetWorthThisMonth = useMemo(
    () => intro.snapshots.some((s) => s.monthKey === currentMonth),
    [intro.snapshots, currentMonth],
  );
  const extraSavingsTarget =
    intro.monthlyExtraSavingsTarget ?? DEFAULT_MONTHLY_TARGETS.monthlyExtraSavingsTarget;
  const extraSavingsDone = intro.extraSavingsDoneMonth === currentMonth;
  const monthlyReviewDone = intro.monthlyReviewDoneMonth === currentMonth;
  const spendingCapTarget = intro.spendingCapAmount || DEFAULT_MONTHLY_TARGETS.spendingCapAmount;
  const spendingCapUnderLimit = personalSpentThisMonth <= spendingCapTarget;
  const walletBalances = useMemo(
    () => computeWalletBalances(state.wallets, state.transactions),
    [state.wallets, state.transactions],
  );
  const personalWallets = useMemo(
    () => state.wallets.filter((w) => w.workspace === 'pribadi'),
    [state.wallets],
  );
  const personalFunds = useMemo(
    () => state.sinkingFunds.filter((f) => f.workspace === 'pribadi'),
    [state.sinkingFunds],
  );

  const linkedWallet =
    gam.linkedRewardType === 'wallet' && gam.linkedRewardWalletId
      ? state.wallets.find((w) => w.id === gam.linkedRewardWalletId)
      : undefined;
  const linkedFund =
    gam.linkedRewardType === 'fund' && gam.linkedRewardFundId
      ? state.sinkingFunds.find((f) => f.id === gam.linkedRewardFundId)
      : undefined;
  const targetTransferWalletId =
    linkedWallet?.id ?? linkedFund?.walletId ?? undefined;
  const isPocketLinked = Boolean(linkedWallet || linkedFund);
  const displayedPocketBalance = linkedWallet
    ? walletBalances.get(linkedWallet.id) ?? 0
    : linkedFund
      ? linkedFund.currentAmount
      : gam.rewardPocketBalance;
  const availableSourceWallets = useMemo(
    () =>
      personalWallets.filter((w) => w.id !== targetTransferWalletId),
    [personalWallets, targetTransferWalletId],
  );

  const [poppedCardId, setPoppedCardId] = useState<string | null>(null);
  const [challengeModalOpen, setChallengeModalOpen] = useState(false);
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [claimChoiceReward, setClaimChoiceReward] = useState<SelfReward | null>(null);
  const [depositRewardId, setDepositRewardId] = useState<string | null>(null);
  const [depositAmountInput, setDepositAmountInput] = useState('25.000');
  const [depositSourceWalletId, setDepositSourceWalletId] = useState<string>('');

  // Form Challenge
  const [chTitle, setChTitle] = useState('');
  const [chDesc, setChDesc] = useState('');
  const [chKind, setChKind] = useState<ChallengeKind>('custom');
  const [chTarget, setChTarget] = useState('7');
  const [chUnit, setChUnit] = useState('hari');
  const [chPoints, setChPoints] = useState('120');

  // Form Self-Reward
  const [rwTitle, setRwTitle] = useState('');
  const [rwCost, setRwCost] = useState('');
  const [rwUnlockType, setRwUnlockType] = useState<RewardUnlockType>('points');
  const [rwReqPoints, setRwReqPoints] = useState('200');
  const [rwReqStreak, setRwReqStreak] = useState('7');
  const [rwNote, setRwNote] = useState('');

  const handleClaimChallenge = (id: string) => {
    setPoppedCardId(id);
    claimChallenge(id);
    window.setTimeout(() => setPoppedCardId(null), 650);
  };

  const handleClaimReward = (rw: SelfReward) => {
    if (rw.unlockType === 'savings') {
      setClaimChoiceReward(rw);
      return;
    }
    setPoppedCardId(rw.id);
    claimReward(rw.id);
    window.setTimeout(() => setPoppedCardId(null), 650);
  };

  const handleConfirmClaimChoice = (recordExpense: boolean) => {
    if (!claimChoiceReward) return;
    const rw = claimChoiceReward;
    setClaimChoiceReward(null);
    setPoppedCardId(rw.id);
    const ok = claimReward(rw.id);
    window.setTimeout(() => setPoppedCardId(null), 650);
    if (ok && recordExpense) {
      openTransactionModal({
        defaultTab: 'manual',
        defaultType: 'pengeluaran',
        defaultWorkspace: 'pribadi',
        defaultAmount: rw.costAmount,
        defaultWalletId: targetTransferWalletId ?? personalWallets[0]?.id,
        defaultNote: `Self-Reward: ${rw.title}`,
      });
    }
  };

  const openDepositModal = (targetId: string, defaultAmount: string) => {
    setDepositAmountInput(defaultAmount);
    setDepositSourceWalletId(availableSourceWallets[0]?.id ?? '');
    setDepositRewardId(targetId);
  };

  const handleCreateChallenge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chTitle.trim()) return;
    addChallenge({
      title: chTitle.trim(),
      description: chDesc.trim() || 'Selesaikan target finansialmu secara konsisten.',
      kind: chKind,
      targetValue: Math.max(1, parseInt(chTarget, 10) || 1),
      currentValue: chKind === 'streak' ? currentStreak : 0,
      unitLabel: chUnit.trim() || 'kali',
      rewardPoints: Math.max(10, parseInt(chPoints, 10) || 50),
    });
    setChTitle('');
    setChDesc('');
    setChallengeModalOpen(false);
  };

  const handleCreateReward = (e: React.FormEvent) => {
    e.preventDefault();
    const cost = parseRupiahInput(rwCost);
    if (!rwTitle.trim() || cost <= 0) return;
    addReward({
      title: rwTitle.trim(),
      costAmount: cost,
      unlockType: rwUnlockType,
      requiredPoints: rwUnlockType === 'points' ? Math.max(10, parseInt(rwReqPoints, 10) || 100) : undefined,
      requiredStreak: rwUnlockType === 'streak' ? Math.max(1, parseInt(rwReqStreak, 10) || 7) : undefined,
      savedAmount: rwUnlockType === 'savings' ? 0 : undefined,
      targetSavings: rwUnlockType === 'savings' ? cost : undefined,
      note: rwNote.trim() || undefined,
      color: rwUnlockType === 'points' ? '#f59e0b' : rwUnlockType === 'savings' ? '#10b981' : '#6366f1',
    });
    setRwTitle('');
    setRwCost('');
    setRwNote('');
    setRewardModalOpen(false);
  };

  const handleConfirmDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseRupiahInput(depositAmountInput);
    if (amt <= 0) return;
    const srcId = targetTransferWalletId && depositSourceWalletId ? depositSourceWalletId : undefined;
    if (depositRewardId === '__pocket__') {
      depositRewardPocket(amt, srcId);
    } else if (depositRewardId) {
      depositToReward(depositRewardId, amt, srcId);
    }
    setDepositRewardId(null);
  };

  const activeChallengesCount = gam.challenges.filter((c) => c.status !== 'claimed').length;

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="space-y-6"
    >
      {/* Hero Gamification Row: Streak + Level & Poin */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Streak Card */}
        <motion.div
          variants={cardVariants}
          className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 p-6 text-white shadow-xl shadow-amber-500/20 lg:col-span-7"
        >
          <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-yellow-200/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-12 -left-10 h-36 w-36 rounded-full bg-rose-700/30 blur-3xl" />

          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 shadow-inner backdrop-blur-xs">
                <motion.span
                  animate={{
                    scale: [1, 1.12, 1.02, 1.1, 1],
                    rotate: [0, -4, 3, -2, 0],
                  }}
                  transition={{
                    repeat: Infinity,
                    duration: 2.6,
                    ease: 'easeInOut',
                  }}
                  className="flex"
                >
                  <Flame className="h-8 w-8 fill-yellow-200 text-yellow-100 drop-shadow-[0_0_10px_rgba(254,240,138,0.75)]" />
                </motion.span>
              </div>
              <div>
                <p className="text-xs font-medium text-amber-100">Streak Pencatatan Harian</p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <AnimatedCounter
                    value={currentStreak}
                    className="text-4xl font-bold tracking-tight"
                  />
                  <span className="text-sm font-semibold text-amber-100">hari beruntun</span>
                </div>
                <p className="mt-0.5 text-[11px] text-amber-100/90">
                  {loggedToday
                    ? 'Hebat! Transaksi hari ini sudah tercatat.'
                    : 'Catat 1 transaksi hari ini agar streak tetap menyala!'}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold backdrop-blur-xs">
                <Shield className="h-3.5 w-3.5 text-sky-100" />
                {gam.streakFreezes} Streak Freeze
              </span>
              {needsStreakFreeze && gam.streakFreezes > 0 && (
                <button
                  type="button"
                  onClick={useStreakFreeze}
                  className="rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-orange-600 shadow-sm transition-transform hover:scale-105 active:scale-95"
                >
                  Aktifkan Freeze Sekarang
                </button>
              )}
              <span className="text-[11px] text-amber-100/85">
                Rekor terbaik: <strong className="font-mono">{gam.maxStreak}</strong> hari
              </span>
            </div>
          </div>

          {/* Weekly Mini Calendar */}
          <div className="relative mt-6 grid grid-cols-7 gap-2">
            {weeklyDays.map((day, idx) => (
              <motion.div
                key={day.iso}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04 * idx, duration: 0.25 }}
                className={`flex flex-col items-center rounded-2xl py-2.5 text-center transition-colors ${
                  day.logged
                    ? 'bg-white text-orange-600 shadow-md'
                    : day.isToday
                      ? 'border border-dashed border-white/80 bg-white/15 text-white'
                      : 'bg-white/10 text-amber-100'
                }`}
              >
                <span className="text-[10px] font-semibold uppercase opacity-80">
                  {day.label}
                </span>
                <span className="mt-1 font-mono text-sm font-bold tabular-nums">
                  {day.dayNum}
                </span>
                <div className="mt-1 flex h-3.5 items-center justify-center">
                  {day.logged ? (
                    <Flame className="h-3.5 w-3.5 fill-orange-500 text-orange-500" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-40" />
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Level & Points Card */}
        <motion.div
          variants={cardVariants}
          className="bento-card flex flex-col justify-between p-6 lg:col-span-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                <Trophy className="h-3.5 w-3.5" />
                Level {levelInfo.level} · {levelInfo.title}
              </span>
              <div className="mt-3 flex items-baseline gap-2">
                <Coins className="h-6 w-6 text-amber-500" />
                <AnimatedCounter
                  value={gam.points}
                  className="text-3xl font-bold text-slate-900 dark:text-white"
                />
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Poin
                </span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Kantong Self-Reward
              </p>
              <p className="mt-0.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                <AnimatedRupiah value={displayedPocketBalance} />
              </p>
              <div className="mt-1 flex flex-col items-end gap-0.5">
                <button
                  type="button"
                  onClick={() => openDepositModal('__pocket__', '50.000')}
                  className="text-[11px] font-semibold text-amber-600 hover:underline dark:text-amber-400"
                >
                  + Sisihkan Saldo
                </button>
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(true)}
                  className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400"
                >
                  <Link2 className="h-3 w-3" />
                  {linkedWallet
                    ? `Dompet: ${linkedWallet.name}`
                    : linkedFund
                      ? `Target: ${linkedFund.name}`
                      : 'Tautkan dompet'}
                </button>
              </div>
            </div>
          </div>
          {!isPocketLinked && (
            <p className="mt-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-3 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
              Mode lokal — tautkan dompet agar sinkron ke saldo asli
            </p>
          )}

          <div className="mt-6">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-400">
                Progres menuju level berikutnya
              </span>
              <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {gam.points} / {levelInfo.nextLevelPoints}
              </span>
            </div>
            <ProgressBar
              value={gam.points - levelInfo.minPoints}
              max={Math.max(1, levelInfo.nextLevelPoints - levelInfo.minPoints)}
              mode="challenge"
              heightClass="h-3"
              tooltipDetail={`Terkumpul ${levelInfo.progressPercent}% menuju level selanjutnya`}
            />
            <div className="mt-4 flex items-center justify-between rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-400">
              <span>Tantangan aktif: <strong className="text-slate-900 dark:text-white">{activeChallengesCount}</strong></span>
              <span>Reward diraih: <strong className="text-slate-900 dark:text-white">{gam.rewards.filter((r) => r.claimed).length}</strong></span>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Target Finansial Bulanan (5 Target) */}
      <motion.section variants={cardVariants} className="bento-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Target className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Target Finansial Bulanan
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                5 target disiplin inti bulan ini — tersinkron otomatis ke Supabase
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => applyStarterMissionsPack({ includeMonthlyTargets: true })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sinkronkan Paket Misi &amp; Target</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* 1. Spending Cap */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  1. Spending Cap
                </span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                    spendingCapUnderLimit
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  }`}
                >
                  {spendingCapUnderLimit ? 'Aman' : 'Lewat'}
                </span>
              </div>
              <p className="mt-1.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {formatRupiah(spendingCapTarget)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Terpakai {formatRupiah(personalSpentThisMonth)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('introspeksi')}
              className="mt-3 text-left text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Atur di Introspeksi →
            </button>
          </div>

          {/* 2. Investasi rutin */}
          <button
            type="button"
            onClick={() => updateIntrospection({ investedThisMonth: !intro.investedThisMonth })}
            className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-colors ${
              intro.investedThisMonth
                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/35'
                : 'border-slate-200/80 bg-slate-50/70 hover:bg-slate-100/80 dark:border-slate-800 dark:bg-slate-900/50'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  2. Investasi Rutin
                </span>
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-md ${
                    intro.investedThisMonth
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                  }`}
                >
                  {intro.investedThisMonth && <Check className="h-3.5 w-3.5" />}
                </span>
              </div>
              <p className="mt-1.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {formatRupiah(intro.autoInvestMonthlyAmount || DEFAULT_MONTHLY_TARGETS.autoInvestMonthlyAmount)}
              </p>
            </div>
            <p className="mt-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {intro.investedThisMonth ? 'Sudah setor bulan ini' : 'Ketuk untuk tandai selesai'}
            </p>
          </button>

          {/* 3. Tabungan tambahan */}
          <button
            type="button"
            onClick={() =>
              updateIntrospection({
                extraSavingsDoneMonth: extraSavingsDone ? undefined : currentMonth,
              })
            }
            className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-colors ${
              extraSavingsDone
                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/35'
                : 'border-slate-200/80 bg-slate-50/70 hover:bg-slate-100/80 dark:border-slate-800 dark:bg-slate-900/50'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  3. Tabungan Tambahan
                </span>
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-md ${
                    extraSavingsDone
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                  }`}
                >
                  {extraSavingsDone && <Check className="h-3.5 w-3.5" />}
                </span>
              </div>
              <p className="mt-1.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {formatRupiah(extraSavingsTarget)}
              </p>
            </div>
            <p className="mt-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {extraSavingsDone ? 'Tercapai bulan ini' : 'Ketuk untuk tandai selesai'}
            </p>
          </button>

          {/* 4. Evaluasi keuangan */}
          <button
            type="button"
            onClick={() =>
              updateIntrospection({
                monthlyReviewDoneMonth: monthlyReviewDone ? undefined : currentMonth,
              })
            }
            className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-colors ${
              monthlyReviewDone
                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/35'
                : 'border-slate-200/80 bg-slate-50/70 hover:bg-slate-100/80 dark:border-slate-800 dark:bg-slate-900/50'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  4. Evaluasi Keuangan
                </span>
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-md ${
                    monthlyReviewDone
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                  }`}
                >
                  {monthlyReviewDone && <Check className="h-3.5 w-3.5" />}
                </span>
              </div>
              <p className="mt-1.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
                1 kali/bulan
              </p>
            </div>
            <p className="mt-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {monthlyReviewDone ? 'Sudah dievaluasi' : 'Ketuk jika sudah cek laporan'}
            </p>
          </button>

          {/* 5. Catat net worth */}
          <div
            className={`flex flex-col justify-between rounded-2xl border p-3.5 ${
              hasNetWorthThisMonth
                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/35'
                : 'border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  5. Catat Net Worth
                </span>
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-md ${
                    hasNetWorthThisMonth
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                  }`}
                >
                  {hasNetWorthThisMonth && <Check className="h-3.5 w-3.5" />}
                </span>
              </div>
              <p className="mt-1.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
                1 kali/bulan
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('introspeksi')}
              className="mt-3 text-left text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              {hasNetWorthThisMonth ? 'Snapshot tercatat ✓' : 'Catat snapshot →'}
            </button>
          </div>
        </div>
      </motion.section>

      {/* Tantangan Keuangan Section */}
      <motion.section variants={cardVariants} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Tantangan Keuangan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Selesaikan misi untuk meraih koin &amp; naikkan level finansialmu
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setChallengeModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-amber-600"
          >
            <Plus className="h-4 w-4" />
            Buat Tantangan
          </motion.button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {gam.challenges.map((ch) => {
            const evalRes = evaluateChallenge(ch, state);
            const dynamicValue = evalRes.progress;
            const isComplete = evalRes.isComplete;
            const isClaimed = ch.status === 'claimed';
            const isPopped = poppedCardId === ch.id;

            const handleActionHint = () => {
              const act = evalRes.actionHint?.action;
              if (act === 'log_tx') {
                openTransactionModal({ defaultType: 'pengeluaran', defaultWorkspace: 'pribadi' });
              } else if (act === 'transfer_savings') {
                const savingsWallet = state.wallets.find((w) => w.kind === 'tabungan');
                openTransactionModal({
                  defaultType: 'transfer',
                  defaultTransferSubtype: 'biasa',
                  defaultWorkspace: 'pribadi',
                  defaultToWalletId: savingsWallet?.id,
                  defaultAmount: Math.max(10000, ch.targetValue - dynamicValue),
                  defaultNote: 'Tabungan Saving Challenge',
                });
              } else if (act === 'open_introspection') {
                setActiveTab('introspeksi');
              } else if (act === 'open_transactions') {
                setActiveTab('transaksi');
              }
            };

            return (
              <motion.div
                key={ch.id}
                layout
                whileHover={{ y: -2 }}
                animate={isPopped ? { scale: [1, 1.05, 0.98, 1] } : { scale: 1 }}
                transition={{ duration: 0.35 }}
                className={`bento-card relative flex flex-col justify-between p-5 ${
                  isComplete && !isClaimed
                    ? 'border-amber-300 ring-1 ring-amber-200/70 dark:border-amber-700 dark:ring-amber-800/50'
                    : evalRes.blockedReason && !isClaimed
                      ? 'border-rose-200/90 dark:border-rose-900/60'
                      : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        <Coins className="h-3 w-3" />+{ch.rewardPoints}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                          evalRes.mode === 'auto'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
                        }`}
                      >
                        <Shield className="h-2.5 w-2.5" />
                        {evalRes.verificationLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteChallenge(ch.id)}
                      className="rounded-lg p-1 text-slate-300 transition-colors hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/50"
                      aria-label={`Hapus tantangan ${ch.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                    {ch.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {ch.description}
                  </p>
                  <p
                    className={`mt-2 rounded-xl px-2.5 py-1.5 text-[11px] leading-snug ${
                      evalRes.blockedReason && !isClaimed
                        ? 'bg-rose-50 font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                        : 'bg-slate-50 text-slate-600 dark:bg-slate-900/60 dark:text-slate-300'
                    }`}
                  >
                    {evalRes.statusHint}
                  </p>
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between text-xs">
                      <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                        {ch.unitLabel === 'Rp'
                          ? `${formatRupiah(Math.min(ch.targetValue, dynamicValue))} / ${formatRupiah(ch.targetValue)}`
                          : `${Math.min(ch.targetValue, dynamicValue)} / ${ch.targetValue} ${ch.unitLabel}`}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {isClaimed
                          ? 'Terklaim'
                          : isComplete
                            ? 'Siap Klaim!'
                            : evalRes.blockedReason
                              ? 'Terhambat'
                              : 'Berjalan'}
                      </span>
                    </div>
                    <ProgressBar
                      value={dynamicValue}
                      max={ch.targetValue}
                      mode="challenge"
                      heightClass="h-2.5"
                    />
                  </div>

                  {isClaimed ? (
                    <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Poin Berhasil Diklaim
                    </div>
                  ) : isComplete ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleClaimChallenge(ch.id)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-xs font-bold text-white shadow-md shadow-amber-500/25 transition-all hover:brightness-105"
                    >
                      <Sparkles className="h-4 w-4" />
                      Klaim +{ch.rewardPoints} Poin
                    </motion.button>
                  ) : evalRes.mode === 'daily_checkin' ? (
                    evalRes.alreadyCheckedInToday ? (
                      <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50/80 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/35 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Check-In Hari Ini Tercatat (Kembali Besok)
                      </div>
                    ) : evalRes.blockedReason ? (
                      <div className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-50 py-2 text-xs font-semibold text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
                        <Lock className="h-3.5 w-3.5" />
                        Check-In Hari Ini Terkunci
                      </div>
                    ) : (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => checkInChallenge(ch.id)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 py-2 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Check-In Hari Ini (1x/hari)
                      </motion.button>
                    )
                  ) : evalRes.actionHint ? (
                    <button
                      type="button"
                      onClick={handleActionHint}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {evalRes.actionHint.label}
                    </button>
                  ) : (
                    <div className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <Shield className="h-3.5 w-3.5" />
                      Otomatis dari transaksi nyata
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.section>

      {/* Katalog Self-Reward Section */}
      <motion.section variants={cardVariants} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Katalog Self-Reward
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rayakan disiplin keuanganmu dengan hadiah pribadi yang sudah direncanakan
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setRewardModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <Plus className="h-4 w-4" />
            Tambah Reward
          </motion.button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {gam.rewards.map((rw) => {
            const reqPoints = rw.requiredPoints ?? 0;
            const reqStreak = rw.requiredStreak ?? 0;
            const saved = rw.savedAmount ?? 0;
            const targetSave = rw.targetSavings ?? rw.costAmount;

            const isUnlocked =
              rw.unlockType === 'points'
                ? gam.points >= reqPoints
                : rw.unlockType === 'streak'
                  ? currentStreak >= reqStreak
                  : saved >= targetSave;

            const isPopped = poppedCardId === rw.id;

            return (
              <motion.div
                key={rw.id}
                layout
                whileHover={{ y: -2 }}
                animate={isPopped ? { scale: [1, 1.06, 0.97, 1] } : { scale: 1 }}
                transition={{ duration: 0.35 }}
                className={`bento-card relative flex flex-col justify-between overflow-hidden p-5 ${
                  rw.claimed ? 'opacity-80' : ''
                }`}
              >
                <div
                  className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-15 blur-2xl"
                  style={{ backgroundColor: rw.color }}
                />

                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-sm"
                      style={{ backgroundColor: rw.color }}
                    >
                      <Gift className="h-5 w-5" />
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteReward(rw.id)}
                      className="rounded-lg p-1 text-slate-300 transition-colors hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/50"
                      aria-label={`Hapus reward ${rw.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                    {rw.title}
                  </h3>
                  <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-800 dark:text-slate-100">
                    {formatRupiah(rw.costAmount)}
                  </p>
                  {rw.note && (
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {rw.note}
                    </p>
                  )}
                </div>

                <div className="mt-4 space-y-3">
                  {rw.unlockType === 'points' && (
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] font-medium">
                        <span className="text-slate-500">Syarat Poin</span>
                        <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                          {Math.min(gam.points, reqPoints)} / {reqPoints} pts
                        </span>
                      </div>
                      <ProgressBar value={gam.points} max={Math.max(1, reqPoints)} mode="challenge" heightClass="h-2" />
                    </div>
                  )}

                  {rw.unlockType === 'streak' && (
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] font-medium">
                        <span className="text-slate-500">Syarat Streak</span>
                        <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                          {Math.min(currentStreak, reqStreak)} / {reqStreak} hari
                        </span>
                      </div>
                      <ProgressBar value={currentStreak} max={Math.max(1, reqStreak)} mode="goal" customColor="#6366f1" heightClass="h-2" />
                    </div>
                  )}

                  {rw.unlockType === 'savings' && (
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] font-medium">
                        <span className="text-slate-500">Tabungan Reward</span>
                        <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatRupiah(saved)} / {formatRupiah(targetSave)}
                        </span>
                      </div>
                      <ProgressBar value={saved} max={Math.max(1, targetSave)} mode="goal" customColor="#10b981" heightClass="h-2" />
                    </div>
                  )}

                  {rw.claimed ? (
                    <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Sudah Dinikmati!
                    </div>
                  ) : isUnlocked ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleClaimReward(rw)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 py-2.5 text-xs font-bold text-white shadow-md shadow-amber-500/25 transition-all hover:brightness-105"
                    >
                      <Gift className="h-4 w-4" />
                      Klaim Self-Reward
                    </motion.button>
                  ) : rw.unlockType === 'savings' ? (
                    <button
                      type="button"
                      onClick={() => openDepositModal(rw.id, '15.000')}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tabung ke Reward Ini
                    </button>
                  ) : (
                    <div className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <Lock className="h-3.5 w-3.5" />
                      Belum Terbuka
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.section>

      {/* Modal Tambah Tantangan */}
      <AnimatePresence>
        {challengeModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setChallengeModalOpen(false)}
              className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs"
            />
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 16 }}
              onSubmit={handleCreateChallenge}
              className="relative w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Buat Tantangan Baru
                </h3>
                <button
                  type="button"
                  onClick={() => setChallengeModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input
                type="text"
                required
                placeholder="Judul tantangan (mis: Bawa Bekal 5 Hari)"
                value={chTitle}
                onChange={(e) => setChTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <textarea
                rows={2}
                placeholder="Deskripsi singkat tantangan..."
                value={chDesc}
                onChange={(e) => setChDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={chKind}
                  onChange={(e) => setChKind(e.target.value as ChallengeKind)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="custom">Misi Mandiri</option>
                  <option value="streak">Target Streak Harian</option>
                  <option value="no_spend">No-Spend Day</option>
                </select>
                <input
                  type="number"
                  min={10}
                  value={chPoints}
                  onChange={(e) => setChPoints(e.target.value)}
                  placeholder="Hadiah poin"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min={1}
                  value={chTarget}
                  onChange={(e) => setChTarget(e.target.value)}
                  placeholder="Target angka"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={chUnit}
                  onChange={(e) => setChUnit(e.target.value)}
                  placeholder="Satuan (hari/kali)"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-white hover:bg-amber-600"
              >
                Aktifkan Tantangan
              </button>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Tambah Self-Reward */}
      <AnimatePresence>
        {rewardModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRewardModalOpen(false)}
              className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs"
            />
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 16 }}
              onSubmit={handleCreateReward}
              className="relative w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Tambah Self-Reward
                </h3>
                <button
                  type="button"
                  onClick={() => setRewardModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input
                type="text"
                required
                placeholder="Nama hadiah (mis: Makan Ramen Favorit)"
                value={rwTitle}
                onChange={(e) => setRwTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="Estimasi harga (Rp)"
                value={rwCost}
                onChange={(e) => setRwCost(formatNumberInput(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                {(
                  [
                    { id: 'points', label: 'Poin' },
                    { id: 'savings', label: 'Tabungan' },
                    { id: 'streak', label: 'Streak' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRwUnlockType(opt.id)}
                    className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                      rwUnlockType === opt.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {rwUnlockType === 'points' && (
                <input
                  type="number"
                  min={10}
                  value={rwReqPoints}
                  onChange={(e) => setRwReqPoints(e.target.value)}
                  placeholder="Jumlah poin dibutuhkan"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              )}
              {rwUnlockType === 'streak' && (
                <input
                  type="number"
                  min={1}
                  value={rwReqStreak}
                  onChange={(e) => setRwReqStreak(e.target.value)}
                  placeholder="Jumlah hari streak dibutuhkan"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              )}
              <input
                type="text"
                placeholder="Catatan motivasi (opsional)"
                value={rwNote}
                onChange={(e) => setRwNote(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-white hover:bg-amber-600"
              >
                Simpan ke Katalog
              </button>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Setor Tabungan Reward */}
      <AnimatePresence>
        {depositRewardId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDepositRewardId(null)}
              className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs"
            />
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 16 }}
              onSubmit={handleConfirmDeposit}
              className="relative max-h-[90dvh] w-full max-w-sm space-y-4 overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-6 pb-safe-lg shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {depositRewardId === '__pocket__' ? 'Sisihkan ke Kantong Reward' : 'Tambah Tabungan Reward'}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {linkedWallet
                    ? `Tersambung ke ${linkedWallet.name} (dicatat sebagai Transfer Biasa)`
                    : linkedFund
                      ? `Tersambung ke target ${linkedFund.name}`
                      : 'Mode lokal — tautkan dompet agar sinkron ke saldo asli'}
                </p>
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={depositAmountInput}
                onChange={(e) => setDepositAmountInput(formatNumberInput(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 font-mono text-xl font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                autoFocus
              />
              {targetTransferWalletId && availableSourceWallets.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Ambil dari Dompet Asal (Transfer Biasa)
                  </label>
                  <select
                    value={depositSourceWalletId}
                    onChange={(e) => setDepositSourceWalletId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">Hanya perbarui catatan tanpa transfer</option>
                    {availableSourceWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({formatRupiah(walletBalances.get(w.id) ?? 0)})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Transfer antar dompet tidak dihitung sebagai pengeluaran sehingga bebas hitung ganda.
                  </p>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDepositRewardId(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Simpan Setoran
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Tautkan Kantong Self-Reward */}
      <AnimatePresence>
        {linkModalOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLinkModalOpen(false)}
              className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              className="relative max-h-[88dvh] w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-t-3xl border border-slate-200 bg-white p-5 pb-safe-lg shadow-2xl dark:border-slate-800 dark:bg-[#0b1120] sm:rounded-3xl sm:p-6"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <WalletIcon className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Tautkan Kantong Self-Reward
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Hubungkan ke dompet pribadi atau sinking fund agar saldo sinkron asli dan setiap setoran tercatat sebagai transfer biasa.
              </p>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    linkRewardPocket({});
                    setLinkModalOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-xs transition-colors ${
                    !isPocketLinked
                      ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">Mode Lokal (Simulasi)</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Saldo tercatat internal tanpa mengubah saldo dompet
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                    {formatRupiah(gam.rewardPocketBalance)}
                  </span>
                </button>

                {personalWallets.length > 0 && (
                  <p className="pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Dompet Pribadi
                  </p>
                )}
                {personalWallets.map((w) => {
                  const selected = linkedWallet?.id === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        linkRewardPocket({ type: 'wallet', walletId: w.id });
                        setLinkModalOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-xs transition-colors ${
                        selected
                          ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900'
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{w.name}</p>
                        <p className="text-[11px] capitalize text-slate-500 dark:text-slate-400">
                          {w.kind}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(walletBalances.get(w.id) ?? 0)}
                      </span>
                    </button>
                  );
                })}

                {personalFunds.length > 0 && (
                  <p className="pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Sinking Fund Pribadi
                  </p>
                )}
                {personalFunds.map((f) => {
                  const selected = linkedFund?.id === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        linkRewardPocket({ type: 'fund', fundId: f.id });
                        setLinkModalOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-xs transition-colors ${
                        selected
                          ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900'
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{f.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Target {formatRupiah(f.targetAmount)}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(f.currentAmount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Pilihan Klaim Reward Tabungan */}
      <AnimatePresence>
        {claimChoiceReward && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setClaimChoiceReward(null)}
              className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="relative w-full max-w-sm space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0b1120]"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Klaim &ldquo;{claimChoiceReward.title}&rdquo;
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Target tabungan sebesar{' '}
                  <strong className="font-mono text-slate-800 dark:text-slate-200">
                    {formatRupiah(claimChoiceReward.costAmount)}
                  </strong>{' '}
                  sudah tercapai. Bagaimana kamu ingin mencatatnya?
                </p>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleConfirmClaimChoice(true)}
                  className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  Catat sebagai pengeluaran nyata
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmClaimChoice(false)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Tandai klaim saja (saldo sudah terpisah)
                </button>
                <button
                  type="button"
                  onClick={() => setClaimChoiceReward(null)}
                  className="w-full py-1.5 text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  Batal
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
