import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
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
