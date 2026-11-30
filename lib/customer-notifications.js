import 'server-only';
import { db } from './db';
import { getQuote } from './quotes';
import { sendNewQuoteEmail, sendQuoteEmail } from './quote-email';
import { isSyntheticNotification } from './notification-settings';
import { sendCustomerQuoteSms } from './customer-quote-sms';

export async function notifyCustomer(quoteId, type, options = {}) {
  const quote = await getQuote(quoteId);
  if (!quote) return { channel: null, status: 'not_sent' };
  const recipient = options.recipient?.trim() || quote.customer_snapshot.email?.trim() || '';
  const channel = recipient ? 'email' : quote.customer_snapshot.mobile?.trim() ? 'sms' : null;
  if (!channel) return { channel: null, status: 'not_sent' };
  if (isSyntheticNotification(quote) || /\.(invalid|test|example)$/i.test(recipient)) return { channel, status: 'not_sent' };
  try {
    let result;
    if (channel === 'sms') result = await sendCustomerQuoteSms(quote, type, options.offer);
    else if (type === 'payment') result = await sendQuoteEmail(quoteId, recipient, 'payment_receipt');
    else if (type === 'booking') result = await sendQuoteEmail(quoteId, recipient, 'booking_update');
    else if (options.automatic) result = await sendNewQuoteEmail(quote.reference);
    else {
      const offer = options.offer || quote.customer_offer;
      result = offer && quote.status === 'quoted' ? await sendQuoteEmail(quoteId, recipient, 'priced_quote', offer) : await sendQuoteEmail(quoteId, recipient);
    }
    return { ...result, channel, status: result?.status || 'not_sent' };
  } catch {
    // Delivery failure does not undo a saved quote or customer acceptance.
    return { channel, status: 'failed' };
  }
}

export async function notifyNewQuoteCustomer(reference) {
  const [rows] = await db.execute('SELECT id FROM quotes WHERE reference = ?', [reference]);
  return rows[0] ? notifyCustomer(rows[0].id, 'quote', { automatic: true }) : { channel: null, status: 'not_sent' };
}
