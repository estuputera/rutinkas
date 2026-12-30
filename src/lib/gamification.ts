import confetti from 'canvas-confetti';
import type {
  Challenge,
  FinanceState,
  GamificationState,
  Transaction,
} from '../types/finance.ts';
import { formatRupiah, getCurrentMonthKey, getTodayISO } from './format.ts';

export interface UserLevelInfo {
  level: number;
  title: string;
  badgeColor: string;
  minPoints: number;
  nextLevelPoints: number;
  progressPercent: number;
}

const LEVELS: Array<{ level: number; title: string; min: number; max: number; badgeColor: string }> = [
  { level: 1, title: 'Beginner', min: 0, max: 150, badgeColor: '#64748b' },
  { level: 2, title: 'Saver', min: 150, max: 350, badgeColor: '#10b981' },
  { level: 3, title: 'Smart Planner', min: 350, max: 650, badgeColor: '#6366f1' },
  { level: 4, title: 'Money Master', min: 650, max: 1200, badgeColor: '#f59e0b' },
];

export function computeUserLevel(points: number): UserLevelInfo {
  const safePts = Math.max(0, points);
  let active = LEVELS[0];
  for (const lvl of LEVELS) {
    if (safePts >= lvl.min) {
      active = lvl;
    }
  }
  const span = Math.max(1, active.max - active.min);
  const progressPercent =
    active.level === LEVELS[LEVELS.length - 1].level && safePts >= active.max
      ? 100
      : Math.min(100, Math.round(((safePts - active.min) / span) * 100));

  return {
    level: active.level,
    title: active.title,
    badgeColor: active.badgeColor,
    minPoints: active.min,
    nextLevelPoints: active.max,
    progressPercent,
  };
}

function dateOffsetFrom(baseISO: string, daysOffset: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
  dt.setDate(dt.getDate() + daysOffset);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function computeCurrentStreak(loggedDates: string[], allowFreezeGap = false): {
  currentStreak: number;
  loggedToday: boolean;
  needsFreeze: boolean;
} {
  if (!loggedDates.length) {
    return { currentStreak: 0, loggedToday: false, needsFreeze: false };
  }

  const dateSet = new Set(loggedDates);
  const today = getTodayISO();
  const loggedToday = dateSet.has(today);
  const yesterday = dateOffsetFrom(today, -1);
  const loggedYesterday = dateSet.has(yesterday);

  let streak = 0;
  let cursor = loggedToday ? today : loggedYesterday ? yesterday : '';
  let usedGap = false;

  if (!cursor && allowFreezeGap) {
    const twoDaysAgo = dateOffsetFrom(today, -2);
    if (dateSet.has(twoDaysAgo)) {
      cursor = twoDaysAgo;
      usedGap = true;
    }
  }

  if (!cursor) {
    return { currentStreak: 0, loggedToday: false, needsFreeze: false };
  }

  while (dateSet.has(cursor)) {
    streak += 1;
    cursor = dateOffsetFrom(cursor, -1);
  }

  const needsFreeze = !loggedToday && !loggedYesterday && usedGap;
  return { currentStreak: streak, loggedToday, needsFreeze };
}

export interface WeekDayStatus {
  iso: string;
  label: string;
  dayNum: string;
  logged: boolean;
  isToday: boolean;
}

const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function getWeeklyCalendar(loggedDates: string[]): WeekDayStatus[] {
  const dateSet = new Set(loggedDates);
  const today = getTodayISO();
  const days: WeekDayStatus[] = [];

  for (let offset = -6; offset <= 0; offset += 1) {
    const iso = dateOffsetFrom(today, offset);
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
    days.push({
      iso,
      label: DAY_LABELS[dt.getDay()],
      dayNum: String(d),
      logged: dateSet.has(iso),
      isToday: offset === 0,
    });
  }

  return days;
}

export interface ChallengeEvaluation {
  progress: number;
  target: number;
  isComplete: boolean;
  mode: 'auto' | 'daily_checkin';
  verificationLabel: string;
  statusHint: string;
  canCheckInToday: boolean;
  alreadyCheckedInToday: boolean;
  blockedReason?: string;
  actionHint?: {
    label: string;
    action: 'log_tx' | 'transfer_savings' | 'open_transactions' | 'open_introspection';
  };
}

const JAJAN_REGEX =
  /\b(jajan|snack|kopi|coffee|boba|teh|cemilan|camilan|kafe|cafe|minuman|es krim|ice cream|gorengan|martabak|chatime|kenangan|fore|starbucks)\b/i;
const NONGKRONG_REGEX =
  /\b(nongkrong|hangout|cafe|kafe|coffee shop|kopi|bar|billiard|karaoke|pub|lounge|warkop|ngopi bareng)\b/i;
const ONLINE_SHOP_REGEX =
  /\b(shopee|tokopedia|tokped|lazada|blibli|tiktok shop|olshop|checkout|e-commerce|bukalapak|zalora)\b/i;
const SAVINGS_NOTE_REGEX =
  /\b(tabung|tabungan|sisih|setor|darurat|reward|target|invest|sinking|cadangan)\b/i;

/**
 * Engine verifikasi tantangan anti-curang:
 * - Tantangan berbasis data (streak, budget, jajan, tabungan, review) dihitung 100% otomatis dari transaksi nyata.
 * - Tantangan kebiasaan harian hanya bisa check-in 1x per hari kalender DAN melewati cek pelanggaran transaksi hari ini.
 */
export function evaluateChallenge(
  challenge: Challenge,
  state: Pick<FinanceState, 'gamification' | 'transactions' | 'wallets' | 'categories' | 'introspection'>,
): ChallengeEvaluation {
  const target = Math.max(1, challenge.targetValue);
  if (challenge.status === 'claimed') {
    return {
      progress: target,
      target,
      isComplete: true,
      mode: 'auto',
      verificationLabel: 'Terverifikasi',
      statusHint: 'Poin hadiah sudah diklaim.',
      canCheckInToday: false,
      alreadyCheckedInToday: true,
    };
  }

  const todayISO = getTodayISO();
  const monthKey = getCurrentMonthKey();
  const last7Dates = new Set(getWeeklyCalendar([]).map((d) => d.iso));
  const loggedSet = new Set(state.gamification.loggedDates);
  const { currentStreak, loggedToday } = computeCurrentStreak(state.gamification.loggedDates, false);

  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const walletMap = new Map(state.wallets.map((w) => [w.id, w]));

  const loggedLast7Count = Array.from(last7Dates).filter((iso) => loggedSet.has(iso)).length;
  const personalExpensesLast7 = state.transactions.filter(
    (tx) => tx.type === 'pengeluaran' && tx.workspace === 'pribadi' && last7Dates.has(tx.date),
  );
  const personalExpensesToday = state.transactions.filter(
    (tx) => tx.type === 'pengeluaran' && tx.workspace === 'pribadi' && tx.date === todayISO,
  );
  const personalExpensesMonth = state.transactions.filter(
    (tx) => tx.type === 'pengeluaran' && tx.workspace === 'pribadi' && tx.date.startsWith(monthKey),
  );

  // 1. Disiplin Mencatat / Streak
  if (challenge.id === 'ch_disiplin_mencatat' || challenge.kind === 'streak') {
    const progress = Math.min(target, currentStreak);
    return {
      progress,
      target,
      isComplete: currentStreak >= target,
      mode: 'auto',
      verificationLabel: 'Auto-Verifikasi Streak',
      statusHint: loggedToday
        ? `Streak aktif ${currentStreak}/${target} hari berturut-turut.`
        : `Streak ${currentStreak}/${target} hari · catat minimal 1 transaksi hari ini.`,
      canCheckInToday: false,
      alreadyCheckedInToday: loggedToday,
      actionHint: !loggedToday
        ? { label: 'Catat Transaksi Hari Ini', action: 'log_tx' }
        : undefined,
    };
  }

  // 2. Weekly Budget Control (Maks Rp250.000 / minggu)
  if (challenge.id === 'ch_weekly_budget') {
    const weeklyTotal = personalExpensesLast7.reduce((sum, tx) => sum + tx.amount, 0);
    const limit = 250_000;
    const exceeded = weeklyTotal > limit;
    const isComplete = !exceeded && loggedLast7Count >= target;
    return {
      progress: exceeded ? 0 : Math.min(target, loggedLast7Count),
      target,
      isComplete,
      mode: 'auto',
      verificationLabel: 'Auto-Verifikasi Transaksi',
      statusHint: `7 hari terakhir: ${formatRupiah(weeklyTotal)} / ${formatRupiah(limit)} · ${loggedLast7Count}/${target} hari aktif.`,
      canCheckInToday: false,
      alreadyCheckedInToday: false,
      blockedReason: exceeded
        ? `Pengeluaran 7 hari terakhir (${formatRupiah(weeklyTotal)}) melebihi batas ${formatRupiah(limit)}.`
        : undefined,
    };
  }

  // 3. No Jajan Berlebihan (Jajan maks Rp25.000 / minggu)
  if (challenge.id === 'ch_no_jajan') {
    const jajanTotal = personalExpensesLast7
      .filter((tx) => {
        const catName = tx.categoryId ? catMap.get(tx.categoryId)?.name ?? '' : '';
        return JAJAN_REGEX.test(`${tx.note} ${catName}`);
      })
      .reduce((sum, tx) => sum + tx.amount, 0);
    const limit = 25_000;
    const exceeded = jajanTotal > limit;
    const isComplete = !exceeded && loggedLast7Count >= target;
    return {
      progress: exceeded ? 0 : Math.min(target, loggedLast7Count),
      target,
      isComplete,
      mode: 'auto',
      verificationLabel: 'Auto-Verifikasi Transaksi',
      statusHint: `Jajan 7 hari terakhir: ${formatRupiah(jajanTotal)} / ${formatRupiah(limit)} · ${loggedLast7Count}/${target} hari aktif.`,
      canCheckInToday: false,
      alreadyCheckedInToday: false,
      blockedReason: exceeded
        ? `Pengeluaran jajan 7 hari terakhir (${formatRupiah(jajanTotal)}) melebihi batas ${formatRupiah(limit)}.`
        : undefined,
    };
  }

  // 4. Monthly Spending Cap (Maks Rp1.000.000 / bulan)
  if (challenge.id === 'ch_monthly_cap' || challenge.kind === 'budget_cap') {
    const monthlyTotal = personalExpensesMonth.reduce((sum, tx) => sum + tx.amount, 0);
    const limit = 1_000_000;
    const loggedThisMonthCount = state.gamification.loggedDates.filter((d) =>
      d.startsWith(monthKey),
    ).length;
    const todayDay = Number(todayISO.slice(8, 10)) || 1;
    const cutOffDay = state.introspection.cutOffDay || 25;
    const exceeded = monthlyTotal > limit;
    const enoughTrackRecord =
      loggedThisMonthCount >= 14 || (todayDay >= cutOffDay && loggedThisMonthCount >= 7);
    const isComplete = !exceeded && enoughTrackRecord;

    return {
      progress: isComplete ? target : 0,
      target,
      isComplete,
      mode: 'auto',
      verificationLabel: 'Auto-Verifikasi Bulanan',
      statusHint: `Bulan ini: ${formatRupiah(monthlyTotal)} / ${formatRupiah(limit)} · ${loggedThisMonthCount} hari tercatat (min. 14 hari atau cut-off tgl ${cutOffDay}).`,
      canCheckInToday: false,
      alreadyCheckedInToday: false,
      blockedReason: exceeded
        ? `Pengeluaran bulan ini (${formatRupiah(monthlyTotal)}) melebihi batas ${formatRupiah(limit)}.`
        : undefined,
    };
  }

  // 5. Saving Challenge (Sisihkan Rp50.000 — verifikasi dari transfer tabungan nyata bulan ini)
  if (challenge.id === 'ch_saving_50k' || challenge.unitLabel === 'Rp') {
    const savedThisMonth = state.transactions
      .filter((tx) => tx.date.startsWith(monthKey) && tx.type === 'transfer')
      .filter((tx) => {
        const toWallet = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
        return toWallet?.kind === 'tabungan' || SAVINGS_NOTE_REGEX.test(tx.note);
      })
      .reduce((sum, tx) => sum + tx.amount, 0);

    const progress = Math.min(target, savedThisMonth);
    return {
      progress,
      target,
      isComplete: savedThisMonth >= target,
      mode: 'auto',
      verificationLabel: 'Auto-Verifikasi Tabungan',
      statusHint: `Transfer tabungan bulan ini: ${formatRupiah(savedThisMonth)} / ${formatRupiah(target)}.`,
      canCheckInToday: false,
      alreadyCheckedInToday: false,
      actionHint:
        savedThisMonth < target
          ? { label: 'Catat Transfer Tabungan', action: 'transfer_savings' }
          : undefined,
    };
  }

  // 6. Financial Review (Evaluasi seluruh transaksi mingguan)
  if (challenge.id === 'ch_financial_review') {
    const txLast7Count = state.transactions.filter((tx) => last7Dates.has(tx.date)).length;
    const reviewedThisMonth =
      state.introspection.monthlyReviewDoneMonth === monthKey ||
      state.introspection.snapshots.some((s) => s.monthKey === monthKey);
    const isComplete = txLast7Count > 0 && reviewedThisMonth;

    return {
      progress: isComplete ? 1 : 0,
      target: 1,
      isComplete,
      mode: 'auto',
      verificationLabel: 'Auto-Verifikasi Evaluasi',
      statusHint:
        txLast7Count === 0
          ? 'Catat minimal 1 transaksi dalam 7 hari terakhir sebelum evaluasi.'
          : reviewedThisMonth
            ? `Evaluasi terverifikasi (${txLast7Count} transaksi 7 hari terakhir).`
            : `${txLast7Count} transaksi 7 hari terakhir siap dievaluasi. Tandai "Evaluasi Keuangan" atau catat Snapshot Net Worth.`,
      canCheckInToday: false,
      alreadyCheckedInToday: false,
      actionHint: !isComplete
        ? {
            label: txLast7Count === 0 ? 'Catat Transaksi Dulu' : 'Buka Introspeksi',
            action: txLast7Count === 0 ? 'log_tx' : 'open_introspection',
          }
        : undefined,
    };
  }

  // 7. No-Spend Day (Auto)
  if (challenge.kind === 'no_spend') {
    const daysWithExpense = new Set(personalExpensesLast7.map((tx) => tx.date));
    const noSpendCount = Array.from(last7Dates).filter(
      (iso) => loggedSet.has(iso) && !daysWithExpense.has(iso),
    ).length;
    return {
      progress: Math.min(target, noSpendCount),
      target,
      isComplete: noSpendCount >= target,
      mode: 'auto',
      verificationLabel: 'Auto-Verifikasi Transaksi',
      statusHint: `${noSpendCount}/${target} hari tanpa pengeluaran pribadi (7 hari terakhir).`,
      canCheckInToday: false,
      alreadyCheckedInToday: false,
    };
  }

  // 8. Project Save (Auto)
  if (challenge.kind === 'project_save') {
    const workIncome = state.transactions
      .filter((tx) => tx.date.startsWith(monthKey))
      .filter((tx) => tx.type === 'pemasukan' && tx.workspace === 'pekerjaan')
      .reduce((sum, tx) => sum + tx.amount, 0);
    const estimatedSaved = Math.round(workIncome * 0.2);
    return {
      progress: Math.min(target, estimatedSaved),
      target,
      isComplete: estimatedSaved >= target,
      mode: 'auto',
      verificationLabel: 'Auto-Verifikasi Proyek',
      statusHint: `Estimasi sisihan 20% proyek bulan ini: ${formatRupiah(estimatedSaved)}.`,
      canCheckInToday: false,
      alreadyCheckedInToday: false,
    };
  }

  // 9. Tantangan Kebiasaan Harian (Anti-Curang: 1x check-in per tanggal + cek transaksi hari ini)
  const uniqueCheckedDates = Array.from(new Set(challenge.checkedDates ?? []));
  const progress = Math.min(target, uniqueCheckedDates.length);
  const alreadyCheckedInToday = uniqueCheckedDates.includes(todayISO);

  let blockedReason: string | undefined;

  if (challenge.id === 'ch_no_nongkrong') {
    const violation = personalExpensesToday.find((tx) => NONGKRONG_REGEX.test(tx.note));
    if (violation) {
      blockedReason = `Terdeteksi transaksi nongkrong/kafe hari ini ("${violation.note}").`;
    }
  } else if (challenge.id === 'ch_digital_detox') {
    const violation = personalExpensesToday.find((tx) => ONLINE_SHOP_REGEX.test(tx.note));
    if (violation) {
      blockedReason = `Terdeteksi transaksi belanja online hari ini ("${violation.note}").`;
    }
  } else if (challenge.id === 'ch_makan_hemat') {
    const todayFood = personalExpensesToday
      .filter((tx) => {
        const catName = tx.categoryId ? catMap.get(tx.categoryId)?.name.toLowerCase() ?? '' : '';
        return catName.includes('makan') || /\b(makan|kopi|minum|resto|warteg|nasi|bakso)\b/i.test(tx.note);
      })
      .reduce((sum, tx) => sum + tx.amount, 0);
    if (todayFood > 50_000) {
      blockedReason = `Pengeluaran makan hari ini (${formatRupiah(todayFood)}) melebihi batas hemat Rp50.000.`;
    }
  } else if (challenge.id === 'ch_no_impulsive') {
    const bigDiscretionary = personalExpensesToday.find((tx) => {
      const catName = tx.categoryId ? catMap.get(tx.categoryId)?.name.toLowerCase() ?? '' : '';
      return (catName.includes('hiburan') || catName.includes('belanja')) && tx.amount > 100_000;
    });
    const earlyWishlistBuy = (state.introspection.wishlistItems ?? []).find(
      (item) => item.status === 'bought' && item.decidedAt === todayISO && todayISO < item.unlockDate,
    );
    if (earlyWishlistBuy) {
      blockedReason = `Wishlist "${earlyWishlistBuy.title}" dibeli sebelum masa tunggu selesai.`;
    } else if (bigDiscretionary) {
      blockedReason = `Terdeteksi belanja non-esensial > Rp100.000 hari ini ("${bigDiscretionary.note}").`;
    }
  }

  const isComplete = progress >= target;
  const canCheckInToday = !isComplete && !alreadyCheckedInToday && !blockedReason;

  return {
    progress,
    target,
    isComplete,
    mode: 'daily_checkin',
    verificationLabel: 'Check-In Harian (Maks 1x/hari)',
    statusHint: blockedReason
      ? blockedReason
      : alreadyCheckedInToday
        ? `Check-in hari ini tercatat (${progress}/${target} ${challenge.unitLabel}). Kembali besok!`
        : `${progress}/${target} ${challenge.unitLabel} terverifikasi · 1x check-in per hari.`,
    canCheckInToday,
    alreadyCheckedInToday,
    blockedReason,
  };
}

/**
 * Helper kompatibilitas untuk menghitung progres tantangan secara cepat
 */
export function computeChallengeProgress(
  challenge: Challenge,
  gamification: GamificationState,
  transactions: Transaction[],
): number {
  if (challenge.status === 'claimed') return challenge.targetValue;
  const { currentStreak } = computeCurrentStreak(gamification.loggedDates, false);
  if (challenge.kind === 'streak') return Math.min(challenge.targetValue, currentStreak);
  return Math.min(challenge.targetValue, (challenge.checkedDates ?? []).length || challenge.currentValue);
}

export function triggerConfetti(palette: 'gold' | 'celebration' = 'celebration') {
  try {
    const colors =
      palette === 'gold'
        ? ['#f59e0b', '#fbbf24', '#fde68a', '#10b981', '#ffffff']
        : ['#10b981', '#6366f1', '#f59e0b', '#f43f5e', '#38bdf8'];

    confetti({
      particleCount: 80,
      spread: 68,
      origin: { y: 0.62 },
      colors,
      disableForReducedMotion: true,
    });
    window.setTimeout(() => {
      confetti({
        particleCount: 45,
        angle: 60,
        spread: 55,
        origin: { x: 0.15, y: 0.7 },
        colors,
        disableForReducedMotion: true,
      });
      confetti({
        particleCount: 45,
        angle: 120,
        spread: 55,
        origin: { x: 0.85, y: 0.7 },
        colors,
        disableForReducedMotion: true,
      });
    }, 180);
  } catch {
    // Abaikan jika canvas confetti tidak didukung environment tertentu
  }
}
