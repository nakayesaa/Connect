import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { AuthGuard, readCookie, type AuthenticatedRequest } from '../../auth/guards/auth.guard';
import { AuthService } from '../../auth/services/auth.service';
import { CreatePlanDto, PlanQueryDto, UpdatePlanDto } from '../dto/plan.dto';
import { MAX_COVER_BYTES, type CoverFile } from '../services/plan-cover.service';
import { PlanService } from '../services/plan.service';

@Controller('plans')
export class PlanController {
  // Injects plan business logic and optional authentication for cover requests.
  constructor(private readonly plans: PlanService, private readonly auth: AuthService) {}

  // Returns public plans with search, category, status, and pagination filters.
  @Get()
  list(@Query() query: PlanQueryDto) {
    return this.plans.list(query);
  }

  // Returns plans owned by the authenticated organizer.
  @Get('mine')
  @UseGuards(AuthGuard)
  mine(@Req() request: AuthenticatedRequest, @Query() query: PlanQueryDto) {
    return this.plans.list(query, request.user.id);
  }

  // Returns the plans the authenticated user has joined.
  @Get('committed')
  @UseGuards(AuthGuard)
  committed(@Req() request: AuthenticatedRequest, @Query() query: PlanQueryDto) {
    return this.plans.list(query, undefined, request.user.id);
  }

  // Returns a private plan for its authorized organizer.
  @Get('mine/:id')
  @UseGuards(AuthGuard)
  ownPlan(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.plans.mine(id, request.user.id);
  }

  // Returns the public details of a published plan.
  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.plans.detail(id);
  }

  // Streams a plan cover image with its correct MIME type.
  @Get(':id/cover')
  async cover(@Param('id', ParseUUIDPipe) id: string, @Req() request: Request) {
    const access = readCookie(request, 'connect_access');
    const user = access ? await this.auth.authenticate(access).catch(() => undefined) : undefined;
    const cover = await this.plans.cover(id, user?.id);
    return new StreamableFile(cover.buffer, { type: cover.type });
  }

  // Receives validated plan input and creates a draft for the organizer.
  @Post()
  @UseGuards(AuthGuard)
  create(@Body() dto: CreatePlanDto, @Req() request: AuthenticatedRequest) {
    return this.plans.create(request.user.id, dto);
  }

  // Receives updated plan details from the authorized organizer.
  @Patch(':id')
  @UseGuards(AuthGuard)
  edit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePlanDto, @Req() request: AuthenticatedRequest) {
    return this.plans.edit(id, request.user.id, dto);
  }

  // Publishes a draft so participants can register interest.
  @Post(':id/publish')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  publish(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.plans.publish(id, request.user.id);
  }

  // Cancels an eligible published plan.
  @Post(':id/cancel')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  cancel(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.plans.cancel(id, request.user.id);
  }

  // Deletes an eligible draft plan.
  @Delete(':id')
  @UseGuards(AuthGuard)
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.plans.remove(id, request.user.id);
  }

  // Receives an authenticated multipart cover upload with a file-size limit.
  @Post(':id/cover')
  @UseGuards(AuthGuard)
  @UseInterceptors(FileInterceptor('cover', { limits: { fileSize: MAX_COVER_BYTES, files: 1 } }))
  upload(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest, @UploadedFile() file?: CoverFile) {
    return this.plans.upload(id, request.user.id, file);
  }
}
