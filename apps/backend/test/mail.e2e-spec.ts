import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { MailService } from '../src/infrastructure/mail/mail.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

describe('SMTP delivery quota', () => {
  const attempt = {
    deleteMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
  };
  const transaction = { $executeRaw: jest.fn(), emailAttempt: attempt };
  const prisma = {
    $transaction: (callback: (tx: typeof transaction) => unknown) => callback(transaction),
  } as unknown as PrismaService;
  const mail = new MailService(new ConfigService({
    SMTP_HOST: 'smtp-relay.brevo.com',
    SMTP_PORT: '587',
    SMTP_USER: 'test@smtp-brevo.com',
    SMTP_PASSWORD: 'test-key',
    SMTP_FROM: 'sender@example.test',
  }), prisma);
  const transport = { sendMail: jest.fn(), close: jest.fn() };
  const mockTransport = jest.mocked(createTransport);

  beforeEach(() => {
    jest.clearAllMocks();
    attempt.count.mockReset().mockResolvedValue(0);
    transport.sendMail.mockReset().mockResolvedValue({ accepted: ['user@example.test'] });
    mockTransport.mockReturnValue(transport as unknown as ReturnType<typeof createTransport>);
  });

  it('reserves an attempt and delivers OTP through authenticated TLS SMTP', async () => {
    await mail.sendLoginCode('user@example.test', '123456');
    expect(attempt.create).toHaveBeenCalledTimes(1);
    expect(mockTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: 'smtp-relay.brevo.com',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: 'test@smtp-brevo.com', pass: 'test-key' },
    }));
    expect(transport.sendMail).toHaveBeenCalledWith(expect.objectContaining({
      from: { name: 'Connect', address: 'sender@example.test' },
      to: 'user@example.test',
      text: expect.stringContaining('123456'),
    }));
    expect(transport.close).toHaveBeenCalledTimes(1);
  });

  it.each([[100, 100], [0, 3000]])('blocks delivery at quota (%i daily, %i monthly)', async (daily, monthly) => {
    attempt.count.mockResolvedValueOnce(daily).mockResolvedValueOnce(monthly);
    await expect(mail.sendLoginCode('user@example.test', '123456')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(mockTransport).not.toHaveBeenCalled();
    expect(attempt.create).not.toHaveBeenCalled();
  });

  it('counts failed attempts and includes a stable notification identifier', async () => {
    transport.sendMail.mockRejectedValue(new Error('SMTP delivery rejected'));
    await expect(mail.sendPlanUpdate('user@example.test', 'plan', 'Plan', 'CONFIRMED', 'notice')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(attempt.create).toHaveBeenCalledTimes(1);
    expect(transport.sendMail).toHaveBeenCalledWith(expect.objectContaining({
      headers: { 'X-Connect-Notification-Id': 'notice' },
    }));
    expect(transport.close).toHaveBeenCalledTimes(1);
  });

  it('reports failure if SMTP accepts no recipient', async () => {
    transport.sendMail.mockResolvedValue({ accepted: [] });
    await expect(mail.sendLoginCode('user@example.test', '123456')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(attempt.create).toHaveBeenCalledTimes(1);
    expect(transport.close).toHaveBeenCalledTimes(1);
  });
});
