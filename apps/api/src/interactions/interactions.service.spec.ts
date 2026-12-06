jest.mock('@nestjs/schedule', () => ({
  Interval: () => () => undefined,
  Cron: () => () => undefined,
}));

import { Test, TestingModule } from '@nestjs/testing';
import { InteractionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { InteractionsProcessor } from './interactions.processor';
import { InteractionsService } from './interactions.service';

describe('InteractionsService.track', () => {
  let service: InteractionsService;
  let prismaMock: { interaction: { create: jest.Mock } };
  let processorMock: { enqueue: jest.Mock };

  beforeEach(async () => {
    prismaMock = {
      interaction: {
        create: jest.fn(),
      },
    };
    processorMock = {
      enqueue: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InteractionsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: InteractionsProcessor, useValue: processorMock },
      ],
    }).compile();

    service = module.get<InteractionsService>(InteractionsService);
  });

  it('queues interaction to Redis when Redis is available', async () => {
    processorMock.enqueue.mockResolvedValue(true);

    const res = await service.track('user-1', {
      courseId: 'course-1',
      type: InteractionType.VIEW,
      metadata: { slot: 'home' },
    });

    expect(res.delivery).toBe('redis_queue');
    expect(res.courseId).toBe('course-1');
    expect(prismaMock.interaction.create).not.toHaveBeenCalled();
  });

  it('falls back to direct PostgreSQL insert when Redis is unavailable', async () => {
    processorMock.enqueue.mockResolvedValue(false);
    const now = new Date();
    prismaMock.interaction.create.mockResolvedValue({
      id: 'int-1',
      userId: 'user-1',
      courseId: 'course-1',
      lessonId: null,
      type: InteractionType.ENROLL,
      metadata: { source: 'pdp' },
      createdAt: now,
    });

    const res = await service.track('user-1', {
      courseId: 'course-1',
      type: InteractionType.ENROLL,
      metadata: { source: 'pdp' },
    });

    expect(res.delivery).toBe('direct_db_fallback');
    expect(res.id).toBe('int-1');
    expect(prismaMock.interaction.create).toHaveBeenCalledTimes(1);
  });
});
