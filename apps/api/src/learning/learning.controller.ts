import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SafeUser } from '../common/types/authenticated-user.type';
import { CreateRatingDto } from './dto/create-rating.dto';
import { LearningService } from './learning.service';

@Controller('ratings')
@UseGuards(JwtAuthGuard)
export class RatingsController {
  constructor(private readonly learningService: LearningService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  rate(@CurrentUser() user: SafeUser, @Body() dto: CreateRatingDto) {
    return this.learningService.rateCourse(user.id, dto);
  }
}
