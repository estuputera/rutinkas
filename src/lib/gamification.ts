import confetti from 'canvas-confetti';
import type { Challenge, GamificationState, Transaction } from '../types/finance.ts';
import { getCurrentMonthKey, getTodayISO } from './format.ts';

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

/**
 * Menghitung progres tantangan secara dinamis berdasarkan data transaksi & streak nyata
 */
export function computeChallengeProgress(
  challenge: Challenge,
  gamification: GamificationState,
  transactions: Transaction[],
): number {
  if (challenge.status === 'claimed') return challenge.targetValue;

  const { currentStreak } = computeCurrentStreak(gamification.loggedDates, false);
  const monthKey = getCurrentMonthKey();

  if (challenge.kind === 'streak') {
    return Math.max(challenge.currentValue, currentStreak);
  }

  if (challenge.kind === 'no_spend') {
    // Hitung jumlah hari tanpa pengeluaran pribadi di bulan ini (dalam rentang 7 hari terakhir)
    const recentDays = getWeeklyCalendar([]).map((d) => d.iso);
    const daysWithExpense = new Set(
      transactions
        .filter((tx) => tx.type === 'pengeluaran' && tx.workspace === 'pribadi')
        .map((tx) => tx.date),
    );
    const loggedSet = new Set(gamification.loggedDates);
    const noSpendCount = recentDays.filter((iso) => loggedSet.has(iso) && !daysWithExpense.has(iso)).length;
    return Math.max(challenge.currentValue, noSpendCount);
  }

  if (challenge.kind === 'project_save') {
    const workIncome = transactions
      .filter((tx) => tx.date.startsWith(monthKey))
      .filter((tx) => tx.type === 'pemasukan' && tx.workspace === 'pekerjaan')
      .reduce((sum, tx) => sum + tx.amount, 0);
    const estimatedSaved = Math.round(workIncome * 0.2);
    return Math.max(challenge.currentValue, estimatedSaved);
  }

  return challenge.currentValue;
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
