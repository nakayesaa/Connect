import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { MailService } from '../src/infrastructure/mail/mail.service';

describe('Resend delivery quota', () => {
  const attempt = {
    deleteMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
  };
  const transaction = { $executeRaw: jest.fn(), emailAttempt: attempt };
  const prisma = {
    $transaction: (callback: (tx: typeof transaction) => unknown) => callback(transaction),
  } as unknown as PrismaService;
  const mail = new MailService(new ConfigService({ RESEND_API_KEY: 'test-key' }), prisma);
  const fetchEmail = jest.spyOn(global, 'fetch');

  beforeEach(() => {
    jest.clearAllMocks();
    attempt.count.mockReset().mockResolvedValue(0);
    fetchEmail.mockResolvedValue(new Response('{}', { status: 200 }));
  });

  afterAll(() => fetchEmail.mockRestore());

  it('reserves an attempt and delivers through Resend', async () => {
    await mail.sendLoginCode('user@example.test', '123456');
    expect(attempt.create).toHaveBeenCalledTimes(1);
    expect(fetchEmail).toHaveBeenCalledWith('https://api.resend.com/emails', expect.objectContaining({
      method: 'POST',
      body: expect.stringContaining('123456'),
    }));
  });

  it.each([[100, 100], [0, 3000]])('blocks delivery at quota (%i daily, %i monthly)', async (daily, monthly) => {
    attempt.count.mockResolvedValueOnce(daily).mockResolvedValueOnce(monthly);
    await expect(mail.sendLoginCode('user@example.test', '123456')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchEmail).not.toHaveBeenCalled();
    expect(attempt.create).not.toHaveBeenCalled();
  });

  it('counts failed attempts and uses a stable notification idempotency key', async () => {
    fetchEmail.mockResolvedValue(new Response('{}', { status: 429 }));
    await expect(mail.sendPlanUpdate('user@example.test', 'plan', 'Plan', 'CONFIRMED', 'notice')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(attempt.create).toHaveBeenCalledTimes(1);
    expect(fetchEmail).toHaveBeenCalledWith('https://api.resend.com/emails', expect.objectContaining({
      headers: expect.objectContaining({ 'Idempotency-Key': 'plan-notification/notice' }),
    }));
  });
});
