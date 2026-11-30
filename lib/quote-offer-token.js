import { createHmac, timingSafeEqual } from 'node:crypto';

export function offerToken(offer, secret) {
  if (!secret) throw new Error('Customer quote link signing is not configured.');
  const signature = createHmac('sha256', secret).update(`customer-quote:${offer.id}:${offer.nonce}`).digest('hex');
  return `${offer.id}.${signature}`;
}
export function verifyOfferToken(token, offer, secret) {
  if (typeof token !== 'string' || !/^\d{1,10}\.[a-f0-9]{64}$/.test(token) || !secret || !offer) return false;
  const expected = Buffer.from(offerToken(offer, secret)); const supplied = Buffer.from(token);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}
export function customerQuoteUrl(offer, secret) {
  // Customer emails always open the live site, including emails sent from local preview.
  return `https://limo804.com.au/quote/view/${offerToken(offer, secret)}`;
}
