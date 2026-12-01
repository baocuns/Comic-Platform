import crypto from 'crypto';
import {
  ApprovalStatus,
  AuthorApplicationStatus,
  BillingCycle,
  CULTIVATION_REALMS,
  ComicStatus,
  ComicType,
  ContentRating,
  DAILY_REWARD_CAPS,
  DEFAULT_SUBSCRIPTION_FLAGS,
  DEPOSIT_PACKAGES,
  DEPOSIT_PACKAGE_MAP,
  DepositOrderStatus,
  MAX_SAFE_COIN_BALANCE,
  ModerationTargetType,
  NewsCategory,
  NotificationType,
  PayoutMethod,
  QuestAction,
  QuestType,
  ReadingListStatus,
  ReportReason,
  ReportResolutionAction,
  ReportStatus,
  ReportTargetType,
  SUBSCRIPTION_PLAN_CATALOG,
  SUBSCRIPTION_PLAN_LIST,
  SubscriptionRolloutMode,
  SubscriptionStatus,
  SubscriptionTier,
  UserRole,
  WithdrawalStatus,
  applyXpMultiplier,
  calculateDailyCheckIn,
  calculateDiscountedChapterUnlock,
  calculateLevelProgression,
  calculateWithdrawalQuote,
  clampSafeBalance,
  getCultivationInfo,
  getPlanPriceVnd,
  getRewardSourceLabel,
  getVnPeriodKeys,
  isEligibleForCommentReward,
  isEligibleForReadReward,
  maskAccountNumber,
  normalizeSearchText,
  resolveUserEntitlements,
  validateChapterPrice,
  validateGamificationConfigUpdates,
  validatePayoutAccountInput,
  type AdminSubscriptionOverviewResponse,
  type AdminWithdrawalItem,
  type AuthorApplicationItem,
  type BillingAnalyticsResponse,
  type BookmarkItem,
  type ChapterDetail,
  type ChapterPurchaseItem,
  type ChapterSummary,
  type ComicDetail,
  type ComicSummary,
  type CommentItem,
  type DailyCappedSource,
  type DepositOrderItem,
  type GenreItem,
  type HistoryItem,
  type ModerationItem,
  type MonthlyCashflowPoint,
  type NewsItem,
  type NotificationItem,
  type PageItem,
  type PaginationMeta,
  type PayoutAccountItem,
  type PublicUser,
  type PurchaseHistoryResponse,
  type QuestItem,
  type RatingBreakdown,
  type RatingItem,
  type ReportItem,
  type ReportListMeta,
  type RewardTransactionItem,
  type SpendingCategoryPoint,
  type SubscriptionCatalogResponse,
  type SubscriptionEntitlements,
  type SystemSubscriptionFlags,
  type UserProfile,
  type UserSubscriptionRecord,
  type WalletOverviewResponse,
  type WithdrawalRequestItem,
} from 'shared';

export class StoreError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = 'BAD_REQUEST') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface InternalUser extends UserProfile {
  password: string;
  withdrawableCoins?: number;
  escrowedCoins?: number;
  bannedReason?: string | null;
  bannedUntil?: string | null;
}

interface InternalDepositOrder extends DepositOrderItem {
  userId: string;
  idempotencyKey?: string;
}

interface InternalPayoutAccount extends PayoutAccountItem {
  userId: string;
  accountNumber: string;
  deletedAt: string | null;
}

interface InternalWithdrawalRequest {
  id: string;
  userId: string;
  payoutAccountId: string;
  grossCoins: number;
  feePercent: number;
  feeCoins: number;
  netCoins: number;
  netVnd: number;
  status: WithdrawalStatus;
  idempotencyKey?: string;
  reviewedBy: string | null;
  reviewNote: string | null;
  providerRef: string | null;
  createdAt: string;
  processedAt: string | null;
}

interface InternalUserSubscription extends UserSubscriptionRecord {
  userId: string;
  lastStipendCycleKey: string | null;
}

interface InternalChapter {
  id: string;
  comicId: string;
  number: number;
  title: string | null;
  isPremium: boolean;
  priceCoins: number;
  views: number;
  approvalStatus: ApprovalStatus;
  rejectionReason: string | null;
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  pages: PageItem[];
}

interface InternalComic {
  id: string;
  authorId: string;
  title: string;
  slug: string;
  alternativeTitles: string[];
  searchText: string;
  description: string | null;
  artistName: string | null;
  originalAuthor: string | null;
  coverUrl: string | null;
  bannerUrl: string | null;
  bannerPosition: number;
  type: ComicType;
  status: ComicStatus;
  approvalStatus: ApprovalStatus;
  rejectionReason: string | null;
  contentRating: ContentRating;
  originalLanguage: string;
  releaseYear: number | null;
  tags: string[];
  isFeatured: boolean;
  totalViews: number;
  dailyViews: number;
  weeklyViews: number;
  monthlyViews: number;
  genreIds: string[];
  publishedAt: string | null;
  lastChapterAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

interface InternalComment {
  id: string;
  userId: string;
  comicId: string;
  chapterId: string | null;
  parentId: string | null;
  content: string;
  likesCount: number;
  likedBy: Set<string>;
  isPinned: boolean;
  isSpoiler: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

interface InternalRating {
  id: string;
  userId: string;
  comicId: string;
  score: number;
  review: string | null;
  helpfulCount: number;
  helpfulBy: Set<string>;
  createdAt: string;
  updatedAt: string;
}

interface InternalBookmark {
  id: string;
  userId: string;
  comicId: string;
  status: ReadingListStatus;
  isFavorite: boolean;
  notifyUpdate: boolean;
  lastChapterId: string | null;
  lastPage: number | null;
  createdAt: string;
  updatedAt: string;
}

interface InternalHistory {
  id: string;
  userId: string;
  comicId: string;
  chapterId: string;
  lastPage: number;
  totalPages: number;
  isCompleted: boolean;
  readingTimeSeconds: number;
  readAt: string;
}

interface InternalUnlock {
  id: string;
  userId: string;
  chapterId: string;
  coinsSpent: number;
  createdAt: string;
}

interface InternalNews {
  id: string;
  authorId: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  coverUrl: string | null;
  category: NewsCategory;
  tags: string[];
  readTimeMinutes: number;
  isPinned: boolean;
  isPublished: boolean;
  approvalStatus: ApprovalStatus;
  rejectionReason: string | null;
  viewCount: number;
  likesCount: number;
  likedBy: Set<string>;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

interface InternalNewsComment {
  id: string;
  userId: string;
  articleId: string;
  parentId: string | null;
  content: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

interface InternalQuestDef {
  id: string;
  code: string;
  title: string;
  description: string;
  type: QuestType;
  action: QuestAction;
  targetCount: number;
  rewardXp: number;
  rewardCoins: number;
  displayOrder: number;
}

interface InternalQuestProgress {
  userId: string;
  questId: string;
  periodKey: string;
  progress: number;
  isCompleted: boolean;
  claimedAt: string | null;
}

interface InternalReport {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  description: string | null;
  status: ReportStatus;
  resolutionAction: ReportResolutionAction | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
}

interface InternalModerationLog {
  id: string;
  targetType: ModerationTargetType;
  targetId: string;
  targetTitle: string;
  action: ApprovalStatus;
  reason: string | null;
  moderatorId: string;
  createdAt: string;
}

interface GamificationConfigRow {
  key: string;
  value: number;
  label: string;
  description: string | null;
}

const SEED_PAGES = [
  '/seed/pages/page-1.webp',
  '/seed/pages/page-2.webp',
  '/seed/pages/page-3.webp',
  '/seed/pages/page-4.webp',
  '/seed/pages/page-5.webp',
  '/seed/pages/page-6.webp',
];

function makeSlug(text: string): string {
  return (
    normalizeSearchText(text)
      .replace(/\s+/g, '-')
      .replace(/^-+|-+$/g, '') || `item-${Date.now()}`
  );
}

function paginate<T>(items: T[], page: number, limit: number): { data: T[]; meta: PaginationMeta } {
  const safePage = Math.max(1, page || 1);
  const safeLimit = Math.max(1, Math.min(100, limit || 20));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const start = (safePage - 1) * safeLimit;
  return {
    data: items.slice(start, start + safeLimit),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
      hasNext: safePage < totalPages,
    },
  };
}

const ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const globalForSecret = globalThis as unknown as { __owocMockTokenSecret?: string };

function getSigningSecret(): string {
  if (process.env.MOCK_TOKEN_SECRET && process.env.MOCK_TOKEN_SECRET.length >= 16) {
    return process.env.MOCK_TOKEN_SECRET;
  }
  if (!globalForSecret.__owocMockTokenSecret) {
    globalForSecret.__owocMockTokenSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForSecret.__owocMockTokenSecret;
}

function signPayload(payload: string): string {
  return crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
}

function verifySignedToken(
  rawToken: string,
  expectedPrefix: 'mock' | 'rt',
  maxAgeMs: number,
): string | null {
  const dotIdx = rawToken.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const payload = rawToken.slice(0, dotIdx);
  const providedSig = rawToken.slice(dotIdx + 1);
  if (!/^[a-f0-9]{64}$/i.test(providedSig)) return null;

  const expectedSig = signPayload(payload);
  const a = Buffer.from(providedSig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const match = new RegExp(`^${expectedPrefix}_([a-zA-Z0-9-]+)_(\\d+)_[a-f0-9]+$`).exec(payload);
  if (!match) return null;
  const userId = match[1];
  const issuedAt = Number(match[2]);
  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > maxAgeMs) return null;
  return userId;
}

export class MockApiStore {
  private seq = 100;
  private users: InternalUser[] = [];
  private tokens = new Map<string, string>(); // token -> userId
  private refreshTokens = new Map<string, string>(); // refreshToken -> userId
  private revokedTokens = new Set<string>();
  private rewardIdempotencyKeys = new Set<string>();
  private lastCommentRewardAt = new Map<string, number>();
  private genres: GenreItem[] = [];
  private comics: InternalComic[] = [];
  private chapters: InternalChapter[] = [];
  private comments: InternalComment[] = [];
  private ratings: InternalRating[] = [];
  private bookmarks: InternalBookmark[] = [];
  private history: InternalHistory[] = [];
  private unlocks: InternalUnlock[] = [];
  private follows: Array<{ followerId: string; followingId: string }> = [];
  private news: InternalNews[] = [];
  private newsComments: InternalNewsComment[] = [];
  private notifications: Array<NotificationItem & { userId: string }> = [];
  private quests: InternalQuestDef[] = [];
  private questProgress: InternalQuestProgress[] = [];
  private transactions: Array<RewardTransactionItem & { userId: string }> = [];
  private configs: GamificationConfigRow[] = [];
  private reports: InternalReport[] = [];
  private moderationLogs: InternalModerationLog[] = [];
  private authorApplications: AuthorApplicationItem[] = [];
  private subscriptionFlags: SystemSubscriptionFlags = {
    mode: DEFAULT_SUBSCRIPTION_FLAGS.mode,
    enabledTiers: { ...DEFAULT_SUBSCRIPTION_FLAGS.enabledTiers },
    depositsEnabled: DEFAULT_SUBSCRIPTION_FLAGS.depositsEnabled,
    withdrawalsEnabled: DEFAULT_SUBSCRIPTION_FLAGS.withdrawalsEnabled,
  };
  private subscriptions: InternalUserSubscription[] = [];
  private subscriptionWaitlist = new Set<string>();
  private depositOrders: InternalDepositOrder[] = [];
  private payoutAccounts: InternalPayoutAccount[] = [];
  private withdrawals: InternalWithdrawalRequest[] = [];

  constructor() {
    this.seed();
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  private seed() {
    const now = Date.now();
    const ago = (ms: number) => new Date(now - ms).toISOString();

    // 1. Configs
    this.configs = [
      { key: 'xp_daily_login', value: 15, label: 'XP Điểm danh ngày', description: 'Kinh nghiệm điểm danh mỗi ngày' },
      { key: 'coin_daily_login', value: 5, label: 'Xu Điểm danh ngày', description: 'Xu nhận được mỗi ngày điểm danh' },
      { key: 'xp_streak_bonus', value: 5, label: 'XP Thưởng chuỗi ngày', description: 'XP cộng thêm theo từng ngày chuỗi' },
      { key: 'coin_streak_7_bonus', value: 25, label: 'Xu Thưởng mốc 7 ngày', description: 'Xu thưởng thêm ngày thứ 7' },
      { key: 'streak_max_days', value: 7, label: 'Số ngày chuỗi tối đa', description: 'Chu kỳ thưởng chuỗi' },
      { key: 'xp_read_chapter', value: 10, label: 'XP Đọc chương', description: 'XP khi đọc xong chương mới' },
      { key: 'coin_read_chapter', value: 2, label: 'Xu Đọc chương', description: 'Xu khi đọc chương lần đầu' },
      { key: 'xp_comment', value: 5, label: 'XP Bình luận', description: 'XP khi gửi bình luận' },
      { key: 'xp_rate', value: 15, label: 'XP Đánh giá truyện', description: 'XP đánh giá lần đầu' },
      { key: 'coin_rate', value: 5, label: 'Xu Đánh giá truyện', description: 'Xu đánh giá lần đầu' },
      { key: 'xp_bookmark', value: 5, label: 'XP Lưu truyện', description: 'XP khi thêm truyện vào tủ' },
      { key: 'xp_follow', value: 5, label: 'XP Theo dõi thành viên', description: 'XP khi theo dõi tác giả/đạo hữu' },
      { key: 'coin_level_up', value: 15, label: 'Xu Thăng cấp', description: 'Xu thưởng mỗi lần thăng cấp' },
      { key: 'coin_welcome', value: 30, label: 'Xu Tân thủ', description: 'Xu tặng tài khoản mới' },
      { key: 'author_revenue_percent', value: 70, label: 'Tỷ lệ chia sẻ tác giả (%)', description: 'Doanh thu Xu cho tác giả' },
    ];

    // 2. Genres
    const genreDefs = [
      { id: 'genre-tu-tien', name: 'Tu Tiên', slug: 'tu-tien', icon: '✨', color: '#5458C4', description: 'Hành trình tu luyện, đột phá cảnh giới huyền huyễn', displayOrder: 1 },
      { id: 'genre-hanh-dong', name: 'Hành Động', slug: 'hanh-dong', icon: '⚔️', color: '#D96B52', description: 'Chiến đấu kịch tính, nhịp độ dồn dập', displayOrder: 2 },
      { id: 'genre-gia-tuong', name: 'Giả Tưởng', slug: 'gia-tuong', icon: '🪄', color: '#6D28D9', description: 'Thế giới ma thuật và sinh vật huyền bí', displayOrder: 3 },
      { id: 'genre-tinh-cam', name: 'Tình Cảm', slug: 'tinh-cam', icon: '🌸', color: '#E11D48', description: 'Câu chuyện lãng mạn nhẹ nhàng và sâu lắng', displayOrder: 4 },
      { id: 'genre-doi-thuong', name: 'Đời Thường', slug: 'doi-thuong', icon: '☕', color: '#059669', description: 'Nhịp sống bình dị, ấm áp chữa lành', displayOrder: 5 },
      { id: 'genre-hai-huoc', name: 'Hài Hước', slug: 'hai-huoc', icon: '😄', color: '#D97706', description: 'Mang lại tiếng cười sảng khoái mỗi ngày', displayOrder: 6 },
      { id: 'genre-bi-an', name: 'Bí Ẩn', slug: 'bi-an', icon: '🕯️', color: '#0E7490', description: 'Phá giải nút thắt và bí mật chôn giấu', displayOrder: 7 },
      { id: 'genre-lich-su', name: 'Lịch Sử', slug: 'lich-su', icon: '📜', color: '#9A3412', description: 'Lấy cảm hứng từ văn hóa và sử thi cổ đại', displayOrder: 8 },
      { id: 'genre-khoa-huyen', name: 'Khoa Huyễn', slug: 'khoa-huyen', icon: '🛰️', color: '#2563EB', description: 'Tương lai công nghệ cao và viễn tưởng', displayOrder: 9 },
      { id: 'genre-vo-thuat', name: 'Võ Thuật', slug: 'vo-thuat', icon: '🥋', color: '#B45309', description: 'Tôn vinh tinh hoa võ học và môn phái', displayOrder: 10 },
      { id: 'genre-kinh-di', name: 'Kinh Dị', slug: 'kinh-di', icon: '🌙', color: '#475569', description: 'Rùng rợn, tâm linh và siêu nhiên', displayOrder: 11 },
      { id: 'genre-am-thuc', name: 'Ẩm Thực', slug: 'am-thuc', icon: '🥟', color: '#EA580C', description: 'Hương vị tinh tế qua từng khung tranh', displayOrder: 12 },
    ];
    this.genres = genreDefs.map((g) => ({ ...g, comicCount: 0, isActive: true }));
    const genreIdBySlug = new Map(this.genres.map((g) => [g.slug, g.id]));

    // 3. Quests
    this.quests = [
      { id: 'quest-1', code: 'daily_checkin', title: 'Điểm danh mỗi ngày', description: 'Đăng nhập và nhận linh khí điểm danh hàng ngày tại Tàng Kinh Các.', type: QuestType.DAILY, action: QuestAction.DAILY_CHECK_IN, targetCount: 1, rewardXp: 15, rewardCoins: 5, displayOrder: 1 },
      { id: 'quest-2', code: 'daily_read_3', title: 'Đọc 3 chương truyện', description: 'Thưởng thức ít nhất 3 chương bất kỳ trong ngày hôm nay.', type: QuestType.DAILY, action: QuestAction.READ_CHAPTERS, targetCount: 3, rewardXp: 30, rewardCoins: 10, displayOrder: 2 },
      { id: 'quest-3', code: 'daily_comment_1', title: 'Giao lưu cùng đạo hữu', description: 'Để lại 1 bình luận cảm nhận dưới chương hoặc trang truyện.', type: QuestType.DAILY, action: QuestAction.POST_COMMENT, targetCount: 1, rewardXp: 20, rewardCoins: 5, displayOrder: 3 },
      { id: 'quest-4', code: 'daily_bookmark_1', title: 'Sưu tầm bảo điển', description: 'Lưu 1 bộ truyện yêu thích vào tủ sách cá nhân.', type: QuestType.DAILY, action: QuestAction.ADD_BOOKMARK, targetCount: 1, rewardXp: 15, rewardCoins: 5, displayOrder: 4 },
      { id: 'quest-5', code: 'weekly_read_15', title: 'Tu luyện chuyên cần', description: 'Hoàn thành đọc 15 chương truyện trong tuần này.', type: QuestType.WEEKLY, action: QuestAction.READ_CHAPTERS, targetCount: 15, rewardXp: 120, rewardCoins: 35, displayOrder: 1 },
      { id: 'quest-6', code: 'weekly_rate_2', title: 'Giám định phẩm chất', description: 'Đánh giá sao cho 2 bộ truyện bạn tâm đắc trong tuần.', type: QuestType.WEEKLY, action: QuestAction.RATE_COMIC, targetCount: 2, rewardXp: 60, rewardCoins: 20, displayOrder: 2 },
      { id: 'quest-7', code: 'milestone_follow_1', title: 'Kết giao bằng hữu', description: 'Theo dõi tác giả hoặc đạo hữu đầu tiên trên nền tảng.', type: QuestType.MILESTONE, action: QuestAction.FOLLOW_AUTHOR, targetCount: 1, rewardXp: 40, rewardCoins: 15, displayOrder: 1 },
      { id: 'quest-8', code: 'milestone_level_5', title: 'Bước vào Luyện Khí', description: 'Tu luyện đạt đến Cấp 5 trên hành trình Đạo Lộ.', type: QuestType.MILESTONE, action: QuestAction.REACH_LEVEL, targetCount: 5, rewardXp: 100, rewardCoins: 50, displayOrder: 2 },
    ];

    // 4. Users
    this.users = [
      {
        id: 'user-admin',
        email: 'admin@owoc.vn',
        username: 'admin',
        password: 'Admin@2026',
        displayName: 'Chưởng Môn OWOC',
        avatarUrl: null,
        bannerUrl: '/seed/banners/banner-1.webp',
        bannerPosition: 50,
        role: UserRole.ADMIN,
        bio: 'Quản trị viên và người sáng lập hệ sinh thái truyện tranh bản quyền OWOC.',
        socialLinks: {},
        isVerified: true,
        isTrusted: true,
        isBanned: false,
        coins: 500,
        withdrawableCoins: 420,
        escrowedCoins: 0,
        experience: 320,
        totalExperience: 68500,
        level: 42,
        loginStreak: 7,
        longestStreak: 21,
        lastStreakDate: ago(86400000),
        chaptersReadCount: 312,
        preferences: {},
        createdAt: ago(86400000 * 120),
      },
      {
        id: 'user-author-1',
        email: 'tacgia@owoc.vn',
        username: 'minh_hoa_su',
        password: 'Author@2026',
        displayName: 'Xưởng Vẽ Lam Sơn',
        avatarUrl: null,
        bannerUrl: '/seed/banners/banner-3.webp',
        bannerPosition: 50,
        role: UserRole.AUTHOR,
        bio: 'Nhóm sáng tác truyện tranh thuần Việt — chuyên dòng Tu Tiên & Dân Gian.',
        socialLinks: {},
        isVerified: true,
        isTrusted: true,
        isBanned: false,
        coins: 240,
        withdrawableCoins: 640,
        escrowedCoins: 300,
        experience: 140,
        totalExperience: 19400,
        level: 21,
        loginStreak: 5,
        longestStreak: 14,
        lastStreakDate: ago(86400000),
        chaptersReadCount: 148,
        preferences: {},
        createdAt: ago(86400000 * 90),
      },
      {
        id: 'user-author-2',
        email: 'saigonstudio@owoc.vn',
        username: 'saigon_ink',
        password: 'Author@2026',
        displayName: 'Sài Gòn Ink',
        avatarUrl: null,
        bannerUrl: '/seed/banners/banner-2.webp',
        bannerPosition: 50,
        role: UserRole.AUTHOR,
        bio: 'Kể những câu chuyện bình dị và sắc màu đô thị Việt Nam.',
        socialLinks: {},
        isVerified: true,
        isTrusted: true,
        isBanned: false,
        coins: 180,
        withdrawableCoins: 310,
        escrowedCoins: 0,
        experience: 95,
        totalExperience: 8200,
        level: 14,
        loginStreak: 4,
        longestStreak: 10,
        lastStreakDate: ago(86400000),
        chaptersReadCount: 92,
        preferences: {},
        createdAt: ago(86400000 * 80),
      },
      {
        id: 'user-reader-1',
        email: 'docgia@owoc.vn',
        username: 'dao_huu_an',
        password: 'Reader@2026',
        displayName: 'Đạo Hữu Thanh An',
        avatarUrl: null,
        bannerUrl: '/seed/banners/banner-5.webp',
        bannerPosition: 50,
        role: UserRole.READER,
        bio: 'Mê truyện tiên hiệp và đời thường chữa lành.',
        socialLinks: {},
        isVerified: true,
        isTrusted: false,
        isBanned: false,
        coins: 120,
        experience: 65,
        totalExperience: 5100,
        level: 11,
        loginStreak: 3,
        longestStreak: 9,
        lastStreakDate: ago(86400000),
        chaptersReadCount: 84,
        preferences: {},
        createdAt: ago(86400000 * 60),
      },
      {
        id: 'user-reader-2',
        email: 'linhchi@owoc.vn',
        username: 'linh_chi_24',
        password: 'Reader@2026',
        displayName: 'Linh Chi',
        avatarUrl: null,
        bannerUrl: null,
        bannerPosition: 50,
        role: UserRole.READER,
        bio: 'Đọc truyện mỗi tối trước khi ngủ ✨',
        socialLinks: {},
        isVerified: true,
        isTrusted: false,
        isBanned: false,
        coins: 75,
        experience: 40,
        totalExperience: 2150,
        level: 6,
        loginStreak: 2,
        longestStreak: 6,
        lastStreakDate: ago(86400000),
        chaptersReadCount: 41,
        preferences: {},
        createdAt: ago(86400000 * 40),
      },
      {
        id: 'user-reader-3',
        email: 'khaihoan@owoc.vn',
        username: 'khai_hoan',
        password: 'Reader@2026',
        displayName: 'Khải Hoàn',
        avatarUrl: null,
        bannerUrl: null,
        bannerPosition: 50,
        role: UserRole.READER,
        bio: 'Săn truyện hành động & kiếm hiệp mỗi ngày.',
        socialLinks: {},
        isVerified: true,
        isTrusted: false,
        isBanned: false,
        coins: 45,
        experience: 200,
        totalExperience: 38900,
        level: 30,
        loginStreak: 6,
        longestStreak: 18,
        lastStreakDate: ago(86400000),
        chaptersReadCount: 224,
        preferences: {},
        createdAt: ago(86400000 * 75),
      },
    ];

    // 5. Comics & Chapters
    const comicsSpec = [
      {
        id: 'comic-1',
        authorId: 'user-author-1',
        title: 'Vân Sơn Kiếm Lộ',
        slug: 'van-son-kiem-lo',
        alternativeTitles: ['Cloud Peak Sword Path'],
        description:
          'Giữa dãy Vân Sơn mù sương, thiếu niên mang thanh cổ kiếm gãy tình cờ khai mở ấn ký thượng cổ. Từ một đệ tử ngoại môn bị xem thường, cậu từng bước tu luyện, kết giao tri kỷ và khám phá bí ẩn sụp đổ của Cửu Châu.',
        artistName: 'Họa sĩ Minh Khôi',
        originalAuthor: 'Xưởng Vẽ Lam Sơn',
        coverUrl: '/seed/covers/cover-1.webp',
        bannerUrl: '/seed/banners/banner-1.webp',
        type: ComicType.VIETNAM,
        status: ComicStatus.ONGOING,
        approvalStatus: ApprovalStatus.APPROVED,
        contentRating: ContentRating.TEEN,
        releaseYear: 2026,
        tags: ['Kiếm Hiệp', 'Tu Luyện', 'Thuần Việt'],
        isFeatured: true,
        totalViews: 148500,
        dailyViews: 4200,
        weeklyViews: 26400,
        monthlyViews: 84200,
        genres: ['tu-tien', 'hanh-dong', 'vo-thuat'],
        chapters: [
          { id: 'ch-1-1', number: 1, title: 'Đêm Đèn Lồng Trên Đỉnh Vân Sơn', isPremium: false, priceCoins: 0, views: 41200 },
          { id: 'ch-1-2', number: 2, title: 'Cổ Tịch Trong Thạch Động', isPremium: false, priceCoins: 0, views: 34800 },
          { id: 'ch-1-3', number: 3, title: 'Bước Vào Luyện Khí Tầng Ba', isPremium: false, priceCoins: 0, views: 29500 },
          { id: 'ch-1-4', number: 4, title: 'Đại Hội Tông Môn (VIP)', isPremium: true, priceCoins: 15, views: 18200 },
        ],
      },
      {
        id: 'comic-2',
        authorId: 'user-author-2',
        title: 'Hoàng Hôn Trên Sân Thượng',
        slug: 'hoang-hon-tren-san-thuong',
        alternativeTitles: ['Saigon Sunset Sketchbook'],
        description:
          'Câu chuyện dịu dàng về hai họa sĩ trẻ tình cờ chia sẻ một góc sân thượng đầy hoa giấy giữa lòng Sài Gòn. Mỗi trang truyện là một khung màu hoàng hôn ấm áp về ước mơ, tuổi trẻ và những rung động đầu đời.',
        artistName: 'Trà My',
        originalAuthor: 'Sài Gòn Ink',
        coverUrl: '/seed/covers/cover-2.webp',
        bannerUrl: '/seed/banners/banner-2.webp',
        type: ComicType.WEBTOON,
        status: ComicStatus.ONGOING,
        approvalStatus: ApprovalStatus.APPROVED,
        contentRating: ContentRating.EVERYONE,
        releaseYear: 2026,
        tags: ['Sài Gòn', 'Hội Họa', 'Chữa Lành'],
        isFeatured: true,
        totalViews: 112400,
        dailyViews: 3900,
        weeklyViews: 24100,
        monthlyViews: 71900,
        genres: ['tinh-cam', 'doi-thuong'],
        chapters: [
          { id: 'ch-2-1', number: 1, title: 'Mùa Hoa Giấy Tháng Tư', isPremium: false, priceCoins: 0, views: 38200 },
          { id: 'ch-2-2', number: 2, title: 'Cuốn Phác Thảo Bỏ Quên', isPremium: false, priceCoins: 0, views: 31400 },
          { id: 'ch-2-3', number: 3, title: 'Tách Cà Phê Chiều Mưa', isPremium: false, priceCoins: 0, views: 24900 },
          { id: 'ch-2-4', number: 4, title: 'Triển Lãm Đầu Tiên (VIP)', isPremium: true, priceCoins: 10, views: 14100 },
        ],
      },
      {
        id: 'comic-3',
        authorId: 'user-author-1',
        title: 'Ảnh Đao Thợ Săn',
        slug: 'anh-dao-tho-san',
        alternativeTitles: ['Shadow Rune Hunter'],
        description:
          'Khi những vết nứt không gian xuất hiện khắp các đại đô thị, chỉ những thợ săn mang Song Đao Khắc Ấn mới đủ sức ngăn cản làn sóng ma thú từ khe nứt bóng đêm.',
        artistName: 'Khang Vũ',
        originalAuthor: 'Xưởng Vẽ Lam Sơn',
        coverUrl: '/seed/covers/cover-3.webp',
        bannerUrl: '/seed/banners/banner-3.webp',
        type: ComicType.MANHWA,
        status: ComicStatus.ONGOING,
        approvalStatus: ApprovalStatus.APPROVED,
        contentRating: ContentRating.TEEN,
        releaseYear: 2026,
        tags: ['Hầm Ngục', 'Song Đao', 'Huyền Ảo'],
        isFeatured: true,
        totalViews: 196800,
        dailyViews: 5800,
        weeklyViews: 34200,
        monthlyViews: 102000,
        genres: ['hanh-dong', 'gia-tuong', 'bi-an'],
        chapters: [
          { id: 'ch-3-1', number: 1, title: 'Hồi Chuông Báo Động Hạng S', isPremium: false, priceCoins: 0, views: 54000 },
          { id: 'ch-3-2', number: 2, title: 'Khế Ước Bóng Tối', isPremium: false, priceCoins: 0, views: 47200 },
          { id: 'ch-3-3', number: 3, title: 'Cổng Hầm Ngục Đỏ', isPremium: true, priceCoins: 20, views: 31500 },
        ],
      },
      {
        id: 'comic-4',
        authorId: 'user-author-1',
        title: 'Cổ Tự Rồng Đá',
        slug: 'co-tu-rong-da',
        alternativeTitles: ['Moss Dragon Temple'],
        description:
          'Một nhà nghiên cứu văn hóa dân gian trở về ngôi cổ tự phủ rêu sau 12 năm vắng bóng, nơi bức tượng rồng đá bỗng phát sáng mỗi đêm trăng tròn.',
        artistName: 'Xưởng Vẽ Lam Sơn',
        originalAuthor: 'Xưởng Vẽ Lam Sơn',
        coverUrl: '/seed/covers/cover-4.webp',
        bannerUrl: '/seed/banners/banner-4.webp',
        type: ComicType.VIETNAM,
        status: ComicStatus.ONGOING,
        approvalStatus: ApprovalStatus.APPROVED,
        contentRating: ContentRating.TEEN,
        releaseYear: 2025,
        tags: ['Dân Gian', 'Trinh Thám', 'Cổ Trang'],
        isFeatured: false,
        totalViews: 76300,
        dailyViews: 2100,
        weeklyViews: 14800,
        monthlyViews: 42300,
        genres: ['bi-an', 'lich-su', 'kinh-di'],
        chapters: [
          { id: 'ch-4-1', number: 1, title: 'Lá Thư Từ Ngôi Chùa Cổ', isPremium: false, priceCoins: 0, views: 27400 },
          { id: 'ch-4-2', number: 2, title: 'Mật Mã Trên Bia Đá', isPremium: false, priceCoins: 0, views: 22100 },
          { id: 'ch-4-3', number: 3, title: 'Đêm Rằm Tháng Bảy', isPremium: false, priceCoins: 0, views: 19400 },
        ],
      },
      {
        id: 'comic-5',
        authorId: 'user-author-2',
        title: 'Tiệm Bánh Mây Nhỏ',
        slug: 'tiem-banh-may-nho',
        alternativeTitles: ['Cloud Dumpling Kitchen'],
        description:
          'Hana thừa kế căn bếp gỗ nhỏ ở khu phố cổ với công thức làm bánh bao phát sáng mang lại ký ức hạnh phúc cho bất kỳ ai thưởng thức.',
        artistName: 'Sài Gòn Ink',
        originalAuthor: 'Sài Gòn Ink',
        coverUrl: '/seed/covers/cover-5.webp',
        bannerUrl: '/seed/banners/banner-5.webp',
        type: ComicType.MANGA,
        status: ComicStatus.COMPLETED,
        approvalStatus: ApprovalStatus.APPROVED,
        contentRating: ContentRating.EVERYONE,
        releaseYear: 2025,
        tags: ['Ẩm Thực', 'Chữa Lành', 'Hoàn Thành'],
        isFeatured: false,
        totalViews: 89400,
        dailyViews: 1950,
        weeklyViews: 12900,
        monthlyViews: 39800,
        genres: ['am-thuc', 'doi-thuong', 'hai-huoc'],
        chapters: [
          { id: 'ch-5-1', number: 1, title: 'Mẻ Bánh Đầu Ngày', isPremium: false, priceCoins: 0, views: 31200 },
          { id: 'ch-5-2', number: 2, title: 'Vị Khách Đêm Mưa', isPremium: false, priceCoins: 0, views: 28100 },
          { id: 'ch-5-3', number: 3, title: 'Hương Vị Quê Nhà (Hết)', isPremium: false, priceCoins: 0, views: 25600 },
        ],
      },
      {
        id: 'comic-6',
        authorId: 'user-author-2',
        title: 'Người Giao Hàng Đêm Mưa',
        slug: 'nguoi-giao-hang-dem-mua',
        alternativeTitles: ['Neon River Courier'],
        description:
          'Năm 2094, giữa thành phố sông nước rực ánh neon, Kai nhận vận chuyển những kiện hàng ký ức bị cấm mà không biết mình đang nắm giữ chìa khóa giải phóng mạng lưới thành phố.',
        artistName: 'Tuấn Kiệt',
        originalAuthor: 'Sài Gòn Ink',
        coverUrl: '/seed/covers/cover-6.webp',
        bannerUrl: '/seed/banners/banner-6.webp',
        type: ComicType.WEBTOON,
        status: ComicStatus.ONGOING,
        approvalStatus: ApprovalStatus.APPROVED,
        contentRating: ContentRating.TEEN,
        releaseYear: 2026,
        tags: ['Cyberpunk', 'Tương Lai', 'Đô Thị'],
        isFeatured: false,
        totalViews: 68200,
        dailyViews: 2650,
        weeklyViews: 16200,
        monthlyViews: 44100,
        genres: ['khoa-huyen', 'hanh-dong', 'bi-an'],
        chapters: [
          { id: 'ch-6-1', number: 1, title: 'Đơn Hàng Số 009', isPremium: false, priceCoins: 0, views: 25400 },
          { id: 'ch-6-2', number: 2, title: 'Đường Hầm Ánh Bạc', isPremium: false, priceCoins: 0, views: 21800 },
          { id: 'ch-6-3', number: 3, title: 'Ký Ức Bị Đánh Cắp', isPremium: false, priceCoins: 0, views: 19000 },
        ],
      },
      {
        id: 'comic-7',
        authorId: 'user-author-1',
        title: 'Học Viện Trúc Lâm',
        slug: 'hoc-vien-truc-lam',
        alternativeTitles: ['Bamboo Scroll Academy'],
        description:
          'Thiếu niên hậu đậu nhất Trúc Lâm Môn chỉ muốn làm chân bưng trà quét sân, nhưng lại vô tình giải được toàn bộ kỳ trận khó nhất lịch sử học viện.',
        artistName: 'Xưởng Vẽ Lam Sơn',
        originalAuthor: 'Xưởng Vẽ Lam Sơn',
        coverUrl: '/seed/covers/cover-7.webp',
        bannerUrl: '/seed/banners/banner-7.webp',
        type: ComicType.MANHUA,
        status: ComicStatus.ONGOING,
        approvalStatus: ApprovalStatus.APPROVED,
        contentRating: ContentRating.EVERYONE,
        releaseYear: 2026,
        tags: ['Học Đường', 'Võ Lâm', 'Hài Hước'],
        isFeatured: false,
        totalViews: 94100,
        dailyViews: 3100,
        weeklyViews: 19400,
        monthlyViews: 58300,
        genres: ['hai-huoc', 'vo-thuat', 'tu-tien'],
        chapters: [
          { id: 'ch-7-1', number: 1, title: 'Ngày Nhập Môn Bất Ổn', isPremium: false, priceCoins: 0, views: 34200 },
          { id: 'ch-7-2', number: 2, title: 'Ba Ngàn Cuộn Bí Kíp', isPremium: false, priceCoins: 0, views: 29800 },
          { id: 'ch-7-3', number: 3, title: 'Ấm Trà Độc Nhất Vô Nhị', isPremium: false, priceCoins: 0, views: 26100 },
        ],
      },
      {
        id: 'comic-8',
        authorId: 'user-author-2',
        title: 'Nhà Kính Thảo Mộc Pha Lê',
        slug: 'nha-kinh-thao-moc-pha-le',
        alternativeTitles: ['Crystal Herbarium'],
        description:
          'Trong khu nhà kính phủ đầy dương xỉ và tinh thể phát sáng, cô dược sư nhỏ chế tạo những lọ hương hoa giúp chữa lành giấc mơ cho người lữ hành.',
        artistName: 'An Nhiên',
        originalAuthor: 'Sài Gòn Ink',
        coverUrl: '/seed/covers/cover-8.webp',
        bannerUrl: '/seed/banners/banner-8.webp',
        type: ComicType.MANGA,
        status: ComicStatus.ONGOING,
        approvalStatus: ApprovalStatus.APPROVED,
        contentRating: ContentRating.EVERYONE,
        releaseYear: 2026,
        tags: ['Giả Kim', 'Thảo Mộc', 'Nhẹ Nhàng'],
        isFeatured: false,
        totalViews: 61500,
        dailyViews: 2300,
        weeklyViews: 13700,
        monthlyViews: 37400,
        genres: ['gia-tuong', 'doi-thuong'],
        chapters: [
          { id: 'ch-8-1', number: 1, title: 'Hạt Giống Ánh Trăng', isPremium: false, priceCoins: 0, views: 22900 },
          { id: 'ch-8-2', number: 2, title: 'Sương Sớm Trên Lá Ngọc', isPremium: false, priceCoins: 0, views: 19800 },
          { id: 'ch-8-3', number: 3, title: 'Bình Lọc Ký Ức', isPremium: false, priceCoins: 0, views: 17100 },
        ],
      },
      {
        id: 'comic-9',
        authorId: 'user-author-2',
        title: 'Bình Minh Trên Đỉnh Cổ Thụ',
        slug: 'binh-minh-tren-dinh-co-thu',
        alternativeTitles: ['Dawn Over Ancient Peaks'],
        description: 'Tác phẩm đang chờ kiểm duyệt từ Sài Gòn Ink về hành trình tìm kiếm cây đại thụ ngàn năm.',
        artistName: 'Sài Gòn Ink',
        originalAuthor: 'Sài Gòn Ink',
        coverUrl: '/seed/covers/cover-9.webp',
        bannerUrl: '/seed/banners/banner-9.webp',
        type: ComicType.VIETNAM,
        status: ComicStatus.ONGOING,
        approvalStatus: ApprovalStatus.PENDING_APPROVAL,
        contentRating: ContentRating.EVERYONE,
        releaseYear: 2026,
        tags: ['Phiêu Lưu', 'Chờ Duyệt'],
        isFeatured: false,
        totalViews: 0,
        dailyViews: 0,
        weeklyViews: 0,
        monthlyViews: 0,
        genres: ['gia-tuong', 'hanh-dong'],
        chapters: [
          { id: 'ch-9-1', number: 1, title: 'Chuyến Đi Đầu Xuân', isPremium: false, priceCoins: 0, views: 0 },
        ],
      },
    ];

    comicsSpec.forEach((spec, idx) => {
      const publishedAt =
        spec.approvalStatus === ApprovalStatus.APPROVED ? ago((idx + 1) * 86400000 * 3) : null;
      const lastChapterAt =
        spec.approvalStatus === ApprovalStatus.APPROVED ? ago(idx * 3600000 * 5) : null;
      const genreIds = spec.genres
        .map((s) => genreIdBySlug.get(s))
        .filter((x): x is string => Boolean(x));

      this.comics.push({
        id: spec.id,
        authorId: spec.authorId,
        title: spec.title,
        slug: spec.slug,
        alternativeTitles: spec.alternativeTitles,
        searchText: normalizeSearchText(
          [spec.title, ...spec.alternativeTitles, ...spec.tags, spec.artistName, spec.originalAuthor].join(' '),
        ),
        description: spec.description,
        artistName: spec.artistName,
        originalAuthor: spec.originalAuthor,
        coverUrl: spec.coverUrl,
        bannerUrl: spec.bannerUrl,
        bannerPosition: 50,
        type: spec.type,
        status: spec.status,
        approvalStatus: spec.approvalStatus,
        rejectionReason: null,
        contentRating: spec.contentRating,
        originalLanguage: 'vi',
        releaseYear: spec.releaseYear,
        tags: spec.tags,
        isFeatured: spec.isFeatured,
        totalViews: spec.totalViews,
        dailyViews: spec.dailyViews,
        weeklyViews: spec.weeklyViews,
        monthlyViews: spec.monthlyViews,
        genreIds,
        publishedAt,
        lastChapterAt,
        createdAt: publishedAt || ago(86400000),
        updatedAt: lastChapterAt || ago(3600000),
        deletedAt: null,
      });

      spec.chapters.forEach((ch, cIdx) => {
        const chPub =
          spec.approvalStatus === ApprovalStatus.APPROVED
            ? new Date(new Date(publishedAt!).getTime() + cIdx * 86400000).toISOString()
            : null;
        this.chapters.push({
          id: ch.id,
          comicId: spec.id,
          number: ch.number,
          title: ch.title,
          isPremium: ch.isPremium,
          priceCoins: ch.priceCoins,
          views: ch.views,
          approvalStatus: spec.approvalStatus,
          rejectionReason: null,
          scheduledAt: null,
          publishedAt: chPub,
          createdAt: chPub || ago(86400000),
          updatedAt: chPub || ago(86400000),
          deletedAt: null,
          pages: SEED_PAGES.map((url, pIdx) => ({
            id: `${ch.id}-p-${pIdx + 1}`,
            pageNumber: pIdx + 1,
            imageUrl: url,
            thumbnailUrl: url,
            width: 900,
            height: 1350,
          })),
        });
      });
    });

    this.recomputeGenreCounts();

    // 6. Ratings
    const ratingSeeds = [
      { id: 'rat-1', userId: 'user-reader-1', comicId: 'comic-1', score: 5, review: 'Nét vẽ mượt mà, không khí tu tiên thuần Việt rất có chiều sâu!', helpfulCount: 14 },
      { id: 'rat-2', userId: 'user-reader-2', comicId: 'comic-1', score: 5, review: 'Càng đọc càng cuốn, hóng chương mới mỗi tuần.', helpfulCount: 8 },
      { id: 'rat-3', userId: 'user-reader-3', comicId: 'comic-1', score: 4, review: 'Mạch truyện chắc tay, xây dựng nhân vật phụ đáng nhớ.', helpfulCount: 5 },
      { id: 'rat-4', userId: 'user-reader-1', comicId: 'comic-2', score: 5, review: 'Bảng màu hoàng hôn quá dịu mắt, đọc buổi tối cực kỳ thư giãn.', helpfulCount: 19 },
      { id: 'rat-5', userId: 'user-reader-2', comicId: 'comic-2', score: 5, review: 'Sài Gòn trong truyện đẹp như một thước phim.', helpfulCount: 11 },
      { id: 'rat-6', userId: 'user-reader-3', comicId: 'comic-3', score: 5, review: 'Pha hành động mãn nhãn, nhịp truyện nhanh gọn.', helpfulCount: 22 },
      { id: 'rat-7', userId: 'user-reader-1', comicId: 'comic-3', score: 4, review: 'Hơi ngắn nhưng chất lượng từng khung hình rất đỉnh.', helpfulCount: 7 },
      { id: 'rat-8', userId: 'user-reader-2', comicId: 'comic-5', score: 5, review: 'Truyện ẩm thực chữa lành tuyệt vời nhất mùa này!', helpfulCount: 16 },
      { id: 'rat-9', userId: 'user-reader-3', comicId: 'comic-7', score: 5, review: 'Hài duyên dáng mà cảnh đánh nhau vẫn nghiêm túc.', helpfulCount: 9 },
    ];
    this.ratings = ratingSeeds.map((r, i) => ({
      ...r,
      helpfulBy: new Set<string>(),
      createdAt: ago((i + 1) * 3600000 * 6),
      updatedAt: ago((i + 1) * 3600000 * 6),
    }));

    // 7. Comments
    this.comments = [
      {
        id: 'cmt-1',
        userId: 'user-reader-1',
        comicId: 'comic-1',
        chapterId: null,
        parentId: null,
        content: 'Tông môn trong Vân Sơn Kiếm Lộ thiết kế kiến trúc đậm nét Việt Nam, rất ấn tượng!',
        likesCount: 12,
        likedBy: new Set<string>(),
        isPinned: true,
        isSpoiler: false,
        createdAt: ago(3600000 * 10),
        updatedAt: ago(3600000 * 10),
        deletedAt: null,
      },
      {
        id: 'cmt-2',
        userId: 'user-author-1',
        comicId: 'comic-1',
        chapterId: null,
        parentId: 'cmt-1',
        content: 'Cảm ơn đạo hữu đã nhận ra tâm huyết của nhóm vẽ! Chương 4 sẽ còn nhiều bất ngờ hơn.',
        likesCount: 8,
        likedBy: new Set<string>(),
        isPinned: false,
        isSpoiler: false,
        createdAt: ago(3600000 * 8),
        updatedAt: ago(3600000 * 8),
        deletedAt: null,
      },
      {
        id: 'cmt-3',
        userId: 'user-reader-2',
        comicId: 'comic-1',
        chapterId: 'ch-1-1',
        parentId: null,
        content: 'Khung cảnh đèn lồng đầu chương đẹp xuất sắc luôn ✨',
        likesCount: 6,
        likedBy: new Set<string>(),
        isPinned: false,
        isSpoiler: false,
        createdAt: ago(3600000 * 6),
        updatedAt: ago(3600000 * 6),
        deletedAt: null,
      },
      {
        id: 'cmt-4',
        userId: 'user-reader-3',
        comicId: 'comic-3',
        chapterId: null,
        parentId: null,
        content: 'Đoạn cuối chương 2 nhân vật chính mở ấn ký nhìn ngầu thật sự (Spoiler: thực chất thanh kiếm đó thuộc về sư phụ).',
        likesCount: 4,
        likedBy: new Set<string>(),
        isPinned: false,
        isSpoiler: true,
        createdAt: ago(3600000 * 4),
        updatedAt: ago(3600000 * 4),
        deletedAt: null,
      },
    ];

    // 8. Bookmarks, History, Follows
    this.bookmarks = [
      { id: 'bm-1', userId: 'user-reader-1', comicId: 'comic-1', status: ReadingListStatus.READING, isFavorite: true, notifyUpdate: true, lastChapterId: 'ch-1-2', lastPage: 3, createdAt: ago(86400000 * 3), updatedAt: ago(3600000 * 2) },
      { id: 'bm-2', userId: 'user-reader-1', comicId: 'comic-2', status: ReadingListStatus.READING, isFavorite: true, notifyUpdate: true, lastChapterId: null, lastPage: null, createdAt: ago(86400000 * 2), updatedAt: ago(3600000 * 5) },
      { id: 'bm-3', userId: 'user-reader-1', comicId: 'comic-5', status: ReadingListStatus.COMPLETED, isFavorite: false, notifyUpdate: false, lastChapterId: null, lastPage: null, createdAt: ago(86400000 * 4), updatedAt: ago(86400000) },
      { id: 'bm-4', userId: 'user-admin', comicId: 'comic-1', status: ReadingListStatus.READING, isFavorite: true, notifyUpdate: true, lastChapterId: 'ch-1-1', lastPage: 6, createdAt: ago(86400000 * 2), updatedAt: ago(3600000 * 3) },
      { id: 'bm-5', userId: 'user-admin', comicId: 'comic-3', status: ReadingListStatus.PLAN_TO_READ, isFavorite: false, notifyUpdate: true, lastChapterId: null, lastPage: null, createdAt: ago(86400000), updatedAt: ago(3600000 * 6) },
    ];

    this.history = [
      { id: 'hist-1', userId: 'user-reader-1', comicId: 'comic-1', chapterId: 'ch-1-1', lastPage: 6, totalPages: 6, isCompleted: true, readingTimeSeconds: 185, readAt: ago(3600000 * 5) },
      { id: 'hist-2', userId: 'user-reader-1', comicId: 'comic-1', chapterId: 'ch-1-2', lastPage: 3, totalPages: 6, isCompleted: false, readingTimeSeconds: 90, readAt: ago(3600000 * 2) },
    ];

    this.follows = [
      { followerId: 'user-reader-1', followingId: 'user-author-1' },
      { followerId: 'user-reader-2', followingId: 'user-author-1' },
      { followerId: 'user-reader-1', followingId: 'user-author-2' },
    ];

    // 9. News
    const newsSeeds = [
      {
        id: 'news-1',
        authorId: 'user-admin',
        title: 'Ra mắt OWOC 2.0: Không gian đọc truyện Warm Editorial & Hệ thống Cảnh giới Tu Luyện mới',
        slug: 'ra-mat-owoc-2-khong-gian-doc-truyen-va-canh-gioi-tu-luyen',
        excerpt: 'Trải nghiệm giao diện Giấy Ấm & Đêm Mực dịu mắt hơn, trình đọc đa chế độ cùng hệ thống nhiệm vụ ngày và mở khóa chương VIP bằng Xu.',
        content: `## Chào mừng đến với OWOC 2.0\n\nSau thời gian tái cấu trúc toàn diện từ nền tảng dữ liệu đến trải nghiệm thị giác, **OWOC 2.0** chính thức ra mắt với triết lý thiết kế **Warm Editorial**.\n\n### Những nâng cấp nổi bật\n\n- **Bảng màu dịu mắt dài lâu**: Giấy ấm \`#FAF8F5\` kết hợp chế độ Đêm mực \`#111318\` cùng điểm nhấn Indigo và San hô ấm, giúp đọc hàng giờ không mỏi mắt.\n- **Trình đọc nâng cấp**: Hỗ trợ Cuộn dọc vô tận, Từng trang, Trang đôi, Tự động cuộn thông minh và bộ lọc ánh sáng ấm.\n- **Tàng Kinh Các & Tu Luyện**: 9 Cảnh giới từ Phàm Nhân đến Đại Thừa, chuỗi điểm danh 7 ngày và bảng nhiệm vụ ngày/tuần sinh động.\n- **Đồng hành cùng Tác giả Việt**: Doanh thu mở khóa chương VIP được chia sẻ trực tiếp 70% về ví tác giả.`,
        coverUrl: '/seed/news/news-1.webp',
        category: NewsCategory.FEATURED,
        tags: ['OWOC 2.0', 'Cập nhật', 'Tu Luyện'],
        isPinned: true,
        viewCount: 1420,
        likesCount: 48,
      },
      {
        id: 'news-2',
        authorId: 'user-author-1',
        title: 'Hậu trường sáng tác Vân Sơn Kiếm Lộ: Từ phác thảo chì đến thế giới cổ phong',
        slug: 'hau-truong-sang-tac-van-son-kiem-lo',
        excerpt: 'Chia sẻ từ Xưởng Vẽ Lam Sơn về quá trình nghiên cứu phục trang và kiến trúc đình chùa Việt Nam khi dựng bối cảnh.',
        content: `Khi bắt đầu dự án **Vân Sơn Kiếm Lộ**, đội ngũ muốn mỗi khung tranh không chỉ mang chất kiếm hiệp mà còn gợi nhắc vẻ trầm mặc của núi non Bắc Bộ.\n\nChúng tôi sử dụng bảng màu chàm trầm phối hợp ánh đèn lồng ấm để tạo chiều sâu không gian ngay từ chương đầu tiên.`,
        coverUrl: '/seed/news/news-2.webp',
        category: NewsCategory.COMMUNITY,
        tags: ['Hậu trường', 'Tác giả Việt'],
        isPinned: false,
        viewCount: 680,
        likesCount: 29,
      },
      {
        id: 'news-3',
        authorId: 'user-admin',
        title: 'Sự kiện Đua Top Đạo Lộ Mùa Thu: Săn Xu & Danh hiệu Đại Thừa',
        slug: 'su-kien-dua-top-dao-lo-mua-thu',
        excerpt: 'Hoàn thành nhiệm vụ đọc truyện và điểm danh liên tiếp 7 ngày để nhận gấp đôi Xu thưởng trong tuần lễ khai mở.',
        content: `Trong suốt sự kiện Mùa Thu, mọi độc giả hoàn thành chuỗi điểm danh 7 ngày sẽ nhận thêm gói **25 Xu Linh Thạch** và cơ hội thăng bậc trên Bảng Xếp Hạng Tàng Kinh Các.`,
        coverUrl: '/seed/news/news-3.webp',
        category: NewsCategory.EVENT,
        tags: ['Sự kiện', 'Đua Top'],
        isPinned: false,
        viewCount: 890,
        likesCount: 37,
      },
      {
        id: 'news-4',
        authorId: 'user-admin',
        title: 'Hướng dẫn dành cho Họa sĩ Indie: Tối ưu trang truyện khi tải lên Author Studio',
        slug: 'huong-dan-hoa-si-indie-toi-uu-trang-truyen',
        excerpt: 'Chuẩn kích thước chiều rộng 1280px, tự động chuyển đổi WebP siêu nhẹ và kéo thả sắp xếp thứ tự trang tức thì.',
        content: `Author Studio mới hỗ trợ kéo thả hàng loạt lên đến 100 trang ảnh mỗi lần tải lên. Hệ thống tự động tối ưu WebP giữ trọn độ sắc nét mà tải nhanh hơn gấp 3 lần.`,
        coverUrl: '/seed/news/news-4.webp',
        category: NewsCategory.UPDATE,
        tags: ['Author Studio', 'Hướng dẫn'],
        isPinned: false,
        viewCount: 510,
        likesCount: 21,
      },
      {
        id: 'news-5',
        authorId: 'user-author-2',
        title: 'Top 5 bộ truyện nhẹ nhàng chữa lành đáng đọc cuối tuần',
        slug: 'top-5-bo-truyen-chua-lanh-cuoi-tuan',
        excerpt: 'Từ Hoàng Hôn Trên Sân Thượng đến Tiệm Bánh Mây Nhỏ — những câu chuyện ấm áp xua tan mệt mỏi.',
        content: `Cuối tuần này hãy pha một tách trà ấm và ghé qua danh sách những tác phẩm Đời Thường đầy cảm xúc trên OWOC.`,
        coverUrl: '/seed/news/news-5.webp',
        category: NewsCategory.ANNOUNCEMENT,
        tags: ['Đề xuất', 'Chữa lành'],
        isPinned: false,
        viewCount: 730,
        likesCount: 31,
      },
    ];

    this.news = newsSeeds.map((n, i) => ({
      ...n,
      readTimeMinutes: 3,
      isPublished: true,
      approvalStatus: ApprovalStatus.APPROVED,
      rejectionReason: null,
      likedBy: new Set<string>(),
      publishedAt: ago(i * 86400000),
      createdAt: ago(i * 86400000),
      updatedAt: ago(i * 86400000),
      deletedAt: null,
    }));

    // 10. Notifications, Transactions, Reports
    this.notifications = [
      {
        id: 'notif-1',
        userId: 'user-admin',
        type: NotificationType.SYSTEM,
        title: 'Chào mừng trở lại OWOC 2.0!',
        content: 'Có 1 tác phẩm mới đang chờ kiểm duyệt trong Hàng đợi Studio.',
        actionUrl: '/studio/moderation',
        data: {},
        isRead: false,
        readAt: null,
        createdAt: ago(3600000),
      },
      {
        id: 'notif-2',
        userId: 'user-reader-1',
        type: NotificationType.NEW_CHAPTER,
        title: 'Vân Sơn Kiếm Lộ vừa cập nhật Chương 4!',
        content: 'Chương 4: Đại Hội Tông Môn đã sẵn sàng để mở khóa.',
        actionUrl: '/comics/van-son-kiem-lo',
        data: {},
        isRead: false,
        readAt: null,
        createdAt: ago(7200000),
      },
    ];

    this.transactions = [
      { id: 'tx-1', userId: 'user-reader-1', currency: 'COIN', amount: 30, source: 'welcome_bonus', sourceId: null, balanceAfter: 30, note: 'Quà tặng gia nhập OWOC', createdAt: ago(86400000 * 48) },
      { id: 'tx-1b', userId: 'user-reader-1', currency: 'COIN', amount: 100, source: 'wallet_deposit', sourceId: 'dep-seed-1', balanceAfter: 130, note: 'Nạp 100 Xu (100.000đ)', createdAt: ago(86400000 * 32) },
      { id: 'tx-1c', userId: 'user-reader-1', currency: 'COIN', amount: 5, source: 'deposit_bonus', sourceId: 'dep-seed-1', balanceAfter: 135, note: 'Thưởng nạp gói Gói Độc Giả', createdAt: ago(86400000 * 32) },
      { id: 'tx-1d', userId: 'user-reader-1', currency: 'COIN', amount: -25, source: 'unlock_chapter', sourceId: null, balanceAfter: 110, note: 'Mở khóa chương VIP kỳ trước', createdAt: ago(86400000 * 14) },
      { id: 'tx-2', userId: 'user-reader-1', currency: 'XP', amount: 15, source: 'daily_checkin', sourceId: null, balanceAfter: 5100, note: 'Điểm danh chuỗi 3 ngày', createdAt: ago(86400000) },
      { id: 'tx-3', userId: 'user-reader-1', currency: 'COIN', amount: 10, source: 'quest_claim', sourceId: 'quest-2', balanceAfter: 120, note: 'Hoàn thành nhiệm vụ Đọc 3 chương', createdAt: ago(43200000) },
      { id: 'tx-a1', userId: 'user-author-1', currency: 'COIN', amount: 540, source: 'author_revenue', sourceId: null, balanceAfter: 540, note: 'Tổng hợp doanh thu chương VIP tháng trước', createdAt: ago(86400000 * 35) },
      { id: 'tx-a2', userId: 'user-author-1', currency: 'COIN', amount: 400, source: 'author_revenue', sourceId: null, balanceAfter: 940, note: 'Doanh thu VIP từ Vân Sơn Kiếm Lộ', createdAt: ago(86400000 * 6) },
      { id: 'tx-a3', userId: 'user-author-1', currency: 'COIN', amount: -300, source: 'author_withdrawal', sourceId: 'wd-seed-2', balanceAfter: 640, note: 'Tạm giữ rút 300 Xu doanh thu (294.000đ)', createdAt: ago(86400000 * 1) },
    ];

    this.depositOrders = [
      {
        id: 'dep-seed-1',
        userId: 'user-reader-1',
        packageCode: 'pack_100',
        packageLabel: 'Gói Độc Giả',
        amountVnd: 100_000,
        baseCoins: 100,
        bonusCoins: 5,
        totalCoins: 105,
        paymentMethod: 'VIETQR',
        provider: 'SANDBOX',
        status: DepositOrderStatus.COMPLETED,
        providerRef: 'sbx_dep_seed01',
        createdAt: ago(86400000 * 32),
        completedAt: ago(86400000 * 32),
      },
    ];

    this.payoutAccounts = [
      {
        id: 'pa-seed-1',
        userId: 'user-author-1',
        method: PayoutMethod.BANK_TRANSFER,
        providerName: 'Vietcombank',
        accountNumber: '1029388492',
        accountNumberMasked: '•••••• 8492',
        accountHolder: 'NGUYEN MINH KHOI',
        isDefault: true,
        deletedAt: null,
        createdAt: ago(86400000 * 40),
      },
    ];

    this.withdrawals = [
      {
        id: 'wd-seed-2',
        userId: 'user-author-1',
        payoutAccountId: 'pa-seed-1',
        grossCoins: 300,
        feePercent: 2,
        feeCoins: 6,
        netCoins: 294,
        netVnd: 294_000,
        status: WithdrawalStatus.PENDING,
        reviewedBy: null,
        reviewNote: null,
        providerRef: null,
        createdAt: ago(86400000 * 1),
        processedAt: null,
      },
      {
        id: 'wd-seed-1',
        userId: 'user-author-1',
        payoutAccountId: 'pa-seed-1',
        grossCoins: 500,
        feePercent: 3,
        feeCoins: 15,
        netCoins: 485,
        netVnd: 485_000,
        status: WithdrawalStatus.COMPLETED,
        reviewedBy: 'user-admin',
        reviewNote: 'Đã chuyển khoản Vietcombank đợt tháng trước',
        providerRef: 'VCB-20261102-8812',
        createdAt: ago(86400000 * 28),
        processedAt: ago(86400000 * 26),
      },
    ];

    this.reports = [
      {
        id: 'rep-1',
        reporterId: 'user-reader-2',
        targetType: ReportTargetType.COMMENT,
        targetId: 'cmt-1',
        reason: ReportReason.OTHER,
        description: 'Báo cáo thử nghiệm để kiểm tra hàng đợi xử lý khiếu nại trong Admin Dashboard.',
        status: ReportStatus.PENDING,
        resolutionAction: null,
        resolvedBy: null,
        resolvedAt: null,
        resolutionNote: null,
        createdAt: ago(3600000 * 3),
      },
    ];
  }

  private recomputeGenreCounts() {
    for (const g of this.genres) {
      g.comicCount = this.comics.filter(
        (c) => !c.deletedAt && c.approvalStatus === ApprovalStatus.APPROVED && c.genreIds.includes(g.id),
      ).length;
    }
  }

  private getConfigValue(key: string, fallback: number): number {
    return this.configs.find((c) => c.key === key)?.value ?? fallback;
  }

  private toUserProfile(u: InternalUser): UserProfile {
    const { password: _p, bannedReason: _br, bannedUntil: _bu, ...rest } = u;
    const entitlements = this.getEffectiveEntitlements(u.id);
    return {
      ...rest,
      withdrawableCoins: u.withdrawableCoins ?? 0,
      escrowedCoins: u.escrowedCoins ?? 0,
      subscriptionTier: entitlements.tier,
      cultivation: getCultivationInfo(u.level, u.experience),
    };
  }

  private toPublicUser(u: InternalUser): PublicUser {
    return {
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      bannerUrl: u.bannerUrl,
      bannerPosition: u.bannerPosition,
      role: u.role,
      bio: u.bio,
      socialLinks: u.socialLinks,
      isVerified: u.isVerified,
      isTrusted: u.isTrusted,
      level: u.level,
      experience: u.experience,
      totalExperience: u.totalExperience,
      chaptersReadCount: u.chaptersReadCount,
      cultivation: getCultivationInfo(u.level, u.experience),
      createdAt: u.createdAt,
    };
  }

  private findUser(userId?: string | null): InternalUser | null {
    if (!userId) return null;
    return this.users.find((u) => u.id === userId) || null;
  }

  resolveUserFromToken(token?: string | null): InternalUser | null {
    if (!token) return null;
    const clean = token.replace(/^Bearer\s+/i, '').trim();
    if (!clean || this.revokedTokens.has(clean)) return null;
    const verifiedUid = verifySignedToken(clean, 'mock', ACCESS_TOKEN_TTL_MS);
    if (!verifiedUid) return null;
    return this.findUser(verifiedUid);
  }

  private requireUser(token?: string | null): InternalUser {
    const u = this.resolveUserFromToken(token);
    if (!u) throw new StoreError(401, 'Vui lòng đăng nhập để tiếp tục', 'UNAUTHORIZED');
    if (u.isBanned) throw new StoreError(403, 'Tài khoản của bạn đang bị khóa', 'FORBIDDEN');
    return u;
  }

  private requireAdmin(token?: string | null): InternalUser {
    const u = this.requireUser(token);
    if (u.role !== UserRole.ADMIN) {
      throw new StoreError(403, 'Chỉ quản trị viên mới có quyền thực hiện thao tác này', 'FORBIDDEN');
    }
    return u;
  }

  private requireStaff(token?: string | null): InternalUser {
    const u = this.requireUser(token);
    if (u.role !== UserRole.ADMIN && u.role !== UserRole.MODERATOR) {
      throw new StoreError(403, 'Chỉ kiểm duyệt viên hoặc quản trị viên mới có quyền truy cập', 'FORBIDDEN');
    }
    return u;
  }

  private requireAuthorOrAdmin(token?: string | null): InternalUser {
    const u = this.requireUser(token);
    if (u.role !== UserRole.AUTHOR && u.role !== UserRole.ADMIN && u.role !== UserRole.MODERATOR) {
      throw new StoreError(403, 'Chỉ tác giả hoặc quản trị viên mới có quyền thực hiện thao tác này', 'FORBIDDEN');
    }
    return u;
  }

  private assertComicOwnerOrAdmin(user: InternalUser, comic: InternalComic) {
    if (comic.authorId !== user.id && user.role !== UserRole.ADMIN) {
      throw new StoreError(403, 'Bạn không có quyền chỉnh sửa truyện này', 'FORBIDDEN');
    }
  }

  private issueTokens(userId: string) {
    const now = Date.now();
    const accessPayload = `mock_${userId}_${now}_${crypto.randomBytes(12).toString('hex')}`;
    const refreshPayload = `rt_${userId}_${now}_${crypto.randomBytes(12).toString('hex')}`;
    const accessToken = `${accessPayload}.${signPayload(accessPayload)}`;
    const refreshToken = `${refreshPayload}.${signPayload(refreshPayload)}`;
    this.tokens.set(accessToken, userId);
    this.refreshTokens.set(refreshToken, userId);
    return { accessToken, refreshToken, expiresIn: 3600 };
  }

  // ═══════════════════ AUTH ═══════════════════

  login(identifier: string, password: string) {
    const clean = (identifier || '').trim().toLowerCase();
    const user = this.users.find(
      (u) => u.email.toLowerCase() === clean || u.username.toLowerCase() === clean,
    );
    if (!user || user.password !== password) {
      throw new StoreError(401, 'Email/tên đăng nhập hoặc mật khẩu không đúng', 'INVALID_CREDENTIALS');
    }
    if (user.isBanned) {
      throw new StoreError(403, 'Tài khoản này đã bị khóa', 'ACCOUNT_BANNED');
    }
    const tokens = this.issueTokens(user.id);
    return {
      user: this.toUserProfile(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
    };
  }

  register(body: { email: string; username: string; displayName: string; password: string }) {
    const email = (body.email || '').trim().toLowerCase();
    const username = (body.username || '').trim().toLowerCase();
    const displayName = (body.displayName || '').trim();
    const password = body.password || '';

    if (!email || !email.includes('@')) throw new StoreError(400, 'Email không hợp lệ');
    if (!/^[a-z0-9_]{3,30}$/i.test(username)) {
      throw new StoreError(400, 'Tên đăng nhập chỉ gồm 3-30 ký tự chữ, số và dấu _');
    }
    if (displayName.length < 2) throw new StoreError(400, 'Tên hiển thị tối thiểu 2 ký tự');
    if (password.length < 8) throw new StoreError(400, 'Mật khẩu tối thiểu 8 ký tự');

    if (this.users.some((u) => u.email.toLowerCase() === email)) {
      throw new StoreError(409, 'Email này đã được đăng ký', 'CONFLICT');
    }
    if (this.users.some((u) => u.username.toLowerCase() === username)) {
      throw new StoreError(409, 'Tên đăng nhập này đã tồn tại', 'CONFLICT');
    }

    const welcomeCoins = this.getConfigValue('coin_welcome', 30);
    const nowIso = new Date().toISOString();
    const newUser: InternalUser = {
      id: this.nextId('user'),
      email,
      username,
      password,
      displayName,
      avatarUrl: null,
      bannerUrl: null,
      bannerPosition: 50,
      role: UserRole.READER,
      bio: null,
      socialLinks: {},
      isVerified: false,
      isTrusted: false,
      isBanned: false,
      coins: welcomeCoins,
      experience: 0,
      totalExperience: 0,
      level: 1,
      loginStreak: 0,
      longestStreak: 0,
      lastStreakDate: null,
      chaptersReadCount: 0,
      preferences: {},
      createdAt: nowIso,
    };
    this.users.push(newUser);
    this.transactions.unshift({
      id: this.nextId('tx'),
      userId: newUser.id,
      currency: 'COIN',
      amount: welcomeCoins,
      source: 'welcome_bonus',
      sourceId: null,
      balanceAfter: welcomeCoins,
      note: 'Quà tặng tân thủ gia nhập OWOC',
      createdAt: nowIso,
    });
    const tokens = this.issueTokens(newUser.id);
    return {
      user: this.toUserProfile(newUser),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
    };
  }

  refresh(refreshCookie?: string | null) {
    if (!refreshCookie) throw new StoreError(401, 'Chưa đăng nhập', 'NO_REFRESH_TOKEN');
    if (this.revokedTokens.has(refreshCookie)) {
      throw new StoreError(401, 'Phiên đăng nhập đã hết hạn', 'INVALID_REFRESH');
    }
    const uid = verifySignedToken(refreshCookie, 'rt', REFRESH_TOKEN_TTL_MS);
    const user = this.findUser(uid);
    if (!user || user.isBanned) throw new StoreError(401, 'Phiên đăng nhập hết hạn', 'INVALID_REFRESH');
    // Rotate refresh token so old cookie cannot be replayed
    this.refreshTokens.delete(refreshCookie);
    this.revokedTokens.add(refreshCookie);
    const tokens = this.issueTokens(user.id);
    return {
      user: this.toUserProfile(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
    };
  }

  logout(token?: string | null, refreshCookie?: string | null) {
    if (token) {
      const clean = token.replace(/^Bearer\s+/i, '').trim();
      this.tokens.delete(clean);
      this.revokedTokens.add(clean);
    }
    if (refreshCookie) {
      this.refreshTokens.delete(refreshCookie);
      this.revokedTokens.add(refreshCookie);
    }
    return { loggedOut: true };
  }

  changePassword(
    token: string | null | undefined,
    body: { currentPassword?: string; newPassword: string },
  ) {
    const user = this.requireUser(token);
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 8) {
      throw new StoreError(400, 'Mật khẩu mới tối thiểu 8 ký tự');
    }
    if (user.password && body.currentPassword !== user.password) {
      throw new StoreError(400, 'Mật khẩu hiện tại không chính xác');
    }
    user.password = newPassword;
    for (const [rt, uid] of this.refreshTokens.entries()) {
      if (uid === user.id) {
        this.refreshTokens.delete(rt);
        this.revokedTokens.add(rt);
      }
    }
    return { changed: true };
  }

  getMe(token?: string | null): UserProfile {
    return this.toUserProfile(this.requireUser(token));
  }

  // ═══════════════════ HELPERS: COMICS / CHAPTERS ═══════════════════

  private getComicRatingStats(comicId: string): { avgRating: number; totalRatings: number; breakdown: RatingBreakdown } {
    const list = this.ratings.filter((r) => r.comicId === comicId);
    const breakdown: RatingBreakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const r of list) {
      sum += r.score;
      const k = Math.min(5, Math.max(1, r.score)) as 1 | 2 | 3 | 4 | 5;
      breakdown[k] += 1;
    }
    return {
      avgRating: list.length ? Number((sum / list.length).toFixed(2)) : 0,
      totalRatings: list.length,
      breakdown,
    };
  }

  private toComicSummary(c: InternalComic): ComicSummary {
    const author = this.findUser(c.authorId) || this.users[0];
    const approvedChapters = this.chapters
      .filter((ch) => ch.comicId === c.id && !ch.deletedAt && ch.approvalStatus === ApprovalStatus.APPROVED)
      .sort((a, b) => b.number - a.number);
    const rStats = this.getComicRatingStats(c.id);
    const totalBookmarks = this.bookmarks.filter((b) => b.comicId === c.id).length;
    const totalComments = this.comments.filter((cm) => cm.comicId === c.id && !cm.deletedAt).length;

    return {
      id: c.id,
      title: c.title,
      slug: c.slug,
      alternativeTitles: c.alternativeTitles,
      description: c.description,
      coverUrl: c.coverUrl,
      bannerUrl: c.bannerUrl,
      bannerPosition: c.bannerPosition,
      type: c.type,
      status: c.status,
      approvalStatus: c.approvalStatus,
      rejectionReason: c.rejectionReason,
      contentRating: c.contentRating,
      originalLanguage: c.originalLanguage,
      releaseYear: c.releaseYear,
      tags: c.tags,
      isFeatured: c.isFeatured,
      author: {
        id: author.id,
        username: author.username,
        displayName: author.displayName,
        avatarUrl: author.avatarUrl,
        level: author.level,
        isVerified: author.isVerified,
        isTrusted: author.isTrusted,
      },
      genres: c.genreIds
        .map((gid) => this.genres.find((g) => g.id === gid))
        .filter((g): g is GenreItem => Boolean(g))
        .map(({ id, name, slug, icon, color }) => ({ id, name, slug, icon, color })),
      stats: {
        totalViews: c.totalViews,
        dailyViews: c.dailyViews,
        weeklyViews: c.weeklyViews,
        monthlyViews: c.monthlyViews,
        avgRating: rStats.avgRating,
        totalRatings: rStats.totalRatings,
        totalBookmarks,
        totalChapters: approvedChapters.length,
        totalComments,
      },
      latestChapters: approvedChapters.slice(0, 2).map((ch) => ({
        id: ch.id,
        number: ch.number,
        title: ch.title,
        isPremium: ch.isPremium,
        priceCoins: ch.priceCoins,
        publishedAt: ch.publishedAt,
      })),
      publishedAt: c.publishedAt,
      lastChapterAt: c.lastChapterAt,
    };
  }

  private toChapterSummary(ch: InternalChapter, viewer?: InternalUser | null): ChapterSummary {
    const comic = this.comics.find((c) => c.id === ch.comicId);
    const isPrivileged =
      viewer &&
      (viewer.id === comic?.authorId || viewer.role === UserRole.ADMIN || viewer.role === UserRole.MODERATOR);
    const isUnlocked =
      !ch.isPremium ||
      ch.priceCoins <= 0 ||
      Boolean(isPrivileged) ||
      Boolean(viewer && this.unlocks.some((u) => u.userId === viewer.id && u.chapterId === ch.id));
    const isRead = Boolean(viewer && this.history.some((h) => h.userId === viewer.id && h.chapterId === ch.id));
    return {
      id: ch.id,
      comicId: ch.comicId,
      number: ch.number,
      title: ch.title,
      totalPages: ch.pages.length,
      isPremium: ch.isPremium,
      priceCoins: ch.priceCoins,
      views: ch.views,
      approvalStatus: ch.approvalStatus,
      rejectionReason: ch.rejectionReason,
      scheduledAt: ch.scheduledAt,
      publishedAt: ch.publishedAt,
      createdAt: ch.createdAt,
      isUnlocked,
      isRead,
    };
  }

  // ═══════════════════ PUBLIC COMICS ═══════════════════

  getGenres(includeInactive = false): GenreItem[] {
    return this.genres
      .filter((g) => includeInactive || g.isActive)
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }

  getHomepage(limit = 12) {
    const approved = this.comics.filter((c) => !c.deletedAt && c.approvalStatus === ApprovalStatus.APPROVED);
    const summaries = approved.map((c) => this.toComicSummary(c));
    return {
      featured: summaries.filter((c) => c.isFeatured).slice(0, 5),
      trending: [...summaries].sort((a, b) => b.stats.weeklyViews - a.stats.weeklyViews).slice(0, limit),
      latest: [...summaries]
        .sort((a, b) => new Date(b.lastChapterAt || 0).getTime() - new Date(a.lastChapterAt || 0).getTime())
        .slice(0, limit),
      topRated: [...summaries].sort((a, b) => b.stats.avgRating - a.stats.avgRating).slice(0, limit),
    };
  }

  listComics(query: URLSearchParams) {
    let items = this.comics
      .filter((c) => !c.deletedAt && c.approvalStatus === ApprovalStatus.APPROVED)
      .map((c) => this.toComicSummary(c));

    const search = (query.get('search') || '').trim();
    if (search) {
      const norm = normalizeSearchText(search);
      items = items.filter((c) => {
        const raw = this.comics.find((x) => x.id === c.id);
        const hay = `${raw?.searchText || ''} ${normalizeSearchText(c.author.displayName)}`;
        return hay.includes(norm);
      });
    }

    const incGenres = (query.get('genres') || query.get('genre') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (incGenres.length > 0) {
      items = items.filter((c) => incGenres.every((slug) => c.genres.some((g) => g.slug === slug)));
    }

    const excGenres = (query.get('excludeGenres') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (excGenres.length > 0) {
      items = items.filter((c) => !excGenres.some((slug) => c.genres.some((g) => g.slug === slug)));
    }

    const type = query.get('type');
    if (type) items = items.filter((c) => c.type === type);

    const status = query.get('status');
    if (status) items = items.filter((c) => c.status === status);

    const contentRating = query.get('contentRating');
    if (contentRating) items = items.filter((c) => c.contentRating === contentRating);

    const sort = query.get('sort') || 'updated';
    items.sort((a, b) => {
      switch (sort) {
        case 'popular':
          return b.stats.totalViews - a.stats.totalViews;
        case 'weekly':
          return b.stats.weeklyViews - a.stats.weeklyViews;
        case 'rating':
          return b.stats.avgRating - a.stats.avgRating || b.stats.totalRatings - a.stats.totalRatings;
        case 'bookmarks':
          return b.stats.totalBookmarks - a.stats.totalBookmarks;
        case 'newest':
          return new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime();
        default:
          return new Date(b.lastChapterAt || 0).getTime() - new Date(a.lastChapterAt || 0).getTime();
      }
    });

    return paginate(items, Number(query.get('page')) || 1, Number(query.get('limit')) || 24);
  }

  searchComics(q: string): ComicSummary[] {
    const norm = normalizeSearchText(q);
    if (!norm) return [];
    return this.comics
      .filter((c) => !c.deletedAt && c.approvalStatus === ApprovalStatus.APPROVED)
      .filter((c) => {
        const author = this.findUser(c.authorId);
        return (
          c.searchText.includes(norm) ||
          normalizeSearchText(author?.displayName || '').includes(norm)
        );
      })
      .map((c) => this.toComicSummary(c))
      .slice(0, 12);
  }

  getRankings(query: URLSearchParams) {
    const period = query.get('period') || 'week';
    const metric = query.get('metric') || 'views';
    const type = query.get('type') || '';
    const limit = Math.min(50, Math.max(1, Number(query.get('limit')) || 20));

    const list = this.comics
      .filter((c) => !c.deletedAt && c.approvalStatus === ApprovalStatus.APPROVED)
      .filter((c) => !type || c.type === type)
      .map((c) => this.toComicSummary(c));

    list.sort((a, b) => {
      if (metric === 'rating') return b.stats.avgRating - a.stats.avgRating || b.stats.totalViews - a.stats.totalViews;
      if (metric === 'bookmarks') return b.stats.totalBookmarks - a.stats.totalBookmarks || b.stats.totalViews - a.stats.totalViews;
      if (metric === 'newest') return new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime();
      if (period === 'day') return b.stats.dailyViews - a.stats.dailyViews;
      if (period === 'month') return b.stats.monthlyViews - a.stats.monthlyViews;
      if (period === 'all') return b.stats.totalViews - a.stats.totalViews;
      return b.stats.weeklyViews - a.stats.weeklyViews;
    });

    return list.slice(0, limit).map((c, idx) => ({ ...c, rank: idx + 1 }));
  }

  getRecommendations(query: URLSearchParams) {
    const comicId = query.get('comicId');
    const limit = Math.min(12, Math.max(1, Number(query.get('limit')) || 5));
    const current = comicId ? this.comics.find((c) => c.id === comicId) : null;
    const candidates = this.comics
      .filter((c) => !c.deletedAt && c.approvalStatus === ApprovalStatus.APPROVED && c.id !== comicId)
      .map((c) => {
        const overlap = current ? c.genreIds.filter((g) => current.genreIds.includes(g)).length : 0;
        return { comic: this.toComicSummary(c), score: overlap * 10 + c.weeklyViews / 10000 };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.comic);

    return {
      data: candidates,
      reason: current ? 'Cùng thể loại & phong cách' : 'Có thể bạn sẽ thích',
    };
  }

  getComicDetail(slugOrId: string, token?: string | null, byId = false): ComicDetail {
    const viewer = this.resolveUserFromToken(token);
    const comic = this.comics.find((c) => !c.deletedAt && (byId ? c.id === slugOrId : c.slug === slugOrId));
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện', 'NOT_FOUND');

    const summary = this.toComicSummary(comic);
    const rStats = this.getComicRatingStats(comic.id);
    const chapters = this.chapters
      .filter((ch) => ch.comicId === comic.id && !ch.deletedAt && (byId || ch.approvalStatus === ApprovalStatus.APPROVED))
      .sort((a, b) => a.number - b.number)
      .map((ch) => this.toChapterSummary(ch, viewer));

    let userState: ComicDetail['userState'] = undefined;
    if (viewer) {
      const bm = this.bookmarks.find((b) => b.userId === viewer.id && b.comicId === comic.id);
      const myRating = this.ratings.find((r) => r.userId === viewer.id && r.comicId === comic.id);
      const isFollowingAuthor = this.follows.some(
        (f) => f.followerId === viewer.id && f.followingId === comic.authorId,
      );
      userState = {
        isBookmarked: Boolean(bm),
        readingStatus: bm?.status ?? null,
        isFavorite: bm?.isFavorite ?? false,
        notifyUpdate: bm?.notifyUpdate ?? true,
        lastChapterId: bm?.lastChapterId ?? null,
        lastPage: bm?.lastPage ?? null,
        unlockedChapterIds: this.unlocks.filter((u) => u.userId === viewer.id).map((u) => u.chapterId),
        readChapterIds: this.history
          .filter((h) => h.userId === viewer.id && h.comicId === comic.id)
          .map((h) => h.chapterId),
        myRating: myRating ? { id: myRating.id, score: myRating.score, review: myRating.review } : null,
        isFollowingAuthor,
      };
    }

    return {
      ...summary,
      artistName: comic.artistName,
      originalAuthor: comic.originalAuthor,
      chapters,
      ratingBreakdown: rStats.breakdown,
      userState,
    };
  }

  // ═══════════════════ CHAPTERS & READER ═══════════════════

  getComicChapters(comicId: string, token?: string | null, manage = false): ChapterSummary[] {
    const viewer = this.resolveUserFromToken(token);
    return this.chapters
      .filter((ch) => ch.comicId === comicId && !ch.deletedAt && (manage || ch.approvalStatus === ApprovalStatus.APPROVED))
      .sort((a, b) => a.number - b.number)
      .map((ch) => this.toChapterSummary(ch, viewer));
  }

  getChapterDetail(chapterId: string, token?: string | null, manage = false): ChapterDetail {
    const viewer = this.resolveUserFromToken(token);
    const ch = this.chapters.find((x) => x.id === chapterId && !x.deletedAt);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương truyện', 'NOT_FOUND');
    const comic = this.comics.find((c) => c.id === ch.comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện', 'NOT_FOUND');
    const author = this.findUser(comic.authorId) || this.users[0];

    const isPrivileged =
      manage ||
      (viewer &&
        (viewer.id === comic.authorId || viewer.role === UserRole.ADMIN || viewer.role === UserRole.MODERATOR));
    const hasUnlocked =
      !ch.isPremium ||
      ch.priceCoins <= 0 ||
      Boolean(isPrivileged) ||
      Boolean(viewer && this.unlocks.some((u) => u.userId === viewer.id && u.chapterId === ch.id));
    const isLocked = !hasUnlocked;

    if (!manage && !isLocked) {
      ch.views += 1;
      comic.totalViews += 1;
      comic.dailyViews += 1;
      comic.weeklyViews += 1;
      comic.monthlyViews += 1;
    }

    const siblings = this.chapters
      .filter((x) => x.comicId === comic.id && !x.deletedAt && (manage || x.approvalStatus === ApprovalStatus.APPROVED))
      .sort((a, b) => a.number - b.number);
    const idx = siblings.findIndex((x) => x.id === ch.id);
    const toNav = (target?: InternalChapter) => {
      if (!target) return null;
      const unlocked =
        !target.isPremium ||
        target.priceCoins <= 0 ||
        Boolean(isPrivileged) ||
        Boolean(viewer && this.unlocks.some((u) => u.userId === viewer.id && u.chapterId === target.id));
      return {
        id: target.id,
        number: target.number,
        title: target.title,
        isPremium: target.isPremium,
        priceCoins: target.priceCoins,
        isUnlocked: unlocked,
      };
    };

    return {
      id: ch.id,
      comicId: ch.comicId,
      number: ch.number,
      title: ch.title,
      totalPages: ch.pages.length,
      isPremium: ch.isPremium,
      priceCoins: ch.priceCoins,
      views: ch.views,
      approvalStatus: ch.approvalStatus,
      publishedAt: ch.publishedAt,
      isLocked,
      comic: {
        id: comic.id,
        title: comic.title,
        slug: comic.slug,
        coverUrl: comic.coverUrl,
        type: comic.type,
        authorId: comic.authorId,
        author: {
          id: author.id,
          username: author.username,
          displayName: author.displayName,
          avatarUrl: author.avatarUrl,
        },
      },
      pages: isLocked ? [] : [...ch.pages].sort((a, b) => a.pageNumber - b.pageNumber),
      navigation: {
        prev: idx > 0 ? toNav(siblings[idx - 1]) : null,
        next: idx >= 0 && idx < siblings.length - 1 ? toNav(siblings[idx + 1]) : null,
      },
    };
  }

  unlockChapter(chapterId: string, token?: string | null, options?: { useFreePass?: boolean }) {
    const user = this.requireUser(token);
    const ch = this.chapters.find((x) => x.id === chapterId && !x.deletedAt);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương', 'NOT_FOUND');
    const comic = this.comics.find((c) => c.id === ch.comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện', 'NOT_FOUND');

    const now = new Date();
    const isScheduledFuture = Boolean(ch.scheduledAt && new Date(ch.scheduledAt) > now);
    if (
      comic.status === ComicStatus.DRAFT ||
      ch.approvalStatus !== ApprovalStatus.APPROVED ||
      comic.approvalStatus !== ApprovalStatus.APPROVED ||
      isScheduledFuture
    ) {
      throw new StoreError(404, 'Chương truyện chưa được xuất bản', 'NOT_FOUND');
    }

    if (!ch.isPremium || ch.priceCoins <= 0 || comic.authorId === user.id) {
      return { unlocked: true, coinsSpent: 0, alreadyUnlocked: true };
    }
    if (this.unlocks.some((u) => u.userId === user.id && u.chapterId === ch.id)) {
      return { unlocked: true, coinsSpent: 0, alreadyUnlocked: true };
    }

    const buyerEntitlements = this.getEffectiveEntitlements(user.id);
    const authorEntitlements = this.getEffectiveEntitlements(comic.authorId);
    const buyerSub = this.getActiveSubscriptionRecord(user.id);

    const quote = calculateDiscountedChapterUnlock({
      basePriceCoins: ch.priceCoins,
      buyerEntitlements,
      authorEntitlements,
      defaultAuthorRevenuePercent: this.getConfigValue('author_revenue_percent', 70),
      useFreePass: options?.useFreePass,
      freeVipPassesRemaining: buyerSub?.freeVipPassesRemaining ?? 0,
    });

    if (!quote.usedFreePass && (!Number.isSafeInteger(quote.buyerCoinsToPay) || quote.buyerCoinsToPay <= 0)) {
      return { unlocked: true, coinsSpent: 0, alreadyUnlocked: true };
    }
    if (!quote.usedFreePass && user.coins < quote.buyerCoinsToPay) {
      throw new StoreError(
        400,
        `Số dư Xu không đủ (cần ${quote.buyerCoinsToPay} Xu, hiện có ${user.coins} Xu)`,
        'INSUFFICIENT_COINS',
      );
    }

    const nowIso = now.toISOString();
    const unlockId = this.nextId('unlock');
    if (quote.usedFreePass && buyerSub) {
      buyerSub.freeVipPassesRemaining = Math.max(0, buyerSub.freeVipPassesRemaining - 1);
    } else {
      user.coins -= quote.buyerCoinsToPay;
    }

    this.unlocks.unshift({
      id: unlockId,
      userId: user.id,
      chapterId: ch.id,
      coinsSpent: quote.buyerCoinsToPay,
      createdAt: nowIso,
    });
    if (quote.buyerCoinsToPay > 0) {
      this.transactions.unshift({
        id: this.nextId('tx'),
        userId: user.id,
        currency: 'COIN',
        amount: -quote.buyerCoinsToPay,
        source: 'unlock_chapter',
        sourceId: ch.id,
        balanceAfter: user.coins,
        note:
          quote.discountPercentApplied > 0
            ? `Mở khóa ${comic.title} — Chương ${ch.number} (Giảm ${quote.discountPercentApplied}%)`
            : `Mở khóa ${comic.title} — Chương ${ch.number}`,
        createdAt: nowIso,
      });
    }

    const author = this.findUser(comic.authorId);
    if (author && author.id !== user.id && quote.authorShareCoins > 0) {
      const currentEarned = author.withdrawableCoins ?? 0;
      const { nextBalance, appliedDelta } = clampSafeBalance(
        currentEarned,
        quote.authorShareCoins,
        MAX_SAFE_COIN_BALANCE,
      );
      if (appliedDelta > 0) {
        author.withdrawableCoins = nextBalance;
        this.transactions.unshift({
          id: this.nextId('tx'),
          userId: author.id,
          currency: 'COIN',
          amount: appliedDelta,
          source: 'author_revenue',
          sourceId: unlockId,
          balanceAfter: nextBalance,
          note: `Doanh thu VIP từ ${comic.title} — Chương ${ch.number} (${quote.authorRevenuePercentApplied}%)`,
          createdAt: nowIso,
        });
      }
    }

    return {
      unlocked: true,
      coinsSpent: quote.buyerCoinsToPay,
      discountPercentApplied: quote.discountPercentApplied,
      usedFreePass: quote.usedFreePass,
      remainingCoins: user.coins,
    };
  }

  getPurchases(token: string | null | undefined, query: URLSearchParams): PurchaseHistoryResponse {
    const user = this.requireUser(token);
    const search = normalizeSearchText(query.get('search') || '');

    const allUserUnlocks = this.unlocks
      .filter((u) => u.userId === user.id)
      .map((u): ChapterPurchaseItem | null => {
        const ch = this.chapters.find((c) => c.id === u.chapterId);
        if (!ch) return null;
        const comic = this.comics.find((c) => c.id === ch.comicId);
        if (!comic) return null;
        const author = this.findUser(comic.authorId) || this.users[0];
        return {
          id: u.id,
          chapterId: u.chapterId,
          coinsSpent: u.coinsSpent,
          createdAt: u.createdAt,
          chapter: {
            id: ch.id,
            number: ch.number,
            title: ch.title,
            totalPages: ch.pages.length,
            priceCoins: ch.priceCoins,
            comic: {
              id: comic.id,
              title: comic.title,
              slug: comic.slug,
              coverUrl: comic.coverUrl,
              author: { id: author.id, username: author.username, displayName: author.displayName },
            },
          },
        };
      })
      .filter((x): x is ChapterPurchaseItem => Boolean(x));

    const filtered = search
      ? allUserUnlocks.filter((p) =>
          normalizeSearchText(`${p.chapter.comic.title} ${p.chapter.title || ''}`).includes(search),
        )
      : allUserUnlocks;

    const paged = paginate(filtered, Number(query.get('page')) || 1, Number(query.get('limit')) || 15);
    return {
      items: paged.data,
      summary: {
        currentCoins: user.coins,
        totalUnlockedChapters: allUserUnlocks.length,
        totalCoinsSpent: allUserUnlocks.reduce((s, p) => s + p.coinsSpent, 0),
        uniqueComicsCount: new Set(allUserUnlocks.map((p) => p.chapter.comic.id)).size,
      },
      meta: paged.meta,
    };
  }

  // ═══════════════════ GAMIFICATION ═══════════════════

  private getQuestPeriodKey(type: QuestType, now = new Date()): string {
    const { dailyPeriodKey, weeklyPeriodKey } = getVnPeriodKeys(now);
    if (type === QuestType.DAILY) return dailyPeriodKey;
    if (type === QuestType.WEEKLY) return weeklyPeriodKey;
    return 'lifetime';
  }

  private awardXpAndCoins(
    user: InternalUser,
    xp: number,
    coins: number,
    source: string,
    note: string,
    sourceId: string | null = null,
    idempotencyKey?: string,
  ): boolean {
    if (idempotencyKey && this.rewardIdempotencyKeys.has(idempotencyKey)) {
      return false;
    }

    const rawXp = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
    const entitlements = this.getEffectiveEntitlements(user.id);
    const safeXp = rawXp > 0 ? applyXpMultiplier(rawXp, entitlements.reader.xpMultiplier) : 0;
    const safeCoins = Number.isFinite(coins) ? Math.max(0, Math.floor(coins)) : 0;
    if (safeXp <= 0 && safeCoins <= 0) return false;

    const nowIso = new Date().toISOString();
    const oldLevel = user.level;
    const progression = calculateLevelProgression({
      level: user.level,
      experience: user.experience,
      totalExperience: user.totalExperience,
      xpDelta: safeXp,
      coinLevelUp: this.getConfigValue('coin_level_up', 15),
    });

    const primaryCoinStep = clampSafeBalance(user.coins, safeCoins, MAX_SAFE_COIN_BALANCE);
    const levelCoinStep = clampSafeBalance(
      primaryCoinStep.nextBalance,
      progression.levelUpCoins,
      MAX_SAFE_COIN_BALANCE,
    );

    user.level = progression.level;
    user.experience = progression.experience;
    user.totalExperience = progression.totalExperience;
    user.coins = levelCoinStep.nextBalance;

    if (idempotencyKey) {
      this.rewardIdempotencyKeys.add(idempotencyKey);
    }

    // Log in exact chronological order (XP -> primary COIN -> level_up COIN)
    // Because this.transactions is newest-first (unshift), earlier entries go in first
    if (progression.appliedXpDelta > 0) {
      this.transactions.unshift({
        id: this.nextId('tx'),
        userId: user.id,
        currency: 'XP',
        amount: progression.appliedXpDelta,
        source,
        sourceId,
        balanceAfter: progression.totalExperience,
        note,
        createdAt: nowIso,
      });
    }

    if (primaryCoinStep.appliedDelta > 0) {
      this.transactions.unshift({
        id: this.nextId('tx'),
        userId: user.id,
        currency: 'COIN',
        amount: primaryCoinStep.appliedDelta,
        source,
        sourceId,
        balanceAfter: primaryCoinStep.nextBalance,
        note,
        createdAt: nowIso,
      });
    }

    if (levelCoinStep.appliedDelta > 0) {
      this.transactions.unshift({
        id: this.nextId('tx'),
        userId: user.id,
        currency: 'COIN',
        amount: levelCoinStep.appliedDelta,
        source: 'level_up',
        sourceId: String(progression.level),
        balanceAfter: levelCoinStep.nextBalance,
        note: `Thăng cấp tu vi ${oldLevel} → ${progression.level}`,
        createdAt: nowIso,
      });
    }

    if (progression.level > oldLevel) {
      this.bumpQuestProgress(user, QuestAction.REACH_LEVEL, 0);
    }

    return true;
  }

  private awardOnceWithDailyCap(
    user: InternalUser,
    source: DailyCappedSource,
    targetId: string,
    xp: number,
    coins: number,
    note: string,
    questAction?: QuestAction,
  ): boolean {
    const idempotencyKey = `${source}:${user.id}:${targetId}`;
    if (this.rewardIdempotencyKeys.has(idempotencyKey)) {
      return false;
    }

    const { vnDayStartUtc } = getVnPeriodKeys();
    const vnStartMs = vnDayStartUtc.getTime();
    const todayCount = this.transactions.filter(
      (t) =>
        t.userId === user.id &&
        t.source === source &&
        t.currency === 'XP' &&
        new Date(t.createdAt).getTime() >= vnStartMs,
    ).length;
    if (todayCount >= DAILY_REWARD_CAPS[source]) {
      return false;
    }

    const awarded = this.awardXpAndCoins(user, xp, coins, source, note, targetId, idempotencyKey);
    if (awarded && questAction) {
      this.bumpQuestProgress(user, questAction, 1);
    }
    return awarded;
  }

  private bumpQuestProgress(user: InternalUser, action: QuestAction, delta = 1) {
    const now = new Date();
    for (const q of this.quests) {
      if (q.action !== action) continue;
      const periodKey = this.getQuestPeriodKey(q.type, now);
      let prog = this.questProgress.find(
        (p) => p.userId === user.id && p.questId === q.id && p.periodKey === periodKey,
      );
      if (!prog) {
        prog = { userId: user.id, questId: q.id, periodKey, progress: 0, isCompleted: false, claimedAt: null };
        this.questProgress.push(prog);
      }
      if (prog.claimedAt) continue;
      if (q.action === QuestAction.REACH_LEVEL) {
        prog.progress = Math.max(prog.progress, Math.min(q.targetCount, user.level));
      } else if (delta > 0) {
        prog.progress = Math.min(q.targetCount, prog.progress + delta);
      }
      if (prog.progress >= q.targetCount) prog.isCompleted = true;
    }
  }

  private buildQuestsForUser(user?: InternalUser | null): QuestItem[] {
    const now = new Date();
    return this.quests.map((q) => {
      const periodKey = this.getQuestPeriodKey(q.type, now);
      const prog = user
        ? this.questProgress.find(
            (p) => p.userId === user.id && p.questId === q.id && p.periodKey === periodKey,
          )
        : null;
      const progress =
        q.action === QuestAction.REACH_LEVEL && user
          ? Math.min(q.targetCount, user.level)
          : prog?.progress ?? 0;
      const isCompleted = prog?.isCompleted || progress >= q.targetCount;
      return {
        ...q,
        progress,
        isCompleted,
        claimedAt: prog?.claimedAt ?? null,
      };
    });
  }

  getPublicQuests(): QuestItem[] {
    return this.buildQuestsForUser(null);
  }

  getMyCultivation(token?: string | null) {
    const user = this.requireUser(token);
    const { dateStr, yesterdayStr } = getVnPeriodKeys();
    const lastDateStr = user.lastStreakDate ? getVnPeriodKeys(new Date(user.lastStreakDate)).dateStr : null;
    const isActiveStreak = lastDateStr === dateStr || lastDateStr === yesterdayStr;
    return {
      profile: {
        displayName: user.displayName,
        coins: user.coins,
        experience: user.experience,
        totalExperience: user.totalExperience,
        level: user.level,
        loginStreak: isActiveStreak ? user.loginStreak : 0,
        chaptersReadCount: user.chaptersReadCount,
        checkedInToday: lastDateStr === dateStr,
      },
      quests: this.buildQuestsForUser(user),
      recentTransactions: this.transactions.filter((t) => t.userId === user.id).slice(0, 15),
      realms: CULTIVATION_REALMS,
    };
  }

  checkIn(token?: string | null) {
    const user = this.requireUser(token);
    const now = new Date();
    const calc = calculateDailyCheckIn({
      lastStreakDate: user.lastStreakDate,
      currentStreak: user.loginStreak,
      now,
      baseXp: this.getConfigValue('xp_daily_login', 15),
      baseCoins: this.getConfigValue('coin_daily_login', 5),
      streakBonusXp: this.getConfigValue('xp_streak_bonus', 5),
      milestoneBonusCoins: this.getConfigValue('coin_streak_7_bonus', 25),
      maxStreakDays: this.getConfigValue('streak_max_days', 7),
    });

    if (calc.alreadyCheckedIn) {
      return {
        alreadyCheckedIn: true,
        xpEarned: 0,
        coinsEarned: 0,
        streak: calc.streak,
        loginStreak: calc.streak,
      };
    }

    const idempotencyKey = `daily_login:${user.id}:${calc.dateStr}`;
    if (this.rewardIdempotencyKeys.has(idempotencyKey)) {
      return {
        alreadyCheckedIn: true,
        xpEarned: 0,
        coinsEarned: 0,
        streak: user.loginStreak,
        loginStreak: user.loginStreak,
      };
    }

    user.loginStreak = calc.streak;
    user.longestStreak = Math.max(user.longestStreak, calc.streak);
    user.lastStreakDate = now.toISOString();

    this.awardXpAndCoins(
      user,
      calc.xpEarned,
      calc.coinsEarned,
      'daily_login',
      `Điểm danh ngày ${calc.dateStr} (Chuỗi ${calc.streak} ngày)`,
      calc.dateStr,
      idempotencyKey,
    );
    this.bumpQuestProgress(user, QuestAction.DAILY_CHECK_IN, 1);

    return {
      alreadyCheckedIn: false,
      xpEarned: calc.xpEarned,
      coinsEarned: calc.coinsEarned,
      streak: calc.streak,
      loginStreak: calc.streak,
    };
  }

  claimQuest(questId: string, token?: string | null) {
    const user = this.requireUser(token);
    const q = this.quests.find((x) => x.id === questId);
    if (!q) throw new StoreError(404, 'Không tìm thấy nhiệm vụ', 'NOT_FOUND');

    const periodKey = this.getQuestPeriodKey(q.type);
    let prog = this.questProgress.find(
      (p) => p.userId === user.id && p.questId === q.id && p.periodKey === periodKey,
    );
    const effectiveProgress =
      q.action === QuestAction.REACH_LEVEL ? Math.min(q.targetCount, user.level) : prog?.progress ?? 0;
    if (effectiveProgress < q.targetCount) {
      throw new StoreError(400, 'Bạn chưa hoàn thành nhiệm vụ này');
    }
    if (prog?.claimedAt) {
      throw new StoreError(400, 'Bạn đã nhận thưởng nhiệm vụ này rồi');
    }
    if (!prog) {
      prog = {
        userId: user.id,
        questId: q.id,
        periodKey,
        progress: effectiveProgress,
        isCompleted: true,
        claimedAt: null,
      };
      this.questProgress.push(prog);
    }
    prog.claimedAt = new Date().toISOString();
    this.awardXpAndCoins(
      user,
      q.rewardXp,
      q.rewardCoins,
      'quest_claim',
      `Thưởng nhiệm vụ: ${q.title}`,
      `${q.code}:${periodKey}`,
      `quest_claim:${user.id}:${q.code}:${periodKey}`,
    );
    return { rewardXp: q.rewardXp, rewardCoins: q.rewardCoins };
  }

  getLeaderboard(metric = 'xp', limit = 20) {
    const sorted = [...this.users]
      .filter((u) => !u.isBanned)
      .sort((a, b) => {
        if (metric === 'streak') return b.loginStreak - a.loginStreak || b.totalExperience - a.totalExperience;
        if (metric === 'chapters') return b.chaptersReadCount - a.chaptersReadCount || b.totalExperience - a.totalExperience;
        return b.totalExperience - a.totalExperience;
      })
      .slice(0, limit);
    return sorted.map((u, idx) => ({
      rank: idx + 1,
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      level: u.level,
      experience: u.experience,
      totalExperience: u.totalExperience,
      loginStreak: u.loginStreak,
      chaptersReadCount: u.chaptersReadCount,
    }));
  }

  getTransactions(token: string | null | undefined, query: URLSearchParams) {
    const user = this.requireUser(token);
    const currency = query.get('currency');
    const list = this.transactions.filter(
      (t) => t.userId === user.id && (!currency || t.currency === currency),
    );
    return paginate(list, Number(query.get('page')) || 1, Number(query.get('limit')) || 20);
  }

  // ═══════════════════ COMMENTS & RATINGS ═══════════════════

  private toCommentItem(cm: InternalComment, viewer?: InternalUser | null): CommentItem {
    const u = this.findUser(cm.userId) || this.users[0];
    const ch = cm.chapterId ? this.chapters.find((c) => c.id === cm.chapterId) : null;
    const replies = this.comments
      .filter((r) => r.parentId === cm.id && !r.deletedAt)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .map((r) => this.toCommentItem(r, viewer));
    return {
      id: cm.id,
      userId: cm.userId,
      comicId: cm.comicId,
      chapterId: cm.chapterId,
      parentId: cm.parentId,
      content: cm.content,
      likesCount: cm.likesCount,
      isPinned: cm.isPinned,
      isSpoiler: cm.isSpoiler,
      isLiked: viewer ? cm.likedBy.has(viewer.id) : false,
      createdAt: cm.createdAt,
      updatedAt: cm.updatedAt,
      user: {
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        level: u.level,
        role: u.role,
      },
      chapter: ch ? { id: ch.id, number: ch.number, title: ch.title } : null,
      replies,
      _count: { replies: replies.length },
    };
  }

  getComments(target: { comicId?: string; chapterId?: string }, query: URLSearchParams, token?: string | null) {
    const viewer = this.resolveUserFromToken(token);
    const scope = query.get('scope') || 'all';
    const sort = query.get('sort') || 'newest';

    const roots = this.comments.filter((c) => {
      if (c.deletedAt || c.parentId) return false;
      if (target.chapterId) return c.chapterId === target.chapterId;
      if (c.comicId !== target.comicId) return false;
      if (scope === 'comic') return !c.chapterId;
      if (scope === 'chapters') return Boolean(c.chapterId);
      return true;
    });

    roots.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sort === 'top') return b.likesCount - a.likesCount;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const paged = paginate(
      roots.map((r) => this.toCommentItem(r, viewer)),
      Number(query.get('page')) || 1,
      Number(query.get('limit')) || 15,
    );
    return paged;
  }

  createComment(
    token: string | null | undefined,
    body: { comicId?: string; chapterId?: string; parentId?: string; content: string; isSpoiler?: boolean },
  ): CommentItem {
    const user = this.requireUser(token);
    const content = (body.content || '').trim();
    if (!content) throw new StoreError(400, 'Nội dung bình luận không được để trống');

    let comicId = body.comicId;
    let chapter: InternalChapter | undefined;
    if (body.chapterId) {
      chapter = this.chapters.find((c) => c.id === body.chapterId && !c.deletedAt);
      if (!chapter) throw new StoreError(404, 'Không tìm thấy chương truyện', 'NOT_FOUND');
      comicId = comicId || chapter.comicId;
    }
    if (!comicId) throw new StoreError(400, 'Thiếu comicId');

    const comic = this.comics.find((c) => c.id === comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện', 'NOT_FOUND');

    if (chapter && chapter.isPremium && chapter.priceCoins > 0) {
      const isStaff = user.role === UserRole.ADMIN || user.role === UserRole.MODERATOR;
      const isAuthor = comic.authorId === user.id;
      const unlocked = this.unlocks.some((u) => u.userId === user.id && u.chapterId === chapter.id);
      if (!isStaff && !isAuthor && !unlocked) {
        throw new StoreError(403, 'Vui lòng mở khóa chương để bình luận', 'FORBIDDEN');
      }
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const cm: InternalComment = {
      id: this.nextId('cmt'),
      userId: user.id,
      comicId,
      chapterId: body.chapterId || null,
      parentId: body.parentId || null,
      content,
      likesCount: 0,
      likedBy: new Set<string>(),
      isPinned: false,
      isSpoiler: Boolean(body.isSpoiler),
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    this.comments.unshift(cm);

    if (comic.authorId !== user.id && isEligibleForCommentReward(content)) {
      const lastReward = this.lastCommentRewardAt.get(user.id) ?? 0;
      if (nowMs - lastReward >= 15_000) {
        const awarded = this.awardOnceWithDailyCap(
          user,
          'comment',
          cm.id,
          this.getConfigValue('xp_comment', 5),
          0,
          'Đóng góp bình luận',
          QuestAction.POST_COMMENT,
        );
        if (awarded) {
          this.lastCommentRewardAt.set(user.id, nowMs);
        }
      }
    }

    return this.toCommentItem(cm, user);
  }

  toggleCommentLike(commentId: string, token?: string | null) {
    const user = this.requireUser(token);
    const cm = this.comments.find((c) => c.id === commentId && !c.deletedAt);
    if (!cm) throw new StoreError(404, 'Không tìm thấy bình luận');
    if (cm.likedBy.has(user.id)) {
      cm.likedBy.delete(user.id);
      cm.likesCount = Math.max(0, cm.likesCount - 1);
      return { liked: false, likesCount: cm.likesCount };
    }
    cm.likedBy.add(user.id);
    cm.likesCount += 1;
    return { liked: true, likesCount: cm.likesCount };
  }

  updateComment(commentId: string, token: string | null | undefined, body: { content?: string; isPinned?: boolean }) {
    const user = this.requireUser(token);
    const cm = this.comments.find((c) => c.id === commentId && !c.deletedAt);
    if (!cm) throw new StoreError(404, 'Không tìm thấy bình luận');
    if (body.content !== undefined) {
      if (cm.userId !== user.id && user.role !== UserRole.ADMIN) throw new StoreError(403, 'Không có quyền sửa');
      cm.content = body.content.trim();
    }
    if (typeof body.isPinned === 'boolean') cm.isPinned = body.isPinned;
    cm.updatedAt = new Date().toISOString();
    return this.toCommentItem(cm, user);
  }

  deleteComment(commentId: string, token?: string | null) {
    const user = this.requireUser(token);
    const cm = this.comments.find((c) => c.id === commentId && !c.deletedAt);
    if (!cm) throw new StoreError(404, 'Không tìm thấy bình luận');
    if (cm.userId !== user.id && user.role !== UserRole.ADMIN && user.role !== UserRole.MODERATOR) {
      throw new StoreError(403, 'Không có quyền xóa');
    }
    cm.deletedAt = new Date().toISOString();
    return { deleted: true };
  }

  getRatings(comicId: string, token?: string | null): RatingItem[] {
    const viewer = this.resolveUserFromToken(token);
    return this.ratings
      .filter((r) => r.comicId === comicId)
      .sort((a, b) => b.helpfulCount - a.helpfulCount || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((r) => {
        const u = this.findUser(r.userId) || this.users[0];
        return {
          id: r.id,
          userId: r.userId,
          comicId: r.comicId,
          score: r.score,
          review: r.review,
          helpfulCount: r.helpfulCount,
          isHelpful: viewer ? r.helpfulBy.has(viewer.id) : false,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
          user: { id: u.id, username: u.username, displayName: u.displayName, avatarUrl: u.avatarUrl, level: u.level },
        };
      });
  }

  upsertRating(comicId: string, token: string | null | undefined, body: { score: number; review?: string }) {
    const user = this.requireUser(token);
    const comic = this.comics.find((c) => c.id === comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện', 'NOT_FOUND');

    const score = Math.min(5, Math.max(1, Math.round(Number(body.score) || 5)));
    const nowIso = new Date().toISOString();
    let existing = this.ratings.find((r) => r.userId === user.id && r.comicId === comicId);
    if (existing) {
      existing.score = score;
      existing.review = body.review?.trim() || null;
      existing.updatedAt = nowIso;
    } else {
      existing = {
        id: this.nextId('rat'),
        userId: user.id,
        comicId,
        score,
        review: body.review?.trim() || null,
        helpfulCount: 0,
        helpfulBy: new Set<string>(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.ratings.unshift(existing);
      if (comic.authorId !== user.id) {
        this.awardOnceWithDailyCap(
          user,
          'rate',
          comicId,
          this.getConfigValue('xp_rate', 15),
          this.getConfigValue('coin_rate', 5),
          'Đánh giá bộ truyện',
          QuestAction.RATE_COMIC,
        );
      }
    }
    return existing;
  }

  toggleRatingHelpful(ratingId: string, token?: string | null) {
    const user = this.requireUser(token);
    const r = this.ratings.find((x) => x.id === ratingId);
    if (!r) throw new StoreError(404, 'Không tìm thấy đánh giá');
    if (r.helpfulBy.has(user.id)) {
      r.helpfulBy.delete(user.id);
      r.helpfulCount = Math.max(0, r.helpfulCount - 1);
      return { isHelpful: false, helpfulCount: r.helpfulCount };
    }
    r.helpfulBy.add(user.id);
    r.helpfulCount += 1;
    return { isHelpful: true, helpfulCount: r.helpfulCount };
  }

  // ═══════════════════ BOOKMARKS & HISTORY ═══════════════════

  getBookmarks(token: string | null | undefined, query: URLSearchParams): BookmarkItem[] {
    const user = this.requireUser(token);
    const status = query.get('status');
    const favOnly = query.get('favoriteOnly') === 'true';

    return this.bookmarks
      .filter((b) => b.userId === user.id && (!status || b.status === status) && (!favOnly || b.isFavorite))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((b): BookmarkItem | null => {
        const c = this.comics.find((x) => x.id === b.comicId && !x.deletedAt);
        if (!c) return null;
        const summary = this.toComicSummary(c);
        const latest = summary.latestChapters?.[0];
        return {
          id: b.id,
          comicId: b.comicId,
          status: b.status,
          isFavorite: b.isFavorite,
          notifyUpdate: b.notifyUpdate,
          lastChapterId: b.lastChapterId,
          lastPage: b.lastPage,
          createdAt: b.createdAt,
          updatedAt: b.updatedAt,
          comic: {
            id: c.id,
            title: c.title,
            slug: c.slug,
            coverUrl: c.coverUrl,
            type: c.type,
            status: c.status,
            totalChapters: summary.stats.totalChapters,
            avgRating: summary.stats.avgRating,
            lastChapterAt: c.lastChapterAt,
            author: { id: summary.author.id, username: summary.author.username, displayName: summary.author.displayName },
            latestChapter: latest ? { id: latest.id, number: latest.number } : null,
          },
        };
      })
      .filter((x): x is BookmarkItem => Boolean(x));
  }

  upsertBookmark(
    comicId: string,
    token: string | null | undefined,
    body: { status?: ReadingListStatus; isFavorite?: boolean; notifyUpdate?: boolean },
  ) {
    const user = this.requireUser(token);
    const comic = this.comics.find((c) => c.id === comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện', 'NOT_FOUND');

    const nowIso = new Date().toISOString();
    let bm = this.bookmarks.find((b) => b.userId === user.id && b.comicId === comicId);
    if (bm) {
      if (body.status) bm.status = body.status;
      if (typeof body.isFavorite === 'boolean') bm.isFavorite = body.isFavorite;
      if (typeof body.notifyUpdate === 'boolean') bm.notifyUpdate = body.notifyUpdate;
      bm.updatedAt = nowIso;
    } else {
      bm = {
        id: this.nextId('bm'),
        userId: user.id,
        comicId,
        status: body.status || ReadingListStatus.READING,
        isFavorite: Boolean(body.isFavorite),
        notifyUpdate: body.notifyUpdate ?? true,
        lastChapterId: null,
        lastPage: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.bookmarks.unshift(bm);
      if (comic.authorId !== user.id) {
        this.awardOnceWithDailyCap(
          user,
          'bookmark',
          comicId,
          this.getConfigValue('xp_bookmark', 5),
          0,
          'Lưu truyện vào tủ sách',
          QuestAction.ADD_BOOKMARK,
        );
      }
    }
    return bm;
  }

  deleteBookmark(comicId: string, token?: string | null) {
    const user = this.requireUser(token);
    this.bookmarks = this.bookmarks.filter((b) => !(b.userId === user.id && b.comicId === comicId));
    return { deleted: true };
  }

  getHistory(token?: string | null): HistoryItem[] {
    const user = this.requireUser(token);
    return this.history
      .filter((h) => h.userId === user.id)
      .sort((a, b) => new Date(b.readAt).getTime() - new Date(a.readAt).getTime())
      .map((h): HistoryItem | null => {
        const comic = this.comics.find((c) => c.id === h.comicId);
        const chapter = this.chapters.find((c) => c.id === h.chapterId);
        if (!comic || !chapter) return null;
        return {
          id: h.id,
          comicId: h.comicId,
          chapterId: h.chapterId,
          lastPage: h.lastPage,
          totalPages: h.totalPages || chapter.pages.length,
          isCompleted: h.isCompleted,
          readingTimeSeconds: h.readingTimeSeconds,
          readAt: h.readAt,
          comic: {
            id: comic.id,
            title: comic.title,
            slug: comic.slug,
            coverUrl: comic.coverUrl,
            type: comic.type,
            totalChapters: this.chapters.filter((ch) => ch.comicId === comic.id && !ch.deletedAt).length,
          },
          chapter: {
            id: chapter.id,
            number: chapter.number,
            title: chapter.title,
            totalPages: chapter.pages.length,
          },
        };
      })
      .filter((x): x is HistoryItem => Boolean(x));
  }

  recordHistory(
    token: string | null | undefined,
    body: { comicId: string; chapterId: string; lastPage?: number; totalPages?: number; readingTimeSeconds?: number },
  ) {
    const user = this.requireUser(token);
    const chapter = this.chapters.find((ch) => ch.id === body.chapterId && !ch.deletedAt);
    const comic = chapter ? this.comics.find((c) => c.id === chapter.comicId && !c.deletedAt) : null;
    const now = new Date();
    if (
      !chapter ||
      !comic ||
      chapter.comicId !== body.comicId ||
      chapter.approvalStatus !== ApprovalStatus.APPROVED ||
      comic.approvalStatus !== ApprovalStatus.APPROVED ||
      comic.status === ComicStatus.DRAFT ||
      (chapter.scheduledAt && new Date(chapter.scheduledAt) > now)
    ) {
      throw new StoreError(404, 'Không tìm thấy chương truyện hợp lệ', 'NOT_FOUND');
    }

    const isOwnComic = comic.authorId === user.id;
    if (chapter.isPremium && chapter.priceCoins > 0 && !isOwnComic) {
      const unlocked = this.unlocks.some((u) => u.userId === user.id && u.chapterId === chapter.id);
      if (!unlocked) {
        throw new StoreError(403, 'Chương này chưa được mở khóa', 'FORBIDDEN');
      }
    }

    const nowIso = now.toISOString();
    const existing = this.history.find((h) => h.userId === user.id && h.chapterId === body.chapterId);
    const totalPages = Math.max(1, chapter.pages.length || Number(body.totalPages) || 6);
    const lastPage = Math.min(totalPages, Math.max(1, Math.floor(Number(body.lastPage) || 1)));
    const readingTimeDelta = Math.min(86400, Math.max(0, Math.floor(Number(body.readingTimeSeconds) || 0)));
    const isCompleted = lastPage >= totalPages;

    let effectiveCompleted = isCompleted;
    if (existing) {
      existing.lastPage = lastPage;
      existing.totalPages = totalPages;
      existing.isCompleted = existing.isCompleted || isCompleted;
      effectiveCompleted = existing.isCompleted;
      existing.readingTimeSeconds += readingTimeDelta;
      existing.readAt = nowIso;
    } else {
      this.history.unshift({
        id: this.nextId('hist'),
        userId: user.id,
        comicId: body.comicId,
        chapterId: body.chapterId,
        lastPage,
        totalPages,
        isCompleted,
        readingTimeSeconds: readingTimeDelta || 10,
        readAt: nowIso,
      });
    }

    if (
      isEligibleForReadReward({
        lastPage,
        totalPages,
        isCompleted: effectiveCompleted,
        isOwnComic,
      })
    ) {
      const awarded = this.awardOnceWithDailyCap(
        user,
        'read_chapter',
        body.chapterId,
        this.getConfigValue('xp_read_chapter', 10),
        this.getConfigValue('coin_read_chapter', 2),
        'Đọc chương truyện mới',
        QuestAction.READ_CHAPTERS,
      );
      if (awarded) {
        user.chaptersReadCount += 1;
      }
    }

    return { saved: true };
  }

  clearHistory(token?: string | null) {
    const user = this.requireUser(token);
    this.history = this.history.filter((h) => h.userId !== user.id);
    return { cleared: true };
  }

  // ═══════════════════ NEWS ═══════════════════

  private toNewsItem(n: InternalNews, viewer?: InternalUser | null): NewsItem {
    const author = this.findUser(n.authorId) || this.users[0];
    const commentsCount = this.newsComments.filter((c) => c.articleId === n.id && !c.deletedAt).length;
    return {
      id: n.id,
      title: n.title,
      slug: n.slug,
      excerpt: n.excerpt,
      content: n.content,
      coverUrl: n.coverUrl,
      category: n.category,
      tags: n.tags,
      readTimeMinutes: n.readTimeMinutes,
      isPinned: n.isPinned,
      isPublished: n.isPublished,
      approvalStatus: n.approvalStatus,
      rejectionReason: n.rejectionReason,
      viewCount: n.viewCount,
      likesCount: n.likesCount,
      commentsCount,
      isLiked: viewer ? n.likedBy.has(viewer.id) : false,
      publishedAt: n.publishedAt,
      createdAt: n.createdAt,
      author: {
        id: author.id,
        username: author.username,
        displayName: author.displayName,
        avatarUrl: author.avatarUrl,
        role: author.role,
      },
    };
  }

  getFeaturedNews() {
    const published = this.news
      .filter((n) => !n.deletedAt && n.isPublished)
      .sort((a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime())
      .map((n) => this.toNewsItem(n));
    const featured = published.find((n) => n.isPinned) || published[0] || null;
    return {
      featured,
      latest: published.filter((n) => n.id !== featured?.id).slice(0, 4),
    };
  }

  listNews(query: URLSearchParams, studioUser?: InternalUser | null) {
    const category = query.get('category');
    const search = normalizeSearchText(query.get('search') || '');
    const list = this.news
      .filter((n) => {
        if (n.deletedAt) return false;
        if (studioUser) {
          return studioUser.role === UserRole.ADMIN || studioUser.role === UserRole.MODERATOR || n.authorId === studioUser.id;
        }
        return n.isPublished;
      })
      .filter((n) => !category || n.category === category)
      .filter((n) => !search || normalizeSearchText(`${n.title} ${n.excerpt || ''}`).includes(search))
      .sort((a, b) => new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime())
      .map((n) => this.toNewsItem(n, studioUser));

    return paginate(list, Number(query.get('page')) || 1, Number(query.get('limit')) || 12);
  }

  getNewsDetail(slugOrId: string, token?: string | null, byId = false): NewsItem {
    const viewer = this.resolveUserFromToken(token);
    const article = this.news.find((n) => !n.deletedAt && (byId ? n.id === slugOrId : n.slug === slugOrId));
    if (!article) throw new StoreError(404, 'Không tìm thấy bài viết');
    if (!byId) article.viewCount += 1;
    return this.toNewsItem(article, viewer);
  }

  getRelatedNews(slug: string): NewsItem[] {
    return this.news
      .filter((n) => !n.deletedAt && n.isPublished && n.slug !== slug)
      .slice(0, 3)
      .map((n) => this.toNewsItem(n));
  }

  toggleNewsLike(id: string, token?: string | null) {
    const user = this.requireUser(token);
    const art = this.news.find((n) => n.id === id && !n.deletedAt);
    if (!art) throw new StoreError(404, 'Không tìm thấy bài viết');
    if (art.likedBy.has(user.id)) {
      art.likedBy.delete(user.id);
      art.likesCount = Math.max(0, art.likesCount - 1);
      return { liked: false, likesCount: art.likesCount };
    }
    art.likedBy.add(user.id);
    art.likesCount += 1;
    return { liked: true, likesCount: art.likesCount };
  }

  getNewsComments(articleId: string) {
    const mapComment = (c: InternalNewsComment): CommentItem => {
      const u = this.findUser(c.userId) || this.users[0];
      const replies = this.newsComments
        .filter((r) => r.parentId === c.id && !r.deletedAt)
        .map(mapComment);
      return {
        id: c.id,
        userId: c.userId,
        comicId: articleId,
        chapterId: null,
        parentId: c.parentId,
        content: c.content,
        likesCount: 0,
        isPinned: false,
        isSpoiler: false,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        user: { id: u.id, username: u.username, displayName: u.displayName, avatarUrl: u.avatarUrl, level: u.level, role: u.role },
        replies,
        _count: { replies: replies.length },
      };
    };
    const roots = this.newsComments
      .filter((c) => c.articleId === articleId && !c.parentId && !c.deletedAt)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(mapComment);
    return paginate(roots, 1, 50);
  }

  createNewsComment(articleId: string, token: string | null | undefined, body: { content: string; parentId?: string }) {
    const user = this.requireUser(token);
    const content = (body.content || '').trim();
    if (!content) throw new StoreError(400, 'Nội dung bình luận trống');
    const nowIso = new Date().toISOString();
    const row: InternalNewsComment = {
      id: this.nextId('ncmt'),
      userId: user.id,
      articleId,
      parentId: body.parentId || null,
      content,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    this.newsComments.unshift(row);
    return row;
  }

  deleteNewsComment(commentId: string, token?: string | null) {
    const user = this.requireUser(token);
    const row = this.newsComments.find((c) => c.id === commentId && !c.deletedAt);
    if (!row) throw new StoreError(404, 'Không tìm thấy bình luận');
    if (row.userId !== user.id && user.role !== UserRole.ADMIN) throw new StoreError(403, 'Không có quyền');
    row.deletedAt = new Date().toISOString();
    return { deleted: true };
  }

  // ═══════════════════ NOTIFICATIONS ═══════════════════

  getNotifications(token?: string | null) {
    const user = this.requireUser(token);
    return this.notifications
      .filter((n) => n.userId === user.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  getUnreadCount(token?: string | null) {
    const user = this.requireUser(token);
    return { count: this.notifications.filter((n) => n.userId === user.id && !n.isRead).length };
  }

  markNotificationRead(id: string, token?: string | null) {
    const user = this.requireUser(token);
    const n = this.notifications.find((x) => x.id === id && x.userId === user.id);
    if (n) {
      n.isRead = true;
      n.readAt = new Date().toISOString();
    }
    return this.getUnreadCount(token);
  }

  markAllNotificationsRead(token?: string | null) {
    const user = this.requireUser(token);
    const nowIso = new Date().toISOString();
    this.notifications.forEach((n) => {
      if (n.userId === user.id && !n.isRead) {
        n.isRead = true;
        n.readAt = nowIso;
      }
    });
    return { count: 0 };
  }

  deleteNotification(id: string, token?: string | null) {
    const user = this.requireUser(token);
    this.notifications = this.notifications.filter((n) => !(n.id === id && n.userId === user.id));
    return { deleted: true };
  }

  // ═══════════════════ USERS & SOCIAL ═══════════════════

  getUserProfile(username: string, token?: string | null) {
    const viewer = this.resolveUserFromToken(token);
    const target = this.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
    if (!target) throw new StoreError(404, 'Không tìm thấy người dùng');

    const authorComics = this.comics
      .filter((c) => c.authorId === target.id && !c.deletedAt && c.approvalStatus === ApprovalStatus.APPROVED)
      .map((c) => {
        const s = this.toComicSummary(c);
        return {
          id: c.id,
          title: c.title,
          slug: c.slug,
          coverUrl: c.coverUrl,
          status: c.status,
          totalChapters: s.stats.totalChapters,
          totalViews: c.totalViews,
          avgRating: s.stats.avgRating,
        };
      });

    const recentBookmarks = this.bookmarks
      .filter((b) => b.userId === target.id)
      .slice(0, 6)
      .map((b) => {
        const c = this.comics.find((x) => x.id === b.comicId);
        if (!c) return null;
        const s = this.toComicSummary(c);
        return {
          id: b.id,
          status: b.status,
          comic: {
            id: c.id,
            title: c.title,
            slug: c.slug,
            coverUrl: c.coverUrl,
            totalChapters: s.stats.totalChapters,
            avgRating: s.stats.avgRating,
          },
        };
      })
      .filter(Boolean);

    return {
      user: {
        ...this.toPublicUser(target),
        loginStreak: target.loginStreak,
        longestStreak: target.longestStreak,
        chaptersReadCount: target.chaptersReadCount,
      },
      stats: {
        bookmarkCount: this.bookmarks.filter((b) => b.userId === target.id).length,
        commentCount: this.comments.filter((c) => c.userId === target.id && !c.deletedAt).length,
        ratingCount: this.ratings.filter((r) => r.userId === target.id).length,
        followerCount: this.follows.filter((f) => f.followingId === target.id).length,
        followingCount: this.follows.filter((f) => f.followerId === target.id).length,
      },
      isFollowing: Boolean(viewer && this.follows.some((f) => f.followerId === viewer.id && f.followingId === target.id)),
      isOwnProfile: viewer?.id === target.id,
      authorComics,
      recentBookmarks,
    };
  }

  updateMyProfile(
    token: string | null | undefined,
    body: { displayName?: string; bio?: string; socialLinks?: Record<string, string>; bannerPosition?: number },
  ): UserProfile {
    const user = this.requireUser(token);
    if (body.displayName?.trim()) user.displayName = body.displayName.trim();
    if (body.bio !== undefined) user.bio = body.bio;
    if (body.socialLinks) user.socialLinks = body.socialLinks;
    if (typeof body.bannerPosition === 'number' && Number.isFinite(body.bannerPosition)) {
      user.bannerPosition = Math.round(Math.max(0, Math.min(100, body.bannerPosition)));
    }
    return this.toUserProfile(user);
  }

  updateBannerPosition(token: string | null | undefined, position: number) {
    const user = this.requireUser(token);
    if (!Number.isFinite(position)) {
      throw new StoreError(400, 'Vị trí ảnh bìa không hợp lệ');
    }
    user.bannerPosition = Math.round(Math.max(0, Math.min(100, position)));
    return { bannerPosition: user.bannerPosition };
  }

  removeBanner(token?: string | null) {
    const user = this.requireUser(token);
    user.bannerUrl = null;
    user.bannerPosition = 50;
    return { removed: true, bannerUrl: null, bannerPosition: 50 };
  }

  uploadUserAvatar(token: string | null | undefined, imageUrl: string) {
    const user = this.requireUser(token);
    user.avatarUrl = imageUrl;
    return { url: imageUrl };
  }

  uploadUserBanner(token: string | null | undefined, imageUrl: string) {
    const user = this.requireUser(token);
    user.bannerUrl = imageUrl;
    user.bannerPosition = 50;
    return { url: imageUrl, position: user.bannerPosition };
  }

  uploadComicImage(
    comicId: string,
    kind: 'cover' | 'banner',
    token: string | null | undefined,
    imageUrl: string,
  ) {
    const user = this.requireUser(token);
    const comic = this.comics.find((c) => c.id === comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện');
    if (
      comic.authorId !== user.id &&
      user.role !== UserRole.ADMIN &&
      user.role !== UserRole.MODERATOR
    ) {
      throw new StoreError(403, 'Bạn không có quyền cập nhật ảnh cho truyện này', 'FORBIDDEN');
    }
    if (kind === 'cover') {
      comic.coverUrl = imageUrl;
    } else {
      comic.bannerUrl = imageUrl;
    }
    comic.updatedAt = new Date().toISOString();
    return { url: imageUrl };
  }

  uploadChapterPages(
    chapterId: string,
    token: string | null | undefined,
    imageUrls: string[],
    append: boolean,
  ) {
    const user = this.requireUser(token);
    const ch = this.chapters.find((x) => x.id === chapterId && !x.deletedAt);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương');
    const comic = this.comics.find((c) => c.id === ch.comicId && !c.deletedAt);
    if (
      comic &&
      comic.authorId !== user.id &&
      user.role !== UserRole.ADMIN &&
      user.role !== UserRole.MODERATOR
    ) {
      throw new StoreError(403, 'Bạn không có quyền cập nhật trang cho chương này', 'FORBIDDEN');
    }
    if (!imageUrls.length) {
      throw new StoreError(400, 'Vui lòng chọn ít nhất một trang ảnh');
    }
    const basePages = append ? [...ch.pages] : [];
    const created = imageUrls.map((url, idx) => ({
      id: this.nextId('pg'),
      pageNumber: basePages.length + idx + 1,
      imageUrl: url,
      thumbnailUrl: url,
      width: 900,
      height: 1350,
    }));
    ch.pages = [...basePages, ...created].map((p, idx) => ({
      ...p,
      pageNumber: idx + 1,
    }));
    ch.updatedAt = new Date().toISOString();
    return { pages: ch.pages, totalPages: ch.pages.length };
  }

  uploadNewsAsset(token: string | null | undefined, imageUrl: string) {
    this.requireUser(token);
    return { url: imageUrl };
  }

  followUser(targetId: string, token?: string | null) {
    const user = this.requireUser(token);
    if (user.id === targetId) throw new StoreError(400, 'Không thể tự theo dõi chính mình');
    const target = this.findUser(targetId);
    if (!target) throw new StoreError(404, 'Không tìm thấy người dùng', 'NOT_FOUND');
    if (!this.follows.some((f) => f.followerId === user.id && f.followingId === targetId)) {
      this.follows.push({ followerId: user.id, followingId: targetId });
      this.awardOnceWithDailyCap(
        user,
        'follow',
        targetId,
        this.getConfigValue('xp_follow', 5),
        0,
        'Theo dõi thành viên',
        QuestAction.FOLLOW_AUTHOR,
      );
    }
    return { following: true };
  }

  unfollowUser(targetId: string, token?: string | null) {
    const user = this.requireUser(token);
    this.follows = this.follows.filter((f) => !(f.followerId === user.id && f.followingId === targetId));
    return { following: false };
  }

  getFollowList(userId: string, kind: 'followers' | 'following'): PublicUser[] {
    const ids =
      kind === 'followers'
        ? this.follows.filter((f) => f.followingId === userId).map((f) => f.followerId)
        : this.follows.filter((f) => f.followerId === userId).map((f) => f.followingId);
    return ids.map((id) => this.findUser(id)).filter((u): u is InternalUser => Boolean(u)).map((u) => this.toPublicUser(u));
  }

  // ═══════════════════ STUDIO, MODERATION, REPORTS, ADMIN ═══════════════════

  getStudioOverview(token?: string | null) {
    const user = this.requireUser(token);
    const mine = this.comics.filter(
      (c) => !c.deletedAt && (user.role === UserRole.ADMIN || c.authorId === user.id),
    );
    const mineIds = new Set(mine.map((c) => c.id));
    const myChapters = this.chapters.filter((ch) => !ch.deletedAt && mineIds.has(ch.comicId));
    const summaries = mine.map((c) => this.toComicSummary(c));
    const totalViews = summaries.reduce((s, c) => s + c.stats.totalViews, 0);
    const totalBookmarks = summaries.reduce((s, c) => s + c.stats.totalBookmarks, 0);
    const rated = summaries.filter((c) => c.stats.avgRating > 0);
    const avgRating = rated.length ? rated.reduce((s, c) => s + c.stats.avgRating, 0) / rated.length : 0;
    const totalRevenueCoins = this.transactions
      .filter((t) => t.userId === user.id && t.source === 'author_revenue')
      .reduce((s, t) => s + t.amount, 0);

    return {
      stats: {
        totalComics: mine.length,
        totalChapters: myChapters.length,
        totalViews,
        totalBookmarks,
        totalNews: this.news.filter((n) => !n.deletedAt && (user.role === UserRole.ADMIN || n.authorId === user.id)).length,
        totalRevenueCoins,
        avgRating,
      },
      topComics: summaries
        .sort((a, b) => b.stats.totalViews - a.stats.totalViews)
        .slice(0, 5)
        .map((c) => ({
          id: c.id,
          title: c.title,
          slug: c.slug,
          coverUrl: c.coverUrl,
          totalViews: c.stats.totalViews,
          totalChapters: c.stats.totalChapters,
          avgRating: c.stats.avgRating,
          approvalStatus: c.approvalStatus,
        })),
      recentChapters: myChapters
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 6)
        .map((ch) => {
          const parent = mine.find((c) => c.id === ch.comicId)!;
          return {
            id: ch.id,
            number: ch.number,
            title: ch.title,
            approvalStatus: ch.approvalStatus,
            views: ch.views,
            isPremium: ch.isPremium,
            priceCoins: ch.priceCoins,
            comic: { id: parent.id, title: parent.title },
          };
        }),
    };
  }

  getMyComics(token?: string | null): ComicSummary[] {
    const user = this.requireUser(token);
    return this.comics
      .filter((c) => !c.deletedAt && (user.role === UserRole.ADMIN || c.authorId === user.id))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((c) => this.toComicSummary(c));
  }

  createComic(token: string | null | undefined, body: Partial<InternalComic> & { title: string; genreIds?: string[] }) {
    const user = this.requireAuthorOrAdmin(token);
    const title = (body.title || '').trim();
    if (!title) throw new StoreError(400, 'Vui lòng nhập tên truyện');
    const nowIso = new Date().toISOString();
    const id = this.nextId('comic');
    const comic: InternalComic = {
      id,
      authorId: user.id,
      title,
      slug: `${makeSlug(title)}-${this.seq}`,
      alternativeTitles: body.alternativeTitles || [],
      searchText: normalizeSearchText(title),
      description: body.description || '',
      artistName: body.artistName || user.displayName,
      originalAuthor: body.originalAuthor || user.displayName,
      coverUrl: '/seed/covers/cover-9.webp',
      bannerUrl: '/seed/banners/banner-9.webp',
      bannerPosition: 50,
      type: body.type || ComicType.VIETNAM,
      status: body.status || ComicStatus.ONGOING,
      approvalStatus: ApprovalStatus.DRAFT,
      rejectionReason: null,
      contentRating: body.contentRating || ContentRating.EVERYONE,
      originalLanguage: 'vi',
      releaseYear: body.releaseYear || new Date().getFullYear(),
      tags: body.tags || [],
      isFeatured: false,
      totalViews: 0,
      dailyViews: 0,
      weeklyViews: 0,
      monthlyViews: 0,
      genreIds: body.genreIds || [],
      publishedAt: null,
      lastChapterAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    this.comics.unshift(comic);
    return this.toComicSummary(comic);
  }

  updateComic(comicId: string, token: string | null | undefined, body: Record<string, unknown>) {
    const user = this.requireAuthorOrAdmin(token);
    const comic = this.comics.find((c) => c.id === comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện');
    this.assertComicOwnerOrAdmin(user, comic);
    if (typeof body.title === 'string' && body.title.trim()) comic.title = body.title.trim();
    if (Array.isArray(body.alternativeTitles)) comic.alternativeTitles = body.alternativeTitles as string[];
    if (typeof body.description === 'string') comic.description = body.description;
    if (typeof body.artistName === 'string') comic.artistName = body.artistName;
    if (typeof body.originalAuthor === 'string') comic.originalAuthor = body.originalAuthor;
    if (typeof body.releaseYear === 'number') comic.releaseYear = body.releaseYear;
    if (Array.isArray(body.tags)) comic.tags = body.tags as string[];
    if (typeof body.bannerPosition === 'number') comic.bannerPosition = body.bannerPosition;
    if (typeof body.status === 'string') comic.status = body.status as ComicStatus;
    if (typeof body.type === 'string') comic.type = body.type as ComicType;
    if (typeof body.contentRating === 'string') comic.contentRating = body.contentRating as ContentRating;
    if (Array.isArray(body.genreIds)) comic.genreIds = body.genreIds as string[];
    comic.searchText = normalizeSearchText([comic.title, ...comic.alternativeTitles, ...comic.tags].join(' '));
    comic.updatedAt = new Date().toISOString();
    this.recomputeGenreCounts();
    return this.toComicSummary(comic);
  }

  publishComic(comicId: string, token?: string | null) {
    const user = this.requireAuthorOrAdmin(token);
    const comic = this.comics.find((c) => c.id === comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện');
    this.assertComicOwnerOrAdmin(user, comic);
    const autoApproved = user.isTrusted || user.role === UserRole.ADMIN;
    comic.approvalStatus = autoApproved ? ApprovalStatus.APPROVED : ApprovalStatus.PENDING_APPROVAL;
    if (autoApproved && !comic.publishedAt) comic.publishedAt = new Date().toISOString();
    this.recomputeGenreCounts();
    return { autoApproved, approvalStatus: comic.approvalStatus };
  }

  deleteComic(comicId: string, token?: string | null) {
    const user = this.requireAuthorOrAdmin(token);
    const comic = this.comics.find((c) => c.id === comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện');
    this.assertComicOwnerOrAdmin(user, comic);
    comic.deletedAt = new Date().toISOString();
    this.recomputeGenreCounts();
    return { deleted: true };
  }

  createChapter(
    comicId: string,
    token: string | null | undefined,
    body: { number: number; title?: string; isPremium?: boolean; priceCoins?: number },
  ) {
    const user = this.requireAuthorOrAdmin(token);
    const comic = this.comics.find((c) => c.id === comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện');
    this.assertComicOwnerOrAdmin(user, comic);

    const isPremium = Boolean(body.isPremium);
    const priceValidation = validateChapterPrice(isPremium, isPremium ? (body.priceCoins ?? 10) : 0);
    if (!priceValidation.valid) {
      throw new StoreError(400, priceValidation.error);
    }

    const nowIso = new Date().toISOString();
    const id = this.nextId('ch');
    const ch: InternalChapter = {
      id,
      comicId,
      number: Number(body.number) || 1,
      title: body.title || null,
      isPremium,
      priceCoins: priceValidation.priceCoins,
      views: 0,
      approvalStatus: ApprovalStatus.DRAFT,
      rejectionReason: null,
      scheduledAt: null,
      publishedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      pages: SEED_PAGES.slice(0, 3).map((url, idx) => ({
        id: `${id}-p-${idx + 1}`,
        pageNumber: idx + 1,
        imageUrl: url,
        thumbnailUrl: url,
        width: 900,
        height: 1350,
      })),
    };
    this.chapters.push(ch);
    return this.toChapterSummary(ch);
  }

  updateChapter(chapterId: string, token: string | null | undefined, body: { title?: string; isPremium?: boolean; priceCoins?: number }) {
    const user = this.requireAuthorOrAdmin(token);
    const ch = this.chapters.find((x) => x.id === chapterId && !x.deletedAt);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương');
    const comic = this.comics.find((c) => c.id === ch.comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện');
    this.assertComicOwnerOrAdmin(user, comic);

    const nextIsPremium = typeof body.isPremium === 'boolean' ? body.isPremium : ch.isPremium;
    const rawNextPrice = body.priceCoins !== undefined ? body.priceCoins : (nextIsPremium ? ch.priceCoins || 10 : 0);
    const priceValidation = validateChapterPrice(nextIsPremium, rawNextPrice);
    if (!priceValidation.valid) {
      throw new StoreError(400, priceValidation.error);
    }

    if (user.role !== UserRole.ADMIN) {
      const unlockCount = this.unlocks.filter((u) => u.chapterId === ch.id).length;
      if (unlockCount > 0) {
        if ((!ch.isPremium || ch.priceCoins === 0) && nextIsPremium) {
          throw new StoreError(403, 'Không thể bật thu phí cho chương đã có độc giả mở khóa', 'FORBIDDEN');
        }
        if (priceValidation.priceCoins > ch.priceCoins) {
          throw new StoreError(403, 'Không thể tăng giá Xu cho chương đã có độc giả mở khóa', 'FORBIDDEN');
        }
      }
    }

    if (body.title !== undefined) ch.title = body.title || null;
    ch.isPremium = nextIsPremium;
    ch.priceCoins = priceValidation.priceCoins;
    ch.updatedAt = new Date().toISOString();
    return this.toChapterSummary(ch);
  }

  publishChapter(chapterId: string, token?: string | null) {
    const user = this.requireAuthorOrAdmin(token);
    const ch = this.chapters.find((x) => x.id === chapterId && !x.deletedAt);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương');
    const comic = this.comics.find((c) => c.id === ch.comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện');
    this.assertComicOwnerOrAdmin(user, comic);

    const autoApproved = user.isTrusted || user.role === UserRole.ADMIN;
    ch.approvalStatus = autoApproved ? ApprovalStatus.APPROVED : ApprovalStatus.PENDING_APPROVAL;
    if (autoApproved) {
      ch.publishedAt = new Date().toISOString();
      comic.lastChapterAt = ch.publishedAt;
    }
    return { autoApproved };
  }

  deleteChapter(chapterId: string, token?: string | null) {
    const user = this.requireAuthorOrAdmin(token);
    const ch = this.chapters.find((x) => x.id === chapterId && !x.deletedAt);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương');
    const comic = this.comics.find((c) => c.id === ch.comicId);
    if (comic) this.assertComicOwnerOrAdmin(user, comic);
    ch.deletedAt = new Date().toISOString();
    return { deleted: true };
  }

  reorderPages(chapterId: string, token: string | null | undefined, orders: Array<{ pageId: string; newOrder: number }>) {
    const user = this.requireAuthorOrAdmin(token);
    const ch = this.chapters.find((x) => x.id === chapterId && !x.deletedAt);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương');
    const comic = this.comics.find((c) => c.id === ch.comicId);
    if (comic) this.assertComicOwnerOrAdmin(user, comic);
    const map = new Map(orders.map((o) => [o.pageId, o.newOrder]));
    ch.pages = ch.pages
      .map((p) => ({ ...p, pageNumber: map.get(p.id) ?? p.pageNumber }))
      .sort((a, b) => a.pageNumber - b.pageNumber);
    return { reordered: true };
  }

  deletePage(chapterId: string, pageId: string, token?: string | null) {
    const user = this.requireAuthorOrAdmin(token);
    const ch = this.chapters.find((x) => x.id === chapterId && !x.deletedAt);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương');
    const comic = this.comics.find((c) => c.id === ch.comicId);
    if (comic) this.assertComicOwnerOrAdmin(user, comic);
    ch.pages = ch.pages
      .filter((p) => p.id !== pageId)
      .map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
    return { deleted: true };
  }

  createNews(token: string | null | undefined, body: Partial<NewsItem> & { title: string; content: string }) {
    const user = this.requireAuthorOrAdmin(token);
    const nowIso = new Date().toISOString();
    const autoApproved = user.isTrusted || user.role === UserRole.ADMIN;
    const item: InternalNews = {
      id: this.nextId('news'),
      authorId: user.id,
      title: body.title.trim(),
      slug: `${makeSlug(body.title)}-${this.seq}`,
      excerpt: body.excerpt || null,
      content: body.content,
      coverUrl: body.coverUrl || '/seed/news/news-6.webp',
      category: body.category || NewsCategory.ANNOUNCEMENT,
      tags: body.tags || [],
      readTimeMinutes: Math.max(1, Math.ceil((body.content || '').split(/\s+/).length / 180)),
      isPinned: user.role === UserRole.ADMIN ? Boolean(body.isPinned) : false,
      isPublished: autoApproved,
      approvalStatus: autoApproved ? ApprovalStatus.APPROVED : ApprovalStatus.PENDING_APPROVAL,
      rejectionReason: null,
      viewCount: 0,
      likesCount: 0,
      likedBy: new Set<string>(),
      publishedAt: autoApproved ? nowIso : null,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    this.news.unshift(item);
    return this.toNewsItem(item, user);
  }

  updateNews(id: string, token: string | null | undefined, body: Partial<NewsItem>) {
    const user = this.requireAuthorOrAdmin(token);
    const item = this.news.find((n) => n.id === id && !n.deletedAt);
    if (!item) throw new StoreError(404, 'Không tìm thấy bài viết');
    if (item.authorId !== user.id && user.role !== UserRole.ADMIN) {
      throw new StoreError(403, 'Bạn không có quyền chỉnh sửa bài viết này', 'FORBIDDEN');
    }
    if (body.title) item.title = body.title.trim();
    if (body.excerpt !== undefined) item.excerpt = body.excerpt;
    if (body.content !== undefined) item.content = body.content;
    if (body.category) item.category = body.category;
    if (body.tags) item.tags = body.tags;
    if (body.coverUrl !== undefined) item.coverUrl = body.coverUrl;
    item.updatedAt = new Date().toISOString();
    return this.toNewsItem(item, user);
  }

  deleteNews(id: string, token?: string | null) {
    const user = this.requireAuthorOrAdmin(token);
    const item = this.news.find((n) => n.id === id && !n.deletedAt);
    if (!item) throw new StoreError(404, 'Không tìm thấy bài viết');
    if (item.authorId !== user.id && user.role !== UserRole.ADMIN) {
      throw new StoreError(403, 'Bạn không có quyền xóa bài viết này', 'FORBIDDEN');
    }
    item.deletedAt = new Date().toISOString();
    return { deleted: true };
  }

  getModerationPending(token?: string | null): ModerationItem[] {
    this.requireStaff(token);
    const items: ModerationItem[] = [];
    for (const c of this.comics.filter((x) => !x.deletedAt && x.approvalStatus === ApprovalStatus.PENDING_APPROVAL)) {
      const a = this.findUser(c.authorId) || this.users[0];
      items.push({
        targetType: ModerationTargetType.COMIC,
        targetId: c.id,
        title: c.title,
        author: { id: a.id, username: a.username, displayName: a.displayName, avatarUrl: a.avatarUrl, isVerified: a.isVerified, isTrusted: a.isTrusted },
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        extraInfo: { coverUrl: c.coverUrl, description: c.description },
      });
    }
    return items;
  }

  moderateItem(targetType: string, targetId: string, action: 'approve' | 'reject', token: string | null | undefined, reason?: string) {
    const mod = this.requireStaff(token);
    let title = targetId;
    const status = action === 'approve' ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;
    if (targetType === ModerationTargetType.COMIC) {
      const c = this.comics.find((x) => x.id === targetId);
      if (c) {
        c.approvalStatus = status;
        c.rejectionReason = reason || null;
        if (action === 'approve' && !c.publishedAt) c.publishedAt = new Date().toISOString();
        title = c.title;
      }
      this.recomputeGenreCounts();
    } else if (targetType === ModerationTargetType.CHAPTER) {
      const ch = this.chapters.find((x) => x.id === targetId);
      if (ch) {
        ch.approvalStatus = status;
        ch.rejectionReason = reason || null;
        title = `Chương ${ch.number}`;
      }
    } else if (targetType === ModerationTargetType.NEWS) {
      const n = this.news.find((x) => x.id === targetId);
      if (n) {
        n.approvalStatus = status;
        n.isPublished = action === 'approve';
        n.rejectionReason = reason || null;
        title = n.title;
      }
    }
    this.moderationLogs.unshift({
      id: this.nextId('mod'),
      targetType: targetType as ModerationTargetType,
      targetId,
      targetTitle: title,
      action: status,
      reason: reason || null,
      moderatorId: mod.id,
      createdAt: new Date().toISOString(),
    });
    return { status };
  }

  getModerationLogs(token?: string | null) {
    this.requireStaff(token);
    return this.moderationLogs.map((l) => ({
      ...l,
      moderator: { displayName: this.findUser(l.moderatorId)?.displayName || 'Admin' },
    }));
  }

  getReports(token: string | null | undefined, query: URLSearchParams): { data: ReportItem[]; meta: ReportListMeta } {
    this.requireStaff(token);
    const status = query.get('status');
    const targetType = query.get('targetType');
    const filtered = this.reports.filter(
      (r) => (!status || r.status === status) && (!targetType || r.targetType === targetType),
    );
    const mapped: ReportItem[] = filtered.map((r) => {
      const rep = this.findUser(r.reporterId) || this.users[0];
      const res = this.findUser(r.resolvedBy);
      const cm = r.targetType === ReportTargetType.COMMENT ? this.comments.find((c) => c.id === r.targetId) : null;
      const cmOwner = cm ? this.findUser(cm.userId) : null;
      return {
        id: r.id,
        targetType: r.targetType,
        targetId: r.targetId,
        reason: r.reason,
        description: r.description,
        status: r.status,
        resolutionAction: r.resolutionAction,
        resolutionNote: r.resolutionNote,
        resolvedAt: r.resolvedAt,
        createdAt: r.createdAt,
        relatedPendingCount: 1,
        target: cm
          ? {
              exists: true,
              isDeleted: Boolean(cm.deletedAt),
              title: 'Bình luận cộng đồng',
              excerpt: cm.content,
              isSpoiler: cm.isSpoiler,
              owner: cmOwner
                ? { id: cmOwner.id, username: cmOwner.username, displayName: cmOwner.displayName, avatarUrl: cmOwner.avatarUrl, role: cmOwner.role, isTrusted: cmOwner.isTrusted, isBanned: cmOwner.isBanned }
                : null,
            }
          : { exists: true, isDeleted: false, title: `Đối tượng #${r.targetId}` },
        reporter: { id: rep.id, username: rep.username, displayName: rep.displayName, avatarUrl: rep.avatarUrl },
        resolver: res ? { id: res.id, username: res.username, displayName: res.displayName } : null,
      };
    });
    const paged = paginate(mapped, Number(query.get('page')) || 1, Number(query.get('limit')) || 50);
    return {
      data: paged.data,
      meta: {
        ...paged.meta,
        summary: {
          pending: this.reports.filter((r) => r.status === ReportStatus.PENDING).length,
          resolved: this.reports.filter((r) => r.status === ReportStatus.RESOLVED).length,
          dismissed: this.reports.filter((r) => r.status === ReportStatus.DISMISSED).length,
          total: this.reports.length,
        },
      },
    };
  }

  createReport(token: string | null | undefined, body: { targetType: ReportTargetType; targetId: string; reason: ReportReason; description?: string }) {
    const user = this.requireUser(token);
    const rep: InternalReport = {
      id: this.nextId('rep'),
      reporterId: user.id,
      targetType: body.targetType,
      targetId: body.targetId,
      reason: body.reason,
      description: body.description || null,
      status: ReportStatus.PENDING,
      resolutionAction: null,
      resolvedBy: null,
      resolvedAt: null,
      resolutionNote: null,
      createdAt: new Date().toISOString(),
    };
    this.reports.unshift(rep);
    return rep;
  }

  resolveReport(id: string, token: string | null | undefined, body: { status: ReportStatus; action?: ReportResolutionAction; resolutionNote?: string }) {
    const mod = this.requireStaff(token);
    const rep = this.reports.find((r) => r.id === id);
    if (!rep) throw new StoreError(404, 'Không tìm thấy báo cáo');
    rep.status = body.status;
    rep.resolutionAction = body.action || ReportResolutionAction.NONE;
    rep.resolutionNote = body.resolutionNote || null;
    rep.resolvedBy = mod.id;
    rep.resolvedAt = new Date().toISOString();
    return { ...rep, closedRelatedCount: 0 };
  }

  getAdminOverview(token?: string | null) {
    this.requireAdmin(token);
    return {
      totalUsers: this.users.length,
      totalComics: this.comics.filter((c) => !c.deletedAt).length,
      totalChapters: this.chapters.filter((c) => !c.deletedAt).length,
      totalNews: this.news.filter((n) => !n.deletedAt).length,
      totalViews: this.comics.reduce((s, c) => s + c.totalViews, 0),
      pendingModerationCount: this.comics.filter((c) => !c.deletedAt && c.approvalStatus === ApprovalStatus.PENDING_APPROVAL).length,
      pendingReportsCount: this.reports.filter((r) => r.status === ReportStatus.PENDING).length,
      pendingAuthorApplicationsCount: this.authorApplications.filter((a) => a.status === AuthorApplicationStatus.PENDING).length,
    };
  }

  getAdminUsers(token: string | null | undefined, search = '') {
    this.requireAdmin(token);
    const norm = normalizeSearchText(search);
    return this.users
      .filter((u) => !norm || normalizeSearchText(`${u.displayName} ${u.username} ${u.email}`).includes(norm))
      .map((u) => ({
        id: u.id,
        email: u.email,
        username: u.username,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        role: u.role,
        isTrusted: u.isTrusted,
        isBanned: u.isBanned,
        bannedUntil: u.bannedUntil || null,
        level: u.level,
        coins: u.coins,
      }));
  }

  updateUserRole(targetId: string, role: UserRole, token?: string | null) {
    const admin = this.requireAdmin(token);
    if (admin.id === targetId) {
      throw new StoreError(400, 'Không thể tự thay đổi vai trò của chính mình');
    }
    const u = this.findUser(targetId);
    if (!u) throw new StoreError(404, 'Không tìm thấy tài khoản');
    u.role = role;
    return { updated: true };
  }

  updateUserTrust(targetId: string, isTrusted: boolean, token?: string | null) {
    this.requireStaff(token);
    const u = this.findUser(targetId);
    if (!u) throw new StoreError(404, 'Không tìm thấy tài khoản');
    u.isTrusted = isTrusted;
    return { updated: true };
  }

  updateUserBan(targetId: string, isBanned: boolean, token?: string | null) {
    const admin = this.requireAdmin(token);
    if (admin.id === targetId) {
      throw new StoreError(400, 'Không thể tự khóa tài khoản của chính mình');
    }
    const u = this.findUser(targetId);
    if (!u) throw new StoreError(404, 'Không tìm thấy tài khoản');
    u.isBanned = isBanned;
    return { updated: true };
  }

  createGenre(token: string | null | undefined, body: { name: string; icon?: string }) {
    this.requireAdmin(token);
    const name = (body.name || '').trim();
    if (!name) throw new StoreError(400, 'Tên thể loại không được để trống');
    const g: GenreItem = {
      id: this.nextId('genre'),
      name,
      slug: makeSlug(name),
      description: null,
      icon: body.icon || '✨',
      color: '#5458C4',
      comicCount: 0,
      displayOrder: this.genres.length + 1,
      isActive: true,
    };
    this.genres.push(g);
    return g;
  }

  deleteGenre(genreId: string, token?: string | null) {
    this.requireAdmin(token);
    this.genres = this.genres.filter((g) => g.id !== genreId);
    return { deleted: true };
  }

  getConfigs(token?: string | null) {
    this.requireAdmin(token);
    return this.configs;
  }

  updateConfigs(token: string | null | undefined, updates: Array<{ key: string; value: number }>) {
    this.requireAdmin(token);
    const validation = validateGamificationConfigUpdates(updates);
    if (!validation.valid) {
      throw new StoreError(400, validation.error);
    }
    for (const u of validation.normalized) {
      const row = this.configs.find((c) => c.key === u.key);
      if (row) row.value = u.value;
    }
    return this.configs;
  }

  getMyAuthorApplication(token?: string | null): AuthorApplicationItem | null {
    const user = this.requireUser(token);
    return this.authorApplications.find((a) => a.userId === user.id) || null;
  }

  submitAuthorApplication(
    token: string | null | undefined,
    body: { penName: string; bio: string; experience?: string; sampleWorkTitle?: string; portfolioUrl?: string; sampleWorkLink?: string },
  ): AuthorApplicationItem {
    const user = this.requireUser(token);
    const nowIso = new Date().toISOString();
    const app: AuthorApplicationItem = {
      id: this.nextId('app'),
      userId: user.id,
      penName: body.penName,
      bio: body.bio,
      experience: body.experience || null,
      sampleWorkTitle: body.sampleWorkTitle || null,
      portfolioUrl: body.portfolioUrl || null,
      sampleWorkLink: body.sampleWorkLink || null,
      status: AuthorApplicationStatus.PENDING,
      reviewNote: null,
      reviewedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        level: user.level,
        role: user.role,
      },
      reviewer: null,
    };
    this.authorApplications = [app, ...this.authorApplications.filter((a) => a.userId !== user.id)];
    return app;
  }

  getAuthorApplications(token?: string | null) {
    this.requireAdmin(token);
    return this.authorApplications;
  }

  reviewAuthorApplication(id: string, token: string | null | undefined, body: { decision: 'APPROVED' | 'REJECTED'; reviewNote?: string }) {
    const admin = this.requireAdmin(token);
    const app = this.authorApplications.find((a) => a.id === id);
    if (!app) throw new StoreError(404, 'Không tìm thấy đơn');
    app.status = body.decision === 'APPROVED' ? AuthorApplicationStatus.APPROVED : AuthorApplicationStatus.REJECTED;
    app.reviewNote = body.reviewNote || null;
    app.reviewedAt = new Date().toISOString();
    app.reviewer = { id: admin.id, username: admin.username, displayName: admin.displayName };
    if (body.decision === 'APPROVED') {
      const applicant = this.findUser(app.userId);
      if (applicant) applicant.role = UserRole.AUTHOR;
    }
    return app;
  }

  // ═══════════════════ SUBSCRIPTIONS & ENTITLEMENTS ═══════════════════

  private getActiveSubscriptionRecord(userId: string): InternalUserSubscription | null {
    const nowMs = Date.now();
    return (
      this.subscriptions.find(
        (s) =>
          s.userId === userId &&
          (s.status === SubscriptionStatus.ACTIVE ||
            s.status === SubscriptionStatus.TRIALING ||
            s.status === SubscriptionStatus.CANCELLED) &&
          new Date(s.currentPeriodEnd).getTime() > nowMs,
      ) || null
    );
  }

  getEffectiveEntitlements(userId: string): SubscriptionEntitlements {
    const sub = this.getActiveSubscriptionRecord(userId);
    return resolveUserEntitlements(
      sub
        ? {
            tier: sub.tier,
            status: sub.status,
            currentPeriodEnd: sub.currentPeriodEnd,
          }
        : null,
      this.subscriptionFlags,
    );
  }

  getSubscriptionCatalog(token?: string | null): SubscriptionCatalogResponse {
    const user = this.resolveUserFromToken(token);
    const currentSub = user
      ? this.subscriptions.find((s) => s.userId === user.id) || null
      : null;
    const effectiveEntitlements = user
      ? this.getEffectiveEntitlements(user.id)
      : SUBSCRIPTION_PLAN_CATALOG[SubscriptionTier.FREE].entitlements;

    return {
      flags: {
        ...this.subscriptionFlags,
        enabledTiers: { ...this.subscriptionFlags.enabledTiers },
      },
      plans: [...SUBSCRIPTION_PLAN_LIST],
      currentSubscription: currentSub
        ? {
            id: currentSub.id,
            tier: currentSub.tier,
            billingCycle: currentSub.billingCycle,
            status: currentSub.status,
            provider: currentSub.provider,
            priceVnd: currentSub.priceVnd,
            currentPeriodStart: currentSub.currentPeriodStart,
            currentPeriodEnd: currentSub.currentPeriodEnd,
            cancelAtPeriodEnd: currentSub.cancelAtPeriodEnd,
            freeVipPassesRemaining: currentSub.freeVipPassesRemaining,
            streakShieldsRemaining: currentSub.streakShieldsRemaining,
            createdAt: currentSub.createdAt,
          }
        : null,
      effectiveEntitlements,
      onWaitlist: user ? this.subscriptionWaitlist.has(user.id) : false,
      waitlistCount: this.subscriptionWaitlist.size,
    };
  }

  toggleSubscriptionWaitlist(token?: string | null) {
    const user = this.requireUser(token);
    if (this.subscriptionWaitlist.has(user.id)) {
      this.subscriptionWaitlist.delete(user.id);
      return { onWaitlist: false, waitlistCount: this.subscriptionWaitlist.size };
    }
    this.subscriptionWaitlist.add(user.id);
    return { onWaitlist: true, waitlistCount: this.subscriptionWaitlist.size };
  }

  checkoutSubscription(
    token: string | null | undefined,
    body: { tier: SubscriptionTier; billingCycle?: BillingCycle },
  ) {
    const user = this.requireUser(token);
    const isAdmin = user.role === UserRole.ADMIN;
    if (this.subscriptionFlags.mode === SubscriptionRolloutMode.DISABLED && !isAdmin) {
      throw new StoreError(403, 'Hệ thống gói thành viên hiện đang tạm đóng', 'FORBIDDEN');
    }
    if (this.subscriptionFlags.mode === SubscriptionRolloutMode.PREVIEW && !isAdmin) {
      throw new StoreError(
        403,
        'Gói thành viên đang ở chế độ xem trước. Hãy đăng ký danh sách chờ để nhận thông báo mở bán.',
        'FORBIDDEN',
      );
    }

    const tier = body.tier;
    if (!tier || tier === SubscriptionTier.FREE || !SUBSCRIPTION_PLAN_CATALOG[tier]) {
      throw new StoreError(400, 'Vui lòng chọn gói OWOC Plus, Pro hoặc Ultra hợp lệ');
    }
    if (!this.subscriptionFlags.enabledTiers[tier]) {
      throw new StoreError(400, `Gói ${SUBSCRIPTION_PLAN_CATALOG[tier].name} hiện đang tạm khóa`);
    }

    const billingCycle =
      body.billingCycle === BillingCycle.ANNUAL ? BillingCycle.ANNUAL : BillingCycle.MONTHLY;
    const plan = SUBSCRIPTION_PLAN_CATALOG[tier];
    const priceVnd = getPlanPriceVnd(tier, billingCycle);
    const now = new Date();
    const periodDays = billingCycle === BillingCycle.ANNUAL ? 365 : 30;
    const periodEnd = new Date(now.getTime() + periodDays * 86_400_000);
    const cycleKey = `${tier}:${now.toISOString().slice(0, 7)}`;

    for (const prev of this.subscriptions) {
      if (prev.userId === user.id && prev.status === SubscriptionStatus.ACTIVE) {
        prev.status = SubscriptionStatus.EXPIRED;
      }
    }

    const record: InternalUserSubscription = {
      id: this.nextId('sub'),
      userId: user.id,
      tier,
      billingCycle,
      status: SubscriptionStatus.ACTIVE,
      provider: this.subscriptionFlags.mode === SubscriptionRolloutMode.LIVE ? 'GATEWAY' : 'SANDBOX',
      priceVnd,
      currentPeriodStart: now.toISOString(),
      currentPeriodEnd: periodEnd.toISOString(),
      cancelAtPeriodEnd: false,
      freeVipPassesRemaining: plan.entitlements.reader.monthlyFreeVipPasses,
      streakShieldsRemaining: plan.entitlements.reader.monthlyStreakShields,
      lastStipendCycleKey: cycleKey,
      createdAt: now.toISOString(),
    };
    this.subscriptions.unshift(record);

    const stipend = plan.entitlements.reader.monthlyCoinStipend;
    if (stipend > 0) {
      const step = clampSafeBalance(user.coins, stipend, MAX_SAFE_COIN_BALANCE);
      if (step.appliedDelta > 0) {
        user.coins = step.nextBalance;
        this.transactions.unshift({
          id: this.nextId('tx'),
          userId: user.id,
          currency: 'COIN',
          amount: step.appliedDelta,
          source: 'subscription_stipend',
          sourceId: record.id,
          balanceAfter: user.coins,
          note: `Xu định kỳ gói ${plan.name} (${billingCycle === BillingCycle.ANNUAL ? 'Chu kỳ năm' : 'Chu kỳ tháng'})`,
          createdAt: now.toISOString(),
        });
      }
    }

    return {
      subscription: record,
      effectiveEntitlements: this.getEffectiveEntitlements(user.id),
      user: this.toUserProfile(user),
    };
  }

  setSubscriptionCancelAtPeriodEnd(token: string | null | undefined, cancelAtPeriodEnd: boolean) {
    const user = this.requireUser(token);
    const sub = this.getActiveSubscriptionRecord(user.id);
    if (!sub) {
      throw new StoreError(400, 'Bạn chưa có gói thành viên đang hoạt động');
    }
    sub.cancelAtPeriodEnd = cancelAtPeriodEnd;
    sub.status = cancelAtPeriodEnd ? SubscriptionStatus.CANCELLED : SubscriptionStatus.ACTIVE;
    return {
      subscription: sub,
      effectiveEntitlements: this.getEffectiveEntitlements(user.id),
    };
  }

  simulateSandboxRenewal(token?: string | null) {
    const user = this.requireUser(token);
    if (
      this.subscriptionFlags.mode !== SubscriptionRolloutMode.SANDBOX &&
      user.role !== UserRole.ADMIN
    ) {
      throw new StoreError(403, 'Chỉ hỗ trợ gia hạn giả lập trong chế độ Sandbox');
    }
    const sub = this.getActiveSubscriptionRecord(user.id);
    if (!sub) {
      throw new StoreError(400, 'Không có gói thành viên đang hoạt động để gia hạn');
    }
    const plan = SUBSCRIPTION_PLAN_CATALOG[sub.tier];
    const now = new Date();
    const nextEnd = new Date(new Date(sub.currentPeriodEnd).getTime() + 30 * 86_400_000);
    sub.currentPeriodEnd = nextEnd.toISOString();
    sub.status = SubscriptionStatus.ACTIVE;
    sub.cancelAtPeriodEnd = false;
    sub.freeVipPassesRemaining = plan.entitlements.reader.monthlyFreeVipPasses;
    sub.streakShieldsRemaining = plan.entitlements.reader.monthlyStreakShields;

    const stipend = plan.entitlements.reader.monthlyCoinStipend;
    if (stipend > 0) {
      const step = clampSafeBalance(user.coins, stipend, MAX_SAFE_COIN_BALANCE);
      if (step.appliedDelta > 0) {
        user.coins = step.nextBalance;
        this.transactions.unshift({
          id: this.nextId('tx'),
          userId: user.id,
          currency: 'COIN',
          amount: step.appliedDelta,
          source: 'subscription_stipend',
          sourceId: sub.id,
          balanceAfter: user.coins,
          note: `Gia hạn Sandbox · Xu định kỳ gói ${plan.name}`,
          createdAt: now.toISOString(),
        });
      }
    }

    return {
      subscription: sub,
      user: this.toUserProfile(user),
    };
  }

  getAdminSubscriptionOverview(token?: string | null): AdminSubscriptionOverviewResponse {
    this.requireAdmin(token);
    const nowMs = Date.now();
    const activeSubs = this.subscriptions.filter(
      (s) =>
        (s.status === SubscriptionStatus.ACTIVE ||
          s.status === SubscriptionStatus.TRIALING ||
          s.status === SubscriptionStatus.CANCELLED) &&
        new Date(s.currentPeriodEnd).getTime() > nowMs,
    );

    const activeByTier: Record<SubscriptionTier, number> = {
      [SubscriptionTier.FREE]: 0,
      [SubscriptionTier.PLUS]: 0,
      [SubscriptionTier.PRO]: 0,
      [SubscriptionTier.ULTRA]: 0,
    };
    for (const s of activeSubs) {
      activeByTier[s.tier] = (activeByTier[s.tier] || 0) + 1;
    }

    const pendingWds = this.withdrawals.filter(
      (w) => w.status === WithdrawalStatus.PENDING || w.status === WithdrawalStatus.PROCESSING,
    );

    return {
      flags: {
        ...this.subscriptionFlags,
        enabledTiers: { ...this.subscriptionFlags.enabledTiers },
      },
      stats: {
        totalSubscribers: activeSubs.length,
        activeByTier,
        waitlistCount: this.subscriptionWaitlist.size,
        pendingWithdrawalsCount: pendingWds.length,
        pendingWithdrawalsCoins: pendingWds.reduce((acc, w) => acc + w.grossCoins, 0),
      },
      subscribers: activeSubs
        .map((s) => {
          const u = this.findUser(s.userId);
          if (!u) return null;
          return {
            userId: u.id,
            username: u.username,
            displayName: u.displayName,
            email: u.email,
            role: u.role,
            subscription: {
              id: s.id,
              tier: s.tier,
              billingCycle: s.billingCycle,
              status: s.status,
              provider: s.provider,
              priceVnd: s.priceVnd,
              currentPeriodStart: s.currentPeriodStart,
              currentPeriodEnd: s.currentPeriodEnd,
              cancelAtPeriodEnd: s.cancelAtPeriodEnd,
              freeVipPassesRemaining: s.freeVipPassesRemaining,
              streakShieldsRemaining: s.streakShieldsRemaining,
              createdAt: s.createdAt,
            },
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    };
  }

  updateAdminSubscriptionConfig(
    token: string | null | undefined,
    patch: Partial<SystemSubscriptionFlags>,
  ): SystemSubscriptionFlags {
    this.requireAdmin(token);
    const validModes = Object.values(SubscriptionRolloutMode);
    if (patch.mode && !validModes.includes(patch.mode)) {
      throw new StoreError(400, 'Chế độ kích hoạt gói không hợp lệ');
    }
    this.subscriptionFlags = {
      mode: patch.mode ?? this.subscriptionFlags.mode,
      enabledTiers: {
        ...this.subscriptionFlags.enabledTiers,
        ...(patch.enabledTiers || {}),
        [SubscriptionTier.FREE]: true,
      },
      depositsEnabled:
        typeof patch.depositsEnabled === 'boolean'
          ? patch.depositsEnabled
          : this.subscriptionFlags.depositsEnabled,
      withdrawalsEnabled:
        typeof patch.withdrawalsEnabled === 'boolean'
          ? patch.withdrawalsEnabled
          : this.subscriptionFlags.withdrawalsEnabled,
    };
    return {
      ...this.subscriptionFlags,
      enabledTiers: { ...this.subscriptionFlags.enabledTiers },
    };
  }

  // ═══════════════════ WALLET, DEPOSITS & AUTHOR WITHDRAWALS ═══════════════════

  private canUserWithdraw(user: InternalUser): boolean {
    return (
      user.role === UserRole.AUTHOR ||
      user.role === UserRole.MODERATOR ||
      user.role === UserRole.ADMIN
    );
  }

  private formatWithdrawalItem(w: InternalWithdrawalRequest): WithdrawalRequestItem {
    const pa = this.payoutAccounts.find((a) => a.id === w.payoutAccountId);
    return {
      id: w.id,
      payoutAccount: pa
        ? {
            id: pa.id,
            method: pa.method,
            providerName: pa.providerName,
            accountNumberMasked: pa.accountNumberMasked,
            accountHolder: pa.accountHolder,
          }
        : {
            id: w.payoutAccountId,
            method: PayoutMethod.BANK_TRANSFER,
            providerName: 'Ngân hàng',
            accountNumberMasked: '••••',
            accountHolder: 'Tác giả',
          },
      grossCoins: w.grossCoins,
      feePercent: w.feePercent,
      feeCoins: w.feeCoins,
      netCoins: w.netCoins,
      netVnd: w.netVnd,
      status: w.status,
      reviewNote: w.reviewNote,
      providerRef: w.providerRef,
      createdAt: w.createdAt,
      processedAt: w.processedAt,
    };
  }

  getWalletOverview(token?: string | null): WalletOverviewResponse {
    const user = this.requireUser(token);
    const entitlements = this.getEffectiveEntitlements(user.id);
    const userTx = this.transactions.filter((t) => t.userId === user.id && t.currency === 'COIN');

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    let totalDepositedCoins = 0;
    let totalSpentCoins = 0;
    let totalEarnedRevenueCoins = 0;
    let monthlySpentCoins = 0;
    let monthlyEarnedCoins = 0;

    for (const tx of userTx) {
      const ts = new Date(tx.createdAt);
      if (tx.source === 'wallet_deposit' || tx.source === 'deposit_bonus') {
        totalDepositedCoins += Math.max(0, tx.amount);
      }
      if (tx.amount < 0 && tx.source !== 'author_withdrawal') {
        totalSpentCoins += Math.abs(tx.amount);
        if (ts >= monthStart) monthlySpentCoins += Math.abs(tx.amount);
      }
      if (tx.source === 'author_revenue' && tx.amount > 0) {
        totalEarnedRevenueCoins += tx.amount;
        if (ts >= monthStart) monthlyEarnedCoins += tx.amount;
      }
    }

    const userDeposits = this.depositOrders.filter((d) => d.userId === user.id);
    const userWithdrawals = this.withdrawals.filter((w) => w.userId === user.id);
    const totalWithdrawnVnd = userWithdrawals
      .filter((w) => w.status === WithdrawalStatus.COMPLETED)
      .reduce((acc, w) => acc + w.netVnd, 0);
    const withdrawalsThisMonth = userWithdrawals.filter(
      (w) =>
        new Date(w.createdAt) >= monthStart &&
        w.status !== WithdrawalStatus.CANCELLED &&
        w.status !== WithdrawalStatus.REJECTED,
    ).length;

    const userPayoutAccounts = this.payoutAccounts
      .filter((a) => a.userId === user.id && !a.deletedAt)
      .map(({ accountNumber: _an, deletedAt: _da, userId: _uid, ...rest }) => rest);

    return {
      spendableCoins: user.coins,
      withdrawableCoins: user.withdrawableCoins ?? 0,
      escrowedCoins: user.escrowedCoins ?? 0,
      totalDepositedCoins,
      totalSpentCoins,
      totalEarnedRevenueCoins,
      totalWithdrawnVnd,
      monthlySpentCoins,
      monthlyEarnedCoins,
      canWithdraw: this.canUserWithdraw(user),
      withdrawalsThisMonth,
      flags: {
        ...this.subscriptionFlags,
        enabledTiers: { ...this.subscriptionFlags.enabledTiers },
      },
      entitlements,
      depositPackages: [...DEPOSIT_PACKAGES],
      recentDeposits: userDeposits.slice(0, 20).map(({ userId: _u, idempotencyKey: _ik, ...rest }) => rest),
      recentWithdrawals: userWithdrawals.slice(0, 20).map((w) => this.formatWithdrawalItem(w)),
      payoutAccounts: userPayoutAccounts,
    };
  }

  getBillingAnalytics(token?: string | null): BillingAnalyticsResponse {
    const user = this.requireUser(token);
    const userTx = this.transactions.filter((t) => t.userId === user.id && t.currency === 'COIN');
    const now = new Date();
    const monthlySeries: MonthlyCashflowPoint[] = [];
    const monthMap = new Map<string, MonthlyCashflowPoint>();

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const point: MonthlyCashflowPoint = {
        monthKey,
        label: `T${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`,
        inflowCoins: 0,
        outflowCoins: 0,
        earnedRevenueCoins: 0,
      };
      monthlySeries.push(point);
      monthMap.set(monthKey, point);
    }

    let totalInflowCoins = 0;
    let totalOutflowCoins = 0;
    const categoryMap = new Map<string, SpendingCategoryPoint>();

    for (const tx of userTx) {
      const d = new Date(tx.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthMap.get(key);
      if (tx.amount > 0) {
        totalInflowCoins += tx.amount;
        if (bucket) {
          bucket.inflowCoins += tx.amount;
          if (tx.source === 'author_revenue') bucket.earnedRevenueCoins += tx.amount;
        }
      } else if (tx.amount < 0) {
        const abs = Math.abs(tx.amount);
        totalOutflowCoins += abs;
        if (bucket) bucket.outflowCoins += abs;
        const cat = categoryMap.get(tx.source) || {
          source: tx.source,
          label: getRewardSourceLabel(tx.source),
          coins: 0,
          count: 0,
        };
        cat.coins += abs;
        cat.count += 1;
        categoryMap.set(tx.source, cat);
      }
    }

    return {
      spendableCoins: user.coins,
      withdrawableCoins: user.withdrawableCoins ?? 0,
      escrowedCoins: user.escrowedCoins ?? 0,
      totalInflowCoins,
      totalOutflowCoins,
      totalUnlockedChapters: this.unlocks.filter((u) => u.userId === user.id).length,
      monthlySeries,
      spendingByCategory: Array.from(categoryMap.values()).sort((a, b) => b.coins - a.coins),
    };
  }

  createDepositOrder(
    token: string | null | undefined,
    body: { packageCode: string; paymentMethod?: string; idempotencyKey?: string },
  ) {
    const user = this.requireUser(token);
    if (!this.subscriptionFlags.depositsEnabled) {
      throw new StoreError(403, 'Tính năng nạp Xu hiện đang tạm đóng', 'FORBIDDEN');
    }
    const pkg = DEPOSIT_PACKAGE_MAP[body.packageCode];
    if (!pkg) {
      throw new StoreError(400, 'Gói nạp Xu không hợp lệ');
    }

    if (body.idempotencyKey) {
      const existing = this.depositOrders.find(
        (d) => d.userId === user.id && d.idempotencyKey === body.idempotencyKey,
      );
      if (existing) {
        const { userId: _u, idempotencyKey: _ik, ...rest } = existing;
        return rest;
      }
    }

    const allowedMethods = new Set(['VIETQR', 'MOMO', 'VNPAY', 'CARD', 'SANDBOX']);
    const method = allowedMethods.has((body.paymentMethod || '').toUpperCase())
      ? (body.paymentMethod || 'VIETQR').toUpperCase()
      : 'VIETQR';

    const nowIso = new Date().toISOString();
    const order: InternalDepositOrder = {
      id: this.nextId('dep'),
      userId: user.id,
      packageCode: pkg.code,
      packageLabel: pkg.label,
      amountVnd: pkg.amountVnd,
      baseCoins: pkg.baseCoins,
      bonusCoins: pkg.bonusCoins,
      totalCoins: pkg.baseCoins + pkg.bonusCoins,
      paymentMethod: method,
      provider: this.subscriptionFlags.mode === SubscriptionRolloutMode.LIVE ? 'GATEWAY' : 'SANDBOX',
      status: DepositOrderStatus.PENDING,
      providerRef: `sbx_dep_${crypto.randomBytes(4).toString('hex')}`,
      idempotencyKey: body.idempotencyKey,
      createdAt: nowIso,
      completedAt: null,
    };
    this.depositOrders.unshift(order);
    const { userId: _u, idempotencyKey: _ik, ...rest } = order;
    return rest;
  }

  confirmDepositOrder(
    orderId: string,
    token: string | null | undefined,
    outcome: 'COMPLETED' | 'FAILED' = 'COMPLETED',
  ) {
    const user = this.requireUser(token);
    const order = this.depositOrders.find((d) => d.id === orderId && d.userId === user.id);
    if (!order) throw new StoreError(404, 'Không tìm thấy đơn nạp Xu', 'NOT_FOUND');
    if (order.status !== DepositOrderStatus.PENDING) {
      const { userId: _u, idempotencyKey: _ik, ...rest } = order;
      return { order: rest, user: this.toUserProfile(user) };
    }

    const nowIso = new Date().toISOString();
    if (outcome === 'FAILED') {
      order.status = DepositOrderStatus.FAILED;
      const { userId: _u, idempotencyKey: _ik, ...rest } = order;
      return { order: rest, user: this.toUserProfile(user) };
    }

    order.status = DepositOrderStatus.COMPLETED;
    order.completedAt = nowIso;

    const baseStep = clampSafeBalance(user.coins, order.baseCoins, MAX_SAFE_COIN_BALANCE);
    user.coins = baseStep.nextBalance;
    if (baseStep.appliedDelta > 0) {
      this.transactions.unshift({
        id: this.nextId('tx'),
        userId: user.id,
        currency: 'COIN',
        amount: baseStep.appliedDelta,
        source: 'wallet_deposit',
        sourceId: order.id,
        balanceAfter: user.coins,
        note: `Nạp ${order.baseCoins} Xu (${order.amountVnd.toLocaleString('vi-VN')}đ)`,
        createdAt: nowIso,
      });
    }

    if (order.bonusCoins > 0) {
      const bonusStep = clampSafeBalance(user.coins, order.bonusCoins, MAX_SAFE_COIN_BALANCE);
      user.coins = bonusStep.nextBalance;
      if (bonusStep.appliedDelta > 0) {
        this.transactions.unshift({
          id: this.nextId('tx'),
          userId: user.id,
          currency: 'COIN',
          amount: bonusStep.appliedDelta,
          source: 'deposit_bonus',
          sourceId: order.id,
          balanceAfter: user.coins,
          note: `Thưởng nạp ${order.packageLabel}`,
          createdAt: nowIso,
        });
      }
    }

    const { userId: _u, idempotencyKey: _ik, ...rest } = order;
    return { order: rest, user: this.toUserProfile(user) };
  }

  addPayoutAccount(
    token: string | null | undefined,
    body: {
      method: PayoutMethod;
      providerName: string;
      accountNumber: string;
      accountHolder: string;
      isDefault?: boolean;
    },
  ): PayoutAccountItem {
    const user = this.requireUser(token);
    if (!this.canUserWithdraw(user)) {
      throw new StoreError(403, 'Chỉ tác giả mới có thể thêm tài khoản rút doanh thu', 'FORBIDDEN');
    }
    const validation = validatePayoutAccountInput(body);
    if (!validation.valid) {
      throw new StoreError(400, validation.error || 'Thông tin tài khoản nhận tiền không hợp lệ');
    }
    const activeAccounts = this.payoutAccounts.filter((a) => a.userId === user.id && !a.deletedAt);
    if (activeAccounts.length >= 5) {
      throw new StoreError(400, 'Chỉ được lưu tối đa 5 tài khoản nhận tiền');
    }

    const isDefault = Boolean(body.isDefault) || activeAccounts.length === 0;
    if (isDefault) {
      for (const acc of activeAccounts) acc.isDefault = false;
    }

    const item: InternalPayoutAccount = {
      id: this.nextId('pa'),
      userId: user.id,
      method: body.method,
      providerName: validation.providerName,
      accountNumber: validation.accountNumber,
      accountNumberMasked: maskAccountNumber(validation.accountNumber),
      accountHolder: validation.accountHolder,
      isDefault,
      deletedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.payoutAccounts.unshift(item);
    const { accountNumber: _an, deletedAt: _da, userId: _uid, ...rest } = item;
    return rest;
  }

  deletePayoutAccount(accountId: string, token?: string | null) {
    const user = this.requireUser(token);
    const acc = this.payoutAccounts.find((a) => a.id === accountId && a.userId === user.id && !a.deletedAt);
    if (!acc) throw new StoreError(404, 'Không tìm thấy tài khoản nhận tiền', 'NOT_FOUND');
    acc.deletedAt = new Date().toISOString();
    acc.isDefault = false;
    return { deleted: true };
  }

  createWithdrawalRequest(
    token: string | null | undefined,
    body: { payoutAccountId: string; grossCoins: number; idempotencyKey?: string },
  ) {
    const user = this.requireUser(token);
    if (!this.canUserWithdraw(user)) {
      throw new StoreError(403, 'Chỉ tác giả mới có quyền rút doanh thu Xu', 'FORBIDDEN');
    }
    if (!this.subscriptionFlags.withdrawalsEnabled) {
      throw new StoreError(403, 'Tính năng rút doanh thu hiện đang tạm đóng', 'FORBIDDEN');
    }

    if (body.idempotencyKey) {
      const existing = this.withdrawals.find(
        (w) => w.userId === user.id && w.idempotencyKey === body.idempotencyKey,
      );
      if (existing) {
        return { withdrawal: this.formatWithdrawalItem(existing), user: this.toUserProfile(user) };
      }
    }

    const entitlements = this.getEffectiveEntitlements(user.id);
    const quote = calculateWithdrawalQuote(Number(body.grossCoins), entitlements);
    if (!quote.valid) {
      throw new StoreError(400, quote.error || 'Số Xu rút không hợp lệ');
    }

    const account = this.payoutAccounts.find(
      (a) => a.id === body.payoutAccountId && a.userId === user.id && !a.deletedAt,
    );
    if (!account) {
      throw new StoreError(400, 'Vui lòng chọn tài khoản nhận tiền hợp lệ');
    }

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const usedThisMonth = this.withdrawals.filter(
      (w) =>
        w.userId === user.id &&
        new Date(w.createdAt) >= monthStart &&
        w.status !== WithdrawalStatus.CANCELLED &&
        w.status !== WithdrawalStatus.REJECTED,
    ).length;
    if (usedThisMonth >= entitlements.author.monthlyWithdrawalLimit) {
      throw new StoreError(
        400,
        `Bạn đã đạt giới hạn ${entitlements.author.monthlyWithdrawalLimit} yêu cầu rút tiền trong tháng này`,
      );
    }

    const availableEarned = user.withdrawableCoins ?? 0;
    if (availableEarned < quote.grossCoins) {
      throw new StoreError(
        400,
        `Số dư doanh thu có thể rút không đủ (hiện có ${availableEarned} Xu doanh thu, chỉ Xu kiếm từ chương VIP mới được rút)`,
      );
    }

    const nowIso = new Date().toISOString();
    user.withdrawableCoins = availableEarned - quote.grossCoins;
    user.escrowedCoins = (user.escrowedCoins ?? 0) + quote.grossCoins;

    const req: InternalWithdrawalRequest = {
      id: this.nextId('wd'),
      userId: user.id,
      payoutAccountId: account.id,
      grossCoins: quote.grossCoins,
      feePercent: quote.feePercent,
      feeCoins: quote.feeCoins,
      netCoins: quote.netCoins,
      netVnd: quote.netVnd,
      status: WithdrawalStatus.PENDING,
      idempotencyKey: body.idempotencyKey,
      reviewedBy: null,
      reviewNote: null,
      providerRef: null,
      createdAt: nowIso,
      processedAt: null,
    };
    this.withdrawals.unshift(req);

    this.transactions.unshift({
      id: this.nextId('tx'),
      userId: user.id,
      currency: 'COIN',
      amount: -quote.grossCoins,
      source: 'author_withdrawal',
      sourceId: req.id,
      balanceAfter: user.withdrawableCoins,
      note: `Tạm giữ rút ${quote.grossCoins} Xu doanh thu (${quote.netVnd.toLocaleString('vi-VN')}đ)`,
      createdAt: nowIso,
    });

    return {
      withdrawal: this.formatWithdrawalItem(req),
      user: this.toUserProfile(user),
    };
  }

  cancelWithdrawalRequest(withdrawalId: string, token?: string | null) {
    const user = this.requireUser(token);
    const req = this.withdrawals.find((w) => w.id === withdrawalId && w.userId === user.id);
    if (!req) throw new StoreError(404, 'Không tìm thấy yêu cầu rút tiền', 'NOT_FOUND');
    if (req.status !== WithdrawalStatus.PENDING) {
      throw new StoreError(400, 'Chỉ có thể hủy yêu cầu đang ở trạng thái chờ duyệt');
    }

    const nowIso = new Date().toISOString();
    req.status = WithdrawalStatus.CANCELLED;
    req.processedAt = nowIso;
    user.withdrawableCoins = (user.withdrawableCoins ?? 0) + req.grossCoins;
    user.escrowedCoins = Math.max(0, (user.escrowedCoins ?? 0) - req.grossCoins);

    this.transactions.unshift({
      id: this.nextId('tx'),
      userId: user.id,
      currency: 'COIN',
      amount: req.grossCoins,
      source: 'withdrawal_refund',
      sourceId: req.id,
      balanceAfter: user.withdrawableCoins,
      note: `Hoàn trả ${req.grossCoins} Xu do hủy yêu cầu rút tiền`,
      createdAt: nowIso,
    });

    return {
      withdrawal: this.formatWithdrawalItem(req),
      user: this.toUserProfile(user),
    };
  }

  convertEarningsToSpendable(token: string | null | undefined, amountCoins: number) {
    const user = this.requireUser(token);
    if (!this.canUserWithdraw(user)) {
      throw new StoreError(403, 'Chỉ tác giả mới có doanh thu để chuyển đổi', 'FORBIDDEN');
    }
    const amt = Number(amountCoins);
    if (!Number.isInteger(amt) || amt <= 0) {
      throw new StoreError(400, 'Số Xu chuyển đổi phải là số nguyên dương');
    }
    const available = user.withdrawableCoins ?? 0;
    if (available < amt) {
      throw new StoreError(400, `Số dư doanh thu không đủ (hiện có ${available} Xu)`);
    }

    const nowIso = new Date().toISOString();
    user.withdrawableCoins = available - amt;
    const step = clampSafeBalance(user.coins, amt, MAX_SAFE_COIN_BALANCE);
    user.coins = step.nextBalance;

    this.transactions.unshift({
      id: this.nextId('tx'),
      userId: user.id,
      currency: 'COIN',
      amount: step.appliedDelta,
      source: 'earnings_convert',
      sourceId: null,
      balanceAfter: user.coins,
      note: `Chuyển ${amt} Xu doanh thu sang ví chi tiêu (phí 0%)`,
      createdAt: nowIso,
    });

    return {
      spendableCoins: user.coins,
      withdrawableCoins: user.withdrawableCoins,
      user: this.toUserProfile(user),
    };
  }

  getAdminWithdrawals(token?: string | null, status?: string | null): AdminWithdrawalItem[] {
    this.requireAdmin(token);
    return this.withdrawals
      .filter((w) => !status || status === 'ALL' || w.status === status)
      .map((w) => {
        const u = this.findUser(w.userId);
        return {
          ...this.formatWithdrawalItem(w),
          user: u
            ? {
                id: u.id,
                username: u.username,
                displayName: u.displayName,
                email: u.email,
                role: u.role,
              }
            : {
                id: w.userId,
                username: 'unknown',
                displayName: 'Tác giả',
                email: '',
                role: UserRole.AUTHOR,
              },
        };
      });
  }

  reviewAdminWithdrawal(
    withdrawalId: string,
    token: string | null | undefined,
    body: { action: 'APPROVE' | 'REJECT'; note?: string; providerRef?: string },
  ) {
    const admin = this.requireAdmin(token);
    const req = this.withdrawals.find((w) => w.id === withdrawalId);
    if (!req) throw new StoreError(404, 'Không tìm thấy yêu cầu rút tiền', 'NOT_FOUND');
    if (req.status !== WithdrawalStatus.PENDING && req.status !== WithdrawalStatus.PROCESSING) {
      throw new StoreError(400, 'Yêu cầu rút tiền này đã được xử lý trước đó');
    }

    const author = this.findUser(req.userId);
    const nowIso = new Date().toISOString();
    req.reviewedBy = admin.id;
    req.processedAt = nowIso;

    if (body.action === 'APPROVE') {
      req.status = WithdrawalStatus.COMPLETED;
      req.reviewNote = (body.note || '').trim() || 'Đã duyệt và giải ngân thành công';
      req.providerRef = (body.providerRef || '').trim() || `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      if (author) {
        author.escrowedCoins = Math.max(0, (author.escrowedCoins ?? 0) - req.grossCoins);
      }
      return this.formatWithdrawalItem(req);
    }

    req.status = WithdrawalStatus.REJECTED;
    req.reviewNote = (body.note || '').trim() || 'Yêu cầu rút tiền bị từ chối';
    if (author) {
      author.withdrawableCoins = (author.withdrawableCoins ?? 0) + req.grossCoins;
      author.escrowedCoins = Math.max(0, (author.escrowedCoins ?? 0) - req.grossCoins);
      this.transactions.unshift({
        id: this.nextId('tx'),
        userId: author.id,
        currency: 'COIN',
        amount: req.grossCoins,
        source: 'withdrawal_refund',
        sourceId: req.id,
        balanceAfter: author.withdrawableCoins,
        note: `Hoàn trả Xu rút tiền: ${req.reviewNote}`,
        createdAt: nowIso,
      });
    }
    return this.formatWithdrawalItem(req);
  }
}

export function createMockApiStore(): MockApiStore {
  return new MockApiStore();
}

const globalForMockStore = globalThis as unknown as { __owocMockStore?: MockApiStore };

export function getMockApiStore(): MockApiStore {
  if (!globalForMockStore.__owocMockStore) {
    globalForMockStore.__owocMockStore = new MockApiStore();
  }
  return globalForMockStore.__owocMockStore;
}
