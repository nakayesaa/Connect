import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { MailService } from '../src/infrastructure/mail/mail.service';

const databaseUrl = process.env.TEST_DATABASE_URL;
const suite = databaseUrl ? describe : describe.skip;

suite('Plan management (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let uploadDir: string;
  const emails = [`plan-owner-${randomUUID()}@example.com`, `plan-other-${randomUUID()}@example.com`];
  const codes = new Map<string, string>();
  const title = `Padel Club ${randomUUID()}`;
  const data = {
    title, description: 'A small group booking a sports court together.',
    category: 'SPORTS', location: 'Surabaya', participantTarget: 8, priceRupiah: 75000,
    interestDeadline: new Date(Date.now() + 86400000).toISOString(),
    paymentDeadline: new Date(Date.now() + 172800000).toISOString(),
    startsAt: new Date(Date.now() + 259200000).toISOString(),
  };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jELsAAAAASUVORK5CYII=', 'base64');

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl!;
    process.env.JWT_ACCESS_SECRET = randomUUID();
    process.env.JWT_REFRESH_SECRET = randomUUID();
    uploadDir = await mkdtemp(join(tmpdir(), 'connect-plan-test-'));
    process.env.UPLOAD_DIR = uploadDir;
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({ sendLoginCode: async (email: string, code: string) => { codes.set(email, code); } })
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.plan.deleteMany({ where: { organizer: { email: { in: emails } } } });
      await prisma.user.deleteMany({ where: { email: { in: emails } } });
    }
    await app?.close();
    if (uploadDir) await rm(uploadDir, { recursive: true, force: true });
  });

  async function createAccount(email: string) {
    const http = request(app.getHttpServer());
    const challenge = await http.post('/api/auth/register').send({ name: 'Plan Tester', email, password: 'Connect-test-123' }).expect(201);
    const session = await http.post('/api/auth/verify').send({ challengeId: challenge.body.challengeId, code: codes.get(email) }).expect(200);
    return (session.headers['set-cookie'] as unknown as string[]).map(cookie => cookie.split(';')[0]);
  }

  it('supports owner CRUD, image upload, public search, publishing and cancellation', async () => {
    const http = request(app.getHttpServer());
    const owner = await createAccount(emails[0]);
    const other = await createAccount(emails[1]);

    await http.post('/api/plans').send(data).expect(401);
    await http.post('/api/plans').set('Cookie', owner).send({ ...data, organizerId: randomUUID() }).expect(400);
    await http.post('/api/plans').set('Cookie', owner).send({ ...data, paymentDeadline: data.interestDeadline }).expect(400);
    const created = await http.post('/api/plans').set('Cookie', owner).send(data).expect(201);
    const id = created.body.id;
    expect(created.body).toMatchObject({ title, status: 'DRAFT', participantTarget: 8, priceRupiah: 75000 });
    expect(created.body.organizer.email).toBeUndefined();
    await http.get(`/api/plans/${id}`).expect(404);
    await http.get('/api/plans/mine').expect(401);
    await http.get(`/api/plans/mine/${id}`).set('Cookie', owner).expect(200);
    await http.get(`/api/plans/mine/${id}`).set('Cookie', other).expect(403);
    await http.patch(`/api/plans/${id}`).set('Cookie', other).send({ title: 'Other title' }).expect(403);
    await http.delete(`/api/plans/${id}`).set('Cookie', other).expect(403);
    await http.post(`/api/plans/${id}/publish`).set('Cookie', other).expect(403);
    await http.patch(`/api/plans/${id}`).set('Cookie', owner).send({ title: null }).expect(400);
    const edited = await http.patch(`/api/plans/${id}`).set('Cookie', owner).send({ participantTarget: 10 }).expect(200);
    expect(edited.body.participantTarget).toBe(10);
    await http.post(`/api/plans/${id}/cover`).attach('cover', png, 'cover.png').expect(401);
    await http.post(`/api/plans/${id}/cover`).set('Cookie', other).attach('cover', png, 'cover.png').expect(403);
    await http.post(`/api/plans/${id}/cover`).set('Cookie', owner).attach('cover', Buffer.from('invalid'), 'cover.png').expect(400);
    await http.post(`/api/plans/${id}/cover`).set('Cookie', owner).attach('cover', Buffer.alloc(5 * 1024 * 1024 + 1), 'large.png').expect(413);
    const uploaded = await http.post(`/api/plans/${id}/cover`).set('Cookie', owner).attach('cover', png, 'cover.png').expect(201);
    expect(uploaded.body.coverUrl).toBe(`/api/plans/${id}/cover`);
    await http.get(uploaded.body.coverUrl).expect(404);
    await http.get(uploaded.body.coverUrl).set('Cookie', owner).expect(200).expect('Content-Type', 'image/png');
    await http.post(`/api/plans/${id}/publish`).set('Cookie', owner).expect(200);
    const published = await http.get(`/api/plans/${id}`).expect(200);
    expect(published.body.status).toBe('OPEN_INTEREST');
    await http.get(uploaded.body.coverUrl).expect(200).expect('Content-Type', 'image/png');
    const results = await http.get('/api/plans').query({ search: title.toLowerCase(), category: 'SPORTS', location: 'surabaya', status: 'OPEN_INTEREST', page: 1, limit: 1 }).expect(200);
    expect(results.body).toMatchObject({ total: 1, page: 1, limit: 1, totalPages: 1 });
    expect(results.body.items[0].id).toBe(id);
    const empty = await http.get('/api/plans').query({ search: title, category: 'TRIPS' }).expect(200);
    expect(empty.body.total).toBe(0);
    await http.get('/api/plans?limit=51').expect(400);
    await http.delete(`/api/plans/${id}`).set('Cookie', owner).expect(409);
    await http.post(`/api/plans/${id}/cancel`).set('Cookie', owner).expect(200);
    await http.patch(`/api/plans/${id}`).set('Cookie', owner).send({ title: 'Cancelled edit' }).expect(409);
    const cancelled = await http.get(`/api/plans/${id}`).expect(200);
    expect(cancelled.body.status).toBe('CANCELLED');
    const draft = await http.post('/api/plans').set('Cookie', owner).send(data).expect(201);
    await http.delete(`/api/plans/${draft.body.id}`).set('Cookie', owner).expect(204);
    await http.get(`/api/plans/mine/${draft.body.id}`).set('Cookie', owner).expect(404);
  });
});
