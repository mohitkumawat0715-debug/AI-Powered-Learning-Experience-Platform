import { Module } from '@nestjs/common';
import { RatingsController } from './learning.controller';
import { LearningService } from './learning.service';

@Module({
  controllers: [RatingsController],
  providers: [LearningService],
  exports: [LearningService],
})
export class LearningModule {}
