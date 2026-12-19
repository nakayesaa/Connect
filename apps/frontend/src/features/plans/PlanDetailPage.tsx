import { useEffect, useState } from 'react';
import { authApi, type User } from '../auth/auth-api';
import { categories, formatDate, formatPrice, planApi, statuses, type Plan } from './plan-api';
import { PlanShell } from './PlanShell';

export default function PlanDetailPage({ id }: { id: string }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    planApi.detail(id).then(data => { if (active) setPlan(data); }).catch(error => { if (active) setMessage(error.message); });
    authApi.session().then(session => { if (active) setUser(session); });
    return () => { active = false; };
  }, [id]);

  return (
    <PlanShell>
      <section className="plan-detail">
        <a className="plan-text-link" href="/plans">Explore plans</a>
        {message ? <p className="plan-message" role="alert">{message}</p> : !plan ? <p role="status">Loading plan…</p> : (
          <>
            <div className="plan-detail-cover">{plan.coverUrl && <img src={plan.coverUrl} alt={plan.title} />}</div>
            <div className="plan-detail-layout">
              <article>
                <p className="plan-status">{statuses[plan.status]} · {categories[plan.category]}</p>
                <h1>{plan.title}</h1>
                <p className="plan-subtitle">Hosted by {plan.organizer.name}</p>
                <h2>About the plan</h2>
                <p className="plan-description">{plan.description}</p>
              </article>
              <aside className="plan-detail-info">
                <strong className="plan-detail-price">{formatPrice(plan.priceRupiah)}</strong>
                <span>per person</span>
                <dl>
                  <div><dt>Target</dt><dd>{plan.participantTarget} people</dd></div>
                  <div><dt>Location</dt><dd>{plan.location}</dd></div>
                  <div><dt>When</dt><dd>{formatDate(plan.startsAt)}</dd></div>
                  <div><dt>Interest closes</dt><dd>{formatDate(plan.interestDeadline)}</dd></div>
                  <div><dt>Payment closes</dt><dd>{formatDate(plan.paymentDeadline)}</dd></div>
                </dl>
                {user?.id === plan.organizerId && <a className="plan-primary" href={`/plans/${id}/edit`}>Manage plan</a>}
              </aside>
            </div>
          </>
        )}
      </section>
    </PlanShell>
  );
}
