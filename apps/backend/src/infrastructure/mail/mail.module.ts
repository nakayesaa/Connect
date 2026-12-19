import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { PlanNotificationRepository } from './plan-notification.repository';
import { PlanNotificationService } from './plan-notification.service';
import { MailService } from './mail.service';

@Module({
  imports: [DatabaseModule],
  providers: [MailService, PlanNotificationRepository, PlanNotificationService],
  exports: [MailService, PlanNotificationService],
})
export class MailModule {}
