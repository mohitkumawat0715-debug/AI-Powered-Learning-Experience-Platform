import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';

export interface RecommenderSyncResult {
  syncedCount: number;
  status: 'SUCCESS' | 'FAILED';
  timestamp: string;
  trigger: 'CRON_DAILY' | 'MANUAL';
  error?: string;
}

export interface JobStatusItem {
  id: string;
  name: string;
  schedule: string;
  description: string;
  lastRunAt: string | null;
  status: 'IDLE' | 'SUCCESS' | 'FAILED';
  lastCount: number;
}

@Injectable()
export class SyncJob implements OnModuleDestroy {
  private readonly logger = new Logger(SyncJob.name);
  private redis: Redis | null = null;

  private readonly jobStatuses = new Map<string, JobStatusItem>([
    [
      'RECOMMENDER_SYNC',
      {
        id: 'RECOMMENDER_SYNC',
        name: 'Sync Interactions to Recommender',
        schedule: '0 2 * * * (Daily 2:00 AM)',
        description:
          'Fetches new interactions from last 24h and triggers POST /recommend/refresh',
        lastRunAt: null,
        status: 'IDLE',
        lastCount: 0,
      },
    ],
    [
      'TRENDING_CACHE_REFRESH',
      {
        id: 'TRENDING_CACHE_REFRESH',
        name: 'Update Trending Courses Cache',
        schedule: '0 3 * * * (Daily 3:00 AM)',
        description: 'Caches Top 20 trending courses in Redis for fast reads',
        lastRunAt: null,
        status: 'IDLE',
        lastCount: 0,
      },
    ],
    [
      'WEEKLY_EMAIL_DIGEST',
      {
        id: 'WEEKLY_EMAIL_DIGEST',
        name: 'Weekly Recommended Digest (Log Only)',
        schedule: '0 9 * * 0 (Weekly Sunday 9:00 AM)',
        description:
          'Logs top 3 recommended courses per user (email service not configured)',
        lastRunAt: null,
        status: 'IDLE',
        lastCount: 0,
      },
    ],
    [
      'HOURLY_CLEANUP',
      {
        id: 'HOURLY_CLEANUP',
        name: 'Clean Expired Sessions & Old Logs',
        schedule: '0 * * * * (Every Hour)',
        description: 'Prunes SyncLog entries older than 30 days',
        lastRunAt: null,
        status: 'IDLE',
        lastCount: 0,
      },
    ],
  ]);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  onModuleDestroy(): void {
    if (this.redis) {
      this.redis.disconnect();
      this.redis = null;
    }
  }

  /** Job 1 — Daily 2 AM: Sync Interactions -> Recommender */
  @Cron('0 2 * * *')
  async handleNightlyRecommenderSync(): Promise<void> {
    this.logger.log('Running Job 1: Nightly Recommender Sync (02:00)...');
    await this.syncRecommender('CRON_DAILY');
  }

  /** Job 2 — Daily 3 AM: Update Top 20 Trending Courses cache in Redis */
  @Cron('0 3 * * *')
  async handleTrendingCacheJob(): Promise<void> {
    this.logger.log('Running Job 2: Update Top 20 Trending Courses cache...');
    const now = new Date().toISOString();
    try {
      const top20 = await this.prisma.course.findMany({
        where: { isPublished: true },
        orderBy: [{ enrollments: { _count: 'desc' } }, { createdAt: 'desc' }],
        take: 20,
        select: {
          id: true,
          title: true,
          slug: true,
          price: true,
          level: true,
          _count: { select: { enrollments: true } },
        },
      });

      const redis = await this.getRedisClient();
      if (redis) {
        await redis.set(
          'trending:courses:top20',
          JSON.stringify(top20),
          'EX',
          24 * 60 * 60,
        );
      }

      await this.recordSyncLog('TRENDING_CACHE_REFRESH', top20.length, 'SUCCESS');
      this.updateJobStatus('TRENDING_CACHE_REFRESH', 'SUCCESS', top20.length, now);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(`Job 2 (Trending Cache) failed: ${msg}`);
      await this.recordSyncLog('TRENDING_CACHE_REFRESH', 0, 'FAILED');
      this.updateJobStatus('TRENDING_CACHE_REFRESH', 'FAILED', 0, now);
    }
  }

  /** Job 3 — Weekly Sunday 9 AM: Log-only Email Digest */
  @Cron('0 9 * * 0')
  async handleWeeklyDigestJob(): Promise<void> {
    const now = new Date().toISOString();
    this.logger.log(
      'Running Job 3: Weekly Digest — Email service not configured (log-only mode).',
    );
    try {
      const [users, top3Courses] = await Promise.all([
        this.prisma.user.findMany({
          take: 50,
          select: { id: true, email: true, name: true },
        }),
        this.prisma.course.findMany({
          where: { isPublished: true },
          orderBy: { enrollments: { _count: 'desc' } },
          take: 3,
          select: { id: true, title: true },
        }),
      ]);

      const courseTitles = top3Courses.map((c) => c.title).join(', ');
      for (const user of users) {
        this.logger.log(
          `[Digest - Email service not configured] User=${user.email} | Top 3 Recommended: ${courseTitles || 'N/A'}`,
        );
      }

      await this.recordSyncLog('WEEKLY_EMAIL_DIGEST', users.length, 'SUCCESS');
      this.updateJobStatus('WEEKLY_EMAIL_DIGEST', 'SUCCESS', users.length, now);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(`Job 3 (Weekly Digest) failed: ${msg}`);
      this.updateJobStatus('WEEKLY_EMAIL_DIGEST', 'FAILED', 0, now);
    }
  }

  /** Job 4 — Every Hour: Clean expired sessions & old SyncLog entries (>30 days) */
  @Cron('0 * * * *')
  async handleHourlyCleanupJob(): Promise<void> {
    const now = new Date().toISOString();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    try {
      const deleted = await this.prisma.syncLog.deleteMany({
        where: { createdAt: { lt: thirtyDaysAgo } },
      });
      this.logger.debug(
        `Job 4 (Hourly Cleanup): pruned ${deleted.count} expired log record(s).`,
      );
      this.updateJobStatus('HOURLY_CLEANUP', 'SUCCESS', deleted.count, now);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(`Job 4 (Hourly Cleanup) failed: ${msg}`);
      this.updateJobStatus('HOURLY_CLEANUP', 'FAILED', 0, now);
    }
  }

  async syncRecommender(
    trigger: 'CRON_DAILY' | 'MANUAL' = 'MANUAL',
  ): Promise<RecommenderSyncResult> {
    const timestamp = new Date().toISOString();
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recommenderUrl = (
      this.configService.get<string>('RECOMMENDER_URL') ??
      this.configService.get<string>('RECOMMENDER_SERVICE_URL') ??
      'http://localhost:8000'
    ).replace(/\/+$/, '');

    let syncedCount = 0;

    try {
      const recentInteractions = await this.prisma.interaction.findMany({
        where: { createdAt: { gte: since } },
        select: { id: true },
      });
      syncedCount = recentInteractions.length;

      const response = await fetch(`${recommenderUrl}/recommend/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        throw new Error(
          `Recommender refresh returned HTTP ${response.status}`,
        );
      }

      await this.recordSyncLog('RECOMMENDER_SYNC', syncedCount, 'SUCCESS');
      this.updateJobStatus('RECOMMENDER_SYNC', 'SUCCESS', syncedCount, timestamp);

      const result: RecommenderSyncResult = {
        syncedCount,
        status: 'SUCCESS',
        timestamp,
        trigger,
      };
      this.logger.log(`Recommender sync completed: ${JSON.stringify(result)}`);
      return result;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown recommender error';

      await this.recordSyncLog('RECOMMENDER_SYNC', syncedCount, 'FAILED');
      this.updateJobStatus('RECOMMENDER_SYNC', 'FAILED', syncedCount, timestamp);

      const result: RecommenderSyncResult = {
        syncedCount,
        status: 'FAILED',
        timestamp,
        trigger,
        error: message,
      };
      this.logger.error(`Recommender sync failed: ${JSON.stringify(result)}`);
      return result;
    }
  }

  async listJobs(): Promise<JobStatusItem[]> {
    // Enrich with latest SyncLog records from DB when available
    try {
      const logs = await this.prisma.syncLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      const latestByType = new Map<
        string,
        { createdAt: Date; status: string; count: number }
      >();
      for (const log of logs) {
        if (!latestByType.has(log.type)) {
          latestByType.set(log.type, log);
        }
      }
      return Array.from(this.jobStatuses.values()).map((job) => {
        const dbLog = latestByType.get(job.id);
        if (!dbLog || job.lastRunAt) {
          return job;
        }
        return {
          ...job,
          lastRunAt: dbLog.createdAt.toISOString(),
          status: dbLog.status === 'SUCCESS' ? 'SUCCESS' : 'FAILED',
          lastCount: dbLog.count,
        };
      });
    } catch {
      return Array.from(this.jobStatuses.values());
    }
  }

  private updateJobStatus(
    id: string,
    status: 'SUCCESS' | 'FAILED',
    count: number,
    timestamp: string,
  ): void {
    const existing = this.jobStatuses.get(id);
    if (!existing) return;
    this.jobStatuses.set(id, {
      ...existing,
      status,
      lastCount: count,
      lastRunAt: timestamp,
    });
  }

  private async getRedisClient(): Promise<Redis | null> {
    const redisUrl = this.configService.get<string>('REDIS_URL');
    if (!redisUrl) return null;
    if (!this.redis) {
      this.redis = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        connectTimeout: 2000,
      });
      this.redis.on('error', () => undefined);
    }
    try {
      if (this.redis.status !== 'ready') {
        await this.redis.connect();
      }
      return this.redis;
    } catch {
      return null;
    }
  }

  private async recordSyncLog(
    type: string,
    count: number,
    status: string,
  ): Promise<void> {
    try {
      await this.prisma.syncLog.create({
        data: { type, count, status },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown SyncLog write error';
      this.logger.warn(`Failed to persist SyncLog entry: ${message}`);
    }
  }
}
