import {
  BillingCycle,
  PayoutMethod,
  SubscriptionRolloutMode,
  SubscriptionStatus,
  SubscriptionTier,
} from './enums';
import { calculateAuthorRevenueShare } from './economy';

export const XU_TO_VND_RATE = 1000;
export const ANNUAL_DISCOUNT_PERCENT = 17;

export type ArtworkQualityTier = 'STANDARD' | 'HD' | 'LOSSLESS';
export type StickerTier = 'STANDARD' | 'PLUS' | 'ANIMATED' | 'ALL_PATRON';
export type ModerationPriorityTier = 'STANDARD' | 'ELEVATED' | 'FAST_TRACK' | 'DEDICATED';

export interface ReaderEntitlements {
  monthlyCoinStipend: number;
  vipUnlockDiscountPercent: number;
  monthlyFreeVipPasses: number;
  xpMultiplier: number;
  monthlyStreakShields: number;
  earlyAccessHours: number;
  adFree: boolean;
  artworkQuality: ArtworkQualityTier;
  cloudReaderPresets: boolean;
  maxBookmarks: number; // -1 = unlimited
  stickerTier: StickerTier;
  prioritySupport: boolean;
}

export interface AuthorEntitlements {
  authorRevenuePercent: number;
  minWithdrawalCoins: number;
  withdrawalFeePercent: number;
  monthlyWithdrawalLimit: number;
  withdrawalSlaLabel: string;
  maxActiveComics: number; // -1 = unlimited
  maxUploadSizeMb: number;
  scheduledChaptersLimit: number; // -1 = unlimited
  moderationPriority: ModerationPriorityTier;
  monthlySpotlightBoosts: number;
  analyticsRetentionDays: number;
  collaboratorSeats: number;
}

export interface SubscriptionEntitlements {
  tier: SubscriptionTier;
  reader: ReaderEntitlements;
  author: AuthorEntitlements;
}

export interface SubscriptionPlanDefinition {
  tier: SubscriptionTier;
  name: string;
  tagline: string;
  targetAudience: string;
  monthlyPriceVnd: number;
  annualPriceVnd: number;
  highlightBadge?: string;
  displayOrder: number;
  entitlements: SubscriptionEntitlements;
}

export interface DepositPackageDefinition {
  code: string;
  label: string;
  amountVnd: number;
  baseCoins: number;
  bonusCoins: number;
  popular?: boolean;
}

export const DEPOSIT_PACKAGES: readonly DepositPackageDefinition[] = [
  {
    code: 'pack_50',
    label: 'Gói Khởi Đầu',
    amountVnd: 50_000,
    baseCoins: 50,
    bonusCoins: 0,
  },
  {
    code: 'pack_100',
    label: 'Gói Độc Giả',
    amountVnd: 100_000,
    baseCoins: 100,
    bonusCoins: 5,
  },
  {
    code: 'pack_250',
    label: 'Gói Tụ Linh',
    amountVnd: 250_000,
    baseCoins: 250,
    bonusCoins: 20,
    popular: true,
  },
  {
    code: 'pack_500',
    label: 'Gói Kim Đan',
    amountVnd: 500_000,
    baseCoins: 500,
    bonusCoins: 55,
  },
  {
    code: 'pack_1000',
    label: 'Gói Đại Thừa',
    amountVnd: 1_000_000,
    baseCoins: 1000,
    bonusCoins: 150,
  },
] as const;

export const DEPOSIT_PACKAGE_MAP: Readonly<Record<string, DepositPackageDefinition>> = Object.freeze(
  Object.fromEntries(DEPOSIT_PACKAGES.map((pkg) => [pkg.code, pkg])),
);

export const SUBSCRIPTION_PLAN_CATALOG: Readonly<Record<SubscriptionTier, SubscriptionPlanDefinition>> = Object.freeze({
  [SubscriptionTier.FREE]: {
    tier: SubscriptionTier.FREE,
    name: 'OWOC Free',
    tagline: 'Khởi đầu đọc truyện và sáng tác miễn phí',
    targetAudience: 'Độc giả phổ thông & tác giả mới gia nhập',
    monthlyPriceVnd: 0,
    annualPriceVnd: 0,
    displayOrder: 0,
    entitlements: {
      tier: SubscriptionTier.FREE,
      reader: {
        monthlyCoinStipend: 0,
        vipUnlockDiscountPercent: 0,
        monthlyFreeVipPasses: 0,
        xpMultiplier: 1.0,
        monthlyStreakShields: 0,
        earlyAccessHours: 0,
        adFree: false,
        artworkQuality: 'STANDARD',
        cloudReaderPresets: false,
        maxBookmarks: 100,
        stickerTier: 'STANDARD',
        prioritySupport: false,
      },
      author: {
        authorRevenuePercent: 70,
        minWithdrawalCoins: 500,
        withdrawalFeePercent: 3,
        monthlyWithdrawalLimit: 2,
        withdrawalSlaLabel: '3–5 ngày làm việc',
        maxActiveComics: 3,
        maxUploadSizeMb: 5,
        scheduledChaptersLimit: 0,
        moderationPriority: 'STANDARD',
        monthlySpotlightBoosts: 0,
        analyticsRetentionDays: 30,
        collaboratorSeats: 1,
      },
    },
  },
  [SubscriptionTier.PLUS]: {
    tier: SubscriptionTier.PLUS,
    name: 'OWOC Plus',
    tagline: 'Đọc không quảng cáo, thưởng Xu định kỳ và mở rộng giới hạn sáng tác',
    targetAudience: 'Độc giả thường xuyên & tác giả độc lập',
    monthlyPriceVnd: 49_000,
    annualPriceVnd: 490_000,
    displayOrder: 1,
    entitlements: {
      tier: SubscriptionTier.PLUS,
      reader: {
        monthlyCoinStipend: 60,
        vipUnlockDiscountPercent: 10,
        monthlyFreeVipPasses: 0,
        xpMultiplier: 1.25,
        monthlyStreakShields: 1,
        earlyAccessHours: 0,
        adFree: true,
        artworkQuality: 'HD',
        cloudReaderPresets: false,
        maxBookmarks: 500,
        stickerTier: 'PLUS',
        prioritySupport: false,
      },
      author: {
        authorRevenuePercent: 75,
        minWithdrawalCoins: 300,
        withdrawalFeePercent: 2,
        monthlyWithdrawalLimit: 4,
        withdrawalSlaLabel: '2–3 ngày làm việc',
        maxActiveComics: 10,
        maxUploadSizeMb: 10,
        scheduledChaptersLimit: 5,
        moderationPriority: 'ELEVATED',
        monthlySpotlightBoosts: 1,
        analyticsRetentionDays: 90,
        collaboratorSeats: 1,
      },
    },
  },
  [SubscriptionTier.PRO]: {
    tier: SubscriptionTier.PRO,
    name: 'OWOC Pro',
    tagline: 'Ưu đãi mở khóa mạnh, đọc sớm 12 giờ và chia sẻ doanh thu 82% cho tác giả',
    targetAudience: 'Độc giả sưu tầm & tác giả ra chương đều đặn',
    monthlyPriceVnd: 119_000,
    annualPriceVnd: 1_190_000,
    highlightBadge: 'Phổ biến nhất',
    displayOrder: 2,
    entitlements: {
      tier: SubscriptionTier.PRO,
      reader: {
        monthlyCoinStipend: 180,
        vipUnlockDiscountPercent: 20,
        monthlyFreeVipPasses: 0,
        xpMultiplier: 1.5,
        monthlyStreakShields: 3,
        earlyAccessHours: 12,
        adFree: true,
        artworkQuality: 'LOSSLESS',
        cloudReaderPresets: true,
        maxBookmarks: 2000,
        stickerTier: 'ANIMATED',
        prioritySupport: false,
      },
      author: {
        authorRevenuePercent: 82,
        minWithdrawalCoins: 150,
        withdrawalFeePercent: 1,
        monthlyWithdrawalLimit: 8,
        withdrawalSlaLabel: '24–48 giờ',
        maxActiveComics: 30,
        maxUploadSizeMb: 20,
        scheduledChaptersLimit: 30,
        moderationPriority: 'FAST_TRACK',
        monthlySpotlightBoosts: 3,
        analyticsRetentionDays: 365,
        collaboratorSeats: 2,
      },
    },
  },
  [SubscriptionTier.ULTRA]: {
    tier: SubscriptionTier.ULTRA,
    name: 'OWOC Ultra',
    tagline: 'Đặc quyền cao nhất: 450 Xu/tháng, 2 vé VIP miễn phí, 90% doanh thu & 0% phí rút',
    targetAudience: 'Người bảo trợ & nhóm sáng tác chuyên nghiệp',
    monthlyPriceVnd: 249_000,
    annualPriceVnd: 2_490_000,
    highlightBadge: 'Tối ưu nhất',
    displayOrder: 3,
    entitlements: {
      tier: SubscriptionTier.ULTRA,
      reader: {
        monthlyCoinStipend: 450,
        vipUnlockDiscountPercent: 30,
        monthlyFreeVipPasses: 2,
        xpMultiplier: 2.0,
        monthlyStreakShields: 7,
        earlyAccessHours: 24,
        adFree: true,
        artworkQuality: 'LOSSLESS',
        cloudReaderPresets: true,
        maxBookmarks: -1,
        stickerTier: 'ALL_PATRON',
        prioritySupport: true,
      },
      author: {
        authorRevenuePercent: 90,
        minWithdrawalCoins: 100,
        withdrawalFeePercent: 0,
        monthlyWithdrawalLimit: 15,
        withdrawalSlaLabel: 'Ưu tiên dưới 24 giờ',
        maxActiveComics: -1,
        maxUploadSizeMb: 35,
        scheduledChaptersLimit: -1,
        moderationPriority: 'DEDICATED',
        monthlySpotlightBoosts: 6,
        analyticsRetentionDays: 730,
        collaboratorSeats: 5,
      },
    },
  },
});

export const SUBSCRIPTION_PLAN_LIST: readonly SubscriptionPlanDefinition[] = Object.freeze([
  SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE],
  SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.PLUS],
  SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.PRO],
  SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.ULTRA],
]);

export interface SystemSubscriptionFlags {
  mode: SubscriptionRolloutMode;
  enabledTiers: Record<SubscriptionTier, boolean>;
  depositsEnabled: boolean;
  withdrawalsEnabled: boolean;
}

export const DEFAULT_SUBSCRIPTION_FLAGS: SystemSubscriptionFlags = Object.freeze({
  mode: SubscriptionRolloutMode.SANDBOX,
  enabledTiers: {
    [SubscriptionTier.FREE]: true,
    [SubscriptionTier.PLUS]: true,
    [SubscriptionTier.PRO]: true,
    [SubscriptionTier.ULTRA]: true,
  },
  depositsEnabled: true,
  withdrawalsEnabled: true,
});

export interface ActiveSubscriptionInput {
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  currentPeriodEnd: string | Date;
}

/**
 * O(1) deterministic entitlement resolver.
 * Short-circuits cleanly to FREE entitlements when subscriptions are disabled,
 * in preview-only mode, expired, or the user's tier is toggled off.
 */
export function resolveUserEntitlements(
  subscription: ActiveSubscriptionInput | null | undefined,
  flags: SystemSubscriptionFlags = DEFAULT_SUBSCRIPTION_FLAGS,
  now: Date = new Date(),
): SubscriptionEntitlements {
  if (
    flags.mode === SubscriptionRolloutMode.DISABLED ||
    flags.mode === SubscriptionRolloutMode.PREVIEW ||
    !subscription
  ) {
    return SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE].entitlements;
  }

  const isStatusEntitled =
    subscription.status === SubscriptionStatus.ACTIVE ||
    subscription.status === SubscriptionStatus.TRIALING ||
    subscription.status === SubscriptionStatus.CANCELLED;

  if (!isStatusEntitled) {
    return SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE].entitlements;
  }

  const periodEndMs =
    subscription.currentPeriodEnd instanceof Date
      ? subscription.currentPeriodEnd.getTime()
      : new Date(subscription.currentPeriodEnd).getTime();

  if (!Number.isFinite(periodEndMs) || periodEndMs <= now.getTime()) {
    return SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE].entitlements;
  }

  const tier = subscription.tier;
  if (tier === SubscriptionTier.FREE || !flags.enabledTiers[tier]) {
    return SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE].entitlements;
  }

  const plan = SUBSCRIPTION_PLAN_CATALOG[tier];
  return plan ? plan.entitlements : SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE].entitlements;
}

export function getPlanPriceVnd(tier: SubscriptionTier, billingCycle: BillingCycle): number {
  const plan = SUBSCRIPTION_PLAN_CATALOG[tier];
  if (!plan) return 0;
  return billingCycle === BillingCycle.ANNUAL ? plan.annualPriceVnd : plan.monthlyPriceVnd;
}

export interface DiscountedChapterUnlockInput {
  basePriceCoins: number;
  buyerEntitlements: SubscriptionEntitlements;
  authorEntitlements: SubscriptionEntitlements;
  defaultAuthorRevenuePercent?: number;
  useFreePass?: boolean;
  freeVipPassesRemaining?: number;
}

export interface DiscountedChapterUnlockQuote {
  basePriceCoins: number;
  buyerCoinsToPay: number;
  discountPercentApplied: number;
  usedFreePass: boolean;
  authorShareCoins: number;
  authorRevenuePercentApplied: number;
  platformSubsidyCoins: number;
}

/**
 * Calculates VIP chapter unlock pricing with subscriber discounts / Ultra Free Passes.
 * Author royalties are always calculated from `basePriceCoins` using the higher of
 * platform default or author's subscription tier split so subscriber discounts never
 * penalize creators.
 */
export function calculateDiscountedChapterUnlock(
  input: DiscountedChapterUnlockInput,
): DiscountedChapterUnlockQuote {
  const basePrice = Math.max(0, Math.floor(input.basePriceCoins || 0));
  const defaultPct =
    typeof input.defaultAuthorRevenuePercent === 'number' && Number.isFinite(input.defaultAuthorRevenuePercent)
      ? Math.max(0, Math.min(100, Math.floor(input.defaultAuthorRevenuePercent)))
      : 70;
  const authorPct = Math.max(defaultPct, input.authorEntitlements.author.authorRevenuePercent);
  const { authorShare } = calculateAuthorRevenueShare(basePrice, authorPct);

  const canUsePass =
    Boolean(input.useFreePass) &&
    input.buyerEntitlements.reader.monthlyFreeVipPasses > 0 &&
    (input.freeVipPassesRemaining ?? 0) > 0;

  if (canUsePass) {
    return {
      basePriceCoins: basePrice,
      buyerCoinsToPay: 0,
      discountPercentApplied: 100,
      usedFreePass: true,
      authorShareCoins: authorShare,
      authorRevenuePercentApplied: authorPct,
      platformSubsidyCoins: Math.max(0, authorShare),
    };
  }

  const discountPct = Math.max(
    0,
    Math.min(50, Math.floor(input.buyerEntitlements.reader.vipUnlockDiscountPercent || 0)),
  );
  const discountCoins = Math.floor((basePrice * discountPct) / 100);
  const buyerCoinsToPay = basePrice > 0 ? Math.max(1, basePrice - discountCoins) : 0;
  const platformSubsidyCoins = Math.max(0, authorShare - buyerCoinsToPay);

  return {
    basePriceCoins: basePrice,
    buyerCoinsToPay,
    discountPercentApplied: discountPct,
    usedFreePass: false,
    authorShareCoins: authorShare,
    authorRevenuePercentApplied: authorPct,
    platformSubsidyCoins,
  };
}

export interface WithdrawalQuoteResult {
  valid: boolean;
  error?: string;
  grossCoins: number;
  feePercent: number;
  feeCoins: number;
  netCoins: number;
  netVnd: number;
  minWithdrawalCoins: number;
  slaLabel: string;
}

export function calculateWithdrawalQuote(
  grossCoinsInput: number,
  authorEntitlements: SubscriptionEntitlements,
): WithdrawalQuoteResult {
  const minCoins = authorEntitlements.author.minWithdrawalCoins;
  const feePct = authorEntitlements.author.withdrawalFeePercent;
  const slaLabel = authorEntitlements.author.withdrawalSlaLabel;

  if (!Number.isFinite(grossCoinsInput) || !Number.isInteger(grossCoinsInput) || grossCoinsInput <= 0) {
    return {
      valid: false,
      error: 'Số Xu muốn rút phải là số nguyên dương hợp lệ',
      grossCoins: 0,
      feePercent: feePct,
      feeCoins: 0,
      netCoins: 0,
      netVnd: 0,
      minWithdrawalCoins: minCoins,
      slaLabel,
    };
  }

  if (grossCoinsInput < minCoins) {
    return {
      valid: false,
      error: `Số Xu rút tối thiểu ở gói ${SUBSCRIPTION_PLAN_CATALOG[authorEntitlements.tier].name} là ${minCoins.toLocaleString('vi-VN')} Xu`,
      grossCoins: grossCoinsInput,
      feePercent: feePct,
      feeCoins: 0,
      netCoins: 0,
      netVnd: 0,
      minWithdrawalCoins: minCoins,
      slaLabel,
    };
  }

  const feeCoins = Math.floor((grossCoinsInput * feePct) / 100);
  const netCoins = Math.max(0, grossCoinsInput - feeCoins);
  const netVnd = netCoins * XU_TO_VND_RATE;

  return {
    valid: true,
    grossCoins: grossCoinsInput,
    feePercent: feePct,
    feeCoins,
    netCoins,
    netVnd,
    minWithdrawalCoins: minCoins,
    slaLabel,
  };
}

export function applyXpMultiplier(baseXp: number, multiplier: number): number {
  const safeBase = Number.isFinite(baseXp) ? Math.max(0, Math.floor(baseXp)) : 0;
  const safeMult = Number.isFinite(multiplier) ? Math.max(1, Math.min(3, multiplier)) : 1;
  return Math.round(safeBase * safeMult);
}

export function maskAccountNumber(raw: string): string {
  const cleaned = raw.replace(/\s+/g, '');
  if (cleaned.length <= 4) return cleaned;
  return `${'•'.repeat(Math.min(8, cleaned.length - 4))} ${cleaned.slice(-4)}`;
}

export function validatePayoutAccountInput(input: {
  method: PayoutMethod;
  providerName: string;
  accountNumber: string;
  accountHolder: string;
}): { valid: boolean; error?: string; providerName: string; accountNumber: string; accountHolder: string } {
  const providerName = (input.providerName || '').trim();
  const accountNumber = (input.accountNumber || '').replace(/\s+/g, '');
  const accountHolder = (input.accountHolder || '').trim();

  if (input.method !== PayoutMethod.BANK_TRANSFER && input.method !== PayoutMethod.E_WALLET) {
    return { valid: false, error: 'Phương thức nhận tiền không hợp lệ', providerName, accountNumber, accountHolder };
  }
  if (providerName.length < 2 || providerName.length > 80) {
    return { valid: false, error: 'Tên ngân hàng hoặc ví điện tử phải từ 2 đến 80 ký tự', providerName, accountNumber, accountHolder };
  }
  if (!/^[0-9A-Za-z]{6,24}$/.test(accountNumber)) {
    return { valid: false, error: 'Số tài khoản / số ví phải gồm 6–24 ký tự chữ hoặc số', providerName, accountNumber, accountHolder };
  }
  if (accountHolder.length < 2 || accountHolder.length > 100) {
    return { valid: false, error: 'Tên chủ tài khoản phải từ 2 đến 100 ký tự', providerName, accountNumber, accountHolder };
  }
  return { valid: true, providerName, accountNumber, accountHolder };
}
