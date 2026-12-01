'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Coins,
  CreditCard,
  Lock,
  PenTool,
  Plus,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  calculateWithdrawalQuote,
  DepositOrderStatus,
  PayoutMethod,
  SUBSCRIPTION_PLAN_CATALOG,
  SubscriptionTier,
  WithdrawalStatus,
  XU_TO_VND_RATE,
  type DepositOrderItem,
  type PayoutAccountItem,
  type UserProfile,
  type WalletOverviewResponse,
  type WithdrawalRequestItem,
} from 'shared';
import { api, ApiError } from '@/lib/api-client';
import { formatDate } from '@/lib/format';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const PAYMENT_METHODS = [
  { id: 'VIETQR', label: 'Chuyển khoản VietQR', sub: 'Xác nhận tức thì · Miễn phí giao dịch' },
  { id: 'MOMO', label: 'Ví điện tử MoMo', sub: 'Quét mã nhanh trên ứng dụng' },
  { id: 'VNPAY', label: 'Cổng VNPAY-QR', sub: 'Hỗ trợ 35+ ngân hàng nội địa' },
  { id: 'CARD', label: 'Thẻ ATM / Visa / Master', sub: 'Thanh toán quốc tế & nội địa' },
] as const;

const DEPOSIT_STATUS_TEXT: Record<DepositOrderStatus, { label: string; color: string }> = {
  [DepositOrderStatus.PENDING]: { label: 'Chờ xác nhận', color: 'text-[var(--warning)]' },
  [DepositOrderStatus.COMPLETED]: { label: 'Hoàn tất', color: 'text-[var(--success)]' },
  [DepositOrderStatus.FAILED]: { label: 'Thất bại', color: 'text-[var(--danger)]' },
  [DepositOrderStatus.EXPIRED]: { label: 'Hết hạn', color: 'text-[var(--text-muted)]' },
};

const WITHDRAWAL_STATUS_TEXT: Record<WithdrawalStatus, { label: string; color: string }> = {
  [WithdrawalStatus.PENDING]: { label: 'Chờ duyệt', color: 'text-[var(--warning)]' },
  [WithdrawalStatus.PROCESSING]: { label: 'Đang giải ngân', color: 'text-[var(--accent-primary)]' },
  [WithdrawalStatus.COMPLETED]: { label: 'Đã chuyển tiền', color: 'text-[var(--success)]' },
  [WithdrawalStatus.REJECTED]: { label: 'Từ chối (Đã hoàn Xu)', color: 'text-[var(--danger)]' },
  [WithdrawalStatus.CANCELLED]: { label: 'Đã hủy (Đã hoàn Xu)', color: 'text-[var(--text-muted)]' },
};

export default function DashboardWalletPage() {
  const { user, accessToken, updateUser } = useAuthStore();
  const { toast } = useToast();

  const [tab, setTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [overview, setOverview] = useState<WalletOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Deposit state
  const [selectedPackage, setSelectedPackage] = useState('pack_250');
  const [paymentMethod, setPaymentMethod] = useState<string>('VIETQR');
  const [creatingDeposit, setCreatingDeposit] = useState(false);
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);

  // Payout account state
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [accMethod, setAccMethod] = useState<PayoutMethod>(PayoutMethod.BANK_TRANSFER);
  const [providerName, setProviderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  // Withdrawal & conversion state
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('300');
  const [submittingWithdrawal, setSubmittingWithdrawal] = useState(false);
  const [cancellingWithdrawalId, setCancellingWithdrawalId] = useState<string | null>(null);
  const [convertAmount, setConvertAmount] = useState('50');
  const [converting, setConverting] = useState(false);

  const fetchOverview = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken) return null;
      const res = await api.get<{ data: WalletOverviewResponse }>('/wallet/overview', {
        token: accessToken,
        signal,
      });
      return res.data;
    },
    [accessToken],
  );

  const applyOverview = useCallback((data: WalletOverviewResponse) => {
    setOverview(data);
    if (data.payoutAccounts.length > 0) {
      setSelectedAccountId((prev) => {
        if (prev && data.payoutAccounts.some((a) => a.id === prev)) return prev;
        const def = data.payoutAccounts.find((a) => a.isDefault) ?? data.payoutAccounts[0];
        return def.id;
      });
    } else {
      setSelectedAccountId('');
    }
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const data = await fetchOverview();
      if (data) applyOverview(data);
    } catch {
      // Ignore
    }
  }, [fetchOverview, applyOverview]);

  useEffect(() => {
    const controller = new AbortController();
    fetchOverview(controller.signal)
      .then((data) => {
        if (data && !controller.signal.aborted) applyOverview(data);
      })
      .catch(() => {
        // Ignore abort
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [fetchOverview, applyOverview]);

  if (!user) return null;

  const handleCreateDeposit = async () => {
    if (!accessToken || creatingDeposit) return;
    setCreatingDeposit(true);
    try {
      const idempotencyKey = `dep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await api.post<{ data: DepositOrderItem }>(
        '/wallet/deposits',
        { packageCode: selectedPackage, paymentMethod, idempotencyKey },
        { token: accessToken },
      );
      toast.success(`Đã tạo đơn nạp ${res.data.totalCoins.toLocaleString('vi-VN')} Xu. Xác nhận thanh toán bên dưới.`);
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không thể tạo đơn nạp Xu');
    } finally {
      setCreatingDeposit(false);
    }
  };

  const handleConfirmDeposit = async (orderId: string, outcome: 'COMPLETED' | 'FAILED') => {
    if (!accessToken || confirmingOrderId) return;
    setConfirmingOrderId(orderId);
    try {
      const res = await api.post<{ data: { order: DepositOrderItem; user: UserProfile } }>(
        `/wallet/deposits/${orderId}/confirm`,
        { outcome },
        { token: accessToken },
      );
      if (res.data.user) {
        updateUser({
          coins: res.data.user.coins,
          withdrawableCoins: res.data.user.withdrawableCoins,
          escrowedCoins: res.data.user.escrowedCoins,
        });
      }
      if (outcome === 'COMPLETED') {
        toast.success(`Đã cộng +${res.data.order.totalCoins.toLocaleString('vi-VN')} Xu vào ví khả dụng!`);
      } else {
        toast.info('Đã đánh dấu đơn nạp thất bại.');
      }
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Xác nhận giao dịch thất bại');
    } finally {
      setConfirmingOrderId(null);
    }
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || savingAccount) return;
    setSavingAccount(true);
    try {
      const res = await api.post<{ data: PayoutAccountItem }>(
        '/wallet/payout-accounts',
        {
          method: accMethod,
          providerName,
          accountNumber,
          accountHolder,
          isDefault: (overview?.payoutAccounts.length ?? 0) === 0,
        },
        { token: accessToken },
      );
      toast.success(`Đã thêm tài khoản ${res.data.providerName} (${res.data.accountNumberMasked})`);
      setProviderName('');
      setAccountNumber('');
      setAccountHolder('');
      setShowAddAccount(false);
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không thể thêm tài khoản nhận tiền');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    if (!accessToken) return;
    try {
      await api.delete(`/wallet/payout-accounts/${accountId}`, { token: accessToken });
      toast.info('Đã xóa tài khoản nhận tiền');
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Xóa tài khoản thất bại');
    }
  };

  const handleCreateWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || submittingWithdrawal) return;
    const grossCoins = Math.floor(Number(withdrawAmount));
    if (!selectedAccountId) {
      toast.error('Vui lòng thêm và chọn tài khoản ngân hàng hoặc ví nhận tiền');
      return;
    }
    setSubmittingWithdrawal(true);
    try {
      const idempotencyKey = `wd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await api.post<{ data: { withdrawal: WithdrawalRequestItem; user: UserProfile } }>(
        '/wallet/withdrawals',
        { payoutAccountId: selectedAccountId, grossCoins, idempotencyKey },
        { token: accessToken },
      );
      if (res.data.user) {
        updateUser({
          coins: res.data.user.coins,
          withdrawableCoins: res.data.user.withdrawableCoins,
          escrowedCoins: res.data.user.escrowedCoins,
        });
      }
      toast.success(
        `Đã gửi yêu cầu rút ${res.data.withdrawal.grossCoins.toLocaleString('vi-VN')} Xu (${res.data.withdrawal.netVnd.toLocaleString('vi-VN')}đ thực nhận).`,
      );
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không thể gửi yêu cầu rút tiền');
    } finally {
      setSubmittingWithdrawal(false);
    }
  };

  const handleCancelWithdrawal = async (withdrawalId: string) => {
    if (!accessToken || cancellingWithdrawalId) return;
    setCancellingWithdrawalId(withdrawalId);
    try {
      const res = await api.post<{ data: { withdrawal: WithdrawalRequestItem; user: UserProfile } }>(
        `/wallet/withdrawals/${withdrawalId}/cancel`,
        undefined,
        { token: accessToken },
      );
      if (res.data.user) {
        updateUser({
          withdrawableCoins: res.data.user.withdrawableCoins,
          escrowedCoins: res.data.user.escrowedCoins,
        });
      }
      toast.info('Đã hủy yêu cầu và hoàn trả Xu về ví doanh thu');
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không thể hủy yêu cầu');
    } finally {
      setCancellingWithdrawalId(null);
    }
  };

  const handleConvertEarnings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || converting) return;
    const amountCoins = Math.floor(Number(convertAmount));
    setConverting(true);
    try {
      const res = await api.post<{ data: { spendableCoins: number; withdrawableCoins: number; user: UserProfile } }>(
        '/wallet/convert-earnings',
        { amountCoins },
        { token: accessToken },
      );
      if (res.data.user) {
        updateUser({
          coins: res.data.user.coins,
          withdrawableCoins: res.data.user.withdrawableCoins,
        });
      }
      toast.success(`Đã chuyển ${amountCoins.toLocaleString('vi-VN')} Xu doanh thu sang ví chi tiêu (phí 0%)`);
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Chuyển đổi Xu thất bại');
    } finally {
      setConverting(false);
    }
  };

  const entitlements = overview?.entitlements ?? SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE].entitlements;
  const quote = calculateWithdrawalQuote(Math.floor(Number(withdrawAmount) || 0), entitlements);
  const pendingDeposits = (overview?.recentDeposits ?? []).filter((d) => d.status === DepositOrderStatus.PENDING);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-[var(--text-primary)]">Ví Xu & Nạp rút</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Quản lý tách bạch số dư Xu chi tiêu và doanh thu tác giả có thể rút về tài khoản ngân hàng.
        </p>
      </div>

      {/* Dual-Bucket Balance Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Ví Xu chi tiêu (Nạp & Thưởng)</p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {(overview?.spendableCoins ?? user.coins).toLocaleString('vi-VN')} Xu
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            Đã nạp: {(overview?.totalDepositedCoins ?? 0).toLocaleString('vi-VN')} Xu · Đã chi:{' '}
            {(overview?.totalSpentCoins ?? 0).toLocaleString('vi-VN')} Xu
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Doanh thu tác giả có thể rút</p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--success)] tabular-nums">
            {(overview?.withdrawableCoins ?? user.withdrawableCoins ?? 0).toLocaleString('vi-VN')} Xu
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            ≈ {((overview?.withdrawableCoins ?? user.withdrawableCoins ?? 0) * XU_TO_VND_RATE).toLocaleString('vi-VN')}đ · Chỉ từ chương VIP
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Đang tạm giữ chờ giải ngân</p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {(overview?.escrowedCoins ?? user.escrowedCoins ?? 0).toLocaleString('vi-VN')} Xu
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            Đã giải ngân: {(overview?.totalWithdrawnVnd ?? 0).toLocaleString('vi-VN')}đ
          </p>
        </div>
      </div>

      {/* Segmented Mode Switch */}
      <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
        <button
          type="button"
          onClick={() => setTab('deposit')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'deposit'
              ? 'bg-[var(--accent-primary)] text-white'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Wallet className="h-3.5 w-3.5" />
          <span>Nạp Xu</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('withdraw')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'withdraw'
              ? 'bg-[var(--accent-primary)] text-white'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>Rút doanh thu tác giả</span>
        </button>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
      ) : tab === 'deposit' ? (
        <div className="space-y-6">
          {/* Sandbox Pending Deposits Action Strip */}
          {pendingDeposits.length > 0 && (
            <div className="rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary-soft)]/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    Đơn nạp đang chờ xác nhận thanh toán ({pendingDeposits.length})
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Môi trường Sandbox cho phép mô phỏng xác nhận cổng thanh toán ngay lập tức để kiểm thử cộng Xu.
                  </p>
                </div>
              </div>
              <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {pendingDeposits.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="tabular-nums">
                      <p className="font-semibold text-[var(--text-primary)]">
                        {order.packageLabel} · +{order.totalCoins.toLocaleString('vi-VN')} Xu
                        {order.bonusCoins > 0 ? ` (gồm +${order.bonusCoins} Xu thưởng)` : ''}
                      </p>
                      <p className="text-[var(--text-muted)]">
                        {order.amountVnd.toLocaleString('vi-VN')}đ · {order.paymentMethod} · Mã {order.providerRef}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="xs"
                        variant="primary"
                        isLoading={confirmingOrderId === order.id}
                        onClick={() => handleConfirmDeposit(order.id, 'COMPLETED')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Xác nhận thanh toán (Sandbox)</span>
                      </Button>
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={confirmingOrderId === order.id}
                        onClick={() => handleConfirmDeposit(order.id, 'FAILED')}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Giả lập lỗi</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Package Grid + Checkout Panel */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">1. Chọn gói nạp Xu</h3>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">Quy đổi chuẩn: 1 Xu = 1.000đ</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(overview?.depositPackages ?? []).map((pkg) => {
                  const selected = selectedPackage === pkg.code;
                  const totalCoins = pkg.baseCoins + pkg.bonusCoins;
                  return (
                    <button
                      key={pkg.code}
                      type="button"
                      onClick={() => setSelectedPackage(pkg.code)}
                      className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]/50'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-secondary)]">{pkg.label}</span>
                        {pkg.popular && (
                          <span className="text-[11px] font-semibold text-[var(--accent-warm)]">Phổ biến</span>
                        )}
                      </div>
                      <p className="mt-2 text-xl font-bold text-[var(--text-primary)] tabular-nums">
                        {totalCoins.toLocaleString('vi-VN')} Xu
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
                        {pkg.amountVnd.toLocaleString('vi-VN')}đ
                        {pkg.bonusCoins > 0 ? ` · Tặng +${pkg.bonusCoins} Xu` : ' · Không thưởng thêm'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[var(--text-primary)] border-b border-[var(--border-subtle)] pb-3">
                  2. Phương thức thanh toán
                </h3>
                <div className="space-y-2">
                  {PAYMENT_METHODS.map((pm) => {
                    const active = paymentMethod === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`w-full text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]/40'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <p className="text-xs font-semibold text-[var(--text-primary)]">{pm.label}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{pm.sub}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
                {!overview?.flags.depositsEnabled && (
                  <p className="text-xs text-[var(--danger)]">
                    Quản trị viên đang tạm khóa tính năng nạp Xu.
                  </p>
                )}
                <Button
                  className="w-full"
                  variant="warm"
                  disabled={!overview?.flags.depositsEnabled}
                  isLoading={creatingDeposit}
                  onClick={handleCreateDeposit}
                >
                  <CreditCard className="h-4 w-4" />
                  <span>Tạo đơn nạp Xu</span>
                </Button>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Xu nạp vào chỉ dùng để chi tiêu nội bộ (mở chương VIP, ủng hộ truyện) và không thể rút ngược thành tiền mặt.
                </p>
              </div>
            </div>
          </div>

          {/* Deposit Orders Table */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="border-b border-[var(--border-subtle)] px-5 py-3.5">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Lịch sử đơn nạp Xu</h3>
            </div>
            {(overview?.recentDeposits ?? []).length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
                Chưa có đơn nạp Xu nào.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                      <th className="px-5 py-2.5 font-medium">Gói nạp</th>
                      <th className="px-4 py-2.5 font-medium">Phương thức</th>
                      <th className="px-4 py-2.5 font-medium text-right">Thanh toán</th>
                      <th className="px-4 py-2.5 font-medium text-right">Xu nhận</th>
                      <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                      <th className="px-5 py-2.5 font-medium text-right">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                    {(overview?.recentDeposits ?? []).map((dep) => {
                      const st = DEPOSIT_STATUS_TEXT[dep.status];
                      return (
                        <tr key={dep.id} className="h-10 hover:bg-[var(--bg-subtle)]/40">
                          <td className="px-5 py-2 font-semibold text-[var(--text-primary)]">{dep.packageLabel}</td>
                          <td className="px-4 py-2 text-[var(--text-secondary)]">{dep.paymentMethod}</td>
                          <td className="px-4 py-2 text-right text-[var(--text-secondary)]">
                            {dep.amountVnd.toLocaleString('vi-VN')}đ
                          </td>
                          <td className="px-4 py-2 text-right font-semibold text-[var(--success)]">
                            +{dep.totalCoins.toLocaleString('vi-VN')} Xu
                          </td>
                          <td className={`px-4 py-2 font-semibold ${st.color}`}>{st.label}</td>
                          <td className="px-5 py-2 text-right text-[var(--text-muted)]">
                            {formatDate(dep.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : !overview?.canWithdraw ? (
        /* Reader Restriction Notice */
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
              <Lock className="h-5 w-5" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Rút tiền mặt chỉ áp dụng cho Doanh thu Tác giả đã xác minh
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Để bảo vệ tính minh bạch tài chính, Xu nạp vào hoặc Xu thưởng nhiệm vụ chỉ dùng cho tiêu dùng nội bộ (mở chương VIP). Khi bạn trở thành Tác giả OWOC, doanh thu từ độc giả mở khóa chương VIP sẽ được ghi nhận vào ví doanh thu riêng và rút về ngân hàng Việt Nam.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-4 text-xs tabular-nums">
            <div>
              <p className="text-[var(--text-muted)]">OWOC Free</p>
              <p className="mt-0.5 font-bold text-[var(--text-primary)]">70% doanh thu · Phí 3%</p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">OWOC Plus</p>
              <p className="mt-0.5 font-bold text-[var(--text-primary)]">75% doanh thu · Phí 2%</p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">OWOC Pro</p>
              <p className="mt-0.5 font-bold text-[var(--text-primary)]">82% doanh thu · Phí 1%</p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">OWOC Ultra</p>
              <p className="mt-0.5 font-bold text-[var(--accent-primary)]">90% doanh thu · Phí 0%</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Link href="/studio" prefetch={false}>
              <Button variant="warm" size="sm">
                <PenTool className="h-4 w-4" />
                <span>Đăng ký trở thành Tác giả</span>
              </Button>
            </Link>
            <Link href="/dashboard/plans" prefetch={false}>
              <Button variant="outline" size="sm">
                <span>Xem quyền lợi gói Tác giả</span>
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        /* Author Withdrawal Workspace */
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Withdrawal Request Form */}
            <form
              onSubmit={handleCreateWithdrawal}
              className="lg:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">Tạo yêu cầu rút doanh thu</h3>
                  <p className="text-xs text-[var(--text-muted)] tabular-nums">
                    Gói {SUBSCRIPTION_PLAN_CATALOG[entitlements.tier].name}: tối thiểu{' '}
                    {entitlements.author.minWithdrawalCoins} Xu · phí {entitlements.author.withdrawalFeePercent}% · đã dùng{' '}
                    {overview.withdrawalsThisMonth}/{entitlements.author.monthlyWithdrawalLimit} lượt tháng này
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Tài khoản nhận tiền
                  </label>
                  <select
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    {overview.payoutAccounts.length === 0 ? (
                      <option value="">Chưa có tài khoản nhận tiền</option>
                    ) : (
                      overview.payoutAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.providerName} · {acc.accountNumberMasked} ({acc.accountHolder})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <Input
                  label="Số Xu doanh thu muốn rút"
                  type="number"
                  min={entitlements.author.minWithdrawalCoins}
                  max={overview.withdrawableCoins}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder={`Tối thiểu ${entitlements.author.minWithdrawalCoins}`}
                />
              </div>

              {/* Live Quote Breakdown */}
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-xs space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Số Xu yêu cầu rút</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {(Math.floor(Number(withdrawAmount) || 0)).toLocaleString('vi-VN')} Xu
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">
                    Phí xử lý ({entitlements.author.withdrawalFeePercent}%)
                  </span>
                  <span className="text-[var(--text-secondary)]">-{quote.feeCoins.toLocaleString('vi-VN')} Xu</span>
                </div>
                <div className="flex justify-between border-t border-[var(--border-subtle)] pt-1.5 font-bold">
                  <span className="text-[var(--text-primary)]">Số tiền thực nhận dự kiến</span>
                  <span className="text-[var(--success)]">{quote.netVnd.toLocaleString('vi-VN')}đ</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Thời gian xử lý dự kiến: {quote.slaLabel}
                </p>
                {!quote.valid && quote.error && (
                  <p className="text-[11px] text-[var(--danger)]">{quote.error}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  Xu sẽ được chuyển sang trạng thái tạm giữ ngay khi gửi và hoàn lại 100% nếu bạn hủy hoặc bị từ chối.
                </p>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!quote.valid || !selectedAccountId || !overview.flags.withdrawalsEnabled}
                  isLoading={submittingWithdrawal}
                >
                  <span>Gửi yêu cầu rút tiền</span>
                </Button>
              </div>
            </form>

            {/* Right Column: Convert Earnings + Payout Accounts */}
            <div className="space-y-4">
              {/* 0% Fee Convert */}
              <form
                onSubmit={handleConvertEarnings}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="h-4 w-4 text-[var(--accent-primary)]" />
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">
                    Chuyển sang Xu chi tiêu (Phí 0%)
                  </h3>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Chuyển nhanh Xu doanh thu sang ví chi tiêu để mở khóa truyện khác. Không thể hoàn tác về ví rút.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={overview.withdrawableCoins}
                    value={convertAmount}
                    onChange={(e) => setConvertAmount(e.target.value)}
                    className="h-9 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-semibold tabular-nums"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={overview.withdrawableCoins <= 0}
                    isLoading={converting}
                  >
                    <Coins className="h-3.5 w-3.5" />
                    <span>Chuyển</span>
                  </Button>
                </div>
              </form>

              {/* Saved Payout Accounts */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">Tài khoản nhận tiền đã lưu</h3>
                  <button
                    type="button"
                    onClick={() => setShowAddAccount((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{showAddAccount ? 'Đóng' : 'Thêm mới'}</span>
                  </button>
                </div>

                {showAddAccount && (
                  <form onSubmit={handleAddAccount} className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                    <select
                      value={accMethod}
                      onChange={(e) => setAccMethod(e.target.value as PayoutMethod)}
                      className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs"
                    >
                      <option value={PayoutMethod.BANK_TRANSFER}>Chuyển khoản Ngân hàng</option>
                      <option value={PayoutMethod.E_WALLET}>Ví điện tử (MoMo / ZaloPay)</option>
                    </select>
                    <Input
                      placeholder="Tên ngân hàng / ví (VD: Vietcombank)"
                      value={providerName}
                      onChange={(e) => setProviderName(e.target.value)}
                      required
                    />
                    <Input
                      placeholder="Số tài khoản / Số điện thoại ví"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      required
                    />
                    <Input
                      placeholder="Tên chủ tài khoản (IN HOA)"
                      value={accountHolder}
                      onChange={(e) => setAccountHolder(e.target.value)}
                      required
                    />
                    <Button type="submit" size="xs" variant="primary" className="w-full" isLoading={savingAccount}>
                      Lưu tài khoản
                    </Button>
                  </form>
                )}

                <div className="divide-y divide-[var(--border-subtle)]">
                  {overview.payoutAccounts.length === 0 ? (
                    <p className="py-2 text-xs text-[var(--text-muted)]">Chưa lưu tài khoản nào.</p>
                  ) : (
                    overview.payoutAccounts.map((acc) => (
                      <div key={acc.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--text-primary)] truncate">
                            {acc.providerName} · {acc.accountNumberMasked}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">{acc.accountHolder}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteAccount(acc.id)}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                          aria-label="Xóa tài khoản"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Withdrawal History Table */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="border-b border-[var(--border-subtle)] px-5 py-3.5">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Lịch sử yêu cầu rút doanh thu</h3>
            </div>
            {overview.recentWithdrawals.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
                Chưa có yêu cầu rút tiền nào.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                      <th className="px-5 py-2.5 font-medium">Tài khoản nhận</th>
                      <th className="px-4 py-2.5 font-medium text-right">Rút (Xu)</th>
                      <th className="px-4 py-2.5 font-medium text-right">Phí</th>
                      <th className="px-4 py-2.5 font-medium text-right">Thực nhận</th>
                      <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                      <th className="px-4 py-2.5 font-medium">Ngày tạo</th>
                      <th className="px-5 py-2.5 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                    {overview.recentWithdrawals.map((wd) => {
                      const st = WITHDRAWAL_STATUS_TEXT[wd.status];
                      return (
                        <tr key={wd.id} className="h-10 hover:bg-[var(--bg-subtle)]/40">
                          <td className="px-5 py-2">
                            <p className="font-semibold text-[var(--text-primary)]">
                              {wd.payoutAccount.providerName} · {wd.payoutAccount.accountNumberMasked}
                            </p>
                            {wd.reviewNote && (
                              <p className="text-[11px] text-[var(--text-muted)]">{wd.reviewNote}</p>
                            )}
                          </td>
                          <td className="px-4 py-2 text-right font-semibold text-[var(--text-primary)]">
                            {wd.grossCoins.toLocaleString('vi-VN')} Xu
                          </td>
                          <td className="px-4 py-2 text-right text-[var(--text-muted)]">
                            {wd.feeCoins.toLocaleString('vi-VN')} Xu ({wd.feePercent}%)
                          </td>
                          <td className="px-4 py-2 text-right font-bold text-[var(--success)]">
                            {wd.netVnd.toLocaleString('vi-VN')}đ
                          </td>
                          <td className={`px-4 py-2 font-semibold ${st.color}`}>{st.label}</td>
                          <td className="px-4 py-2 text-[var(--text-muted)]">{formatDate(wd.createdAt)}</td>
                          <td className="px-5 py-2 text-right">
                            {wd.status === WithdrawalStatus.PENDING ? (
                              <Button
                                size="xs"
                                variant="outline"
                                isLoading={cancellingWithdrawalId === wd.id}
                                onClick={() => handleCancelWithdrawal(wd.id)}
                              >
                                Hủy yêu cầu
                              </Button>
                            ) : (
                              <span className="text-[11px] text-[var(--text-muted)]">
                                {wd.providerRef || '—'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
