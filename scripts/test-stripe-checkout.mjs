import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import Stripe from 'stripe';
import nextEnv from '@next/env';
import { buildJourneyRoute } from '../lib/journey-route.js';
nextEnv.loadEnvConfig(process.cwd());
if (!/^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY || '')) throw new Error('Only Stripe sandbox keys are allowed.');
const base = process.argv[2] || 'http://localhost:3001';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Run this fixture test against a local application only.');
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { timeout: 10000, maxNetworkRetries: 0 });
const c = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD || '', database: process.env.DB_NAME });
const submissionKey = randomUUID();
const email = `stripe-${submissionKey}@example.invalid`;
const sessions = [];
const post = (path, body) => fetch(base + path, { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
try {
  const leg = { pickup: 'Revesby', dropoff: 'Lakemba', stops: [], date: '2099-01-02', time: '10:00', passengers: 1 };
  leg.routeMetrics = { routeKey: JSON.stringify(buildJourneyRoute(leg.pickup, leg.dropoff)), distanceMeters: 5000, durationMillis: 600000, tollCents: 0, tollStatus: 'none' };
  const created = await post('/api/quotes', { submissionKey, trip: { service: 'transfer', journey: 'one-way', legs: [leg] }, customer: { firstName: 'Stripe', lastName: 'Sandbox Test', email, mobile: '0412345678', countryCode: '+61', reference: 'DUMMY-STRIPE-SANDBOX' } });
  assert.equal(created.status, 201);
  const receipt = await created.json();
  assert.equal(receipt.status, 'quoted');
  const requestPage = await fetch(base + receipt.requestUrl, { redirect: 'manual' });
  assert.equal(requestPage.status, 307);
  const token = new URL(requestPage.headers.get('location'), base).pathname.split('/').at(-1);
  assert.equal((await post('/api/customer/quote/accept', { token, accepted: true })).status, 201);
  const [checkoutA, checkoutB] = await Promise.all([post('/api/customer/quote/checkout', { token, amount: 1 }), post('/api/customer/quote/checkout', { token })]);
  assert.equal(checkoutA.status, 200); assert.equal(checkoutB.status, 200);
  assert.equal((await checkoutA.json()).url, (await checkoutB.json()).url);
  const [payments] = await c.execute('SELECT bp.* FROM booking_payments bp JOIN bookings b ON b.id = bp.booking_id JOIN quotes q ON q.id = b.quote_id WHERE q.submission_key = ?', [submissionKey]);
  const payment = payments[0]; sessions.push(payment.checkout_session_id);
  const session = await stripe.checkout.sessions.retrieve(payment.checkout_session_id);
  assert.equal(session.livemode, false); assert.equal(session.amount_total, 8000); assert.equal(session.currency, 'aud');
  assert.equal(session.metadata.booking_id, String(payment.booking_id));
  const paymentPath = `/quote/view/${token}/payment`;
  const paymentPage = await fetch(base + paymentPath + '?checkout=success');
  assert.equal(paymentPage.status, 200);
  assert.match(await paymentPage.text(), /Pay securely with Stripe/);
  const event = JSON.stringify({ id: 'evt_synthetic_open', livemode: false, type: 'checkout.session.completed', data: { object: { id: session.id } } });
  const signature = Stripe.webhooks.generateTestHeaderString({ payload: event, secret: process.env.STRIPE_WEBHOOK_SECRET });
  const signed = await fetch(base + '/api/stripe/webhook', { method: 'POST', body: event, headers: { 'stripe-signature': signature } });
  assert.equal(signed.status, 200);
  const forged = await fetch(base + '/api/stripe/webhook', { method: 'POST', body: event, headers: { 'stripe-signature': 'forged' } });
  assert.equal(forged.status, 400);
  const [after] = await c.execute('SELECT status FROM booking_payments WHERE booking_id = ?', [payment.booking_id]);
  assert.equal(after[0].status, 'pending');
  await stripe.checkout.sessions.expire(session.id);
  const retry = await post('/api/customer/quote/checkout', { token });
  assert.equal(retry.status, 200);
  const [retried] = await c.execute('SELECT * FROM booking_payments WHERE booking_id = ?', [payment.booking_id]);
  sessions.push(retried[0].checkout_session_id);
  assert.equal(retried[0].attempt, 2); assert.notEqual(retried[0].checkout_session_id, session.id);
  console.log('PASS: real Stripe sandbox checkout, server-controlled AUD 80 price, concurrent session reuse, expiry/retry, rendered payment page, verified webhooks and forged-success protection.');
} finally {
  for (const id of new Set(sessions)) {
    const session = await stripe.checkout.sessions.retrieve(id);
    if (session.status === 'open') await stripe.checkout.sessions.expire(id);
  }
  const [rows] = await c.execute('SELECT id FROM quotes WHERE submission_key = ? AND customer_reference = ?', [submissionKey, 'DUMMY-STRIPE-SANDBOX']);
  for (const row of rows) {
    await c.execute('DELETE bp FROM booking_payments bp JOIN bookings b ON b.id = bp.booking_id WHERE b.quote_id = ?', [row.id]);
    await c.execute('DELETE FROM bookings WHERE quote_id = ?', [row.id]);
    await c.execute('DELETE FROM quotes WHERE id = ?', [row.id]);
  }
  await c.execute('DELETE FROM customers WHERE email = ? AND id NOT IN (SELECT customer_id FROM quotes UNION SELECT passenger_id FROM quotes)', [email]);
  await c.end();
}
