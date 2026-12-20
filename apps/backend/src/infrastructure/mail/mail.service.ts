import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PlanNotificationKind } from '../../generated/prisma/client';
import { createTransport } from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async sendLoginCode(email: string, code: string) {
    return this.send(email, 'Your Connect verification code', `Your Connect verification code is ${code}. It expires in 5 minutes and can only be used once. If you did not request this code, you can ignore this email.`);
  }

  async sendPlanUpdate(email: string, planId: string, title: string, kind: PlanNotificationKind) {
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
    return this.send(email, `${subject}: ${title}`, `${title}\n\n${text}\n\n${origin}/plans/${planId}`);
  }

  private async send(email: string, subject: string, text: string) {
    const host = this.config.get<string>('SMTP_HOST');
    const from = this.config.get<string>('SMTP_FROM');
    const port = Number(this.config.get<string>('SMTP_PORT') || 587);
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASSWORD');
    if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535 || Boolean(user) !== Boolean(pass)) {
      throw new ServiceUnavailableException('Email service is temporarily unavailable.');
    }

    const transport = createTransport({
      host,
      port,
      secure: port === 465,
      ...(user && pass ? { auth: { user, pass } } : {}),
      requireTLS: this.config.get<string>('NODE_ENV') === 'production' && port !== 465,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    try {
      await transport.sendMail({
        from,
        to: email,
        subject,
        text,
      });
    } catch {
      this.logger.warn('Failed to deliver an email');
      throw new ServiceUnavailableException('Unable to send email. Please try again.');
    } finally {
      transport.close();
    }
  }
}
