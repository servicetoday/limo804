import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { buildJourneyRoute } from '../lib/journey-route.js';
import { verifyOfferToken } from '../lib/quote-offer-token.js';
import { verifyRequestToken } from '../lib/quote-request-token.js';

registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'server-only') return { url: 'data:text/javascript,export {}', shortCircuit: true };
  try { return nextResolve(specifier, context); }
  catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier) && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.js`, context);
    throw error;
  }
} });

let quote, offer, booking, commits, rollbacks, failOffer;
const connection = {
  beginTransaction: async () => {}, commit: async () => { commits++; },
  rollback: async () => { rollbacks++; }, release: () => {},
  async execute(sql, params) {
    if (sql.includes('FROM quotes WHERE submission_key')) return [[quote].filter(Boolean)];
    if (sql.startsWith('INSERT INTO customers')) return [{ insertId: 1 }];
    if (sql.startsWith('INSERT INTO quotes (')) {
      const keys = [...sql.matchAll(/`([^`]+)`/g)].map(match => match[1]);
      quote = { id: 54, currency: 'AUD', ...Object.fromEntries(keys.map((key, i) => [key, params[i]])) };
      return [{ insertId: quote.id }];
    }
    if (sql.startsWith('INSERT INTO quote_offers')) {
      if (failOffer) throw new Error('Offer storage unavailable');
      offer = { id: 10, quote_id: params[0], recipient: params[1], amount: params[2], currency: params[3], nonce: params[4], expires_at: '2031-01-01 00:00:00', status: 'active' };
      return [{ insertId: offer.id }];
    }
    if (sql.startsWith("UPDATE quotes SET status = 'quoted'")) { quote.status = 'quoted'; quote.quoted_total = params[0]; return [{}]; }
    if (sql.startsWith('SELECT * FROM quotes WHERE id')) return [[quote]];
    if (sql.startsWith('SELECT * FROM quote_offers WHERE id')) return [[offer]];
    if (sql.startsWith('SELECT COUNT(*)')) return [[{ count: 0 }]];
    if (sql.startsWith('INSERT INTO bookings')) {
      assert.equal(params[2], offer.amount);
      booking = { id: 20, reference: params[0], status: 'confirmed' };
      return [{ insertId: booking.id }];
    }
    if (sql.startsWith("UPDATE quote_offers SET status = 'accepted'")) { offer.status = 'accepted'; offer.booking_id = params[0]; return [{}]; }
    if (sql.startsWith('SELECT reference, status FROM bookings')) return [[booking]];
    if (sql.startsWith("UPDATE quotes SET status = 'converted'")) { quote.status = 'converted'; return [{}]; }
    if (sql.startsWith('INSERT INTO quote_journeys') || sql.startsWith('INSERT INTO quote_status_history') || sql.startsWith("UPDATE quote_offers SET status = 'superseded'")) return [{ insertId: 1 }];
    throw new Error(`Unexpected query: ${sql}`);
  },
};
globalThis.limoDb = { execute: (...args) => connection.execute(...args), getConnection: async () => connection };
const { submitQuote } = await import('../lib/quotes.js');
const { acceptCustomerOffer } = await import('../lib/quote-offers.js');
const previous = process.env.CUSTOMER_QUOTE_SECRET;
test.beforeEach(() => {
  process.env.CUSTOMER_QUOTE_SECRET = 'formula-flow-test';
  quote = offer = booking = null; commits = rollbacks = 0; failOffer = false;
});
test.after(() => {
  if (previous === undefined) delete process.env.CUSTOMER_QUOTE_SECRET; else process.env.CUSTOMER_QUOTE_SECRET = previous;
  delete globalThis.limoDb;
});
function payload() {
  const leg = { pickup: 'Revesby', dropoff: 'Lakemba', stops: [], date: '2030-01-02', time: '10:00', passengers: 2 };
  leg.routeMetrics = { routeKey: JSON.stringify(buildJourneyRoute(leg.pickup, leg.dropoff)), distanceMeters: 5000, durationMillis: 600000, tollCents: 0, tollStatus: 'none' };
  return { submissionKey: 'd9345316-d4f1-4e08-b5e6-e23a0e871899', trip: { service: 'transfer', journey: 'one-way', legs: [leg], fareEstimate: { totalCents: 1 } }, customer: { firstName: 'Alex', lastName: 'Lee', email: 'alex@example.invalid', countryCode: '+61', mobile: '0412345678' } };
}

test('formula quote is ready immediately, ignores supplied totals and accepts once', async () => {
  const raw = payload();
  const saved = await submitQuote(raw);
  assert.equal(saved.status, 'quoted');
  assert.equal(quote.quoted_total, '80.00');
  assert.equal(offer.recipient, raw.customer.email);
  assert.equal(verifyRequestToken(saved.requestUrl.split('/').at(-1), quote, 'formula-flow-test'), true);
  assert.equal(commits, 1);
  const repeated = await submitQuote(raw);
  assert.equal(repeated.repeated, true);
  assert.equal(repeated.requestUrl, saved.requestUrl);
  const { offerToken } = await import('../lib/quote-offer-token.js');
  const token = offerToken(offer, 'formula-flow-test');
  assert.equal(verifyOfferToken(token, offer, 'formula-flow-test'), true);
  const accepted = await acceptCustomerOffer(token);
  assert.equal(accepted.booking.status, 'confirmed');
  assert.equal(quote.status, 'converted');
  const again = await acceptCustomerOffer(token);
  assert.equal(again.repeated, true);
  assert.equal(again.booking.reference, accepted.booking.reference);
});

test('missing formula data never creates a zero-price acceptance offer', async () => {
  const raw = payload(); delete raw.trip.legs[0].routeMetrics;
  assert.equal((await submitQuote(raw)).status, 'submitted');
  assert.equal(offer, null);
});

test('phone-only customers can get and accept the formula quote without an email', async () => {
  const raw = payload(); delete raw.customer.email;
  assert.equal((await submitQuote(raw)).status, 'quoted');
  assert.equal(offer.recipient, '');
  const { offerToken } = await import('../lib/quote-offer-token.js');
  const accepted = await acceptCustomerOffer(offerToken(offer, 'formula-flow-test'));
  assert.equal(accepted.booking.status, 'confirmed');
  assert.equal(accepted.recipient, '');
});

test('offer failure rolls back the request instead of committing a quote without acceptance', async () => {
  failOffer = true;
  await assert.rejects(submitQuote(payload()), /Offer storage unavailable/);
  assert.equal(commits, 0);
  assert.equal(rollbacks, 1);
});
