import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { customerPaymentReceipt } from '../../../../../lib/customer-payment-receipt';
import Logo from '../../../../components/Logo';
import PrintReceipt from './PrintReceipt';
import styles from './receipt.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payment Receipt & Booking Confirmation | LIMO804', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function PaymentReceiptPage({ params }) {
  const { token } = await params;
  let data;
  try { data = await customerPaymentReceipt(token); }
  catch (error) { if (error.status === 404) notFound(); throw error; }
  const { quote, receipt } = data;
  return <main className={styles.page}>
    <article className={styles.receipt}>
      <header className={styles.header}><Logo /><span className={styles.badge}><CheckCircle2 size={17} />Payment received</span></header>
      <div className={styles.heading}><p>YOUR LIMO804 JOURNEY</p><h1>Payment receipt.</h1><h2>Booking confirmation</h2><span>{receipt.number}</span></div>
      <p className={styles.sandbox}>STRIPE SANDBOX — test payment only. No real money was charged.</p>
      <section className={styles.total} aria-label="Payment summary"><div><span>Amount paid</span><strong>{receipt.amount}</strong></div><p>Received {receipt.paidAt}<br />Sydney time</p></section>
      <dl className={styles.details}>
        <div><dt>Booking reference</dt><dd>{receipt.bookingReference}</dd></div>
        <div><dt>Booking status</dt><dd>{quote.booking.status}</dd></div>
        <div><dt>Quote reference</dt><dd>{quote.reference}</dd></div>
        <div><dt>Passenger</dt><dd>{quote.passenger_snapshot.displayName}</dd></div>
        {quote.booking_for_someone_else && <div><dt>Booked by</dt><dd>{quote.customer_snapshot.displayName}</dd></div>}
        <div><dt>Payment reference</dt><dd>{receipt.transaction}</dd></div>
      </dl>
      <section className={styles.journeys} aria-label="Confirmed journey details">
        {quote.journeys.map(journey => <div className={styles.journey} key={journey.id}><h3>Journey {journey.sequence_number}{journey.leg_type === 'return' ? ' · Return' : ''}</h3><dl className={styles.details}>
          <div><dt>Pick-up</dt><dd>{journey.pickup_location}</dd></div>
          {journey.stops.map(stop => <div key={stop.id}><dt>Stop {stop.sequence_number}</dt><dd>{stop.location}</dd></div>)}
          {journey.dropoff_location && <div><dt>Drop-off</dt><dd>{journey.dropoff_location}</dd></div>}
          <div><dt>Date &amp; time</dt><dd>{journey.timing_source === 'flight' ? `Timing to be confirmed from flight ${journey.arriving_flight}` : `${journey.pickup_local_date} at ${journey.pickup_local_time?.slice(0, 5)}`}<small>Australia/Sydney</small></dd></div>
          <div><dt>Passengers</dt><dd>{journey.passengers}</dd></div>
        </dl></div>)}
      </section>
      <footer className={styles.footer}><p>Thank you for choosing Limo804.<br />Keep this receipt and booking reference for your records.</p><a href="tel:0416934865">0416 934 865</a></footer>
      <div className={styles.actions}><PrintReceipt /><Link href={`/quote/view/${encodeURIComponent(token)}/payment`}>Back to your booking</Link></div>
    </article>
    <p className={styles.private}>This is your private receipt link. Please keep it safe.</p>
  </main>;
}
