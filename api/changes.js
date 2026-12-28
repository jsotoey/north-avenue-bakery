// Owner change requests for North Ave Bakery menu items (price, stop selling, note).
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

export async function GET() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ ready: false, changes: {} });
  const changes = {};
  const blobs = (await listAll(PREFIX)).filter((b) => /^nab-changes\/item-\d+--[A-Za-z]+\.json$/.test(b.pathname));
  await Promise.all(
    blobs.map(async (b) => {
      const [, n, who] = b.pathname.match(/item-(\d+)--([A-Za-z]+)\.json$/);
      try {
        const r = await fetch(`${b.url}?v=${Date.parse(b.uploadedAt) || 0}`, { cache: 'no-store' });
        if (r.ok) (changes[n] ||= {})[who] = await r.json();
      } catch {}
    })
  );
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

  const key = `${PREFIX}item-${n}--${voter}.json`;
  const old = await listAll(key);
  if (old.length) await del(old.map((b) => b.url));
  if (cash !== null || stop || note) {
    const data = { cash, stop, note, at: new Date().toISOString() };
    await put(key, JSON.stringify(data), {
      access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true,
    });
    return json({ ok: true, n, voter, change: data });
  }
  return json({ ok: true, n, voter, change: null });
}
