import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { db } from '../../../../lib/db';

export const runtime = 'nodejs';

export async function GET(request, { params }) {
  const { filename } = await params;
  if (!/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(filename)) return new Response('Not found', { status: 404 });

  let bytes;
  let databaseUnavailable = false;
  try {
    const [rows] = await db.execute('SELECT image_data FROM fleet_images WHERE filename = ?', [filename]);
    bytes = rows[0]?.image_data;
  } catch (error) {
    databaseUnavailable = true;
    console.error('Could not load stored fleet image:', error.code || error.name);
  }

  if (!bytes) {
    try {
      bytes = await readFile(path.join(process.cwd(), 'storage', 'fleet', filename));
    } catch (error) {
      if (databaseUnavailable || error.code !== 'ENOENT') return new Response('Image temporarily unavailable', { status: 503 });
      return new Response('Not found', { status: 404 });
    }
  }

  const contentType = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[filename.split('.').pop()];
  return new Response(bytes, { headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
}
