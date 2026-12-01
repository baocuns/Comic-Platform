import test from 'node:test';
import assert from 'node:assert/strict';
import { createMockApiStore, StoreError } from './mock-api-store';
import { ReadingListStatus } from 'shared';

test('homepage and genre counts reflect approved seed comics', () => {
  const store = createMockApiStore();
  const home = store.getHomepage(12);
  assert.equal(home.featured.length, 3);
  assert.equal(home.trending.length, 8);
  assert.equal(home.latest.length, 8);

  const genres = store.getGenres();
  assert.equal(genres.length, 12);
  const tuTien = genres.find((g) => g.slug === 'tu-tien');
  assert.ok(tuTien && tuTien.comicCount >= 2);
});

test('comic discovery supports accent-insensitive search and genre include/exclude', () => {
  const store = createMockApiStore();
  const bySearch = store.listComics(new URLSearchParams({ search: 'van son' }));
  assert.equal(bySearch.data.length, 1);
  assert.equal(bySearch.data[0].slug, 'van-son-kiem-lo');

  const included = store.listComics(new URLSearchParams({ genres: 'doi-thuong' }));
  assert.ok(included.data.length >= 2);
  assert.ok(included.data.every((c) => c.genres.some((g) => g.slug === 'doi-thuong')));

  const excluded = store.listComics(
    new URLSearchParams({ genres: 'doi-thuong', excludeGenres: 'tinh-cam' }),
  );
  assert.ok(excluded.data.every((c) => !c.genres.some((g) => g.slug === 'tinh-cam')));
  assert.ok(excluded.data.length < included.data.length);
});

test('auth login, register, and refresh session flow', () => {
  const store = createMockApiStore();
  const loginRes = store.login('docgia@owoc.vn', 'Reader@2026');
  assert.equal(loginRes.user.username, 'dao_huu_an');
  assert.ok(loginRes.accessToken.startsWith('mock_'));

  const refreshed = store.refresh(loginRes.refreshToken);
  assert.equal(refreshed.user.id, loginRes.user.id);

  assert.throws(() => store.login('docgia@owoc.vn', 'wrongpass'), StoreError);

  const reg = store.register({
    email: 'newuser@owoc.vn',
    username: 'new_reader_99',
    displayName: 'Đạo Hữu Mới',
    password: 'Password123',
  });
  assert.equal(reg.user.coins, 30);
  assert.equal(store.getMe(reg.accessToken).username, 'new_reader_99');
});

test('VIP chapter lock, unlock coin deduction, and purchase history', () => {
  const store = createMockApiStore();
  const login = store.login('docgia@owoc.vn', 'Reader@2026');
  const startingCoins = login.user.coins;

  const locked = store.getChapterDetail('ch-1-4', login.accessToken);
  assert.equal(locked.isLocked, true);
  assert.equal(locked.pages.length, 0);

  const unlockRes = store.unlockChapter('ch-1-4', login.accessToken);
  assert.equal(unlockRes.unlocked, true);
  assert.equal(unlockRes.remainingCoins, startingCoins - 15);

  const unlocked = store.getChapterDetail('ch-1-4', login.accessToken);
  assert.equal(unlocked.isLocked, false);
  assert.equal(unlocked.pages.length, 6);

  const purchases = store.getPurchases(login.accessToken, new URLSearchParams());
  assert.equal(purchases.summary.totalUnlockedChapters, 1);
  assert.equal(purchases.summary.totalCoinsSpent, 15);
});

test('daily check-in, quest claim, bookmark, and comment mutations', () => {
  const store = createMockApiStore();
  const login = store.login('docgia@owoc.vn', 'Reader@2026');

  const firstCheckIn = store.checkIn(login.accessToken);
  assert.equal(firstCheckIn.alreadyCheckedIn, false);
  assert.ok(firstCheckIn.xpEarned > 0);
  assert.ok(firstCheckIn.coinsEarned > 0);

  const secondCheckIn = store.checkIn(login.accessToken);
  assert.equal(secondCheckIn.alreadyCheckedIn, true);

  const claimRes = store.claimQuest('quest-1', login.accessToken);
  assert.equal(claimRes.rewardCoins, 5);

  store.upsertBookmark('comic-3', login.accessToken, {
    status: ReadingListStatus.PLAN_TO_READ,
    isFavorite: true,
  });
  const bookmarks = store.getBookmarks(login.accessToken, new URLSearchParams());
  assert.ok(bookmarks.some((b) => b.comicId === 'comic-3' && b.isFavorite));

  const cmt = store.createComment(login.accessToken, {
    comicId: 'comic-1',
    content: 'Truyện hay quá!',
  });
  assert.equal(cmt.content, 'Truyện hay quá!');
  const likeRes = store.toggleCommentLike(cmt.id, login.accessToken);
  assert.equal(likeRes.liked, true);
  assert.equal(likeRes.likesCount, 1);
});
