import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AuthGuard, Roles } from '../src/modules/auth/guards/auth.guard';
import { MailService } from '../src/infrastructure/mail/mail.service';
import { AuthModule } from '../src/modules/auth/auth.module';

@Controller('test-admin')
@UseGuards(AuthGuard)
@Roles('ADMIN')
class AdminController {
  @Get()
  get() { return { allowed: true }; }
}

const databaseUrl = process.env.TEST_DATABASE_URL;
const suite = databaseUrl ? describe : describe.skip;

suite('Authentication (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = `auth-${randomUUID()}@example.com`;
  const password = 'Connect-test-123';
  const sendLoginCode = jest.fn<Promise<void>, [string, string]>().mockResolvedValue(undefined);
  const latestCode = () => sendLoginCode.mock.calls.at(-1)![1];
  const registration = { name: 'Test User', email, password };
  const cookies = (response: request.Response) => (response.headers['set-cookie'] as unknown as string[]).map(cookie => cookie.split(';')[0]);

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl!;
    process.env.JWT_ACCESS_SECRET = randomUUID();
    process.env.JWT_REFRESH_SECRET = randomUUID();
    const module = await Test.createTestingModule({ imports: [AppModule, AuthModule], controllers: [AdminController] })
      .overrideProvider(MailService).useValue({ sendLoginCode }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { email } });
    await app?.close();
  });

  it('validates registration, logs in, rotates sessions, enforces roles and logs out', async () => {
    const http = request(app.getHttpServer());
    await http.get('/api/auth/me').expect(401);
    await http.post('/api/auth/register').send({ ...registration, password: 'short' }).expect(400);
    await http.post('/api/auth/register').send({ ...registration, role: 'ADMIN' }).expect(400);
    const registered = await http.post('/api/auth/register').send(registration).expect(201);
    expect(registered.body).toMatchObject({ challengeId: expect.any(String), expiresIn: 300 });
    expect(registered.headers['set-cookie']).toBeUndefined();
    expect(sendLoginCode).toHaveBeenCalledWith(email, expect.stringMatching(/^\d{6}$/));
    const registrationCode = latestCode();
    const verifiedRegistration = await http.post('/api/auth/verify').send({ challengeId: registered.body.challengeId, code: registrationCode }).expect(200);
    expect(verifiedRegistration.body).toMatchObject({ name: registration.name, email, role: 'USER' });
    expect(verifiedRegistration.body.passwordHash).toBeUndefined();
    await http.post('/api/auth/verify').send({ challengeId: registered.body.challengeId, code: registrationCode }).expect(401);
    await http.post('/api/auth/logout').set('Cookie', cookies(verifiedRegistration)).expect(204);
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).passwordHash).not.toBe(password);
    await http.post('/api/auth/register').send(registration).expect(409);
    await http.post('/api/auth/login').send({ email, password: 'wrong-password' }).expect(401);
    await http.post('/api/auth/login').send({ email, password }).expect(429);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const resetCooldown = () => prisma.loginChallenge.update({ where: { userId: user.id }, data: { createdAt: new Date(Date.now() - 61000) } });
    await resetCooldown();
    const locked = await http.post('/api/auth/login').send({ email, password }).expect(200);
    expect(locked.headers['set-cookie']).toBeUndefined();
    const wrongCode = latestCode() === '000000' ? '111111' : '000000';
    for (let attempt = 0; attempt < 5; attempt++) {
      await http.post('/api/auth/verify').send({ challengeId: locked.body.challengeId, code: wrongCode }).expect(401);
    }
    await http.post('/api/auth/verify').send({ challengeId: locked.body.challengeId, code: latestCode() }).expect(401);
    await resetCooldown();
    const expired = await http.post('/api/auth/login').send({ email, password }).expect(200);
    await prisma.loginChallenge.update({ where: { userId: user.id }, data: { expiresAt: new Date(0) } });
    await http.post('/api/auth/verify').send({ challengeId: expired.body.challengeId, code: latestCode() }).expect(401);
    await resetCooldown();
    const loggedIn = await http.post('/api/auth/login').send({ email: email.toUpperCase(), password }).expect(200);
    expect(loggedIn.headers['set-cookie']).toBeUndefined();
    const verified = await http.post('/api/auth/verify').send({ challengeId: loggedIn.body.challengeId, code: latestCode() }).expect(200);
    const originalCookies = cookies(verified);
    expect(String(verified.headers['set-cookie'])).toContain('HttpOnly');
    await http.get('/api/auth/me').set('Cookie', originalCookies).expect(200);
    await http.get('/api/test-admin').set('Cookie', originalCookies).expect(403);
    const refreshed = await http.post('/api/auth/refresh').set('Cookie', originalCookies).expect(200);
    const rotatedCookies = cookies(refreshed);
    await http.post('/api/auth/refresh').set('Cookie', originalCookies).expect(401);
    await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
    await http.get('/api/test-admin').set('Cookie', rotatedCookies).expect(200);
    await http.post('/api/auth/logout').set('Cookie', rotatedCookies).expect(204);
    await http.get('/api/auth/me').set('Cookie', rotatedCookies).expect(401);
    await http.post('/api/auth/refresh').set('Cookie', rotatedCookies).expect(401);
  });
});
