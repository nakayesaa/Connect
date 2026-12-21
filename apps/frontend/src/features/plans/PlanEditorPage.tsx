import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authApi } from '../auth/auth-api';
import { categories, planApi, statuses, type Category, type Plan, type PlanInput, type PlanStatus } from './plan-api';
import PlanParticipants from './PlanParticipants';
import PlanPayment from './PlanPayment';
import { PlanShell } from './PlanShell';

function localDate(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

const empty: PlanInput = {
  title: '', description: '', category: 'SPORTS', location: '', startsAt: '',
  participantTarget: 8, priceRupiah: 75000, interestDeadline: '', paymentDeadline: '',
};

export default function PlanEditorPage({ id }: { id?: string }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [form, setForm] = useState<PlanInput>(empty);
  const [cover, setCover] = useState<File | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState<'delete' | 'cancel' | null>(null);

  const applyPaymentStatus = useCallback((status: PlanStatus) => {
    setPlan(previous => previous && (previous.status === status ? previous : { ...previous, status }));
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!await authApi.session()) {
        if (active) window.location.replace('/login?next=' + encodeURIComponent(window.location.pathname));
        return;
      }
      try {
        if (id) {
          const data = await planApi.detail(id, true);
          if (!active) return;
          setPlan(data);
          setForm({
            title: data.title, description: data.description, category: data.category, location: data.location,
            participantTarget: data.participantTarget, priceRupiah: data.priceRupiah,
            startsAt: localDate(data.startsAt), interestDeadline: localDate(data.interestDeadline), paymentDeadline: localDate(data.paymentDeadline),
          });
        }
        if (active) setReady(true);
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : 'Unable to load plan.');
      }
    };
    void load();
    return () => { active = false; };
  }, [id]);

  function field<K extends keyof PlanInput>(key: K, value: PlanInput[K]) {
    setDirty(true);
    setForm(previous => ({ ...previous, [key]: value }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    setBusy(true);
    try {
      const payload = { ...form, startsAt: new Date(form.startsAt).toISOString(), interestDeadline: new Date(form.interestDeadline).toISOString(), paymentDeadline: new Date(form.paymentDeadline).toISOString() };
      let updated = plan ? await planApi.edit(plan.id, payload) : await planApi.create(payload);
      setPlan(updated);
      if (cover) {
        updated = await planApi.upload(updated.id, cover);
        setPlan(updated);
        setCover(null);
      }
      setDirty(false);
      if (!id) window.location.assign(`/plans/${updated.id}/edit`);
      else setMessage('Plan saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to save plan.');
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(action: 'publish' | 'cancel' | 'delete') {
    if (!plan) return;
    setBusy(true);
    setMessage('');
    try {
      if (action === 'delete') {
        await planApi.remove(plan.id);
        window.location.assign('/my-plans');
      } else {
        const updated = action === 'publish' ? await planApi.publish(plan.id) : await planApi.cancel(plan.id);
        setPlan(updated);
        setMessage(action === 'publish' ? 'Your plan is published.' : 'Your plan has been cancelled.');
        setConfirm(null);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update plan.');
    } finally {
      setBusy(false);
    }
  }

  const editable = !plan || plan.status === 'DRAFT' || (plan.status === 'OPEN_INTEREST' && plan.interestedCount === 0);
  return (
    <PlanShell active={id ? 'mine' : 'create'}>
      <section className="plan-editor">
        <a href="/my-plans" className="plan-text-link">My plans</a>
        <header className="plan-editor-heading"><h1>{plan ? 'Manage plan' : 'Make a plan.'}</h1>{plan && <span className="plan-status" data-status={plan.status}>{statuses[plan.status]}</span>}</header>
        {!ready ? <p role="status">{message || 'Loading plan…'}</p> : (
          <>
            {plan?.interestedCount ? <p className="plan-message">Plan details are locked once participants commit.</p> : null}
            <form className="plan-editor-form" onSubmit={save}>
              <fieldset disabled={!editable || busy}>
                <div className="plan-form-section">
                  <h2>The plan</h2>
                  <label>Plan name<input value={form.title} onChange={event => field('title', event.target.value)} required minLength={3} maxLength={120} placeholder="Friday night padel" /></label>
                  <label>Description<textarea value={form.description} onChange={event => field('description', event.target.value)} required minLength={10} maxLength={5000} rows={4} placeholder="Tell people what you have in mind." /></label>
                  <div className="plan-form-pair">
                    <label>Category<select value={form.category} onChange={event => field('category', event.target.value as Category)}>{Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                    <label>Location<input value={form.location} onChange={event => field('location', event.target.value)} required minLength={2} maxLength={200} placeholder="Surabaya" /></label>
                  </div>
                  <label>Cover image{plan?.coverUrl && <img className="plan-editor-cover" src={plan.coverUrl + '?v=' + encodeURIComponent(plan.updatedAt)} alt="Current cover" />}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { setCover(event.target.files?.[0] || null); setDirty(true); }} /><small>JPEG, PNG or WebP. Up to 5 MB.</small></label>
                </div>
                <div className="plan-form-section">
                  <h2>People and timing</h2>
                  <div className="plan-form-pair">
                    <label>Minimum participants<input type="number" min={2} max={10000} value={form.participantTarget} onChange={event => field('participantTarget', event.target.valueAsNumber)} required /></label>
                    <label>Price per person (Rp)<input type="number" min={1000} max={100000000} value={form.priceRupiah} onChange={event => field('priceRupiah', event.target.valueAsNumber)} required /></label>
                  </div>
                  <label>Interest deadline<input type="datetime-local" value={form.interestDeadline} onChange={event => field('interestDeadline', event.target.value)} required /></label>
                  <label>Payment deadline<input type="datetime-local" value={form.paymentDeadline} onChange={event => field('paymentDeadline', event.target.value)} required /></label>
                  <label>Activity date and time<input type="datetime-local" value={form.startsAt} onChange={event => field('startsAt', event.target.value)} required /></label>
                </div>
              </fieldset>
              {editable && <button className="plan-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : plan ? 'Save changes' : 'Save draft'}</button>}
            </form>
            {dirty && plan?.status === 'DRAFT' && <p className="plan-message">Save your changes before publishing.</p>}
            {message && <p className="plan-message" role="status">{message}</p>}
            {plan && <div className="plan-editor-actions">
              {plan.status === 'DRAFT' && <><button className="plan-primary" disabled={busy || dirty} onClick={() => changeStatus('publish')}>Publish plan</button><button className="plan-danger" disabled={busy} onClick={() => setConfirm('delete')}>Delete draft</button></>}
              {plan.status !== 'DRAFT' && <a className="plan-secondary" href={`/plans/${plan.id}`}>View public plan</a>}
              {plan.status === 'OPEN_INTEREST' && <button className="plan-danger" disabled={busy} onClick={() => setConfirm('cancel')}>Cancel plan</button>}
            </div>}
            {plan && ['PAYMENT_OPEN', 'CONFIRMED', 'EXPIRED', 'CANCELLED'].includes(plan.status) && <PlanPayment id={plan.id} joined={false} status={plan.status} onStatus={applyPaymentStatus} />}
            {plan && plan.status !== 'DRAFT' && <PlanParticipants id={plan.id} status={plan.status} />}
            {confirm && <div className="plan-confirm" role="alert"><p>{confirm === 'delete' ? 'Delete this draft?' : 'Cancel this published plan?'}</p><button className="plan-danger" disabled={busy} onClick={() => changeStatus(confirm)}>Confirm</button><button className="plan-secondary" onClick={() => setConfirm(null)}>Keep plan</button></div>}
          </>
        )}
      </section>
    </PlanShell>
  );
}
