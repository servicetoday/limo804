import 'server-only';
import Stripe from 'stripe';
import { QuoteError } from './quote-validation';

export function stripeSandbox() {
  const key = process.env.STRIPE_SECRET_KEY || '';
  if (!/^(sk|rk)_test_/.test(key)) throw new QuoteError('Stripe sandbox payments are not configured.', 503);
  return new Stripe(key, { timeout: 10000, maxNetworkRetries: 1 });
}

export function stripeReturnUrl(token) {
  const origin = new URL(process.env.STRIPE_APP_URL || process.env.PUBLIC_APP_URL || 'https://limo804.com.au');
  if (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname))) throw new QuoteError('Payment return URL is not configured.', 503);
  return new URL(`/quote/view/${encodeURIComponent(token)}/payment`, origin.origin).href;
}

export function verifyStripeEvent(body, signature) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) throw new QuoteError('Stripe webhook is not configured.', 503);
  try { return stripeSandbox().webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET); }
  catch (error) {
    if (error instanceof QuoteError) throw error;
    throw new QuoteError('Invalid Stripe webhook signature.', 400);
  }
}
