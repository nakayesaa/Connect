import { useEffect, useState, type FormEvent } from 'react';
import { authApi } from '../auth/auth-api';
import { categories, formatDate, formatPrice, planApi, statuses, type PlanList } from './plan-api';
import { PlanShell } from './PlanShell';

export default function PlanListPage({ scope = 'public' }: { scope?: 'public' | 'mine' | 'committed' }) {
  const mine = scope === 'mine';
  const committed = scope === 'committed';
  const personal = scope !== 'public';
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState(personal ? '' : 'OPEN_INTEREST');
  const [query, setQuery] = useState({ search: '', category: '', status: personal ? '' : 'OPEN_INTEREST', page: 1 });
  const [result, setResult] = useState<PlanList | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setMessage('');
    const load = async () => {
      if (personal && !await authApi.session()) {
        if (active) window.location.replace('/login?next=' + encodeURIComponent(window.location.pathname));
        return;
      }
      const params = new URLSearchParams({ page: String(query.page) });
      if (query.search) params.set('search', query.search);
      if (query.category) params.set('category', query.category);
      if (query.status) params.set('status', query.status);
      try {
        const data = await planApi.list(params, scope);
        if (active) setResult(data);
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : 'Unable to load plans.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [query, personal, scope]);

  function searchPlans(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery({ search, category, status, page: 1 });
  }

  return (
    <PlanShell active={mine ? 'mine' : committed ? 'committed' : 'explore'}>
      <header className="plan-discover-header">
        <div>
          <h1>{mine ? 'Your plans.' : committed ? 'Your commitments.' : 'Find your people.'}</h1>
          <p>{mine ? 'Create, publish, and manage your shared plans.' : committed ? 'Follow the plans you have joined.' : 'Discover something worth doing together.'}</p>
        </div>
        <a className="plan-primary" href="/plans/new">Create a plan</a>
      </header>
      <section className="plan-list-section" aria-label={mine ? 'Your plans' : committed ? 'Your commitments' : 'Discover plans'}>
        <form className="plan-filters" onSubmit={searchPlans}>
          <div className="plan-search-field">
            <input aria-label="Search plans" placeholder="Search plans" value={search} onChange={event => setSearch(event.target.value)} />
          </div>
          <select aria-label="Category" value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Status" value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {Object.entries(statuses).filter(([value]) => mine || value !== 'DRAFT').map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button className="plan-primary" type="submit">Search</button>
        </form>
        {message && <p role="alert" className="plan-message">{message}</p>}
        {loading ? <p className="plan-empty" role="status">Loading plans…</p> : !result?.items.length ? (
          <div className="plan-empty"><h2>{mine ? 'No plans yet.' : committed ? 'No commitments yet.' : 'No matching plans.'}</h2><p>{mine ? 'Start with an idea and make it happen.' : committed ? 'Find a plan you want to join.' : 'Create a plan or try a different search.'}</p><a href={committed ? "/plans" : "/plans/new"} className="plan-primary">{committed ? "Explore plans" : "Create a plan"}</a></div>
        ) : (
          <>
            <div className="plan-results-count">{result.total} {result.total === 1 ? 'plan' : 'plans'}</div>
            <div className="plan-grid">
              {result.items.map(plan => (
                <a className="plan-card" key={plan.id} href={mine ? `/plans/${plan.id}/edit` : `/plans/${plan.id}`}>
                  <div className="plan-card-cover">{plan.coverUrl && <img src={plan.coverUrl + '?v=' + encodeURIComponent(plan.updatedAt)} alt="" />}</div>
                  <div className="plan-card-content">
                    <span className="plan-status" data-status={plan.status}>{statuses[plan.status]}</span>
                    <h2>{plan.title}</h2>
                    <p>{plan.location} · {formatDate(plan.startsAt)}</p>
                    <div className="plan-card-footer"><strong>{formatPrice(plan.priceRupiah)}</strong><span><b>{plan.interestedCount}/{plan.participantTarget}</b> interested</span></div>
                  </div>
                </a>
              ))}
            </div>
            {result.totalPages > 1 && <div className="plan-pagination">
              <button disabled={query.page <= 1} onClick={() => setQuery(previous => ({ ...previous, page: previous.page - 1 }))}>Previous</button>
              <span>Page {query.page} of {result.totalPages}</span>
              <button disabled={query.page >= result.totalPages} onClick={() => setQuery(previous => ({ ...previous, page: previous.page + 1 }))}>Next</button>
            </div>}
          </>
        )}
      </section>
    </PlanShell>
  );
}
