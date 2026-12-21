import { useCallback, useEffect, useState } from 'react';
import { authApi, type User } from '../auth/auth-api';
import { categories, formatDate, formatPrice, planApi, statuses, type Commitment, type Plan, type PlanStatus } from './plan-api';
import { PlanShell } from './PlanShell';
import PlanPayment from './PlanPayment';

export default function PlanDetailPage({ id }: { id: string }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [joined, setJoined] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  const applyPaymentStatus = useCallback((status: PlanStatus) => {
    setPlan(previous => previous && (previous.status === status ? previous : { ...previous, status }));
  }, []);

  function applyCommitment(commitment: Commitment) {
    setJoined(commitment.joined);
    setPlan(previous => previous && { ...previous, interestedCount: commitment.interestedCount, status: commitment.status });
  }

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [data, session] = await Promise.all([planApi.detail(id), authApi.session()]);
        if (!active) return;
        setPlan(data);
        setUser(session);
        if (session) {
          const state = await planApi.commitment(id);
          if (active) applyCommitment(state);
        }
        if (active) setSessionReady(true);
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : 'Unable to load plan.');
      }
    };
    void load();
    return () => { active = false; };
  }, [id]);

  async function changeCommitment() {
    setBusy(true);
    setActionMessage('');
    try {
      applyCommitment(await (joined ? planApi.withdraw(id) : planApi.join(id)));
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : 'Unable to update commitment.');
      try {
        applyCommitment(await planApi.commitment(id));
      } catch { /* Keep the error visible if the session or connection is unavailable. */ }
    } finally {
      setBusy(false);
    }
  }

  return (
    <PlanShell>
      <section className="plan-detail">
        <a className="plan-text-link" href="/plans">Explore plans</a>
        {message ? <p className="plan-message" role="alert">{message}</p> : !plan ? <p role="status">Loading plan…</p> : (
          <>
            <div className="plan-detail-cover">{plan.coverUrl && <img src={plan.coverUrl} alt={plan.title} />}</div>
            <div className="plan-detail-layout">
              <article>
                <p className="plan-status" data-status={plan.status}>{statuses[plan.status]} · {categories[plan.category]}</p>
                <h1>{plan.title}</h1>
                <p className="plan-subtitle">Hosted by {plan.organizer.name}</p>
                <h2>About the plan</h2>
                <p className="plan-description">{plan.description}</p>
              </article>
              <aside className="plan-detail-info">
                <div className="plan-detail-cost">
                  <strong className="plan-detail-price">{formatPrice(plan.priceRupiah)}</strong>
                  <span>per person</span>
                </div>
                <div className="commitment-progress">
                  <div><strong>{plan.interestedCount}</strong><span> / {plan.participantTarget} interested</span></div>
                  <progress value={plan.interestedCount} max={plan.participantTarget} aria-label="Participant interest" />
                </div>
                <dl>
                  <div><dt>Location</dt><dd>{plan.location}</dd></div>
                  <div><dt>When</dt><dd>{formatDate(plan.startsAt)}</dd></div>
                  <div><dt>Interest closes</dt><dd>{formatDate(plan.interestDeadline)}</dd></div>
                  <div><dt>Payment closes</dt><dd>{formatDate(plan.paymentDeadline)}</dd></div>
                </dl>
                <div className="plan-detail-action">
                  {user?.id === plan.organizerId ? <a className="plan-primary" href={`/plans/${id}/edit`}>Manage participants</a> : sessionReady && (
                    <>
                      {plan.status === 'OPEN_INTEREST' && (user
                        ? <button className={joined ? 'plan-secondary' : 'plan-primary'} disabled={busy} onClick={changeCommitment}>{busy ? 'Updating…' : joined ? 'Withdraw interest' : "I'm interested"}</button>
                        : <a className="plan-primary" href={'/login?next=' + encodeURIComponent(window.location.pathname)}>Log in to join</a>)}
                      {joined && plan.status === 'OPEN_INTEREST' && <p className="commitment-note">You're interested. Payment opens when the target is reached.</p>}
                      {plan.status === 'PAYMENT_OPEN' && <p className="commitment-note">{joined ? "You're committed. Payment is now open." : 'The participant target has been reached.'}</p>}
                      {joined && ['CANCELLED', 'EXPIRED', 'CONFIRMED'].includes(plan.status) && <p className="commitment-note">You committed to this plan. Status: {statuses[plan.status]}.</p>}
                    </>
                  )}
                  {actionMessage && <p className="plan-message" role="alert">{actionMessage}</p>}
                </div>
              </aside>
              {sessionReady && ['PAYMENT_OPEN', 'CONFIRMED', 'EXPIRED', 'CANCELLED'].includes(plan.status) && <PlanPayment id={id} joined={joined} status={plan.status} onStatus={applyPaymentStatus} />}
            </div>
          </>
        )}
      </section>
    </PlanShell>
  );
}
