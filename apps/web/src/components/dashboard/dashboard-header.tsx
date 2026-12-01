'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, Sun, Moon, Plus, Crown } from 'lucide-react';
import { useTheme } from '@/components/providers/theme-provider';

interface DashboardHeaderProps {
  onOpenMenu: () => void;
}

const SECTION_LABELS: Record<string, string> = {
  '/dashboard': 'Tổng quan',
  '/dashboard/wallet': 'Ví Xu & Nạp rút',
  '/dashboard/billing': 'Chi tiêu & Hóa đơn',
  '/dashboard/plans': 'Gói Plus · Pro · Ultra',
  '/dashboard/utilities': 'Tiện ích & Cài đặt',
};

export function DashboardHeader({ onOpenMenu }: DashboardHeaderProps) {
  const pathname = usePathname() || '/dashboard';
  const { theme, toggleTheme } = useTheme();
  const currentSection = SECTION_LABELS[pathname] || 'Tổng quan';

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 sm:px-6 backdrop-blur-md">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] lg:hidden cursor-pointer shrink-0"
          aria-label="Mở menu điều hướng"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <Link
            href="/dashboard"
            prefetch={false}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            Bảng điều khiển
          </Link>
          <span className="text-[var(--text-muted)]" aria-hidden="true">/</span>
          <span className="font-semibold text-[var(--text-primary)] truncate">{currentSection}</span>
        </nav>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          aria-label="Chuyển giao diện sáng tối"
          title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {pathname !== '/dashboard/plans' && (
          <Link
            href="/dashboard/plans"
            prefetch={false}
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0"
          >
            <Crown className="h-3.5 w-3.5 text-[var(--accent-warm)]" />
            <span>Gói thành viên</span>
          </Link>
        )}

        <Link
          href="/dashboard/wallet"
          prefetch={false}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Nạp Xu</span>
        </Link>
      </div>
    </header>
  );
}
