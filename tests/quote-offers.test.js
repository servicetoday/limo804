import test from 'node:test';
import assert from 'node:assert/strict';
import { offerToken, customerQuoteUrl, verifyOfferToken } from '../lib/quote-offer-token.js';
import { pricedQuoteEmailContent } from '../lib/quote-email-template.js';

test('private offer signatures bind the offer, nonce and secret', () => {
  const offer = { id: 10, nonce: 'a'.repeat(64) }; const token = offerToken(offer, 'secret-one');
  assert.equal(verifyOfferToken(token, offer, 'secret-one'), true);
  assert.equal(verifyOfferToken(token, { ...offer, id: 11 }, 'secret-one'), false);
  assert.equal(verifyOfferToken(token, { ...offer, nonce: 'b'.repeat(64) }, 'secret-one'), false);
  assert.equal(verifyOfferToken(token, offer, 'secret-two'), false);
  assert.equal(verifyOfferToken(token + '0', offer, 'secret-one'), false);
  assert.equal(verifyOfferToken('bad', offer, 'secret-one'), false);
});
test('customer quote email links always use the live domain regardless of environment origin', () => {
  const previous = process.env.PUBLIC_APP_URL;
  const offer = { id: 10, nonce: 'a'.repeat(64), amount: '150.00', currency: 'AUD', expires_at: '2030-01-01 00:00:00' };
  const quote = { reference: 'q-test', customer_reference: 'DUMMY-TEST', journeys: [] };
  try {
    for (const origin of ['http://localhost:3000', 'http://localhost:3001', 'https://example.com', '', undefined]) {
      if (origin === undefined) delete process.env.PUBLIC_APP_URL;
      else process.env.PUBLIC_APP_URL = origin;
      const url = customerQuoteUrl(offer, 'test-secret');
      assert.equal(new URL(url).origin, 'https://limo804.com.au');
      assert.equal(verifyOfferToken(new URL(url).pathname.split('/').at(-1), offer, 'test-secret'), true);
      const email = pricedQuoteEmailContent(quote, { ...offer, url });
      assert.ok(email.text.includes(url));
      assert.ok(email.html.includes(`href="${url}"`));
      assert.ok(!email.text.includes('localhost'));
      assert.ok(!email.html.includes('localhost'));
    }
  } finally {
    if (previous === undefined) delete process.env.PUBLIC_APP_URL;
    else process.env.PUBLIC_APP_URL = previous;
  }
});

test('priced email contains the amount, expiry and a safely escaped acceptance button', () => {
  const quote = { reference: 'q-23112026-AB12', customer_reference: 'DUMMY-TEST', quoted_total: '150.00', currency: 'AUD', journeys: [] };
  const offer = { amount: '150.00', currency: 'AUD', expires_at: '2026-11-30 00:00:00', url: 'https://example.com/quote/view/1.safe' };
  const email = pricedQuoteEmailContent(quote, offer);
  assert.ok(email.subject.includes('AUD 150.00'));
  assert.ok(email.text.includes(offer.url));
  assert.ok(email.html.includes('AUD 150.00'));
  assert.ok(email.text.includes('Accept Quote & Book'));
  assert.match(email.text, /Accept quote & book.*create your booking and continue to payment/);
  assert.doesNotMatch(email.text, /pending review|after review|subject to final pricing/);
  assert.ok(email.html.includes('Accept Quote &amp; Book'));
  assert.ok(email.text.includes('Opening the link does not confirm'));
});
