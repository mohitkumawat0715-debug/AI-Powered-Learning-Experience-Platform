import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InteractionType, Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { SafeUser } from '../common/types/authenticated-user.type';
import { InteractionsService } from '../interactions/interactions.service';
import { CourseSearchResponse } from '../search/interfaces/course-search.interface';
import {
  CourseResponse,
  CoursesService,
  PaginatedCoursesResponse,
} from './courses.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { ListCoursesDto } from './dto/list-courses.dto';
import { SearchCoursesDto } from './dto/search-courses.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

@Controller('courses')
export class CoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly interactionsService: InteractionsService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.INSTRUCTOR)
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() dto: CreateCourseDto,
    @CurrentUser() user: SafeUser,
  ): Promise<CourseResponse> {
    return this.coursesService.create(dto, user.id);
  }

  @Get('search')
  search(@Query() query: SearchCoursesDto): Promise<CourseSearchResponse> {
    return this.coursesService.search(query);
  }

  @Get()
  findAll(@Query() query: ListCoursesDto): Promise<PaginatedCoursesResponse> {
    return this.coursesService.findAll(query);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  async findOne(
    @Param('id') id: string,
    @CurrentUser() user: SafeUser | null,
  ): Promise<CourseResponse> {
    const course = await this.coursesService.findOne(id);
    if (user) {
      this.interactionsService.trackSafely({
        userId: user.id,
        courseId: course.id,
        type: InteractionType.VIEW,
        metadata: { source: 'course_detail' },
      });
    }
    return course;
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCourseDto,
    @CurrentUser() user: SafeUser,
  ): Promise<CourseResponse> {
    return this.coursesService.update(id, dto, user);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  remove(@Param('id') id: string): Promise<{ deleted: true; id: string }> {
    return this.coursesService.remove(id);
  }
}
