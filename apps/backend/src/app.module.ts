import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './modules/auth/auth.module';
import { CommitmentModule } from './modules/commitments/commitment.module';
import { PaymentModule } from './modules/payments/payment.module';
import { PlanModule } from './modules/plans/plan.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), HealthModule, AuthModule, PlanModule, CommitmentModule, PaymentModule],
})
export class AppModule {}

