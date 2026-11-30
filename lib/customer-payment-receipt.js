import 'server-only';
import { db } from './db';
import { getQuote } from './quotes';
import { QuoteError } from './quote-validation';
import { verifyOfferToken, customerQuoteUrl } from './quote-offer-token';
import { paymentReceiptDetails } from './payment-receipt';

export async function customerPaymentReceipt(token) {
  if (typeof token !== 'string' || !/^\d{1,10}\.[a-f0-9]{64}$/.test(token)) throw new QuoteError('Receipt not found.', 404);
  const [offers] = await db.execute('SELECT * FROM quote_offers WHERE id = ?', [token.split('.')[0]]);
  const offer = offers[0];
  const secret = process.env.CUSTOMER_QUOTE_SECRET || process.env.ADMIN_SESSION_SECRET;
  if (!verifyOfferToken(token, offer, secret) || offer.status !== 'accepted') throw new QuoteError('Receipt not found.', 404);
  const quote = await getQuote(offer.quote_id);
  if (!quote?.booking || quote.booking.id !== offer.booking_id) throw new QuoteError('Receipt not found.', 404);
  quote.customer_offer = { ...offer, url: customerQuoteUrl(offer, secret) };
  return { quote, receipt: paymentReceiptDetails(quote) };
}
