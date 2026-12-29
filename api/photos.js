// Photo drop for North Ave Bakery staff.
// POST /api/photos?n=12  (body: JPEG)  -> saves to Vercel Blob under nab-photos/
// GET  /api/photos                     -> which item numbers already have photos
import { put, list } from '@vercel/blob';
import { addLog } from './_log.js';
import { checkPin } from './_auth.js';

const PREFIX = 'nab-photos/';
const MAX_BYTES = 8 * 1024 * 1024;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const slug = (s) =>
  String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'item';

export async function GET() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ ready: false, photos: {} });
  const photos = {};
  let cursor;
  do {
    const r = await list({ prefix: PREFIX, cursor, limit: 1000 });
    for (const b of r.blobs) {
      const m = b.pathname.match(/^nab-photos\/item-(\d+)-/);
      if (!m) continue;
      (photos[m[1]] ||= []).push({ url: b.url, at: b.uploadedAt });
    }
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  // Public list of photo URLs; readable from the Uber/Clover dashboards so Jon's tools can attach them.
  return new Response(JSON.stringify({ ready: true, photos }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
}

export async function POST(request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ error: 'Photo storage is not set up yet.' }, 503);
  const url = new URL(request.url);
  const n = Number(url.searchParams.get('n'));
  if (!Number.isInteger(n) || n < 0 || n > 500) return json({ error: 'Bad item number.' }, 400);
  const type = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!OK_TYPES.includes(type)) return json({ error: 'Please send a photo.' }, 415);
  const body = await request.arrayBuffer();
  if (!body.byteLength) return json({ error: 'Empty file.' }, 400);
  if (body.byteLength > MAX_BYTES) return json({ error: 'Photo is too large.' }, 413);

  const ext = type === 'image/jpeg' ? 'jpg' : type.split('/')[1];
  const pathname = n === 0 ? `${PREFIX}new-${slug(url.searchParams.get('name'))}.${ext}` : `${PREFIX}item-${n}-${slug(url.searchParams.get('name'))}.${ext}`;
  const opts = { contentType: type, addRandomSuffix: true };
  let blob;
  try {
    blob = await put(pathname, body, { ...opts, access: 'public' });
  } catch (e) {
    // Store may have been created as private.
    blob = await put(pathname, body, { ...opts, access: 'private' });
  }
  if (n > 0) try { await addLog({ who: (/^[A-Za-z\u00C0-\u017F][A-Za-z\u00C0-\u017F .'-]{1,29}$/.test(url.searchParams.get('who') || '') ? url.searchParams.get('who') : 'Someone'), type: 'photo', n, item: String(url.searchParams.get('name') || '').slice(0, 120), url: blob.url }); } catch {}
  return json({ ok: true, url: blob.url });
}
