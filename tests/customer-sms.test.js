import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
const axios = createRequire(import.meta.url)('axios');
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'server-only') return { url: 'data:text/javascript,export {}', shortCircuit: true };
  try { return nextResolve(specifier, context); }
  catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier) && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.js`, context);
    throw error;
  }
} });
let quote, rows, requests, failure;
const c = {
  beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
  async execute(sql, params) {
    if (sql.startsWith('INSERT INTO quote_sms')) {
      const key = params.join('|');
      if (!rows.has(key)) rows.set(key, { id: rows.size + 1, status: 'pending' });
      return [{}];
    }
    if (sql.startsWith('SELECT * FROM quote_sms')) return [[{ ...rows.get(params.join('|')) }]];
    const row = [...rows.values()].find(row => row.id === params.at(-1));
    assert.ok(row);
    if (sql.includes("status = 'sending'")) row.status = 'sending';
    else if (sql.includes("status = 'accepted'")) { row.status = 'accepted'; row.provider_message_id = params[0]; }
    else { row.status = params[0]; row.last_error = params[1]; }
    return [{}];
  },
};
globalThis.limoDb = { execute: (...args) => c.execute(...args), getConnection: async () => c };
const { sendCustomerQuoteSms, customerSmsContent, customerSmsPhone } = await import('../lib/customer-quote-sms.js');
const oldAdapter = axios.defaults.adapter;
const names = ['CLICKSEND_USERNAME', 'CLICKSEND_API_KEY', 'CLICKSEND_FROM', 'CUSTOMER_SMS_AUTO_SEND'];
const oldEnv = Object.fromEntries(names.map(name => [name, process.env[name]]));
test.beforeEach(() => {
  rows = new Map(); requests = []; failure = '';
  process.env.CLICKSEND_USERNAME = 'mock-user'; process.env.CLICKSEND_API_KEY = 'mock-key'; process.env.CLICKSEND_FROM = 'Limo804'; process.env.CUSTOMER_SMS_AUTO_SEND = 'true';
  quote = { id: 54, reference: 'Q-54', status: 'quoted', quoted_total: '80.00', customer_snapshot: { email: '', mobile: '0412345678', countryCode: '+61' }, request_url: 'https://limo804.com.au/quote/request/54.safe', customer_offer: { id: 10, status: 'active', currency: 'AUD', amount: '80.00', url: 'https://limo804.com.au/quote/view/10.safe' } };
  axios.defaults.adapter = async config => {
    requests.push(config);
    if (failure === 'network') throw new Error('network error mock-key');
    return { status: 200, headers: {}, config, data: { response_code: 'SUCCESS', data: { messages: [{ status: failure === 'rejected' ? 'INVALID_RECIPIENT' : 'SUCCESS', message_id: 'mock-message' }] } } };
  };
});
test.after(() => {
  axios.defaults.adapter = oldAdapter;
  for (const name of names) { if (oldEnv[name] === undefined) delete process.env[name]; else process.env[name] = oldEnv[name]; }
  delete globalThis.limoDb;
});

test('normalizes saved customer numbers using the selected country', () => {
  assert.equal(customerSmsPhone({ mobile: '0412 345 678', countryCode: '+61' }), '+61412345678');
  assert.equal(customerSmsPhone({ mobile: '07700 900123', countryCode: '+44' }), '+447700900123');
  assert.equal(customerSmsPhone({ mobile: '+64211234567', countryCode: '+61' }), '+64211234567');
  assert.throws(() => customerSmsPhone({ mobile: 'abc123', countryCode: '+61' }));
});

test('quote SMS uses the real ClickSend SDK with mocked transport and the private quote link', async () => {
  assert.equal((await sendCustomerQuoteSms(quote, 'quote')).status, 'accepted');
  const config = requests[0], message = JSON.parse(config.data).messages[0];
  assert.equal(`${config.baseURL || ''}${config.url}`, 'https://rest.clicksend.com/v3/sms/send');
  assert.equal(message.to, '+61412345678'); assert.equal(message.from, 'Limo804');
  assert.ok(message.body.includes(quote.customer_offer.url)); assert.match(message.body, /AUD 80.00/);
  assert.equal([...rows.values()][0].status, 'accepted');
});

test('customers with email never receive SMS even if the SMS sender is called directly', async () => {
  quote.customer_snapshot.email = 'alex@example.com';
  assert.equal((await sendCustomerQuoteSms(quote, 'quote')).status, 'not_sent');
  assert.equal(requests.length, 0); assert.equal(rows.size, 0);
});

test('booking SMS contains the private booking and payment page', () => {
  quote.booking = { id: 20, reference: 'B-20', status: 'confirmed' };
  Object.assign(quote.customer_offer, { status: 'accepted', booking_id: 20 });
  const content = customerSmsContent(quote, 'booking');
  assert.match(content.body, /B-20 is confirmed/);
  assert.ok(content.body.includes(`${quote.customer_offer.url}/payment`));
});

test('unpriced requests send the private request link', () => {
  quote.status = 'submitted'; quote.customer_offer = null;
  assert.ok(customerSmsContent(quote, 'quote').body.includes(quote.request_url));
});

test('accepted messages are sent once', async () => {
  await sendCustomerQuoteSms(quote, 'quote');
  assert.equal((await sendCustomerQuoteSms(quote, 'quote')).repeated, true);
  assert.equal(requests.length, 1);
});

test('uncertain delivery blocks retries and does not expose credentials', async () => {
  failure = 'network';
  await assert.rejects(sendCustomerQuoteSms(quote, 'quote'), error => /uncertain/.test(error.message) && !error.message.includes('mock-key'));
  assert.equal([...rows.values()][0].status, 'unknown');
  failure = '';
  await assert.rejects(sendCustomerQuoteSms(quote, 'quote'), error => error.status === 409);
  assert.equal(requests.length, 1);
});

test('provider rejection is recorded even with HTTP 200', async () => {
  failure = 'rejected';
  await assert.rejects(sendCustomerQuoteSms(quote, 'quote'), /did not confirm/);
  assert.equal([...rows.values()][0].status, 'failed');
});

test('synthetic fixtures never send real customer messages', async () => {
  quote.customer_reference = 'DUMMY-TEST';
  assert.equal((await sendCustomerQuoteSms(quote, 'quote')).status, 'not_sent');
  assert.equal(requests.length, 0);
});
