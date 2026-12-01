'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { NewsItem } from 'shared';
import { api, ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import { NewsEditor } from '@/components/studio/news-editor';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function EditNewsArticlePage() {
  const params = useParams();
  const id = params?.id as string;
  const { accessToken } = useAuthStore();
  const [article, setArticle] = useState<NewsItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken || !id) return;
    let active = true;
    api
      .get<{ data: NewsItem }>(`/news/studio/${id}`, { token: accessToken })
      .then((res) => {
        if (!active) return;
        setArticle(res.data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setArticle(null);
        setError(err instanceof ApiError ? err.message : 'Không thể tải bài viết này.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, id]);

  if (loading) return <div className="h-64 animate-pulse rounded-2xl bg-[var(--bg-subtle)]" />;
  if (error || !article) {
    return (
      <Card className="py-12 text-center space-y-4">
        <p className="text-sm font-semibold text-[var(--text-primary)]">
          {error || 'Không tìm thấy bài viết.'}
        </p>
        <Link href="/studio/news">
          <Button variant="outline" size="sm">
            Quay lại danh sách tin tức
          </Button>
        </Link>
      </Card>
    );
  }
  return <NewsEditor initialArticle={article} />;
}

