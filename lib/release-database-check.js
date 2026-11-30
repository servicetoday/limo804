export async function checkQuoteRequestDatabase(db) {
  const [columns] = await db.execute("SELECT DATA_TYPE AS data_type, IS_NULLABLE AS is_nullable FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotes' AND COLUMN_NAME = 'estimated_fare'");
  const column = columns[0];
  let validJson = column?.data_type === 'json';
  // MariaDB implements JSON as LONGTEXT with a JSON_VALID check constraint.
  if (column?.data_type === 'longtext' && column.is_nullable === 'YES') {
    const [tables] = await db.execute('SHOW CREATE TABLE quotes');
    validJson = /CHECK\s*\(\s*json_valid\s*\(\s*`?estimated_fare`?\s*\)\s*\)/i.test(tables[0]?.['Create Table'] || '');
  }
  if (!validJson || column?.is_nullable !== 'YES') throw new Error('Release blocked: apply the reviewed quote-request-estimate migration (quotes.estimated_fare nullable JSON).');
  await db.execute('SELECT id, request_hash, estimated_fare FROM quotes LIMIT 0');
}
