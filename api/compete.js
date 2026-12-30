// Nearby Uber Eats price check for the North Ave Bakery hub.
// GET  /api/compete            -> { ready, scan }   (latest saved scan)
// GET  /api/compete?auto=1     -> weekly cron: rescans only if the last scan is 6+ days old
// POST /api/compete { who:'Jon', pin, action:'refresh' } -> rescans now (Jon only)
import { runScan, saveScan, readScan } from './_compete.js';
import { checkPin } from './_auth.js';
import { json } from './_log.js';

export const maxDuration = 300;
const STALE_MS = 6 * 24 * 3600 * 1000;

export async function GET(request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ ready: false, scan: null });
  let scan = await readScan().catch(() => null);
  if (new URL(request.url).searchParams.get('auto') === '1') {
    const age = scan ? Date.now() - Date.parse(scan.at) : Infinity;
    if (age < STALE_MS) return json({ ok: true, skipped: 'fresh', at: scan.at });
    try { scan = await runScan(); await saveScan(scan); return json({ ok: true, at: scan.at, shops: scan.shops.length }); }
    catch (e) { return json({ error: e.blocked ? 'Uber blocked the check.' : String(e.message || e) }, 502); }
  }
  return json({ ready: true, scan });
}

export async function POST(request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ error: 'Saving is not set up yet.' }, 503);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  if (b?.who !== 'Jon' || !checkPin('Jon', b?.pin)) return json({ error: 'Only Jon can refresh prices.' }, 403);
  if (b?.action !== 'refresh') return json({ error: 'Unknown action.' }, 400);
  try { const scan = await runScan(); await saveScan(scan); return json({ ok: true, scan }); }
  catch (e) { return json({ error: e.blocked ? 'Uber blocked the check this time. Try again later.' : 'The check failed: ' + (e.message || e) }, 502); }
}
