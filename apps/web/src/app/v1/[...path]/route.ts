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
      const body = await readJsonBody(req);
      const res = store.login(String(body.identifier || ''), String(body.password || ''));
      const out = ok({ user: res.user, accessToken: res.accessToken, expiresIn: res.expiresIn });
      out.cookies.set(REFRESH_COOKIE, res.refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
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
      out.cookies.set(REFRESH_COOKIE, res.refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
      return out;
    }

    if (method === 'POST' && p === '/auth/refresh') {
      const res = store.refresh(refreshCookie);
      const out = ok({ user: res.user, accessToken: res.accessToken, expiresIn: res.expiresIn });
      out.cookies.set(REFRESH_COOKIE, res.refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
      return out;
    }

    if (method === 'POST' && p === '/auth/logout') {
      const res = store.logout(token, refreshCookie);
      const out = ok(res);
      out.cookies.delete(REFRESH_COOKIE);
      return out;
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
      const body = await readJsonBody(req);
      const items = Array.isArray(body.items) ? body.items : [];
      for (const it of items) {
        if (it && typeof it === 'object' && 'comicId' in it && 'chapterId' in it) {
          store.recordHistory(token, it as Parameters<typeof store.recordHistory>[1]);
        }
      }
      return ok({ synced: items.length });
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
      return ok(store.getConfigs());
    }
    if (method === 'PATCH' && p === '/gamification/config') {
      const body = await readJsonBody(req);
      return ok(store.updateConfigs(token, (body.configs as Array<{ key: string; value: number }>) || []));
    }
    if (method === 'POST' && p === '/gamification/check-in') {
      return ok(store.checkIn(token));
    }
    if (method === 'POST' && segments[0] === 'gamification' && segments[1] === 'quests' && segments[3] === 'claim') {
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

    // ═══════════ UPLOADS FALLBACK ═══════════
    if (method === 'POST' && segments[0] === 'uploads') {
      return ok({ url: '/seed/covers/cover-1.webp', uploaded: true });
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
