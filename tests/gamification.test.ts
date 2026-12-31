import { describe, expect, it } from 'vitest';
import {
  computeChallengeProgress,
  computeCurrentStreak,
  computeUserLevel,
  evaluateChallenge,
} from '../src/lib/gamification.ts';
import { getTodayISO } from '../src/lib/format.ts';
import type { Challenge, FinanceState, GamificationState } from '../src/types/finance.ts';

describe('gamification', () => {
  it('computes user levels accurately', () => {
    expect(computeUserLevel(0).level).toBe(1);
    expect(computeUserLevel(200).title).toBe('Saver');
    expect(computeUserLevel(400).title).toBe('Smart Planner');
    expect(computeUserLevel(1500).progressPercent).toBe(100);
  });

  it('computes current streak with today logged', () => {
    const today = getTodayISO();
    const res = computeCurrentStreak([today], false);
    expect(res.loggedToday).toBe(true);
    expect(res.currentStreak).toBe(1);
  });

  it('computes streak challenge progress without unused transactions parameter', () => {
    const today = getTodayISO();
    const ch: Challenge = {
      id: 'ch_disiplin_mencatat',
      title: 'Disiplin Mencatat',
      description: 'Catat transaksi 7 hari berturut-turut',
      kind: 'streak',
      targetValue: 7,
      currentValue: 0,
      unitLabel: 'hari',
      rewardPoints: 30,
      status: 'active',
    };

    const g: GamificationState = {
      points: 0,
      streakFreezes: 1,
      maxStreak: 1,
      loggedDates: [today],
      challenges: [ch],
      rewards: [],
      rewardPocketBalance: 0,
    };

    expect(computeChallengeProgress(ch, g)).toBe(1);

    const evaluation = evaluateChallenge(ch, {
      gamification: g,
      transactions: [],
      wallets: [],
      categories: [],
      introspection: {
        cutOffDay: 25,
        monthlySpendingCap: 1_000_000,
        monthlySurplusTarget: 100_000,
        monthlyInvestTarget: 100_000,
        netWorthSnapshots: [],
        journalEntries: [],
        auditChecks: {
          noHighInterestDebt: false,
          emergencyFund: false,
          separateWorkAccount: false,
          trackedSubscriptions: false,
        },
      },
    } as unknown as Pick<FinanceState, 'gamification' | 'transactions' | 'wallets' | 'categories' | 'introspection'>);

    expect(evaluation.progress).toBe(1);
    expect(evaluation.target).toBe(7);
    expect(evaluation.isComplete).toBe(false);
  });
});
