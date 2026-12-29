// Structured change requests + activity log for the North Ave Bakery menu hub.
// GET  /api/changes -> { log: [...entries newest first] }
// POST /api/changes { who, n, item, type, from, to, reason }   -> logs a request
// POST /api/changes { who:'Jon', action:'done', id, n, item }  -> marks a request done
// POST /api/changes { who, action:'check', ok:true|false, n, item } -> marks an item all good (or undoes it)
// POST /api/changes { who, type:'new', name, cat, cash, desc, opts, photos, where } -> suggests a new menu item
// POST /api/changes { who:'Jon', action:'ask', n, item, to, q, yn, ref } -> asks someone a question (shows in their queue)
// POST /api/changes { who, action:'answer', ref, choice:'yes'|'no', text } -> answers it
// type: note | price | stop | restart | name | desc | photo_down
import { addLog, readLog, json } from './_log.js';
import { checkPin, PEOPLE } from './_auth.js';

const TYPES = ['note', 'price', 'stop', 'restart', 'name', 'desc', 'photo_down'];
export const REASONS = ['Cost went up', 'Seasonal', 'Fix a mistake', 'Other', 'Match the in-store price', 'Sold out for now', 'Not selling', 'Wrong item in photo', 'Not our product', 'Bad quality photo'];
const TOPICS = ['Description', 'Options / add-ons', 'Flavors / sizes', 'Something else'];
const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const money = (v) => { const n = Math.round(Number(v) * 100) / 100; return n > 0 && n < 1000 ? n : null; };
const uberOf = (card) => { let c = Math.round(card * 1.3 * 100); const d = c % 10; if (d >= 1 && d <= 5) c += 5 - d; else if (d >= 6) c += 9 - d; return c / 100; };

export async function GET() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ ready: false, log: [] });
  return json({ ready: true, log: await readLog() });
}

export async function POST(request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ error: 'Saving is not set up yet.' }, 503);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const who = String(b?.who || '');
  const n = Number(b?.n);
  const item = clean(b?.item, 120);

  const validName = /^[A-Za-z\u00C0-\u017F][A-Za-z\u00C0-\u017F .'-]{1,29}$/.test(who);
  if (!validName) return json({ error: 'Tap "Who are you?" at the top first.' }, 400);
  if (PEOPLE.includes(who) && !checkPin(who, b?.pin)) return json({ error: 'Name check failed.' }, 401);
  if (['approve', 'decline', 'done'].includes(b?.action)) {
    if (who !== 'Jon') return json({ error: 'Only Jon can approve or close requests.' }, 403);
    const ref = clean(b.id, 60);
    if (!/^[0-9]+-[a-z0-9]+$/.test(ref)) return json({ error: 'Bad request id.' }, 400);
    return json({ ok: true, entry: await addLog({ who, type: b.action, ref, n: n || null, item }) });
  }

  if (b?.type === 'new') {
    const name = clean(b?.name, 80);
    if (name.length < 2) return json({ error: 'Give the new item a name.' }, 400);
    const entry = { who, n: 0, item: name, type: 'new', name, cat: clean(b?.cat, 60) || 'Not sure' };
    const cash = money(b?.cash);
    if (cash) { const card = Math.round((cash / 0.96) * 100) / 100; entry.to = { cash, card, uber: uberOf(card) }; }
    const desc = String(b?.desc ?? '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 600);
    if (desc) entry.desc = desc;
    const opts = String(b?.opts ?? '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 400);
    if (opts) entry.opts = opts;
    if (Array.isArray(b?.photos)) entry.photos = b.photos.filter(u => typeof u === 'string' && /^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\//.test(u)).slice(0, 4);
    if (b?.where === 'uber' || b?.where === 'store' || b?.where === 'both') entry.where = b.where;
    return json({ ok: true, entry: await addLog(entry) });
  }
  if (!Number.isInteger(n) || n < 1 || n > 500) return json({ error: 'Bad item number.' }, 400);
  if (b?.action === 'applied') {
    if (who !== 'Jon') return json({ error: 'Only Jon can log applied changes.' }, 403);
    const entry = { who: 'Jon', type: 'applied', n, item, what: clean(b?.what, 200), where: ['uber', 'clover', 'both'].includes(b?.where) ? b.where : 'uber' };
    if (typeof b?.url === 'string' && /^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\//.test(b.url)) entry.url = b.url;
    if (typeof b?.ref === 'string') entry.ref2 = b.ref.slice(0, 80);
    if (!entry.what) return json({ error: 'Say what was done.' }, 400);
    return json({ ok: true, entry: await addLog(entry) });
  }
  if (b?.action === 'skipped') {
    if (who !== 'Jon') return json({ error: 'Only Jon can log this.' }, 403);
    const what = clean(b?.what, 200);
    if (!what) return json({ error: 'Say why.' }, 400);
    const entry = { who: 'Jon', type: 'skipped', n, item, what };
    if (typeof b?.url === 'string' && /^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\//.test(b.url)) entry.url = b.url;
    return json({ ok: true, entry: await addLog(entry) });
  }
  if (b?.action === 'ask') {
    if (who !== 'Jon') return json({ error: 'Only Jon can ask questions here.' }, 403);
    const to = clean(b?.to, 30);
    if (!PEOPLE.includes(to) || to === 'Jon') return json({ error: 'Pick who to ask.' }, 400);
    const q = clean(b?.q, 300);
    if (q.length < 3) return json({ error: 'Type the question.' }, 400);
    const entry = { who: 'Jon', type: 'ask', n, item, to, q, yn: b?.yn !== false };
    if (typeof b?.ref === 'string' && /^[0-9]+-[a-z0-9]+$/.test(b.ref)) entry.ref2 = b.ref;
    return json({ ok: true, entry: await addLog(entry) });
  }
  if (b?.action === 'answer') {
    const ref = clean(b?.ref, 60);
    const q = (await readLog()).find(e => e.id === ref && e.type === 'ask');
    if (!q) return json({ error: 'That question is gone.' }, 404);
    if (who !== q.to && who !== 'Jon') return json({ error: `This question is for ${q.to}.` }, 403);
    const choice = ['yes', 'no'].includes(b?.choice) ? b.choice : '';
    const text = clean(b?.text, 400);
    if (!choice && !text) return json({ error: 'Pick an answer or type one.' }, 400);
    return json({ ok: true, entry: await addLog({ who, type: 'answer', n: q.n, item: q.item, ref2: ref, choice, text }) });
  }
  if (b?.action === 'check') return json({ ok: true, entry: await addLog({ who, type: 'check', ok: !!b.ok, n, item }) });
  const type = String(b?.type || '');
  if (!TYPES.includes(type)) return json({ error: 'Pick what needs to change.' }, 400);
  const reason = REASONS.includes(b?.reason) ? b.reason : '';
  const entry = { who, n, item, type };
  if (reason) entry.reason = reason;

  if (type === 'price') {
    const cash = money(b?.to?.cash);
    if (!cash) return json({ error: 'Enter the new cash price.' }, 400);
    const card = Math.round((cash / 0.96) * 100) / 100;
    entry.to = { cash, card, uber: uberOf(card) };
    entry.from = { cash: money(b?.from?.cash), card: money(b?.from?.card), uber: money(b?.from?.uber) };
    if (entry.from.cash === cash) return json({ error: 'That is the same as the current price.' }, 400);
  } else if (type === 'note') {
    entry.topic = TOPICS.includes(b?.topic) ? b.topic : 'Something else';
    entry.to = String(b?.to ?? '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 600);
    if (!entry.to) return json({ error: 'Write your note first.' }, 400);
  } else if (type === 'name' || type === 'desc') {
    const max = type === 'desc' ? 300 : 120;
    entry.to = clean(b?.to, max);
    entry.from = clean(b?.from, max);
    if (!entry.to) return json({ error: 'Enter the new wording.' }, 400);
    if (entry.to === entry.from) return json({ error: 'That is the same as what is there now.' }, 400);
  }
  return json({ ok: true, entry: await addLog(entry) });
}
