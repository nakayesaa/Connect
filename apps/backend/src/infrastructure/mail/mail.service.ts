import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type { PlanNotificationKind } from '../../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  // Injects SMTP configuration and Prisma for persistent email quota enforcement.
  constructor(private readonly config: ConfigService, private readonly prisma: PrismaService) {}

  // Sends the six-digit authentication code through the configured email service.
  async sendLoginCode(email: string, code: string) {
    return this.send(email, 'Your Connect verification code', `Your Connect verification code is ${code}. It expires in 5 minutes and can only be used once. If you did not request this code, you can ignore this email.`);
  }

  // Builds a plan notification message from its lifecycle event.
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

  // Reserves quota and delivers one email through authenticated TLS SMTP.
  private async send(email: string, subject: string, text: string, notificationId?: string) {
    const host = this.config.get<string>('SMTP_HOST')?.trim();
    const port = Number(this.config.get<string>('SMTP_PORT') || 587);
    const user = this.config.get<string>('SMTP_USER')?.trim();
    const pass = this.config.get<string>('SMTP_PASSWORD')?.trim();
    const from = this.config.get<string>('SMTP_FROM')?.trim();
    if (!host || !user || !pass || !from || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new ServiceUnavailableException('Email service is temporarily unavailable.');
    }

    // Reserve every attempt before contacting SMTP, including ambiguous network failures.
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

    const transport = createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    try {
      const result = await transport.sendMail({
        from: { name: 'Connect', address: from },
        to: email,
        subject,
        text,
        ...(notificationId ? { headers: { 'X-Connect-Notification-Id': notificationId } } : {}),
      });
      if (result.accepted.length !== 1) throw new Error('SMTP did not accept the recipient');
    } catch (error) {
      const code = (error as { responseCode?: unknown })?.responseCode;
      this.logger.warn(typeof code === 'number' ? `SMTP rejected an email (code ${code})` : 'Failed to deliver an email');
      throw new ServiceUnavailableException('Unable to send email. Please try again.');
    } finally {
      transport.close();
    }
  }
}
