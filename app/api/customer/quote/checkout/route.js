import { validOrigin } from '../../../../../lib/admin-auth';
import { createBookingCheckout } from '../../../../../lib/booking-payments';
import { quoteErrorResponse } from '../../../../../lib/quote-http';

export const runtime = 'nodejs';
export async function POST(request) {
  if (!validOrigin(request)) return Response.json({ error: 'Invalid request origin.' }, { status: 403 });
  try {
    const body = await request.text();
    if (body.length > 1000) return Response.json({ error: 'Invalid checkout request.' }, { status: 413 });
    const { token } = JSON.parse(body);
    return Response.json(await createBookingCheckout(token), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (!error.status) console.error('Stripe checkout failed:', String(error.message || error.name).replace(/[sr]k_(?:test|live)_[A-Za-z0-9]+/g, '[redacted]'));
    return quoteErrorResponse(error);
  }
}
