// Owner change requests for North Ave Bakery menu items (price, stop selling, note).
// Stored as blob names: nab-changes/item-{n}--{owner}--{base64url JSON}.txt
// GET  /api/changes  -> { changes: { "12": { "Sam": {cash, stop, note, at} } } }
// POST /api/changes {n, voter, cash:number|null, stop:boolean, note:string}  (all empty = clear)
import { put, list, del } from '@vercel/blob';

const PREFIX = 'nab-changes/';
const VOTERS = ['Sam', 'Andreia', 'Enrique'];

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

async function listAll(prefix) {
  const out = [];
  let cursor;
  do {
    const r = await list({ prefix, cursor, limit: 1000 });
    out.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
}

const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const dec = (s) => { try { return JSON.parse(Buffer.from(s, 'base64url').toString('utf8')); } catch { return null; } };

export async function GET() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ ready: false, changes: {} });
  const changes = {};
  for (const b of await listAll(PREFIX)) {
    const m = b.pathname.match(/^nab-changes\/item-(\d+)--([A-Za-z]+)--([A-Za-z0-9_-]+)\.txt$/);
    if (!m) continue;
    const data = dec(m[3]);
    if (data) (changes[m[1]] ||= {})[m[2]] = data;
  }
  return json({ ready: true, changes });
}

export async function POST(request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ error: 'Saving is not set up yet.' }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const n = Number(body?.n);
  const voter = String(body?.voter || '');
  if (!Number.isInteger(n) || n < 1 || n > 500) return json({ error: 'Bad item number.' }, 400);
  if (!VOTERS.includes(voter)) return json({ error: 'Pick your name first.' }, 400);

  let cash = body?.cash;
  cash = cash === null || cash === undefined || cash === '' ? null : Math.round(Number(cash) * 100) / 100;
  if (cash !== null && !(cash > 0 && cash < 1000)) return json({ error: 'Enter a price between $0.01 and $999.' }, 400);
  const stop = body?.stop === true;
  const note = String(body?.note || '').replace(/\s+/g, ' ').trim().slice(0, 200);

  const base = `${PREFIX}item-${n}--${voter}--`;
  const old = await listAll(base);
  if (old.length) await del(old.map((b) => b.url));
  if (cash !== null || stop || note) {
    const data = { cash, stop, note, at: new Date().toISOString() };
    const path = `${base}${enc(data)}.txt`;
    const opts = { contentType: 'text/plain', addRandomSuffix: false, allowOverwrite: true };
    try { await put(path, 'x', { ...opts, access: 'public' }); }
    catch { await put(path, 'x', { ...opts, access: 'private' }); }
    return json({ ok: true, n, voter, change: data });
  }
  return json({ ok: true, n, voter, change: null });
}
