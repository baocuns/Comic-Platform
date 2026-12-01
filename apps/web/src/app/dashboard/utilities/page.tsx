'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  Bookmark,
  BookOpen,
  Download,
  History,
  KeyRound,
  PenTool,
  Save,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import {
  useReaderSettingsStore,
  type ReaderMode,
  type ReaderTheme,
  type ReaderWidth,
} from '@/stores/reader-settings-store';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function DashboardUtilitiesPage() {
  const { user, accessToken, updateProfile } = useAuthStore();
  const readerSettings = useReaderSettingsStore();
  const { toast } = useToast();

  const initialPrefs = (user?.preferences ?? {}) as Record<string, unknown>;

  // Reader defaults state
  const [mode, setMode] = useState<ReaderMode>(() =>
    initialPrefs.readingMode === 'scroll' ||
    initialPrefs.readingMode === 'page' ||
    initialPrefs.readingMode === 'double'
      ? initialPrefs.readingMode
      : readerSettings.mode,
  );
  const [theme, setTheme] = useState<ReaderTheme>(() =>
    initialPrefs.readerTheme === 'ink' ||
    initialPrefs.readerTheme === 'oled' ||
    initialPrefs.readerTheme === 'paper' ||
    initialPrefs.readerTheme === 'sepia'
      ? initialPrefs.readerTheme
      : readerSettings.theme,
  );
  const [width, setWidth] = useState<ReaderWidth>(() =>
    initialPrefs.readerWidth === 'narrow' ||
    initialPrefs.readerWidth === 'medium' ||
    initialPrefs.readerWidth === 'wide' ||
    initialPrefs.readerWidth === 'full'
      ? initialPrefs.readerWidth
      : readerSettings.width,
  );
  const [autoLoadNext, setAutoLoadNext] = useState<boolean>(() =>
    typeof initialPrefs.autoLoadNext === 'boolean'
      ? initialPrefs.autoLoadNext
      : readerSettings.autoLoadNext,
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Export state
  const [exportingData, setExportingData] = useState(false);

  useEffect(() => {
    readerSettings.hydrate();
  }, [readerSettings]);

  if (!user) return null;

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPrefs) return;
    setSavingPrefs(true);
    try {
      readerSettings.update({ mode, theme, width, autoLoadNext });
      await updateProfile({
        preferences: {
          ...(user.preferences || {}),
          readingMode: mode,
          readerTheme: theme,
          readerWidth: width,
          autoLoadNext,
        },
      });
      toast.success('Đã lưu cài đặt trình đọc mặc định vào tài khoản!');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Lưu cài đặt thất bại');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || savingPassword) return;
    if (newPassword.length < 8) {
      toast.error('Mật khẩu mới phải có tối thiểu 8 ký tự');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp');
      return;
    }
    setSavingPassword(true);
    try {
      await api.patch(
        '/auth/password',
        { currentPassword, newPassword },
        { token: accessToken },
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Đã cập nhật mật khẩu thành công!');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Đổi mật khẩu thất bại');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleExportAccountJson = async () => {
    if (!accessToken || exportingData) return;
    setExportingData(true);
    try {
      const [walletRes, txRes, purchasesRes, subRes] = await Promise.all([
        api.get<{ data: unknown }>('/wallet/overview', { token: accessToken }),
        api.get<{ data: unknown }>('/gamification/transactions?page=1&limit=100', { token: accessToken }),
        api.get<{ data: unknown }>('/chapters/purchases?page=1&limit=100', { token: accessToken }),
        api.get<{ data: unknown }>('/subscriptions/me', { token: accessToken }),
      ]);
      const payload = {
        exportedAt: new Date().toISOString(),
        account: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          email: user.email,
          role: user.role,
          level: user.level,
          experience: user.experience,
          coins: user.coins,
          withdrawableCoins: user.withdrawableCoins ?? 0,
        },
        wallet: walletRes.data,
        subscription: subRes.data,
        transactions: txRes.data,
        unlockedChapters: purchasesRes.data,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `owoc-tai-khoan-${user.username}-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Đã xuất bản sao dữ liệu tài khoản định dạng JSON');
    } catch {
      toast.error('Không thể xuất dữ liệu lúc này');
    } finally {
      setExportingData(false);
    }
  };

  const shortcuts = [
    { href: `/@${user.username}`, label: 'Hồ sơ công khai', sub: 'Chỉnh sửa ảnh đại diện & tiểu sử', icon: UserIcon },
    { href: '/cultivation', label: 'Tàng Kinh Các · Tu Luyện', sub: 'Điểm danh, nhiệm vụ & cảnh giới', icon: Sparkles },
    { href: '/library', label: 'Tủ sách theo dõi', sub: 'Quản lý danh sách đang đọc & yêu thích', icon: Bookmark },
    { href: '/history', label: 'Lịch sử đọc truyện', sub: 'Tiếp tục từ trang đọc gần nhất', icon: History },
    { href: '/notifications', label: 'Trung tâm Thông báo', sub: 'Chương mới, bình luận & giao dịch', icon: Bell },
    {
      href: '/studio',
      label: ['AUTHOR', 'MODERATOR', 'ADMIN'].includes(user.role) ? 'Author Studio' : 'Đăng ký làm Tác giả',
      sub: 'Đăng truyện, quản lý chương VIP & doanh thu',
      icon: PenTool,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-[var(--text-primary)]">Tiện ích & Cài đặt tài khoản</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Đồng bộ tùy chọn trình đọc, bảo mật mật khẩu và tải xuống bản sao dữ liệu cá nhân.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Reader Preferences */}
        <form
          onSubmit={handleSavePreferences}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
            <BookOpen className="h-4 w-4 text-[var(--accent-primary)]" />
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Cấu hình trình đọc mặc định</h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Chế độ hiển thị trang
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as ReaderMode)}
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)]"
              >
                <option value="scroll">Cuộn dọc liên tục (Webtoon)</option>
                <option value="page">Lật từng trang đơn</option>
                <option value="double">Trang đôi (Manga)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Phông nền phòng đọc
              </label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as ReaderTheme)}
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)]"
              >
                <option value="paper">Giấy Ấm (Sáng)</option>
                <option value="sepia">Giấy Cổ (Sepia dịu mắt)</option>
                <option value="ink">Đêm Mực (Tối)</option>
                <option value="oled">Đen tuyệt đối (OLED)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Độ rộng khung tranh
              </label>
              <select
                value={width}
                onChange={(e) => setWidth(e.target.value as ReaderWidth)}
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)]"
              >
                <option value="narrow">Hẹp (Tập trung)</option>
                <option value="medium">Trung bình (Cân bằng)</option>
                <option value="wide">Rộng</option>
                <option value="full">Toàn màn hình</option>
              </select>
            </div>

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoLoadNext}
                  onChange={(e) => setAutoLoadNext(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border-subtle)] accent-[var(--accent-primary)]"
                />
                <span>Tự động nạp chương tiếp theo khi đọc hết</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]">
            <Button type="submit" size="sm" variant="primary" isLoading={savingPrefs}>
              <Save className="h-3.5 w-3.5" />
              <span>Lưu cài đặt đọc</span>
            </Button>
          </div>
        </form>

        {/* Security / Change Password */}
        <form
          onSubmit={handleChangePassword}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
            <KeyRound className="h-4 w-4 text-[var(--accent-warm)]" />
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Đổi mật khẩu đăng nhập</h3>
          </div>

          <div className="space-y-3">
            <Input
              label="Mật khẩu hiện tại"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Nhập mật khẩu hiện tại"
              required
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Mật khẩu mới (tối thiểu 8 ký tự)"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mật khẩu mới"
                required
              />
              <Input
                label="Xác nhận mật khẩu mới"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                required
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]">
            <Button type="submit" size="sm" variant="warm" isLoading={savingPassword}>
              Cập nhật mật khẩu
            </Button>
          </div>
        </form>
      </div>

      {/* Data Export Strip */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Sao lưu dữ liệu cá nhân & giao dịch</h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Tải xuống tệp JSON chứa hồ sơ tài khoản, trạng thái ví Xu, gói thành viên, sao kê và danh sách chương VIP đã mở khóa.
          </p>
        </div>
        <Button size="sm" variant="outline" isLoading={exportingData} onClick={handleExportAccountJson}>
          <Download className="h-4 w-4" />
          <span>Tải dữ liệu JSON</span>
        </Button>
      </div>

      {/* Quick Utility Directory */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Công cụ & khu vực liên kết</h3>
        </div>
        <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] sm:grid-cols-2 sm:divide-y-0">
          {shortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5 hover:bg-[var(--bg-subtle)]/40 transition-colors sm:odd:border-r"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{item.label}</p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">{item.sub}</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
