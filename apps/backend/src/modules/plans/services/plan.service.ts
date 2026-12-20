import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Plan, Prisma } from '../../../generated/prisma/client';
import { CreatePlanDto, PlanQueryDto, UpdatePlanDto } from '../dto/plan.dto';
import { effectivePlanStatus } from '../plan-status';
import { PlanRepository } from '../repositories/plan.repository';
import { CoverFile, PlanCoverService } from './plan-cover.service';

type PlanWithOrganizer = NonNullable<Awaited<ReturnType<PlanRepository['find']>>>;

@Injectable()
export class PlanService {
  constructor(private readonly repository: PlanRepository, private readonly covers: PlanCoverService) {}

  private visible(plan: PlanWithOrganizer) {
    const { coverPath, _count, ...data } = plan;
    return { ...data, interestedCount: _count.commitments, status: effectivePlanStatus(plan), coverUrl: coverPath ? `/api/plans/${plan.id}/cover` : null };
  }

  private validateSchedule(interestDeadline: Date, paymentDeadline: Date | null, startsAt: Date | null) {
    if (!paymentDeadline || !startsAt || ![interestDeadline, paymentDeadline, startsAt].every(date => Number.isFinite(date.getTime())) || interestDeadline <= new Date() || paymentDeadline <= interestDeadline || startsAt <= paymentDeadline) {
      throw new BadRequestException('Interest deadline must be in the future, followed by payment deadline and activity date');
    }
  }

  private async owned(id: string, userId: string) {
    const plan = await this.repository.find(id);
    if (!plan) throw new NotFoundException('Plan not found');
    if (plan.organizerId !== userId) throw new ForbiddenException('Only the organizer can manage this plan');
    return plan;
  }

  private editable(plan: Plan) {
    if (plan.status !== 'DRAFT' && (plan.status !== 'OPEN_INTEREST' || plan.interestDeadline <= new Date())) {
      throw new ConflictException('This plan can no longer be edited');
    }
  }

  private async save(plan: Plan, data: Prisma.PlanUncheckedUpdateInput) {
    const updated = await this.repository.update(plan, data);
    if (!updated) throw new ConflictException('Plan changed. Refresh and try again.');
    return this.visible(updated);
  }

  async create(userId: string, dto: CreatePlanDto) {
    const interestDeadline = new Date(dto.interestDeadline);
    const paymentDeadline = new Date(dto.paymentDeadline);
    const startsAt = new Date(dto.startsAt);
    this.validateSchedule(interestDeadline, paymentDeadline, startsAt);
    return this.visible(await this.repository.create({
      ...dto, interestDeadline, paymentDeadline, startsAt, organizerId: userId,
    }));
  }

  async list(query: PlanQueryDto, userId?: string, participantId?: string) {
    const { items, total } = await this.repository.list(query, userId, participantId);
    return { items: items.map(plan => this.visible(plan)), total, page: query.page, limit: query.limit, totalPages: Math.ceil(total / query.limit) };
  }

  async detail(id: string, userId?: string) {
    const plan = await this.repository.find(id);
    if (!plan || (plan.status === 'DRAFT' && plan.organizerId !== userId) || !plan.organizerId) throw new NotFoundException('Plan not found');
    return this.visible(plan);
  }

  async mine(id: string, userId: string) {
    return this.visible(await this.owned(id, userId));
  }

  async edit(id: string, userId: string, dto: UpdatePlanDto) {
    const plan = await this.owned(id, userId);
    this.editable(plan);
    if (plan._count.commitments > 0) throw new ConflictException('Plan details are locked while participants are committed');
    const interestDeadline = dto.interestDeadline ? new Date(dto.interestDeadline) : plan.interestDeadline;
    const paymentDeadline = dto.paymentDeadline ? new Date(dto.paymentDeadline) : plan.paymentDeadline;
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : plan.startsAt;
    this.validateSchedule(interestDeadline, paymentDeadline, startsAt);
    return this.save(plan, { ...dto, interestDeadline, paymentDeadline, startsAt });
  }

  async publish(id: string, userId: string) {
    const plan = await this.owned(id, userId);
    if (plan.status !== 'DRAFT') throw new ConflictException('Only draft plans can be published');
    this.validateSchedule(plan.interestDeadline, plan.paymentDeadline, plan.startsAt);
    return this.save(plan, { status: 'OPEN_INTEREST' });
  }

  async cancel(id: string, userId: string) {
    const plan = await this.owned(id, userId);
    if (plan.status !== 'OPEN_INTEREST') throw new ConflictException('Only open plans can be cancelled');
    this.editable(plan);
    return this.save(plan, { status: 'CANCELLED' });
  }

  async remove(id: string, userId: string) {
    const plan = await this.owned(id, userId);
    if (plan.status !== 'DRAFT') throw new ConflictException('Only draft plans can be deleted. Cancel published plans instead.');
    if (!await this.repository.remove(plan)) throw new ConflictException('Plan changed. Refresh and try again.');
    await this.covers.remove(plan.coverPath);
  }

  async upload(id: string, userId: string, file: CoverFile | undefined) {
    const plan = await this.owned(id, userId);
    this.editable(plan);
    if (plan._count.commitments > 0) throw new ConflictException('Plan details are locked while participants are committed');
    const filename = await this.covers.store(file);
    try {
      const updated = await this.save(plan, { coverPath: filename });
      await this.covers.remove(plan.coverPath);
      return updated;
    } catch (error) {
      await this.covers.remove(filename);
      throw error;
    }
  }

  async cover(id: string, userId?: string) {
    const plan = await this.repository.find(id);
    if (!plan || !plan.coverPath || !plan.organizerId || (plan.status === 'DRAFT' && plan.organizerId !== userId)) {
      throw new NotFoundException('Cover image not found');
    }
    return this.covers.read(plan.coverPath);
  }
}
