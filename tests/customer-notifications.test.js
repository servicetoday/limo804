import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

let quote, emailCalls, smsCalls, emailFailure;
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'server-only') return { url: 'data:text/javascript,export {}', shortCircuit: true };
  if (context.parentURL?.endsWith('/lib/customer-notifications.js')) {
    if (specifier === './customer-quote-sms') return { url: 'data:text/javascript,export const sendCustomerQuoteSms = (...args) => globalThis.notificationSms(...args);', shortCircuit: true };
    if (specifier === './quotes') return { url: 'data:text/javascript,export const getQuote = async () => globalThis.notificationQuote;', shortCircuit: true };
    if (specifier === './quote-email') return { url: 'data:text/javascript,export const sendQuoteEmail = (...args) => globalThis.notificationEmail(...args); export const sendNewQuoteEmail = (...args) => globalThis.notificationEmail(...args);', shortCircuit: true };
  }
  try { return nextResolve(specifier, context); }
  catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier) && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.js`, context);
    throw error;
  }
} });
globalThis.limoDb = { execute: async () => [[{ id: 54 }]] };
globalThis.notificationEmail = async (...args) => { emailCalls.push(args); if (emailFailure) throw new Error('Email unavailable'); return { status: 'accepted' }; };
globalThis.notificationSms = async (...args) => { smsCalls.push(args); return { status: 'accepted' }; };
const { notifyCustomer, notifyNewQuoteCustomer } = await import('../lib/customer-notifications.js');
test.beforeEach(() => {
  quote = globalThis.notificationQuote = { id: 54, reference: 'Q-TEST', status: 'quoted', customer_snapshot: { email: 'alex@example.com', mobile: '0412345678', countryCode: '+61' }, customer_offer: { id: 10 } };
  emailCalls = []; smsCalls = []; emailFailure = false;
});
test.after(() => { delete globalThis.limoDb; delete globalThis.notificationQuote; delete globalThis.notificationEmail; delete globalThis.notificationSms; });

test('new quotes use email when email and phone are provided', async () => {
  assert.equal((await notifyNewQuoteCustomer(quote.reference)).channel, 'email');
  assert.deepEqual(emailCalls, [[quote.reference]]);
  assert.equal(smsCalls.length, 0);
});

test('phone-only customers receive quote and booking links by SMS', async () => {
  quote.customer_snapshot.email = '';
  for (const type of ['quote', 'booking']) assert.deepEqual(await notifyCustomer(54, type), { channel: 'sms', status: 'accepted' });
  assert.deepEqual(await notifyNewQuoteCustomer(quote.reference), { channel: 'sms', status: 'accepted' });
  assert.equal(smsCalls.length, 3);
  assert.equal(emailCalls.length, 0);
});

test('booking links go by email', async () => {
  assert.equal((await notifyCustomer(54, 'booking')).status, 'accepted');
  assert.deepEqual(emailCalls, [[54, 'alex@example.com', 'booking_update']]);
  assert.equal(smsCalls.length, 0);
});

test('receipt and confirmation use email only when both contacts are present', async () => {
  assert.equal((await notifyCustomer(54, 'payment')).channel, 'email');
  assert.deepEqual(emailCalls, [[54, 'alex@example.com', 'payment_receipt']]);
  assert.equal(smsCalls.length, 0);
});

test('receipt and confirmation use SMS when no email is provided', async () => {
  quote.customer_snapshot.email = '';
  assert.equal((await notifyCustomer(54, 'payment')).channel, 'sms');
  assert.equal(emailCalls.length, 0); assert.equal(smsCalls.length, 1);
  assert.equal(smsCalls[0][1], 'payment');
});

test('manual quote sends use the email address and priced offer', async () => {
  await notifyCustomer(54, 'quote', { recipient: 'booker@example.com' });
  assert.deepEqual(emailCalls, [[54, 'booker@example.com', 'priced_quote', quote.customer_offer]]);
});

test('email failure never falls back to another channel', async () => {
  emailFailure = true;
  assert.deepEqual(await notifyCustomer(54, 'booking'), { channel: 'email', status: 'failed' });
  assert.equal(emailCalls.length, 1);
  assert.equal(smsCalls.length, 0);
});

test('synthetic fixtures do not send customer messages', async () => {
  quote.customer_reference = 'DUMMY-TEST';
  assert.equal((await notifyCustomer(54, 'quote')).status, 'not_sent');
  assert.equal(emailCalls.length, 0);
});

test('email-only contact receives email without requiring a phone', async () => {
  quote.customer_snapshot.mobile = null;
  assert.equal((await notifyCustomer(54, 'booking')).channel, 'email');
  assert.equal(emailCalls.length, 1); assert.equal(smsCalls.length, 0);
});

test('missing both contact methods sends nothing', async () => {
  quote.customer_snapshot.email = ''; quote.customer_snapshot.mobile = null;
  assert.deepEqual(await notifyCustomer(54, 'quote'), { channel: null, status: 'not_sent' });
  assert.equal(emailCalls.length, 0); assert.equal(smsCalls.length, 0);
});
