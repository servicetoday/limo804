import { randomBytes } from 'node:crypto';
import { customerQuoteUrl } from './quote-offer-token.js';

// Create the offer in the request transaction so the formula price is ready
// for acceptance as soon as the request is saved.
export async function createFormulaOffer(connection, quoteId, recipient, fare, secret) {
  if (!fare) return null;
  const amount = (fare.totalCents / 100).toFixed(2);
  const nonce = randomBytes(32).toString('hex');
  const [result] = await connection.execute("INSERT INTO quote_offers (quote_id, recipient, amount, currency, nonce, expires_at, created_at) VALUES (?, ?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY), UTC_TIMESTAMP())", [quoteId, recipient, amount, fare.currency, nonce]);
  const url = customerQuoteUrl({ id: result.insertId, nonce }, secret);
  await connection.execute("UPDATE quotes SET status = 'quoted', quoted_total = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?", [amount, quoteId]);
  await connection.execute("INSERT INTO quote_status_history (quote_id, from_status, to_status, actor, note, created_at) VALUES (?, 'submitted', 'quoted', 'system', ?, UTC_TIMESTAMP())", [quoteId, `Formula quote prepared automatically: ${fare.currency} ${amount}.`]);
  return { url, amount };
}
