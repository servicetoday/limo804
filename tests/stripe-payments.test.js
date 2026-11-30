import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import Stripe from 'stripe';
import { offerToken } from '../lib/quote-offer-token.js';

let context, payment, session, creates, updates, apiFailure, receiptNotifications, receiptFailure;
const token = offerToken({ id: 10, nonce: 'a'.repeat(64) }, 'payment-test');
const stripe = { checkout: { sessions: {
  retrieve: async () => { if (apiFailure) throw new Error('Stripe unavailable'); return structuredClone(session); },
  create: async (params, options) => {
    creates.push({ params, options });
    if (apiFailure) throw new Error('Stripe unavailable');
    session = { id: `cs_test_${creates.length}`, url: 'https://checkout.stripe.com/c/pay/test', livemode: false, mode: 'payment', status: 'open', payment_status: 'unpaid', amount_total: params.line_items[0].price_data.unit_amount, currency: 'aud', client_reference_id: '20', metadata: params.metadata };
    return structuredClone(session);
  },
} } };
registerHooks({ resolve(specifier, parent, next) {
  if (specifier === 'server-only') return { url: 'data:text/javascript,export {}', shortCircuit: true };
  if (parent.parentURL?.endsWith('/lib/booking-payments.js') && specifier === './payment-notifications') return { url: 'data:text/javascript,export const notifyPaidBooking = (...args) => globalThis.paidNotification(...args);', shortCircuit: true };
  if (parent.parentURL?.endsWith('/lib/booking-payments.js') && specifier === './stripe') return { url: 'data:text/javascript,export const stripeSandbox = () => globalThis.paymentStripe; export const stripeReturnUrl = () => "http://localhost:3000/quote/view/test/payment";', shortCircuit: true };
  try { return next(specifier, parent); }
  catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier) && !/\.[a-z]+$/i.test(specifier)) return next(`${specifier}.js`, parent);
    throw error;
  }
} });
const c = {
  beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
  async execute(sql, params) {
    if (sql.startsWith('SELECT o.*')) return [[context].filter(Boolean)];
    if (sql.startsWith('INSERT IGNORE INTO booking_payments')) { payment ||= { booking_id: params[0], amount_cents: params[1], currency: params[2], status: 'pending', attempt: 1 }; return [{}]; }
    if (sql.startsWith('SELECT * FROM booking_payments')) return [[payment].filter(Boolean)];
    if (sql.startsWith('UPDATE booking_payments SET checkout_session_id')) { payment.checkout_session_id = params[0]; payment.attempt = params[1]; return [{}]; }
    if (sql.startsWith("UPDATE booking_payments SET status = 'paid'")) { updates++; payment.status = 'paid'; payment.stripe_payment_intent_id = params[0]; return [{}]; }
    throw new Error(`Unexpected query: ${sql}`);
  },
};
globalThis.paidNotification = async id => { receiptNotifications.push(id); if (receiptFailure) throw new Error('Receipt delivery failed'); };
globalThis.paymentStripe = stripe;
globalThis.limoDb = { execute: (...args) => c.execute(...args), getConnection: async () => c };
const { createBookingCheckout, recordStripePayment, bookingPayment, paymentCents, validatePaidSession } = await import('../lib/booking-payments.js');
const { verifyStripeEvent, stripeSandbox, stripeReturnUrl } = await import('../lib/stripe.js');
const { POST: webhook } = await import('../app/api/stripe/webhook/route.js');
const savedEnv = { ...process.env };
test.beforeEach(() => {
  process.env.CUSTOMER_QUOTE_SECRET = 'payment-test';
  process.env.STRIPE_SECRET_KEY = 'sk_test_fixture';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_fixture';
  context = { id: 10, nonce: 'a'.repeat(64), booking_id: 20, quote_id: 54, status: 'accepted', amount: '80.00', currency: 'AUD', booking_amount: '80.00', booking_currency: 'AUD', booking_reference: 'B-TEST', booking_status: 'confirmed' };
  payment = session = null; creates = []; updates = 0; receiptNotifications = []; receiptFailure = false; apiFailure = false;
});
test.after(() => { process.env = savedEnv; delete globalThis.limoDb; delete globalThis.paymentStripe; delete globalThis.paidNotification; });

test('checkout uses stored cents and reuses its open session on repeat/cancel', async () => {
  const first = await createBookingCheckout(token);
  assert.equal(first.url, session.url);
  const { params, options } = creates[0];
  assert.equal(params.line_items[0].price_data.unit_amount, 8000);
  assert.equal(params.line_items[0].price_data.currency, 'aud');
  assert.deepEqual(params.allowed_payment_method_types, ['card']);
  assert.match(options.idempotencyKey, /booking-20-sandbox-1/);
  assert.match(params.success_url, /checkout=success/);
  assert.equal((await createBookingCheckout(token)).url, first.url);
  assert.equal(creates.length, 1);
});

test('expired sessions get a fresh idempotent attempt', async () => {
  await createBookingCheckout(token); session.status = 'expired';
  await createBookingCheckout(token);
  assert.equal(payment.attempt, 2);
  assert.match(creates[1].options.idempotencyKey, /sandbox-2$/);
});

test('unpaid completion cannot mark paid or create a second charge', async () => {
  await createBookingCheckout(token); session.status = 'complete';
  assert.equal(await recordStripePayment(session.id), false);
  await assert.rejects(createBookingCheckout(token), /processing/);
  assert.equal(payment.status, 'pending');
  assert.equal(creates.length, 1);
  assert.equal(receiptNotifications.length, 0);
});

test('verified payment is recorded once and prevents another checkout', async () => {
  await createBookingCheckout(token);
  Object.assign(session, { status: 'complete', payment_status: 'paid', payment_intent: 'pi_test_paid' });
  assert.equal(await recordStripePayment(session.id), true);
  assert.equal(await recordStripePayment(session.id), true);
  assert.equal(updates, 1);
  assert.deepEqual(await createBookingCheckout(token), { paid: true });
  assert.equal(creates.length, 1);
  assert.ok(receiptNotifications.every(id => id === 20));
  assert.ok(receiptNotifications.length > 0);
});

test('receipt delivery failure keeps payment paid and lets Stripe retry notification', async () => {
  await createBookingCheckout(token);
  Object.assign(session, { status: 'complete', payment_status: 'paid' });
  receiptFailure = true;
  await assert.rejects(recordStripePayment(session.id), /Receipt delivery failed/);
  assert.equal(payment.status, 'paid'); assert.equal(updates, 1);
  receiptFailure = false;
  assert.equal(await recordStripePayment(session.id), true);
  assert.equal(updates, 1); assert.equal(receiptNotifications.length, 2);
});

test('receipt delivery errors do not hide verified payment on the return page', async () => {
  await createBookingCheckout(token);
  Object.assign(session, { status: 'complete', payment_status: 'paid' });
  receiptFailure = true;
  assert.equal((await bookingPayment(token, true)).paid, true);
});

test('return page reconciles only its saved session with Stripe', async () => {
  await createBookingCheckout(token);
  assert.equal((await bookingPayment(token, true)).paid, false);
  Object.assign(session, { status: 'complete', payment_status: 'paid' });
  assert.equal((await bookingPayment(token, true)).paid, true);
});

test('tampered amount, currency, booking, metadata or session cannot mark a payment paid', async () => {
  await createBookingCheckout(token);
  Object.assign(session, { status: 'complete', payment_status: 'paid' });
  for (const change of [{ amount_total: 1 }, { currency: 'usd' }, { client_reference_id: '21' }, { metadata: { booking_id: '21' } }, { id: 'cs_test_other' }]) {
    assert.throws(() => validatePaidSession({ ...session, ...change }, payment), /does not match/);
  }
  assert.equal(validatePaidSession({ ...session, livemode: true }, payment), false);
  assert.equal(payment.status, 'pending');
});

test('invalid tokens, unaccepted, cancelled or changed bookings cannot pay', async () => {
  for (const invalid of ['bad', token.replace(/^10/, '11')]) await assert.rejects(createBookingCheckout(invalid), error => error.status === 404);
  for (const change of [{ status: 'active' }, { booking_status: 'cancelled' }, { booking_amount: '90.00' }, { booking_currency: 'USD' }]) {
    const previous = { ...context }; Object.assign(context, change);
    await assert.rejects(createBookingCheckout(token), error => error.status === 409);
    context = previous;
  }
  assert.equal(creates.length, 0);
});

test('Stripe failures never mark payments paid', async () => {
  apiFailure = true;
  await assert.rejects(createBookingCheckout(token), /Stripe unavailable/);
  assert.equal(payment.status, 'pending');
});

test('decimal conversion is exact and rejects zero and out-of-range amounts', () => {
  assert.equal(paymentCents('123.45'), 12345);
  for (const amount of ['0.00', '-1.00', '1e3', '1.001', '1000000.00']) assert.throws(() => paymentCents(amount));
});

test('live keys are disabled and checkout return origins are restricted', () => {
  process.env.STRIPE_SECRET_KEY = 'sk_live_fixture';
  assert.throws(stripeSandbox, /sandbox/);
  process.env.STRIPE_APP_URL = 'http://unsafe.example';
  assert.throws(() => stripeReturnUrl(token), /return URL/);
  process.env.STRIPE_APP_URL = 'http://localhost:3000';
  assert.match(stripeReturnUrl(token), /^http:\/\/localhost:3000\/quote\/view\//);
});

function signedRequest(event, secret = 'whsec_fixture') {
  const body = JSON.stringify(event);
  const signature = Stripe.webhooks.generateTestHeaderString({ payload: body, secret });
  return new Request('https://example.com/api/stripe/webhook', { method: 'POST', body, headers: { 'stripe-signature': signature } });
}
test('webhook verifies the raw signature and rejects malformed/forged bodies', async () => {
  assert.throws(() => verifyStripeEvent('{}', 'bad'), /signature/);
  const response = await webhook(signedRequest({ id: 'evt_bad', livemode: false, type: 'checkout.session.completed', data: { object: { id: 'cs_bad' } } }, 'forged'));
  assert.equal(response.status, 400);
});

test('signed completed webhook records payment and duplicate delivery is harmless', async () => {
  await createBookingCheckout(token);
  Object.assign(session, { status: 'complete', payment_status: 'paid' });
  const event = { id: 'evt_paid', livemode: false, type: 'checkout.session.completed', data: { object: { id: session.id } } };
  assert.equal((await webhook(signedRequest(event))).status, 200);
  assert.equal((await webhook(signedRequest(event))).status, 200);
  assert.equal(updates, 1);
});

test('live or unrelated events never mark a booking paid', async () => {
  const event = { id: 'evt_live', livemode: true, type: 'checkout.session.completed', data: { object: {} } };
  assert.equal((await webhook(signedRequest(event))).status, 400);
  assert.equal((await webhook(signedRequest({ ...event, livemode: false, type: 'customer.created' }))).status, 200);
  assert.equal(updates, 0);
});
