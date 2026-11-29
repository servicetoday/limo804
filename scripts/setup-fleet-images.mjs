import mysql from 'mysql2/promise';
import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd());
const connection = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

try {
  await connection.execute(`CREATE TABLE IF NOT EXISTS fleet_images (
    filename VARCHAR(37) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    image_data MEDIUMBLOB NOT NULL
  ) ENGINE=InnoDB`);
  await connection.execute('INSERT IGNORE INTO schema_migrations (version, applied_at) VALUES (?, UTC_TIMESTAMP())', ['010_fleet_images']);
  console.log('Fleet image storage is ready.');
} finally {
  await connection.end();
}
