'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from './payment.module.css';

export default function PayButton({ token, amount, currency }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  async function pay() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/customer/quote/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not start checkout. Please try again.');
      if (data.paid) { router.refresh(); return; }
      window.location.assign(data.url);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  return <>{error && <p className="admin-error" role="alert">{error}</p>}<button className={`gold-button ${styles.pay}`} type="button" disabled={busy} onClick={pay}>{busy ? 'Opening Stripe...' : `Pay ${currency} ${amount}`}</button></>;
}
