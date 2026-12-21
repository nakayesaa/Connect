import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { effectivePlanStatus } from '../../plans/plan-status';
import { CommitmentRepository } from '../repositories/commitment.repository';

@Injectable()
export class CommitmentService {
  // Injects the repository that handles commitment persistence.
  constructor(private readonly repository: CommitmentRepository) {}

  // Loads a published plan with membership data for the current user.
  private async publicPlan(planId: string, userId: string, transaction?: Prisma.TransactionClient) {
    const plan = await this.repository.findPlan(planId, userId, transaction);
    if (!plan || !plan.organizerId || plan.status === 'DRAFT') throw new NotFoundException('Plan not found');
    return plan;
  }

  // Builds the membership, interested count, target, and plan status response.
  private summary(plan: NonNullable<Awaited<ReturnType<CommitmentRepository['findPlan']>>>) {
    return {
      joined: plan.commitments.length > 0,
      interestedCount: plan._count.commitments,
      participantTarget: plan.participantTarget,
      status: effectivePlanStatus(plan),
    };
  }

  // Returns the current participant commitment summary.
  async status(planId: string, userId: string) {
    return this.summary(await this.publicPlan(planId, userId));
  }

  // Atomically joins a participant and opens payment when the target is reached.
  async join(planId: string, userId: string) {
    return this.repository.withPlanLock(planId, async transaction => {
      const plan = await this.publicPlan(planId, userId, transaction);
      if (plan.organizerId === userId) throw new ForbiddenException('Organizers cannot join their own plan');
      const current = this.summary(plan);
      if (current.joined) return current;
      if (current.status !== 'OPEN_INTEREST' || current.interestedCount >= plan.participantTarget) {
        throw new ConflictException('This plan is no longer accepting interest');
      }

      await this.repository.join(planId, userId, transaction);
      const interestedCount = current.interestedCount + 1;
      const status = interestedCount === plan.participantTarget ? 'PAYMENT_OPEN' : 'OPEN_INTEREST';
      await this.repository.updatePlan(plan, status, transaction);
      return { ...current, joined: true, interestedCount, status };
    });
  }

  // Atomically removes a commitment while the plan is still accepting interest.
  async withdraw(planId: string, userId: string) {
    return this.repository.withPlanLock(planId, async transaction => {
      const plan = await this.publicPlan(planId, userId, transaction);
      const current = this.summary(plan);
      if (!current.joined) return current;
      if (current.status !== 'OPEN_INTEREST') throw new ConflictException('Commitment can no longer be withdrawn');

      await this.repository.withdraw(planId, userId, transaction);
      await this.repository.updatePlan(plan, 'OPEN_INTEREST', transaction);
      return { ...current, joined: false, interestedCount: current.interestedCount - 1 };
    });
  }

  // Validates organizer ownership before returning paginated participant details.
  async participants(planId: string, userId: string, page: number) {
    if (!Number.isInteger(page) || page < 1 || page > 100000) throw new BadRequestException('Invalid page');
    const plan = await this.repository.findPlan(planId, userId);
    if (!plan) throw new NotFoundException('Plan not found');
    if (plan.organizerId !== userId) throw new ForbiddenException('Only the organizer can view participants');
    return this.repository.participants(planId, page, 20);
  }
}
