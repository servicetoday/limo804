import mysql from 'mysql2/promise';
import nextEnv from '@next/env';
import { checkQuoteRequestDatabase } from '../lib/release-database-check.js';
nextEnv.loadEnvConfig(process.cwd());
const db = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD || '', database: process.env.DB_NAME, connectTimeout: 5000 });
try {
  await db.query('START TRANSACTION READ ONLY');
  await checkQuoteRequestDatabase(db);
  console.log('Release database check passed. No data changed.');
} finally { await db.rollback(); await db.end(); }
