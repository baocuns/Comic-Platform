import {
  Injectable,
  Logger,
  OnModuleInit,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { NotificationType, Prisma, QuestAction, QuestType } from '@prisma/client';
import {
  CULTIVATION_REALMS,
  DAILY_REWARD_CAPS,
  MAX_SAFE_COIN_BALANCE,
  applyXpMultiplier,
  calculateDailyCheckIn,
  calculateLevelProgression,
  clampSafeBalance,
  getCultivationInfo,
  getVnPeriodKeys,
  validateGamificationConfigUpdates,
  type DailyCappedSource,
} from 'shared';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { NotificationService } from '../notification/notification.service';
import { SubscriptionService } from '../subscription/subscription.service';

export type RewardSource =
  | 'welcome_bonus'
  | 'daily_login'
  | 'streak_bonus'
  | 'read_chapter'
  | 'comment'
  | 'rate'
  | 'bookmark'
  | 'follow'
  | 'quest_claim'
  | 'level_up'
  | 'unlock_chapter'
  | 'author_revenue'
  | 'admin_grant';

interface ConfigDefaultItem {
  value: number;
  label: string;
  description: string;
}

const CONFIG_CACHE_TTL_MS = 30_000;
const COMMENT_REWARD_COOLDOWN_SECONDS = 15;

const DEFAULT_CONFIG: Record<string, ConfigDefaultItem> = {
  xp_daily_login: { value: 15, label: 'XP Điểm danh ngày', description: 'Kinh nghiệm nhận được mỗi ngày điểm danh' },
  coin_daily_login: { value: 5, label: 'Xu Điểm danh ngày', description: 'Linh thạch/Xu nhận được mỗi ngày điểm danh' },
  xp_streak_bonus: { value: 5, label: 'XP Thưởng chuỗi ngày', description: 'XP cộng thêm theo từng ngày trong chuỗi' },
  coin_streak_7_bonus: { value: 25, label: 'Xu Thưởng mốc 7 ngày', description: 'Xu thưởng thêm khi đạt chuỗi 7 ngày liên tiếp' },
  streak_max_days: { value: 7, label: 'Số ngày chuỗi tối đa', description: 'Chu kỳ tối đa tính thưởng chuỗi điểm danh' },
  xp_read_chapter: { value: 10, label: 'XP Đọc chương', description: 'Kinh nghiệm nhận khi đọc xong chương mới' },
  coin_read_chapter: { value: 2, label: 'Xu Đọc chương', description: 'Xu nhận khi đọc chương lần đầu' },
  xp_comment: { value: 5, label: 'XP Bình luận', description: 'Kinh nghiệm nhận khi gửi bình luận' },
  xp_rate: { value: 15, label: 'XP Đánh giá truyện', description: 'Kinh nghiệm nhận khi đánh giá truyện lần đầu' },
  coin_rate: { value: 5, label: 'Xu Đánh giá truyện', description: 'Xu nhận khi đánh giá truyện lần đầu' },
  xp_bookmark: { value: 5, label: 'XP Lưu truyện', description: 'Kinh nghiệm nhận khi theo dõi truyện mới' },
  xp_follow: { value: 5, label: 'XP Theo dõi thành viên', description: 'Kinh nghiệm nhận khi theo dõi tác giả/đạo hữu' },
  coin_level_up: { value: 15, label: 'Xu Thăng cấp', description: 'Xu thưởng mỗi lần thăng 1 cấp tu vi' },
  coin_welcome: { value: 30, label: 'Xu Tân thủ', description: 'Xu tặng khi đăng ký tài khoản mới' },
  author_revenue_percent: { value: 70, label: 'Tỷ lệ chia sẻ tác giả (%)', description: 'Phần trăm doanh thu Xu chuyển cho tác giả khi độc giả mở khóa chương' },
};

interface AwardOutcome {
  updatedUser: {
    id: string;
    level: number;
    experience: number;
    totalExperience: number;
    coins: number;
    loginStreak: number;
  };
  oldLevel: number;
  newLevel: number;
  levelUpCoins: number;
}

interface AwardInTxOptions {
  idempotencyPrefix?: string;
  incrementChaptersRead?: boolean;
}

@Injectable()
export class GamificationService implements OnModuleInit {
  private readonly logger = new Logger(GamificationService.name);
  private configCache = new Map<string, number>();
  private configLoadedAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly notificationService: NotificationService,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  async onModuleInit() {
    await this.seedDefaults();
    await this.loadConfig();
  }

  private async seedDefaults() {
    for (const [key, item] of Object.entries(DEFAULT_CONFIG)) {
      await this.prisma.gamificationConfig.upsert({
        where: { key },
        update: {},
        create: {
          key,
          value: item.value,
          label: item.label,
          description: item.description,
        },
      });
    }
  }

  private async loadConfig() {
    const rows = await this.prisma.gamificationConfig.findMany();
    this.configCache.clear();
    for (const row of rows) {
      this.configCache.set(row.key, row.value);
    }
    this.configLoadedAt = Date.now();
    await this.redis
      .set('gamification:config', Object.fromEntries(this.configCache.entries()), 300)
      .catch(() => {});
    this.logger.log(`Loaded ${this.configCache.size} gamification config entries`);
  }

  async ensureConfigFresh() {
    if (Date.now() - this.configLoadedAt < CONFIG_CACHE_TTL_MS && this.configCache.size > 0) {
      return;
    }
    try {
      const cached = await this.redis.get<Record<string, number>>('gamification:config');
      if (cached && typeof cached === 'object') {
        this.configCache.clear();
        for (const [k, v] of Object.entries(cached)) {
          if (typeof v === 'number' && Number.isFinite(v)) {
            this.configCache.set(k, Math.floor(v));
          }
        }
        this.configLoadedAt = Date.now();
        return;
      }
    } catch {
      // Fallback to DB below
    }
    await this.loadConfig().catch(() => {});
  }

  getConfigValue(key: string, fallback = 0): number {
    return this.configCache.get(key) ?? DEFAULT_CONFIG[key]?.value ?? fallback;
  }

  async getAllConfig() {
    return this.prisma.gamificationConfig.findMany({ orderBy: { key: 'asc' } });
  }

  async updateConfigValues(updates: Array<{ key: string; value: number }>) {
    const validation = validateGamificationConfigUpdates(updates);
    if (!validation.valid) {
      throw new BadRequestException(validation.error);
    }

    await this.prisma.$transaction(
      validation.normalized.map((u) =>
        this.prisma.gamificationConfig.updateMany({
          where: { key: u.key },
          data: { value: u.value },
        }),
      ),
    );
    await this.loadConfig();
    return this.getAllConfig();
  }

  private getPeriodKey(type: QuestType, now = new Date()): string {
    const { dailyPeriodKey, weeklyPeriodKey } = getVnPeriodKeys(now);
    if (type === QuestType.DAILY) return dailyPeriodKey;
    if (type === QuestType.WEEKLY) return weeklyPeriodKey;
    return 'lifetime';
  }

  private isUniqueConstraintError(err: unknown): boolean {
    return (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'P2002'
    );
  }

  // ── Core atomic reward engine ──

  private async syncLevelQuestsInTx(tx: Prisma.TransactionClient, userId: string, level: number) {
    const quests = await tx.questDefinition.findMany({
      where: { isActive: true, action: QuestAction.REACH_LEVEL },
    });

    for (const quest of quests) {
      const periodKey = this.getPeriodKey(quest.type);
      const progress = Math.min(quest.targetCount, level);
      const isCompleted = level >= quest.targetCount;
      const id = crypto.randomUUID();

      await tx.$executeRaw`
        INSERT INTO user_quest_progress (id, user_id, quest_id, period_key, progress, is_completed, updated_at)
        VALUES (${id}::uuid, ${userId}::uuid, ${quest.id}::uuid, ${periodKey}, ${progress}, ${isCompleted}, NOW())
        ON CONFLICT (user_id, quest_id, period_key)
        DO UPDATE SET
          progress = GREATEST(user_quest_progress.progress, ${progress}),
          is_completed = (user_quest_progress.is_completed OR ${isCompleted}),
          updated_at = NOW()
        WHERE user_quest_progress.claimed_at IS NULL
      `;
    }
  }

  private async awardInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    xpAmount: number,
    coinAmount: number,
    source: RewardSource,
    sourceId?: string,
    note?: string,
    options?: AwardInTxOptions,
  ): Promise<AwardOutcome | null> {
    const baseXpDelta = Number.isFinite(xpAmount) ? Math.max(0, Math.floor(xpAmount)) : 0;
    const entitlements =
      baseXpDelta > 0
        ? await this.subscriptionService.getEffectiveEntitlements(userId).catch(() => null)
        : null;
    const safeXpDelta =
      baseXpDelta > 0 && entitlements
        ? applyXpMultiplier(baseXpDelta, entitlements.reader.xpMultiplier)
        : baseXpDelta;
    const safeCoinDelta = Number.isFinite(coinAmount) ? Math.max(0, Math.floor(coinAmount)) : 0;
    if (safeXpDelta <= 0 && safeCoinDelta <= 0) return null;

    const [existingUser] = await tx.$queryRaw<
      Array<{ level: number; experience: number; total_experience: number; coins: number }>
    >`SELECT level, experience, total_experience, coins FROM users WHERE id = ${userId}::uuid FOR UPDATE`;

    if (!existingUser) return null;

    const progression = calculateLevelProgression({
      level: existingUser.level,
      experience: existingUser.experience,
      totalExperience: existingUser.total_experience,
      xpDelta: safeXpDelta,
      coinLevelUp: this.getConfigValue('coin_level_up', 15),
    });

    const primaryCoinStep = clampSafeBalance(existingUser.coins, safeCoinDelta, MAX_SAFE_COIN_BALANCE);
    const levelCoinStep = clampSafeBalance(
      primaryCoinStep.nextBalance,
      progression.levelUpCoins,
      MAX_SAFE_COIN_BALANCE,
    );

    const updatedUser = await tx.user.update({
      where: { id: userId },
      data: {
        experience: progression.experience,
        totalExperience: progression.totalExperience,
        level: progression.level,
        coins: levelCoinStep.nextBalance,
        ...(options?.incrementChaptersRead ? { chaptersReadCount: { increment: 1 } } : {}),
      },
      select: {
        id: true,
        level: true,
        experience: true,
        totalExperience: true,
        coins: true,
        loginStreak: true,
      },
    });

    const prefix = options?.idempotencyPrefix;
    const logs: Prisma.RewardTransactionCreateManyInput[] = [];

    if (progression.appliedXpDelta > 0) {
      logs.push({
        userId,
        currency: 'XP',
        amount: progression.appliedXpDelta,
        source,
        sourceId,
        idempotencyKey: prefix ? `${prefix}:xp` : undefined,
        balanceAfter: progression.totalExperience,
        note,
      });
    }

    if (primaryCoinStep.appliedDelta > 0) {
      logs.push({
        userId,
        currency: 'COIN',
        amount: primaryCoinStep.appliedDelta,
        source,
        sourceId,
        idempotencyKey: prefix ? `${prefix}:coin` : undefined,
        balanceAfter: primaryCoinStep.nextBalance,
        note,
      });
    }

    if (levelCoinStep.appliedDelta > 0) {
      logs.push({
        userId,
        currency: 'COIN',
        amount: levelCoinStep.appliedDelta,
        source: 'level_up',
        sourceId: String(progression.level),
        idempotencyKey: prefix ? `${prefix}:lvl:${progression.level}` : undefined,
        balanceAfter: levelCoinStep.nextBalance,
        note: `Thăng cấp tu vi ${existingUser.level} → ${progression.level}`,
      });
    }

    if (logs.length > 0) {
      await tx.rewardTransaction.createMany({ data: logs });
    }

    if (progression.level > existingUser.level) {
      await this.syncLevelQuestsInTx(tx, userId, progression.level);
    }

    return {
      updatedUser,
      oldLevel: existingUser.level,
      newLevel: progression.level,
      levelUpCoins: levelCoinStep.appliedDelta,
    };
  }

  private async notifyLevelUpIfNeeded(userId: string, outcome: AwardOutcome | null) {
    if (!outcome || outcome.newLevel <= outcome.oldLevel) return;

    const oldRealm = getCultivationInfo(outcome.oldLevel, 0).realm;
    const newCultivation = getCultivationInfo(outcome.newLevel, outcome.updatedUser.experience);
    const brokeRealm = newCultivation.realm.index > oldRealm.index;

    await this.notificationService
      .createPersonal({
        userId,
        type: NotificationType.ACHIEVEMENT,
        title: brokeRealm
          ? `Đột phá cảnh giới: ${newCultivation.realm.name}!`
          : `Thăng cấp tu vi lên Cấp ${outcome.newLevel}!`,
        content: `Bạn nhận được +${outcome.levelUpCoins} Xu thưởng đột phá (${newCultivation.fullTitle}).`,
        actionUrl: '/cultivation',
        data: {
          oldLevel: outcome.oldLevel,
          newLevel: outcome.newLevel,
          realm: newCultivation.realm.name,
          coinsAwarded: outcome.levelUpCoins,
        },
      })
      .catch(() => {});
  }

  async award(
    userId: string,
    xpAmount: number,
    coinAmount: number,
    source: RewardSource,
    sourceId?: string,
    note?: string,
    idempotencyPrefix?: string,
  ) {
    if (xpAmount <= 0 && coinAmount <= 0) return null;
    await this.ensureConfigFresh();

    const outcome = await this.prisma.$transaction((tx) =>
      this.awardInTx(tx, userId, xpAmount, coinAmount, source, sourceId, note, {
        idempotencyPrefix,
      }),
    );
    if (!outcome) return null;

    await this.notifyLevelUpIfNeeded(userId, outcome);
    return outcome.updatedUser;
  }

  async spendCoins(
    tx: Prisma.TransactionClient,
    userId: string,
    amount: number,
    source: RewardSource,
    sourceId: string,
    note?: string,
    idempotencyKey?: string,
  ): Promise<number> {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new BadRequestException('Số Xu giao dịch không hợp lệ');
    }

    // Atomic conditional deduction prevents negative balances even without prior lock
    const rows = await tx.$queryRaw<Array<{ coins: number }>>`
      UPDATE users
      SET coins = coins - ${amount}
      WHERE id = ${userId}::uuid AND coins >= ${amount}
      RETURNING coins
    `;

    const updated = rows[0];
    if (!updated) {
      throw new BadRequestException('Số Xu trong ví không đủ để thực hiện giao dịch');
    }

    await tx.rewardTransaction.create({
      data: {
        userId,
        currency: 'COIN',
        amount: -amount,
        source,
        sourceId,
        idempotencyKey,
        balanceAfter: updated.coins,
        note,
      },
    });

    return updated.coins;
  }

  // ── Daily Check-in (Single Locked Transaction + DB Idempotency) ──

  async processDailyCheckIn(userId: string, silent = false) {
    await this.ensureConfigFresh();
    const now = new Date();
    const maxStreak = Math.max(1, this.getConfigValue('streak_max_days', 7));

    let result:
      | {
          alreadyCheckedIn: boolean;
          newStreak: number;
          xpEarned: number;
          coinsEarned: number;
          outcome: AwardOutcome | null;
        }
      | null;

    try {
      result = await this.prisma.$transaction(async (tx) => {
        const [user] = await tx.$queryRaw<
          Array<{ last_streak_date: Date | null; login_streak: number; longest_streak: number }>
        >`SELECT last_streak_date, login_streak, longest_streak FROM users WHERE id = ${userId}::uuid FOR UPDATE`;

        if (!user) return null;

        const calc = calculateDailyCheckIn({
          lastStreakDate: user.last_streak_date,
          currentStreak: user.login_streak,
          now,
          baseXp: this.getConfigValue('xp_daily_login', 15),
          baseCoins: this.getConfigValue('coin_daily_login', 5),
          streakBonusXp: this.getConfigValue('xp_streak_bonus', 5),
          milestoneBonusCoins: this.getConfigValue('coin_streak_7_bonus', 25),
          maxStreakDays: maxStreak,
        });

        if (calc.alreadyCheckedIn) {
          return {
            alreadyCheckedIn: true,
            newStreak: calc.streak,
            xpEarned: 0,
            coinsEarned: 0,
            outcome: null as AwardOutcome | null,
          };
        }

        const existingTx = await tx.rewardTransaction.findFirst({
          where: { userId, source: 'daily_login', sourceId: calc.dateStr },
          select: { id: true },
        });
        if (existingTx) {
          return {
            alreadyCheckedIn: true,
            newStreak: user.login_streak,
            xpEarned: 0,
            coinsEarned: 0,
            outcome: null as AwardOutcome | null,
          };
        }

        const longestStreak = Math.max(user.longest_streak || 0, calc.streak);

        await tx.user.update({
          where: { id: userId },
          data: {
            loginStreak: calc.streak,
            longestStreak,
            lastStreakDate: now,
          },
        });

        const outcome = await this.awardInTx(
          tx,
          userId,
          calc.xpEarned,
          calc.coinsEarned,
          'daily_login',
          calc.dateStr,
          `Điểm danh ngày ${calc.dateStr} (Chuỗi ${calc.streak} ngày)`,
          { idempotencyPrefix: `daily_login:${userId}:${calc.dateStr}` },
        );

        return {
          alreadyCheckedIn: false,
          newStreak: calc.streak,
          xpEarned: calc.xpEarned,
          coinsEarned: calc.coinsEarned,
          outcome,
        };
      });
    } catch (err) {
      if (this.isUniqueConstraintError(err)) {
        const u = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { loginStreak: true },
        });
        return {
          alreadyCheckedIn: true,
          streak: u?.loginStreak ?? 1,
          xpEarned: 0,
          coinsEarned: 0,
        };
      }
      throw err;
    }

    if (!result) {
      if (silent) return null;
      throw new NotFoundException('Không tìm thấy tài khoản');
    }

    if (result.alreadyCheckedIn) {
      return {
        alreadyCheckedIn: true,
        streak: result.newStreak,
        xpEarned: 0,
        coinsEarned: 0,
      };
    }

    await this.notifyLevelUpIfNeeded(userId, result.outcome);
    await this.incrementQuestProgress(userId, QuestAction.DAILY_CHECK_IN, 1).catch(() => {});

    return {
      alreadyCheckedIn: false,
      streak: result.newStreak,
      xpEarned: result.xpEarned,
      coinsEarned: result.coinsEarned,
    };
  }

  // ── Triggered Unique & Daily-Capped Rewards ──

  async hasReward(userId: string, source: RewardSource, sourceId: string): Promise<boolean> {
    const existing = await this.prisma.rewardTransaction.findFirst({
      where: { userId, source, sourceId },
      select: { id: true },
    });
    return !!existing;
  }

  private async awardOnceForTarget(
    userId: string,
    source: DailyCappedSource,
    sourceId: string,
    xpAmount: number,
    coinAmount: number,
    note: string,
    questAction?: QuestAction,
    incrementChaptersRead = false,
  ): Promise<boolean> {
    await this.ensureConfigFresh();
    const { vnDayStartUtc } = getVnPeriodKeys();
    const dailyCap = DAILY_REWARD_CAPS[source];

    let outcome: AwardOutcome | null = null;
    try {
      outcome = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;

        const existing = await tx.rewardTransaction.findFirst({
          where: { userId, source, sourceId },
          select: { id: true },
        });
        if (existing) return null;

        // Enforce daily anti-abuse cap per reward source (counting distinct XP ledger rows)
        const todayCount = await tx.rewardTransaction.count({
          where: {
            userId,
            source,
            currency: 'XP',
            createdAt: { gte: vnDayStartUtc },
          },
        });
        if (todayCount >= dailyCap) {
          return null;
        }

        return this.awardInTx(tx, userId, xpAmount, coinAmount, source, sourceId, note, {
          idempotencyPrefix: `${source}:${userId}:${sourceId}`,
          incrementChaptersRead,
        });
      });
    } catch (err) {
      if (this.isUniqueConstraintError(err)) return false;
      throw err;
    }

    if (!outcome) return false;
    await this.notifyLevelUpIfNeeded(userId, outcome);
    if (questAction) {
      await this.incrementQuestProgress(userId, questAction, 1).catch(() => {});
    }
    return true;
  }

  async awardReadChapter(
    userId: string,
    chapterId: string,
    incrementChaptersRead = false,
  ): Promise<boolean> {
    await this.ensureConfigFresh();
    return this.awardOnceForTarget(
      userId,
      'read_chapter',
      chapterId,
      this.getConfigValue('xp_read_chapter', 10),
      this.getConfigValue('coin_read_chapter', 2),
      'Đọc chương mới',
      QuestAction.READ_CHAPTERS,
      incrementChaptersRead,
    );
  }

  async awardComment(userId: string, commentId: string): Promise<boolean> {
    await this.ensureConfigFresh();
    const cooldownKey = `reward:cooldown:comment:${userId}`;
    const inCooldown = await this.redis.exists(cooldownKey).catch(() => false);
    if (inCooldown) {
      return false;
    }

    const { vnDayStartUtc } = getVnPeriodKeys();
    const dailyCap = DAILY_REWARD_CAPS.comment;

    let outcome: AwardOutcome | null = null;
    try {
      outcome = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
        const todayRewardCount = await tx.rewardTransaction.count({
          where: {
            userId,
            source: 'comment',
            currency: 'XP',
            createdAt: { gte: vnDayStartUtc },
          },
        });
        if (todayRewardCount >= dailyCap) {
          return null;
        }
        return this.awardInTx(
          tx,
          userId,
          this.getConfigValue('xp_comment', 5),
          0,
          'comment',
          commentId,
          'Đóng góp bình luận',
          { idempotencyPrefix: `comment:${userId}:${commentId}` },
        );
      });
    } catch (err) {
      if (this.isUniqueConstraintError(err)) return false;
      throw err;
    }

    if (!outcome) return false;
    await this.redis.set(cooldownKey, '1', COMMENT_REWARD_COOLDOWN_SECONDS).catch(() => {});
    await this.notifyLevelUpIfNeeded(userId, outcome);
    await this.incrementQuestProgress(userId, QuestAction.POST_COMMENT, 1).catch(() => {});
    return true;
  }

  async awardRate(userId: string, comicId: string): Promise<boolean> {
    await this.ensureConfigFresh();
    return this.awardOnceForTarget(
      userId,
      'rate',
      comicId,
      this.getConfigValue('xp_rate', 15),
      this.getConfigValue('coin_rate', 5),
      'Đánh giá tác phẩm',
      QuestAction.RATE_COMIC,
    );
  }

  async awardBookmark(userId: string, comicId: string): Promise<boolean> {
    await this.ensureConfigFresh();
    return this.awardOnceForTarget(
      userId,
      'bookmark',
      comicId,
      this.getConfigValue('xp_bookmark', 5),
      0,
      'Lưu truyện vào tủ sách',
      QuestAction.ADD_BOOKMARK,
    );
  }

  async awardFollow(userId: string, targetUserId: string): Promise<boolean> {
    await this.ensureConfigFresh();
    return this.awardOnceForTarget(
      userId,
      'follow',
      targetUserId,
      this.getConfigValue('xp_follow', 5),
      0,
      'Theo dõi thành viên',
      QuestAction.FOLLOW_AUTHOR,
    );
  }

  // ── Quest System ──

  async incrementQuestProgress(userId: string, action: QuestAction, delta = 1) {
    if (!Number.isSafeInteger(delta) || delta <= 0) return;
    const quests = await this.prisma.questDefinition.findMany({
      where: { isActive: true, action },
    });

    for (const quest of quests) {
      const periodKey = this.getPeriodKey(quest.type);
      const id = crypto.randomUUID();
      const target = Math.max(1, quest.targetCount);
      const initialProgress = Math.min(target, delta);
      const initialCompleted = initialProgress >= target;

      await this.prisma.$executeRaw`
        INSERT INTO user_quest_progress (id, user_id, quest_id, period_key, progress, is_completed, updated_at)
        VALUES (${id}::uuid, ${userId}::uuid, ${quest.id}::uuid, ${periodKey}, ${initialProgress}, ${initialCompleted}, NOW())
        ON CONFLICT (user_id, quest_id, period_key)
        DO UPDATE SET
          progress = LEAST(${target}, user_quest_progress.progress + ${delta}),
          is_completed = (LEAST(${target}, user_quest_progress.progress + ${delta}) >= ${target}),
          updated_at = NOW()
        WHERE user_quest_progress.claimed_at IS NULL
      `;
    }
  }

  async getQuestsForUser(userId?: string) {
    const definitions = await this.prisma.questDefinition.findMany({
      where: { isActive: true },
      orderBy: [{ type: 'asc' }, { displayOrder: 'asc' }],
    });

    if (!userId) {
      return definitions.map((d) => ({
        ...d,
        progress: 0,
        isCompleted: false,
        claimedAt: null,
      }));
    }

    const activePeriodKeys = Array.from(new Set(definitions.map((d) => this.getPeriodKey(d.type))));
    const progressRows = await this.prisma.userQuestProgress.findMany({
      where: { userId, periodKey: { in: activePeriodKeys } },
    });

    const progressMap = new Map(progressRows.map((p) => [`${p.questId}:${p.periodKey}`, p]));

    return definitions.map((d) => {
      const periodKey = this.getPeriodKey(d.type);
      const row = progressMap.get(`${d.id}:${periodKey}`);
      return {
        id: d.id,
        code: d.code,
        title: d.title,
        description: d.description,
        type: d.type,
        action: d.action,
        targetCount: d.targetCount,
        rewardXp: d.rewardXp,
        rewardCoins: d.rewardCoins,
        progress: row?.progress || 0,
        isCompleted: row?.isCompleted || false,
        claimedAt: row?.claimedAt || null,
      };
    });
  }

  async claimQuest(userId: string, questId: string) {
    await this.ensureConfigFresh();
    const quest = await this.prisma.questDefinition.findUnique({ where: { id: questId } });
    if (!quest || !quest.isActive) {
      throw new NotFoundException('Nhiệm vụ không tồn tại');
    }

    const periodKey = this.getPeriodKey(quest.type);

    const outcome = await this.prisma.$transaction(async (tx) => {
      const progress = await tx.userQuestProgress.findUnique({
        where: { userId_questId_periodKey: { userId, questId, periodKey } },
      });

      if (!progress || !progress.isCompleted) {
        throw new BadRequestException('Bạn chưa hoàn thành nhiệm vụ này');
      }
      if (progress.claimedAt) {
        throw new BadRequestException('Phần thưởng nhiệm vụ này đã được nhận');
      }

      const updatedFlag = await tx.userQuestProgress.updateMany({
        where: { id: progress.id, claimedAt: null },
        data: { claimedAt: new Date() },
      });
      if (updatedFlag.count === 0) {
        throw new BadRequestException('Phần thưởng nhiệm vụ này đã được nhận');
      }

      return this.awardInTx(
        tx,
        userId,
        quest.rewardXp,
        quest.rewardCoins,
        'quest_claim',
        `${quest.code}:${periodKey}`,
        `Hoàn thành nhiệm vụ: ${quest.title}`,
        { idempotencyPrefix: `quest_claim:${userId}:${quest.code}:${periodKey}` },
      );
    });

    await this.notifyLevelUpIfNeeded(userId, outcome);

    return {
      questId: quest.id,
      rewardXp: quest.rewardXp,
      rewardCoins: quest.rewardCoins,
      user: outcome?.updatedUser || null,
    };
  }

  // ── User Cultivation Summary, Ledger & Leaderboards ──

  async getMyCultivation(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        coins: true,
        experience: true,
        totalExperience: true,
        level: true,
        loginStreak: true,
        longestStreak: true,
        lastStreakDate: true,
        chaptersReadCount: true,
      },
    });

    const { dateStr, yesterdayStr } = getVnPeriodKeys();
    const lastCheckInDate = user.lastStreakDate
      ? getVnPeriodKeys(new Date(user.lastStreakDate)).dateStr
      : null;
    const isActiveStreak = lastCheckInDate === dateStr || lastCheckInDate === yesterdayStr;

    const [quests, recentTransactions] = await Promise.all([
      this.getQuestsForUser(userId),
      this.prisma.rewardTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
    ]);

    return {
      profile: {
        ...user,
        loginStreak: isActiveStreak ? user.loginStreak : 0,
        checkedInToday: lastCheckInDate === dateStr,
        cultivation: getCultivationInfo(user.level, user.experience),
      },
      quests,
      recentTransactions,
      realms: CULTIVATION_REALMS,
    };
  }

  async getTransactions(userId: string, page = 1, limit = 20, currency?: string) {
    const safePage = Math.max(1, Math.floor(Number(page) || 1));
    const safeLimit = Math.min(Math.max(1, Math.floor(Number(limit) || 20)), 50);
    const skip = (safePage - 1) * safeLimit;
    const where: Prisma.RewardTransactionWhereInput = { userId };
    if (currency === 'XP' || currency === 'COIN') where.currency = currency;

    const [items, total] = await Promise.all([
      this.prisma.rewardTransaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
      }),
      this.prisma.rewardTransaction.count({ where }),
    ]);

    return {
      data: items,
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
        hasNext: skip + safeLimit < total,
      },
    };
  }

  async getLeaderboard(metric: 'xp' | 'streak' | 'chapters' = 'xp', limit = 20) {
    const take = Math.min(Math.max(Number(limit) || 20, 5), 50);
    const orderBy: Prisma.UserOrderByWithRelationInput[] =
      metric === 'streak'
        ? [{ longestStreak: 'desc' }, { loginStreak: 'desc' }, { totalExperience: 'desc' }]
        : metric === 'chapters'
          ? [{ chaptersReadCount: 'desc' }, { totalExperience: 'desc' }]
          : [{ totalExperience: 'desc' }, { level: 'desc' }];

    const users = await this.prisma.user.findMany({
      where: { deletedAt: null, isBanned: false },
      orderBy,
      take,
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        role: true,
        isVerified: true,
        isTrusted: true,
        level: true,
        experience: true,
        totalExperience: true,
        loginStreak: true,
        longestStreak: true,
        chaptersReadCount: true,
      },
    });

    return users.map((u, idx) => ({
      rank: idx + 1,
      ...u,
      cultivation: getCultivationInfo(u.level, u.experience),
    }));
  }
}
