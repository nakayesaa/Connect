import { Injectable } from '@nestjs/common';
import { Payment, Prisma } from '../../../generated/prisma/client';
import { queuePlanNotification } from '../../../infrastructure/mail/plan-notification.repository';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

@Injectable()
export class PaymentRepository {
  // Injects Prisma for payment and plan database operations.
  constructor(private readonly prisma: PrismaService) {}

  // Runs payment and plan state changes under the same database row lock.
  withPlanLock<T>(planId: string, action: (transaction: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.withPlanLock(planId, action);
  }

  // Loads a plan with its total participant commitments.
  plan(id: string, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.plan.findUnique({ where: { id }, include: { _count: { select: { commitments: true } } } });
  }

  // Finds a participant commitment with the customer name and email.
  member(planId: string, userId: string, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.commitment.findUnique({
      where: { planId_userId: { planId, userId } },
      include: { user: { select: { name: true, email: true } } },
    });
  }

  // Retrieves the participant payment attempts ordered from newest to oldest.
  history(planId: string, userId: string) {
    return this.prisma.payment.findMany({ where: { planId, userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  }

  // Marks a refund as pending only after the provider accepts the request.
  markRefundPending(id: string) {
    return this.prisma.payment.updateMany({ where: { id, status: 'REFUND_REQUIRED' }, data: { status: 'REFUND_PENDING' } });
  }

  // Finds the latest payment attempt for a participant.
  latest(planId: string, userId: string, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.payment.findFirst({ where: { planId, userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  }

  // Finds an existing payable or completed attempt to prevent duplicate payment.
  async active(planId: string, userId: string, transaction: Prisma.TransactionClient) {
    const payments = await transaction.payment.findMany({
      where: { planId, userId, status: { in: ['PENDING', 'PAID', 'REFUND_REQUIRED', 'REFUND_PENDING', 'REFUNDED', 'REVIEW_REQUIRED'] } },
      orderBy: { createdAt: 'desc' },
    });
    return payments.find(payment => payment.status !== 'PENDING') || payments[0];
  }

  // Looks up a payment attempt using its order ID.
  find(id: string, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.payment.findUnique({ where: { id } });
  }

  // Creates a pending payment attempt using the plan price.
  create(planId: string, userId: string, amountRupiah: number, transaction: Prisma.TransactionClient) {
    return transaction.payment.create({ data: { planId, userId, amountRupiah } });
  }

  // Reserves a short checkout lease to prevent concurrent token creation.
  claimCheckout(payment: Payment, transaction: Prisma.TransactionClient) {
    return transaction.payment.update({
      where: { id: payment.id },
      data: { checkoutLeaseUntil: new Date(Date.now() + 30000) },
    });
  }

  // Releases the matching checkout lease after a gateway failure.
  releaseCheckout(payment: Payment) {
    return this.prisma.payment.updateMany({
      where: { id: payment.id, checkoutLeaseUntil: payment.checkoutLeaseUntil },
      data: { checkoutLeaseUntil: null },
    });
  }

  // Persists the gateway token, redirect URL, and expiry under the current lease.
  async storeCheckout(payment: Payment, data: { token: string; redirectUrl: string; expiresAt: Date }) {
    await this.prisma.payment.updateMany({
      where: { id: payment.id, status: 'PENDING', checkoutLeaseUntil: payment.checkoutLeaseUntil },
      data: { snapToken: data.token, redirectUrl: data.redirectUrl, checkoutExpiresAt: data.expiresAt, checkoutLeaseUntil: null },
    });
    return this.prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  }

  // Reads the plan and paid participant count from one consistent database snapshot.
  summary(planId: string) {
    return this.prisma.$transaction(async transaction => ({
      plan: await this.plan(planId, transaction),
      paidCount: await this.paidCount(planId, transaction),
    }), { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  // Counts distinct participants with a verified paid transaction.
  paidCount(planId: string, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.commitment.count({ where: { planId, payments: { some: { status: 'PAID' } } } });
  }

  // Finds another paid transaction for the same participant to detect duplicate settlement.
  otherPaid(payment: Payment, transaction: Prisma.TransactionClient) {
    return transaction.payment.findFirst({ where: { planId: payment.planId, userId: payment.userId, id: { not: payment.id }, status: 'PAID' } });
  }

  // Persists the verified payment state and provider information.
  update(id: string, data: Prisma.PaymentUpdateInput, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.payment.update({ where: { id }, data });
  }

  // Marks the plan CONFIRMED and queues confirmation emails in the same transaction.
  async confirm(planId: string, transaction: Prisma.TransactionClient) {
    await transaction.plan.update({ where: { id: planId }, data: { status: 'CONFIRMED' } });
    await queuePlanNotification(transaction, planId, 'CONFIRMED');
  }

  // Expires a plan and marks previously paid transactions as requiring refunds.
  async expirePlan(planId: string, transaction: Prisma.TransactionClient) {
    await transaction.plan.update({ where: { id: planId }, data: { status: 'EXPIRED' } });
    await transaction.payment.updateMany({ where: { planId, status: 'PAID' }, data: { status: 'REFUND_REQUIRED' } });
    await queuePlanNotification(transaction, planId, 'EXPIRED');
  }

  // Expires interest-stage plans whose participant deadline has passed.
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

  // Counts unresolved payment attempts before finalizing an overdue plan.
  pendingCount(planId: string, transaction: Prisma.TransactionClient) {
    return transaction.payment.count({ where: { planId, status: 'PENDING' } });
  }

  // Finds payment-stage plans that reached the payment deadline.
  duePlans() {
    return this.prisma.plan.findMany({ where: { status: 'PAYMENT_OPEN', paymentDeadline: { lte: new Date() } }, select: { id: true }, take: 50, orderBy: { paymentDeadline: 'asc' } });
  }

  // Selects pending payments and outstanding refunds for background reconciliation.
  checkablePayments() {
    return this.prisma.payment.findMany({
      where: { status: { in: ['PENDING', 'REFUND_REQUIRED', 'REFUND_PENDING'] } },
      orderBy: [{ checkedAt: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }],
      take: 50,
    });
  }
}
