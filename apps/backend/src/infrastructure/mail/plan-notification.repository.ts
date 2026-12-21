import { Injectable } from '@nestjs/common';
import { PlanNotificationKind, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';

// Queues a unique event notification for one recipient or every plan member and organizer.
export async function queuePlanNotification(transaction: Prisma.TransactionClient, planId: string, kind: PlanNotificationKind, userId?: string) {
  if (userId) {
    await transaction.planNotification.createMany({ data: [{ planId, kind, userId }], skipDuplicates: true });
    return;
  }

  const plan = await transaction.plan.findUniqueOrThrow({
    where: { id: planId },
    select: { organizerId: true, commitments: { select: { userId: true } } },
  });
  const recipients = new Set(plan.commitments.map(commitment => commitment.userId));
  if (plan.organizerId) recipients.add(plan.organizerId);
  await transaction.planNotification.createMany({
    data: [...recipients].map(recipientId => ({ planId, kind, userId: recipientId })),
    skipDuplicates: true,
  });
}

@Injectable()
export class PlanNotificationRepository {
  // Injects Prisma for access to the persistent notification queue.
  constructor(private readonly prisma: PrismaService) {}

  // Loads a bounded batch of unsent notifications ready for delivery.
  pending() {
    return this.prisma.planNotification.findMany({
      where: { sentAt: null, availableAt: { lte: new Date() } },
      include: { plan: { select: { title: true } }, user: { select: { email: true } } },
      orderBy: { availableAt: 'asc' },
      take: 30,
    });
  }

  // Temporarily reserves a notification to prevent simultaneous delivery.
  async claim(id: string) {
    const result = await this.prisma.planNotification.updateMany({
      where: { id, sentAt: null, availableAt: { lte: new Date() } },
      data: { availableAt: new Date(Date.now() + 60000) },
    });
    return result.count === 1;
  }

  // Schedules a failed email for retry after one hour.
  retryLater(id: string) {
    return this.prisma.planNotification.update({ where: { id }, data: { availableAt: new Date(Date.now() + 60 * 60 * 1000) } });
  }

  // Records successful SMTP acceptance so the notification leaves the queue.
  sent(id: string) {
    return this.prisma.planNotification.update({ where: { id }, data: { sentAt: new Date() } });
  }
}
