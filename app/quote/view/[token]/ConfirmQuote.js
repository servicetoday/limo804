'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';

export default function ConfirmQuote({ token, quote }) {
  const router = useRouter();
  const paymentUrl = `/quote/view/${encodeURIComponent(token)}/payment`;
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [booking, setBooking] = useState(quote.booking);
  async function confirm(event) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/customer/quote/accept', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, accepted: true }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Your booking could not be confirmed.');
      setBooking(data.booking);
      router.push(paymentUrl);
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  if (booking) return <section className="customer-confirmation" role="status"><span className="summary-icon"><Check size={25} /></span><h2>Your booking is {booking.status}.</h2><p>Booking reference</p><strong>{booking.reference}</strong><p>Please keep this reference for any enquiries. Vehicle and chauffeur assignment will be arranged separately.</p><Link className="gold-button" href={paymentUrl}>Continue to payment</Link>{quote.isTest && <p className="customer-test-note">This is a dummy test booking. No vehicle will be dispatched.</p>}</section>;
  if (quote.state !== 'active') return <section className="customer-quote-unavailable"><h2>{quote.state === 'expired' ? 'This quote has expired.' : 'This quote has been updated.'}</h2><p>Please use the latest quote email or contact our team for a new quote. This link cannot confirm a booking.</p></section>;
  return <form className="customer-confirm-form" onSubmit={confirm}><p>Accept your quote for <strong>{quote.currency} {quote.amount}</strong> to book this journey and continue to payment.</p>{error && <p className="admin-error" role="alert">{error}</p>}<button type="submit" className="gold-button" disabled={busy}>{busy ? 'Creating your booking...' : `Accept quote & book - ${quote.currency} ${quote.amount}`}</button><small>Accepting creates your booking and opens the payment page.</small></form>;
}
