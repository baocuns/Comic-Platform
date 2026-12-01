'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Coins,
  Crown,
  Flame,
  ReceiptText,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  getCultivationInfo,
  getRewardSourceLabel,
  SUBSCRIPTION_PLAN_CATALOG,
  SubscriptionRolloutMode,
  SubscriptionTier,
  XU_TO_VND_RATE,
  type BillingAnalyticsResponse,
  type RewardTransactionItem,
  type SubscriptionCatalogResponse,
  type WalletOverviewResponse,
} from 'shared';
import { api } from '@/lib/api-client';
import { formatRelativeTime } from '@/lib/format';
import { useAuthStore } from '@/stores/auth-store';

const ROLLOUT_LABELS: Record<SubscriptionRolloutMode, string> = {
  [SubscriptionRolloutMode.DISABLED]: 'Chưa mở bán',
  [SubscriptionRolloutMode.PREVIEW]: 'Chế độ xem trước',
  [SubscriptionRolloutMode.SANDBOX]: 'Chế độ Sandbox thử nghiệm',
  [SubscriptionRolloutMode.LIVE]: 'Đang mở bán chính thức',
};

export default function DashboardOverviewPage() {
  const { user, accessToken } = useAuthStore();
  const [wallet, setWallet] = useState<WalletOverviewResponse | null>(null);
  const [analytics, setAnalytics] = useState<BillingAnalyticsResponse | null>(null);
  const [catalog, setCatalog] = useState<SubscriptionCatalogResponse | null>(null);
  const [recentTx, setRecentTx] = useState<RewardTransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const fetchOverviewData = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken) return null;
      const [wRes, aRes, sRes, txRes] = await Promise.all([
        api.get<{ data: WalletOverviewResponse }>('/wallet/overview', { token: accessToken, signal }),
        api.get<{ data: BillingAnalyticsResponse }>('/wallet/analytics', { token: accessToken, signal }),
        api.get<{ data: SubscriptionCatalogResponse }>('/subscriptions/me', { token: accessToken, signal }),
        api.get<{ data: RewardTransactionItem[] }>('/gamification/transactions?currency=COIN&page=1&limit=8', {
          token: accessToken,
          signal,
        }),
      ]);
      return {
        wallet: wRes.data,
        analytics: aRes.data,
        catalog: sRes.data,
        recentTx: txRes.data || [],
      };
    },
    [accessToken],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchOverviewData(controller.signal)
      .then((data) => {
        if (data && !controller.signal.aborted) {
          setWallet(data.wallet);
          setAnalytics(data.analytics);
          setCatalog(data.catalog);
          setRecentTx(data.recentTx);
        }
      })
      .catch(() => {
        // Ignore abort / transient errors
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [fetchOverviewData]);

  if (!user) return null;

  const isCreator = Boolean(wallet?.canWithdraw || ['AUTHOR', 'MODERATOR', 'ADMIN'].includes(user.role));
  const activeTier = catalog?.effectiveEntitlements.tier ?? user.subscriptionTier ?? SubscriptionTier.FREE;
  const activePlan = SUBSCRIPTION_PLAN_CATALOG[activeTier];
  const realm = getCultivationInfo(user.level, user.experience);
  const series = analytics?.monthlySeries ?? [];
  const maxBarVal = Math.max(
    10,
    ...series.map((p) => Math.max(p.inflowCoins, p.outflowCoins, p.earnedRevenueCoins)),
  );
  const hoveredPoint = hoveredMonth ? series.find((p) => p.monthKey === hoveredMonth) ?? null : null;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div>
        <h2 className="font-serif text-2xl font-bold text-[var(--text-primary)]">
          Xin chào, {user.displayName}
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Theo dõi số dư Xu, dòng tiền chi tiêu, gói thành viên và tiện ích tài khoản tại một nơi duy nhất.
        </p>
      </div>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>Xu khả dụng</span>
            <Coins className="h-4 w-4 text-[var(--accent-warm)]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {(wallet?.spendableCoins ?? user.coins).toLocaleString('vi-VN')} Xu
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            ≈ {((wallet?.spendableCoins ?? user.coins) * XU_TO_VND_RATE).toLocaleString('vi-VN')}đ · Dùng mở chương VIP
          </p>
        </div>

        {isCreator ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
              <span>Doanh thu có thể rút</span>
              <ArrowUpRight className="h-4 w-4 text-[var(--success)]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[var(--success)] tabular-nums">
              {(wallet?.withdrawableCoins ?? user.withdrawableCoins ?? 0).toLocaleString('vi-VN')} Xu
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
              Tạm giữ: {(wallet?.escrowedCoins ?? user.escrowedCoins ?? 0).toLocaleString('vi-VN')} Xu · Chia sẻ{' '}
              {wallet?.entitlements.author.authorRevenuePercent ?? 70}%
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
              <span>Chi tiêu tháng này</span>
              <ReceiptText className="h-4 w-4 text-[var(--accent-primary)]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              {(wallet?.monthlySpentCoins ?? 0).toLocaleString('vi-VN')} Xu
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
              Tổng đã mở {analytics?.totalUnlockedChapters ?? 0} chương VIP
            </p>
          </div>
        )}

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>Gói thành viên</span>
            <Crown className="h-4 w-4 text-[var(--accent-primary)]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{activePlan.name}</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {catalog ? ROLLOUT_LABELS[catalog.flags.mode] : 'Đang tải trạng thái...'}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>Cảnh giới Tu Luyện</span>
            <Flame className="h-4 w-4 text-[var(--accent-warm)]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            Cấp {realm.level}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {realm.fullTitle} · Chuỗi {user.loginStreak} ngày · XP x
            {(catalog?.effectiveEntitlements.reader.xpMultiplier ?? 1).toFixed(2).replace(/\.00$/, '')}
          </p>
        </div>
      </div>

      {/* Main Two-Column Grid: Cashflow Chart + Active Entitlements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 6-Month Cashflow Chart */}
        <div className="lg:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Dòng chảy Xu 6 tháng gần nhất</h3>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {hoveredPoint
                  ? `${hoveredPoint.label}: Nhận +${hoveredPoint.inflowCoins.toLocaleString('vi-VN')} Xu · Chi -${hoveredPoint.outflowCoins.toLocaleString('vi-VN')} Xu${
                      isCreator ? ` · Doanh thu +${hoveredPoint.earnedRevenueCoins.toLocaleString('vi-VN')} Xu` : ''
                    }`
                  : `Tổng nhận +${(analytics?.totalInflowCoins ?? 0).toLocaleString('vi-VN')} Xu · Tổng chi -${(analytics?.totalOutflowCoins ?? 0).toLocaleString('vi-VN')} Xu`}
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[var(--accent-primary)]" />
                Xu vào
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[var(--accent-warm)]" />
                Chi tiêu
              </span>
              {isCreator && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[var(--success)]" />
                  Doanh thu
                </span>
              )}
            </div>
          </div>

          {loading ? (
            <div className="mt-5 h-48 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
          ) : (
            <div className="mt-5 grid grid-cols-6 gap-3 h-48 items-end pt-4">
              {series.map((point) => {
                const inflowPct = Math.max(4, Math.round((point.inflowCoins / maxBarVal) * 100));
                const outflowPct = Math.max(4, Math.round((point.outflowCoins / maxBarVal) * 100));
                const revPct = Math.max(4, Math.round((point.earnedRevenueCoins / maxBarVal) * 100));
                const isActive = hoveredMonth === point.monthKey;
                return (
                  <div
                    key={point.monthKey}
                    onMouseEnter={() => setHoveredMonth(point.monthKey)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    className={`flex h-full flex-col justify-end items-center gap-2 rounded-lg px-1 py-1 transition-colors ${
                      isActive ? 'bg-[var(--bg-subtle)]/70' : ''
                    }`}
                  >
                    <div className="flex w-full flex-1 items-end justify-center gap-1.5 px-1">
                      <div
                        className="w-3 sm:w-3.5 rounded-t-sm bg-[var(--accent-primary)] transition-all"
                        style={{ height: `${point.inflowCoins > 0 ? inflowPct : 3}%`, opacity: point.inflowCoins > 0 ? 1 : 0.2 }}
                        title={`Xu vào: +${point.inflowCoins} Xu`}
                      />
                      <div
                        className="w-3 sm:w-3.5 rounded-t-sm bg-[var(--accent-warm)] transition-all"
                        style={{ height: `${point.outflowCoins > 0 ? outflowPct : 3}%`, opacity: point.outflowCoins > 0 ? 1 : 0.2 }}
                        title={`Chi tiêu: -${point.outflowCoins} Xu`}
                      />
                      {isCreator && (
                        <div
                          className="w-3 sm:w-3.5 rounded-t-sm bg-[var(--success)] transition-all"
                          style={{
                            height: `${point.earnedRevenueCoins > 0 ? revPct : 3}%`,
                            opacity: point.earnedRevenueCoins > 0 ? 1 : 0.2,
                          }}
                          title={`Doanh thu tác giả: +${point.earnedRevenueCoins} Xu`}
                        />
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                      {point.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Active Entitlements Snapshot */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Đặc quyền đang áp dụng</h3>
              <span className="text-xs font-semibold text-[var(--accent-primary)]">{activePlan.name}</span>
            </div>

            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-[var(--text-muted)]">Giảm giá mở chương VIP</dt>
                <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                  {catalog?.effectiveEntitlements.reader.vipUnlockDiscountPercent ?? 0}%
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[var(--text-muted)]">Xu định kỳ hàng tháng</dt>
                <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                  +{catalog?.effectiveEntitlements.reader.monthlyCoinStipend ?? 0} Xu
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[var(--text-muted)]">Hệ số thưởng XP</dt>
                <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                  x{(catalog?.effectiveEntitlements.reader.xpMultiplier ?? 1).toFixed(2).replace(/\.00$/, '')}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[var(--text-muted)]">Vé mở VIP miễn phí còn lại</dt>
                <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                  {catalog?.currentSubscription?.freeVipPassesRemaining ?? 0} vé
                </dd>
              </div>
              {isCreator && (
                <>
                  <div className="border-t border-[var(--border-subtle)] pt-2.5 flex items-center justify-between">
                    <dt className="text-[var(--text-muted)]">Tỷ lệ doanh thu tác giả</dt>
                    <dd className="font-semibold text-[var(--success)] tabular-nums">
                      {catalog?.effectiveEntitlements.author.authorRevenuePercent ?? 70}%
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[var(--text-muted)]">Phí rút & Ngưỡng tối thiểu</dt>
                    <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                      {catalog?.effectiveEntitlements.author.withdrawalFeePercent ?? 3}% ·{' '}
                      {catalog?.effectiveEntitlements.author.minWithdrawalCoins ?? 500} Xu
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </div>

          <div className="mt-5 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <Link
              href="/dashboard/plans"
              prefetch={false}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
            >
              <span>Xem so sánh Plus · Pro · Ultra</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Coin Ledger + Quick Utilities */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Biến động Xu gần đây</h3>
            <Link
              href="/dashboard/billing"
              prefetch={false}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
            >
              <span>Xem toàn bộ sao kê</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
              ))}
            </div>
          ) : recentTx.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)]">
              Chưa có giao dịch Xu nào. Nạp Xu hoặc điểm danh hàng ngày để bắt đầu.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recentTx.map((tx) => {
                const positive = tx.amount >= 0;
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-5 py-2.5 min-h-[44px] hover:bg-[var(--bg-subtle)]/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          positive
                            ? 'bg-[var(--success-soft)] text-[var(--success)]'
                            : 'bg-[var(--accent-warm-soft)] text-[var(--accent-warm)]'
                        }`}
                      >
                        {positive ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {tx.note || getRewardSourceLabel(tx.source)}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {getRewardSourceLabel(tx.source)} · {formatRelativeTime(tx.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p
                        className={`text-xs font-bold ${
                          positive ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                        }`}
                      >
                        {positive ? `+${tx.amount.toLocaleString('vi-VN')}` : tx.amount.toLocaleString('vi-VN')} Xu
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Còn {tx.balanceAfter.toLocaleString('vi-VN')} Xu
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Actions List */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="border-b border-[var(--border-subtle)] px-5 py-3.5">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Lối tắt quản trị nhanh</h3>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            <Link
              href="/dashboard/wallet"
              prefetch={false}
              className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[var(--bg-subtle)]/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Wallet className="h-4 w-4 text-[var(--accent-warm)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">Nạp Xu & Rút doanh thu</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {isCreator ? 'Nạp gói ưu đãi, quản lý ngân hàng, rút Xu' : 'Nạp gói Xu ưu đãi qua VietQR, MoMo, VNPay'}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
            </Link>

            <Link
              href="/dashboard/billing"
              prefetch={false}
              className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[var(--bg-subtle)]/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <ReceiptText className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">Chi tiêu & Xuất sao kê CSV</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    Phân tích danh mục chi tiêu và chương VIP đã mua
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
            </Link>

            <Link
              href="/dashboard/utilities"
              prefetch={false}
              className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[var(--bg-subtle)]/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <SlidersHorizontal className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">Tiện ích đọc & Bảo mật</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    Đổi mật khẩu, cấu hình trình đọc, xuất dữ liệu
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
            </Link>

            <Link
              href="/cultivation"
              prefetch={false}
              className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[var(--bg-subtle)]/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Sparkles className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">Tàng Kinh Các · Điểm danh</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    Nhận Xu & XP miễn phí mỗi ngày từ nhiệm vụ
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
