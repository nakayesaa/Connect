import { Module } from '@nestjs/common';
import { MailModule } from '../../infrastructure/mail/mail.module';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AuthModule } from '../auth/auth.module';
import { PaymentController } from './controllers/payment.controller';
import { PaymentRepository } from './repositories/payment.repository';
import { MidtransService } from './services/midtrans.service';
import { PaymentMaintenanceService } from './services/payment-maintenance.service';
import { PaymentService } from './services/payment.service';

@Module({
  imports: [DatabaseModule, AuthModule, MailModule],
  controllers: [PaymentController],
  providers: [PaymentRepository, PaymentService, MidtransService, PaymentMaintenanceService],
})
export class PaymentModule {}
