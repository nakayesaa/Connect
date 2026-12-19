import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AuthGuard, Roles } from '../src/modules/auth/guards/auth.guard';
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
  const registration = { name: 'Test User', email, password };
  const cookies = (response: request.Response) => (response.headers['set-cookie'] as unknown as string[]).map(cookie => cookie.split(';')[0]);

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl!;
    process.env.JWT_ACCESS_SECRET = randomUUID();
    process.env.JWT_REFRESH_SECRET = randomUUID();
    const module = await Test.createTestingModule({ imports: [AppModule, AuthModule], controllers: [AdminController] }).compile();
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
    expect(registered.body).toMatchObject({ name: registration.name, email, role: 'USER' });
    expect(registered.body.passwordHash).toBeUndefined();
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).passwordHash).not.toBe(password);
    await http.post('/api/auth/register').send(registration).expect(409);
    await http.post('/api/auth/login').send({ email, password: 'wrong-password' }).expect(401);
    const loggedIn = await http.post('/api/auth/login').send({ email: email.toUpperCase(), password }).expect(200);
    const originalCookies = cookies(loggedIn);
    expect(String(loggedIn.headers['set-cookie'])).toContain('HttpOnly');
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
