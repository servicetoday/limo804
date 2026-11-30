import 'server-only';
import { db } from './db';
import { QuoteError } from './quote-validation';
import { verifyOfferToken } from './quote-offer-token';
import { stripeSandbox, stripeReturnUrl } from './stripe';
import { notifyPaidBooking } from './payment-notifications';

export function paymentCents(amount) {
  if (!/^\d{1,8}\.\d{2}$/.test(String(amount))) throw new QuoteError('Invalid booking payment amount.', 409);
  const [whole, fraction] = String(amount).split('.');
  const cents = Number(whole) * 100 + Number(fraction);
  if (cents < 50 || cents > 99999999) throw new QuoteError('This amount cannot be paid online. Please contact our team.', 409);
  return cents;
}

async function paymentContext(token, connection = db, lock = false) {
  if (typeof token !== 'string' || !/^\d{1,10}\.[a-f0-9]{64}$/.test(token)) throw new QuoteError('Quote link not found.', 404);
  const [rows] = await connection.execute(`SELECT o.*, b.reference AS booking_reference, b.status AS booking_status, b.total_amount AS booking_amount, b.currency AS booking_currency FROM quote_offers o JOIN bookings b ON b.id = o.booking_id WHERE o.id = ?${lock ? ' FOR UPDATE' : ''}`, [token.split('.')[0]]);
  const offer = rows[0];
  if (!verifyOfferToken(token, offer, process.env.CUSTOMER_QUOTE_SECRET || process.env.ADMIN_SESSION_SECRET)) throw new QuoteError('Quote link not found.', 404);
  if (offer.status !== 'accepted' || !['confirmed', 'completed'].includes(offer.booking_status) || offer.amount !== offer.booking_amount || offer.currency !== offer.booking_currency) throw new QuoteError('This booking is unavailable for payment. Please contact our team.', 409);
  return offer;
}

export function validatePaidSession(session, payment) {
  if (session.livemode !== false || session.mode !== 'payment' || session.status !== 'complete' || session.payment_status !== 'paid') return false;
  if (session.id !== payment.checkout_session_id || session.amount_total !== payment.amount_cents || session.currency !== payment.currency.toLowerCase() || session.client_reference_id !== String(payment.booking_id) || session.metadata?.booking_id !== String(payment.booking_id)) throw new QuoteError('Stripe payment does not match this booking.', 409);
  return true;
}

async function savePaid(connection, session, payment) {
  if (!validatePaidSession(session, payment)) return false;
  if (payment.status !== 'paid') await connection.execute("UPDATE booking_payments SET status = 'paid', stripe_payment_intent_id = ?, paid_at = UTC_TIMESTAMP() WHERE booking_id = ? AND status = 'pending'", [typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id || null, payment.booking_id]);
  return true;
}

// Both signed webhooks and server-to-Stripe reconciliation use this same
// idempotent operation. Browser query parameters never authorize payment.
export async function recordStripePayment(sessionId, { requireNotification = true } = {}) {
  const stripe = stripeSandbox();
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const c = await db.getConnection();
  let paid = false, bookingId;
  try {
    await c.beginTransaction();
    const [rows] = await c.execute('SELECT * FROM booking_payments WHERE checkout_session_id = ? FOR UPDATE', [sessionId]);
    if (!rows[0]) { await c.commit(); return false; }
    paid = await savePaid(c, session, rows[0]); bookingId = rows[0].booking_id;
    await c.commit();
  } catch (error) { await c.rollback(); throw error; } finally { c.release(); }
  if (paid) {
    try { await notifyPaidBooking(bookingId); }
    catch (error) { if (requireNotification) throw error; }
  }
  return paid;
}

export async function bookingPayment(token, reconcile = false) {
  const context = await paymentContext(token);
  const [rows] = await db.execute('SELECT * FROM booking_payments WHERE booking_id = ?', [context.booking_id]);
  let payment = rows[0];
  let notificationChecked = false;
  if (reconcile && payment?.status !== 'paid' && payment?.checkout_session_id) {
    if (await recordStripePayment(payment.checkout_session_id, { requireNotification: false })) payment = { ...payment, status: 'paid' };
    notificationChecked = true;
  }
  if (payment?.status === 'paid' && !notificationChecked) {
    try { await notifyPaidBooking(context.booking_id); } catch {}
  }
  return { paid: payment?.status === 'paid', paidAt: payment?.paid_at || null };
}

export async function createBookingCheckout(token) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) throw new QuoteError('Stripe sandbox payments are not configured.', 503);
  const stripe = stripeSandbox();
  const returnUrl = stripeReturnUrl(token);
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const offer = await paymentContext(token, c, true);
    if (offer.booking_status !== 'confirmed') throw new QuoteError('This booking cannot accept another payment.', 409);
    const amount = paymentCents(offer.booking_amount);
    await c.execute('INSERT IGNORE INTO booking_payments (booking_id, amount_cents, currency) VALUES (?, ?, ?)', [offer.booking_id, amount, offer.currency]);
    const [rows] = await c.execute('SELECT * FROM booking_payments WHERE booking_id = ? FOR UPDATE', [offer.booking_id]);
    const payment = rows[0];
    if (payment.status === 'paid') { await c.commit(); return { paid: true }; }
    if (payment.amount_cents !== amount || payment.currency !== offer.currency) throw new QuoteError('The booking price has changed. Please contact our team.', 409);
    if (payment.checkout_session_id) {
      const current = await stripe.checkout.sessions.retrieve(payment.checkout_session_id);
      if (await savePaid(c, current, payment)) { await c.commit(); return { paid: true }; }
      if (current.status === 'open') { await c.commit(); return { url: current.url }; }
      if (current.status !== 'expired') throw new QuoteError('Your payment is processing. Please check again shortly.', 409);
      payment.attempt++;
    }
    const session = await stripe.checkout.sessions.create({
      mode: 'payment', allowed_payment_method_types: ['card'],
      client_reference_id: String(offer.booking_id),
      metadata: { booking_id: String(offer.booking_id), quote_id: String(offer.quote_id) },
      payment_intent_data: { metadata: { booking_id: String(offer.booking_id) } },
      line_items: [{ quantity: 1, price_data: { currency: offer.currency.toLowerCase(), unit_amount: amount, product_data: { name: `Limo804 booking ${offer.booking_reference}` } } }],
      success_url: `${returnUrl}?checkout=success`, cancel_url: `${returnUrl}?checkout=cancelled`,
    }, { idempotencyKey: `limo804-booking-${offer.booking_id}-sandbox-${payment.attempt}` });
    if (session.livemode !== false || !session.url?.startsWith('https://checkout.stripe.com/')) throw new QuoteError('Stripe sandbox checkout is unavailable.', 503);
    await c.execute('UPDATE booking_payments SET checkout_session_id = ?, attempt = ? WHERE booking_id = ?', [session.id, payment.attempt, offer.booking_id]);
    await c.commit(); return { url: session.url };
  } catch (error) { await c.rollback(); throw error; } finally { c.release(); }
}
