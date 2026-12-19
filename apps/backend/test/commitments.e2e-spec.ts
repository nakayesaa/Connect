import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { MailService } from '../src/infrastructure/mail/mail.service';

const databaseUrl = process.env.TEST_DATABASE_URL;
const suite = databaseUrl ? describe : describe.skip;

suite('Participant commitment (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const emails = Array.from({ length: 4 }, () => `commitment-${randomUUID()}@example.com`);
  const codes = new Map<string, string>();
  const data = {
    title: 'Commitment test plan', description: 'Book a sports court with committed participants.',
    category: 'SPORTS', location: 'Surabaya', participantTarget: 2, priceRupiah: 75000,
    interestDeadline: new Date(Date.now() + 86400000).toISOString(),
    paymentDeadline: new Date(Date.now() + 172800000).toISOString(),
    startsAt: new Date(Date.now() + 259200000).toISOString(),
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl!;
    process.env.JWT_ACCESS_SECRET = randomUUID();
    process.env.JWT_REFRESH_SECRET = randomUUID();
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
  });

  async function account(email: string, name: string) {
    const http = request(app.getHttpServer());
    const challenge = await http.post('/api/auth/register').send({ name, email, password: 'Connect-test-123' }).expect(201);
    const session = await http.post('/api/auth/verify').send({ challengeId: challenge.body.challengeId, code: codes.get(email) }).expect(200);
    return { id: session.body.id, cookies: (session.headers['set-cookie'] as unknown as string[]).map(cookie => cookie.split(';')[0]) };
  }

  it('joins and withdraws, locks terms, and atomically opens payment at capacity', async () => {
    const http = request(app.getHttpServer());
    const [owner, first, second, third] = await Promise.all(emails.map((email, index) => account(email, `Participant ${index}`)));
    const draft = await http.post('/api/plans').set('Cookie', owner.cookies).send(data).expect(201);
    const id = draft.body.id;
    const url = `/api/plans/${id}/commitment`;
    await http.put(url).expect(401);
    await http.put(url).set('Cookie', first.cookies).expect(404);
    await http.post(`/api/plans/${id}/publish`).set('Cookie', owner.cookies).expect(200);
    await http.put(url).set('Cookie', owner.cookies).expect(403);
    await http.get(url).set('Cookie', first.cookies).expect(200, { joined: false, interestedCount: 0, participantTarget: 2, status: 'OPEN_INTEREST' });

    const joined = await http.put(url).set('Cookie', first.cookies).expect(200);
    expect(joined.body).toEqual({ joined: true, interestedCount: 1, participantTarget: 2, status: 'OPEN_INTEREST' });
    await http.put(url).set('Cookie', first.cookies).expect(200, joined.body);
    await http.patch(`/api/plans/${id}`).set('Cookie', owner.cookies).send({ priceRupiah: 100000 }).expect(409);
    await http.get(`/api/plans/${id}/participants`).set('Cookie', first.cookies).expect(403);
    const attendees = await http.get(`/api/plans/${id}/participants`).set('Cookie', owner.cookies).expect(200);
    expect(attendees.body.total).toBe(1);
    expect(attendees.body.items[0].user).toEqual({ id: first.id, name: 'Participant 1' });
    const mine = await http.get('/api/plans/committed').set('Cookie', first.cookies).expect(200);
    expect(mine.body.items.map((plan: { id: string }) => plan.id)).toContain(id);
    await http.delete(url).set('Cookie', first.cookies).expect(200, { joined: false, interestedCount: 0, participantTarget: 2, status: 'OPEN_INTEREST' });
    await http.delete(url).set('Cookie', first.cookies).expect(200, { joined: false, interestedCount: 0, participantTarget: 2, status: 'OPEN_INTEREST' });
    await http.patch(`/api/plans/${id}`).set('Cookie', owner.cookies).send({ priceRupiah: 80000 }).expect(200);
    await http.put(url).set('Cookie', first.cookies).expect(200);

    const attempts = await Promise.all([
      http.put(url).set('Cookie', second.cookies),
      http.put(url).set('Cookie', third.cookies),
    ]);
    expect(attempts.map(response => response.status).sort()).toEqual([200, 409]);
    expect(attempts.find(response => response.status === 200)?.body).toEqual({ joined: true, interestedCount: 2, participantTarget: 2, status: 'PAYMENT_OPEN' });
    await http.get(`/api/plans/${id}`).expect(200).expect(response => {
      expect(response.body).toMatchObject({ status: 'PAYMENT_OPEN', interestedCount: 2, priceRupiah: 80000 });
    });
    expect(await prisma.commitment.count({ where: { planId: id } })).toBe(2);
    await http.put(url).set('Cookie', first.cookies).expect(200, { joined: true, interestedCount: 2, participantTarget: 2, status: 'PAYMENT_OPEN' });
    await http.delete(url).set('Cookie', first.cookies).expect(409);
    await http.post(`/api/plans/${id}/cancel`).set('Cookie', owner.cookies).expect(409);

    const late = await http.post('/api/plans').set('Cookie', owner.cookies).send(data).expect(201);
    await http.post(`/api/plans/${late.body.id}/publish`).set('Cookie', owner.cookies).expect(200);
    await prisma.plan.update({ where: { id: late.body.id }, data: { interestDeadline: new Date(0) } });
    await http.put(`/api/plans/${late.body.id}/commitment`).set('Cookie', first.cookies).expect(409);
    await http.get(`/api/plans/${late.body.id}`).expect(200).expect(response => expect(response.body.status).toBe('EXPIRED'));
    await prisma.plan.update({ where: { id }, data: { paymentDeadline: new Date(0) } });
    await http.get(`/api/plans/${id}`).expect(200).expect(response => expect(response.body.status).toBe('EXPIRED'));
    const expired = await http.get('/api/plans').query({ status: 'EXPIRED', search: data.title }).expect(200);
    expect(expired.body.items.map((plan: { id: string }) => plan.id)).toEqual(expect.arrayContaining([id, late.body.id]));
  });
});
