import 'server-only';
import { Configuration, SmsApi } from 'clicksend';
import { db } from './db';
import { QuoteError } from './quote-validation';
import { isSyntheticNotification } from './notification-settings';
import { paymentReceiptDetails } from './payment-receipt';

export function customerSmsPhone(contact) {
  let phone = String(contact.mobile || '').trim().replace(/[\s().-]/g, '');
  if (phone.startsWith('00')) phone = `+${phone.slice(2)}`;
  if (!phone.startsWith('+')) {
    const code = String(contact.countryCode || '').trim();
    if (!/^\+[1-9]\d{0,2}$/.test(code)) throw new QuoteError('Customer phone country code is missing or invalid.');
    phone = code + (code === '+39' ? phone : phone.replace(/^0/, ''));
  }
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new QuoteError('Customer phone must be a valid international number.');
  return phone;
}

export function customerSmsContent(quote, type, offer = quote.customer_offer) {
  if (type === 'payment') {
    const receipt = paymentReceiptDetails(quote);
    return { messageType: `payment_${quote.booking.id}`, body: `Limo804: Sandbox payment received ${receipt.amount}. No real money charged. Booking ${receipt.bookingReference}: ${quote.booking.status}.\nReceipt and booking confirmation:\n${receipt.url}` };
  }
  if (type === 'booking') {
    if (!quote.booking) throw new QuoteError('This quote has no linked booking.', 409);
    const url = offer?.status === 'accepted' && offer.booking_id === quote.booking.id ? `${offer.url}/payment` : quote.request_url;
    if (!url) throw new QuoteError('Customer booking link is unavailable.', 409);
    return { messageType: `booking_${quote.booking.id}_${quote.booking.status}`, body: `Limo804: Booking ${quote.booking.reference} is ${quote.booking.status}.\nView booking and payment details:\n${url}` };
  }
  if (type !== 'quote') throw new QuoteError('Invalid customer SMS type.');
  if (offer && quote.status === 'quoted' && offer.status === 'active' && offer.amount === quote.quoted_total) return { messageType: `offer_${offer.id}`, body: `Limo804: Your quote ${quote.reference} is ${offer.currency} ${offer.amount}.\nView and accept your quote to book:\n${offer.url}` };
  if (!quote.request_url) throw new QuoteError('Customer quote link is unavailable.', 409);
  return { messageType: 'acknowledgement', body: `Limo804: We received your quote request ${quote.reference}.\nView your quote details:\n${quote.request_url}` };
}

async function deliver(recipient, body, messageKey) {
  const api = new SmsApi(new Configuration({ username: process.env.CLICKSEND_USERNAME, password: process.env.CLICKSEND_API_KEY }));
  let result;
  try {
    const response = await api.sendSms({ sendSmsRequest: { messages: [{ source: 'sdk', to: recipient, body, custom_string: messageKey, ...(process.env.CLICKSEND_FROM ? { from: process.env.CLICKSEND_FROM } : {}) }] } }, { timeout: 20000 });
    result = response.data;
  } catch (error) {
    // Never expose provider errors containing credentials or message bodies.
    const uncertain = !error.response || error.response.status >= 500;
    throw Object.assign(new QuoteError(uncertain ? 'Customer SMS delivery is uncertain. Check ClickSend history before retrying.' : 'ClickSend rejected the customer SMS. Check account credit, credentials and sender settings.', 502), { uncertain });
  }
  const message = result?.data?.messages?.[0];
  if (result?.response_code !== 'SUCCESS' || message?.status !== 'SUCCESS' || !message.message_id) throw Object.assign(new QuoteError('ClickSend did not confirm the customer SMS. Check ClickSend history.', 502), { uncertain: !message?.status || message.status === 'SUCCESS' });
  return message.message_id;
}

export async function sendCustomerQuoteSms(quote, type, offer) {
  if (quote.customer_snapshot.email?.trim() || isSyntheticNotification(quote) || process.env.CUSTOMER_SMS_AUTO_SEND === 'false') return { status: 'not_sent' };
  if (!process.env.CLICKSEND_USERNAME || !process.env.CLICKSEND_API_KEY) throw new QuoteError('ClickSend customer SMS is not configured.', 503);
  const recipient = customerSmsPhone(quote.customer_snapshot);
  const { messageType, body } = customerSmsContent(quote, type, offer);
  const c = await db.getConnection(); let smsId;
  try {
    await c.beginTransaction();
    await c.execute('INSERT INTO quote_sms (quote_id, message_type, recipient) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)', [quote.id, messageType, recipient]);
    const [rows] = await c.execute('SELECT * FROM quote_sms WHERE quote_id = ? AND message_type = ? AND recipient = ? FOR UPDATE', [quote.id, messageType, recipient]);
    const sms = rows[0]; smsId = sms.id;
    if (sms.status === 'accepted') { await c.commit(); return { status: 'accepted', recipient, messageId: sms.provider_message_id, repeated: true }; }
    if (['sending', 'unknown'].includes(sms.status)) throw new QuoteError('This customer SMS may already be sending. Check ClickSend history before retrying.', 409);
    await c.execute("UPDATE quote_sms SET status = 'sending', attempts = attempts + 1, last_error = NULL WHERE id = ?", [smsId]);
    await c.commit();
  } catch (error) { await c.rollback(); throw error; } finally { c.release(); }
  let messageId;
  try { messageId = await deliver(recipient, body, `customer-q${quote.id}-${messageType}`); }
  catch (error) {
    await db.execute('UPDATE quote_sms SET status = ?, last_error = ? WHERE id = ?', [error.uncertain === false ? 'failed' : 'unknown', error instanceof QuoteError ? error.message : 'Customer SMS delivery is uncertain. Check ClickSend history.', smsId]);
    throw error;
  }
  // A recording failure leaves "sending" in place, preventing a duplicate.
  await db.execute("UPDATE quote_sms SET status = 'accepted', provider_message_id = ?, accepted_at = UTC_TIMESTAMP() WHERE id = ?", [messageId, smsId]);
  return { status: 'accepted', recipient, messageId, repeated: false };
}
