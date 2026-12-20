import type { Plan, PlanStatus } from '../../generated/prisma/client';

export function effectivePlanStatus(plan: Pick<Plan, 'status' | 'interestDeadline' | 'paymentDeadline'>): PlanStatus {
  const now = new Date();
  if (plan.status === 'OPEN_INTEREST' && plan.interestDeadline <= now) return 'EXPIRED';
  if (plan.status === 'PAYMENT_OPEN' && plan.paymentDeadline && plan.paymentDeadline <= now) return 'EXPIRED';
  return plan.status;
}
