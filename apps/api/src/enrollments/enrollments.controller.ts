import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SafeUser } from '../common/types/authenticated-user.type';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import {
  EnrollmentCheckResponse,
  EnrollmentsService,
} from './enrollments.service';

@Controller('enrollments')
@UseGuards(JwtAuthGuard)
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  enroll(@CurrentUser() user: SafeUser, @Body() dto: CreateEnrollmentDto) {
    return this.enrollmentsService.enroll(user.id, dto);
  }

  @Get('my')
  getMyEnrollments(@CurrentUser() user: SafeUser) {
    return this.enrollmentsService.getMyEnrollments(user.id);
  }

  @Get(':courseId/check')
  checkEnrollment(
    @CurrentUser() user: SafeUser,
    @Param('courseId') courseId: string,
  ): Promise<EnrollmentCheckResponse> {
    return this.enrollmentsService.checkEnrollment(user.id, courseId);
  }
}
