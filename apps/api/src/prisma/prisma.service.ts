import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    if (!process.env.DATABASE_URL) {
      this.logger.warn('[AI Studio] DATABASE_URL not configured — Prisma connection skipped');
      return;
    }
    try {
      await this.$connect();
      this.logger.log('✅ PostgreSQL connected via Prisma');
    } catch (err) {
      this.logger.warn(
        `[AI Studio] PostgreSQL not reachable — continuing in offline mode: ${(err as Error).message}`,
      );
    }
  }

  async onModuleDestroy() {
    try {
      await this.$disconnect();
    } catch {
      // Ignore disconnect errors when offline
    }
  }
}
