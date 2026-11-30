export async function checkQuoteRequestDatabase(db) {
  const [columns] = await db.execute("SELECT DATA_TYPE AS data_type, IS_NULLABLE AS is_nullable FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotes' AND COLUMN_NAME = 'estimated_fare'");
  if (columns[0]?.data_type !== 'json' || columns[0]?.is_nullable !== 'YES') throw new Error('Release blocked: apply the reviewed quote-request-estimate migration (quotes.estimated_fare nullable JSON).');
  await db.execute('SELECT id, request_hash, estimated_fare FROM quotes LIMIT 0');
}
