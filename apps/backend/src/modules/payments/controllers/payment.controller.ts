import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, type AuthenticatedRequest } from '../../auth/guards/auth.guard';
import { PaymentService } from '../services/payment.service';

@Controller()
export class PaymentController {
  constructor(private readonly payments: PaymentService) {}

  @Get('plans/:id/payments')
  summary(@Param('id', ParseUUIDPipe) id: string) {
    return this.payments.summary(id);
  }

  @Get('plans/:id/payment')
  @UseGuards(AuthGuard)
  history(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.payments.history(id, request.user.id);
  }

  @Post('plans/:id/payment/checkout')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  checkout(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.payments.checkout(id, request.user.id);
  }

  @Post('plans/:id/payment/sync')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  sync(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.payments.sync(id, request.user.id);
  }

  @Post('payments/midtrans/notification')
  @HttpCode(200)
  notification(@Body() body: unknown) {
    return this.payments.notification(body);
  }
}
