import 'server-only';
import { db } from './db';
import { QuoteError } from './quote-validation';
import { notifyCustomer } from './customer-notifications';

export async function notifyPaidBooking(bookingId) {
  const [rows] = await db.execute("SELECT b.quote_id FROM bookings b JOIN booking_payments p ON p.booking_id = b.id WHERE b.id = ? AND p.status = 'paid'", [bookingId]);
  if (!rows[0]) return { status: 'not_sent' };
  const result = await notifyCustomer(rows[0].quote_id, 'payment');
  // A failed receipt notification asks Stripe to retry the webhook. Payment
  // stays paid, and the existing email/SMS logs prevent duplicate deliveries.
  if (result.status === 'failed') throw new QuoteError('Payment received, but the receipt notification could not be sent.', 503);
  return result;
}
