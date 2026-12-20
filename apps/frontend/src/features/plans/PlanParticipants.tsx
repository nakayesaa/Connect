import { useEffect, useState } from 'react';
import { formatDate, paymentStatuses, planApi, type Participants, type PlanStatus } from './plan-api';

export default function PlanParticipants({ id, status }: { id: string; status: PlanStatus }) {
  const [page, setPage] = useState(1);
  const [participants, setParticipants] = useState<Participants | null>(null);
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    planApi.participants(id, page)
      .then(data => { if (active) { setParticipants(data); setMessage(''); } })
      .catch(error => { if (active) setMessage(error instanceof Error ? error.message : 'Unable to load participants.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, page, revision]);

  return (
    <section className="plan-participants">
      <div className="plan-participants-heading"><h2>Participants{participants && <span> ({participants.total})</span>}</h2><button className="plan-secondary" disabled={loading} onClick={() => setRevision(value => value + 1)}>Refresh participants</button></div>
      {message ? <p role="alert" className="plan-message">{message}</p> : !participants ? <p role="status">Loading participants…</p> : participants.items.length === 0 ? (
        <p className="commitment-note">No one has joined yet.</p>
      ) : (
        <ul>{participants.items.map(participant => {
          const payment = participant.payments.find(item => ['PAID', 'REFUND_REQUIRED', 'REFUND_PENDING', 'REFUNDED', 'REVIEW_REQUIRED'].includes(item.status)) ?? participant.payments[0];
          return <li key={participant.user.id}><strong>{participant.user.name}</strong><span>Joined {formatDate(participant.createdAt)}</span>{status !== 'OPEN_INTEREST' && <span className="participant-payment-status">{payment ? paymentStatuses[payment.status] : 'Unpaid'}</span>}</li>;
        })}</ul>
      )}
      {participants && participants.totalPages > 1 && (
        <div className="plan-pagination">
          <button disabled={page <= 1} onClick={() => setPage(previous => previous - 1)}>Previous</button>
          <span>Page {page} of {participants.totalPages}</span>
          <button disabled={page >= participants.totalPages} onClick={() => setPage(previous => previous + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}
