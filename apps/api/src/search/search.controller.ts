import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ReindexResult } from './interfaces/course-search.interface';
import { MeilisearchService } from './meilisearch.service';

@Controller('search')
export class SearchController {
  constructor(private readonly meilisearchService: MeilisearchService) {}

  @Post('reindex')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async reindexAllCourses(): Promise<ReindexResult> {
    try {
      return await this.meilisearchService.syncAllCourses();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Meilisearch is unavailable';
      throw new ServiceUnavailableException(
        `Failed to reindex courses in Meilisearch: ${message}`,
      );
    }
  }
}
