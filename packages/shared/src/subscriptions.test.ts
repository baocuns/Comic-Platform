import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BillingCycle,
  PayoutMethod,
  SubscriptionRolloutMode,
  SubscriptionStatus,
  SubscriptionTier,
  SUBSCRIPTION_PLAN_CATALOG,
  DEFAULT_SUBSCRIPTION_FLAGS,
  resolveUserEntitlements,
  calculateDiscountedChapterUnlock,
  calculateWithdrawalQuote,
  applyXpMultiplier,
  maskAccountNumber,
  validatePayoutAccountInput,
  getPlanPriceVnd,
} from './index';

test('resolveUserEntitlements enforces rollout modes, tier flags, and expiration in O(1)', () => {
  const futureDate = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const pastDate = new Date(Date.now() - 86_400_000).toISOString();

  // Active PRO in SANDBOX resolves to PRO entitlements
  const proEnt = resolveUserEntitlements(
    { tier: SubscriptionTier.PRO, status: SubscriptionStatus.ACTIVE, currentPeriodEnd: futureDate },
    { ...DEFAULT_SUBSCRIPTION_FLAGS, mode: SubscriptionRolloutMode.SANDBOX },
  );
  assert.equal(proEnt.tier, SubscriptionTier.PRO);
  assert.equal(proEnt.reader.vipUnlockDiscountPercent, 20);
  assert.equal(proEnt.author.authorRevenuePercent, 82);

  // PREVIEW or DISABLED mode cleanly short-circuits to FREE
  const previewEnt = resolveUserEntitlements(
    { tier: SubscriptionTier.ULTRA, status: SubscriptionStatus.ACTIVE, currentPeriodEnd: futureDate },
    { ...DEFAULT_SUBSCRIPTION_FLAGS, mode: SubscriptionRolloutMode.PREVIEW },
  );
  assert.equal(previewEnt.tier, SubscriptionTier.FREE);
  assert.equal(previewEnt.reader.vipUnlockDiscountPercent, 0);

  const disabledEnt = resolveUserEntitlements(
    { tier: SubscriptionTier.PLUS, status: SubscriptionStatus.ACTIVE, currentPeriodEnd: futureDate },
    { ...DEFAULT_SUBSCRIPTION_FLAGS, mode: SubscriptionRolloutMode.DISABLED },
  );
  assert.equal(disabledEnt.tier, SubscriptionTier.FREE);

  // Expired subscription falls back to FREE
  const expiredEnt = resolveUserEntitlements(
    { tier: SubscriptionTier.ULTRA, status: SubscriptionStatus.ACTIVE, currentPeriodEnd: pastDate },
    { ...DEFAULT_SUBSCRIPTION_FLAGS, mode: SubscriptionRolloutMode.LIVE },
  );
  assert.equal(expiredEnt.tier, SubscriptionTier.FREE);

  // Disabled individual tier falls back to FREE
  const tierOffEnt = resolveUserEntitlements(
    { tier: SubscriptionTier.PRO, status: SubscriptionStatus.ACTIVE, currentPeriodEnd: futureDate },
    {
      ...DEFAULT_SUBSCRIPTION_FLAGS,
      mode: SubscriptionRolloutMode.LIVE,
      enabledTiers: { ...DEFAULT_SUBSCRIPTION_FLAGS.enabledTiers, [SubscriptionTier.PRO]: false },
    },
  );
  assert.equal(tierOffEnt.tier, SubscriptionTier.FREE);
});

test('calculateDiscountedChapterUnlock applies subscriber discount while subsidizing author revenue share', () => {
  const freeEnt = SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE].entitlements;
  const proEnt = SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.PRO].entitlements;
  const ultraEnt = SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.ULTRA].entitlements;

  // PRO buyer (20% off) unlocks 100 Xu chapter of ULTRA author (90% split)
  const quote = calculateDiscountedChapterUnlock({
    basePriceCoins: 100,
    buyerEntitlements: proEnt,
    authorEntitlements: ultraEnt,
  });
  assert.equal(quote.buyerCoinsToPay, 80);
  assert.equal(quote.discountPercentApplied, 20);
  assert.equal(quote.authorShareCoins, 90);
  assert.equal(quote.platformSubsidyCoins, 10);
  assert.equal(quote.usedFreePass, false);

  // ULTRA buyer uses 1 Free VIP Pass on 50 Xu chapter of FREE author (70% split)
  const passQuote = calculateDiscountedChapterUnlock({
    basePriceCoins: 50,
    buyerEntitlements: ultraEnt,
    authorEntitlements: freeEnt,
    useFreePass: true,
    freeVipPassesRemaining: 2,
  });
  assert.equal(passQuote.buyerCoinsToPay, 0);
  assert.equal(passQuote.usedFreePass, true);
  assert.equal(passQuote.authorShareCoins, 35);
  assert.equal(passQuote.platformSubsidyCoins, 35);
});

test('calculateWithdrawalQuote enforces per-tier minimum thresholds and fee percentages', () => {
  const freeEnt = SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE].entitlements;
  const ultraEnt = SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.ULTRA].entitlements;

  // FREE rejects below 500 Xu
  const belowMin = calculateWithdrawalQuote(200, freeEnt);
  assert.equal(belowMin.valid, false);

  // FREE 500 Xu => 3% fee = 15 Xu, net 485 Xu = 485,000 VND
  const freeOk = calculateWithdrawalQuote(500, freeEnt);
  assert.equal(freeOk.valid, true);
  assert.equal(freeOk.feeCoins, 15);
  assert.equal(freeOk.netCoins, 485);
  assert.equal(freeOk.netVnd, 485_000);

  // ULTRA 100 Xu => 0% fee = 0 Xu, net 100 Xu = 100,000 VND
  const ultraOk = calculateWithdrawalQuote(100, ultraEnt);
  assert.equal(ultraOk.valid, true);
  assert.equal(ultraOk.feeCoins, 0);
  assert.equal(ultraOk.netCoins, 100);
  assert.equal(ultraOk.netVnd, 100_000);
});

test('applyXpMultiplier, getPlanPriceVnd, and payout account validation work deterministically', () => {
  assert.equal(applyXpMultiplier(20, 1.25), 25);
  assert.equal(applyXpMultiplier(20, 2.0), 40);
  assert.equal(applyXpMultiplier(-10, 2.0), 0);

  assert.equal(getPlanPriceVnd(SubscriptionTier.PLUS, BillingCycle.MONTHLY), 49_000);
  assert.equal(getPlanPriceVnd(SubscriptionTier.PLUS, BillingCycle.ANNUAL), 490_000);

  assert.equal(maskAccountNumber('1029384756'), '•••••• 4756');
  const validBank = validatePayoutAccountInput({
    method: PayoutMethod.BANK_TRANSFER,
    providerName: 'Vietcombank',
    accountNumber: '1029 3847 56',
    accountHolder: 'NGUYEN MINH KHOI',
  });
  assert.equal(validBank.valid, true);
  assert.equal(validBank.accountNumber, '1029384756');

  const invalidBank = validatePayoutAccountInput({
    method: PayoutMethod.BANK_TRANSFER,
    providerName: 'V',
    accountNumber: '123',
    accountHolder: 'A',
  });
  assert.equal(invalidBank.valid, false);
});
