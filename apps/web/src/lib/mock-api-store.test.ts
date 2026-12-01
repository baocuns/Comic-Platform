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

  const chapterCmt = store.createComment(login.accessToken, {
    chapterId: 'ch-1-1',
    content: 'Chương 1 mở màn quá cuốn!',
  });
  assert.equal(chapterCmt.comicId, 'comic-1');
  assert.equal(chapterCmt.chapterId, 'ch-1-1');
});

test('password change validates current password and updates credentials', () => {
  const store = createMockApiStore();
  const login = store.login('docgia@owoc.vn', 'Reader@2026');

  assert.throws(
    () => store.changePassword(login.accessToken, { currentPassword: 'wrong', newPassword: 'NewPassword@2026' }),
    StoreError,
  );
  assert.throws(
    () => store.changePassword(login.accessToken, { currentPassword: 'Reader@2026', newPassword: 'short' }),
    StoreError,
  );

  const res = store.changePassword(login.accessToken, {
    currentPassword: 'Reader@2026',
    newPassword: 'NewPassword@2026',
  });
  assert.equal(res.changed, true);

  assert.throws(() => store.login('docgia@owoc.vn', 'Reader@2026'), StoreError);
  const reLogin = store.login('docgia@owoc.vn', 'NewPassword@2026');
  assert.equal(reLogin.user.username, 'dao_huu_an');
});

test('user banner position, removal, and upload persistence update store state', () => {
  const store = createMockApiStore();
  const reader = store.login('docgia@owoc.vn', 'Reader@2026');

  const avatarRes = store.uploadUserAvatar(reader.accessToken, 'data:image/png;base64,AAAA');
  assert.equal(avatarRes.url, 'data:image/png;base64,AAAA');
  assert.equal(store.getMe(reader.accessToken).avatarUrl, 'data:image/png;base64,AAAA');

  const bannerRes = store.uploadUserBanner(reader.accessToken, 'data:image/webp;base64,BBBB');
  assert.equal(bannerRes.url, 'data:image/webp;base64,BBBB');
  assert.equal(bannerRes.position, 50);

  const posRes = store.updateBannerPosition(reader.accessToken, 135);
  assert.equal(posRes.bannerPosition, 100);
  assert.equal(store.getMe(reader.accessToken).bannerPosition, 100);

  const rmRes = store.removeBanner(reader.accessToken);
  assert.equal(rmRes.removed, true);
  assert.equal(store.getMe(reader.accessToken).bannerUrl, null);
  assert.equal(store.getMe(reader.accessToken).bannerPosition, 50);

  const admin = store.login('admin@owoc.vn', 'Admin@2026');
  const coverRes = store.uploadComicImage('comic-1', 'cover', admin.accessToken, 'data:image/webp;base64,CCCC');
  assert.equal(coverRes.url, 'data:image/webp;base64,CCCC');
  assert.equal(store.getComicDetail('comic-1', admin.accessToken, true).coverUrl, 'data:image/webp;base64,CCCC');

  const replaced = store.uploadChapterPages(
    'ch-1-1',
    admin.accessToken,
    ['data:image/webp;base64,P1', 'data:image/webp;base64,P2'],
    false,
  );
  assert.equal(replaced.totalPages, 2);

  const appended = store.uploadChapterPages(
    'ch-1-1',
    admin.accessToken,
    ['data:image/webp;base64,P3'],
    true,
  );
  assert.equal(appended.totalPages, 3);
  assert.equal(appended.pages[2].pageNumber, 3);
  assert.equal(appended.pages[2].imageUrl, 'data:image/webp;base64,P3');
});

test('security: forged and tampered tokens are rejected and refresh tokens rotate on use', () => {
  const store = createMockApiStore();

  // Forged admin access token without valid HMAC signature must be rejected
  assert.throws(() => store.getMe('Bearer mock_user-admin_1700000000000_abcdef'), (err: unknown) => {
    return err instanceof StoreError && err.status === 401;
  });

  // Forged admin refresh token must be rejected
  assert.throws(() => store.refresh('rt_user-admin_1700000000000_abcdef'), (err: unknown) => {
    return err instanceof StoreError && err.status === 401;
  });

  // Tampered valid token must be rejected
  const login = store.login('docgia@owoc.vn', 'Reader@2026');
  const tampered = `${login.accessToken.slice(0, -4)}0000`;
  assert.throws(() => store.getMe(tampered), (err: unknown) => {
    return err instanceof StoreError && err.status === 401;
  });

  // Refresh rotates token so replaying the old refresh token fails
  const rotated = store.refresh(login.refreshToken);
  assert.notEqual(rotated.refreshToken, login.refreshToken);
  assert.throws(() => store.refresh(login.refreshToken), (err: unknown) => {
    return err instanceof StoreError && err.status === 401;
  });

  // Logged-out access token is revoked
  store.logout(rotated.accessToken, rotated.refreshToken);
  assert.throws(() => store.getMe(rotated.accessToken), (err: unknown) => {
    return err instanceof StoreError && err.status === 401;
  });
});

test('security: RBAC enforces admin/owner restrictions and strict gamification config bounds', () => {
  const store = createMockApiStore();
  const reader = store.login('docgia@owoc.vn', 'Reader@2026');
  const admin = store.login('admin@owoc.vn', 'Admin@2026');

  // Reader cannot read/update gamification config or escalate roles
  assert.throws(() => store.getConfigs(reader.accessToken), (err: unknown) => {
    return err instanceof StoreError && err.status === 403;
  });
  assert.throws(
    () => store.updateConfigs(reader.accessToken, [{ key: 'coin_daily_login', value: 100 }]),
    (err: unknown) => err instanceof StoreError && err.status === 403,
  );
  assert.throws(
    () => store.updateUserRole(reader.user.id, 'ADMIN' as never, reader.accessToken),
    (err: unknown) => err instanceof StoreError && err.status === 403,
  );

  // Admin cannot set out-of-bounds, negative, or unknown config keys
  assert.throws(
    () => store.updateConfigs(admin.accessToken, [{ key: 'coin_daily_login', value: -10 }]),
    (err: unknown) => err instanceof StoreError && err.status === 400,
  );
  assert.throws(
    () => store.updateConfigs(admin.accessToken, [{ key: 'coin_daily_login', value: 999_999 }]),
    (err: unknown) => err instanceof StoreError && err.status === 400,
  );
  assert.throws(
    () => store.updateConfigs(admin.accessToken, [{ key: 'unknown_key', value: 10 }]),
    (err: unknown) => err instanceof StoreError && err.status === 400,
  );

  // Valid admin config update succeeds
  const updated = store.updateConfigs(admin.accessToken, [{ key: 'coin_daily_login', value: 12 }]);
  assert.equal(updated.find((c) => c.key === 'coin_daily_login')?.value, 12);
});

test('anti-abuse: read-chapter, bookmark, follow, and comment XP/coin farming loops are blocked', () => {
  const store = createMockApiStore();
  const reader = store.login('docgia@owoc.vn', 'Reader@2026');

  // 1. Page-1 drive-by read on a 6-page chapter must NOT award XP or coins
  const beforeRead = store.getMe(reader.accessToken);
  store.recordHistory(reader.accessToken, { comicId: 'comic-2', chapterId: 'ch-2-1', lastPage: 1, totalPages: 6 });
  assert.equal(store.getMe(reader.accessToken).totalExperience, beforeRead.totalExperience);
  assert.equal(store.getMe(reader.accessToken).coins, beforeRead.coins);

  // Reaching >= 60% (page 4 of 6) awards read reward ONCE
  store.recordHistory(reader.accessToken, { comicId: 'comic-2', chapterId: 'ch-2-1', lastPage: 4, totalPages: 6 });
  const afterRead = store.getMe(reader.accessToken);
  assert.equal(afterRead.totalExperience, beforeRead.totalExperience + 10);
  assert.equal(afterRead.coins, beforeRead.coins + 2);

  // Clearing history and re-reading the same chapter must NOT award again
  store.clearHistory(reader.accessToken);
  store.recordHistory(reader.accessToken, { comicId: 'comic-2', chapterId: 'ch-2-1', lastPage: 6, totalPages: 6 });
  assert.equal(store.getMe(reader.accessToken).totalExperience, afterRead.totalExperience);
  assert.equal(store.getMe(reader.accessToken).coins, afterRead.coins);

  // Reading a locked VIP chapter without unlocking must be rejected (403)
  assert.throws(
    () => store.recordHistory(reader.accessToken, { comicId: 'comic-1', chapterId: 'ch-1-4', lastPage: 6, totalPages: 6 }),
    (err: unknown) => err instanceof StoreError && err.status === 403,
  );

  // 2. Bookmark -> delete -> re-bookmark on same comic must NOT double-award XP
  const beforeBm = store.getMe(reader.accessToken).totalExperience;
  store.upsertBookmark('comic-4', reader.accessToken, { status: ReadingListStatus.READING });
  const afterBm = store.getMe(reader.accessToken).totalExperience;
  assert.equal(afterBm, beforeBm + 5);
  store.deleteBookmark('comic-4', reader.accessToken);
  store.upsertBookmark('comic-4', reader.accessToken, { status: ReadingListStatus.READING });
  assert.equal(store.getMe(reader.accessToken).totalExperience, afterBm);

  // 3. Follow -> unfollow -> re-follow must NOT double-award XP
  const beforeFollow = store.getMe(reader.accessToken).totalExperience;
  store.followUser('user-reader-2', reader.accessToken);
  const afterFollow = store.getMe(reader.accessToken).totalExperience;
  assert.equal(afterFollow, beforeFollow + 5);
  store.unfollowUser('user-reader-2', reader.accessToken);
  store.followUser('user-reader-2', reader.accessToken);
  assert.equal(store.getMe(reader.accessToken).totalExperience, afterFollow);

  // 4. Short/sticker-only comments must NOT earn XP
  const beforeSpam = store.getMe(reader.accessToken).totalExperience;
  store.createComment(reader.accessToken, { comicId: 'comic-2', content: '.' });
  store.createComment(reader.accessToken, { comicId: 'comic-2', content: '[sticker:cat-happy]' });
  assert.equal(store.getMe(reader.accessToken).totalExperience, beforeSpam);
});

test('economy: VIP unlock floors author share into withdrawableCoins, prevents author self-charge, and blocks non-admin price hikes', () => {
  const store = createMockApiStore();
  const reader = store.login('docgia@owoc.vn', 'Reader@2026');
  const author = store.login('tacgia@owoc.vn', 'Author@2026');

  const authorCoinsBefore = store.getMe(author.accessToken).coins;
  const authorWithdrawableBefore = store.getMe(author.accessToken).withdrawableCoins ?? 0;
  // Author unlocking their own VIP chapter (ch-1-4) spends 0 coins
  const selfUnlock = store.unlockChapter('ch-1-4', author.accessToken);
  assert.equal(selfUnlock.coinsSpent, 0);
  assert.equal(store.getMe(author.accessToken).coins, authorCoinsBefore);

  // Reader unlocks ch-1-4 (15 coins @ 70% = Math.floor(10.5) = 10 coins into author's withdrawableCoins)
  const readerUnlock = store.unlockChapter('ch-1-4', reader.accessToken);
  assert.equal(readerUnlock.coinsSpent, 15);
  assert.equal(store.getMe(author.accessToken).withdrawableCoins, authorWithdrawableBefore + 10);

  // Re-unlocking same chapter is idempotent (0 coins spent)
  const repeatUnlock = store.unlockChapter('ch-1-4', reader.accessToken);
  assert.equal(repeatUnlock.coinsSpent, 0);
  assert.equal(repeatUnlock.alreadyUnlocked, true);

  // Non-admin author cannot raise price on an already-unlocked chapter or set negative price
  assert.throws(
    () => store.updateChapter('ch-1-4', author.accessToken, { isPremium: true, priceCoins: 50 }),
    (err: unknown) => err instanceof StoreError && err.status === 403,
  );
  assert.throws(
    () => store.createChapter('comic-1', author.accessToken, { number: 99, isPremium: true, priceCoins: -5 }),
    (err: unknown) => err instanceof StoreError && err.status === 400,
  );
});

test('wallet: deposits credit spendable coins idempotently; only authors withdraw earned revenue with atomic escrow', () => {
  const store = createMockApiStore();
  const reader = store.login('docgia@owoc.vn', 'Reader@2026');
  const author = store.login('tacgia@owoc.vn', 'Author@2026');
  const admin = store.login('admin@owoc.vn', 'Admin@2026');

  // 1. Reader deposits pack_250 (250 + 20 bonus = 270 Xu) with idempotency
  const beforeReaderCoins = store.getMe(reader.accessToken).coins;
  const order1 = store.createDepositOrder(reader.accessToken, {
    packageCode: 'pack_250',
    paymentMethod: 'VIETQR',
    idempotencyKey: 'dep-idem-1',
  });
  const orderDup = store.createDepositOrder(reader.accessToken, {
    packageCode: 'pack_250',
    paymentMethod: 'VIETQR',
    idempotencyKey: 'dep-idem-1',
  });
  assert.equal(order1.id, orderDup.id);

  store.confirmDepositOrder(order1.id, reader.accessToken, 'COMPLETED');
  // Re-confirming is idempotent
  store.confirmDepositOrder(order1.id, reader.accessToken, 'COMPLETED');
  assert.equal(store.getMe(reader.accessToken).coins, beforeReaderCoins + 270);

  // 2. Reader cannot add payout account or withdraw
  assert.throws(
    () =>
      store.createWithdrawalRequest(reader.accessToken, {
        payoutAccountId: 'pa-seed-1',
        grossCoins: 500,
      }),
    (err: unknown) => err instanceof StoreError && err.status === 403,
  );

  // 3. Author submits valid withdrawal (500 Xu @ FREE 3% fee), escrowing funds, then cancels & receives refund
  const overviewBefore = store.getWalletOverview(author.accessToken);
  const wdRes = store.createWithdrawalRequest(author.accessToken, {
    payoutAccountId: overviewBefore.payoutAccounts[0].id,
    grossCoins: 500,
  });
  assert.equal(wdRes.withdrawal.feeCoins, 15);
  assert.equal(wdRes.withdrawal.netVnd, 485_000);
  assert.equal(wdRes.user.withdrawableCoins, overviewBefore.withdrawableCoins - 500);
  assert.equal(wdRes.user.escrowedCoins, overviewBefore.escrowedCoins + 500);

  const cancelled = store.cancelWithdrawalRequest(wdRes.withdrawal.id, author.accessToken);
  assert.equal(cancelled.user.withdrawableCoins, overviewBefore.withdrawableCoins);
  assert.equal(cancelled.user.escrowedCoins, overviewBefore.escrowedCoins);

  // 4. Author converts 100 earned Xu -> spendable Xu at 0% fee
  const conv = store.convertEarningsToSpendable(author.accessToken, 100);
  assert.equal(conv.spendableCoins, overviewBefore.spendableCoins + 100);
  assert.equal(conv.withdrawableCoins, overviewBefore.withdrawableCoins - 100);

  // 5. Admin approves seeded pending withdrawal (wd-seed-2) -> clears escrow
  const escrowedBeforeApprove = store.getMe(author.accessToken).escrowedCoins ?? 0;
  const approved = store.reviewAdminWithdrawal('wd-seed-2', admin.accessToken, {
    action: 'APPROVE',
    note: 'Đã giải ngân',
  });
  assert.equal(approved.status, 'COMPLETED');
  assert.equal(store.getMe(author.accessToken).escrowedCoins, escrowedBeforeApprove - 300);
});

test('subscriptions: feature-flag rollout modes, sandbox upgrade, VIP discounts, and author split boost work end-to-end', () => {
  const store = createMockApiStore();
  const reader = store.login('docgia@owoc.vn', 'Reader@2026');
  const author = store.login('tacgia@owoc.vn', 'Author@2026');
  const admin = store.login('admin@owoc.vn', 'Admin@2026');

  // 1. Admin switches to PREVIEW -> reader checkout blocked (403), waitlist works
  store.updateAdminSubscriptionConfig(admin.accessToken, { mode: 'PREVIEW' as never });
  assert.throws(
    () => store.checkoutSubscription(reader.accessToken, { tier: 'PRO' as never }),
    (err: unknown) => err instanceof StoreError && err.status === 403,
  );
  const wl = store.toggleSubscriptionWaitlist(reader.accessToken);
  assert.equal(wl.onWaitlist, true);

  // 2. Admin switches back to SANDBOX -> reader upgrades to PRO (+180 Xu stipend, 20% VIP discount)
  store.updateAdminSubscriptionConfig(admin.accessToken, { mode: 'SANDBOX' as never });
  const beforeCoins = store.getMe(reader.accessToken).coins;
  const subRes = store.checkoutSubscription(reader.accessToken, {
    tier: 'PRO' as never,
    billingCycle: 'MONTHLY' as never,
  });
  assert.equal(subRes.effectiveEntitlements.tier, 'PRO');
  assert.equal(subRes.user.coins, beforeCoins + 180);

  // Author upgrades to ULTRA -> 90% revenue share
  store.checkoutSubscription(author.accessToken, { tier: 'ULTRA' as never });

  // Reader (PRO: 20% off) unlocks ch-1-4 (15 Xu list price) -> pays 12 Xu; Author (ULTRA: 90%) earns Math.floor(15 * 0.9) = 13 Xu
  const authorEarnedBefore = store.getMe(author.accessToken).withdrawableCoins ?? 0;
  const unlockRes = store.unlockChapter('ch-1-4', reader.accessToken);
  assert.equal(unlockRes.coinsSpent, 12);
  assert.equal(unlockRes.discountPercentApplied, 20);
  assert.equal(store.getMe(author.accessToken).withdrawableCoins, authorEarnedBefore + 13);
});



