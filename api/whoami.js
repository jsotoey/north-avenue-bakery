// POST /api/whoami { who, pin } -> { ok, who, owner }
import { checkPin, OWNERS, codesOn } from './_auth.js';
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export async function POST(request) {
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const who = String(b?.who || '');
  if (!checkPin(who, b?.pin)) return json({ error: 'That code does not match. Ask Jon for your code.' }, 401);
  return json({ ok: true, who, owner: OWNERS.includes(who), codes: codesOn() });
}
export async function GET() {
  return json({ codes: codesOn() });
}
