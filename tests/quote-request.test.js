import test from 'node:test';
import assert from 'node:assert/strict';
import { requestToken, verifyRequestToken, quoteRequestUrl } from '../lib/quote-request-token.js';
import { offerToken } from '../lib/quote-offer-token.js';
import { submittedEstimate } from '../lib/quote-estimate.js';
import { buildJourneyRoute } from '../lib/journey-route.js';
import { quoteEmailContent } from '../lib/quote-email-template.js';
import { checkQuoteRequestDatabase } from '../lib/release-database-check.js';

test('private request links bind the request and cannot authorize offer acceptance', () => {
  const quote = { id: 54, request_hash: 'a'.repeat(64) };
  const token = requestToken(quote, 'secret');
  assert.equal(verifyRequestToken(token, quote, 'secret'), true);
  for (const other of [{ ...quote, id: 55 }, { ...quote, request_hash: 'b'.repeat(64) }]) assert.equal(verifyRequestToken(token, other, 'secret'), false);
  assert.equal(verifyRequestToken(token, quote, 'other'), false);
  assert.equal(verifyRequestToken('bad', quote, 'secret'), false);
  assert.notEqual(token, offerToken({ id: 54, nonce: quote.request_hash }, 'secret'));
  assert.equal(new URL(quoteRequestUrl(quote, 'secret')).origin, 'https://limo804.com.au');
});

function fixture() {
  const leg = { pickup: 'Revesby', dropoff: 'Lakemba', stops: [], waitingMinutes: 0, legType: 'outbound' };
  const metrics = { routeKey: JSON.stringify(buildJourneyRoute(leg.pickup, leg.dropoff, [])), distanceMeters: 5000, durationMillis: 600000, tollCents: 0, tollStatus: 'none' };
  return { raw: { trip: { legs: [{ routeMetrics: metrics }], fareEstimate: { totalCents: 1 } } }, validated: { service: 'transfer', legs: [leg] }, metrics };
}

test('submitted estimate uses the fare rules and not the supplied total', () => {
  const { raw, validated } = fixture();
  assert.deepEqual(submittedEstimate(raw, validated), { currency: 'AUD', totalCents: 8000, unpricedTollJourneys: 0 });
  assert.equal(submittedEstimate(raw, { ...validated, service: 'hourly' }), null);
  raw.trip.legs[0].routeMetrics.routeKey = 'stale route';
  assert.equal(submittedEstimate(raw, validated), null);
});

test('returns use their own reverse route and waiting; incomplete trips stay unpriced', () => {
  const { raw, validated, metrics } = fixture();
  const returning = { ...validated.legs[0], pickup: 'Lakemba', dropoff: 'Revesby', waitingMinutes: 35, legType: 'return' };
  validated.legs.push(returning);
  assert.equal(submittedEstimate(raw, validated), null);
  raw.trip.returnRouteMetrics = { ...metrics, routeKey: JSON.stringify(buildJourneyRoute('Lakemba', 'Revesby')), tollCents: 0, tollStatus: 'unavailable' };
  assert.deepEqual(submittedEstimate(raw, validated), { currency: 'AUD', totalCents: 16500, unpricedTollJourneys: 1 });
  validated.legs[1].legType = 'additional';
  assert.equal(submittedEstimate(raw, validated), null);
});

test('acknowledgement contains the estimate and private view link in HTML and text', () => {
  const quote = { reference: 'q-test', journeys: [], quoted_total: null, estimated_fare: { currency: 'AUD', totalCents: 8000, unpricedTollJourneys: 1 }, request_url: 'https://limo804.com.au/quote/request/54.safe' };
  const email = quoteEmailContent(quote);
  for (const body of [email.text, email.html]) {
    assert.match(body, /Estimated total: AUD 80.00 \+ tolls to be confirmed/);
    assert.ok(body.includes(quote.request_url));
    assert.match(body, /subject to final pricing/);
    assert.match(body, /does not confirm a booking/);
  }
  assert.ok(email.html.includes(`href="${quote.request_url}"`));
  assert.doesNotMatch(email.html, /Accept Quote/);
  const legacy = quoteEmailContent({ ...quote, estimated_fare: null });
  assert.doesNotMatch(legacy.text, /Estimated total|undefined|null/);
  assert.match(legacy.text, /Final pricing.*pending review/);
  assert.match(quoteEmailContent({ ...quote, quoted_total: '100.00', currency: 'AUD' }).text, /Quoted total: AUD 100.00/);
});

test('release preflight requires nullable JSON and performs only reads', async () => {
  for (const column of [undefined, { data_type: 'text', is_nullable: 'YES' }, { data_type: 'json', is_nullable: 'NO' }]) {
    await assert.rejects(checkQuoteRequestDatabase({ execute: async () => [column ? [column] : []] }), /Release blocked/);
  }
  const queries = [];
  await checkQuoteRequestDatabase({ execute: async sql => { queries.push(sql); return [[{ data_type: 'json', is_nullable: 'YES' }]]; } });
  assert.equal(queries.length, 2);
  assert.ok(queries.every(sql => sql.startsWith('SELECT')));
});

test('release preflight accepts MariaDB JSON only with its validation constraint', async () => {
  for (const ddl of [
    'CREATE TABLE quotes (`estimated_fare` longtext DEFAULT NULL CHECK (json_valid(`estimated_fare`)))',
    'CREATE TABLE quotes (`estimated_fare` longtext DEFAULT NULL)',
    'CREATE TABLE quotes (`estimated_fare` longtext, `other` longtext CHECK (json_valid(`other`)))',
  ]) {
    const queries = [];
    const db = { execute: async sql => {
      queries.push(sql);
      return sql.startsWith('SHOW') ? [[{ 'Create Table': ddl }]] : [[{ data_type: 'longtext', is_nullable: 'YES' }]];
    } };
    if (ddl.includes('json_valid(`estimated_fare`)')) await checkQuoteRequestDatabase(db);
    else await assert.rejects(checkQuoteRequestDatabase(db), /Release blocked/);
    assert.ok(queries.every(sql => sql.startsWith('SELECT') || sql === 'SHOW CREATE TABLE quotes'));
  }
});
