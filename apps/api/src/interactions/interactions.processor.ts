import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { QueuedInteractionEvent } from './interfaces/interaction-event.interface';

export const INTERACTION_EVENTS_QUEUE = 'interaction_events';
const BATCH_SIZE = 100;

@Injectable()
export class InteractionsProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InteractionsProcessor.name);
  private redis: Redis | null = null;
  private isRedisReady = false;
  private isFlushing = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = this.configService.get<string>('REDIS_URL');
    if (!redisUrl) {
      this.logger.warn(
        'REDIS_URL not configured; interactions will be saved directly to PostgreSQL.',
      );
      return;
    }

    this.redis = new Redis(redisUrl, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      retryStrategy: (times: number) => Math.min(times * 2000, 30000),
    });

    this.redis.on('ready', () => {
      this.isRedisReady = true;
      this.logger.log(
        `Connected to Redis queue "${INTERACTION_EVENTS_QUEUE}"`,
      );
    });

    this.redis.on('error', (error: Error) => {
      if (this.isRedisReady) {
        this.logger.warn(
          `Redis connection lost (falling back to direct DB saves): ${error.message}`,
        );
      }
      this.isRedisReady = false;
    });

    this.redis.on('close', () => {
      this.isRedisReady = false;
    });

    try {
      await this.redis.connect();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown Redis error';
      this.logger.warn(
        `Redis unavailable on startup (interactions will fallback to PostgreSQL): ${message}`,
      );
      this.isRedisReady = false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.flushQueueToDatabase();
    if (this.redis) {
      this.redis.disconnect();
      this.redis = null;
    }
  }

  /**
   * Push an interaction event onto Redis List `interaction_events`.
   * Returns false if Redis is unavailable so caller can fall back to direct DB insert.
   */
  async enqueue(event: QueuedInteractionEvent): Promise<boolean> {
    if (!this.redis || !this.isRedisReady) {
      return false;
    }

    try {
      await this.redis.rpush(INTERACTION_EVENTS_QUEUE, JSON.stringify(event));
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown Redis push error';
      this.logger.warn(
        `Failed to enqueue interaction in Redis (falling back to DB): ${message}`,
      );
      this.isRedisReady = false;
      return false;
    }
  }

  /**
   * Batch worker: drains up to 100 events from Redis every 5 seconds
   * and inserts them into PostgreSQL in a single createMany call.
   */
  @Interval(5000)
  async flushQueueToDatabase(): Promise<void> {
    if (!this.redis || !this.isRedisReady || this.isFlushing) {
      return;
    }

    this.isFlushing = true;
    try {
      const rawItems = await this.redis.lrange(
        INTERACTION_EVENTS_QUEUE,
        0,
        BATCH_SIZE - 1,
      );

      if (rawItems.length === 0) {
        return;
      }

      await this.redis.ltrim(INTERACTION_EVENTS_QUEUE, rawItems.length, -1);

      const records: Prisma.InteractionCreateManyInput[] = [];
      for (const raw of rawItems) {
        try {
          const parsed = JSON.parse(raw) as QueuedInteractionEvent;
          records.push({
            userId: parsed.userId,
            courseId: parsed.courseId,
            lessonId: parsed.lessonId,
            type: parsed.type,
            metadata: parsed.metadata
              ? (parsed.metadata as Prisma.InputJsonValue)
              : Prisma.JsonNull,
            createdAt: new Date(parsed.createdAt),
          });
        } catch (parseErr) {
          this.logger.warn(
            `Skipping malformed interaction event from Redis queue: ${
              parseErr instanceof Error ? parseErr.message : 'parse error'
            }`,
          );
        }
      }

      if (records.length === 0) {
        return;
      }

      try {
        await this.prisma.interaction.createMany({
          data: records,
        });
        this.logger.debug(
          `Flushed ${records.length} interaction event(s) from Redis to PostgreSQL`,
        );
      } catch (dbErr) {
        // Re-queue failed batch at the front of the list so events are not lost
        const message =
          dbErr instanceof Error ? dbErr.message : 'Unknown DB batch error';
        this.logger.warn(
          `Batch insert of ${records.length} interactions failed; re-queuing to Redis: ${message}`,
        );
        if (this.redis && this.isRedisReady) {
          await this.redis.lpush(INTERACTION_EVENTS_QUEUE, ...rawItems.reverse());
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown worker error';
      this.logger.warn(`InteractionsProcessor flush error: ${message}`);
    } finally {
      this.isFlushing = false;
    }
  }
}
