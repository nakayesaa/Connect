import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async sendLoginCode(email: string, code: string) {
    const host = this.config.get<string>('SMTP_HOST');
    const from = this.config.get<string>('SMTP_FROM');
    const port = Number(this.config.get<string>('SMTP_PORT') || 587);
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASSWORD');
    if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535 || Boolean(user) !== Boolean(pass)) {
      throw new ServiceUnavailableException('Email verification is temporarily unavailable.');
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
        subject: 'Your Connect verification code',
        text: `Your Connect verification code is ${code}. It expires in 5 minutes and can only be used once. If you did not request this code, you can ignore this email.`,
      });
    } catch {
      this.logger.warn('Failed to deliver an authentication email');
      throw new ServiceUnavailableException('Unable to send your verification code. Please try again.');
    } finally {
      transport.close();
    }
  }
}
