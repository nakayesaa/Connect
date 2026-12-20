import { useEffect, useState } from 'react';
import { formatDate, formatPrice, paymentStatuses, planApi, type PaymentHistory, type PaymentSummary, type PlanStatus } from './plan-api';

export default function PlanPayment({ id, joined, status, onStatus }: { id: string; joined: boolean; status: PlanStatus; onStatus: (status: PlanStatus) => void }) {
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [history, setHistory] = useState<PaymentHistory | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setSummary(null);
    setHistory(null);
    setMessage('');
    async function load() {
      try {
        const result = joined ? await planApi.paymentHistory(id) : await planApi.paymentSummary(id);
        if (!active) return;
        setSummary(result);
        if ('payments' in result) setHistory(result as PaymentHistory);
        onStatus(result.status);
        if (joined && ('payments' in result) && (result as PaymentHistory).payments[0]?.status === 'PENDING') {
          const synced = await planApi.syncPayment(id);
          if (!active) return;
          setHistory(synced);
          setSummary(synced);
          onStatus(synced.status);
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : 'Unable to load payments.');
      }
    }
    void load();
    return () => { active = false; };
  }, [id, joined, onStatus]);

  async function refresh() {
    setBusy(true);
    setMessage('');
    try {
      const result = joined ? await planApi.syncPayment(id) : await planApi.paymentSummary(id);
      setSummary(result);
      if ('payments' in result) setHistory(result as PaymentHistory);
      onStatus(result.status);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to refresh payments.');
    } finally { setBusy(false); }
  }

  async function checkout() {
    setBusy(true);
    setMessage('');
    try {
      const payment = await planApi.checkout(id);
      const checkoutUrl = new URL(payment.redirectUrl);
      if (checkoutUrl.origin !== 'https://app.sandbox.midtrans.com') throw new Error('Invalid checkout address.');
      window.location.assign(checkoutUrl.href);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to open checkout.');
      setBusy(false);
    }
  }

  const attempts = history?.payments ?? [];
  const current = attempts.find(payment => ['PAID', 'REFUND_REQUIRED', 'REFUND_PENDING', 'REFUNDED', 'REVIEW_REQUIRED'].includes(payment.status)) ?? attempts[0];
  const canPay = joined && history !== null && status === 'PAYMENT_OPEN' && (!current || ['PENDING', 'FAILED', 'EXPIRED'].includes(current.status));

  return (
    <section className="plan-payment" aria-labelledby="payment-title">
      <div className="plan-payment-header">
        <div><h2 id="payment-title">Payment & confirmation</h2>
          <p className="commitment-note">{status === 'CONFIRMED' ? 'This plan is confirmed. Everyone is in.' : status === 'EXPIRED' || status === 'CANCELLED' ? 'This plan has closed. Eligible payments will be refunded.' : 'The plan is confirmed once everyone has paid.'}</p>
        </div>
        <button className="plan-secondary" disabled={busy} onClick={refresh}>{busy ? 'Please wait…' : 'Refresh status'}</button>
      </div>
      {summary && <div className="commitment-progress payment-progress"><div><strong>{summary.paidCount}</strong><span> / {summary.participantTarget} paid</span></div><progress value={summary.paidCount} max={summary.participantTarget} aria-label="Paid participants" /></div>}
      {joined && history && <div className="plan-payment-personal">
        <div><span>Your payment</span><strong>{current ? paymentStatuses[current.status] : status === 'PAYMENT_OPEN' ? 'Payment due' : 'No payment'}</strong>{current && <p>{formatPrice(current.amountRupiah)}{current.paidAt && ` · ${formatDate(current.paidAt)}`}</p>}</div>
        {canPay && <button className="plan-primary" disabled={busy} onClick={checkout}>{busy ? 'Please wait…' : current?.status === 'PENDING' ? 'Resume checkout' : 'Pay with Midtrans'}</button>}
      </div>}
      {joined && attempts.length > 1 && <details className="plan-payment-history"><summary>Payment history</summary><ul>{attempts.map(payment => <li key={payment.orderId}><span>{formatDate(payment.createdAt)}</span><strong>{formatPrice(payment.amountRupiah)}</strong><span>{paymentStatuses[payment.status]}</span></li>)}</ul></details>}
      {message && <p className="plan-message" role="alert">{message}</p>}
    </section>
  );
}
