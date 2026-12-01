import * as crypto from 'crypto';
import { BillingCycle, SubscriptionTier } from 'shared';

export interface CheckoutSessionInput {
  userId: string;
  tier: SubscriptionTier;
  billingCycle: BillingCycle;
  priceVnd: number;
  idempotencyKey: string;
}

export interface CheckoutSessionResult {
  provider: string;
  providerSubscriptionId: string;
  status: 'ACTIVE' | 'PENDING';
  checkoutUrl?: string;
}

export interface DepositSessionInput {
  orderId: string;
  userId: string;
  amountVnd: number;
  paymentMethod: string;
}

export interface DepositSessionResult {
  provider: string;
  providerRef: string;
  paymentUrl?: string;
}

export interface PayoutExecutionResult {
  provider: string;
  providerRef: string;
  settled: boolean;
}

/**
 * Gateway-agnostic payment provider contract.
 * Implementations for VietQR/SePay, VNPay, MoMo, or Stripe can be plugged in
 * later without changing core subscription or wallet accounting logic.
 */
export interface PaymentProviderAdapter {
  readonly providerName: string;
  createSubscriptionCheckout(input: CheckoutSessionInput): Promise<CheckoutSessionResult>;
  createDepositOrder(input: DepositSessionInput): Promise<DepositSessionResult>;
  verifyWebhookSignature(rawPayload: string, signature: string): boolean;
  executeAuthorPayout(withdrawalId: string, netVnd: number): Promise<PayoutExecutionResult>;
}

export class SandboxPaymentProvider implements PaymentProviderAdapter {
  readonly providerName = 'SANDBOX';

  async createSubscriptionCheckout(input: CheckoutSessionInput): Promise<CheckoutSessionResult> {
    const suffix = crypto.randomBytes(6).toString('hex');
    return {
      provider: this.providerName,
      providerSubscriptionId: `sbx_sub_${input.tier.toLowerCase()}_${suffix}`,
      status: 'ACTIVE',
    };
  }

  async createDepositOrder(input: DepositSessionInput): Promise<DepositSessionResult> {
    const suffix = crypto.randomBytes(6).toString('hex');
    return {
      provider: this.providerName,
      providerRef: `sbx_dep_${input.orderId.slice(0, 8)}_${suffix}`,
    };
  }

  verifyWebhookSignature(rawPayload: string, signature: string): boolean {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET || '';
    if (!secret || !signature) return false;
    const expected = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  async executeAuthorPayout(withdrawalId: string, _netVnd: number): Promise<PayoutExecutionResult> {
    const suffix = crypto.randomBytes(6).toString('hex');
    return {
      provider: this.providerName,
      providerRef: `sbx_pay_${withdrawalId.slice(0, 8)}_${suffix}`,
      settled: true,
    };
  }
}
