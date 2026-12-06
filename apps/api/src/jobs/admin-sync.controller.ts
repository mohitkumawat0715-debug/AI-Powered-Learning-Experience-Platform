import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { JobStatusItem, RecommenderSyncResult, SyncJob } from './sync.job';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminSyncController {
  constructor(private readonly syncJob: SyncJob) {}

  @Post('sync-recommender')
  @HttpCode(HttpStatus.OK)
  triggerRecommenderSync(): Promise<RecommenderSyncResult> {
    return this.syncJob.syncRecommender('MANUAL');
  }

  @Get('jobs')
  listScheduledJobs(): Promise<JobStatusItem[]> {
    return this.syncJob.listJobs();
  }
}
