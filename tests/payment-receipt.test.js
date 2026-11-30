import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { paymentReceiptDetails } from '../lib/payment-receipt.js';
import { paymentReceiptEmailContent } from '../lib/quote-email-template.js';
import { offerToken } from '../lib/quote-offer-token.js';

let quote, offer, reads;
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'server-only') return { url: 'data:text/javascript,export {}', shortCircuit: true };
  if (context.parentURL?.endsWith('/lib/customer-payment-receipt.js') && specifier === './quotes') return { url: 'data:text/javascript,export const getQuote = async () => { globalThis.receiptReads(); return structuredClone(globalThis.receiptQuote); };', shortCircuit: true };
  try { return nextResolve(specifier, context); }
  catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier) && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.js`, context);
    throw error;
  }
} });
globalThis.limoDb = { execute: async () => [[offer].filter(Boolean)] };
globalThis.receiptReads = () => reads++;
const { customerPaymentReceipt } = await import('../lib/customer-payment-receipt.js');
const previous = process.env.CUSTOMER_QUOTE_SECRET;
test.beforeEach(() => {
  process.env.CUSTOMER_QUOTE_SECRET = 'receipt-test'; reads = 0;
  offer = { id: 10, quote_id: 54, booking_id: 20, nonce: 'a'.repeat(64), status: 'accepted', expires_at: '2020-01-01 00:00:00', url: 'https://limo804.com.au/quote/view/10.private' };
  quote = globalThis.receiptQuote = { id: 54, reference: 'Q-54', booking: { id: 20, reference: 'B-20', status: 'confirmed', currency: 'AUD', total_amount: '999.00' }, payment: { booking_id: 20, status: 'paid', amount_cents: 8000, currency: 'AUD', paid_at: '2030-01-02 01:30:00', stripe_payment_intent_id: 'pi_paid', checkout_session_id: 'cs_test_paid' }, customer_offer: offer, passenger_snapshot: { displayName: 'Alex Lee' }, journeys: [{ pickup_location: 'Airport', dropoff_location: 'Hotel', pickup_local_date: '2030-01-03', pickup_local_time: '10:00:00', passengers: 2, timing_source: 'manual', stops: [] }] };
});
test.after(() => {
  if (previous === undefined) delete process.env.CUSTOMER_QUOTE_SECRET; else process.env.CUSTOMER_QUOTE_SECRET = previous;
  delete globalThis.limoDb; delete globalThis.receiptReads; delete globalThis.receiptQuote;
});

test('receipt uses the actual paid amount, stable receipt reference and Sydney time', () => {
  const receipt = paymentReceiptDetails(quote);
  assert.equal(receipt.amount, 'AUD 80.00'); assert.equal(receipt.number, 'R-B-20');
  assert.match(receipt.paidAt, /12:30/); assert.equal(receipt.transaction, 'pi_paid');
  assert.equal(receipt.url, `${offer.url}/receipt`);
});

test('receipt email includes payment details, confirmation, journeys and clickable private link', () => {
  const email = paymentReceiptEmailContent(quote);
  for (const value of ['AUD 80.00', 'R-B-20', 'pi_paid', 'Your booking is confirmed.', 'Airport', 'Hotel', 'No real money was charged.']) assert.ok(email.text.includes(value));
  assert.ok(email.html.includes(`href="${offer.url}/receipt"`));
  quote.journeys[0].pickup_location = '<script>bad</script>';
  assert.doesNotMatch(paymentReceiptEmailContent(quote).html, /<script>/);
});

test('unpaid or unrelated payments cannot generate receipts', () => {
  quote.payment.status = 'pending';
  assert.throws(() => paymentReceiptDetails(quote), error => error.status === 404);
  quote.payment.status = 'paid'; quote.payment.booking_id = 21;
  assert.throws(() => paymentReceiptEmailContent(quote), error => error.status === 404);
});

test('private receipt access survives acceptance expiry after successful payment', async () => {
  const result = await customerPaymentReceipt(offerToken(offer, 'receipt-test'));
  assert.equal(result.receipt.amount, 'AUD 80.00'); assert.equal(reads, 1);
});

test('invalid receipt tokens never expose customer data', async () => {
  await assert.rejects(customerPaymentReceipt('bad'), error => error.status === 404);
  await assert.rejects(customerPaymentReceipt(offerToken(offer, 'wrong-secret')), error => error.status === 404);
  assert.equal(reads, 0);
});

test('private receipt access rejects unaccepted offers and unpaid bookings', async () => {
  const token = offerToken(offer, 'receipt-test'); offer.status = 'active';
  await assert.rejects(customerPaymentReceipt(token), error => error.status === 404);
  assert.equal(reads, 0); offer.status = 'accepted'; quote.payment.status = 'pending';
  await assert.rejects(customerPaymentReceipt(token), error => error.status === 404);
});
