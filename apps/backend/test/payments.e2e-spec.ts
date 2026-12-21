import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHash, randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { MailService } from '../src/infrastructure/mail/mail.service';
import { PaymentMaintenanceService } from '../src/modules/payments/services/payment-maintenance.service';
import type { MidtransStatus } from '../src/modules/payments/services/midtrans.service';

const databaseUrl = process.env.TEST_DATABASE_URL;
const suite = databaseUrl ? describe : describe.skip;

suite('Midtrans Sandbox payment workflow (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const serverKey = 'SB-Mid-server-connect-test';
  const signatureSecret = 'connect-signature-test';
  const emails = Array.from({ length: 3 }, () => `payment-${randomUUID()}@example.com`);
  const codes = new Map<string, string>();
  const orders = new Map<string, { amount: number; status?: MidtransStatus }>();
  const refundKeys: string[] = [];
  const sendPlanUpdate = jest.fn<Promise<void>, [string, string, string, string]>().mockResolvedValue(undefined);
  let checkoutRequests = 0;
  let rejectNextRefund = false;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl!;
    process.env.JWT_ACCESS_SECRET = randomUUID();
    process.env.JWT_REFRESH_SECRET = randomUUID();
    process.env.MIDTRANS_SERVER_KEY = serverKey;
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY = signatureSecret;

    jest.spyOn(global, 'fetch').mockImplementation(async (input, options) => {
      const url = String(input);
      expect((options?.headers as Record<string, string>).Authorization).toBe('Basic ' + Buffer.from(serverKey + ':').toString('base64'));
      if (url === 'https://app.sandbox.midtrans.com/snap/v1/transactions') {
        checkoutRequests++;
        const body = JSON.parse(String(options?.body));
        expect(body.enabled_payments).toEqual(['gopay']);
        expect(body.expiry.duration).toBeGreaterThan(0);
        expect(body.expiry.start_time).toMatch(/\+0700$/);
        const { order_id: id, gross_amount: amount } = body.transaction_details;
        orders.set(id, { amount });
        return Response.json({ token: 'snap-' + id, redirect_url: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/' + id }, { status: 201 });
      }
      const match = /^https:\/\/api\.sandbox\.midtrans\.com\/v2\/([^/]+)\/(status|expire|refund)$/.exec(url);
      if (!match) throw new Error('Unexpected provider request');
      const [, id, action] = match;
      const order = orders.get(id);
      if (!order?.status) return Response.json({ status_code: '404' }, { status: 404 });
      if (action === 'expire') {
        order.status.transaction_status = 'expire';
        return Response.json({ status_code: '200' });
      }
      if (action === 'refund') {
        const body = JSON.parse(String(options?.body));
        expect(body.amount).toBe(order.amount);
        expect(body.refund_key).toBe(id);
        refundKeys.push(body.refund_key);
        if (rejectNextRefund) {
          rejectNextRefund = false;
          return Response.json({ status_code: '414', status_message: 'Insufficient merchant funds' });
        }
        order.status.transaction_status = 'refund';
        return Response.json({ status_code: '200' });
      }
      return Response.json(order.status);
    });

    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({ sendLoginCode: async (email: string, code: string) => { codes.set(email, code); }, sendPlanUpdate })
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.payment.deleteMany({ where: { commitment: { user: { email: { in: emails } } } } });
      await prisma.plan.deleteMany({ where: { organizer: { email: { in: emails } } } });
      await prisma.user.deleteMany({ where: { email: { in: emails } } });
    }
    await app?.close();
    jest.restoreAllMocks();
  });

  async function account(email: string) {
    const http = request(app.getHttpServer());
    const challenge = await http.post('/api/auth/register').send({ name: 'Payment Tester', email, password: 'Connect-test-123' }).expect(201);
    const session = await http.post('/api/auth/verify').send({ challengeId: challenge.body.challengeId, code: codes.get(email) }).expect(200);
    return (session.headers['set-cookie'] as unknown as string[]).map(cookie => cookie.split(';')[0]);
  }

  function providerStatus(orderId: string, status: string, amount?: number) {
    const order = orders.get(orderId)!;
    order.status = {
      order_id: orderId, transaction_id: order.status?.transaction_id || randomUUID(),
      gross_amount: (amount ?? order.amount).toFixed(2), currency: 'IDR',
      payment_type: 'gopay', transaction_status: status, fraud_status: 'accept',
      ...(status === 'settlement' ? { settlement_time: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ') } : {}),
    };
    return order.status;
  }

  function notification(orderId: string) {
    const total = orders.get(orderId)!.amount.toFixed(2);
    return {
      order_id: orderId, gross_amount: total, status_code: '200',
      signature_key: createHash('sha512').update(orderId + '200' + total + signatureSecret).digest('hex'),
      transaction_status: 'settlement',
    };
  }

  it('verifies gateway statuses, prevents duplicate checkout, confirms and refunds expired plans', async () => {
    const http = request(app.getHttpServer());
    const [owner, first, second] = await Promise.all(emails.map(account));
    const createPlan = async () => {
      const date = (days: number) => new Date(Date.now() + days * 86400000).toISOString();
      const plan = await http.post('/api/plans').set('Cookie', owner).send({
        title: 'Payment test plan', description: 'Test payment for a shared booking.', category: 'SPORTS',
        location: 'Surabaya', participantTarget: 2, priceRupiah: 75000,
        interestDeadline: date(1), paymentDeadline: date(2), startsAt: date(3),
      }).expect(201);
      const id = plan.body.id as string;
      await http.post(`/api/plans/${id}/publish`).set('Cookie', owner).expect(200);
      await http.put(`/api/plans/${id}/commitment`).set('Cookie', first).expect(200);
      await http.post(`/api/plans/${id}/payment/checkout`).set('Cookie', first).expect(409);
      await http.put(`/api/plans/${id}/commitment`).set('Cookie', second).expect(200);
      return id;
    };

    const id = await createPlan();
    const checkout = `/api/plans/${id}/payment/checkout`;
    await http.post(checkout).expect(401);
    await http.post(checkout).set('Cookie', owner).expect(403);
    const concurrent = await Promise.all([http.post(checkout).set('Cookie', first), http.post(checkout).set('Cookie', first)]);
    expect(concurrent.some(response => response.status === 200)).toBe(true);
    expect(concurrent.every(response => [200, 409].includes(response.status))).toBe(true);
    const a = concurrent.find(response => response.status === 200)!.body;
    const retried = await http.post(checkout).set('Cookie', first).expect(200);
    expect(retried.body.orderId).toBe(a.orderId);
    expect(checkoutRequests).toBe(1);
    const b = (await http.post(checkout).set('Cookie', second).expect(200)).body;
    expect(a.amountRupiah).toBe(75000);
    expect(a.orderId).not.toBe(b.orderId);
    expect(a.token).toMatch(/^snap-/);
    await http.get(`/api/plans/${id}/payment`).set('Cookie', owner).expect(403);

    const hook = '/api/payments/midtrans/notification';
    await http.post(hook).send({ ...notification(a.orderId), signature_key: '0'.repeat(128) }).expect(401);
    providerStatus(a.orderId, 'pending');
    await http.post(hook).send(notification(a.orderId)).expect(200);
    await http.get(`/api/plans/${id}/payments`).expect(200, { status: 'PAYMENT_OPEN', paidCount: 0, participantTarget: 2 });
    providerStatus(a.orderId, 'settlement', 1);
    await http.post(hook).send(notification(a.orderId)).expect(502);
    providerStatus(a.orderId, 'settlement');
    await http.post(hook).send(notification(a.orderId)).expect(200);
    await http.post(hook).send(notification(a.orderId)).expect(200);
    await http.get(`/api/plans/${id}/payments`).expect(200, { status: 'PAYMENT_OPEN', paidCount: 1, participantTarget: 2 });
    providerStatus(b.orderId, 'settlement');
    await http.post(`/api/plans/${id}/payment/sync`).set('Cookie', second).expect(200);
    await http.get(`/api/plans/${id}/payments`).expect(200, { status: 'CONFIRMED', paidCount: 2, participantTarget: 2 });
    await http.post(checkout).set('Cookie', first).expect(409);

    const failed = await createPlan();
    const firstPayment = (await http.post(`/api/plans/${failed}/payment/checkout`).set('Cookie', first).expect(200)).body;
    const secondPayment = (await http.post(`/api/plans/${failed}/payment/checkout`).set('Cookie', second).expect(200)).body;
    providerStatus(firstPayment.orderId, 'settlement');
    await http.post(hook).send(notification(firstPayment.orderId)).expect(200);
    providerStatus(secondPayment.orderId, 'pending');
    await prisma.plan.update({ where: { id: failed }, data: { paymentDeadline: new Date(0) } });
    const maintenance = app.get(PaymentMaintenanceService);
    sendPlanUpdate.mockRejectedValueOnce(new Error('Temporary mail failure'));
    await maintenance.run();
    const unsent = await prisma.planNotification.findFirst({ where: { planId: { in: [id, failed] }, sentAt: null, availableAt: { gt: new Date() } } });
    expect(unsent).not.toBeNull();
    await prisma.planNotification.updateMany({ where: { planId: { in: [id, failed] }, sentAt: null }, data: { availableAt: new Date(0) } });
    rejectNextRefund = true;
    const awaitingRefund = await http.post(`/api/plans/${failed}/payment/sync`).set('Cookie', first).expect(200);
    expect(awaitingRefund.body.payments[0].status).toBe('REFUND_REQUIRED');
    await maintenance.run();
    await maintenance.run();
    expect((await prisma.plan.findUniqueOrThrow({ where: { id: failed } })).status).toBe('EXPIRED');
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: firstPayment.orderId } })).status).toBe('REFUNDED');
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: secondPayment.orderId } })).status).toBe('EXPIRED');
    expect(refundKeys).toEqual([firstPayment.orderId, firstPayment.orderId]);
    providerStatus(secondPayment.orderId, 'settlement');
    await http.post(hook).send(notification(secondPayment.orderId)).expect(200);
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: secondPayment.orderId } })).status).toBe('REFUNDED');
    expect((await prisma.plan.findUniqueOrThrow({ where: { id: failed } })).status).toBe('EXPIRED');
    expect(refundKeys).toEqual([firstPayment.orderId, firstPayment.orderId, secondPayment.orderId]);
    await maintenance.run();
    expect(await prisma.planNotification.count({ where: { planId: { in: [id, failed] }, sentAt: null } })).toBe(0);
    expect(sendPlanUpdate.mock.calls.map(call => call[3])).toEqual(expect.arrayContaining(['PAYMENT_OPEN', 'PAYMENT_RECEIVED', 'CONFIRMED', 'EXPIRED', 'REFUNDED']));
  });
});
