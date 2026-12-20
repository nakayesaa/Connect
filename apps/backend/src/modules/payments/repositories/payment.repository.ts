import { Injectable } from '@nestjs/common';
import { Payment, Prisma } from '../../../generated/prisma/client';
import { queuePlanNotification } from '../../../infrastructure/mail/plan-notification.repository';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

@Injectable()
export class PaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  withPlanLock<T>(planId: string, action: (transaction: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.withPlanLock(planId, action);
  }

  plan(id: string, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.plan.findUnique({ where: { id }, include: { _count: { select: { commitments: true } } } });
  }

  member(planId: string, userId: string, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.commitment.findUnique({
      where: { planId_userId: { planId, userId } },
      include: { user: { select: { name: true, email: true } } },
    });
  }

  history(planId: string, userId: string) {
    return this.prisma.payment.findMany({ where: { planId, userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  }

  markRefundPending(id: string) {
    return this.prisma.payment.updateMany({ where: { id, status: 'REFUND_REQUIRED' }, data: { status: 'REFUND_PENDING' } });
  }

  latest(planId: string, userId: string, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.payment.findFirst({ where: { planId, userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  }

  async active(planId: string, userId: string, transaction: Prisma.TransactionClient) {
    const payments = await transaction.payment.findMany({
      where: { planId, userId, status: { in: ['PENDING', 'PAID', 'REFUND_REQUIRED', 'REFUND_PENDING', 'REFUNDED', 'REVIEW_REQUIRED'] } },
      orderBy: { createdAt: 'desc' },
    });
    return payments.find(payment => payment.status !== 'PENDING') || payments[0];
  }

  find(id: string, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.payment.findUnique({ where: { id } });
  }

  create(planId: string, userId: string, amountRupiah: number, transaction: Prisma.TransactionClient) {
    return transaction.payment.create({ data: { planId, userId, amountRupiah } });
  }

  claimCheckout(payment: Payment, transaction: Prisma.TransactionClient) {
    return transaction.payment.update({
      where: { id: payment.id },
      data: { checkoutLeaseUntil: new Date(Date.now() + 30000) },
    });
  }

  releaseCheckout(payment: Payment) {
    return this.prisma.payment.updateMany({
      where: { id: payment.id, checkoutLeaseUntil: payment.checkoutLeaseUntil },
      data: { checkoutLeaseUntil: null },
    });
  }

  async storeCheckout(payment: Payment, data: { token: string; redirectUrl: string; expiresAt: Date }) {
    await this.prisma.payment.updateMany({
      where: { id: payment.id, status: 'PENDING', checkoutLeaseUntil: payment.checkoutLeaseUntil },
      data: { snapToken: data.token, redirectUrl: data.redirectUrl, checkoutExpiresAt: data.expiresAt, checkoutLeaseUntil: null },
    });
    return this.prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  }

  summary(planId: string) {
    return this.prisma.$transaction(async transaction => ({
      plan: await this.plan(planId, transaction),
      paidCount: await this.paidCount(planId, transaction),
    }), { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  paidCount(planId: string, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.commitment.count({ where: { planId, payments: { some: { status: 'PAID' } } } });
  }

  otherPaid(payment: Payment, transaction: Prisma.TransactionClient) {
    return transaction.payment.findFirst({ where: { planId: payment.planId, userId: payment.userId, id: { not: payment.id }, status: 'PAID' } });
  }

  update(id: string, data: Prisma.PaymentUpdateInput, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.payment.update({ where: { id }, data });
  }

  async confirm(planId: string, transaction: Prisma.TransactionClient) {
    await transaction.plan.update({ where: { id: planId }, data: { status: 'CONFIRMED' } });
    await queuePlanNotification(transaction, planId, 'CONFIRMED');
  }

  async expirePlan(planId: string, transaction: Prisma.TransactionClient) {
    await transaction.plan.update({ where: { id: planId }, data: { status: 'EXPIRED' } });
    await transaction.payment.updateMany({ where: { planId, status: 'PAID' }, data: { status: 'REFUND_REQUIRED' } });
    await queuePlanNotification(transaction, planId, 'EXPIRED');
  }

  async expireInterest() {
    const due = await this.prisma.plan.findMany({ where: { status: 'OPEN_INTEREST', interestDeadline: { lte: new Date() } }, select: { id: true }, take: 50, orderBy: { interestDeadline: 'asc' } });
    for (const plan of due) {
      await this.withPlanLock(plan.id, async transaction => {
        const updated = await transaction.plan.updateMany({
          where: { id: plan.id, status: 'OPEN_INTEREST', interestDeadline: { lte: new Date() } },
          data: { status: 'EXPIRED' },
        });
        if (updated.count) await queuePlanNotification(transaction, plan.id, 'EXPIRED');
      });
    }
  }

  pendingCount(planId: string, transaction: Prisma.TransactionClient) {
    return transaction.payment.count({ where: { planId, status: 'PENDING' } });
  }

  duePlans() {
    return this.prisma.plan.findMany({ where: { status: 'PAYMENT_OPEN', paymentDeadline: { lte: new Date() } }, select: { id: true }, take: 50, orderBy: { paymentDeadline: 'asc' } });
  }

  checkablePayments() {
    return this.prisma.payment.findMany({
      where: { status: { in: ['PENDING', 'REFUND_REQUIRED', 'REFUND_PENDING'] } },
      orderBy: [{ checkedAt: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }],
      take: 50,
    });
  }
}
