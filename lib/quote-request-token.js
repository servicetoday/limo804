import { createHmac, timingSafeEqual } from 'node:crypto';

export function requestToken(quote, secret) {
  if (!secret) throw new Error('Customer quote link signing is not configured.');
  const signature = createHmac('sha256', secret).update(`quote-request:${quote.id}:${quote.request_hash}`).digest('hex');
  return `${quote.id}.${signature}`;
}

export function verifyRequestToken(token, quote, secret) {
  if (!quote || !secret || typeof token !== 'string' || !/^\d{1,10}\.[a-f0-9]{64}$/.test(token)) return false;
  const expected = Buffer.from(requestToken(quote, secret));
  const supplied = Buffer.from(token);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

export function quoteRequestUrl(quote, secret) {
  return `https://limo804.com.au/quote/request/${requestToken(quote, secret)}`;
}
