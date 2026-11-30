import { verifyStripeEvent } from '../../../../lib/stripe';
import { recordStripePayment } from '../../../../lib/booking-payments';
import { quoteErrorResponse } from '../../../../lib/quote-http';

export const runtime = 'nodejs';
export async function POST(request) {
  try {
    const event = verifyStripeEvent(await request.text(), request.headers.get('stripe-signature'));
    if (event.livemode !== false) return Response.json({ error: 'Sandbox events only.' }, { status: 400 });
    if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) await recordStripePayment(event.data.object.id);
    return Response.json({ received: true });
  } catch (error) { return quoteErrorResponse(error); }
}
