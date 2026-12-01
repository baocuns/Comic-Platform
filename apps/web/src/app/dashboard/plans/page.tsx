'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  BookOpen,
  Check,
  Crown,
  PenTool,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Table2,
  XCircle,
} from 'lucide-react';
import {
  ANNUAL_DISCOUNT_PERCENT,
  BillingCycle,
  SUBSCRIPTION_PLAN_CATALOG,
  SubscriptionRolloutMode,
  SubscriptionTier,
  UserRole,
  type SubscriptionCatalogResponse,
  type SubscriptionPlanDefinition,
  type UserProfile,
  type UserSubscriptionRecord,
} from 'shared';
import { api, ApiError } from '@/lib/api-client';
import { formatDate } from '@/lib/format';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';

const ROLLOUT_BANNER: Record<SubscriptionRolloutMode, { title: string; desc: string }> = {
  [SubscriptionRolloutMode.DISABLED]: {
    title: 'Hệ thống gói thành viên đang tạm đóng',
    desc: 'Các gói OWOC Plus, Pro và Ultra đang ở giai đoạn chuẩn bị hạ tầng và sẽ sớm mở bán.',
  },
  [SubscriptionRolloutMode.PREVIEW]: {
    title: 'Chế độ xem trước (Preview) — Đăng ký danh sách chờ',
    desc: 'Bạn có thể tham khảo toàn bộ quyền lợi Độc giả & Tác giả và đăng ký nhận thông báo ưu đãi khi mở bán chính thức.',
  },
  [SubscriptionRolloutMode.SANDBOX]: {
    title: 'Chế độ thử nghiệm Sandbox đang bật',
    desc: 'Bạn có thể kích hoạt, chuyển đổi hoặc mô phỏng gia hạn gói Plus · Pro · Ultra miễn phí để trải nghiệm đầy đủ đặc quyền ngay lập tức.',
  },
  [SubscriptionRolloutMode.LIVE]: {
    title: 'Hệ thống gói thành viên đang hoạt động chính thức',
    desc: 'Quyền lợi áp dụng tự động sau khi kích hoạt và gia hạn theo chu kỳ đã chọn.',
  },
};

const ARTWORK_LABELS = {
  STANDARD: 'Tiêu chuẩn (WebP)',
  HD: 'Cao cấp (HD)',
  LOSSLESS: 'Nguyên bản (Lossless)',
} as const;

const MODERATION_LABELS = {
  STANDARD: 'Hàng chờ chuẩn',
  ELEVATED: 'Ưu tiên mức 1',
  FAST_TRACK: 'Duyệt nhanh Fast-Track',
  DEDICATED: 'Kiểm duyệt viên riêng',
} as const;

const STICKER_LABELS = {
  STANDARD: 'Cơ bản',
  PLUS: 'Bộ OWOC Plus',
  ANIMATED: 'Nhãn động Animated',
  ALL_PATRON: 'Toàn bộ + Huy hiệu Bảo trợ',
} as const;

function formatLimit(n: number, suffix: string): string {
  return n < 0 ? 'Không giới hạn' : `${n.toLocaleString('vi-VN')} ${suffix}`;
}

export default function DashboardPlansPage() {
  const { user, accessToken, updateUser } = useAuthStore();
  const { toast } = useToast();

  const [catalog, setCatalog] = useState<SubscriptionCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(BillingCycle.MONTHLY);
  const [streamView, setStreamView] = useState<'reader' | 'author' | 'compare'>('reader');
  const [busyTier, setBusyTier] = useState<SubscriptionTier | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const fetchCatalog = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken) return null;
      const res = await api.get<{ data: SubscriptionCatalogResponse }>('/subscriptions/catalog', {
        token: accessToken,
        signal,
      });
      return res.data;
    },
    [accessToken],
  );

  const loadCatalog = useCallback(async () => {
    try {
      const data = await fetchCatalog();
      if (data) setCatalog(data);
    } catch {
      // Ignore
    }
  }, [fetchCatalog]);

  useEffect(() => {
    const controller = new AbortController();
    fetchCatalog(controller.signal)
      .then((data) => {
        if (data && !controller.signal.aborted) setCatalog(data);
      })
      .catch(() => {
        // Ignore
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [fetchCatalog]);

  if (!user) return null;

  const isAdmin = user.role === UserRole.ADMIN;
  const mode = catalog?.flags.mode ?? SubscriptionRolloutMode.SANDBOX;
  const currentSub = catalog?.currentSubscription ?? null;
  const activeTier = catalog?.effectiveEntitlements.tier ?? SubscriptionTier.FREE;
  const canCheckout = mode === SubscriptionRolloutMode.SANDBOX || mode === SubscriptionRolloutMode.LIVE || isAdmin;

  const handleCheckout = async (tier: SubscriptionTier) => {
    if (!accessToken || busyTier) return;
    setBusyTier(tier);
    try {
      const res = await api.post<{
        data: {
          subscription: UserSubscriptionRecord;
          user: UserProfile;
        };
      }>('/subscriptions/checkout', { tier, billingCycle }, { token: accessToken });

      if (res.data.user) {
        updateUser({
          coins: res.data.user.coins,
          subscriptionTier: res.data.user.subscriptionTier,
        });
      }
      const plan = SUBSCRIPTION_PLAN_CATALOG[tier];
      toast.success(
        `Đã kích hoạt ${plan.name} (+${plan.entitlements.reader.monthlyCoinStipend} Xu định kỳ)!`,
      );
      await loadCatalog();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không thể kích hoạt gói');
    } finally {
      setBusyTier(null);
    }
  };

  const handleToggleWaitlist = async () => {
    if (!accessToken || busyAction) return;
    setBusyAction('waitlist');
    try {
      const res = await api.post<{ data: { onWaitlist: boolean } }>('/subscriptions/waitlist', undefined, {
        token: accessToken,
      });
      toast.success(
        res.data.onWaitlist
          ? 'Đã đăng ký danh sách chờ mở bán OWOC Plus · Pro · Ultra!'
          : 'Đã hủy khỏi danh sách chờ',
      );
      await loadCatalog();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Thao tác thất bại');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelOrResume = async (cancel: boolean) => {
    if (!accessToken || busyAction) return;
    setBusyAction(cancel ? 'cancel' : 'resume');
    try {
      await api.post(cancel ? '/subscriptions/cancel' : '/subscriptions/resume', undefined, {
        token: accessToken,
      });
      toast.info(
        cancel
          ? 'Đã tắt tự động gia hạn. Quyền lợi vẫn giữ nguyên đến hết chu kỳ hiện tại.'
          : 'Đã bật lại tự động gia hạn gói thành viên.',
      );
      await loadCatalog();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Thao tác thất bại');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSandboxRenew = async () => {
    if (!accessToken || busyAction) return;
    setBusyAction('renew');
    try {
      const res = await api.post<{ data: { user: UserProfile } }>('/subscriptions/sandbox/renew', undefined, {
        token: accessToken,
      });
      if (res.data.user) {
        updateUser({ coins: res.data.user.coins });
      }
      toast.success('Đã mô phỏng gia hạn chu kỳ mới và cộng Xu định kỳ Sandbox!');
      await loadCatalog();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gia hạn Sandbox thất bại');
    } finally {
      setBusyAction(null);
    }
  };

  const getStreamHighlights = (plan: SubscriptionPlanDefinition): string[] => {
    const r = plan.entitlements.reader;
    const a = plan.entitlements.author;
    if (streamView === 'author') {
      return [
        `Chia sẻ ${a.authorRevenuePercent}% doanh thu chương VIP`,
        `Phí rút ${a.withdrawalFeePercent}% · Tối thiểu ${a.minWithdrawalCoins} Xu`,
        `${a.monthlyWithdrawalLimit} lần rút/tháng · ${a.withdrawalSlaLabel}`,
        `Tối đa ${formatLimit(a.maxActiveComics, 'truyện')} · ${a.maxUploadSizeMb}MB/trang`,
        `Kiểm duyệt: ${MODERATION_LABELS[a.moderationPriority]}`,
        a.monthlySpotlightBoosts > 0
          ? `${a.monthlySpotlightBoosts} lượt đẩy đề cử trang chủ/tháng`
          : 'Thống kê tác phẩm 30 ngày cơ bản',
      ];
    }
    return [
      r.monthlyCoinStipend > 0
        ? `Tặng +${r.monthlyCoinStipend} Xu chi tiêu mỗi tháng`
        : 'Tích Xu qua điểm danh & nhiệm vụ hàng ngày',
      r.vipUnlockDiscountPercent > 0
        ? `Giảm ${r.vipUnlockDiscountPercent}% mọi chương VIP${r.monthlyFreeVipPasses > 0 ? ` + ${r.monthlyFreeVipPasses} vé VIP miễn phí` : ''}`
        : 'Mở khóa chương VIP theo giá niêm yết',
      `Hệ số thưởng XP x${r.xpMultiplier} · ${r.monthlyStreakShields} khiên bảo vệ chuỗi`,
      r.earlyAccessHours > 0
        ? `Đọc sớm chương mới trước ${r.earlyAccessHours} giờ`
        : 'Đọc chương theo lịch phát hành chuẩn',
      `${r.adFree ? 'Không quảng cáo · ' : ''}Ảnh ${ARTWORK_LABELS[r.artworkQuality]}`,
      `Tủ sách ${formatLimit(r.maxBookmarks, 'truyện')}${r.cloudReaderPresets ? ' · Đồng bộ cấu hình đọc' : ''}`,
    ];
  };

  const banner = ROLLOUT_BANNER[mode];

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[var(--text-primary)]">
            Gói thành viên OWOC Plus · Pro · Ultra
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Một gói duy nhất mở khóa đồng thời hai luồng đặc quyền cho cả Độc giả và Tác giả.
          </p>
        </div>

        {/* Billing Cycle Toggle */}
        <div className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shrink-0">
          <button
            type="button"
            onClick={() => setBillingCycle(BillingCycle.MONTHLY)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              billingCycle === BillingCycle.MONTHLY
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Theo tháng
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle(BillingCycle.ANNUAL)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              billingCycle === BillingCycle.ANNUAL
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Theo năm · Tiết kiệm {ANNUAL_DISCOUNT_PERCENT}%
          </button>
        </div>
      </div>

      {/* Rollout Mode Status Bar */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)] mt-0.5 shrink-0" />
          <div className="text-xs">
            <p className="font-bold text-[var(--text-primary)]">{banner.title}</p>
            <p className="mt-0.5 text-[var(--text-secondary)]">{banner.desc}</p>
          </div>
        </div>
        {mode === SubscriptionRolloutMode.PREVIEW && (
          <Button
            size="xs"
            variant={catalog?.onWaitlist ? 'outline' : 'warm'}
            isLoading={busyAction === 'waitlist'}
            onClick={handleToggleWaitlist}
          >
            <BellRing className="h-3.5 w-3.5" />
            <span>{catalog?.onWaitlist ? 'Đã trong danh sách chờ' : 'Đăng ký danh sách chờ'}</span>
          </Button>
        )}
      </div>

      {/* Active Subscription Banner */}
      {currentSub && (
        <div className="rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary-soft)]/40 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-[var(--accent-primary)]" />
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Đang sử dụng {SUBSCRIPTION_PLAN_CATALOG[currentSub.tier].name} (
                {currentSub.billingCycle === BillingCycle.ANNUAL ? 'Chu kỳ năm' : 'Chu kỳ tháng'})
              </p>
            </div>
            <p className="text-[var(--text-secondary)] tabular-nums">
              Hiệu lực đến {formatDate(currentSub.currentPeriodEnd)} · Vé VIP miễn phí còn lại:{' '}
              {currentSub.freeVipPassesRemaining} · Khiên giữ chuỗi: {currentSub.streakShieldsRemaining}
              {currentSub.cancelAtPeriodEnd ? ' · Đã tắt tự động gia hạn' : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(mode === SubscriptionRolloutMode.SANDBOX || isAdmin) && (
              <Button
                size="xs"
                variant="outline"
                isLoading={busyAction === 'renew'}
                onClick={handleSandboxRenew}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Giả lập gia hạn (Sandbox)</span>
              </Button>
            )}
            {currentSub.cancelAtPeriodEnd ? (
              <Button
                size="xs"
                variant="primary"
                isLoading={busyAction === 'resume'}
                onClick={() => handleCancelOrResume(false)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Khôi phục gia hạn</span>
              </Button>
            ) : (
              <Button
                size="xs"
                variant="outline"
                isLoading={busyAction === 'cancel'}
                onClick={() => handleCancelOrResume(true)}
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>Hủy gia hạn cuối kỳ</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Dual-Stream View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          <button
            type="button"
            onClick={() => setStreamView('reader')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              streamView === 'reader'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Quyền lợi Độc giả</span>
          </button>
          <button
            type="button"
            onClick={() => setStreamView('author')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              streamView === 'author'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            <span>Quyền lợi Tác giả</span>
          </button>
          <button
            type="button"
            onClick={() => setStreamView('compare')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              streamView === 'compare'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>So sánh đầy đủ 2 luồng</span>
          </button>
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          Chuyển qua lại giữa hai luồng để xem chi tiết đặc quyền tương ứng với vai trò của bạn.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-80 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
          ))}
        </div>
      ) : (
        <>
          {/* 4-Column Tier Cards (shown for Reader or Author stream view) */}
          {streamView !== 'compare' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {(catalog?.plans ?? []).map((plan) => {
              const isCurrent = activeTier === plan.tier;
              const tierEnabled = catalog?.flags.enabledTiers[plan.tier] ?? true;
              const priceVnd =
                billingCycle === BillingCycle.ANNUAL ? plan.annualPriceVnd : plan.monthlyPriceVnd;
              const monthlyEquivalent =
                billingCycle === BillingCycle.ANNUAL && priceVnd > 0
                  ? Math.round(priceVnd / 12)
                  : priceVnd;
              const highlights = getStreamHighlights(plan);

              return (
                <div
                  key={plan.tier}
                  className={`flex flex-col justify-between rounded-xl border p-5 transition-colors ${
                    isCurrent
                      ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)]'
                      : plan.tier === SubscriptionTier.PRO
                        ? 'border-[var(--accent-warm)]/60 bg-[var(--bg-surface)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-serif text-lg font-bold text-[var(--text-primary)]">
                        {plan.name}
                      </h3>
                      {isCurrent ? (
                        <span className="text-[11px] font-bold text-[var(--accent-primary)]">Đang dùng</span>
                      ) : plan.highlightBadge ? (
                        <span className="text-[11px] font-bold text-[var(--accent-warm)]">
                          {plan.highlightBadge}
                        </span>
                      ) : null}
                    </div>

                    <p className="mt-1 text-xs text-[var(--text-muted)]">{plan.targetAudience}</p>

                    <div className="mt-4 border-y border-[var(--border-subtle)] py-3 tabular-nums">
                      {priceVnd === 0 ? (
                        <p className="text-2xl font-bold text-[var(--text-primary)]">0đ</p>
                      ) : (
                        <>
                          <p className="text-2xl font-bold text-[var(--text-primary)]">
                            {priceVnd.toLocaleString('vi-VN')}đ
                            <span className="text-xs font-normal text-[var(--text-muted)]">
                              /{billingCycle === BillingCycle.ANNUAL ? 'năm' : 'tháng'}
                            </span>
                          </p>
                          {billingCycle === BillingCycle.ANNUAL && (
                            <p className="mt-0.5 text-[11px] text-[var(--success)]">
                              Chỉ khoảng {monthlyEquivalent.toLocaleString('vi-VN')}đ/tháng
                            </p>
                          )}
                        </>
                      )}
                    </div>

                    <ul className="mt-4 space-y-2 text-xs text-[var(--text-secondary)]">
                      {highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check className="h-3.5 w-3.5 text-[var(--success)] mt-0.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-3 border-t border-[var(--border-subtle)]">
                    {plan.tier === SubscriptionTier.FREE ? (
                      <Button className="w-full" size="sm" variant="outline" disabled>
                        {isCurrent ? 'Gói mặc định hiện tại' : 'Gói miễn phí cơ bản'}
                      </Button>
                    ) : !tierEnabled ? (
                      <Button className="w-full" size="sm" variant="outline" disabled>
                        Tạm khóa bởi quản trị viên
                      </Button>
                    ) : !canCheckout ? (
                      <Button
                        className="w-full"
                        size="sm"
                        variant={catalog?.onWaitlist ? 'outline' : 'secondary'}
                        isLoading={busyAction === 'waitlist'}
                        onClick={handleToggleWaitlist}
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        <span>{catalog?.onWaitlist ? 'Đã đăng ký chờ' : 'Nhận thông báo mở bán'}</span>
                      </Button>
                    ) : (
                      <Button
                        className="w-full"
                        size="sm"
                        variant={plan.tier === SubscriptionTier.PRO ? 'warm' : 'primary'}
                        disabled={isCurrent && currentSub?.billingCycle === billingCycle}
                        isLoading={busyTier === plan.tier}
                        onClick={() => handleCheckout(plan.tier)}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>
                          {isCurrent
                            ? currentSub?.billingCycle === billingCycle
                              ? 'Đang sử dụng gói này'
                              : `Chuyển chu kỳ ${billingCycle === BillingCycle.ANNUAL ? 'năm' : 'tháng'}`
                            : mode === SubscriptionRolloutMode.SANDBOX
                              ? `Kích hoạt thử ${plan.name}`
                              : `Đăng ký ${plan.name}`}
                        </span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}

          {/* Full Dual-Stream Comparison Table (Always visible when 'compare' selected, or below cards) */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="border-b border-[var(--border-subtle)] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Bảng so sánh chi tiết hai luồng quyền lợi (Độc giả & Tác giả)
              </h3>
              <span className="text-xs text-[var(--text-muted)]">
                Chiết khấu người đọc không làm giảm doanh thu của tác giả
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]">
                    <th className="px-5 py-3 font-semibold min-w-52">Quyền lợi</th>
                    <th className="px-4 py-3 font-semibold text-center">OWOC Free</th>
                    <th className="px-4 py-3 font-semibold text-center">OWOC Plus</th>
                    <th className="px-4 py-3 font-semibold text-center text-[var(--accent-warm)]">OWOC Pro</th>
                    <th className="px-4 py-3 font-semibold text-center text-[var(--accent-primary)]">OWOC Ultra</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {/* Stream A: Reader */}
                  <tr className="bg-[var(--bg-subtle)]/60">
                    <td colSpan={5} className="px-5 py-2 font-bold text-[var(--text-primary)]">
                      Luồng 1 · Quyền lợi Độc giả (General Users)
                    </td>
                  </tr>
                  {[
                    {
                      label: 'Xu chi tiêu tặng mỗi tháng',
                      vals: (p: SubscriptionPlanDefinition) =>
                        p.entitlements.reader.monthlyCoinStipend > 0
                          ? `+${p.entitlements.reader.monthlyCoinStipend} Xu`
                          : '—',
                    },
                    {
                      label: 'Giảm giá mở khóa chương VIP',
                      vals: (p: SubscriptionPlanDefinition) =>
                        p.entitlements.reader.vipUnlockDiscountPercent > 0
                          ? `-${p.entitlements.reader.vipUnlockDiscountPercent}%`
                          : '0%',
                    },
                    {
                      label: 'Vé mở khóa VIP miễn phí / tháng',
                      vals: (p: SubscriptionPlanDefinition) =>
                        p.entitlements.reader.monthlyFreeVipPasses > 0
                          ? `${p.entitlements.reader.monthlyFreeVipPasses} vé`
                          : '—',
                    },
                    {
                      label: 'Hệ số thưởng XP Tu Luyện',
                      vals: (p: SubscriptionPlanDefinition) => `x${p.entitlements.reader.xpMultiplier}`,
                    },
                    {
                      label: 'Khiên bảo vệ chuỗi điểm danh / tháng',
                      vals: (p: SubscriptionPlanDefinition) =>
                        p.entitlements.reader.monthlyStreakShields > 0
                          ? `${p.entitlements.reader.monthlyStreakShields} khiên`
                          : '—',
                    },
                    {
                      label: 'Đọc sớm chương mới',
                      vals: (p: SubscriptionPlanDefinition) =>
                        p.entitlements.reader.earlyAccessHours > 0
                          ? `Sớm ${p.entitlements.reader.earlyAccessHours} giờ`
                          : 'Chuẩn',
                    },
                    {
                      label: 'Trải nghiệm không quảng cáo',
                      vals: (p: SubscriptionPlanDefinition) => (p.entitlements.reader.adFree ? 'Có' : 'Không'),
                    },
                    {
                      label: 'Chất lượng hình ảnh & đồng bộ đọc',
                      vals: (p: SubscriptionPlanDefinition) =>
                        `${ARTWORK_LABELS[p.entitlements.reader.artworkQuality]}${p.entitlements.reader.cloudReaderPresets ? ' + Cloud' : ''}`,
                    },
                    {
                      label: 'Giới hạn Tủ sách',
                      vals: (p: SubscriptionPlanDefinition) =>
                        formatLimit(p.entitlements.reader.maxBookmarks, 'truyện'),
                    },
                    {
                      label: 'Nhãn dán bình luận & Huy hiệu',
                      vals: (p: SubscriptionPlanDefinition) => STICKER_LABELS[p.entitlements.reader.stickerTier],
                    },
                  ].map((row) => (
                    <tr key={row.label} className="h-10 hover:bg-[var(--bg-subtle)]/30">
                      <td className="px-5 py-2 font-medium text-[var(--text-secondary)]">{row.label}</td>
                      {(catalog?.plans ?? []).map((p) => (
                        <td key={p.tier} className="px-4 py-2 text-center font-semibold text-[var(--text-primary)]">
                          {row.vals(p)}
                        </td>
                      ))}
                    </tr>
                  ))}

                  {/* Stream B: Author */}
                  <tr className="bg-[var(--bg-subtle)]/60">
                    <td colSpan={5} className="px-5 py-2 font-bold text-[var(--text-primary)]">
                      Luồng 2 · Quyền lợi Tác giả (Authors & Creators)
                    </td>
                  </tr>
                  {[
                    {
                      label: 'Tỷ lệ chia sẻ doanh thu chương VIP',
                      vals: (p: SubscriptionPlanDefinition) => `${p.entitlements.author.authorRevenuePercent}%`,
                    },
                    {
                      label: 'Ngưỡng rút doanh thu tối thiểu',
                      vals: (p: SubscriptionPlanDefinition) => `${p.entitlements.author.minWithdrawalCoins} Xu`,
                    },
                    {
                      label: 'Phí xử lý rút tiền',
                      vals: (p: SubscriptionPlanDefinition) => `${p.entitlements.author.withdrawalFeePercent}%`,
                    },
                    {
                      label: 'Số lần rút tối đa / tháng & SLA',
                      vals: (p: SubscriptionPlanDefinition) =>
                        `${p.entitlements.author.monthlyWithdrawalLimit} lần · ${p.entitlements.author.withdrawalSlaLabel}`,
                    },
                    {
                      label: 'Số truyện đang hoạt động',
                      vals: (p: SubscriptionPlanDefinition) =>
                        formatLimit(p.entitlements.author.maxActiveComics, 'truyện'),
                    },
                    {
                      label: 'Dung lượng ảnh tải lên / trang',
                      vals: (p: SubscriptionPlanDefinition) => `${p.entitlements.author.maxUploadSizeMb} MB`,
                    },
                    {
                      label: 'Lên lịch xuất bản tự động',
                      vals: (p: SubscriptionPlanDefinition) =>
                        p.entitlements.author.scheduledChaptersLimit === 0
                          ? '—'
                          : formatLimit(p.entitlements.author.scheduledChaptersLimit, 'chương'),
                    },
                    {
                      label: 'Ưu tiên hàng chờ kiểm duyệt',
                      vals: (p: SubscriptionPlanDefinition) =>
                        MODERATION_LABELS[p.entitlements.author.moderationPriority],
                    },
                    {
                      label: 'Lượt đẩy đề cử Spotlight / tháng',
                      vals: (p: SubscriptionPlanDefinition) =>
                        p.entitlements.author.monthlySpotlightBoosts > 0
                          ? `${p.entitlements.author.monthlySpotlightBoosts} lượt`
                          : '—',
                    },
                    {
                      label: 'Lưu trữ thống kê & Thành viên nhóm',
                      vals: (p: SubscriptionPlanDefinition) =>
                        `${p.entitlements.author.analyticsRetentionDays} ngày · ${p.entitlements.author.collaboratorSeats} chỗ`,
                    },
                  ].map((row) => (
                    <tr key={row.label} className="h-10 hover:bg-[var(--bg-subtle)]/30">
                      <td className="px-5 py-2 font-medium text-[var(--text-secondary)]">{row.label}</td>
                      {(catalog?.plans ?? []).map((p) => (
                        <td key={p.tier} className="px-4 py-2 text-center font-semibold text-[var(--text-primary)]">
                          {row.vals(p)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
