'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Users,
  BookOpen,
  Eye,
  ShieldAlert,
  Tags,
  Sliders,
  Plus,
  Trash2,
  UserCheck,
  Flag,
  Crown,
  Banknote,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import {
  GAMIFICATION_CONFIG_BOUNDS,
  SUBSCRIPTION_PLAN_CATALOG,
  SubscriptionRolloutMode,
  SubscriptionTier,
  UserRole,
  WithdrawalStatus,
  type AdminSubscriptionOverviewResponse,
  type AdminWithdrawalItem,
  type GenreItem,
  type SystemSubscriptionFlags,
} from 'shared';
import { api, ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/components/providers/toast-provider';
import { formatCompactNumber, formatDate } from '@/lib/format';
import { StatCard } from '@/components/studio/stat-card';
import { Tabs } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar } from '@/components/ui/avatar';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

const CONFIG_BOUNDS = GAMIFICATION_CONFIG_BOUNDS;

interface AdminOverview {
  totalUsers: number;
  totalComics: number;
  totalChapters: number;
  totalNews: number;
  totalViews: number;
  pendingModerationCount: number;
  pendingReportsCount: number;
  pendingAuthorApplicationsCount?: number;
}

interface AdminUserRow {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  isTrusted: boolean;
  isBanned: boolean;
  bannedUntil?: string | null;
  level: number;
  coins: number;
}

interface ConfigRow {
  key: string;
  value: number;
  label: string;
  description: string | null;
}

export default function AdminDashboardPage() {
  const { user, accessToken } = useAuthStore();
  const { toast } = useToast();

  const [tab, setTab] = useState<'users' | 'genres' | 'gamification' | 'subscriptions' | 'withdrawals'>('users');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [genres, setGenres] = useState<GenreItem[]>([]);
  const [configs, setConfigs] = useState<ConfigRow[]>([]);
  const [newGenreName, setNewGenreName] = useState('');
  const [newGenreIcon, setNewGenreIcon] = useState('✨');
  const [savingConfig, setSavingConfig] = useState(false);
  const [deleteGenreTarget, setDeleteGenreTarget] = useState<GenreItem | null>(null);
  const [deletingGenre, setDeletingGenre] = useState(false);

  // Subscriptions & Withdrawals admin state
  const [subOverview, setSubOverview] = useState<AdminSubscriptionOverviewResponse | null>(null);
  const [savingSubConfig, setSavingSubConfig] = useState(false);
  const [withdrawals, setWithdrawals] = useState<AdminWithdrawalItem[]>([]);
  const [wdFilter, setWdFilter] = useState<string>('ALL');
  const [reviewingWdId, setReviewingWdId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(userSearch.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [userSearch]);

  const fetchAdminData = useCallback(async (signal?: AbortSignal) => {
    if (!accessToken) return null;
    const [ov, us, gn, cfg, subOv, wds] = await Promise.all([
      api.get<{ data: AdminOverview }>('/admin/overview', { token: accessToken, signal }),
      api.get<{ data: AdminUserRow[] }>(`/admin/users?search=${encodeURIComponent(debouncedSearch)}`, {
        token: accessToken,
        signal,
      }),
      api.get<{ data: GenreItem[] }>('/genres?all=true', { token: accessToken, signal }),
      api.get<{ data: ConfigRow[] }>('/gamification/config', { token: accessToken, signal }),
      api.get<{ data: AdminSubscriptionOverviewResponse }>('/subscriptions/admin/overview', {
        token: accessToken,
        signal,
      }),
      api.get<{ data: AdminWithdrawalItem[] }>(
        `/wallet/admin/withdrawals?status=${encodeURIComponent(wdFilter)}`,
        { token: accessToken, signal },
      ),
    ]);
    return {
      overview: ov.data,
      users: us.data || [],
      genres: gn.data || [],
      configs: cfg.data || [],
      subOverview: subOv.data,
      withdrawals: wds.data || [],
    };
  }, [accessToken, debouncedSearch, wdFilter]);

  const loadAll = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await fetchAdminData(signal);
      if (data && !signal?.aborted) {
        setOverview(data.overview);
        setUsers(data.users);
        setGenres(data.genres);
        setConfigs(data.configs);
        setSubOverview(data.subOverview);
        setWithdrawals(data.withdrawals);
      }
    } catch {
      // Ignore
    }
  }, [fetchAdminData]);

  useEffect(() => {
    if (user?.role !== 'ADMIN' || !accessToken) return;
    const controller = new AbortController();
    fetchAdminData(controller.signal)
      .then((data) => {
        if (data && !controller.signal.aborted) {
          setOverview(data.overview);
          setUsers(data.users);
          setGenres(data.genres);
          setConfigs(data.configs);
          setSubOverview(data.subOverview);
          setWithdrawals(data.withdrawals);
        }
      })
      .catch(() => {
        // Ignore
      });
    return () => controller.abort();
  }, [user?.role, accessToken, fetchAdminData]);

  if (user?.role !== 'ADMIN') {
    return (
      <Card className="p-8 text-center text-sm text-[var(--danger)]">
        Chỉ Quản trị viên (ADMIN) mới có quyền truy cập khu vực này.
      </Card>
    );
  }

  const handleRoleChange = async (targetId: string, role: UserRole) => {
    if (!accessToken || targetId === user.id) return;
    try {
      await api.patch(`/admin/users/${targetId}/role`, { role }, { token: accessToken });
      toast.success('Đã cập nhật vai trò người dùng');
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Cập nhật thất bại');
    }
  };

  const handleToggleTrust = async (target: AdminUserRow) => {
    if (!accessToken || target.id === user.id) return;
    try {
      await api.patch(
        `/moderation/users/${target.id}/trust`,
        { isTrusted: !target.isTrusted },
        { token: accessToken },
      );
      toast.success('Đã cập nhật trạng thái Tác giả Uy tín');
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Thao tác thất bại');
    }
  };

  const handleToggleBan = async (target: AdminUserRow) => {
    if (!accessToken || target.id === user.id) return;
    try {
      await api.patch(
        `/admin/users/${target.id}/ban`,
        { isBanned: !target.isBanned },
        { token: accessToken },
      );
      toast.info(target.isBanned ? 'Đã mở khóa tài khoản' : 'Đã khóa tài khoản');
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Thao tác thất bại');
    }
  };

  const handleDeleteGenre = async () => {
    if (!accessToken || !deleteGenreTarget || deletingGenre) return;
    setDeletingGenre(true);
    try {
      await api.delete(`/genres/${deleteGenreTarget.id}`, { token: accessToken });
      toast.info(`Đã xóa thể loại "${deleteGenreTarget.name}"`);
      setDeleteGenreTarget(null);
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Xóa thể loại thất bại');
    } finally {
      setDeletingGenre(false);
    }
  };

  const handleAddGenre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !newGenreName.trim()) return;
    try {
      await api.post(
        '/genres',
        { name: newGenreName.trim(), icon: newGenreIcon.trim() || undefined },
        { token: accessToken },
      );
      setNewGenreName('');
      toast.success('Đã thêm thể loại mới');
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Thêm thất bại');
    }
  };

  const handleSaveConfig = async () => {
    if (!accessToken || savingConfig) return;
    for (const cfg of configs) {
      const bounds = CONFIG_BOUNDS[cfg.key];
      const numVal = Math.floor(Number(cfg.value));
      if (!Number.isFinite(numVal) || (bounds && (numVal < bounds.min || numVal > bounds.max))) {
        toast.error(
          `"${cfg.label}" phải là số nguyên từ ${bounds?.min ?? 0} đến ${(bounds?.max ?? 100000).toLocaleString('vi-VN')}`,
        );
        return;
      }
    }
    setSavingConfig(true);
    try {
      await api.patch(
        '/gamification/config',
        { updates: configs.map((c) => ({ key: c.key, value: Math.floor(Number(c.value) || 0) })) },
        { token: accessToken },
      );
      toast.success('Đã lưu cấu hình Tu Luyện toàn hệ thống!');
      loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không thể lưu cấu hình');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleUpdateSubscriptionFlags = async (patch: Partial<SystemSubscriptionFlags>) => {
    if (!accessToken || savingSubConfig) return;
    setSavingSubConfig(true);
    try {
      await api.patch('/subscriptions/admin/config', patch, { token: accessToken });
      toast.success('Đã cập nhật cấu hình gói thành viên & ví Xu');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Cập nhật thất bại');
    } finally {
      setSavingSubConfig(false);
    }
  };

  const handleReviewWithdrawal = async (id: string, action: 'APPROVE' | 'REJECT') => {
    if (!accessToken || reviewingWdId) return;
    setReviewingWdId(id);
    try {
      await api.patch(
        `/wallet/admin/withdrawals/${id}/review`,
        {
          action,
          note:
            action === 'APPROVE'
              ? 'Đã đối soát doanh thu và giải ngân qua chuyển khoản'
              : 'Thông tin đối soát chưa hợp lệ, đã hoàn trả 100% Xu doanh thu',
        },
        { token: accessToken },
      );
      toast.success(
        action === 'APPROVE'
          ? 'Đã duyệt giải ngân yêu cầu rút tiền!'
          : 'Đã từ chối và hoàn Xu về ví doanh thu của tác giả',
      );
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Xử lý yêu cầu thất bại');
    } finally {
      setReviewingWdId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-[var(--text-primary)]">Quản trị Hệ thống</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Theo dõi chỉ số nền tảng, phân quyền tài khoản, thể loại và cân bằng kinh tế Tu Luyện.
        </p>
      </div>

      {overview && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Thành viên" value={overview.totalUsers} icon={<Users className="h-5 w-5" />} />
          <StatCard
            label="Kho Truyện"
            value={overview.totalComics}
            sub={`${overview.totalChapters} chương · ${overview.totalNews} tin tức`}
            icon={<BookOpen className="h-5 w-5" />}
          />
          <StatCard
            label="Tổng lượt đọc"
            value={formatCompactNumber(overview.totalViews)}
            icon={<Eye className="h-5 w-5" />}
          />
          <StatCard
            label="Chờ xử lý"
            value={
              overview.pendingModerationCount +
              overview.pendingReportsCount +
              (overview.pendingAuthorApplicationsCount || 0)
            }
            sub={`${overview.pendingModerationCount} duyệt · ${overview.pendingReportsCount} báo cáo · ${overview.pendingAuthorApplicationsCount || 0} đơn tác giả`}
            icon={<ShieldAlert className="h-5 w-5" />}
          />
        </div>
      )}

      {overview && (overview.pendingAuthorApplicationsCount || 0) > 0 && (
        <Link href="/studio/moderation?tab=authors" className="block">
          <Card className="flex flex-wrap items-center justify-between gap-3 border-[var(--accent-warm)]/40 bg-[var(--accent-warm-soft)]/50 p-4 hover:border-[var(--accent-warm)] transition-colors">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-warm)] text-white">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Có {overview.pendingAuthorApplicationsCount} đơn đăng ký Tác giả đang chờ xét duyệt
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Nhấn để xem hồ sơ và phê duyệt mở quyền Author Studio.
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-[var(--accent-warm)]">Xét duyệt ngay →</span>
          </Card>
        </Link>
      )}

      {overview && overview.pendingReportsCount > 0 && (
        <Link href="/studio/moderation?tab=reports" className="block">
          <Card className="flex flex-wrap items-center justify-between gap-3 border-[var(--danger)]/35 bg-[var(--danger-soft)]/45 p-4 hover:border-[var(--danger)] transition-colors">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--danger)] text-white">
                <Flag className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Có {overview.pendingReportsCount} báo cáo vi phạm đang chờ xử lý
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Kiểm tra chi tiết nội dung bị báo cáo và áp dụng biện pháp xử lý trực tiếp.
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-[var(--danger)]">Xử lý ngay →</span>
          </Card>
        </Link>
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'users', label: 'Người dùng', icon: <Users className="h-4 w-4" /> },
          { value: 'genres', label: 'Thể loại', icon: <Tags className="h-4 w-4" /> },
          { value: 'gamification', label: 'Cấu hình Tu Luyện', icon: <Sliders className="h-4 w-4" /> },
          { value: 'subscriptions', label: 'Gói thành viên', icon: <Crown className="h-4 w-4" /> },
          {
            value: 'withdrawals',
            label: 'Duyệt rút tiền',
            icon: <Banknote className="h-4 w-4" />,
            badge: subOverview?.stats.pendingWithdrawalsCount || undefined,
          },
        ]}
      />

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="max-w-sm">
            <Input
              placeholder="Tìm theo email, username, tên..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
            />
          </div>

          <Card padded={false} className="divide-y divide-[var(--border-subtle)] overflow-hidden">
            {users.map((u) => {
              const isSelf = u.id === user.id;
              return (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={u.avatarUrl} name={u.displayName} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold text-[var(--text-primary)]">{u.displayName}</p>
                        {isSelf && <Badge variant="primary">Bạn</Badge>}
                        {u.isTrusted && <Badge variant="success">Uy tín</Badge>}
                        {u.isBanned && (
                          <Badge variant="danger">
                            {u.bannedUntil ? `Khóa đến ${formatDate(u.bannedUntil)}` : 'Khóa vĩnh viễn'}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-muted)]">
                        @{u.username} · {u.email} · Cấp {u.level} · {u.coins} Xu
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={u.role}
                      disabled={isSelf}
                      onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                      className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs font-semibold disabled:opacity-50"
                    >
                      {Object.values(UserRole).map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={isSelf}
                      onClick={() => handleToggleTrust(u)}
                    >
                      {u.isTrusted ? 'Gỡ Uy tín' : 'Cấp Uy tín'}
                    </Button>
                    <Button
                      size="xs"
                      variant={u.isBanned ? 'secondary' : 'danger'}
                      disabled={isSelf || u.role === UserRole.ADMIN}
                      onClick={() => handleToggleBan(u)}
                    >
                      {u.isBanned ? 'Mở khóa' : 'Khóa'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </Card>
        </div>
      )}

      {tab === 'genres' && (
        <div className="space-y-4">
          <form onSubmit={handleAddGenre} className="flex flex-wrap gap-2 items-end">
            <div className="w-24">
              <Input label="Icon" value={newGenreIcon} onChange={(e) => setNewGenreIcon(e.target.value)} />
            </div>
            <div className="flex-1 min-w-48">
              <Input
                label="Tên thể loại mới"
                value={newGenreName}
                onChange={(e) => setNewGenreName(e.target.value)}
                placeholder="Ví dụ: Huyền Huyễn"
              />
            </div>
            <Button type="submit" variant="warm">
              <Plus className="h-4 w-4" /> Thêm thể loại
            </Button>
          </form>

          <Card padded={false} className="divide-y divide-[var(--border-subtle)] overflow-hidden">
            {genres.map((g) => (
              <div key={g.id} className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-lg">{g.icon}</span>
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">{g.name}</p>
                    <p className="text-xs text-[var(--text-muted)]">/{g.slug} · {g.comicCount} truyện</p>
                  </div>
                </div>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setDeleteGenreTarget(g)}
                >
                  <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                </Button>
              </div>
            ))}
          </Card>
        </div>
      )}

      {tab === 'gamification' && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Thông số thưởng XP & Xu</h3>
            <Button size="sm" variant="warm" isLoading={savingConfig} onClick={handleSaveConfig}>
              Lưu tất cả cấu hình
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {configs.map((cfg) => {
              const bounds = CONFIG_BOUNDS[cfg.key] ?? { min: 0, max: 100000 };
              return (
                <div
                  key={cfg.key}
                  className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-primary)]">{cfg.label}</p>
                    {cfg.description && <p className="text-[11px] text-[var(--text-muted)]">{cfg.description}</p>}
                  </div>
                  <input
                    type="number"
                    min={bounds.min}
                    max={bounds.max}
                    value={cfg.value}
                    onChange={(e) =>
                      setConfigs((prev) =>
                        prev.map((row) =>
                          row.key === cfg.key ? { ...row, value: Number(e.target.value) } : row,
                        ),
                      )
                    }
                    className="h-9 w-22 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-right text-sm font-bold"
                  />
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {tab === 'subscriptions' && subOverview && (
        <div className="space-y-5">
          {/* Stats Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Tổng hội viên trả phí</p>
              <p className="mt-1 text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {subOverview.stats.totalSubscribers}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Phân bổ Plus / Pro / Ultra</p>
              <p className="mt-1 text-xl font-bold text-[var(--text-primary)] tabular-nums">
                {subOverview.stats.activeByTier[SubscriptionTier.PLUS]} /{' '}
                {subOverview.stats.activeByTier[SubscriptionTier.PRO]} /{' '}
                {subOverview.stats.activeByTier[SubscriptionTier.ULTRA]}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Danh sách chờ mở bán</p>
              <p className="mt-1 text-2xl font-bold text-[var(--accent-primary)] tabular-nums">
                {subOverview.stats.waitlistCount}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Rút tiền chờ duyệt</p>
              <p className="mt-1 text-xl font-bold text-[var(--accent-warm)] tabular-nums">
                {subOverview.stats.pendingWithdrawalsCount} ({subOverview.stats.pendingWithdrawalsCoins.toLocaleString('vi-VN')} Xu)
              </p>
            </div>
          </div>

          {/* Rollout Mode & Feature Flags */}
          <Card className="space-y-5">
            <div className="border-b border-[var(--border-subtle)] pb-3">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Công tắc kích hoạt hệ thống gói thành viên & Ví Xu
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Chuyển đổi trạng thái mở bán Plus · Pro · Ultra theo thời gian thực mà không cần triển khai lại mã nguồn.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">Chế độ vận hành gói thành viên</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    { mode: SubscriptionRolloutMode.DISABLED, label: 'Tắt (Disabled)', desc: 'Ẩn thanh toán, giữ mặc định Free' },
                    { mode: SubscriptionRolloutMode.PREVIEW, label: 'Xem trước (Preview)', desc: 'Hiển thị bảng giá & danh sách chờ' },
                    { mode: SubscriptionRolloutMode.SANDBOX, label: 'Thử nghiệm (Sandbox)', desc: 'Cho phép kích hoạt & gia hạn giả lập' },
                    { mode: SubscriptionRolloutMode.LIVE, label: 'Chính thức (Live)', desc: 'Mở bán chính thức toàn hệ thống' },
                  ] as const
                ).map((item) => {
                  const active = subOverview.flags.mode === item.mode;
                  return (
                    <button
                      key={item.mode}
                      type="button"
                      disabled={savingSubConfig}
                      onClick={() => handleUpdateSubscriptionFlags({ mode: item.mode })}
                      className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]/50'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[var(--text-primary)]">{item.label}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{item.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] pt-4 md:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">Bật / Tắt từng hạng gói</p>
                <div className="flex flex-wrap gap-2">
                  {[SubscriptionTier.PLUS, SubscriptionTier.PRO, SubscriptionTier.ULTRA].map((t) => {
                    const enabled = subOverview.flags.enabledTiers[t];
                    return (
                      <Button
                        key={t}
                        size="xs"
                        variant={enabled ? 'primary' : 'outline'}
                        disabled={savingSubConfig}
                        onClick={() =>
                          handleUpdateSubscriptionFlags({
                            enabledTiers: {
                              ...subOverview.flags.enabledTiers,
                              [t]: !enabled,
                            },
                          })
                        }
                      >
                        {SUBSCRIPTION_PLAN_CATALOG[t].name}: {enabled ? 'Đang bật' : 'Đang tắt'}
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">Kiểm soát dòng tiền Ví Xu</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="xs"
                    variant={subOverview.flags.depositsEnabled ? 'primary' : 'outline'}
                    disabled={savingSubConfig}
                    onClick={() =>
                      handleUpdateSubscriptionFlags({
                        depositsEnabled: !subOverview.flags.depositsEnabled,
                      })
                    }
                  >
                    Nạp Xu: {subOverview.flags.depositsEnabled ? 'Đang mở' : 'Đang khóa'}
                  </Button>
                  <Button
                    size="xs"
                    variant={subOverview.flags.withdrawalsEnabled ? 'primary' : 'outline'}
                    disabled={savingSubConfig}
                    onClick={() =>
                      handleUpdateSubscriptionFlags({
                        withdrawalsEnabled: !subOverview.flags.withdrawalsEnabled,
                      })
                    }
                  >
                    Rút doanh thu tác giả: {subOverview.flags.withdrawalsEnabled ? 'Đang mở' : 'Đang khóa'}
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          {/* Active Subscribers List */}
          <Card padded={false} className="overflow-hidden">
            <div className="border-b border-[var(--border-subtle)] px-5 py-3.5">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Hội viên đang hoạt động ({subOverview.subscribers.length})
              </h3>
            </div>
            {subOverview.subscribers.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
                Chưa có tài khoản nào đăng ký gói trả phí.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {subOverview.subscribers.map((row) => (
                  <div key={row.subscription.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                    <div>
                      <p className="font-bold text-[var(--text-primary)]">
                        {row.displayName} <span className="font-normal text-[var(--text-muted)]">@{row.username}</span>
                      </p>
                      <p className="text-[var(--text-muted)]">{row.email} · {row.role}</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-bold text-[var(--accent-primary)]">
                        {SUBSCRIPTION_PLAN_CATALOG[row.subscription.tier].name} · {row.subscription.billingCycle}
                      </p>
                      <p className="text-[var(--text-muted)]">
                        Hết hạn {formatDate(row.subscription.currentPeriodEnd)} · {row.subscription.provider}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'withdrawals' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--text-secondary)]">
              Đối soát yêu cầu rút doanh thu chương VIP của Tác giả. Từ chối sẽ tự động hoàn trả 100% Xu tạm giữ.
            </p>
            <select
              value={wdFilter}
              onChange={(e) => setWdFilter(e.target.value)}
              className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value={WithdrawalStatus.PENDING}>Chờ duyệt</option>
              <option value={WithdrawalStatus.COMPLETED}>Đã giải ngân</option>
              <option value={WithdrawalStatus.REJECTED}>Đã từ chối</option>
              <option value={WithdrawalStatus.CANCELLED}>Tác giả đã hủy</option>
            </select>
          </div>

          <Card padded={false} className="overflow-hidden">
            {withdrawals.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)]">
                Không có yêu cầu rút tiền nào trong bộ lọc hiện tại.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                      <th className="px-5 py-2.5 font-medium">Tác giả</th>
                      <th className="px-4 py-2.5 font-medium">Tài khoản nhận</th>
                      <th className="px-4 py-2.5 font-medium text-right">Rút / Phí</th>
                      <th className="px-4 py-2.5 font-medium text-right">Thực chi VND</th>
                      <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                      <th className="px-5 py-2.5 font-medium text-right">Xử lý</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                    {withdrawals.map((wd) => {
                      const isPending =
                        wd.status === WithdrawalStatus.PENDING || wd.status === WithdrawalStatus.PROCESSING;
                      return (
                        <tr key={wd.id} className="hover:bg-[var(--bg-subtle)]/40">
                          <td className="px-5 py-3">
                            <p className="font-bold text-[var(--text-primary)]">{wd.user.displayName}</p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              @{wd.user.username} · {formatDate(wd.createdAt)}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[var(--text-primary)]">
                              {wd.payoutAccount.providerName} · {wd.payoutAccount.accountNumberMasked}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">{wd.payoutAccount.accountHolder}</p>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <p className="font-bold text-[var(--text-primary)]">
                              {wd.grossCoins.toLocaleString('vi-VN')} Xu
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Phí {wd.feeCoins} Xu ({wd.feePercent}%)
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-[var(--success)]">
                            {wd.netVnd.toLocaleString('vi-VN')}đ
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-semibold ${
                                wd.status === WithdrawalStatus.COMPLETED
                                  ? 'text-[var(--success)]'
                                  : wd.status === WithdrawalStatus.PENDING || wd.status === WithdrawalStatus.PROCESSING
                                    ? 'text-[var(--warning)]'
                                    : 'text-[var(--danger)]'
                              }`}
                            >
                              {wd.status === WithdrawalStatus.PENDING
                                ? 'Chờ duyệt'
                                : wd.status === WithdrawalStatus.PROCESSING
                                  ? 'Đang xử lý'
                                  : wd.status === WithdrawalStatus.COMPLETED
                                    ? 'Đã giải ngân'
                                    : wd.status === WithdrawalStatus.REJECTED
                                      ? 'Đã từ chối'
                                      : 'Tác giả đã hủy'}
                            </span>
                            {wd.reviewNote && (
                              <p className="text-[11px] text-[var(--text-muted)] max-w-48 truncate">
                                {wd.reviewNote}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right">
                            {isPending ? (
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  size="xs"
                                  variant="primary"
                                  isLoading={reviewingWdId === wd.id}
                                  onClick={() => handleReviewWithdrawal(wd.id, 'APPROVE')}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Duyệt giải ngân</span>
                                </Button>
                                <Button
                                  size="xs"
                                  variant="danger"
                                  disabled={reviewingWdId === wd.id}
                                  onClick={() => handleReviewWithdrawal(wd.id, 'REJECT')}
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>Từ chối</span>
                                </Button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-[var(--text-muted)]">
                                {wd.providerRef || 'Đã xong'}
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
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteGenreTarget}
        onClose={() => setDeleteGenreTarget(null)}
        onConfirm={handleDeleteGenre}
        title="Xóa thể loại?"
        description={`Bạn có chắc muốn xóa thể loại "${deleteGenreTarget?.name || ''}" khỏi hệ thống?`}
        confirmLabel="Xóa thể loại"
        isLoading={deletingGenre}
      />
    </div>
  );
}
