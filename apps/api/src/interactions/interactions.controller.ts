import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { SafeUser } from '../common/types/authenticated-user.type';
import { MyHistoryQueryDto } from './dto/my-history-query.dto';
import { TrackInteractionDto } from './dto/track-interaction.dto';
import {
  CourseInteractionStats,
  TrackedInteractionResponse,
} from './interfaces/interaction-event.interface';
import { InteractionsService } from './interactions.service';

@Controller('interactions')
export class InteractionsController {
  constructor(private readonly interactionsService: InteractionsService) {}

  @Post('track')
  @UseGuards(ThrottlerGuard, JwtAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  track(
    @CurrentUser() user: SafeUser,
    @Body() dto: TrackInteractionDto,
  ): Promise<TrackedInteractionResponse> {
    return this.interactionsService.track(user.id, dto);
  }

  @Get('my-history')
  @UseGuards(JwtAuthGuard)
  getMyHistory(
    @CurrentUser() user: SafeUser,
    @Query() query: MyHistoryQueryDto,
  ) {
    return this.interactionsService.getMyHistory(user.id, query.limit ?? 50);
  }

  @Get('stats/:courseId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.INSTRUCTOR)
  getCourseStats(
    @Param('courseId') courseId: string,
  ): Promise<CourseInteractionStats> {
    return this.interactionsService.getCourseStats(courseId);
  }
}
