import mysql from 'mysql2/promise';
import nextEnv from '@next/env';
nextEnv.loadEnvConfig(process.cwd());
const c = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD || '', database: process.env.DB_NAME });
try {
  const [columns] = await c.execute("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotes' AND COLUMN_NAME = 'estimated_fare'");
  if (!columns.length) await c.execute('ALTER TABLE quotes ADD COLUMN estimated_fare JSON NULL');
  console.log('Quote request estimate column is ready. Existing quotes and approved prices are unchanged.');
} finally { await c.end(); }
