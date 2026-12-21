import { Injectable } from '@nestjs/common';
import { Plan, Prisma } from '../../../generated/prisma/client';
import { queuePlanNotification } from '../../../infrastructure/mail/plan-notification.repository';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { PlanQueryDto } from '../dto/plan.dto';

const organizer = { select: { id: true, name: true } } satisfies Prisma.UserDefaultArgs;
const include = { organizer, _count: { select: { commitments: true } } } satisfies Prisma.PlanInclude;

@Injectable()
export class PlanRepository {
  // Injects Prisma to access plan records in PostgreSQL.
  constructor(private readonly prisma: PrismaService) {}

  // Inserts a plan with its organizer and commitment count.
  create(data: Prisma.PlanUncheckedCreateInput) {
    return this.prisma.plan.create({ data, include });
  }

  // Retrieves a plan by ID with organizer and commitment information.
  find(id: string) {
    return this.prisma.plan.findUnique({ where: { id }, include });
  }

  // Builds visibility and search filters and retrieves a consistent paginated result.
  async list(query: PlanQueryDto, organizerId?: string, participantId?: string) {
    const now = new Date();
    const visibility: Prisma.PlanWhereInput = organizerId
      ? { organizerId }
      : { organizerId: { not: null }, status: { not: 'DRAFT' }, ...(participantId ? { commitments: { some: { userId: participantId } } } : {}) };
    const status: Prisma.PlanWhereInput = query.status === 'EXPIRED'
      ? { OR: [{ status: 'EXPIRED' }, { status: 'OPEN_INTEREST', interestDeadline: { lte: now } }, { status: 'PAYMENT_OPEN', paymentDeadline: { lte: now } }] }
      : query.status === 'OPEN_INTEREST'
        ? { status: 'OPEN_INTEREST', interestDeadline: { gt: now } }
        : query.status === 'PAYMENT_OPEN' ? { status: 'PAYMENT_OPEN', paymentDeadline: { gt: now } }
          : query.status ? { status: query.status } : {};
    const where: Prisma.PlanWhereInput = {
      AND: [
        visibility,
        status,
        query.category ? { category: query.category } : {},
        query.location ? { location: { contains: query.location, mode: 'insensitive' } } : {},
        query.search ? { OR: [
          { title: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
        ] } : {},
      ],
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.plan.findMany({
        where, include, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit, take: query.limit,
      }),
      this.prisma.plan.count({ where }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return { items, total };
  }

  // Updates an unchanged plan and queues cancellation notifications atomically.
  async update(plan: Plan, data: Prisma.PlanUncheckedUpdateInput) {
    return this.prisma.$transaction(async transaction => {
      const updated = await transaction.plan.updateMany({
        where: { id: plan.id, organizerId: plan.organizerId, updatedAt: plan.updatedAt, status: plan.status },
        data,
      });
      if (!updated.count) return null;
      if (data.status === 'CANCELLED') await queuePlanNotification(transaction, plan.id, 'CANCELLED');
      return transaction.plan.findUnique({ where: { id: plan.id }, include });
    });
  }

  // Deletes a plan only if its recorded version and status still match.
  async remove(plan: Plan) {
    const deleted = await this.prisma.plan.deleteMany({
      where: { id: plan.id, organizerId: plan.organizerId, updatedAt: plan.updatedAt, status: plan.status },
    });
    return deleted.count === 1;
  }
}
