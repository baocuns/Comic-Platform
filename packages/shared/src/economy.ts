import { getCultivationInfo, xpRequiredForLevel, type CultivationRealm } from './cultivation';

export const MAX_LEVEL = 999;
export const MAX_SAFE_COIN_BALANCE = 1_000_000_000;
export const MAX_SAFE_XP_BALANCE = 1_000_000_000;
export const MIN_CHAPTER_PRICE_COINS = 1;
export const MAX_CHAPTER_PRICE_COINS = 100_000;
export const MIN_MEANINGFUL_COMMENT_LENGTH = 5;
export const MIN_READ_COMPLETION_RATIO = 0.6;

export const DAILY_REWARD_CAPS = {
  comment: 5,
  read_chapter: 25,
  bookmark: 10,
  rate: 5,
  follow: 10,
} as const;

export type DailyCappedSource = keyof typeof DAILY_REWARD_CAPS;

export const GAMIFICATION_CONFIG_BOUNDS: Record<string, { min: number; max: number }> = {
  xp_daily_login: { min: 0, max: 1000 },
  coin_daily_login: { min: 0, max: 1000 },
  xp_streak_bonus: { min: 0, max: 500 },
  coin_streak_7_bonus: { min: 0, max: 5000 },
  streak_max_days: { min: 1, max: 30 },
  xp_read_chapter: { min: 0, max: 1000 },
  coin_read_chapter: { min: 0, max: 500 },
  xp_comment: { min: 0, max: 500 },
  xp_rate: { min: 0, max: 500 },
  coin_rate: { min: 0, max: 500 },
  xp_bookmark: { min: 0, max: 500 },
  xp_follow: { min: 0, max: 500 },
  coin_level_up: { min: 0, max: 5000 },
  coin_welcome: { min: 0, max: 5000 },
  author_revenue_percent: { min: 0, max: 100 },
};

export const REWARD_SOURCE_LABELS: Record<string, string> = {
  unlock_chapter: 'Mở khóa chương VIP',
  daily_login: 'Điểm danh hàng ngày',
  daily_checkin: 'Điểm danh hàng ngày',
  quest_claim: 'Thưởng nhiệm vụ Tu Luyện',
  level_up: 'Thưởng đột phá cảnh giới',
  author_revenue: 'Doanh thu tác giả',
  welcome_bonus: 'Quà tân thủ',
  read_chapter: 'Thưởng đọc chương truyện',
  comment: 'Thưởng bình luận',
  comment_reward: 'Thưởng bình luận',
  rate: 'Thưởng đánh giá truyện',
  rating_reward: 'Thưởng đánh giá truyện',
  bookmark: 'Thưởng lưu truyện vào tủ sách',
  follow: 'Thưởng theo dõi tác giả',
  admin_grant: 'Điều chỉnh từ Quản trị viên',
  refund: 'Hoàn trả Xu',
  wallet_deposit: 'Nạp Xu vào ví',
  deposit_bonus: 'Xu thưởng gói nạp',
  subscription_stipend: 'Xu định kỳ gói thành viên',
  subscription_purchase: 'Thanh toán gói thành viên',
  earnings_convert: 'Chuyển doanh thu sang ví Xu',
  author_withdrawal: 'Rút doanh thu tác giả',
  withdrawal_refund: 'Hoàn trả Xu hủy/từ chối rút',
};

export function getRewardSourceLabel(source: string): string {
  return REWARD_SOURCE_LABELS[source] || source;
}

export interface VnPeriodKeys {
  dateStr: string;
  yesterdayStr: string;
  weekStr: string;
  dailyPeriodKey: string;
  weeklyPeriodKey: string;
  vnDayStartUtc: Date;
}

/**
 * Computes Vietnam timezone (UTC+7) day & ISO-week period keys along with
 * the exact UTC Date corresponding to 00:00:00+07:00 of that Vietnam day.
 */
export function getVnPeriodKeys(date: Date = new Date()): VnPeriodKeys {
  const vnOffsetMs = 7 * 60 * 60 * 1000;
  const vnMs = date.getTime() + vnOffsetMs;
  const vn = new Date(vnMs);
  const year = vn.getUTCFullYear();
  const month = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vn.getUTCDate()).padStart(2, '0');
  const dateStr = `${year}-${month}-${day}`;

  const vnMidnightMs = Date.UTC(year, vn.getUTCMonth(), vn.getUTCDate(), 0, 0, 0, 0);
  const vnDayStartUtc = new Date(vnMidnightMs - vnOffsetMs);

  const yesterdayVn = new Date(vnMidnightMs - 86_400_000);
  const yYear = yesterdayVn.getUTCFullYear();
  const yMonth = String(yesterdayVn.getUTCMonth() + 1).padStart(2, '0');
  const yDay = String(yesterdayVn.getUTCDate()).padStart(2, '0');
  const yesterdayStr = `${yYear}-${yMonth}-${yDay}`;

  // ISO week number in VN timezone
  const temp = new Date(Date.UTC(year, vn.getUTCMonth(), vn.getUTCDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  const weekStr = `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;

  return {
    dateStr,
    yesterdayStr,
    weekStr,
    dailyPeriodKey: `daily:${dateStr}`,
    weeklyPeriodKey: `weekly:${weekStr}`,
    vnDayStartUtc,
  };
}

export function clampSafeBalance(
  current: number,
  delta: number,
  maxBalance = MAX_SAFE_COIN_BALANCE,
): { nextBalance: number; appliedDelta: number } {
  const safeCurrent = Number.isFinite(current) ? Math.max(0, Math.min(maxBalance, Math.floor(current))) : 0;
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  const rawNext = safeCurrent + safeDelta;
  const nextBalance = Math.max(0, Math.min(maxBalance, rawNext));
  return {
    nextBalance,
    appliedDelta: nextBalance - safeCurrent,
  };
}

export interface LevelProgressionInput {
  level: number;
  experience: number;
  totalExperience: number;
  xpDelta: number;
  coinLevelUp: number;
}

export interface LevelProgressionResult {
  level: number;
  experience: number;
  totalExperience: number;
  appliedXpDelta: number;
  levelsGained: number;
  levelUpCoins: number;
  oldRealm: CultivationRealm;
  newRealm: CultivationRealm;
  realmChanged: boolean;
}

export function calculateLevelProgression(input: LevelProgressionInput): LevelProgressionResult {
  const startLevel = Math.max(1, Math.min(MAX_LEVEL, Math.floor(input.level || 1)));
  const startXp = Math.max(0, Math.floor(input.experience || 0));
  const startTotalXp = Math.max(0, Math.min(MAX_SAFE_XP_BALANCE, Math.floor(input.totalExperience || 0)));
  const safeCoinPerLevel = Math.max(0, Math.min(5000, Math.floor(input.coinLevelUp || 0)));

  const requestedXp = Number.isFinite(input.xpDelta) ? Math.max(0, Math.floor(input.xpDelta)) : 0;
  const { nextBalance: nextTotalXp, appliedDelta: appliedXpDelta } = clampSafeBalance(
    startTotalXp,
    requestedXp,
    MAX_SAFE_XP_BALANCE,
  );

  const oldRealm = getCultivationInfo(startLevel, startXp).realm;

  let newLevel = startLevel;
  let newXp = startXp + appliedXpDelta;
  let levelsGained = 0;

  while (newLevel < MAX_LEVEL) {
    const needed = xpRequiredForLevel(newLevel);
    if (newXp < needed) break;
    newXp -= needed;
    newLevel += 1;
    levelsGained += 1;
  }

  if (newLevel >= MAX_LEVEL) {
    newLevel = MAX_LEVEL;
    newXp = Math.min(newXp, xpRequiredForLevel(MAX_LEVEL));
  }

  const levelUpCoins = Math.min(MAX_SAFE_COIN_BALANCE, levelsGained * safeCoinPerLevel);
  const newRealm = getCultivationInfo(newLevel, newXp).realm;

  return {
    level: newLevel,
    experience: newXp,
    totalExperience: nextTotalXp,
    appliedXpDelta,
    levelsGained,
    levelUpCoins,
    oldRealm,
    newRealm,
    realmChanged: newRealm.index > oldRealm.index,
  };
}

export interface DailyCheckInInput {
  lastStreakDate: Date | string | null | undefined;
  currentStreak: number;
  now?: Date;
  baseXp: number;
  baseCoins: number;
  streakBonusXp: number;
  milestoneBonusCoins: number;
  maxStreakDays: number;
}

export interface DailyCheckInResult {
  alreadyCheckedIn: boolean;
  dateStr: string;
  streak: number;
  xpEarned: number;
  coinsEarned: number;
}

export function calculateDailyCheckIn(input: DailyCheckInInput): DailyCheckInResult {
  const now = input.now ?? new Date();
  const today = getVnPeriodKeys(now);
  const safeCurrentStreak = Math.max(0, Math.floor(input.currentStreak || 0));
  const safeMaxDays = Math.max(1, Math.min(30, Math.floor(input.maxStreakDays || 7)));

  let lastDateStr: string | null = null;
  if (input.lastStreakDate) {
    const parsed = input.lastStreakDate instanceof Date ? input.lastStreakDate : new Date(input.lastStreakDate);
    if (!Number.isNaN(parsed.getTime())) {
      lastDateStr = getVnPeriodKeys(parsed).dateStr;
    }
  }

  if (lastDateStr === today.dateStr) {
    return {
      alreadyCheckedIn: true,
      dateStr: today.dateStr,
      streak: Math.max(1, safeCurrentStreak),
      xpEarned: 0,
      coinsEarned: 0,
    };
  }

  const isConsecutive = lastDateStr === today.yesterdayStr;
  const nextStreak = isConsecutive ? (safeCurrentStreak >= safeMaxDays ? 1 : safeCurrentStreak + 1) : 1;

  const baseXp = Math.max(0, Math.floor(input.baseXp || 0));
  const baseCoins = Math.max(0, Math.floor(input.baseCoins || 0));
  const streakBonusXp = Math.max(0, Math.floor(input.streakBonusXp || 0));
  const milestoneBonusCoins = Math.max(0, Math.floor(input.milestoneBonusCoins || 0));

  const xpEarned = baseXp + (nextStreak > 1 ? streakBonusXp * (nextStreak - 1) : 0);
  const coinsEarned = baseCoins + (nextStreak === safeMaxDays ? milestoneBonusCoins : 0);

  return {
    alreadyCheckedIn: false,
    dateStr: today.dateStr,
    streak: nextStreak,
    xpEarned,
    coinsEarned,
  };
}

export function calculateAuthorRevenueShare(
  priceCoins: number,
  revenuePercent: number,
): { priceCoins: number; authorShare: number; platformFee: number } {
  const safePrice = Number.isFinite(priceCoins) ? Math.max(0, Math.floor(priceCoins)) : 0;
  const safePercent = Number.isFinite(revenuePercent) ? Math.max(0, Math.min(100, Math.floor(revenuePercent))) : 0;
  const authorShare = Math.min(safePrice, Math.floor((safePrice * safePercent) / 100));
  const platformFee = safePrice - authorShare;
  return { priceCoins: safePrice, authorShare, platformFee };
}

export function validateChapterPrice(
  isPremium: boolean,
  priceCoins?: unknown,
): { valid: true; priceCoins: number } | { valid: false; error: string } {
  if (!isPremium) {
    return { valid: true, priceCoins: 0 };
  }
  const num = Number(priceCoins);
  if (!Number.isSafeInteger(num) || num < MIN_CHAPTER_PRICE_COINS || num > MAX_CHAPTER_PRICE_COINS) {
    return {
      valid: false,
      error: `Giá chương VIP phải là số nguyên từ ${MIN_CHAPTER_PRICE_COINS} đến ${MAX_CHAPTER_PRICE_COINS.toLocaleString('vi-VN')} Xu`,
    };
  }
  return { valid: true, priceCoins: num };
}

export function validateGamificationConfigUpdates(
  updates: Array<{ key: string; value: unknown }>,
): { valid: true; normalized: Array<{ key: string; value: number }> } | { valid: false; error: string } {
  if (!Array.isArray(updates) || updates.length === 0) {
    return { valid: false, error: 'Danh sách cấu hình cập nhật không được để trống' };
  }
  if (updates.length > 50) {
    return { valid: false, error: 'Số lượng cấu hình cập nhật vượt quá giới hạn cho phép' };
  }

  const normalized: Array<{ key: string; value: number }> = [];
  for (const item of updates) {
    if (!item || typeof item.key !== 'string') {
      return { valid: false, error: 'Khóa cấu hình không hợp lệ' };
    }
    const bounds = GAMIFICATION_CONFIG_BOUNDS[item.key];
    if (!bounds) {
      return { valid: false, error: `Cấu hình "${item.key}" không được phép chỉnh sửa` };
    }
    const rawNum = typeof item.value === 'string' && item.value.trim() !== '' ? Number(item.value) : item.value;
    if (typeof rawNum !== 'number' || !Number.isSafeInteger(rawNum)) {
      return { valid: false, error: `Giá trị của "${item.key}" phải là số nguyên hợp lệ` };
    }
    if (rawNum < bounds.min || rawNum > bounds.max) {
      return {
        valid: false,
        error: `Giá trị của "${item.key}" phải nằm trong khoảng ${bounds.min} đến ${bounds.max}`,
      };
    }
    normalized.push({ key: item.key, value: rawNum });
  }

  return { valid: true, normalized };
}

export function isEligibleForReadReward(input: {
  lastPage: number;
  totalPages: number;
  isCompleted?: boolean;
  isOwnComic?: boolean;
}): boolean {
  if (input.isOwnComic) return false;
  if (input.isCompleted) return true;
  const safeTotal = Math.max(1, Math.floor(input.totalPages || 1));
  const safePage = Math.max(0, Math.floor(input.lastPage || 0));
  if (safeTotal <= 1) return safePage >= 1;
  return safePage >= Math.ceil(safeTotal * MIN_READ_COMPLETION_RATIO);
}

export function isEligibleForCommentReward(content: string): boolean {
  if (typeof content !== 'string') return false;
  // Strip sticker shortcodes like [sticker:cat-happy] and collapse whitespace
  const stripped = content
    .replace(/\[sticker:[a-zA-Z0-9_-]+\]/g, '')
    .replace(/\s+/g, '')
    .trim();
  return stripped.length >= MIN_MEANINGFUL_COMMENT_LENGTH;
}

export function verifyCoinLedgerIntegrity(
  transactions: Array<{ amount: number; balanceAfter: number }>,
  initialBalance: number,
  expectedFinalBalance: number,
): { valid: boolean; discrepancies: string[] } {
  const discrepancies: string[] = [];
  let running = initialBalance;
  for (let i = 0; i < transactions.length; i += 1) {
    const tx = transactions[i];
    running += tx.amount;
    if (running < 0) {
      discrepancies.push(`Giao dịch #${i} khiến số dư âm (${running})`);
    }
    if (running !== tx.balanceAfter) {
      discrepancies.push(`Giao dịch #${i} lệch balanceAfter: kỳ vọng ${running}, thực tế ${tx.balanceAfter}`);
    }
  }
  if (running !== expectedFinalBalance) {
    discrepancies.push(`Số dư cuối lệch: kỳ vọng ${expectedFinalBalance}, thực tế ${running}`);
  }
  return { valid: discrepancies.length === 0, discrepancies };
}
