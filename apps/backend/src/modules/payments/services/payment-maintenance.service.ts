import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PlanNotificationService } from '../../../infrastructure/mail/plan-notification.service';
import { PaymentRepository } from '../repositories/payment.repository';
import { MidtransService } from './midtrans.service';
import { PaymentService } from './payment.service';

@Injectable()
export class PaymentMaintenanceService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentMaintenanceService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  // Injects payment persistence, reconciliation, gateway, and notification services.
  constructor(
    private readonly repository: PaymentRepository,
    private readonly payments: PaymentService,
    private readonly midtrans: MidtransService,
    private readonly notifications: PlanNotificationService,
  ) {}

  // Starts the 30-second background maintenance timer outside tests.
  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => { void this.run(); }, 30000);
    this.timer.unref();
    void this.run();
  }

  // Stops the maintenance timer when the application shuts down.
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // Reconciles payments, expires plans, and delivers queued notifications without overlapping runs.
  async run() {
    if (this.running) return;
    this.running = true;
    try {
      await this.repository.expireInterest();
      if (this.midtrans.configured) {
        // ponytail: process a bounded batch sequentially; use a job queue if reconciliation volume grows.
        const payments = await this.repository.checkablePayments();
        for (const payment of payments) {
          try {
            await this.payments.synchronize(payment);
          } catch {
            await this.repository.update(payment.id, { checkedAt: new Date() });
            this.logger.warn(`Unable to reconcile payment ${payment.id}; will retry`);
          }
        }
      }
      for (const plan of await this.repository.duePlans()) {
        await this.payments.finalize(plan.id);
      }
      await this.notifications.deliver();
    } catch {
      this.logger.warn('Payment maintenance interrupted; will retry');
    } finally {
      this.running = false;
    }
  }
}
