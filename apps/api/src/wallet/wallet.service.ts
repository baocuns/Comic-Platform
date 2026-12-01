import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DEPOSIT_PACKAGES,
  DEPOSIT_PACKAGE_MAP,
  DepositOrderStatus,
  MAX_SAFE_COIN_BALANCE,
  PayoutMethod,
  UserRole,
  WithdrawalStatus,
  calculateWithdrawalQuote,
  clampSafeBalance,
  getRewardSourceLabel,
  maskAccountNumber,
  validatePayoutAccountInput,
} from 'shared';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { SandboxPaymentProvider } from '../subscription/payment-provider.interface';

const AUTHOR_ROLES = new Set<string>([UserRole.AUTHOR, UserRole.MODERATOR, UserRole.ADMIN]);

@Injectable()
export class WalletService {
  private readonly paymentProvider = new SandboxPaymentProvider();

  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  async getOverview(userId: string) {
    const [user, flags, entitlements, deposits, withdrawals, payoutAccounts, txSummary] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { id: userId },
          select: { id: true, role: true, coins: true, withdrawableCoins: true, escrowedCoins: true },
        }),
        this.subscriptionService.getFlags(),
        this.subscriptionService.getEffectiveEntitlements(userId),
        this.prisma.depositOrder.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
        this.prisma.withdrawalRequest.findMany({
          where: { userId },
          include: { payoutAccount: true },
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
        this.prisma.payoutAccount.findMany({
          where: { userId, deletedAt: null },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        }),
        this.prisma.rewardTransaction.findMany({
          where: { userId, currency: 'COIN' },
          select: { amount: true, source: true, createdAt: true },
        }),
      ]);

    if (!user) throw new NotFoundException('Không tìm thấy tài khoản');

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    let totalDepositedCoins = 0;
    let totalSpentCoins = 0;
    let totalEarnedRevenueCoins = 0;
    let monthlySpentCoins = 0;
    let monthlyEarnedCoins = 0;

    for (const tx of txSummary) {
      if (tx.source === 'wallet_deposit' || tx.source === 'deposit_bonus') {
        totalDepositedCoins += Math.max(0, tx.amount);
      }
      if (tx.amount < 0 && tx.source !== 'author_withdrawal') {
        totalSpentCoins += Math.abs(tx.amount);
        if (tx.createdAt >= monthStart) monthlySpentCoins += Math.abs(tx.amount);
      }
      if (tx.source === 'author_revenue' && tx.amount > 0) {
        totalEarnedRevenueCoins += tx.amount;
        if (tx.createdAt >= monthStart) monthlyEarnedCoins += tx.amount;
      }
    }

    const totalWithdrawnVnd = withdrawals
      .filter((w) => w.status === WithdrawalStatus.COMPLETED)
      .reduce((acc, w) => acc + w.netVnd, 0);

    const withdrawalsThisMonth = withdrawals.filter(
      (w) =>
        w.createdAt >= monthStart &&
        w.status !== WithdrawalStatus.CANCELLED &&
        w.status !== WithdrawalStatus.REJECTED,
    ).length;

    return {
      spendableCoins: user.coins,
      withdrawableCoins: user.withdrawableCoins,
      escrowedCoins: user.escrowedCoins,
      totalDepositedCoins,
      totalSpentCoins,
      totalEarnedRevenueCoins,
      totalWithdrawnVnd,
      monthlySpentCoins,
      monthlyEarnedCoins,
      canWithdraw: AUTHOR_ROLES.has(user.role),
      withdrawalsThisMonth,
      flags,
      entitlements,
      depositPackages: DEPOSIT_PACKAGES,
      recentDeposits: deposits.map((d) => ({
        id: d.id,
        packageCode: d.packageCode,
        packageLabel: DEPOSIT_PACKAGE_MAP[d.packageCode]?.label || d.packageCode,
        amountVnd: d.amountVnd,
        baseCoins: d.baseCoins,
        bonusCoins: d.bonusCoins,
        totalCoins: d.baseCoins + d.bonusCoins,
        paymentMethod: d.paymentMethod,
        provider: d.provider,
        status: d.status,
        providerRef: d.providerRef,
        createdAt: d.createdAt.toISOString(),
        completedAt: d.completedAt?.toISOString() ?? null,
      })),
      recentWithdrawals: withdrawals.map((w) => ({
        id: w.id,
        payoutAccount: {
          id: w.payoutAccount.id,
          method: w.payoutAccount.method,
          providerName: w.payoutAccount.providerName,
          accountNumberMasked: w.payoutAccount.accountNumberMasked,
          accountHolder: w.payoutAccount.accountHolder,
        },
        grossCoins: w.grossCoins,
        feePercent: w.feePercent,
        feeCoins: w.feeCoins,
        netCoins: w.netCoins,
        netVnd: w.netVnd,
        status: w.status,
        reviewNote: w.reviewNote,
        providerRef: w.providerRef,
        createdAt: w.createdAt.toISOString(),
        processedAt: w.processedAt?.toISOString() ?? null,
      })),
      payoutAccounts: payoutAccounts.map((a) => ({
        id: a.id,
        method: a.method,
        providerName: a.providerName,
        accountNumberMasked: a.accountNumberMasked,
        accountHolder: a.accountHolder,
        isDefault: a.isDefault,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  }

  async getBillingAnalytics(userId: string) {
    const [user, txRows, unlockCount] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { coins: true, withdrawableCoins: true, escrowedCoins: true },
      }),
      this.prisma.rewardTransaction.findMany({
        where: { userId, currency: 'COIN' },
        select: { amount: true, source: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.chapterUnlock.count({ where: { userId } }),
    ]);

    if (!user) throw new NotFoundException('Không tìm thấy tài khoản');

    const now = new Date();
    const months: Array<{
      monthKey: string;
      label: string;
      inflowCoins: number;
      outflowCoins: number;
      earnedRevenueCoins: number;
    }> = [];
    const monthMap = new Map<string, (typeof months)[number]>();

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const entry = {
        monthKey: key,
        label: `T${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`,
        inflowCoins: 0,
        outflowCoins: 0,
        earnedRevenueCoins: 0,
      };
      months.push(entry);
      monthMap.set(key, entry);
    }

    let totalInflowCoins = 0;
    let totalOutflowCoins = 0;
    const categoryMap = new Map<string, { source: string; label: string; coins: number; count: number }>();

    for (const tx of txRows) {
      const mKey = `${tx.createdAt.getFullYear()}-${String(tx.createdAt.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthMap.get(mKey);
      if (tx.amount > 0) {
        totalInflowCoins += tx.amount;
        if (bucket) {
          bucket.inflowCoins += tx.amount;
          if (tx.source === 'author_revenue') bucket.earnedRevenueCoins += tx.amount;
        }
      } else if (tx.amount < 0) {
        const abs = Math.abs(tx.amount);
        totalOutflowCoins += abs;
        if (bucket) bucket.outflowCoins += abs;
        const cat = categoryMap.get(tx.source) || {
          source: tx.source,
          label: getRewardSourceLabel(tx.source),
          coins: 0,
          count: 0,
        };
        cat.coins += abs;
        cat.count += 1;
        categoryMap.set(tx.source, cat);
      }
    }

    return {
      spendableCoins: user.coins,
      withdrawableCoins: user.withdrawableCoins,
      escrowedCoins: user.escrowedCoins,
      totalInflowCoins,
      totalOutflowCoins,
      totalUnlockedChapters: unlockCount,
      monthlySeries: months,
      spendingByCategory: Array.from(categoryMap.values()).sort((a, b) => b.coins - a.coins),
    };
  }

  async createDepositOrder(
    userId: string,
    packageCode: string,
    paymentMethod = 'VIETQR',
    idempotencyKey?: string,
  ) {
    const flags = await this.subscriptionService.getFlags();
    if (!flags.depositsEnabled) {
      throw new ForbiddenException('Tính năng nạp Xu đang tạm đóng');
    }
    const pkg = DEPOSIT_PACKAGE_MAP[packageCode];
    if (!pkg) {
      throw new BadRequestException('Gói nạp Xu không hợp lệ');
    }
    const allowedMethods = new Set(['VIETQR', 'MOMO', 'VNPAY', 'CARD', 'SANDBOX']);
    const normalizedMethod = allowedMethods.has(paymentMethod.toUpperCase())
      ? paymentMethod.toUpperCase()
      : 'VIETQR';

    if (idempotencyKey) {
      const existing = await this.prisma.depositOrder.findUnique({ where: { idempotencyKey } });
      if (existing && existing.userId === userId) {
        return existing;
      }
    }

    const created = await this.prisma.depositOrder.create({
      data: {
        userId,
        packageCode: pkg.code,
        amountVnd: pkg.amountVnd,
        baseCoins: pkg.baseCoins,
        bonusCoins: pkg.bonusCoins,
        paymentMethod: normalizedMethod,
        provider: this.paymentProvider.providerName,
        idempotencyKey: idempotencyKey || undefined,
        status: DepositOrderStatus.PENDING,
      },
    });

    const session = await this.paymentProvider.createDepositOrder({
      orderId: created.id,
      userId,
      amountVnd: pkg.amountVnd,
      paymentMethod: normalizedMethod,
    });

    return this.prisma.depositOrder.update({
      where: { id: created.id },
      data: { providerRef: session.providerRef },
    });
  }

  async confirmSandboxDeposit(userId: string, orderId: string, outcome: 'COMPLETED' | 'FAILED' = 'COMPLETED') {
    const order = await this.prisma.depositOrder.findUnique({ where: { id: orderId } });
    if (!order || order.userId !== userId) {
      throw new NotFoundException('Không tìm thấy đơn nạp Xu');
    }
    if (order.status !== DepositOrderStatus.PENDING) {
      return order;
    }

    if (outcome === 'FAILED') {
      return this.prisma.depositOrder.update({
        where: { id: orderId },
        data: { status: DepositOrderStatus.FAILED },
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.depositOrder.updateMany({
        where: { id: orderId, status: DepositOrderStatus.PENDING },
        data: { status: DepositOrderStatus.COMPLETED, completedAt: new Date() },
      });
      if (updated.count === 0) {
        return tx.depositOrder.findUniqueOrThrow({ where: { id: orderId } });
      }

      const [u] = await tx.$queryRaw<Array<{ coins: number }>>`
        SELECT coins FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;
      if (!u) throw new NotFoundException('Không tìm thấy người dùng');

      const baseStep = clampSafeBalance(u.coins, order.baseCoins, MAX_SAFE_COIN_BALANCE);
      let runningBalance = baseStep.nextBalance;

      if (baseStep.appliedDelta > 0) {
        await tx.rewardTransaction.create({
          data: {
            userId,
            currency: 'COIN',
            amount: baseStep.appliedDelta,
            source: 'wallet_deposit',
            sourceId: order.id,
            idempotencyKey: `deposit_base:${order.id}`,
            balanceAfter: runningBalance,
            note: `Nạp ${order.baseCoins} Xu (${order.amountVnd.toLocaleString('vi-VN')}đ)`,
          },
        });
      }

      if (order.bonusCoins > 0) {
        const bonusStep = clampSafeBalance(runningBalance, order.bonusCoins, MAX_SAFE_COIN_BALANCE);
        runningBalance = bonusStep.nextBalance;
        if (bonusStep.appliedDelta > 0) {
          await tx.rewardTransaction.create({
            data: {
              userId,
              currency: 'COIN',
              amount: bonusStep.appliedDelta,
              source: 'deposit_bonus',
              sourceId: order.id,
              idempotencyKey: `deposit_bonus:${order.id}`,
              balanceAfter: runningBalance,
              note: `Thưởng nạp gói ${DEPOSIT_PACKAGE_MAP[order.packageCode]?.label || order.packageCode}`,
            },
          });
        }
      }

      await tx.user.update({
        where: { id: userId },
        data: { coins: runningBalance },
      });

      return tx.depositOrder.findUniqueOrThrow({ where: { id: orderId } });
    });
  }

  async addPayoutAccount(
    userId: string,
    userRole: string,
    input: { method: PayoutMethod; providerName: string; accountNumber: string; accountHolder: string; isDefault?: boolean },
  ) {
    if (!AUTHOR_ROLES.has(userRole)) {
      throw new ForbiddenException('Chỉ tác giả mới có thể thiết lập tài khoản rút doanh thu');
    }
    const validation = validatePayoutAccountInput(input);
    if (!validation.valid) {
      throw new BadRequestException(validation.error);
    }

    const existingCount = await this.prisma.payoutAccount.count({ where: { userId, deletedAt: null } });
    if (existingCount >= 5) {
      throw new BadRequestException('Chỉ được lưu tối đa 5 tài khoản nhận tiền');
    }

    const shouldBeDefault = Boolean(input.isDefault) || existingCount === 0;
    if (shouldBeDefault) {
      await this.prisma.payoutAccount.updateMany({
        where: { userId, deletedAt: null },
        data: { isDefault: false },
      });
    }

    return this.prisma.payoutAccount.create({
      data: {
        userId,
        method: input.method,
        providerName: validation.providerName,
        accountNumber: validation.accountNumber,
        accountNumberMasked: maskAccountNumber(validation.accountNumber),
        accountHolder: validation.accountHolder,
        isDefault: shouldBeDefault,
      },
    });
  }

  async deletePayoutAccount(userId: string, accountId: string) {
    const account = await this.prisma.payoutAccount.findFirst({
      where: { id: accountId, userId, deletedAt: null },
    });
    if (!account) throw new NotFoundException('Không tìm thấy tài khoản nhận tiền');
    await this.prisma.payoutAccount.update({
      where: { id: accountId },
      data: { deletedAt: new Date(), isDefault: false },
    });
    return { deleted: true };
  }

  async createWithdrawalRequest(
    userId: string,
    userRole: string,
    input: { payoutAccountId: string; grossCoins: number; idempotencyKey?: string },
  ) {
    if (!AUTHOR_ROLES.has(userRole)) {
      throw new ForbiddenException('Chỉ tác giả mới có quyền rút doanh thu Xu');
    }
    const flags = await this.subscriptionService.getFlags();
    if (!flags.withdrawalsEnabled) {
      throw new ForbiddenException('Tính năng rút doanh thu đang tạm đóng');
    }

    const entitlements = await this.subscriptionService.getEffectiveEntitlements(userId);
    const quote = calculateWithdrawalQuote(input.grossCoins, entitlements);
    if (!quote.valid) {
      throw new BadRequestException(quote.error);
    }

    const account = await this.prisma.payoutAccount.findFirst({
      where: { id: input.payoutAccountId, userId, deletedAt: null },
    });
    if (!account) {
      throw new BadRequestException('Vui lòng chọn tài khoản nhận tiền hợp lệ');
    }

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const usedThisMonth = await this.prisma.withdrawalRequest.count({
      where: {
        userId,
        createdAt: { gte: monthStart },
        status: { notIn: [WithdrawalStatus.CANCELLED, WithdrawalStatus.REJECTED] },
      },
    });
    if (usedThisMonth >= entitlements.author.monthlyWithdrawalLimit) {
      throw new BadRequestException(
        `Bạn đã đạt giới hạn ${entitlements.author.monthlyWithdrawalLimit} lần rút trong tháng này`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.$queryRaw<Array<{ withdrawable_coins: number; escrowed_coins: number }>>`
        UPDATE users
        SET withdrawable_coins = withdrawable_coins - ${quote.grossCoins},
            escrowed_coins = escrowed_coins + ${quote.grossCoins}
        WHERE id = ${userId}::uuid AND withdrawable_coins >= ${quote.grossCoins}
        RETURNING withdrawable_coins, escrowed_coins
      `;
      if (!updated || updated.length === 0) {
        throw new BadRequestException('Số dư doanh thu có thể rút không đủ');
      }

      const req = await tx.withdrawalRequest.create({
        data: {
          userId,
          payoutAccountId: account.id,
          grossCoins: quote.grossCoins,
          feePercent: quote.feePercent,
          feeCoins: quote.feeCoins,
          netCoins: quote.netCoins,
          netVnd: quote.netVnd,
          status: WithdrawalStatus.PENDING,
          idempotencyKey: input.idempotencyKey || undefined,
        },
        include: { payoutAccount: true },
      });

      await tx.rewardTransaction.create({
        data: {
          userId,
          currency: 'COIN',
          amount: -quote.grossCoins,
          source: 'author_withdrawal',
          sourceId: req.id,
          idempotencyKey: `withdrawal_hold:${req.id}`,
          balanceAfter: updated[0].withdrawable_coins,
          note: `Tạm giữ rút ${quote.grossCoins} Xu doanh thu (${quote.netVnd.toLocaleString('vi-VN')}đ)`,
        },
      });

      return req;
    });
  }

  async cancelWithdrawal(userId: string, withdrawalId: string) {
    return this.prisma.$transaction(async (tx) => {
      const req = await tx.withdrawalRequest.findFirst({
        where: { id: withdrawalId, userId },
      });
      if (!req) throw new NotFoundException('Không tìm thấy yêu cầu rút tiền');
      if (req.status !== WithdrawalStatus.PENDING) {
        throw new BadRequestException('Chỉ có thể hủy yêu cầu đang ở trạng thái chờ duyệt');
      }

      const updated = await tx.withdrawalRequest.updateMany({
        where: { id: withdrawalId, status: WithdrawalStatus.PENDING },
        data: { status: WithdrawalStatus.CANCELLED, processedAt: new Date() },
      });
      if (updated.count === 0) {
        throw new BadRequestException('Yêu cầu rút tiền đã được xử lý');
      }

      const [u] = await tx.$queryRaw<Array<{ withdrawable_coins: number }>>`
        UPDATE users
        SET withdrawable_coins = withdrawable_coins + ${req.grossCoins},
            escrowed_coins = GREATEST(0, escrowed_coins - ${req.grossCoins})
        WHERE id = ${userId}::uuid
        RETURNING withdrawable_coins
      `;

      await tx.rewardTransaction.create({
        data: {
          userId,
          currency: 'COIN',
          amount: req.grossCoins,
          source: 'withdrawal_refund',
          sourceId: req.id,
          idempotencyKey: `withdrawal_cancel_refund:${req.id}`,
          balanceAfter: u?.withdrawable_coins ?? 0,
          note: `Hoàn trả ${req.grossCoins} Xu do hủy yêu cầu rút tiền`,
        },
      });

      return { cancelled: true };
    });
  }

  async convertEarningsToSpendable(userId: string, userRole: string, amountCoins: number) {
    if (!AUTHOR_ROLES.has(userRole)) {
      throw new ForbiddenException('Chỉ tác giả mới có doanh thu để chuyển đổi');
    }
    if (!Number.isInteger(amountCoins) || amountCoins <= 0) {
      throw new BadRequestException('Số Xu chuyển đổi phải là số nguyên dương');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.$queryRaw<Array<{ coins: number; withdrawable_coins: number }>>`
        UPDATE users
        SET withdrawable_coins = withdrawable_coins - ${amountCoins},
            coins = LEAST(${MAX_SAFE_COIN_BALANCE}, coins + ${amountCoins})
        WHERE id = ${userId}::uuid AND withdrawable_coins >= ${amountCoins}
        RETURNING coins, withdrawable_coins
      `;
      if (!updated || updated.length === 0) {
        throw new BadRequestException('Số dư doanh thu không đủ để chuyển đổi');
      }

      await tx.rewardTransaction.create({
        data: {
          userId,
          currency: 'COIN',
          amount: amountCoins,
          source: 'earnings_convert',
          balanceAfter: updated[0].coins,
          note: `Chuyển ${amountCoins} Xu doanh thu sang ví chi tiêu (phí 0%)`,
        },
      });

      return {
        spendableCoins: updated[0].coins,
        withdrawableCoins: updated[0].withdrawable_coins,
      };
    });
  }

  async getAdminWithdrawals(status?: WithdrawalStatus) {
    const items = await this.prisma.withdrawalRequest.findMany({
      where: status ? { status } : undefined,
      include: {
        payoutAccount: true,
        user: { select: { id: true, username: true, displayName: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return items.map((w) => ({
      id: w.id,
      user: w.user,
      payoutAccount: {
        id: w.payoutAccount.id,
        method: w.payoutAccount.method,
        providerName: w.payoutAccount.providerName,
        accountNumberMasked: w.payoutAccount.accountNumberMasked,
        accountHolder: w.payoutAccount.accountHolder,
      },
      grossCoins: w.grossCoins,
      feePercent: w.feePercent,
      feeCoins: w.feeCoins,
      netCoins: w.netCoins,
      netVnd: w.netVnd,
      status: w.status,
      reviewNote: w.reviewNote,
      providerRef: w.providerRef,
      createdAt: w.createdAt.toISOString(),
      processedAt: w.processedAt?.toISOString() ?? null,
    }));
  }

  async reviewWithdrawal(
    adminId: string,
    withdrawalId: string,
    action: 'APPROVE' | 'REJECT',
    note?: string,
    providerRef?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const req = await tx.withdrawalRequest.findUnique({ where: { id: withdrawalId } });
      if (!req) throw new NotFoundException('Không tìm thấy yêu cầu rút tiền');
      if (req.status !== WithdrawalStatus.PENDING && req.status !== WithdrawalStatus.PROCESSING) {
        throw new BadRequestException('Yêu cầu này đã được xử lý trước đó');
      }

      if (action === 'APPROVE') {
        const payout = await this.paymentProvider.executeAuthorPayout(req.id, req.netVnd);
        await tx.withdrawalRequest.update({
          where: { id: withdrawalId },
          data: {
            status: WithdrawalStatus.COMPLETED,
            reviewedBy: adminId,
            reviewNote: note || 'Đã chuyển khoản thành công',
            providerRef: providerRef || payout.providerRef,
            processedAt: new Date(),
          },
        });
        await tx.$executeRaw`
          UPDATE users
          SET escrowed_coins = GREATEST(0, escrowed_coins - ${req.grossCoins})
          WHERE id = ${req.userId}::uuid
        `;
        return { status: WithdrawalStatus.COMPLETED };
      }

      await tx.withdrawalRequest.update({
        where: { id: withdrawalId },
        data: {
          status: WithdrawalStatus.REJECTED,
          reviewedBy: adminId,
          reviewNote: note || 'Yêu cầu rút tiền bị từ chối',
          processedAt: new Date(),
        },
      });

      const [u] = await tx.$queryRaw<Array<{ withdrawable_coins: number }>>`
        UPDATE users
        SET withdrawable_coins = withdrawable_coins + ${req.grossCoins},
            escrowed_coins = GREATEST(0, escrowed_coins - ${req.grossCoins})
        WHERE id = ${req.userId}::uuid
        RETURNING withdrawable_coins
      `;

      await tx.rewardTransaction.create({
        data: {
          userId: req.userId,
          currency: 'COIN',
          amount: req.grossCoins,
          source: 'withdrawal_refund',
          sourceId: req.id,
          idempotencyKey: `withdrawal_reject_refund:${req.id}`,
          balanceAfter: u?.withdrawable_coins ?? 0,
          note: note ? `Hoàn trả Xu rút tiền: ${note}` : 'Hoàn trả Xu do yêu cầu rút bị từ chối',
        },
      });

      return { status: WithdrawalStatus.REJECTED };
    });
  }
}
