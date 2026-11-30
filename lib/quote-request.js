import 'server-only';
import { db } from './db';
import { getQuote } from './quotes';
import { QuoteError } from './quote-validation';
import { verifyRequestToken } from './quote-request-token.js';

export async function customerQuoteRequest(token) {
  if (typeof token !== 'string' || !/^\d{1,10}\.[a-f0-9]{64}$/.test(token)) throw new QuoteError('Quote request not found.', 404);
  const [rows] = await db.execute('SELECT id, request_hash FROM quotes WHERE id = ?', [token.split('.')[0]]);
  if (!verifyRequestToken(token, rows[0], process.env.CUSTOMER_QUOTE_SECRET || process.env.ADMIN_SESSION_SECRET)) throw new QuoteError('Quote request not found.', 404);
  return getQuote(rows[0].id);
}
