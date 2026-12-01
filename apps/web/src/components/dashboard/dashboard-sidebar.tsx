'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Wallet,
  ReceiptText,
  Crown,
  SlidersHorizontal,
  ArrowLeft,
  PenTool,
  Sparkles,
  X,
} from 'lucide-react';
import { SubscriptionTier } from 'shared';
import { useAuthStore } from '@/stores/auth-store';

interface DashboardSidebarProps {
  mobileOpen?: boolean;
  onClose?: () => void;
}

const TIER_LABEL: Record<SubscriptionTier, string> = {
  [SubscriptionTier.FREE]: 'OWOC Free',
  [SubscriptionTier.PLUS]: 'OWOC Plus',
  [SubscriptionTier.PRO]: 'OWOC Pro',
  [SubscriptionTier.ULTRA]: 'OWOC Ultra',
};

export function DashboardSidebar({ mobileOpen, onClose }: DashboardSidebarProps) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const isCreator = Boolean(user && ['AUTHOR', 'MODERATOR', 'ADMIN'].includes(user.role));
  const tier = user?.subscriptionTier ?? SubscriptionTier.FREE;

  const navGroups = [
    {
      label: 'Tài chính & Gói',
      items: [
        { href: '/dashboard', label: 'Tổng quan', icon: LayoutDashboard, exact: true },
        { href: '/dashboard/wallet', label: 'Ví Xu & Nạp rút', icon: Wallet },
        { href: '/dashboard/billing', label: 'Chi tiêu & Hóa đơn', icon: ReceiptText },
        { href: '/dashboard/plans', label: 'Gói Plus · Pro · Ultra', icon: Crown },
      ],
    },
    {
      label: 'Công cụ cá nhân',
      items: [
        { href: '/dashboard/utilities', label: 'Tiện ích & Cài đặt', icon: SlidersHorizontal },
        { href: '/cultivation', label: 'Tàng Kinh Các', icon: Sparkles },
      ],
    },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <Link href="/" prefetch={false} className="flex items-center gap-2 shrink-0">
            <img src="/img/owoc_banner_black.png" className="h-9 w-auto dark:hidden" alt="OWOC" />
            <img src="/img/owoc_banner_white.png" className="hidden h-9 w-auto dark:block" alt="OWOC" />
          </Link>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              aria-label="Đóng thanh điều hướng"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {user && (
          <div className="border-y border-[var(--border-subtle)] py-3 px-2 space-y-1">
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{user.displayName}</p>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {TIER_LABEL[tier]} · {user.coins.toLocaleString('vi-VN')} Xu
            </p>
            {isCreator && (user.withdrawableCoins ?? 0) > 0 && (
              <p className="text-xs text-[var(--success)] tabular-nums">
                Doanh thu rút: {(user.withdrawableCoins ?? 0).toLocaleString('vi-VN')} Xu
              </p>
            )}
          </div>
        )}

        <nav className="space-y-5" aria-label="Điều hướng bảng điều khiển">
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-3 text-xs font-medium text-[var(--text-muted)]">{group.label}</p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.exact ? pathname === item.href : pathname?.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    onClick={onClose}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
        {isCreator && (
          <Link
            href="/studio"
            prefetch={false}
            onClick={onClose}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--accent-warm)] hover:bg-[var(--accent-warm-soft)] transition-colors whitespace-nowrap"
          >
            <PenTool className="h-4 w-4 shrink-0" />
            <span>Mở Author Studio</span>
          </Link>
        )}
        <Link
          href="/"
          prefetch={false}
          onClick={onClose}
          className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>Quay về trang đọc truyện</span>
        </Link>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-[130] flex lg:hidden">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={onClose} />
          <div className="relative z-10 w-68 max-w-[82vw] h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
