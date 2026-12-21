import { Injectable, Logger } from '@nestjs/common';
import { MailService } from './mail.service';
import { PlanNotificationRepository } from './plan-notification.repository';

@Injectable()
export class PlanNotificationService {
  private readonly logger = new Logger(PlanNotificationService.name);

  // Injects the persistent notification queue and email transport service.
  constructor(private readonly repository: PlanNotificationRepository, private readonly mail: MailService) {}

  // Claims pending notifications, sends them, and reschedules failed deliveries.
  async deliver() {
    for (const notice of await this.repository.pending()) {
      if (!await this.repository.claim(notice.id)) continue;
      try {
        await this.mail.sendPlanUpdate(notice.user.email, notice.planId, notice.plan.title, notice.kind, notice.id);
        await this.repository.sent(notice.id);
      } catch {
        await this.repository.retryLater(notice.id);
        this.logger.warn(`Plan notification ${notice.id} could not be sent; will retry`);
      }
    }
  }
}
