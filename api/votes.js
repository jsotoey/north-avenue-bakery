// Owner votes on menu photos for North Ave Bakery.
// GET  /api/votes                                -> { votes: { "12": { "Sam": "use" } } }
// POST /api/votes {n, voter, choice:'use'|'skip'|null}
import { put, list, del } from '@vercel/blob';
import { addLog } from './_log.js';
import { checkPin } from './_auth.js';

const PREFIX = 'nab-votes/';
const VOTERS = ['Sam', 'Andreia', 'Enrique'];
const CHOICES = ['use', 'skip'];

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
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ ready: false, votes: {} });
  const votes = {};
  for (const b of await listAll(PREFIX)) {
    const m = b.pathname.match(/^nab-votes\/item-(\d+)--([A-Za-z]+)--(use|skip)\.txt$/);
    if (!m) continue;
    (votes[m[1]] ||= {})[m[2]] = m[3];
  }
  return json({ ready: true, voters: VOTERS, votes });
}

export async function POST(request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ error: 'Voting is not set up yet.' }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const n = Number(body?.n);
  const voter = String(body?.voter || '');
  const choice = body?.choice ?? null;
  if (!Number.isInteger(n) || n < 1 || n > 500) return json({ error: 'Bad item number.' }, 400);
  if (!VOTERS.includes(voter)) return json({ error: 'Only Sam, Andreia and Enrique vote on photos.' }, 400);
  if (!checkPin(voter, body?.pin)) return json({ error: 'Enter your code first (tap your name at the top).' }, 401);
  if (choice !== null && !CHOICES.includes(choice)) return json({ error: 'Bad vote.' }, 400);

  const base = `${PREFIX}item-${n}--${voter}--`;
  const old = await listAll(base);
  if (old.length) await del(old.map((b) => b.url));
  if (choice) {
    const opts = { contentType: 'text/plain', addRandomSuffix: false, allowOverwrite: true };
    try {
      await put(`${base}${choice}.txt`, choice, { ...opts, access: 'public' });
    } catch {
      await put(`${base}${choice}.txt`, choice, { ...opts, access: 'private' });
    }
  }
  try { await addLog({ who: voter, type: 'vote', n, item: String(body?.item || '').slice(0, 120), choice: choice || 'cleared' }); } catch {}
  return json({ ok: true, n, voter, choice });
}
