import { NextRequest, NextResponse } from 'next/server';
import { getMockApiStore, StoreError } from '@/lib/mock-api-store';

export const dynamic = 'force-dynamic';

const REFRESH_COOKIE = 'owoc_refresh';

function ok(data: unknown, meta?: unknown, status = 200) {
  return NextResponse.json(
    meta !== undefined ? { success: true, data, meta } : { success: true, data },
    { status },
  );
}

function errResponse(status: number, message: string, code = 'ERROR') {
  return NextResponse.json({ success: false, error: { code, message, statusCode: status } }, { status });
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

const globalForRateLimit = globalThis as unknown as {
  __owocRateLimitBuckets?: Map<string, number[]>;
};

function assertRateLimit(req: NextRequest, bucket: string, limit: number, windowMs: number) {
  if (!globalForRateLimit.__owocRateLimitBuckets) {
    globalForRateLimit.__owocRateLimitBuckets = new Map();
  }
  const store = globalForRateLimit.__owocRateLimitBuckets;
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'local';
  const authPrefix = (req.headers.get('authorization') || '').slice(0, 32);
  const key = `${bucket}:${ip}:${authPrefix}`;
  const now = Date.now();
  const recent = (store.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= limit) {
    throw new StoreError(429, 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút', 'TOO_MANY_REQUESTS');
  }
  recent.push(now);
  store.set(key, recent);
}

function isHttpsRequest(req: NextRequest): boolean {
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (forwardedProto) return forwardedProto === 'https';
  return req.nextUrl.protocol === 'https:';
}

function getRefreshCookieOptions(req: NextRequest) {
  const secure = isHttpsRequest(req);
  return {
    httpOnly: true,
    sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax',
    secure,
    ...(secure ? { partitioned: true } : {}),
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  };
}

function assertTrustedOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (!origin) return;
  try {
    const parsedOrigin = new URL(origin);
    const requestHost = (
      req.headers.get('x-forwarded-host') ||
      req.headers.get('host') ||
      req.nextUrl.host ||
      ''
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    const originHost = parsedOrigin.host.toLowerCase();
    if (requestHost && originHost === requestHost) return;
    if (
      process.env.NODE_ENV !== 'production' &&
      (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1')
    ) {
      return;
    }
  } catch {
    // Fall through to forbidden error
  }
  throw new StoreError(403, 'Nguồn yêu cầu không hợp lệ', 'FORBIDDEN_ORIGIN');
}

async function fileToSafeImageUrl(file: File, fallbackUrl: string): Promise<string> {
  if (file.size === 0) return fallbackUrl;
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new StoreError(400, 'Ảnh tải lên vượt quá giới hạn 10MB');
  }
  const mime = (file.type || '').toLowerCase();
  if (mime && !ALLOWED_IMAGE_MIME.has(mime)) {
    throw new StoreError(400, 'Chỉ hỗ trợ định dạng ảnh JPG, PNG, WebP, GIF hoặc AVIF');
  }
  const resolvedMime = mime || 'image/webp';
  const bytes = Buffer.from(await file.arrayBuffer());
  return `data:${resolvedMime};base64,${bytes.toString('base64')}`;
}

async function readUploadedFiles(req: NextRequest, fieldNames: string[]): Promise<File[]> {
  const ct = req.headers.get('content-type') || '';
  if (!ct.includes('multipart/form-data')) return [];
  const fd = await req.formData();
  const files: File[] = [];
  for (const name of fieldNames) {
    for (const entry of fd.getAll(name)) {
      if (entry instanceof File) {
        files.push(entry);
      }
    }
  }
  return files;
}

async function readJsonBody(req: NextRequest): Promise<Record<string, unknown>> {
  const ct = req.headers.get('content-type') || '';
  if (!ct.includes('application/json')) return {};
  try {
    return (await req.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function handle(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const method = req.method.toUpperCase();
  const segments = path || [];
  const p = `/${segments.join('/')}`;
  const query = req.nextUrl.searchParams;
  const token = req.headers.get('authorization');
  const refreshCookie = req.cookies.get(REFRESH_COOKIE)?.value || null;
  const store = getMockApiStore();

  try {
    // ═══════════ AUTH ═══════════
    if (method === 'POST' && p === '/auth/login') {
      assertRateLimit(req, 'auth_login', 20, 60_000);
      const body = await readJsonBody(req);
      const res = store.login(String(body.identifier || ''), String(body.password || ''));
      const out = ok({ user: res.user, accessToken: res.accessToken, expiresIn: res.expiresIn });
      out.cookies.set(REFRESH_COOKIE, res.refreshToken, getRefreshCookieOptions(req));
      return out;
    }

    if (method === 'POST' && p === '/auth/register') {
      const body = await readJsonBody(req);
      const res = store.register({
        email: String(body.email || ''),
        username: String(body.username || ''),
        displayName: String(body.displayName || ''),
        password: String(body.password || ''),
      });
      const out = ok({ user: res.user, accessToken: res.accessToken, expiresIn: res.expiresIn }, undefined, 201);
      out.cookies.set(REFRESH_COOKIE, res.refreshToken, getRefreshCookieOptions(req));
      return out;
    }

    if (method === 'POST' && p === '/auth/refresh') {
      assertTrustedOrigin(req);
      const res = store.refresh(refreshCookie);
      const out = ok({ user: res.user, accessToken: res.accessToken, expiresIn: res.expiresIn });
      out.cookies.set(REFRESH_COOKIE, res.refreshToken, getRefreshCookieOptions(req));
      return out;
    }

    if (method === 'POST' && p === '/auth/logout') {
      assertTrustedOrigin(req);
      const res = store.logout(token, refreshCookie);
      const out = ok(res);
      out.cookies.set(REFRESH_COOKIE, '', {
        ...getRefreshCookieOptions(req),
        maxAge: 0,
      });
      return out;
    }

    if (method === 'PATCH' && p === '/auth/password') {
      const body = await readJsonBody(req);
      return ok(
        store.changePassword(token, {
          currentPassword: typeof body.currentPassword === 'string' ? body.currentPassword : undefined,
          newPassword: String(body.newPassword || ''),
        }),
      );
    }

    if (method === 'GET' && p === '/auth/me') {
      return ok(store.getMe(token));
    }

    if (method === 'POST' && p === '/auth/google') {
      return errResponse(400, 'Đăng nhập Google cần cấu hình GOOGLE_CLIENT_ID. Hãy dùng tài khoản mẫu hoặc đăng ký mới.');
    }

    // ═══════════ GENRES ═══════════
    if (method === 'GET' && p === '/genres') {
      return ok(store.getGenres(query.get('all') === 'true'));
    }
    if (method === 'POST' && p === '/genres') {
      const body = await readJsonBody(req);
      return ok(store.createGenre(token, { name: String(body.name || ''), icon: body.icon as string | undefined }), undefined, 201);
    }
    if (method === 'DELETE' && segments[0] === 'genres' && segments.length === 2) {
      return ok(store.deleteGenre(segments[1], token));
    }

    // ═══════════ COMICS ═══════════
    if (method === 'GET' && p === '/comics/homepage') {
      return ok(store.getHomepage(Number(query.get('limit')) || 12));
    }
    if (method === 'GET' && p === '/comics/rankings') {
      return ok(store.getRankings(query));
    }
    if (method === 'GET' && p === '/comics/search') {
      return ok(store.searchComics(query.get('q') || ''));
    }
    if (method === 'POST' && p === '/comics/search/record') {
      return ok({ recorded: true });
    }
    if (method === 'GET' && p === '/comics/recommendations') {
      return ok(store.getRecommendations(query));
    }
    if (method === 'GET' && p === '/comics/mine') {
      return ok(store.getMyComics(token));
    }
    if (method === 'GET' && segments[0] === 'comics' && segments[1] === 'id' && segments.length === 3) {
      return ok(store.getComicDetail(segments[2], token, true));
    }
    if (method === 'GET' && segments[0] === 'comics' && segments[2] === 'chapters' && segments[3] === 'manage') {
      return ok(store.getComicChapters(segments[1], token, true));
    }
    if (method === 'GET' && segments[0] === 'comics' && segments[2] === 'chapters' && segments.length === 3) {
      return ok(store.getComicChapters(segments[1], token, false));
    }
    if (method === 'POST' && segments[0] === 'comics' && segments[2] === 'chapters' && segments.length === 3) {
      const body = await readJsonBody(req);
      return ok(store.createChapter(segments[1], token, body as Parameters<typeof store.createChapter>[2]), undefined, 201);
    }
    if (method === 'POST' && segments[0] === 'comics' && segments[2] === 'publish' && segments.length === 3) {
      return ok(store.publishComic(segments[1], token));
    }
    if (method === 'GET' && p === '/comics') {
      const res = store.listComics(query);
      return ok(res.data, res.meta);
    }
    if (method === 'POST' && p === '/comics') {
      const body = await readJsonBody(req);
      return ok(store.createComic(token, body as Parameters<typeof store.createComic>[1]), undefined, 201);
    }
    if (method === 'GET' && segments[0] === 'comics' && segments.length === 2) {
      return ok(store.getComicDetail(decodeURIComponent(segments[1]), token, false));
    }
    if (method === 'PUT' && segments[0] === 'comics' && segments.length === 2) {
      const body = await readJsonBody(req);
      return ok(store.updateComic(segments[1], token, body));
    }
    if (method === 'DELETE' && segments[0] === 'comics' && segments.length === 2) {
      return ok(store.deleteComic(segments[1], token));
    }

    // ═══════════ CHAPTERS ═══════════
    if (method === 'GET' && p === '/chapters/purchases') {
      return ok(store.getPurchases(token, query));
    }
    if (method === 'GET' && segments[0] === 'chapters' && segments[2] === 'manage') {
      return ok(store.getChapterDetail(segments[1], token, true));
    }
    if (method === 'POST' && segments[0] === 'chapters' && segments[2] === 'unlock') {
      assertRateLimit(req, 'chapter_unlock', 20, 60_000);
      return ok(store.unlockChapter(segments[1], token));
    }
    if (method === 'POST' && segments[0] === 'chapters' && segments[2] === 'publish') {
      return ok(store.publishChapter(segments[1], token));
    }
    if (method === 'PUT' && segments[0] === 'chapters' && segments[2] === 'pages' && segments[3] === 'reorder') {
      const body = await readJsonBody(req);
      return ok(store.reorderPages(segments[1], token, (body.orders as Array<{ pageId: string; newOrder: number }>) || []));
    }
    if (method === 'DELETE' && segments[0] === 'chapters' && segments[2] === 'pages' && segments.length === 4) {
      return ok(store.deletePage(segments[1], segments[3], token));
    }
    if (method === 'GET' && segments[0] === 'chapters' && segments.length === 2) {
      return ok(store.getChapterDetail(segments[1], token, false));
    }
    if (method === 'PUT' && segments[0] === 'chapters' && segments.length === 2) {
      const body = await readJsonBody(req);
      return ok(store.updateChapter(segments[1], token, body as Parameters<typeof store.updateChapter>[2]));
    }
    if (method === 'DELETE' && segments[0] === 'chapters' && segments.length === 2) {
      return ok(store.deleteChapter(segments[1], token));
    }

    // ═══════════ COMMENTS ═══════════
    if (method === 'GET' && segments[0] === 'comments' && segments[1] === 'comic' && segments.length === 3) {
      const res = store.getComments({ comicId: segments[2] }, query, token);
      return ok(res.data, res.meta);
    }
    if (method === 'GET' && segments[0] === 'comments' && segments[1] === 'chapter' && segments.length === 3) {
      const res = store.getComments({ chapterId: segments[2] }, query, token);
      return ok(res.data, res.meta);
    }
    if (method === 'POST' && segments[0] === 'comments' && segments[1] === 'comic' && segments.length === 3) {
      const body = await readJsonBody(req);
      return ok(
        store.createComment(token, {
          ...(body as Parameters<typeof store.createComment>[1]),
          comicId: segments[2],
        }),
        undefined,
        201,
      );
    }
    if (method === 'POST' && segments[0] === 'comments' && segments[1] === 'chapter' && segments.length === 3) {
      const body = await readJsonBody(req);
      return ok(
        store.createComment(token, {
          ...(body as Parameters<typeof store.createComment>[1]),
          chapterId: segments[2],
        }),
        undefined,
        201,
      );
    }
    if (method === 'POST' && p === '/comments') {
      const body = await readJsonBody(req);
      return ok(store.createComment(token, body as Parameters<typeof store.createComment>[1]), undefined, 201);
    }
    if (method === 'POST' && segments[0] === 'comments' && segments[2] === 'like') {
      return ok(store.toggleCommentLike(segments[1], token));
    }
    if (method === 'PATCH' && segments[0] === 'comments' && segments.length === 2) {
      const body = await readJsonBody(req);
      return ok(store.updateComment(segments[1], token, body as Parameters<typeof store.updateComment>[2]));
    }
    if (method === 'DELETE' && segments[0] === 'comments' && segments.length === 2) {
      return ok(store.deleteComment(segments[1], token));
    }

    // ═══════════ RATINGS ═══════════
    if (method === 'GET' && segments[0] === 'ratings' && segments[1] === 'comics' && segments.length === 3) {
      return ok(store.getRatings(segments[2], token));
    }
    if (method === 'POST' && segments[0] === 'ratings' && segments[1] === 'comics' && segments.length === 3) {
      const body = await readJsonBody(req);
      return ok(store.upsertRating(segments[2], token, body as { score: number; review?: string }));
    }
    if (method === 'POST' && segments[0] === 'ratings' && segments[2] === 'helpful') {
      return ok(store.toggleRatingHelpful(segments[1], token));
    }

    // ═══════════ BOOKMARKS & HISTORY ═══════════
    if (method === 'GET' && p === '/bookmarks') {
      return ok(store.getBookmarks(token, query));
    }
    if (method === 'PUT' && segments[0] === 'bookmarks' && segments.length === 2) {
      const body = await readJsonBody(req);
      return ok(store.upsertBookmark(segments[1], token, body as Parameters<typeof store.upsertBookmark>[2]));
    }
    if (method === 'DELETE' && segments[0] === 'bookmarks' && segments.length === 2) {
      return ok(store.deleteBookmark(segments[1], token));
    }
    if (method === 'GET' && p === '/history') {
      return ok(store.getHistory(token));
    }
    if (method === 'POST' && p === '/history') {
      const body = await readJsonBody(req);
      return ok(store.recordHistory(token, body as Parameters<typeof store.recordHistory>[1]));
    }
    if (method === 'POST' && p === '/history/sync') {
      assertRateLimit(req, 'history_sync', 10, 60_000);
      const body = await readJsonBody(req);
      const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
      let synced = 0;
      for (const it of items) {
        if (it && typeof it === 'object' && 'comicId' in it && 'chapterId' in it) {
          try {
            store.recordHistory(token, it as Parameters<typeof store.recordHistory>[1]);
            synced += 1;
          } catch {
            // Skip invalid/locked chapters cleanly
          }
        }
      }
      return ok({ synced });
    }
    if (method === 'DELETE' && p === '/history') {
      return ok(store.clearHistory(token));
    }

    // ═══════════ GAMIFICATION ═══════════
    if (method === 'GET' && p === '/gamification/me') {
      return ok(store.getMyCultivation(token));
    }
    if (method === 'GET' && p === '/gamification/quests') {
      return ok(store.getPublicQuests());
    }
    if (method === 'GET' && p === '/gamification/leaderboard') {
      return ok(store.getLeaderboard(query.get('metric') || 'xp', Number(query.get('limit')) || 20));
    }
    if (method === 'GET' && p === '/gamification/transactions') {
      const res = store.getTransactions(token, query);
      return ok(res.data, res.meta);
    }
    if (method === 'GET' && p === '/gamification/config') {
      return ok(store.getConfigs(token));
    }
    if (method === 'PATCH' && p === '/gamification/config') {
      const body = await readJsonBody(req);
      const updates = (body.updates ?? body.configs) as Array<{ key: string; value: number }> | undefined;
      return ok(store.updateConfigs(token, updates || []));
    }
    if (method === 'POST' && p === '/gamification/check-in') {
      assertRateLimit(req, 'check_in', 10, 60_000);
      return ok(store.checkIn(token));
    }
    if (method === 'POST' && segments[0] === 'gamification' && segments[1] === 'quests' && segments[3] === 'claim') {
      assertRateLimit(req, 'quest_claim', 20, 60_000);
      return ok(store.claimQuest(segments[2], token));
    }

    // ═══════════ NEWS ═══════════
    if (method === 'GET' && p === '/news/featured') {
      return ok(store.getFeaturedNews());
    }
    if (method === 'GET' && p === '/news/studio') {
      const u = store.resolveUserFromToken(token);
      if (!u) return errResponse(401, 'Unauthorized', 'UNAUTHORIZED');
      const res = store.listNews(query, u);
      return ok(res.data, res.meta);
    }
    if (method === 'GET' && segments[0] === 'news' && segments[1] === 'studio' && segments.length === 3) {
      return ok(store.getNewsDetail(segments[2], token, true));
    }
    if (method === 'GET' && p === '/news') {
      const res = store.listNews(query);
      return ok(res.data, res.meta);
    }
    if (method === 'POST' && p === '/news') {
      const body = await readJsonBody(req);
      return ok(store.createNews(token, body as Parameters<typeof store.createNews>[1]), undefined, 201);
    }
    if (method === 'GET' && segments[0] === 'news' && segments[2] === 'related') {
      return ok(store.getRelatedNews(segments[1]));
    }
    if (method === 'GET' && segments[0] === 'news' && segments[2] === 'comments') {
      const res = store.getNewsComments(segments[1]);
      return ok(res.data, res.meta);
    }
    if (method === 'POST' && segments[0] === 'news' && segments[2] === 'comments') {
      const body = await readJsonBody(req);
      return ok(store.createNewsComment(segments[1], token, body as { content: string; parentId?: string }), undefined, 201);
    }
    if (method === 'DELETE' && segments[0] === 'news' && segments[1] === 'comments' && segments.length === 3) {
      return ok(store.deleteNewsComment(segments[2], token));
    }
    if (method === 'POST' && segments[0] === 'news' && segments[2] === 'like') {
      return ok(store.toggleNewsLike(segments[1], token));
    }
    if (method === 'GET' && segments[0] === 'news' && segments.length === 2) {
      return ok(store.getNewsDetail(decodeURIComponent(segments[1]), token, false));
    }
    if (method === 'PUT' && segments[0] === 'news' && segments.length === 2) {
      const body = await readJsonBody(req);
      return ok(store.updateNews(segments[1], token, body));
    }
    if (method === 'DELETE' && segments[0] === 'news' && segments.length === 2) {
      return ok(store.deleteNews(segments[1], token));
    }

    // ═══════════ NOTIFICATIONS ═══════════
    if (method === 'GET' && p === '/notifications') {
      return ok(store.getNotifications(token));
    }
    if (method === 'GET' && p === '/notifications/unread-count') {
      return ok(store.getUnreadCount(token));
    }
    if (method === 'PATCH' && segments[0] === 'notifications' && segments[2] === 'read') {
      return ok(store.markNotificationRead(segments[1], token));
    }
    if (method === 'POST' && p === '/notifications/read-all') {
      return ok(store.markAllNotificationsRead(token));
    }
    if (method === 'DELETE' && segments[0] === 'notifications' && segments.length === 2) {
      return ok(store.deleteNotification(segments[1], token));
    }

    // ═══════════ USERS ═══════════
    if (method === 'GET' && p === '/users/me/author-application') {
      return ok(store.getMyAuthorApplication(token));
    }
    if (method === 'POST' && p === '/users/me/author-application') {
      const body = await readJsonBody(req);
      return ok(store.submitAuthorApplication(token, body as Parameters<typeof store.submitAuthorApplication>[1]), undefined, 201);
    }
    if (method === 'PUT' && p === '/users/me') {
      const body = await readJsonBody(req);
      return ok(store.updateMyProfile(token, body as Parameters<typeof store.updateMyProfile>[1]));
    }
    if (method === 'PATCH' && p === '/users/me/banner-position') {
      const body = await readJsonBody(req);
      return ok(store.updateBannerPosition(token, Number(body.position)));
    }
    if (method === 'DELETE' && p === '/users/me/banner') {
      return ok(store.removeBanner(token));
    }
    if (method === 'POST' && segments[0] === 'users' && segments[2] === 'follow') {
      return ok(store.followUser(segments[1], token));
    }
    if (method === 'DELETE' && segments[0] === 'users' && segments[2] === 'follow') {
      return ok(store.unfollowUser(segments[1], token));
    }
    if (method === 'GET' && segments[0] === 'users' && (segments[2] === 'followers' || segments[2] === 'following')) {
      return ok(store.getFollowList(segments[1], segments[2]));
    }
    if (method === 'GET' && segments[0] === 'users' && segments.length === 2) {
      return ok(store.getUserProfile(decodeURIComponent(segments[1]), token));
    }

    // ═══════════ STUDIO, MODERATION, REPORTS, ADMIN ═══════════
    if (method === 'GET' && p === '/studio/overview') {
      return ok(store.getStudioOverview(token));
    }
    if (method === 'GET' && p === '/moderation/pending') {
      return ok(store.getModerationPending(token));
    }
    if (method === 'GET' && p === '/moderation/logs') {
      return ok(store.getModerationLogs(token));
    }
    if (method === 'PATCH' && segments[0] === 'moderation' && segments[1] === 'users' && segments[3] === 'trust') {
      const body = await readJsonBody(req);
      return ok(store.updateUserTrust(segments[2], Boolean(body.isTrusted), token));
    }
    if (method === 'PATCH' && segments[0] === 'moderation' && segments.length === 4 && (segments[3] === 'approve' || segments[3] === 'reject')) {
      const body = await readJsonBody(req);
      return ok(store.moderateItem(segments[1], segments[2], segments[3], token, body.reason as string | undefined));
    }
    if (method === 'GET' && p === '/reports') {
      const res = store.getReports(token, query);
      return ok(res.data, res.meta);
    }
    if (method === 'POST' && p === '/reports') {
      const body = await readJsonBody(req);
      return ok(store.createReport(token, body as Parameters<typeof store.createReport>[1]), undefined, 201);
    }
    if (method === 'PATCH' && segments[0] === 'reports' && segments[2] === 'resolve') {
      const body = await readJsonBody(req);
      return ok(store.resolveReport(segments[1], token, body as Parameters<typeof store.resolveReport>[2]));
    }
    if (method === 'GET' && p === '/admin/overview') {
      return ok(store.getAdminOverview(token));
    }
    if (method === 'GET' && p === '/admin/users') {
      return ok(store.getAdminUsers(token, query.get('search') || ''));
    }
    if (method === 'PATCH' && segments[0] === 'admin' && segments[1] === 'users' && segments[3] === 'role') {
      const body = await readJsonBody(req);
      return ok(store.updateUserRole(segments[2], body.role as Parameters<typeof store.updateUserRole>[1], token));
    }
    if (method === 'PATCH' && segments[0] === 'admin' && segments[1] === 'users' && segments[3] === 'ban') {
      const body = await readJsonBody(req);
      return ok(store.updateUserBan(segments[2], Boolean(body.isBanned), token));
    }
    if (method === 'GET' && p === '/admin/author-applications') {
      return ok(store.getAuthorApplications(token));
    }
    if (method === 'PATCH' && segments[0] === 'admin' && segments[1] === 'author-applications' && segments[3] === 'review') {
      const body = await readJsonBody(req);
      return ok(store.reviewAuthorApplication(segments[2], token, body as Parameters<typeof store.reviewAuthorApplication>[2]));
    }

    // ═══════════ WALLET & BILLING ═══════════
    if (method === 'GET' && p === '/wallet/overview') {
      return ok(store.getWalletOverview(token));
    }
    if (method === 'GET' && p === '/wallet/analytics') {
      return ok(store.getBillingAnalytics(token));
    }
    if (method === 'POST' && p === '/wallet/deposits') {
      assertRateLimit(req, 'wallet_deposit', 15, 60_000);
      const body = await readJsonBody(req);
      return ok(
        store.createDepositOrder(token, {
          packageCode: String(body.packageCode || ''),
          paymentMethod: typeof body.paymentMethod === 'string' ? body.paymentMethod : undefined,
          idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined,
        }),
        undefined,
        201,
      );
    }
    if (method === 'POST' && segments[0] === 'wallet' && segments[1] === 'deposits' && segments[3] === 'confirm') {
      assertRateLimit(req, 'wallet_deposit_confirm', 15, 60_000);
      const body = await readJsonBody(req);
      const outcome = body.outcome === 'FAILED' ? 'FAILED' : 'COMPLETED';
      return ok(store.confirmDepositOrder(segments[2], token, outcome));
    }
    if (method === 'POST' && p === '/wallet/payout-accounts') {
      const body = await readJsonBody(req);
      return ok(
        store.addPayoutAccount(token, body as Parameters<typeof store.addPayoutAccount>[1]),
        undefined,
        201,
      );
    }
    if (method === 'DELETE' && segments[0] === 'wallet' && segments[1] === 'payout-accounts' && segments.length === 3) {
      return ok(store.deletePayoutAccount(segments[2], token));
    }
    if (method === 'POST' && p === '/wallet/withdrawals') {
      assertRateLimit(req, 'wallet_withdraw', 10, 60_000);
      const body = await readJsonBody(req);
      return ok(
        store.createWithdrawalRequest(token, {
          payoutAccountId: String(body.payoutAccountId || ''),
          grossCoins: Number(body.grossCoins),
          idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined,
        }),
        undefined,
        201,
      );
    }
    if (method === 'POST' && segments[0] === 'wallet' && segments[1] === 'withdrawals' && segments[3] === 'cancel') {
      return ok(store.cancelWithdrawalRequest(segments[2], token));
    }
    if (method === 'POST' && p === '/wallet/convert-earnings') {
      assertRateLimit(req, 'wallet_convert', 10, 60_000);
      const body = await readJsonBody(req);
      return ok(store.convertEarningsToSpendable(token, Number(body.amountCoins)));
    }
    if (method === 'GET' && p === '/wallet/admin/withdrawals') {
      return ok(store.getAdminWithdrawals(token, query.get('status')));
    }
    if (method === 'PATCH' && segments[0] === 'wallet' && segments[1] === 'admin' && segments[2] === 'withdrawals' && segments[4] === 'review') {
      const body = await readJsonBody(req);
      return ok(
        store.reviewAdminWithdrawal(
          segments[3],
          token,
          body as Parameters<typeof store.reviewAdminWithdrawal>[2],
        ),
      );
    }

    // ═══════════ SUBSCRIPTIONS ═══════════
    if (method === 'GET' && (p === '/subscriptions/catalog' || p === '/subscriptions/me')) {
      return ok(store.getSubscriptionCatalog(token));
    }
    if (method === 'POST' && p === '/subscriptions/waitlist') {
      return ok(store.toggleSubscriptionWaitlist(token));
    }
    if (method === 'POST' && p === '/subscriptions/checkout') {
      assertRateLimit(req, 'sub_checkout', 10, 60_000);
      const body = await readJsonBody(req);
      return ok(
        store.checkoutSubscription(token, body as Parameters<typeof store.checkoutSubscription>[1]),
        undefined,
        201,
      );
    }
    if (method === 'POST' && p === '/subscriptions/cancel') {
      return ok(store.setSubscriptionCancelAtPeriodEnd(token, true));
    }
    if (method === 'POST' && p === '/subscriptions/resume') {
      return ok(store.setSubscriptionCancelAtPeriodEnd(token, false));
    }
    if (method === 'POST' && p === '/subscriptions/sandbox/renew') {
      assertRateLimit(req, 'sub_renew', 10, 60_000);
      return ok(store.simulateSandboxRenewal(token));
    }
    if (method === 'GET' && p === '/subscriptions/admin/overview') {
      return ok(store.getAdminSubscriptionOverview(token));
    }
    if (method === 'PATCH' && p === '/subscriptions/admin/config') {
      const body = await readJsonBody(req);
      return ok(store.updateAdminSubscriptionConfig(token, body));
    }

    // ═══════════ UPLOADS ═══════════
    if (method === 'POST' && p === '/uploads/users/me/avatar') {
      const files = await readUploadedFiles(req, ['file']);
      const imageUrl = files[0]
        ? await fileToSafeImageUrl(files[0], '/seed/covers/cover-1.webp')
        : '/seed/covers/cover-1.webp';
      return ok(store.uploadUserAvatar(token, imageUrl), undefined, 201);
    }
    if (method === 'POST' && p === '/uploads/users/me/banner') {
      const files = await readUploadedFiles(req, ['file']);
      const imageUrl = files[0]
        ? await fileToSafeImageUrl(files[0], '/seed/banners/banner-1.webp')
        : '/seed/banners/banner-1.webp';
      return ok(store.uploadUserBanner(token, imageUrl), undefined, 201);
    }
    if (
      method === 'POST' &&
      segments[0] === 'uploads' &&
      segments[1] === 'comics' &&
      segments.length === 4 &&
      (segments[3] === 'cover' || segments[3] === 'banner')
    ) {
      const kind = segments[3];
      const fallback = kind === 'cover' ? '/seed/covers/cover-1.webp' : '/seed/banners/banner-1.webp';
      const files = await readUploadedFiles(req, ['file']);
      const imageUrl = files[0] ? await fileToSafeImageUrl(files[0], fallback) : fallback;
      return ok(store.uploadComicImage(segments[2], kind, token, imageUrl), undefined, 201);
    }
    if (
      method === 'POST' &&
      segments[0] === 'uploads' &&
      segments[1] === 'chapters' &&
      segments[3] === 'pages' &&
      (segments.length === 4 || (segments.length === 5 && segments[4] === 'append'))
    ) {
      const append = segments[4] === 'append';
      const files = await readUploadedFiles(req, ['files', 'file']);
      const imageUrls = files.length
        ? await Promise.all(
            files.map((file, idx) =>
              fileToSafeImageUrl(file, `/seed/pages/page-${(idx % 6) + 1}.webp`),
            ),
          )
        : ['/seed/pages/page-1.webp'];
      return ok(store.uploadChapterPages(segments[2], token, imageUrls, append), undefined, 201);
    }
    if (
      method === 'POST' &&
      segments[0] === 'uploads' &&
      segments[1] === 'news' &&
      (segments[2] === 'cover' || segments[2] === 'content')
    ) {
      const files = await readUploadedFiles(req, ['file']);
      const imageUrl = files[0]
        ? await fileToSafeImageUrl(files[0], '/seed/news/news-1.webp')
        : '/seed/news/news-1.webp';
      return ok(store.uploadNewsAsset(token, imageUrl), undefined, 201);
    }
    if (method === 'POST' && segments[0] === 'uploads') {
      const files = await readUploadedFiles(req, ['file']);
      const imageUrl = files[0]
        ? await fileToSafeImageUrl(files[0], '/seed/covers/cover-1.webp')
        : '/seed/covers/cover-1.webp';
      return ok(store.uploadNewsAsset(token, imageUrl), undefined, 201);
    }

    return errResponse(404, `Endpoint not found: ${method} ${p}`, 'NOT_FOUND');
  } catch (err) {
    if (err instanceof StoreError) {
      return errResponse(err.status, err.message, err.code);
    }
    return errResponse(500, err instanceof Error ? err.message : 'Internal server error', 'INTERNAL_ERROR');
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
