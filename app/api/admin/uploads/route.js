import { randomBytes } from 'node:crypto';
import { adminGuard } from '../../../../lib/admin-auth';
import { db } from '../../../../lib/db';
import { fleetImageMaxBytes, fleetImageSizeError } from '../../../../lib/fleet-image-limit';

export const runtime = 'nodejs';
export async function POST(request) {
  const denied = await adminGuard(request); if (denied) return denied;
  if (Number(request.headers.get('content-length')) > fleetImageMaxBytes + 64 * 1024) return Response.json({ error: fleetImageSizeError }, { status: 413 });
  let file;
  try {
    file = (await request.formData()).get('image');
  } catch {
    return Response.json({ error: 'Choose a JPG, PNG or WebP image to upload.' }, { status: 400 });
  }
  if (!(file instanceof File) || !file.size) return Response.json({ error: 'Choose a JPG, PNG or WebP image to upload.' }, { status: 400 });
  if (file.size > fleetImageMaxBytes) return Response.json({ error: fleetImageSizeError }, { status: 413 });
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    let extension;
    if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255 && file.type === 'image/jpeg') extension = 'jpg';
    else if (buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && file.type === 'image/png') extension = 'png';
    else if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP' && file.type === 'image/webp') extension = 'webp';
    if (!extension) return Response.json({ error: 'Only JPG, PNG or WebP images are accepted.' }, { status: 400 });
    const name = `${randomBytes(16).toString('hex')}.${extension}`;
    await db.execute('INSERT INTO fleet_images (filename, image_data) VALUES (?, ?)', [name, buffer]);
    return Response.json({ image: `/uploads/fleet/${name}` }, { status: 201 });
  } catch (error) {
    console.error('Could not store fleet image:', error.code || error.name);
    return Response.json({ error: 'Could not store the image. Please try again.' }, { status: 503 });
  }
}
