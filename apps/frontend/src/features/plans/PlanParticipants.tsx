import { useEffect, useState } from 'react';
import { formatDate, planApi, type Participants } from './plan-api';

export default function PlanParticipants({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const [participants, setParticipants] = useState<Participants | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    planApi.participants(id, page)
      .then(data => { if (active) { setParticipants(data); setMessage(''); } })
      .catch(error => { if (active) setMessage(error instanceof Error ? error.message : 'Unable to load participants.'); });
    return () => { active = false; };
  }, [id, page]);

  return (
    <section className="plan-participants">
      <h2>Participants{participants && <span> ({participants.total})</span>}</h2>
      {message ? <p role="alert" className="plan-message">{message}</p> : !participants ? <p role="status">Loading participants…</p> : participants.items.length === 0 ? (
        <p className="commitment-note">No one has joined yet.</p>
      ) : (
        <ul>{participants.items.map(participant => <li key={participant.user.id}><strong>{participant.user.name}</strong><span>Joined {formatDate(participant.createdAt)}</span></li>)}</ul>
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
