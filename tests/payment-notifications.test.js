import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
const axios = createRequire(import.meta.url)('axios');
let quote, emailLog, smsLog, emails, sms, emailRejected;
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'server-only') return { url: 'data:text/javascript,export {}', shortCircuit: true };
  if (['/lib/customer-notifications.js', '/lib/quote-email.js'].some(path => context.parentURL?.endsWith(path)) && specifier === './quotes') return { url: 'data:text/javascript,export const getQuote = async () => globalThis.paidQuote;', shortCircuit: true };
  try { return nextResolve(specifier, context); }
  catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier) && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.js`, context);
    throw error;
  }
} });
const c = {
  beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
  async execute(sql, params) {
    if (sql.startsWith('SELECT b.quote_id')) return [quote.payment.status === 'paid' ? [{ quote_id: 54 }] : []];
    const log = sql.includes('quote_emails') ? emailLog : smsLog;
    if (sql.startsWith('INSERT INTO')) {
      const key = params.slice(0, 3).join('|');
      if (!log.has(key)) log.set(key, { id: log.size + 1, status: 'pending' });
      return [{}];
    }
    if (sql.startsWith('SELECT * FROM')) return [[{ ...log.get(params.join('|')) }]];
    const row = [...log.values()].find(row => row.id === params.at(-1));
    assert.ok(row, `Unexpected query: ${sql}`);
    if (sql.includes("status = 'sending'")) row.status = 'sending';
    else if (sql.includes("status = 'accepted'")) { row.status = 'accepted'; row.provider_message_id = params[0]; }
    else if (sql.includes("status = 'unknown'")) row.status = 'unknown';
    else { row.status = params[0]; row.last_error = params[1]; }
    return [{}];
  },
};
globalThis.limoDb = { execute: (...args) => c.execute(...args), getConnection: async () => c };
const { notifyPaidBooking } = await import('../lib/payment-notifications.js');
const oldFetch = globalThis.fetch, oldAdapter = axios.defaults.adapter;
const names = ['MAILTRAP_API_TOKEN', 'MAILTRAP_FROM_EMAIL', 'CLICKSEND_USERNAME', 'CLICKSEND_API_KEY', 'CUSTOMER_SMS_AUTO_SEND'];
const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
test.beforeEach(() => {
  emails = []; sms = []; emailLog = new Map(); smsLog = new Map(); emailRejected = false;
  process.env.MAILTRAP_API_TOKEN = 'mock-token'; process.env.MAILTRAP_FROM_EMAIL = 'receipts@example.com'; process.env.CLICKSEND_USERNAME = 'mock-user'; process.env.CLICKSEND_API_KEY = 'mock-key'; process.env.CUSTOMER_SMS_AUTO_SEND = 'true';
  quote = globalThis.paidQuote = { id: 54, reference: 'Q-54', status: 'converted', customer_snapshot: { displayName: 'Alex Lee', email: 'alex@example.com', mobile: '0412345678', countryCode: '+61' }, passenger_snapshot: { displayName: 'Alex Lee' }, journeys: [], customer_offer: { id: 10, status: 'accepted', booking_id: 20, url: 'https://limo804.com.au/quote/view/10.safe' }, booking: { id: 20, reference: 'B-20', status: 'confirmed', currency: 'AUD', total_amount: '80.00' }, payment: { booking_id: 20, status: 'paid', amount_cents: 8000, currency: 'AUD', paid_at: '2030-01-02 01:30:00', stripe_payment_intent_id: 'pi_paid', checkout_session_id: 'cs_test_paid' } };
  globalThis.fetch = async (_url, options) => {
    emails.push(JSON.parse(options.body));
    return Response.json(emailRejected ? { success: false, message: 'Rejected' } : { success: true, message_ids: ['mail-id'] }, { status: emailRejected ? 400 : 200 });
  };
  axios.defaults.adapter = async config => {
    sms.push(JSON.parse(config.data).messages[0]);
    return { status: 200, config, headers: {}, data: { response_code: 'SUCCESS', data: { messages: [{ status: 'SUCCESS', message_id: 'sms-id' }] } } };
  };
});
test.after(() => {
  globalThis.fetch = oldFetch; axios.defaults.adapter = oldAdapter;
  for (const name of names) { if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name]; }
  delete globalThis.limoDb; delete globalThis.paidQuote;
});

test('paid receipt and confirmation email is sent once when both contacts are present', async () => {
  assert.equal((await notifyPaidBooking(20)).channel, 'email');
  assert.equal((await notifyPaidBooking(20)).status, 'accepted');
  assert.equal(emails.length, 1); assert.equal(sms.length, 0);
  assert.match(emails[0].text, /Amount paid: AUD 80.00/);
  assert.match(emails[0].text, /Your booking is confirmed/);
  assert.ok(emails[0].html.includes('href="https://limo804.com.au/quote/view/10.safe/receipt"'));
});

test('phone-only paid bookings receive one SMS receipt and confirmation link', async () => {
  quote.customer_snapshot.email = '';
  assert.equal((await notifyPaidBooking(20)).channel, 'sms');
  await notifyPaidBooking(20);
  assert.equal(sms.length, 1); assert.equal(emails.length, 0);
  assert.equal(sms[0].to, '+61412345678');
  assert.match(sms[0].body, /Payment|payment/); assert.match(sms[0].body, /AUD 80.00/);
  assert.ok(sms[0].body.includes('https://limo804.com.au/quote/view/10.safe/receipt'));
});

test('unpaid bookings never send receipts', async () => {
  quote.payment.status = 'pending';
  assert.equal((await notifyPaidBooking(20)).status, 'not_sent');
  assert.equal(emails.length, 0); assert.equal(sms.length, 0);
});

test('receipt has a separate delivery record from the earlier booking email', async () => {
  emailLog.set('54|booking_confirmed|alex@example.com', { id: 1, status: 'accepted' });
  await notifyPaidBooking(20);
  assert.equal(emails.length, 1);
  assert.ok(emailLog.has('54|payment_20|alex@example.com'));
});

test('definite receipt email rejection can be retried without reverting payment or sending SMS', async () => {
  emailRejected = true;
  await assert.rejects(notifyPaidBooking(20), error => error.status === 503);
  assert.equal(quote.payment.status, 'paid'); assert.equal(sms.length, 0);
  emailRejected = false;
  assert.equal((await notifyPaidBooking(20)).status, 'accepted');
  assert.equal(emails.length, 2); assert.equal(sms.length, 0);
});
