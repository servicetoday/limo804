import { validOrigin } from '../../../../../lib/admin-auth';
import { acceptCustomerOffer } from '../../../../../lib/quote-offers';
import { quoteErrorResponse } from '../../../../../lib/quote-http';
import { sendAdminNotification } from '../../../../../lib/quote-email';
import { notifyCustomer } from '../../../../../lib/customer-notifications';
export async function POST(request) {
  if (!validOrigin(request)) return Response.json({ error: 'Invalid request origin.' }, { status: 403 });
  try {
    const body = await request.text();
    if (body.length > 1000) return Response.json({ error: 'Request is too large.' }, { status: 413 });
    const data = JSON.parse(body);
    if (!data || data.accepted !== true) return Response.json({ error: 'Please accept the quote before confirming your booking.' }, { status: 400 });
    const result = await acceptCustomerOffer(data.token);
    let emailStatus = 'not_sent';
    let smsStatus = 'not_sent';
    let adminEmailStatus = 'not_sent';
    if (!result.repeated) {
      try {
        const notification = await notifyCustomer(result.quoteId, 'booking', { recipient: result.recipient });
        if (notification.channel === 'email') emailStatus = notification.status;
        if (notification.channel === 'sms') smsStatus = notification.status;
      } catch { emailStatus = 'failed'; }
      try { adminEmailStatus = (await sendAdminNotification(result.quoteId, 'admin_booking'))?.status || 'not_sent'; } catch { adminEmailStatus = 'failed'; }
    }
    return Response.json({ booking: result.booking, repeated: result.repeated, emailStatus, smsStatus, adminEmailStatus }, { status: result.repeated ? 200 : 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return quoteErrorResponse(error); }
}
