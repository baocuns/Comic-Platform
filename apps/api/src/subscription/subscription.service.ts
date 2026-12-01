import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import {
  BillingCycle,
  DEFAULT_SUBSCRIPTION_FLAGS,
  MAX_SAFE_COIN_BALANCE,
  SUBSCRIPTION_PLAN_CATALOG,
  SUBSCRIPTION_PLAN_LIST,
  SubscriptionEntitlements,
  SubscriptionRolloutMode,
  SubscriptionStatus,
  SubscriptionTier,
  SystemSubscriptionFlags,
  clampSafeBalance,
  getPlanPriceVnd,
  resolveUserEntitlements,
} from 'shared';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { SandboxPaymentProvider } from './payment-provider.interface';

const FLAGS_KEY = 'subscriptions_rollout_flags';
const FLAGS_REDIS_KEY = 'system:subscription_flags';
const ENTITLEMENT_TTL_SEC = 60;

@Injectable()
export class SubscriptionService implements OnModuleInit {
  private readonly logger = new Logger(SubscriptionService.name);
  private readonly paymentProvider = new SandboxPaymentProvider();
  private cachedFlags: SystemSubscriptionFlags = { ...DEFAULT_SUBSCRIPTION_FLAGS };
  private flagsLoadedAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async onModuleInit() {
    try {
      await this.seedPlansAndFlags();
    } catch (err) {
      this.logger.warn(`Subscription init deferred: ${(err as Error).message}`);
    }
  }

  private async seedPlansAndFlags() {
    for (const plan of SUBSCRIPTION_PLAN_LIST) {
      await this.prisma.subscriptionPlan.upsert({
        where: { tier: plan.tier },
        update: {
          name: plan.name,
          monthlyPriceVnd: plan.monthlyPriceVnd,
          annualPriceVnd: plan.annualPriceVnd,
          entitlements: plan.entitlements as unknown as object,
          displayOrder: plan.displayOrder,
        },
        create: {
          tier: plan.tier,
          name: plan.name,
          monthlyPriceVnd: plan.monthlyPriceVnd,
          annualPriceVnd: plan.annualPriceVnd,
          entitlements: plan.entitlements as unknown as object,
          isActive: true,
          displayOrder: plan.displayOrder,
        },
      });
    }

    const existing = await this.prisma.systemFeatureFlag.findUnique({ where: { key: FLAGS_KEY } });
    if (!existing) {
      await this.prisma.systemFeatureFlag.create({
        data: {
          key: FLAGS_KEY,
          value: DEFAULT_SUBSCRIPTION_FLAGS as unknown as object,
          description: 'Subscription rollout mode, enabled tiers, and wallet toggles',
        },
      });
    }
    await this.loadFlags();
  }

  async loadFlags(): Promise<SystemSubscriptionFlags> {
    const row = await this.prisma.systemFeatureFlag.findUnique({ where: { key: FLAGS_KEY } });
    if (row && row.value && typeof row.value === 'object') {
      const val = row.value as Partial<SystemSubscriptionFlags>;
      this.cachedFlags = {
        mode: val.mode ?? DEFAULT_SUBSCRIPTION_FLAGS.mode,
        enabledTiers: {
          ...DEFAULT_SUBSCRIPTION_FLAGS.enabledTiers,
          ...(val.enabledTiers || {}),
        },
        depositsEnabled: val.depositsEnabled ?? true,
        withdrawalsEnabled: val.withdrawalsEnabled ?? true,
      };
    } else {
      this.cachedFlags = { ...DEFAULT_SUBSCRIPTION_FLAGS };
    }
    this.flagsLoadedAt = Date.now();
    await this.redis.set(FLAGS_REDIS_KEY, this.cachedFlags, 120).catch(() => {});
    return this.cachedFlags;
  }

  async getFlags(): Promise<SystemSubscriptionFlags> {
    if (Date.now() - this.flagsLoadedAt < 30_000) {
      return this.cachedFlags;
    }
    const fromRedis = await this.redis.get<SystemSubscriptionFlags>(FLAGS_REDIS_KEY).catch(() => null);
    if (fromRedis) {
      this.cachedFlags = fromRedis;
      this.flagsLoadedAt = Date.now();
      return this.cachedFlags;
    }
    return this.loadFlags();
  }

  async updateFlags(patch: Partial<SystemSubscriptionFlags>): Promise<SystemSubscriptionFlags> {
    const current = await this.getFlags();
    const validModes = Object.values(SubscriptionRolloutMode);
    if (patch.mode && !validModes.includes(patch.mode)) {
      throw new BadRequestException('Chế độ kích hoạt gói không hợp lệ');
    }
    const next: SystemSubscriptionFlags = {
      mode: patch.mode ?? current.mode,
      enabledTiers: {
        ...current.enabledTiers,
        ...(patch.enabledTiers || {}),
        [SubscriptionTier.FREE]: true,
      },
      depositsEnabled: patch.depositsEnabled ?? current.depositsEnabled,
      withdrawalsEnabled: patch.withdrawalsEnabled ?? current.withdrawalsEnabled,
    };

    await this.prisma.systemFeatureFlag.upsert({
      where: { key: FLAGS_KEY },
      update: { value: next as unknown as object },
      create: {
        key: FLAGS_KEY,
        value: next as unknown as object,
        description: 'Subscription rollout mode, enabled tiers, and wallet toggles',
      },
    });
    this.cachedFlags = next;
    this.flagsLoadedAt = Date.now();
    await this.redis.set(FLAGS_REDIS_KEY, next, 120).catch(() => {});
    return next;
  }

  async invalidateUserEntitlementCache(userId: string) {
    await this.redis.del(`entitlements:${userId}`).catch(() => {});
  }

  /**
   * High-efficiency O(1) entitlement lookup cached in Redis (60s TTL).
   */
  async getEffectiveEntitlements(userId: string): Promise<SubscriptionEntitlements> {
    const flags = await this.getFlags();
    if (
      flags.mode === SubscriptionRolloutMode.DISABLED ||
      flags.mode === SubscriptionRolloutMode.PREVIEW
    ) {
      return SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE].entitlements;
    }

    const cacheKey = `entitlements:${userId}`;
    const cached = await this.redis.get<SubscriptionEntitlements>(cacheKey).catch(() => null);
    if (cached && cached.tier && flags.enabledTiers[cached.tier]) {
      return cached;
    }

    const activeSub = await this.prisma.userSubscription.findFirst({
      where: {
        userId,
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING, SubscriptionStatus.CANCELLED] },
        currentPeriodEnd: { gt: new Date() },
      },
      orderBy: { currentPeriodEnd: 'desc' },
    });

    const resolved = resolveUserEntitlements(
      activeSub
        ? {
            tier: activeSub.tier as SubscriptionTier,
            status: activeSub.status as SubscriptionStatus,
            currentPeriodEnd: activeSub.currentPeriodEnd,
          }
        : null,
      flags,
    );

    await this.redis.set(cacheKey, resolved, ENTITLEMENT_TTL_SEC).catch(() => {});
    return resolved;
  }

  async getCatalogForUser(userId?: string) {
    const flags = await this.getFlags();
    const activeSub = userId
      ? await this.prisma.userSubscription.findFirst({
          where: { userId },
          orderBy: { createdAt: 'desc' },
        })
      : null;

    const effectiveEntitlements = userId
      ? await this.getEffectiveEntitlements(userId)
      : SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE].entitlements;

    return {
      flags,
      plans: SUBSCRIPTION_PLAN_LIST,
      currentSubscription: activeSub
        ? {
            id: activeSub.id,
            tier: activeSub.tier as SubscriptionTier,
            billingCycle: activeSub.billingCycle as BillingCycle,
            status: activeSub.status as SubscriptionStatus,
            provider: activeSub.provider,
            priceVnd: activeSub.priceVnd,
            currentPeriodStart: activeSub.currentPeriodStart.toISOString(),
            currentPeriodEnd: activeSub.currentPeriodEnd.toISOString(),
            cancelAtPeriodEnd: activeSub.cancelAtPeriodEnd,
            freeVipPassesRemaining: activeSub.freeVipPassesRemaining,
            streakShieldsRemaining: activeSub.streakShieldsRemaining,
            createdAt: activeSub.createdAt.toISOString(),
          }
        : null,
      effectiveEntitlements,
      onWaitlist: false,
    };
  }

  async checkoutSubscription(
    userId: string,
    userRole: string,
    tier: SubscriptionTier,
    billingCycle: BillingCycle,
    idempotencyKey?: string,
  ) {
    const flags = await this.getFlags();
    const isAdmin = userRole === 'ADMIN';

    if (flags.mode === SubscriptionRolloutMode.DISABLED && !isAdmin) {
      throw new ForbiddenException('Hệ thống gói thành viên đang tạm đóng');
    }
    if (flags.mode === SubscriptionRolloutMode.PREVIEW && !isAdmin) {
      throw new ForbiddenException('Gói thành viên đang ở chế độ xem trước. Vui lòng đăng ký danh sách chờ.');
    }
    if (tier === SubscriptionTier.FREE) {
      throw new BadRequestException('Vui lòng chọn gói Plus, Pro hoặc Ultra để nâng cấp');
    }
    if (!flags.enabledTiers[tier]) {
      throw new BadRequestException(`Gói ${tier} hiện chưa mở đăng ký`);
    }

    const plan = SUBSCRIPTION_PLAN_CATALOG[tier];
    const priceVnd = getPlanPriceVnd(tier, billingCycle);
    const now = new Date();
    const periodDays = billingCycle === BillingCycle.ANNUAL ? 365 : 30;
    const periodEnd = new Date(now.getTime() + periodDays * 86_400_000);
    const cycleKey = `${tier}:${now.toISOString().slice(0, 7)}`;

    const session = await this.paymentProvider.createSubscriptionCheckout({
      userId,
      tier,
      billingCycle,
      priceVnd,
      idempotencyKey: idempotencyKey || `sub:${userId}:${tier}:${Date.now()}`,
    });

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.userSubscription.updateMany({
        where: { userId, status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING] } },
        data: { status: SubscriptionStatus.EXPIRED },
      });

      const sub = await tx.userSubscription.create({
        data: {
          userId,
          tier,
          billingCycle,
          status: SubscriptionStatus.ACTIVE,
          provider: session.provider,
          providerSubscriptionId: session.providerSubscriptionId,
          priceVnd,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: false,
          freeVipPassesRemaining: plan.entitlements.reader.monthlyFreeVipPasses,
          streakShieldsRemaining: plan.entitlements.reader.monthlyStreakShields,
          lastStipendCycleKey: cycleKey,
        },
      });

      const stipend = plan.entitlements.reader.monthlyCoinStipend;
      if (stipend > 0) {
        const [u] = await tx.$queryRaw<Array<{ coins: number }>>`
          SELECT coins FROM users WHERE id = ${userId}::uuid FOR UPDATE
        `;
        if (u) {
          const step = clampSafeBalance(u.coins, stipend, MAX_SAFE_COIN_BALANCE);
          if (step.appliedDelta > 0) {
            await tx.user.update({
              where: { id: userId },
              data: { coins: step.nextBalance },
            });
            await tx.rewardTransaction.create({
              data: {
                userId,
                currency: 'COIN',
                amount: step.appliedDelta,
                source: 'subscription_stipend',
                sourceId: sub.id,
                idempotencyKey: `sub_stipend:${sub.id}:${cycleKey}`,
                balanceAfter: step.nextBalance,
                note: `Xu định kỳ gói ${plan.name}`,
              },
            });
          }
        }
      }

      return sub;
    });

    await this.invalidateUserEntitlementCache(userId);
    return created;
  }

  async setCancelAtPeriodEnd(userId: string, cancelAtPeriodEnd: boolean) {
    const active = await this.prisma.userSubscription.findFirst({
      where: { userId, status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.CANCELLED] } },
      orderBy: { currentPeriodEnd: 'desc' },
    });
    if (!active) {
      throw new BadRequestException('Bạn chưa có gói thành viên đang hoạt động');
    }
    const updated = await this.prisma.userSubscription.update({
      where: { id: active.id },
      data: {
        cancelAtPeriodEnd,
        status: cancelAtPeriodEnd ? SubscriptionStatus.CANCELLED : SubscriptionStatus.ACTIVE,
      },
    });
    await this.invalidateUserEntitlementCache(userId);
    return updated;
  }

  async getAdminOverview() {
    const [flags, subs, pendingWithdrawals] = await Promise.all([
      this.getFlags(),
      this.prisma.userSubscription.findMany({
        where: {
          status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING, SubscriptionStatus.CANCELLED] },
          currentPeriodEnd: { gt: new Date() },
        },
        include: {
          user: { select: { id: true, username: true, displayName: true, email: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.withdrawalRequest.aggregate({
        where: { status: { in: ['PENDING', 'PROCESSING'] } },
        _count: { id: true },
        _sum: { grossCoins: true },
      }),
    ]);

    const activeByTier: Record<SubscriptionTier, number> = {
      [SubscriptionTier.FREE]: 0,
      [SubscriptionTier.PLUS]: 0,
      [SubscriptionTier.PRO]: 0,
      [SubscriptionTier.ULTRA]: 0,
    };
    for (const s of subs) {
      activeByTier[s.tier as SubscriptionTier] = (activeByTier[s.tier as SubscriptionTier] || 0) + 1;
    }

    return {
      flags,
      stats: {
        totalSubscribers: subs.length,
        activeByTier,
        waitlistCount: 0,
        pendingWithdrawalsCount: pendingWithdrawals._count.id || 0,
        pendingWithdrawalsCoins: pendingWithdrawals._sum.grossCoins || 0,
      },
      subscribers: subs.map((s) => ({
        userId: s.userId,
        username: s.user.username,
        displayName: s.user.displayName,
        email: s.user.email,
        role: s.user.role,
        subscription: {
          id: s.id,
          tier: s.tier,
          billingCycle: s.billingCycle,
          status: s.status,
          provider: s.provider,
          priceVnd: s.priceVnd,
          currentPeriodStart: s.currentPeriodStart.toISOString(),
          currentPeriodEnd: s.currentPeriodEnd.toISOString(),
          cancelAtPeriodEnd: s.cancelAtPeriodEnd,
          freeVipPassesRemaining: s.freeVipPassesRemaining,
          streakShieldsRemaining: s.streakShieldsRemaining,
          createdAt: s.createdAt.toISOString(),
        },
      })),
    };
  }
}
