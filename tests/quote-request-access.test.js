import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { requestToken } from '../lib/quote-request-token.js';

let row, reads = 0, lookups = 0;
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'server-only') return { url: 'data:text/javascript,export {}', shortCircuit: true };
  if (context.parentURL?.endsWith('/lib/quote-request.js') && specifier === './quotes') return { url: 'data:text/javascript,export async function getQuote(id) { return globalThis.readRequestQuote(id); }', shortCircuit: true };
  try { return nextResolve(specifier, context); }
  catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier) && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.js`, context);
    throw error;
  }
} });
globalThis.limoDb = { execute: async (_sql, params) => { lookups++; assert.deepEqual(params, ['54']); return [[row].filter(Boolean)]; } };
globalThis.readRequestQuote = async id => { reads++; return { id, reference: 'q-test' }; };
const { customerQuoteRequest } = await import('../lib/quote-request.js');
const previous = process.env.CUSTOMER_QUOTE_SECRET;
test.beforeEach(() => { process.env.CUSTOMER_QUOTE_SECRET = 'request-access-test'; row = { id: 54, request_hash: 'a'.repeat(64) }; reads = 0; lookups = 0; });
test.after(() => {
  if (previous === undefined) delete process.env.CUSTOMER_QUOTE_SECRET; else process.env.CUSTOMER_QUOTE_SECRET = previous;
  delete globalThis.limoDb; delete globalThis.readRequestQuote;
});
test('valid private request tokens load the matching saved quote', async () => {
  assert.deepEqual(await customerQuoteRequest(requestToken(row, 'request-access-test')), { id: 54, reference: 'q-test' });
  assert.equal(reads, 1);
});
test('invalid and unknown request tokens never load journey or customer details', async () => {
  await assert.rejects(customerQuoteRequest('bad'), error => error.status === 404);
  assert.equal(lookups, 0);
  const token = requestToken(row, 'request-access-test');
  row.request_hash = 'b'.repeat(64);
  await assert.rejects(customerQuoteRequest(token), error => error.status === 404);
  row = null;
  await assert.rejects(customerQuoteRequest(token), error => error.status === 404);
  assert.equal(reads, 0);
});
