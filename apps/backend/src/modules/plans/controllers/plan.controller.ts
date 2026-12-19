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
  constructor(private readonly plans: PlanService, private readonly auth: AuthService) {}

  @Get()
  list(@Query() query: PlanQueryDto) {
    return this.plans.list(query);
  }

  @Get('mine')
  @UseGuards(AuthGuard)
  mine(@Req() request: AuthenticatedRequest, @Query() query: PlanQueryDto) {
    return this.plans.list(query, request.user.id);
  }

  @Get('committed')
  @UseGuards(AuthGuard)
  committed(@Req() request: AuthenticatedRequest, @Query() query: PlanQueryDto) {
    return this.plans.list(query, undefined, request.user.id);
  }

  @Get('mine/:id')
  @UseGuards(AuthGuard)
  ownPlan(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.plans.mine(id, request.user.id);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.plans.detail(id);
  }

  @Get(':id/cover')
  async cover(@Param('id', ParseUUIDPipe) id: string, @Req() request: Request) {
    const access = readCookie(request, 'connect_access');
    const user = access ? await this.auth.authenticate(access).catch(() => undefined) : undefined;
    const cover = await this.plans.cover(id, user?.id);
    return new StreamableFile(cover.buffer, { type: cover.type });
  }

  @Post()
  @UseGuards(AuthGuard)
  create(@Body() dto: CreatePlanDto, @Req() request: AuthenticatedRequest) {
    return this.plans.create(request.user.id, dto);
  }

  @Patch(':id')
  @UseGuards(AuthGuard)
  edit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePlanDto, @Req() request: AuthenticatedRequest) {
    return this.plans.edit(id, request.user.id, dto);
  }

  @Post(':id/publish')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  publish(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.plans.publish(id, request.user.id);
  }

  @Post(':id/cancel')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  cancel(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.plans.cancel(id, request.user.id);
  }

  @Delete(':id')
  @UseGuards(AuthGuard)
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.plans.remove(id, request.user.id);
  }

  @Post(':id/cover')
  @UseGuards(AuthGuard)
  @UseInterceptors(FileInterceptor('cover', { limits: { fileSize: MAX_COVER_BYTES, files: 1 } }))
  upload(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest, @UploadedFile() file?: CoverFile) {
    return this.plans.upload(id, request.user.id, file);
  }
}
