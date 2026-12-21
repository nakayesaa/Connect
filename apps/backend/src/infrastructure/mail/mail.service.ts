import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PlanNotificationKind } from '../../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService, private readonly prisma: PrismaService) {}

  async sendLoginCode(email: string, code: string) {
    return this.send(email, 'Your Connect verification code', `Your Connect verification code is ${code}. It expires in 5 minutes and can only be used once. If you did not request this code, you can ignore this email.`);
  }

  async sendPlanUpdate(email: string, planId: string, title: string, kind: PlanNotificationKind, notificationId?: string) {
    const messages: Record<PlanNotificationKind, [string, string]> = {
      PAYMENT_OPEN: ['Payment is open', 'The participant target has been reached. Check the plan for its payment status.'],
      PAYMENT_RECEIVED: ['Payment received', 'Your payment has been verified. Check the plan for its current progress and payment status.'],
      CONFIRMED: ['Plan confirmed', 'The payment target has been reached and the plan is confirmed.'],
      EXPIRED: ['Plan expired', 'The plan did not meet its target before the deadline. Check the plan for your payment or refund status.'],
      CANCELLED: ['Plan cancelled', 'The organizer has cancelled the plan.'],
      REFUNDED: ['Refund status updated', 'Midtrans has marked your payment as refunded. Check your payment method for the returned funds.'],
    };
    const [subject, text] = messages[kind];
    const origin = this.config.get<string>('FRONTEND_ORIGIN') || 'http://localhost:5173';
    return this.send(email, `${subject}: ${title}`, `${title}\n\n${text}\n\n${origin}/plans/${planId}`, notificationId);
  }

  private async send(email: string, subject: string, text: string, notificationId?: string) {
    const key = this.config.get<string>('RESEND_API_KEY')?.trim();
    const from = this.config.get<string>('RESEND_FROM')?.trim() || 'Connect <onboarding@resend.dev>';
    if (!key) throw new ServiceUnavailableException('Email service is temporarily unavailable.');

    // Reserve every attempt before contacting Resend, including ambiguous network failures.
    await this.prisma.$transaction(async transaction => {
      await transaction.$executeRaw`SELECT pg_advisory_xact_lock(832147)`;
      const now = Date.now();
      const day = new Date(now - 24 * 60 * 60 * 1000);
      const month = new Date(now - 31 * 24 * 60 * 60 * 1000);
      await transaction.emailAttempt.deleteMany({ where: { createdAt: { lt: month } } });
      const daily = await transaction.emailAttempt.count({ where: { createdAt: { gte: day } } });
      const monthly = await transaction.emailAttempt.count();
      if (daily >= 100 || monthly >= 3000) {
        throw new ServiceUnavailableException('Email quota reached. Please try again later.');
      }
      await transaction.emailAttempt.create({ data: {} });
    });

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json',
          ...(notificationId ? { 'Idempotency-Key': 'plan-notification/' + notificationId } : {}),
        },
        body: JSON.stringify({ from, to: [email], subject, text }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        this.logger.warn(`Resend rejected an email (HTTP ${response.status})`);
        throw new Error('Email rejected');
      }
    } catch {
      throw new ServiceUnavailableException('Unable to send email. Please try again.');
    }
  }
}
