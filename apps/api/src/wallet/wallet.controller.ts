import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PayoutMethod, UserRole, WithdrawalStatus } from 'shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { WalletService } from './wallet.service';

@Controller('wallet')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get('overview')
  getOverview(@CurrentUser('id') userId: string) {
    return this.walletService.getOverview(userId);
  }

  @Get('analytics')
  getAnalytics(@CurrentUser('id') userId: string) {
    return this.walletService.getBillingAnalytics(userId);
  }

  @Post('deposits')
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  createDeposit(
    @CurrentUser('id') userId: string,
    @Body() body: { packageCode: string; paymentMethod?: string; idempotencyKey?: string },
  ) {
    return this.walletService.createDepositOrder(
      userId,
      body.packageCode,
      body.paymentMethod,
      body.idempotencyKey,
    );
  }

  @Post('deposits/:id/confirm')
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  confirmDeposit(
    @CurrentUser('id') userId: string,
    @Param('id') orderId: string,
    @Body() body: { outcome?: 'COMPLETED' | 'FAILED' },
  ) {
    return this.walletService.confirmSandboxDeposit(userId, orderId, body.outcome);
  }

  @Post('payout-accounts')
  addPayoutAccount(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: string,
    @Body()
    body: {
      method: PayoutMethod;
      providerName: string;
      accountNumber: string;
      accountHolder: string;
      isDefault?: boolean;
    },
  ) {
    return this.walletService.addPayoutAccount(userId, userRole, body);
  }

  @Delete('payout-accounts/:id')
  deletePayoutAccount(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.walletService.deletePayoutAccount(userId, id);
  }

  @Post('withdrawals')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  createWithdrawal(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: string,
    @Body() body: { payoutAccountId: string; grossCoins: number; idempotencyKey?: string },
  ) {
    return this.walletService.createWithdrawalRequest(userId, userRole, body);
  }

  @Post('withdrawals/:id/cancel')
  cancelWithdrawal(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.walletService.cancelWithdrawal(userId, id);
  }

  @Post('convert-earnings')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  convertEarnings(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: string,
    @Body() body: { amountCoins: number },
  ) {
    return this.walletService.convertEarningsToSpendable(userId, userRole, body.amountCoins);
  }

  @Get('admin/withdrawals')
  @Roles(UserRole.ADMIN)
  getAdminWithdrawals(@Query('status') status?: WithdrawalStatus) {
    return this.walletService.getAdminWithdrawals(status);
  }

  @Patch('admin/withdrawals/:id/review')
  @Roles(UserRole.ADMIN)
  reviewWithdrawal(
    @CurrentUser('id') adminId: string,
    @Param('id') id: string,
    @Body() body: { action: 'APPROVE' | 'REJECT'; note?: string; providerRef?: string },
  ) {
    return this.walletService.reviewWithdrawal(adminId, id, body.action, body.note, body.providerRef);
  }
}
