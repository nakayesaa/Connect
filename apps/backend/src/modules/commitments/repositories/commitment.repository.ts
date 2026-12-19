import { Injectable } from '@nestjs/common';
import { Plan, PlanStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

@Injectable()
export class CommitmentRepository {
  constructor(private readonly prisma: PrismaService) {}

  withPlanLock<T>(planId: string, action: (transaction: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.$transaction(async transaction => {
      // Serialize commitment changes for a plan, including the final available place.
      await transaction.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${planId} FOR UPDATE`;
      return action(transaction);
    });
  }

  findPlan(planId: string, userId: string, transaction: Prisma.TransactionClient = this.prisma) {
    return transaction.plan.findUnique({
      where: { id: planId },
      include: {
        _count: { select: { commitments: true } },
        commitments: { where: { userId }, select: { createdAt: true } },
      },
    });
  }

  join(planId: string, userId: string, transaction: Prisma.TransactionClient) {
    return transaction.commitment.create({ data: { planId, userId } });
  }

  withdraw(planId: string, userId: string, transaction: Prisma.TransactionClient) {
    return transaction.commitment.delete({ where: { planId_userId: { planId, userId } } });
  }

  updatePlan(plan: Plan, status: PlanStatus, transaction: Prisma.TransactionClient) {
    return transaction.plan.update({
      where: { id: plan.id },
      data: { status, updatedAt: new Date(Math.max(Date.now(), plan.updatedAt.getTime() + 1)) },
    });
  }

  async participants(planId: string, page: number, limit: number) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.commitment.findMany({
        where: { planId },
        select: { createdAt: true, user: { select: { id: true, name: true } } },
        orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.commitment.count({ where: { planId } }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }
}
