'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Download, ReceiptText, Search, Unlock } from 'lucide-react';
import {
  getRewardSourceLabel,
  type BillingAnalyticsResponse,
  type ChapterPurchaseItem,
  type PaginationMeta,
  type PurchaseHistoryResponse,
  type RewardTransactionItem,
} from 'shared';
import { api } from '@/lib/api-client';
import { formatDate, formatRelativeTime } from '@/lib/format';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function DashboardBillingPage() {
  const { user, accessToken } = useAuthStore();
  const { toast } = useToast();

  const [view, setView] = useState<'ledger' | 'chapters'>('ledger');
  const [currency, setCurrency] = useState<'ALL' | 'COIN' | 'XP'>('COIN');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [txPage, setTxPage] = useState(1);

  const [analytics, setAnalytics] = useState<BillingAnalyticsResponse | null>(null);
  const [transactions, setTransactions] = useState<RewardTransactionItem[]>([]);
  const [txMeta, setTxMeta] = useState<PaginationMeta | null>(null);
  const [purchases, setPurchases] = useState<ChapterPurchaseItem[]>([]);
  const [purchaseMeta, setPurchaseMeta] = useState<PaginationMeta | null>(null);
  const [purchasePage, setPurchasePage] = useState(1);
  const [chapterSearch, setChapterSearch] = useState('');
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const activeFetchKey = accessToken
    ? view === 'ledger'
      ? `ledger:${txPage}:${currency}:${accessToken}`
      : `chapters:${purchasePage}:${chapterSearch.trim()}:${accessToken}`
    : null;
  const loading = Boolean(activeFetchKey && loadedKey !== activeFetchKey);

  useEffect(() => {
    if (!accessToken) return;
    const controller = new AbortController();
    api
      .get<{ data: BillingAnalyticsResponse }>('/wallet/analytics', {
        token: accessToken,
        signal: controller.signal,
      })
      .then((res) => {
        if (!controller.signal.aborted) setAnalytics(res.data);
      })
      .catch(() => {
        // Ignore
      });
    return () => controller.abort();
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken || !activeFetchKey) return;
    const controller = new AbortController();
    if (view === 'ledger') {
      const params = new URLSearchParams({ page: String(txPage), limit: '20' });
      if (currency !== 'ALL') params.set('currency', currency);
      api
        .get<{ data: RewardTransactionItem[]; meta: PaginationMeta }>(
          `/gamification/transactions?${params.toString()}`,
          { token: accessToken, signal: controller.signal },
        )
        .then((res) => {
          if (!controller.signal.aborted) {
            setTransactions(res.data || []);
            setTxMeta(res.meta || null);
          }
        })
        .catch(() => {
          // Ignore
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadedKey(activeFetchKey);
        });
    } else {
      const params = new URLSearchParams({ page: String(purchasePage), limit: '15' });
      if (chapterSearch.trim()) params.set('search', chapterSearch.trim());
      api
        .get<{ data: PurchaseHistoryResponse }>(
          `/chapters/purchases?${params.toString()}`,
          { token: accessToken, signal: controller.signal },
        )
        .then((res) => {
          if (!controller.signal.aborted) {
            setPurchases(res.data?.items || []);
            setPurchaseMeta(res.data?.meta || null);
          }
        })
        .catch(() => {
          // Ignore
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadedKey(activeFetchKey);
        });
    }
    return () => controller.abort();
  }, [accessToken, view, txPage, currency, purchasePage, chapterSearch, activeFetchKey]);

  if (!user) return null;

  const filteredTx = ledgerSearch.trim()
    ? transactions.filter((tx) => {
        const q = ledgerSearch.trim().toLowerCase();
        return (
          (tx.note || '').toLowerCase().includes(q) ||
          getRewardSourceLabel(tx.source).toLowerCase().includes(q) ||
          tx.source.toLowerCase().includes(q)
        );
      })
    : transactions;

  const handleExportCsv = () => {
    if (view === 'ledger') {
      const headers = ['ID', 'Thời gian', 'Loại tiền', 'Nguồn', 'Diễn giải', 'Biến động', 'Số dư sau'];
      const rows = filteredTx.map((tx) => [
        tx.id,
        tx.createdAt,
        tx.currency,
        getRewardSourceLabel(tx.source),
        tx.note || '',
        tx.amount,
        tx.balanceAfter,
      ]);
      const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `owoc-sao-ke-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Đã xuất ${filteredTx.length} dòng sao kê ra tệp CSV`);
    } else {
      const headers = ['ID', 'Thời gian', 'Truyện', 'Chương', 'Xu đã chi'];
      const rows = purchases.map((p) => [
        p.id,
        p.createdAt,
        p.chapter.comic.title,
        `Chương ${p.chapter.number}${p.chapter.title ? ` - ${p.chapter.title}` : ''}`,
        p.coinsSpent,
      ]);
      const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `owoc-chuong-vip-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Đã xuất ${purchases.length} hóa đơn chương VIP ra tệp CSV`);
    }
  };

  const categories = analytics?.spendingByCategory ?? [];
  const totalCatCoins = Math.max(1, categories.reduce((acc, c) => acc + c.coins, 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[var(--text-primary)]">Chi tiêu & Hóa đơn</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Phân tích danh mục chi tiêu, tra cứu toàn bộ biến động Xu & XP và xuất sao kê định dạng CSV.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={handleExportCsv} className="whitespace-nowrap shrink-0">
          <Download className="h-4 w-4" />
          <span>Xuất CSV</span>
        </Button>
      </div>

      {/* Summary + Category Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)] border-b border-[var(--border-subtle)] pb-2.5">
            Tổng hợp 6 tháng
          </h3>
          <dl className="space-y-2 text-xs tabular-nums">
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">Tổng Xu nhận vào</dt>
              <dd className="font-bold text-[var(--success)]">
                +{(analytics?.totalInflowCoins ?? 0).toLocaleString('vi-VN')} Xu
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">Tổng Xu đã chi tiêu</dt>
              <dd className="font-bold text-[var(--accent-warm)]">
                -{(analytics?.totalOutflowCoins ?? 0).toLocaleString('vi-VN')} Xu
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-muted)]">Chương VIP đã sở hữu</dt>
              <dd className="font-bold text-[var(--text-primary)]">
                {(analytics?.totalUnlockedChapters ?? 0).toLocaleString('vi-VN')} chương
              </dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)] border-b border-[var(--border-subtle)] pb-2.5">
            Phân bổ chi tiêu theo danh mục
          </h3>
          {categories.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-3">Chưa có khoản chi tiêu Xu nào được ghi nhận.</p>
          ) : (
            <div className="space-y-2.5">
              {categories.map((cat) => {
                const pct = Math.max(4, Math.round((cat.coins / totalCatCoins) * 100));
                return (
                  <div key={cat.source} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[var(--text-primary)]">
                        {cat.label}{' '}
                        <span className="text-[var(--text-muted)]">({cat.count} giao dịch)</span>
                      </span>
                      <span className="font-bold text-[var(--text-primary)] tabular-nums">
                        {cat.coins.toLocaleString('vi-VN')} Xu ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent-primary)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* View Switcher & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          <button
            type="button"
            onClick={() => setView('ledger')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              view === 'ledger'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ReceiptText className="h-3.5 w-3.5" />
            <span>Sao kê biến động Xu & XP</span>
          </button>
          <button
            type="button"
            onClick={() => setView('chapters')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              view === 'chapters'
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Unlock className="h-3.5 w-3.5" />
            <span>Chương VIP đã mở khóa</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {view === 'ledger' && (
            <select
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value as 'ALL' | 'COIN' | 'XP');
                setTxPage(1);
              }}
              className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="COIN">Chỉ giao dịch Xu</option>
              <option value="XP">Chỉ giao dịch XP</option>
              <option value="ALL">Tất cả Xu & XP</option>
            </select>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={view === 'ledger' ? ledgerSearch : chapterSearch}
              onChange={(e) => {
                if (view === 'ledger') setLedgerSearch(e.target.value);
                else {
                  setChapterSearch(e.target.value);
                  setPurchasePage(1);
                }
              }}
              placeholder={view === 'ledger' ? 'Lọc theo diễn giải...' : 'Tìm truyện hoặc số chương...'}
              className="h-9 w-56 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
            ))}
          </div>
        ) : view === 'ledger' ? (
          filteredTx.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)]">
              Không tìm thấy giao dịch phù hợp.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                      <th className="px-5 py-2.5 font-medium">Diễn giải</th>
                      <th className="px-4 py-2.5 font-medium">Danh mục</th>
                      <th className="px-4 py-2.5 font-medium text-right">Biến động</th>
                      <th className="px-4 py-2.5 font-medium text-right">Số dư sau</th>
                      <th className="px-5 py-2.5 font-medium text-right">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                    {filteredTx.map((tx) => {
                      const pos = tx.amount >= 0;
                      const unit = tx.currency === 'COIN' ? 'Xu' : 'XP';
                      return (
                        <tr key={tx.id} className="h-10 hover:bg-[var(--bg-subtle)]/40">
                          <td className="px-5 py-2 font-medium text-[var(--text-primary)] max-w-xs truncate">
                            {tx.note || getRewardSourceLabel(tx.source)}
                          </td>
                          <td className="px-4 py-2 text-[var(--text-secondary)]">
                            {getRewardSourceLabel(tx.source)}
                          </td>
                          <td
                            className={`px-4 py-2 text-right font-bold ${
                              pos ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                            }`}
                          >
                            {pos ? `+${tx.amount.toLocaleString('vi-VN')}` : tx.amount.toLocaleString('vi-VN')} {unit}
                          </td>
                          <td className="px-4 py-2 text-right text-[var(--text-secondary)]">
                            {tx.balanceAfter.toLocaleString('vi-VN')} {unit}
                          </td>
                          <td className="px-5 py-2 text-right text-[var(--text-muted)] whitespace-nowrap">
                            {formatDate(tx.createdAt)} · {formatRelativeTime(tx.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {txMeta && txMeta.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-5 py-3 text-xs text-[var(--text-muted)] tabular-nums">
                  <span>
                    Trang {txMeta.page} / {txMeta.totalPages} ({txMeta.total} giao dịch)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={txPage <= 1}
                      onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                    >
                      Trước
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={!txMeta.hasNext}
                      onClick={() => setTxPage((p) => p + 1)}
                    >
                      Sau
                    </Button>
                  </div>
                </div>
              )}
            </>
          )
        ) : purchases.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-[var(--text-muted)]">
            Chưa có chương VIP nào được mở khóa.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <th className="px-5 py-2.5 font-medium">Truyện</th>
                    <th className="px-4 py-2.5 font-medium">Chương</th>
                    <th className="px-4 py-2.5 font-medium text-right">Đã chi</th>
                    <th className="px-4 py-2.5 font-medium text-right">Ngày mua</th>
                    <th className="px-5 py-2.5 font-medium text-right">Đọc lại</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {purchases.map((p) => (
                    <tr key={p.id} className="h-11 hover:bg-[var(--bg-subtle)]/40">
                      <td className="px-5 py-2 font-semibold text-[var(--text-primary)]">
                        <Link href={`/comics/${p.chapter.comic.slug}`} className="hover:text-[var(--accent-primary)]">
                          {p.chapter.comic.title}
                        </Link>
                      </td>
                      <td className="px-4 py-2 text-[var(--text-secondary)]">
                        Chương {p.chapter.number}
                        {p.chapter.title ? ` — ${p.chapter.title}` : ''}
                      </td>
                      <td className="px-4 py-2 text-right font-bold text-[var(--accent-warm)]">
                        {p.coinsSpent === 0 ? 'Vé VIP miễn phí' : `-${p.coinsSpent.toLocaleString('vi-VN')} Xu`}
                      </td>
                      <td className="px-4 py-2 text-right text-[var(--text-muted)]">{formatDate(p.createdAt)}</td>
                      <td className="px-5 py-2 text-right">
                        <Link href={`/read/${p.chapter.id}`}>
                          <Button size="xs" variant="outline">
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>Đọc</span>
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {purchaseMeta && purchaseMeta.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-5 py-3 text-xs text-[var(--text-muted)] tabular-nums">
                <span>
                  Trang {purchaseMeta.page} / {purchaseMeta.totalPages} ({purchaseMeta.total} chương)
                </span>
                <div className="flex gap-2">
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={purchasePage <= 1}
                    onClick={() => setPurchasePage((p) => Math.max(1, p - 1))}
                  >
                    Trước
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={!purchaseMeta.hasNext}
                    onClick={() => setPurchasePage((p) => p + 1)}
                  >
                    Sau
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
