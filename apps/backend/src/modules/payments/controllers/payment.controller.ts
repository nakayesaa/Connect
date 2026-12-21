import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, type AuthenticatedRequest } from '../../auth/guards/auth.guard';
import { PaymentService } from '../services/payment.service';

@Controller()
export class PaymentController {
  // Injects the payment service for checkout and payment endpoints.
  constructor(private readonly payments: PaymentService) {}

  // Returns the public plan payment progress.
  @Get('plans/:id/payments')
  summary(@Param('id', ParseUUIDPipe) id: string) {
    return this.payments.summary(id);
  }

  // Returns the authenticated participant own payment history.
  @Get('plans/:id/payment')
  @UseGuards(AuthGuard)
  history(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.payments.history(id, request.user.id);
  }

  // Creates or resumes checkout for a committed participant.
  @Post('plans/:id/payment/checkout')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  checkout(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.payments.checkout(id, request.user.id);
  }

  // Requests server-side reconciliation of the current participant payment.
  @Post('plans/:id/payment/sync')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  sync(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.payments.sync(id, request.user.id);
  }

  // Receives a signed Midtrans webhook for backend verification.
  @Post('payments/midtrans/notification')
  @HttpCode(200)
  notification(@Body() body: unknown) {
    return this.payments.notification(body);
  }
}
