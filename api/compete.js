// Probe: can the server read Uber Eats public pages?
export async function GET(request) {
  const u = new URL(request.url).searchParams.get('u') || '/store/north-avenue-bakery/XUDyw_jPXbmWyT7RhvTCkw';
  if (!/^\/(store|category|city)\/[A-Za-z0-9_\-\/]+$/.test(u)) return Response.json({ error: 'bad' }, { status: 400 });
  const r = await fetch('https://www.ubereats.com' + u, { headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'accept-language': 'en-US,en;q=0.9', accept: 'text/html' }, redirect: 'follow' });
  const t = await r.text();
  return Response.json({ status: r.status, url: r.url, len: t.length, ld: (t.match(/application\/ld\+json/g) || []).length, menu: /hasMenuSection/.test(t), stores: (t.match(/\/store\/[a-z0-9\-]+\/[A-Za-z0-9_\-]{22}/g) || []).length, head: t.slice(0, 200) });
}
