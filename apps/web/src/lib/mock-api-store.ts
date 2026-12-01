import {
  ApprovalStatus,
  AuthorApplicationStatus,
  CULTIVATION_REALMS,
  ComicStatus,
  ComicType,
  ContentRating,
  ModerationTargetType,
  NewsCategory,
  NotificationType,
  QuestAction,
  QuestType,
  ReadingListStatus,
  ReportReason,
  ReportResolutionAction,
  ReportStatus,
  ReportTargetType,
  UserRole,
  getCultivationInfo,
  normalizeSearchText,
  xpRequiredForLevel,
  type AuthorApplicationItem,
  type BookmarkItem,
  type ChapterDetail,
  type ChapterPurchaseItem,
  type ChapterSummary,
  type ComicDetail,
  type ComicSummary,
  type CommentItem,
  type GenreItem,
  type HistoryItem,
  type ModerationItem,
  type NewsItem,
  type NotificationItem,
  type PageItem,
  type PaginationMeta,
  type PublicUser,
  type PurchaseHistoryResponse,
  type QuestItem,
  type RatingBreakdown,
  type RatingItem,
  type ReportItem,
  type ReportListMeta,
  type RewardTransactionItem,
  type UserProfile,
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
  bannedReason?: string | null;
  bannedUntil?: string | null;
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

function isSameUtcDate(isoA: string | null | undefined, dateB: Date): boolean {
  if (!isoA) return false;
  const d = new Date(isoA);
  return (
    d.getUTCFullYear() === dateB.getUTCFullYear() &&
    d.getUTCMonth() === dateB.getUTCMonth() &&
    d.getUTCDate() === dateB.getUTCDate()
  );
}

export class MockApiStore {
  private seq = 100;
  private users: InternalUser[] = [];
  private tokens = new Map<string, string>(); // token -> userId
  private refreshTokens = new Map<string, string>(); // refreshToken -> userId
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
      { id: 'tx-1', userId: 'user-reader-1', currency: 'COIN', amount: 30, source: 'welcome_bonus', sourceId: null, balanceAfter: 30, note: 'Quà tặng gia nhập OWOC', createdAt: ago(86400000 * 5) },
      { id: 'tx-2', userId: 'user-reader-1', currency: 'XP', amount: 15, source: 'daily_checkin', sourceId: null, balanceAfter: 5100, note: 'Điểm danh chuỗi 3 ngày', createdAt: ago(86400000) },
      { id: 'tx-3', userId: 'user-reader-1', currency: 'COIN', amount: 10, source: 'quest_claim', sourceId: 'quest-2', balanceAfter: 120, note: 'Hoàn thành nhiệm vụ Đọc 3 chương', createdAt: ago(43200000) },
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
    return {
      ...rest,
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
    const uid = this.tokens.get(clean);
    if (uid) return this.findUser(uid);
    // Support deterministic mock token format `mock_<userId>_...` across dev reloads
    const match = /^mock_([^_]+(?:-[^_]+)*)_/.exec(clean);
    if (match) return this.findUser(match[1]);
    return null;
  }

  private requireUser(token?: string | null): InternalUser {
    const u = this.resolveUserFromToken(token);
    if (!u) throw new StoreError(401, 'Vui lòng đăng nhập để tiếp tục', 'UNAUTHORIZED');
    if (u.isBanned) throw new StoreError(403, 'Tài khoản của bạn đang bị khóa', 'FORBIDDEN');
    return u;
  }

  private issueTokens(userId: string) {
    const accessToken = `mock_${userId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const refreshToken = `rt_${userId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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
    let uid = this.refreshTokens.get(refreshCookie);
    if (!uid) {
      const m = /^rt_([^_]+(?:-[^_]+)*)_/.exec(refreshCookie);
      if (m) uid = m[1];
    }
    const user = this.findUser(uid);
    if (!user || user.isBanned) throw new StoreError(401, 'Phiên đăng nhập hết hạn', 'INVALID_REFRESH');
    const tokens = this.issueTokens(user.id);
    return {
      user: this.toUserProfile(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
    };
  }

  logout(token?: string | null, refreshCookie?: string | null) {
    if (token) this.tokens.delete(token.replace(/^Bearer\s+/i, '').trim());
    if (refreshCookie) this.refreshTokens.delete(refreshCookie);
    return { loggedOut: true };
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

  unlockChapter(chapterId: string, token?: string | null) {
    const user = this.requireUser(token);
    const ch = this.chapters.find((x) => x.id === chapterId && !x.deletedAt);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương', 'NOT_FOUND');
    const comic = this.comics.find((c) => c.id === ch.comicId);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện', 'NOT_FOUND');

    if (!ch.isPremium || ch.priceCoins <= 0) return { unlocked: true, alreadyUnlocked: true };
    if (this.unlocks.some((u) => u.userId === user.id && u.chapterId === ch.id)) {
      return { unlocked: true, alreadyUnlocked: true };
    }
    if (user.coins < ch.priceCoins) {
      throw new StoreError(400, `Số dư Xu không đủ (cần ${ch.priceCoins} Xu, hiện có ${user.coins} Xu)`, 'INSUFFICIENT_COINS');
    }

    const nowIso = new Date().toISOString();
    user.coins -= ch.priceCoins;
    this.unlocks.unshift({
      id: this.nextId('unlock'),
      userId: user.id,
      chapterId: ch.id,
      coinsSpent: ch.priceCoins,
      createdAt: nowIso,
    });
    this.transactions.unshift({
      id: this.nextId('tx'),
      userId: user.id,
      currency: 'COIN',
      amount: -ch.priceCoins,
      source: 'unlock_chapter',
      sourceId: ch.id,
      balanceAfter: user.coins,
      note: `Mở khóa ${comic.title} — Chương ${ch.number}`,
      createdAt: nowIso,
    });

    const author = this.findUser(comic.authorId);
    if (author && author.id !== user.id) {
      const share = Math.round((ch.priceCoins * this.getConfigValue('author_revenue_percent', 70)) / 100);
      if (share > 0) {
        author.coins += share;
        this.transactions.unshift({
          id: this.nextId('tx'),
          userId: author.id,
          currency: 'COIN',
          amount: share,
          source: 'author_revenue',
          sourceId: ch.id,
          balanceAfter: author.coins,
          note: `Doanh thu VIP từ ${comic.title} — Chương ${ch.number}`,
          createdAt: nowIso,
        });
      }
    }

    return { unlocked: true, coinsSpent: ch.priceCoins, remainingCoins: user.coins };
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

  private awardXpAndCoins(user: InternalUser, xp: number, coins: number, source: string, note: string, sourceId: string | null = null) {
    const nowIso = new Date().toISOString();
    if (xp > 0) {
      user.experience += xp;
      user.totalExperience += xp;
      while (user.experience >= xpRequiredForLevel(user.level)) {
        user.experience -= xpRequiredForLevel(user.level);
        user.level += 1;
        const lvlCoins = this.getConfigValue('coin_level_up', 15);
        user.coins += lvlCoins;
        this.transactions.unshift({
          id: this.nextId('tx'),
          userId: user.id,
          currency: 'COIN',
          amount: lvlCoins,
          source: 'level_up',
          sourceId: String(user.level),
          balanceAfter: user.coins,
          note: `Đột phá lên Cấp ${user.level}`,
          createdAt: nowIso,
        });
      }
      this.transactions.unshift({
        id: this.nextId('tx'),
        userId: user.id,
        currency: 'XP',
        amount: xp,
        source,
        sourceId,
        balanceAfter: user.totalExperience,
        note,
        createdAt: nowIso,
      });
    }
    if (coins > 0) {
      user.coins += coins;
      this.transactions.unshift({
        id: this.nextId('tx'),
        userId: user.id,
        currency: 'COIN',
        amount: coins,
        source,
        sourceId,
        balanceAfter: user.coins,
        note,
        createdAt: nowIso,
      });
    }
  }

  private bumpQuestProgress(user: InternalUser, action: QuestAction, delta = 1) {
    for (const q of this.quests) {
      if (q.action !== action) continue;
      let prog = this.questProgress.find((p) => p.userId === user.id && p.questId === q.id);
      if (!prog) {
        prog = { userId: user.id, questId: q.id, progress: 0, isCompleted: false, claimedAt: null };
        this.questProgress.push(prog);
      }
      if (q.action === QuestAction.REACH_LEVEL) {
        prog.progress = Math.min(q.targetCount, user.level);
      } else {
        prog.progress = Math.min(q.targetCount, prog.progress + delta);
      }
      if (prog.progress >= q.targetCount) prog.isCompleted = true;
    }
  }

  private buildQuestsForUser(user?: InternalUser | null): QuestItem[] {
    return this.quests.map((q) => {
      const prog = user ? this.questProgress.find((p) => p.userId === user.id && p.questId === q.id) : null;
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
    const checkedInToday = isSameUtcDate(user.lastStreakDate, new Date());
    return {
      profile: {
        displayName: user.displayName,
        coins: user.coins,
        experience: user.experience,
        totalExperience: user.totalExperience,
        level: user.level,
        loginStreak: user.loginStreak,
        chaptersReadCount: user.chaptersReadCount,
        checkedInToday,
      },
      quests: this.buildQuestsForUser(user),
      recentTransactions: this.transactions.filter((t) => t.userId === user.id).slice(0, 15),
      realms: CULTIVATION_REALMS,
    };
  }

  checkIn(token?: string | null) {
    const user = this.requireUser(token);
    const now = new Date();
    if (isSameUtcDate(user.lastStreakDate, now)) {
      return { alreadyCheckedIn: true, xpEarned: 0, coinsEarned: 0, loginStreak: user.loginStreak };
    }
    const maxStreak = this.getConfigValue('streak_max_days', 7);
    const nextStreak = (user.loginStreak % maxStreak) + 1;
    user.loginStreak = nextStreak;
    user.longestStreak = Math.max(user.longestStreak, nextStreak);
    user.lastStreakDate = now.toISOString();

    const xpEarned =
      this.getConfigValue('xp_daily_login', 15) +
      (nextStreak - 1) * this.getConfigValue('xp_streak_bonus', 5);
    const coinsEarned =
      this.getConfigValue('coin_daily_login', 5) +
      (nextStreak === maxStreak ? this.getConfigValue('coin_streak_7_bonus', 25) : 0);

    this.awardXpAndCoins(user, xpEarned, coinsEarned, 'daily_checkin', `Điểm danh chuỗi ${nextStreak} ngày`);
    this.bumpQuestProgress(user, QuestAction.DAILY_CHECK_IN, 1);

    return { alreadyCheckedIn: false, xpEarned, coinsEarned, loginStreak: nextStreak };
  }

  claimQuest(questId: string, token?: string | null) {
    const user = this.requireUser(token);
    const q = this.quests.find((x) => x.id === questId);
    if (!q) throw new StoreError(404, 'Không tìm thấy nhiệm vụ', 'NOT_FOUND');

    let prog = this.questProgress.find((p) => p.userId === user.id && p.questId === q.id);
    const effectiveProgress =
      q.action === QuestAction.REACH_LEVEL ? Math.min(q.targetCount, user.level) : prog?.progress ?? 0;
    if (effectiveProgress < q.targetCount) {
      throw new StoreError(400, 'Bạn chưa hoàn thành nhiệm vụ này');
    }
    if (prog?.claimedAt) {
      throw new StoreError(400, 'Bạn đã nhận thưởng nhiệm vụ này rồi');
    }
    if (!prog) {
      prog = { userId: user.id, questId: q.id, progress: effectiveProgress, isCompleted: true, claimedAt: null };
      this.questProgress.push(prog);
    }
    prog.claimedAt = new Date().toISOString();
    this.awardXpAndCoins(user, q.rewardXp, q.rewardCoins, 'quest_claim', `Thưởng nhiệm vụ: ${q.title}`, q.id);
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
    if (!comicId && body.chapterId) {
      comicId = this.chapters.find((c) => c.id === body.chapterId)?.comicId;
    }
    if (!comicId) throw new StoreError(400, 'Thiếu comicId');

    const nowIso = new Date().toISOString();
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
    this.awardXpAndCoins(user, this.getConfigValue('xp_comment', 5), 0, 'comment_reward', 'Bình luận truyện', cm.id);
    this.bumpQuestProgress(user, QuestAction.POST_COMMENT, 1);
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
      this.awardXpAndCoins(
        user,
        this.getConfigValue('xp_rate', 15),
        this.getConfigValue('coin_rate', 5),
        'rating_reward',
        'Đánh giá bộ truyện',
        comicId,
      );
      this.bumpQuestProgress(user, QuestAction.RATE_COMIC, 1);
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
      this.awardXpAndCoins(user, this.getConfigValue('xp_bookmark', 5), 0, 'bookmark', 'Lưu truyện vào tủ sách', comicId);
      this.bumpQuestProgress(user, QuestAction.ADD_BOOKMARK, 1);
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
    const nowIso = new Date().toISOString();
    const existing = this.history.find((h) => h.userId === user.id && h.chapterId === body.chapterId);
    const totalPages = body.totalPages || 6;
    const lastPage = Math.max(1, body.lastPage || 1);
    const isCompleted = lastPage >= totalPages;

    if (existing) {
      existing.lastPage = lastPage;
      existing.totalPages = totalPages;
      existing.isCompleted = existing.isCompleted || isCompleted;
      existing.readingTimeSeconds += body.readingTimeSeconds || 0;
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
        readingTimeSeconds: body.readingTimeSeconds || 10,
        readAt: nowIso,
      });
      user.chaptersReadCount += 1;
      this.awardXpAndCoins(
        user,
        this.getConfigValue('xp_read_chapter', 10),
        this.getConfigValue('coin_read_chapter', 2),
        'read_chapter',
        'Đọc chương truyện mới',
        body.chapterId,
      );
      this.bumpQuestProgress(user, QuestAction.READ_CHAPTERS, 1);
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
    if (typeof body.bannerPosition === 'number') user.bannerPosition = body.bannerPosition;
    return this.toUserProfile(user);
  }

  followUser(targetId: string, token?: string | null) {
    const user = this.requireUser(token);
    if (user.id === targetId) throw new StoreError(400, 'Không thể tự theo dõi chính mình');
    if (!this.follows.some((f) => f.followerId === user.id && f.followingId === targetId)) {
      this.follows.push({ followerId: user.id, followingId: targetId });
      this.bumpQuestProgress(user, QuestAction.FOLLOW_AUTHOR, 1);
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
    const user = this.requireUser(token);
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
    this.requireUser(token);
    const comic = this.comics.find((c) => c.id === comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện');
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
    const user = this.requireUser(token);
    const comic = this.comics.find((c) => c.id === comicId && !c.deletedAt);
    if (!comic) throw new StoreError(404, 'Không tìm thấy truyện');
    const autoApproved = user.isTrusted || user.role === UserRole.ADMIN;
    comic.approvalStatus = autoApproved ? ApprovalStatus.APPROVED : ApprovalStatus.PENDING_APPROVAL;
    if (autoApproved && !comic.publishedAt) comic.publishedAt = new Date().toISOString();
    this.recomputeGenreCounts();
    return { autoApproved, approvalStatus: comic.approvalStatus };
  }

  deleteComic(comicId: string, token?: string | null) {
    this.requireUser(token);
    const comic = this.comics.find((c) => c.id === comicId && !c.deletedAt);
    if (comic) comic.deletedAt = new Date().toISOString();
    this.recomputeGenreCounts();
    return { deleted: true };
  }

  createChapter(
    comicId: string,
    token: string | null | undefined,
    body: { number: number; title?: string; isPremium?: boolean; priceCoins?: number },
  ) {
    this.requireUser(token);
    const nowIso = new Date().toISOString();
    const id = this.nextId('ch');
    const ch: InternalChapter = {
      id,
      comicId,
      number: Number(body.number) || 1,
      title: body.title || null,
      isPremium: Boolean(body.isPremium),
      priceCoins: body.isPremium ? Number(body.priceCoins) || 10 : 0,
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
    this.requireUser(token);
    const ch = this.chapters.find((x) => x.id === chapterId && !x.deletedAt);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương');
    if (body.title !== undefined) ch.title = body.title || null;
    if (typeof body.isPremium === 'boolean') ch.isPremium = body.isPremium;
    if (typeof body.priceCoins === 'number') ch.priceCoins = body.priceCoins;
    ch.updatedAt = new Date().toISOString();
    return this.toChapterSummary(ch);
  }

  publishChapter(chapterId: string, token?: string | null) {
    const user = this.requireUser(token);
    const ch = this.chapters.find((x) => x.id === chapterId && !x.deletedAt);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương');
    const autoApproved = user.isTrusted || user.role === UserRole.ADMIN;
    ch.approvalStatus = autoApproved ? ApprovalStatus.APPROVED : ApprovalStatus.PENDING_APPROVAL;
    if (autoApproved) {
      ch.publishedAt = new Date().toISOString();
      const comic = this.comics.find((c) => c.id === ch.comicId);
      if (comic) comic.lastChapterAt = ch.publishedAt;
    }
    return { autoApproved };
  }

  deleteChapter(chapterId: string, token?: string | null) {
    this.requireUser(token);
    const ch = this.chapters.find((x) => x.id === chapterId);
    if (ch) ch.deletedAt = new Date().toISOString();
    return { deleted: true };
  }

  reorderPages(chapterId: string, token: string | null | undefined, orders: Array<{ pageId: string; newOrder: number }>) {
    this.requireUser(token);
    const ch = this.chapters.find((x) => x.id === chapterId);
    if (!ch) throw new StoreError(404, 'Không tìm thấy chương');
    const map = new Map(orders.map((o) => [o.pageId, o.newOrder]));
    ch.pages = ch.pages
      .map((p) => ({ ...p, pageNumber: map.get(p.id) ?? p.pageNumber }))
      .sort((a, b) => a.pageNumber - b.pageNumber);
    return { reordered: true };
  }

  deletePage(chapterId: string, pageId: string, token?: string | null) {
    this.requireUser(token);
    const ch = this.chapters.find((x) => x.id === chapterId);
    if (ch) {
      ch.pages = ch.pages
        .filter((p) => p.id !== pageId)
        .map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
    }
    return { deleted: true };
  }

  createNews(token: string | null | undefined, body: Partial<NewsItem> & { title: string; content: string }) {
    const user = this.requireUser(token);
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
      isPinned: Boolean(body.isPinned),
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
    const user = this.requireUser(token);
    const item = this.news.find((n) => n.id === id && !n.deletedAt);
    if (!item) throw new StoreError(404, 'Không tìm thấy bài viết');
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
    this.requireUser(token);
    const item = this.news.find((n) => n.id === id);
    if (item) item.deletedAt = new Date().toISOString();
    return { deleted: true };
  }

  getModerationPending(token?: string | null): ModerationItem[] {
    this.requireUser(token);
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
    const mod = this.requireUser(token);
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
    this.requireUser(token);
    return this.moderationLogs.map((l) => ({
      ...l,
      moderator: { displayName: this.findUser(l.moderatorId)?.displayName || 'Admin' },
    }));
  }

  getReports(token: string | null | undefined, query: URLSearchParams): { data: ReportItem[]; meta: ReportListMeta } {
    this.requireUser(token);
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
    const mod = this.requireUser(token);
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
    this.requireUser(token);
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
    this.requireUser(token);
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
    this.requireUser(token);
    const u = this.findUser(targetId);
    if (!u) throw new StoreError(404, 'Không tìm thấy tài khoản');
    u.role = role;
    return { updated: true };
  }

  updateUserTrust(targetId: string, isTrusted: boolean, token?: string | null) {
    this.requireUser(token);
    const u = this.findUser(targetId);
    if (!u) throw new StoreError(404, 'Không tìm thấy tài khoản');
    u.isTrusted = isTrusted;
    return { updated: true };
  }

  updateUserBan(targetId: string, isBanned: boolean, token?: string | null) {
    this.requireUser(token);
    const u = this.findUser(targetId);
    if (!u) throw new StoreError(404, 'Không tìm thấy tài khoản');
    u.isBanned = isBanned;
    return { updated: true };
  }

  createGenre(token: string | null | undefined, body: { name: string; icon?: string }) {
    this.requireUser(token);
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
    this.requireUser(token);
    this.genres = this.genres.filter((g) => g.id !== genreId);
    return { deleted: true };
  }

  getConfigs() {
    return this.configs;
  }

  updateConfigs(token: string | null | undefined, updates: Array<{ key: string; value: number }>) {
    this.requireUser(token);
    for (const u of updates) {
      const row = this.configs.find((c) => c.key === u.key);
      if (row && Number.isFinite(u.value)) row.value = Math.round(u.value);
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
    this.requireUser(token);
    return this.authorApplications;
  }

  reviewAuthorApplication(id: string, token: string | null | undefined, body: { decision: 'APPROVED' | 'REJECTED'; reviewNote?: string }) {
    const admin = this.requireUser(token);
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
