import { BadGatewayException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Payment, PaymentStatus, Plan, Prisma } from '../../../generated/prisma/client';
import { queuePlanNotification } from '../../../infrastructure/mail/plan-notification.repository';
import { effectivePlanStatus } from '../../plans/plan-status';
import { PaymentRepository } from '../repositories/payment.repository';
import { MidtransService, MidtransStatus } from './midtrans.service';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  // Injects payment persistence and the Midtrans gateway client.
  constructor(private readonly repository: PaymentRepository, private readonly midtrans: MidtransService) {}

  // Loads a published plan and rejects nonexistent or draft plans.
  private async plan(planId: string, transaction?: Prisma.TransactionClient) {
    const plan = await this.repository.plan(planId, transaction);
    if (!plan || !plan.organizerId || plan.status === 'DRAFT') throw new NotFoundException('Plan not found');
    return plan;
  }

  // Checks that the user is committed to the plan before accessing payment.
  private async member(planId: string, userId: string, transaction?: Prisma.TransactionClient) {
    const member = await this.repository.member(planId, userId, transaction);
    if (!member) throw new ForbiddenException('Only committed participants can access payment');
    return member;
  }

  // Selects the payment fields that can be returned to a participant.
  private publicPayment(payment: Payment) {
    return {
      orderId: payment.id, amountRupiah: payment.amountRupiah, status: payment.status,
      providerStatus: payment.providerStatus, paidAt: payment.paidAt, createdAt: payment.createdAt,
    };
  }

  // Returns the plan status, paid participant count, and target.
  async summary(planId: string) {
    const { plan, paidCount } = await this.repository.summary(planId);
    if (!plan || !plan.organizerId || plan.status === 'DRAFT') throw new NotFoundException('Plan not found');
    return { status: effectivePlanStatus(plan), paidCount, participantTarget: plan.participantTarget };
  }

  // Returns payment history only to its committed participant.
  async history(planId: string, userId: string) {
    await this.member(planId, userId);
    return { payments: (await this.repository.history(planId, userId)).map(payment => this.publicPayment(payment)), ...await this.summary(planId) };
  }

  // Validates payment eligibility and safely creates or resumes a gateway checkout.
  async checkout(planId: string, userId: string) {
    await this.member(planId, userId);
    this.midtrans.ensureConfigured();
    const previous = await this.repository.latest(planId, userId);
    if (previous?.status === 'PENDING') await this.synchronize(previous);

    const { payment, plan, member, needsCheckout } = await this.repository.withPlanLock(planId, async transaction => {
      const plan = await this.plan(planId, transaction);
      const member = await this.member(planId, userId, transaction);
      if (effectivePlanStatus(plan) !== 'PAYMENT_OPEN' || !plan.paymentDeadline || plan.paymentDeadline.getTime() - Date.now() < 60000) {
        throw new ConflictException('Payment is not open for this plan');
      }
      const active = await this.repository.active(planId, userId, transaction);
      if (active && active.status !== 'PENDING') throw new ConflictException('This participant already has a payment or refund in progress');
      const payment = active || await this.repository.create(planId, userId, plan.priceRupiah, transaction);
      const needsCheckout = !payment.snapToken || !payment.checkoutExpiresAt || payment.checkoutExpiresAt <= new Date();
      if (!needsCheckout) return { payment, plan, member, needsCheckout };
      if (payment.checkoutLeaseUntil && payment.checkoutLeaseUntil > new Date()) throw new ConflictException('Checkout is being prepared. Try again shortly.');
      return { payment: await this.repository.claimCheckout(payment, transaction), plan, member, needsCheckout };
    });

    let checkout = payment;
    if (needsCheckout) {
      try {
        const result = await this.midtrans.createCheckout(payment.id, payment.amountRupiah, plan.paymentDeadline!, member.user, plan.id);
        checkout = await this.repository.storeCheckout(payment, result);
      } catch (error) {
        await this.repository.releaseCheckout(payment);
        throw error;
      }
    }
    if (checkout.status !== 'PENDING' || !checkout.snapToken || !checkout.redirectUrl || !checkout.checkoutExpiresAt || checkout.checkoutExpiresAt <= new Date()) {
      throw new ConflictException('This checkout is no longer available');
    }
    return { ...this.publicPayment(checkout), token: checkout.snapToken, redirectUrl: checkout.redirectUrl, expiresAt: checkout.checkoutExpiresAt };
  }

  // Reconciles the latest participant payment and finalizes an overdue plan.
  async sync(planId: string, userId: string) {
    await this.member(planId, userId);
    const payment = await this.repository.latest(planId, userId);
    if (payment) await this.synchronize(payment);
    await this.finalize(planId);
    return this.history(planId, userId);
  }

  // Verifies the webhook signature and reconciles the payment with Midtrans.
  async notification(body: unknown) {
    const id = this.midtrans.verifyNotification(body);
    const payment = await this.repository.find(id);
    if (!payment) throw new NotFoundException('Payment not found');
    await this.synchronize(payment);
    await this.finalize(payment.planId);
    return { received: true };
  }

  // Checks gateway order ID, amount, currency, and transaction identity.
  private validateStatus(payment: Payment, response: MidtransStatus) {
    if (response.order_id !== payment.id || !/^\d+(?:\.0+)?$/.test(response.gross_amount) || Number(response.gross_amount) !== payment.amountRupiah || (response.currency && response.currency !== 'IDR')) {
      throw new BadGatewayException('Midtrans payment amount or order does not match');
    }
    if (payment.transactionId && payment.transactionId !== response.transaction_id) {
      throw new BadGatewayException('Midtrans transaction does not match');
    }
  }

  // Converts the Midtrans settlement timestamp into a JavaScript date.
  private settlementTime(response: MidtransStatus) {
    const time = response.settlement_time;
    if (time && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(time)) {
      const parsed = new Date(time.replace(' ', 'T') + '+07:00');
      if (Number.isFinite(parsed.getTime())) return parsed;
    }
    return new Date();
  }

  // Atomically applies verified status changes and confirms fully paid plans.
  private async applyStatus(payment: Payment, response: MidtransStatus, observedAt: Date) {
    this.validateStatus(payment, response);
    return this.repository.withPlanLock(payment.planId, async transaction => {
      const current = await this.repository.find(payment.id, transaction);
      const plan = await this.plan(payment.planId, transaction);
      if (!current) throw new NotFoundException('Payment not found');
      this.validateStatus(current, response);
      if (current.checkedAt && current.checkedAt > observedAt) return current;

      let status: PaymentStatus = current.status;
      let paidAt = current.paidAt;
      const gateway = response.transaction_status;

      if (gateway === 'settlement' && (!response.fraud_status || response.fraud_status === 'accept')) {
        if (!['gopay', 'qris'].includes(response.payment_type || '')) throw new BadGatewayException('Unsupported payment method reported by Midtrans');
        paidAt ??= this.settlementTime(response);
        if (['PENDING', 'FAILED', 'EXPIRED'].includes(current.status)) {
          const onTime = plan.paymentDeadline && paidAt <= plan.paymentDeadline;
          const otherPaid = await this.repository.otherPaid(current, transaction);
          status = plan.status === 'PAYMENT_OPEN' && onTime && !otherPaid ? 'PAID' : 'REFUND_REQUIRED';
        }
      } else if (gateway === 'refund') {
        status = 'REFUNDED';
      } else if (['partial_refund', 'chargeback', 'partial_chargeback'].includes(gateway)) {
        status = 'REVIEW_REQUIRED';
      } else if (current.status === 'PENDING') {
        if (['authorize', 'capture', 'settlement'].includes(gateway)) status = 'REVIEW_REQUIRED';
        else if (gateway === 'expire') status = 'EXPIRED';
        else if (['deny', 'cancel', 'failure'].includes(gateway)) status = 'FAILED';
        else if (gateway !== 'pending') {
          throw new BadGatewayException('Unknown Midtrans transaction status');
        }
      }

      const updated = await this.repository.update(current.id, { status, paidAt, providerStatus: gateway, transactionId: response.transaction_id, checkedAt: observedAt }, transaction);
      if (status === 'PAID' && current.status !== 'PAID') await queuePlanNotification(transaction, plan.id, 'PAYMENT_RECEIVED', current.userId);
      if (status === 'REFUNDED' && current.status !== 'REFUNDED') await queuePlanNotification(transaction, plan.id, 'REFUNDED', current.userId);
      if (status === 'PAID' && plan.status === 'PAYMENT_OPEN' && await this.repository.paidCount(plan.id, transaction) >= plan.participantTarget) {
        await this.repository.confirm(plan.id, transaction);
      }
      return updated;
    });
  }

  // Handles orders absent from Midtrans and expires unusable checkout attempts.
  private async noTransaction(payment: Payment, plan: Plan, observedAt: Date) {
    return this.repository.withPlanLock(plan.id, async transaction => {
      const current = await this.repository.find(payment.id, transaction);
      if (!current) throw new NotFoundException('Payment not found');
      if (current.checkedAt && current.checkedAt > observedAt) return current;
      if (current.status === 'PENDING' && current.transactionId) throw new BadGatewayException('Midtrans transaction status is temporarily missing');
      const expired = current.status === 'PENDING' && (
        plan.status !== 'PAYMENT_OPEN' ||
        (plan.paymentDeadline && plan.paymentDeadline <= new Date()) ||
        (current.checkoutExpiresAt && current.checkoutExpiresAt <= new Date())
      );
      return this.repository.update(current.id, { checkedAt: observedAt, ...(expired ? { status: 'EXPIRED' } : {}) }, transaction);
    });
  }

  // Fetches current gateway status, expires pending orders, and retries required refunds.
  async synchronize(payment: Payment) {
    const plan = await this.plan(payment.planId);
    const observedAt = new Date();
    let response = await this.midtrans.status(payment.id);
    if (!response) return this.noTransaction(payment, plan, observedAt);

    this.validateStatus(payment, response);
    const deadlinePassed = plan.status !== 'PAYMENT_OPEN' || Boolean(plan.paymentDeadline && plan.paymentDeadline <= new Date());
    const checkoutExpired = Boolean(payment.checkoutExpiresAt && payment.checkoutExpiresAt <= new Date());
    if (response.transaction_status === 'pending' && (deadlinePassed || checkoutExpired)) {
      try {
        await this.midtrans.expire(payment.id);
      } catch {
        // Payment may have settled while the expiry request was in flight.
      }
      response = await this.midtrans.status(payment.id);
      if (!response) return this.noTransaction(payment, plan, observedAt);
    }
    const updated = await this.applyStatus(payment, response, observedAt);
    if (updated.status === 'REFUND_REQUIRED' && response.transaction_status === 'settlement') {
      try {
        await this.midtrans.refund(updated.id, updated.amountRupiah);
      } catch {
        this.logger.warn(`Refund ${updated.id} remains required; will retry`);
        return updated;
      }
      await this.repository.markRefundPending(updated.id);
      const refunded = await this.midtrans.status(updated.id);
      if (refunded) return this.applyStatus(updated, refunded, new Date());
    }
    return updated;
  }

  // Closes an overdue plan once every pending transaction has been reconciled.
  async finalize(planId: string) {
    return this.repository.withPlanLock(planId, async transaction => {
      const plan = await this.plan(planId, transaction);
      if (plan.status !== 'PAYMENT_OPEN' || !plan.paymentDeadline || plan.paymentDeadline > new Date()) return;
      if (await this.repository.pendingCount(plan.id, transaction)) return;
      if (await this.repository.paidCount(plan.id, transaction) >= plan.participantTarget) {
        await this.repository.confirm(plan.id, transaction);
      } else {
        await this.repository.expirePlan(plan.id, transaction);
      }
    });
  }
}
