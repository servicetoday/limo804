import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import nextEnv from '@next/env';
nextEnv.loadEnvConfig(process.cwd());
const c = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD || '', database: process.env.DB_NAME });
try {
  await c.execute(await readFile(new URL('./stripe-payments.sql', import.meta.url), 'utf8'));
  console.log('Booking payment table is ready. Existing bookings were preserved.');
} finally { await c.end(); }
