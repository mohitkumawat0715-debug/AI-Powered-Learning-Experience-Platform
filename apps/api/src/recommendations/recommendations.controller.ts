import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { SafeUser } from '../common/types/authenticated-user.type';
import {
  RecommendationsFeedResponse,
  RecommendationsService,
  SkillGapFeedResponse,
} from './recommendations.service';

@Controller()
export class RecommendationsController {
  constructor(
    private readonly recommendationsService: RecommendationsService,
  ) {}

  @Get('courses/trending')
  getTrendingCourses(
    @Query('limit') limit?: string,
  ): Promise<RecommendationsFeedResponse> {
    const parsedLimit = Math.min(Math.max(Number(limit) || 12, 1), 50);
    return this.recommendationsService.getTrendingFallback(parsedLimit);
  }

  @Get('api/recommendations/home')
  @UseGuards(OptionalJwtAuthGuard)
  getHomeRecommendations(
    @CurrentUser() user: SafeUser | null,
    @Query('limit') limit?: string,
  ): Promise<RecommendationsFeedResponse> {
    const parsedLimit = Math.min(Math.max(Number(limit) || 12, 1), 50);
    return this.recommendationsService.getHomeRecommendations(
      user?.id ?? null,
      parsedLimit,
    );
  }

  @Get('api/recommendations/similar/:courseId')
  getSimilarRecommendations(
    @Param('courseId') courseId: string,
    @Query('limit') limit?: string,
  ): Promise<RecommendationsFeedResponse> {
    const parsedLimit = Math.min(Math.max(Number(limit) || 8, 1), 50);
    return this.recommendationsService.getSimilarRecommendations(
      courseId,
      parsedLimit,
    );
  }

  @Get('api/recommendations/skill-gap')
  @UseGuards(JwtAuthGuard)
  getSkillGapRecommendations(
    @CurrentUser() user: SafeUser,
    @Query('limit') limit?: string,
  ): Promise<SkillGapFeedResponse> {
    const parsedLimit = Math.min(Math.max(Number(limit) || 8, 1), 50);
    return this.recommendationsService.getSkillGapRecommendations(
      user.id,
      parsedLimit,
    );
  }

  @Post('api/recommendations/refresh')
  @HttpCode(HttpStatus.OK)
  refreshRecommendations(): Promise<{ status: string; refreshedAt: string }> {
    return this.recommendationsService.refreshRecommender();
  }
}
