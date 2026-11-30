import { QuoteError } from './quote-validation.js';

export function paymentReceiptDetails(quote) {
  const payment = quote.payment;
  const booking = quote.booking;
  const offer = quote.customer_offer;
  if (!booking || payment?.status !== 'paid' || payment.booking_id !== booking.id) throw new QuoteError('A payment receipt is available only after successful payment.', 404);
  if (!Number.isSafeInteger(payment.amount_cents) || payment.amount_cents < 0 || !payment.paid_at) throw new QuoteError('Payment receipt details are unavailable.', 409);
  if (offer?.status !== 'accepted' || offer.booking_id !== booking.id || !offer.url) throw new QuoteError('Private booking receipt link is unavailable.', 409);
  const paidAt = new Date(`${payment.paid_at.replace(' ', 'T')}Z`);
  return {
    number: `R-${booking.reference}`, bookingReference: booking.reference,
    amount: `${payment.currency} ${(payment.amount_cents / 100).toFixed(2)}`,
    paidAt: new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', dateStyle: 'medium', timeStyle: 'short' }).format(paidAt),
    transaction: payment.stripe_payment_intent_id || payment.checkout_session_id,
    url: `${offer.url}/receipt`, sandbox: true,
  };
}
