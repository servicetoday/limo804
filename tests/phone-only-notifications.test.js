import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

let customerEmails = 0, adminAlerts = 0;
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'server-only') return { url: 'data:text/javascript,export {}', shortCircuit: true };
  if (context.parentURL?.endsWith('/api/customer/quote/accept/route.js')) {
    if (specifier.endsWith('/admin-auth')) return { url: 'data:text/javascript,export const validOrigin = () => true;', shortCircuit: true };
    if (specifier.endsWith('/quote-offers')) return { url: 'data:text/javascript,export const acceptCustomerOffer = async () => ({ quoteId: 54, recipient: "", repeated: false, booking: { reference: "B-PHONE", status: "confirmed" } });', shortCircuit: true };
    if (specifier.endsWith('/customer-notifications')) return { url: 'data:text/javascript,export const notifyCustomer = async () => ({ channel: null, status: "not_sent" });', shortCircuit: true };
    if (specifier.endsWith('/quote-email')) return { url: 'data:text/javascript,export const sendQuoteEmail = (...args) => globalThis.customerEmailAttempt(...args); export const sendAdminNotification = (...args) => globalThis.adminBookingAlert(...args);', shortCircuit: true };
  }
  try { return nextResolve(specifier, context); }
  catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier) && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.js`, context);
    throw error;
  }
} });
globalThis.limoDb = { execute: async sql => {
  assert.equal(sql, 'SELECT id, customer_snapshot FROM quotes WHERE reference = ?');
  return [[{ id: 54, customer_snapshot: { email: '', mobile: '0412345678' } }]];
} };
globalThis.customerEmailAttempt = async () => { customerEmails++; throw new Error('No email should be attempted.'); };
globalThis.adminBookingAlert = async () => { adminAlerts++; return { status: 'accepted' }; };
const { sendNewQuoteEmail } = await import('../lib/quote-email.js');
const { POST } = await import('../app/api/customer/quote/accept/route.js');
const previous = process.env.MAILTRAP_AUTO_SEND;
test.after(() => {
  if (previous === undefined) delete process.env.MAILTRAP_AUTO_SEND; else process.env.MAILTRAP_AUTO_SEND = previous;
  delete globalThis.limoDb; delete globalThis.customerEmailAttempt; delete globalThis.adminBookingAlert;
});

test('automatic quote email is skipped for phone-only customers', async () => {
  process.env.MAILTRAP_AUTO_SEND = 'true';
  assert.equal(await sendNewQuoteEmail('Q-PHONE'), undefined);
});

test('phone-only booking acceptance sends no customer message and keeps the admin alert', async () => {
  const response = await POST(new Request('http://localhost/api/customer/quote/accept', { method: 'POST', body: JSON.stringify({ token: 'test', accepted: true }) }));
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.booking.reference, 'B-PHONE');
  assert.equal(result.emailStatus, 'not_sent');
  assert.equal(result.smsStatus, 'not_sent');
  assert.equal(result.adminEmailStatus, 'accepted');
  assert.equal(customerEmails, 0); assert.equal(adminAlerts, 1);
});
