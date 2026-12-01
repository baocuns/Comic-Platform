import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LEVEL,
  MAX_SAFE_COIN_BALANCE,
  MAX_SAFE_XP_BALANCE,
  calculateAuthorRevenueShare,
  calculateDailyCheckIn,
  calculateLevelProgression,
  clampSafeBalance,
  getVnPeriodKeys,
  isEligibleForCommentReward,
  isEligibleForReadReward,
  validateChapterPrice,
  validateGamificationConfigUpdates,
  verifyCoinLedgerIntegrity,
} from './economy';
import { xpRequiredForLevel } from './cultivation';

test('calculateLevelProgression handles multi-level breakthroughs and realm transitions', () => {
  // Level 1 needs 100 XP, Level 2 needs 135 XP, Level 3 needs 182 XP -> 450 XP gives +3 levels (Lv 4 Luyện Khí)
  const res = calculateLevelProgression({
    level: 1,
    experience: 0,
    totalExperience: 0,
    xpDelta: 450,
    coinLevelUp: 15,
  });

  assert.equal(res.level, 4);
  assert.equal(res.levelsGained, 3);
  assert.equal(res.levelUpCoins, 45);
  assert.equal(res.experience, 450 - xpRequiredForLevel(1) - xpRequiredForLevel(2) - xpRequiredForLevel(3));
  assert.equal(res.totalExperience, 450);
  assert.equal(res.realmChanged, true);
  assert.equal(res.oldRealm.name, 'Phàm Nhân');
  assert.equal(res.newRealm.name, 'Luyện Khí');
});

test('calculateLevelProgression clamps negative XP, MAX_LEVEL, and integer overflow', () => {
  const neg = calculateLevelProgression({
    level: 5,
    experience: 50,
    totalExperience: 1000,
    xpDelta: -500,
    coinLevelUp: 15,
  });
  assert.equal(neg.appliedXpDelta, 0);
  assert.equal(neg.level, 5);
  assert.equal(neg.experience, 50);

  const capped = calculateLevelProgression({
    level: MAX_LEVEL,
    experience: 0,
    totalExperience: MAX_SAFE_XP_BALANCE - 10,
    xpDelta: 999_999,
    coinLevelUp: 15,
  });
  assert.equal(capped.level, MAX_LEVEL);
  assert.equal(capped.levelsGained, 0);
  assert.equal(capped.levelUpCoins, 0);
  assert.equal(capped.totalExperience, MAX_SAFE_XP_BALANCE);
  assert.equal(capped.appliedXpDelta, 10);
});

test('calculateDailyCheckIn enforces Vietnam timezone (UTC+7), consecutive streaks, missed-day reset, and cycle wrap', () => {
  // 2026-06-10 01:30 VN = 2026-06-09 18:30 UTC
  const todayVnEarly = new Date('2026-06-09T18:30:00.000Z');
  // 2026-06-09 23:00 VN = 2026-06-09 16:00 UTC (same UTC date, DIFFERENT VN date!)
  const yesterdayVnLate = new Date('2026-06-09T16:00:00.000Z');

  assert.equal(getVnPeriodKeys(todayVnEarly).dateStr, '2026-06-10');
  assert.equal(getVnPeriodKeys(yesterdayVnLate).dateStr, '2026-06-09');

  const consecutive = calculateDailyCheckIn({
    lastStreakDate: yesterdayVnLate,
    currentStreak: 3,
    now: todayVnEarly,
    baseXp: 15,
    baseCoins: 5,
    streakBonusXp: 5,
    milestoneBonusCoins: 25,
    maxStreakDays: 7,
  });
  assert.equal(consecutive.alreadyCheckedIn, false);
  assert.equal(consecutive.streak, 4);
  assert.equal(consecutive.xpEarned, 15 + 3 * 5);
  assert.equal(consecutive.coinsEarned, 5);

  // Day 7 milestone earns baseCoins + milestoneBonusCoins
  const day7 = calculateDailyCheckIn({
    lastStreakDate: yesterdayVnLate,
    currentStreak: 6,
    now: todayVnEarly,
    baseXp: 15,
    baseCoins: 5,
    streakBonusXp: 5,
    milestoneBonusCoins: 25,
    maxStreakDays: 7,
  });
  assert.equal(day7.streak, 7);
  assert.equal(day7.coinsEarned, 30);

  // Same VN day -> already checked in
  const duplicate = calculateDailyCheckIn({
    lastStreakDate: todayVnEarly,
    currentStreak: 4,
    now: new Date('2026-06-10T04:00:00.000Z'), // 11:00 VN on 2026-06-10
    baseXp: 15,
    baseCoins: 5,
    streakBonusXp: 5,
    milestoneBonusCoins: 25,
    maxStreakDays: 7,
  });
  assert.equal(duplicate.alreadyCheckedIn, true);
  assert.equal(duplicate.xpEarned, 0);
  assert.equal(duplicate.coinsEarned, 0);

  // Missed 2 days -> streak resets to 1
  const missed = calculateDailyCheckIn({
    lastStreakDate: new Date('2026-06-07T05:00:00.000Z'),
    currentStreak: 6,
    now: todayVnEarly,
    baseXp: 15,
    baseCoins: 5,
    streakBonusXp: 5,
    milestoneBonusCoins: 25,
    maxStreakDays: 7,
  });
  assert.equal(missed.alreadyCheckedIn, false);
  assert.equal(missed.streak, 1);
  assert.equal(missed.coinsEarned, 5);

  // Day 7 -> Day 1 cycle rollover
  const wrapped = calculateDailyCheckIn({
    lastStreakDate: yesterdayVnLate,
    currentStreak: 7,
    now: todayVnEarly,
    baseXp: 15,
    baseCoins: 5,
    streakBonusXp: 5,
    milestoneBonusCoins: 25,
    maxStreakDays: 7,
  });
  assert.equal(wrapped.streak, 1);
});

test('calculateAuthorRevenueShare floors deterministically and preserves priceCoins invariant', () => {
  const split = calculateAuthorRevenueShare(15, 70);
  assert.equal(split.authorShare, 10); // Math.floor(10.5) = 10, never rounds up
  assert.equal(split.platformFee, 5);
  assert.equal(split.authorShare + split.platformFee, 15);

  const clamped = calculateAuthorRevenueShare(20, 150);
  assert.equal(clamped.authorShare, 20);
  assert.equal(clamped.platformFee, 0);
});

test('validateChapterPrice and validateGamificationConfigUpdates reject invalid/out-of-range payloads', () => {
  assert.equal(validateChapterPrice(false, 999).valid, true);
  const freeRes = validateChapterPrice(false, 999);
  if (freeRes.valid) assert.equal(freeRes.priceCoins, 0);

  assert.equal(validateChapterPrice(true, 0).valid, false);
  assert.equal(validateChapterPrice(true, -10).valid, false);
  assert.equal(validateChapterPrice(true, 15.5).valid, false);
  assert.equal(validateChapterPrice(true, 200_000).valid, false);
  assert.equal(validateChapterPrice(true, 15).valid, true);

  assert.equal(validateGamificationConfigUpdates([]).valid, false);
  assert.equal(validateGamificationConfigUpdates([{ key: 'evil_key', value: 100 }]).valid, false);
  assert.equal(validateGamificationConfigUpdates([{ key: 'coin_daily_login', value: -5 }]).valid, false);
  assert.equal(validateGamificationConfigUpdates([{ key: 'coin_daily_login', value: 999_999 }]).valid, false);
  assert.equal(validateGamificationConfigUpdates([{ key: 'coin_daily_login', value: 12.5 }]).valid, false);
  assert.equal(validateGamificationConfigUpdates([{ key: 'author_revenue_percent', value: 120 }]).valid, false);

  const ok = validateGamificationConfigUpdates([
    { key: 'coin_daily_login', value: 10 },
    { key: 'author_revenue_percent', value: 75 },
  ]);
  assert.equal(ok.valid, true);
});

test('anti-abuse eligibility rules for read chapters and comments', () => {
  // Reading page 1 of 6 is NOT enough to earn read reward
  assert.equal(isEligibleForReadReward({ lastPage: 1, totalPages: 6, isCompleted: false, isOwnComic: false }), false);
  assert.equal(isEligibleForReadReward({ lastPage: 3, totalPages: 6, isCompleted: false, isOwnComic: false }), false);
  // Page 4 of 6 (>= 60%) or completed IS eligible
  assert.equal(isEligibleForReadReward({ lastPage: 4, totalPages: 6, isCompleted: false, isOwnComic: false }), true);
  assert.equal(isEligibleForReadReward({ lastPage: 1, totalPages: 6, isCompleted: true, isOwnComic: false }), true);
  // Own comic is never eligible
  assert.equal(isEligibleForReadReward({ lastPage: 6, totalPages: 6, isCompleted: true, isOwnComic: true }), false);

  // Short / spam / sticker-only comments are NOT eligible for XP
  assert.equal(isEligibleForCommentReward('.'), false);
  assert.equal(isEligibleForCommentReward('   hi  '), false);
  assert.equal(isEligibleForCommentReward('[sticker:cat-happy] [sticker:wave]'), false);
  assert.equal(isEligibleForCommentReward('Truyện hay quá!'), true);
});

test('clampSafeBalance and verifyCoinLedgerIntegrity enforce non-negative and exact ledger math', () => {
  assert.deepEqual(clampSafeBalance(10, -50), { nextBalance: 0, appliedDelta: -10 });
  assert.deepEqual(clampSafeBalance(MAX_SAFE_COIN_BALANCE - 5, 100), {
    nextBalance: MAX_SAFE_COIN_BALANCE,
    appliedDelta: 5,
  });

  const okLedger = verifyCoinLedgerIntegrity(
    [
      { amount: 30, balanceAfter: 30 },
      { amount: 15, balanceAfter: 45 },
      { amount: -15, balanceAfter: 30 },
    ],
    0,
    30,
  );
  assert.equal(okLedger.valid, true);

  const badLedger = verifyCoinLedgerIntegrity(
    [
      { amount: 30, balanceAfter: 30 },
      { amount: -15, balanceAfter: 20 },
    ],
    0,
    20,
  );
  assert.equal(badLedger.valid, false);
  assert.ok(badLedger.discrepancies.length > 0);
});
