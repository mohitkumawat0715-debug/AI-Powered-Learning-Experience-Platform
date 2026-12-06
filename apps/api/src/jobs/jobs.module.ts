import { Module } from '@nestjs/common';
import { AdminSyncController } from './admin-sync.controller';
import { SyncJob } from './sync.job';

@Module({
  controllers: [AdminSyncController],
  providers: [SyncJob],
  exports: [SyncJob],
})
export class JobsModule {}
