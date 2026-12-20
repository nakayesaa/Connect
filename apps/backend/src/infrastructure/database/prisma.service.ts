import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../../generated/prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  }

  withPlanLock<T>(planId: string, action: (transaction: Prisma.TransactionClient) => Promise<T>) {
    return this.$transaction(async transaction => {
      // Serialize membership and payment transitions for the same plan.
      await transaction.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${planId} FOR UPDATE`;
      return action(transaction);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
