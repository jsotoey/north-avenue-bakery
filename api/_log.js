// Shared activity log for the North Ave Bakery menu hub.
// Each entry is its own public blob: nab-log/<id>.json (body = JSON entry).
import { put, list } from '@vercel/blob';

export const LOG_PREFIX = 'nab-log/';
export const OWNERS = ['Sam', 'Andreia', 'Enrique'];

export async function addLog(entry) {
  const at = new Date().toISOString();
  const id = at.replace(/[-:.TZ]/g, '') + '-' + Math.random().toString(36).slice(2, 8);
  const data = { id, at, ...entry };
  await put(`${LOG_PREFIX}${id}.json`, JSON.stringify(data), {
    access: 'public', contentType: 'application/json', addRandomSuffix: false,
  });
  return data;
}

export async function readLog() {
  const blobs = [];
  let cursor;
  do {
    const r = await list({ prefix: LOG_PREFIX, cursor, limit: 1000 });
    blobs.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  const out = await Promise.all(
    blobs.map(async (b) => {
      try {
        const r = await fetch(b.url, { cache: 'no-store' });
        return r.ok ? await r.json() : null;
      } catch { return null; }
    })
  );
  return out.filter(Boolean).sort((a, b) => (a.at < b.at ? 1 : -1));
}

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
