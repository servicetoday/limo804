import { readFile, writeFile } from 'node:fs/promises';
import Stripe from 'stripe';
import nextEnv from '@next/env';
nextEnv.loadEnvConfig(process.cwd());

if (!/^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY || '')) throw new Error('Configure a Stripe test secret key first.');
const url = new URL('/api/stripe/webhook', process.env.PUBLIC_APP_URL || 'https://limo804.com.au').href;
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { timeout: 10000, maxNetworkRetries: 1 });
const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
const existing = endpoints.data.find(endpoint => endpoint.url === url && endpoint.status === 'enabled');
if (existing) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) throw new Error('This sandbox endpoint already exists. Copy its signing secret from Stripe into STRIPE_WEBHOOK_SECRET in .env.local.');
  console.log(`Sandbox webhook already configured: ${url}`);
} else {
  const endpoint = await stripe.webhookEndpoints.create({ url, enabled_events: ['checkout.session.completed', 'checkout.session.async_payment_succeeded'], description: 'Limo804 sandbox booking payments' }, { idempotencyKey: 'limo804-sandbox-booking-webhook-v1' });
  const envPath = new URL('../.env.local', import.meta.url);
  const env = await readFile(envPath, 'utf8').catch(error => { if (error.code === 'ENOENT') return ''; throw error; });
  const lines = env.split(/\r?\n/).filter(line => !line.startsWith('STRIPE_WEBHOOK_SECRET=') && line !== '');
  lines.push(`STRIPE_WEBHOOK_SECRET=${endpoint.secret}`);
  await writeFile(envPath, `${lines.join('\n')}\n`);
  console.log(`Sandbox webhook created: ${url}. Signing secret saved in ignored .env.local.`);
}
