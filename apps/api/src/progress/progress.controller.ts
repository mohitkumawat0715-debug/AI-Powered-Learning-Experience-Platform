import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SafeUser } from '../common/types/authenticated-user.type';
import { UpdateProgressDto } from './dto/update-progress.dto';
import { CourseProgressSummary, ProgressService } from './progress.service';

@Controller('progress')
@UseGuards(JwtAuthGuard)
export class ProgressController {
  constructor(private readonly progressService: ProgressService) {}

  @Post('update')
  @HttpCode(HttpStatus.OK)
  updateProgress(
    @CurrentUser() user: SafeUser,
    @Body() dto: UpdateProgressDto,
  ) {
    return this.progressService.updateProgress(user.id, dto);
  }

  @Patch()
  patchProgress(
    @CurrentUser() user: SafeUser,
    @Body() dto: UpdateProgressDto,
  ) {
    return this.progressService.updateProgress(user.id, dto);
  }

  @Get('course/:courseId')
  getCourseProgress(
    @CurrentUser() user: SafeUser,
    @Param('courseId') courseId: string,
  ): Promise<CourseProgressSummary> {
    return this.progressService.getCourseProgress(user.id, courseId);
  }

  @Get('my-courses')
  getMyCoursesProgress(@CurrentUser() user: SafeUser) {
    return this.progressService.getMyCoursesProgress(user.id);
  }
}
