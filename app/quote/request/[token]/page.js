import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { customerQuoteRequest } from '../../../../lib/quote-request';
import { estimatedPrice } from '../../../../lib/quote-estimate.js';
import Logo from '../../../components/Logo';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your Quote Request | Limo804', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function QuoteRequestPage({ params }) {
  const { token } = await params;
  let quote;
  try { quote = await customerQuoteRequest(token); }
  catch (error) { if (error.status === 404) notFound(); throw error; }
  if (!quote) notFound();
  if (quote.customer_offer) redirect(new URL(quote.customer_offer.url).pathname);
  const estimate = estimatedPrice(quote);
  return <><header className="site-header"><div className="header-inner quote-header"><Logo /><Link className="quote-home-link" href="/">Home</Link></div></header>
    <main className="customer-quote-page"><div className="customer-quote-intro"><p className="eyebrow">Your Limo804 journey</p><h1>Your quote request.</h1><p>{quote.reference}</p></div>
      <section className="customer-quote-card"><div className="customer-price"><div><span>{quote.quoted_total != null ? 'Your quoted total' : 'Estimated total'}</span><strong>{quote.quoted_total != null ? `${quote.currency} ${quote.quoted_total}` : estimate || 'Pending review'}</strong></div></div>
        <p>{quote.booking ? `Booking ${quote.booking.reference}: ${quote.booking.status}.` : quote.quoted_total != null ? 'Check your latest quote email for the private acceptance and booking link.' : 'Your estimate is subject to final pricing and vehicle availability. We will email your final quote and booking link after review. This request does not confirm a booking.'}</p>
        {quote.duration_hours && <p>Duration: {quote.duration_hours} hours</p>}
        {quote.journeys.map(journey => <article className="customer-journey" key={journey.id}><h2>Journey {journey.sequence_number}{journey.leg_type === 'return' ? ' (return)' : ''}</h2><dl>
          <div><dt>Pick-up</dt><dd>{journey.pickup_location}</dd></div>
          {journey.stops.map(stop => <div key={stop.id}><dt>Stop {stop.sequence_number}</dt><dd>{stop.location}</dd></div>)}
          {journey.dropoff_location && <div><dt>Drop-off</dt><dd>{journey.dropoff_location}</dd></div>}
          <div><dt>Date &amp; time</dt><dd>{journey.timing_source === 'flight' ? `Timing to be confirmed from flight ${journey.arriving_flight}` : `${journey.pickup_local_date} at ${journey.pickup_local_time.slice(0, 5)}`}<small>Australia/Sydney</small></dd></div>
          <div><dt>Passengers</dt><dd>{journey.passengers}</dd></div>
        </dl></article>)}
        <a className="gold-button" href="tel:0416934865">Contact our team</a>
      </section><p className="private-link-note">This is your private request link. Please keep it safe.</p>
    </main></>;
}
