import { Controller, DefaultValuePipe, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, type AuthenticatedRequest } from '../../auth/guards/auth.guard';
import { CommitmentService } from '../services/commitment.service';

@Controller('plans/:id')
@UseGuards(AuthGuard)
export class CommitmentController {
  constructor(private readonly commitments: CommitmentService) {}

  @Get('commitment')
  status(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commitments.status(id, request.user.id);
  }

  @Put('commitment')
  join(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commitments.join(id, request.user.id);
  }

  @Delete('commitment')
  withdraw(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commitments.withdraw(id, request.user.id);
  }

  @Get('participants')
  participants(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest, @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number) {
    return this.commitments.participants(id, request.user.id, page);
  }
}
