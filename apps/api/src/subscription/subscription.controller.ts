import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { BillingCycle, SubscriptionTier, SystemSubscriptionFlags, UserRole } from 'shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { SubscriptionService } from './subscription.service';

@Controller('subscriptions')
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  @Public()
  @Get('catalog')
  getCatalog(@CurrentUser('id') userId?: string) {
    return this.subscriptionService.getCatalogForUser(userId);
  }

  @Get('me')
  getMySubscription(@CurrentUser('id') userId: string) {
    return this.subscriptionService.getCatalogForUser(userId);
  }

  @Post('checkout')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  checkout(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: string,
    @Body() body: { tier: SubscriptionTier; billingCycle: BillingCycle; idempotencyKey?: string },
  ) {
    return this.subscriptionService.checkoutSubscription(
      userId,
      userRole,
      body.tier,
      body.billingCycle || BillingCycle.MONTHLY,
      body.idempotencyKey,
    );
  }

  @Post('cancel')
  cancel(@CurrentUser('id') userId: string) {
    return this.subscriptionService.setCancelAtPeriodEnd(userId, true);
  }

  @Post('resume')
  resume(@CurrentUser('id') userId: string) {
    return this.subscriptionService.setCancelAtPeriodEnd(userId, false);
  }

  @Get('admin/overview')
  @Roles(UserRole.ADMIN)
  getAdminOverview() {
    return this.subscriptionService.getAdminOverview();
  }

  @Patch('admin/config')
  @Roles(UserRole.ADMIN)
  updateAdminConfig(@Body() body: Partial<SystemSubscriptionFlags>) {
    return this.subscriptionService.updateFlags(body);
  }
}
