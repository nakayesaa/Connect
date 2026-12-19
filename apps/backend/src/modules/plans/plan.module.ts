import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AuthModule } from '../auth/auth.module';
import { PlanController } from './controllers/plan.controller';
import { PlanRepository } from './repositories/plan.repository';
import { PlanCoverService } from './services/plan-cover.service';
import { PlanService } from './services/plan.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [PlanController],
  providers: [PlanRepository, PlanService, PlanCoverService],
})
export class PlanModule {}
