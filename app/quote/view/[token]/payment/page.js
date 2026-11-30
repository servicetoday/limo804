import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CreditCard, ArrowLeft, Phone } from 'lucide-react';
import { customerOffer } from '../../../../../lib/quote-offers';
import Logo from '../../../../components/Logo';
import styles from './payment.module.css';
import PayButton from './PayButton';
import { bookingPayment } from '../../../../../lib/booking-payments';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payment | LIMO804', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function QuotePaymentPage({ params, searchParams }) {
  const { token } = await params;
  let quote;
  try { quote = await customerOffer(token); } catch (error) { if (error.status === 404) notFound(); throw error; }
  const reviewUrl = `/quote/view/${encodeURIComponent(token)}`;
  const ready = quote.state === 'confirmed' && quote.booking?.status === 'confirmed';
  const checkout = (await searchParams)?.checkout;
  let paid = false;
  let paymentError = '';
  if (ready) {
    try { ({ paid } = await bookingPayment(token, checkout === 'success')); }
    catch { paymentError = 'We could not check your payment status. Please refresh or contact our team before trying again.'; }
  }

  return <>
    <header className="site-header"><div className="header-inner quote-header"><Logo /><Link className="quote-home-link" href="/">Home</Link></div></header>
    <main className={`customer-quote-page ${styles.page}`}>
      <Link className={styles.back} href={reviewUrl}><ArrowLeft size={16} />Back to your quote</Link>
      <div className="customer-quote-intro"><p className="eyebrow">Your LIMO804 journey</p><h1>Complete your payment.</h1><p>{quote.reference}</p></div>
      <section className={`customer-quote-card ${styles.card}`} aria-labelledby="payment-heading">
        {quote.isTest && <p className="customer-test-note">TEST QUOTE — dummy data. No vehicle will be dispatched.</p>}
        {ready ? <>
          <div className="customer-price"><div><span>Payment amount</span><strong>{quote.currency} {quote.amount}</strong></div></div>
          <dl className={styles.details}><div><dt>Booking reference</dt><dd>{quote.booking.reference}</dd></div><div><dt>Passenger</dt><dd>{quote.passengerName}</dd></div><div><dt>Vehicle preference</dt><dd>{quote.vehicleName}</dd></div></dl>
          <div className={styles.notice}><CreditCard size={24} aria-hidden="true" /><div><h2 id="payment-heading">{paid ? 'Sandbox payment successful' : 'Pay securely with Stripe'}</h2><p>{paid ? 'Your test payment has been received for this booking. No real money was charged.' : 'Your booking has been created. Continue to Stripe to pay the accepted quote amount.'}</p></div></div>
          {paid && <Link className="gold-button" href={`/quote/view/${encodeURIComponent(token)}/receipt`}>View receipt &amp; booking confirmation</Link>}
          {paymentError ? <p className="admin-error" role="alert">{paymentError}</p> : !paid && <>
            {checkout === 'cancelled' && <p className={styles.help} role="status">Checkout was cancelled. You can return to Stripe whenever you are ready.</p>}
            {checkout === 'success' && <p className={styles.help} role="status">Your payment is still being checked. Refresh this page to check its status.</p>}
            <PayButton token={token} amount={quote.amount} currency={quote.currency} />
          </>}
          <p id="payment-help" className={styles.help}>Stripe sandbox mode. Use test card 4242 4242 4242 4242, any future expiry and any three-digit CVC. No real money is charged.</p>
          <a className={styles.contact} href="tel:0416934865"><Phone size={17} />Arrange payment · 0416 934 865</a>
        </> : <>
          <h2 id="payment-heading">{quote.state === 'active' ? 'Accept your quote to book first.' : quote.state === 'expired' ? 'This quote has expired.' : 'Payment is unavailable for this quote.'}</h2>
          <p>Open your latest quote and choose Accept quote & book to continue, or contact our team for help.</p>
          <Link className="gold-button" href={reviewUrl}>View your quote</Link>
        </>}
      </section>
      <p className="private-link-note">This is your private payment link. Please keep it safe.</p>
    </main>
  </>;
}
