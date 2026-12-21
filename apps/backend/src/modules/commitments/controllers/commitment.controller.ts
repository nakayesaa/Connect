import { Controller, DefaultValuePipe, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, type AuthenticatedRequest } from '../../auth/guards/auth.guard';
import { CommitmentService } from '../services/commitment.service';

@Controller('plans/:id')
@UseGuards(AuthGuard)
export class CommitmentController {
  // Injects the participant commitment service for HTTP endpoints.
  constructor(private readonly commitments: CommitmentService) {}

  // Returns the current user membership and interested participant count.
  @Get('commitment')
  status(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commitments.status(id, request.user.id);
  }

  // Registers the authenticated user as an interested participant.
  @Put('commitment')
  join(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commitments.join(id, request.user.id);
  }

  // Requests removal of the authenticated user commitment.
  @Delete('commitment')
  withdraw(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commitments.withdraw(id, request.user.id);
  }

  // Returns a paginated participant list to the authorized organizer.
  @Get('participants')
  participants(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest, @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number) {
    return this.commitments.participants(id, request.user.id, page);
  }
}
