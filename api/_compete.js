// Nearby-competitor price scan for the North Ave Bakery hub.
// Reads PUBLIC Uber Eats pages only (category lists + store pages), the same pages any customer sees.
// Compares Uber price to Uber price, since every shop on Uber marks its prices up too.
import { put, list } from '@vercel/blob';

export const PRICES_PATH = 'nab-prices/latest.json';
const UE = 'https://www.ubereats.com';
const NAB = '/store/north-avenue-bakery/XUDyw_jPXbmWyT7RhvTCkw';
export const RADIUS_MI = 3;
const CITIES = ['elizabeth-nj', 'newark-nj', 'union-nj', 'hillside-nj', 'roselle-nj', 'roselle-park-nj', 'irvington-nj', 'linden-nj', 'kenilworth-nj'];
const CATS = ['bakery', 'coffee-and-tea', 'portuguese', 'breakfast-and-brunch', 'brazilian', 'desserts', 'bagels', 'colombian'];
const TOWNS = /\b(Elizabeth|Hillside|Union|Newark|Roselle Park|Roselle|Kenilworth|Irvington)\b,? NJ/i;
const MAX_STORES = 60;
const HDR = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'accept-language': 'en-US,en;q=0.9', accept: 'text/html' };

// Similar-item groups. "in" must match, "out" must not. Lower-case names.
const NATA = /(past[eé]i?s? de nata|pastel de nata|custard tart|egg tart|portuguese tart|nata\b)/;
export const GROUPS = [
  { k: 'nata1', t: 'Pastel de nata (single)', in: NATA, out: /(dozen|half|box|pack|\(6|\(12|\b6\b|\b12\b|flavou?r|nutella|dulce|guava|mini|holiday|tray)/ },
  { k: 'nata6', t: 'Pastel de nata, half dozen', in: NATA, need: /(half|\(6|\b6\b)/, out: /(flavou?r|nutella|dulce|guava|holiday)/ },
  { k: 'nata12', t: 'Pastel de nata, dozen', in: NATA, need: /(dozen|\(12|\b12\b)/, out: /(half|flavou?r|nutella|dulce|guava|holiday)/ },
  { k: 'espresso', t: 'Espresso', in: /\bespresso\b/, out: /(double|doppio|martini|iced|macchiato|con panna|tonic|frap|cake|bean|\blb\b|bag|shot in|extra shot|add)/ },
  { k: 'cortado', t: 'Cortado', in: /\bcortado\b/, out: /iced/ },
  { k: 'cappuccino', t: 'Cappuccino', in: /cappuccino/, out: /(iced|frap|pod|k-cup|cake)/ },
  { k: 'latte', t: 'Latte / galão', in: /\b(latte|gal[aã]o)\b/, out: /(iced|chai|matcha|frap|pumpkin|spice|caramel|vanilla|mocha|hazelnut|cold|lavender|honey|toffee|cinnamon|peppermint|dirty|oat|almond|coconut|brown sugar)/ },
  { k: 'coffee', t: 'Hot coffee', in: /^(hot )?(regular |american |drip |brewed |fresh brewed |house )?(coffee|americano)\b/, out: /(iced|cold|cake|bean|\blb\b|bag|box|frap|latte|creamer|shot)/ },
  { k: 'hotchoc', t: 'Hot chocolate', in: /hot (chocolate|cocoa)/, out: /(bomb|mix|frap)/ },
  { k: 'tea', t: 'Hot tea', in: /(^(hot )?tea\b|\bhot tea\b)/, out: /(iced|bubble|boba|milk tea|sweet tea|thai|smoothie)/ },
  { k: 'croissant', t: 'Plain croissant', in: /^(plain |butter |classic )?croissant$/ },
  { k: 'chococroissant', t: 'Chocolate croissant', in: /(chocolate croissant|pain au chocolat|croissant.*chocolate)/, out: /(sandwich|almond)/ },
  { k: 'flan', t: 'Flan (slice)', in: /\b(flan|pudim)\b/, out: /(whole|tray|choco|large|family|\d+"|inch|cake|birthday|pan\b)/ },
  { k: 'tresleches', t: 'Tres leches (slice)', in: /tres leches/, out: /(whole|tray|sheet|\d+"|inch|half|full|birthday|latte)/ },
  { k: 'empanada', t: 'Empanada', in: /\bempanad/, out: /(dozen|\b6\b|\b12\b|platter|tray|combo|box|party)/ },
  { k: 'cheesebread', t: 'Cheese bread (pão de queijo / pan de bono)', in: /(p[aã]o de queijo|pan de bono|pandebono|pan de yuca|cheese bread|almoj[aá]bana|cheese stick|deditos)/, out: /(dozen|bag|frozen|\b6\b|\b12\b|box|pack)/ },
  { k: 'berliner', t: 'Berliner / filled donut', in: /(bola de berlim|berliner|boston cream|cream (filled )?donut|filled donut|jelly donut)/, out: /(dozen|box|\b6\b|\b12\b)/ },
  { k: 'cannoli', t: 'Cannoli', in: /cannol/, out: /(dozen|tray|box|dip|cake|\b6\b|\b12\b|mini)/ },
  { k: 'mousse', t: 'Chocolate mousse', in: /chocolate mousse/, out: /(tray|cake|whole)/ },
  { k: 'bagelcc', t: 'Bagel with cream cheese', in: /bagel.*cream cheese/, out: /(lox|salmon|dozen|egg|bacon|nova|tub)/ },
  { k: 'eggcheese', t: 'Egg & cheese sandwich', in: /egg,? (and|&|n'?) ?cheese/, out: /(bacon|ham|sausage|pork roll|taylor|steak|turkey|chorizo|platter|wrap|omelet|burrito|avocado|salami)/ },
  { k: 'coxinha', t: 'Coxinha', in: /coxinha/, out: /(dozen|\b6\b|\b12\b|mini|party|box)/ },
  { k: 'croquete', t: 'Croquete / rissol', in: /(croquete|rissol|riss[oó]is)/, out: /(dozen|\b6\b|\b12\b|party|box)/ },
];
export function groupOf(name) {
  const s = String(name).toLowerCase().replace(/\s+/g, ' ').trim();
  for (const g of GROUPS) if (g.in.test(s) && (!g.need || g.need.test(s)) && (!g.out || !g.out.test(s))) return g.k;
  return null;
}

const b64uuid = (u) => Buffer.from(u.replace(/-/g, ''), 'hex').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (t) => t.replace(/\\u0022/g, '"').replace(/\\u002F/g, '/').replace(/\\u0026/g, '&');
async function get(path, tries = 2) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(UE + path, { headers: HDR, redirect: 'follow' });
      if (r.status === 404) return null;
      if (r.status === 403 || r.status === 429) { const e = new Error('blocked'); e.blocked = true; throw e; }
      if (r.ok) return await r.text();
    } catch (e) { if (e.blocked) throw e; }
  }
  return null;
}
async function pool(arr, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < arr.length) { const j = i++; out[j] = await fn(arr[j], j); } }));
  return out;
}

// Store cards on a category page: {path, title, addr, chain}
export function parseCategory(html) {
  const t = decode(html), out = [];
  const re = /"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})":\{"heroImageUrl"/g;
  let m; const starts = [];
  while ((m = re.exec(t))) starts.push([m.index, m[1]]);
  starts.forEach(([at, uuid], i) => {
    const seg = t.slice(at, starts[i + 1] ? Math.min(starts[i + 1][0], at + 12000) : at + 12000);
    const slug = seg.match(/"slug":"([a-z0-9-]+)"/)?.[1];
    if (!slug) return;
    out.push({
      path: `/store/${slug}/${b64uuid(uuid)}`,
      title: seg.match(/"title":"([^"]{1,90})"/)?.[1] || slug,
      addr: seg.match(/"formattedAddress":"([^"]*)"/)?.[1] || '',
      chain: /"isChain":true/.test(seg),
    });
  });
  return out;
}

// Store page -> {name, lat, lng, cuisine, items:[[name, price]]}
export function parseStore(html) {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) || [];
  for (const s of m) {
    let j; try { j = JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/g, '')); } catch { continue; }
    if (!j.hasMenu) continue;
    const items = [];
    for (const sec of j.hasMenu.hasMenuSection || []) for (const it of sec.hasMenuItem || []) {
      const p = parseFloat(it.offers?.price); if (p > 0 && p < 500) items.push([String(it.name || '').trim(), p]);
    }
    return { name: j.name, lat: j.geo?.latitude, lng: j.geo?.longitude, cuisine: j.servesCuisine || [], items };
  }
  return null;
}

function miles(a, b, c, d) {
  const R = 3958.8, r = (x) => x * Math.PI / 180, dl = r(c - a), dg = r(d - b);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dg / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const med = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const r2 = (x) => Math.round(x * 100) / 100;
// Cheapest price per group (cheapest size), so sizes compare fairly.
function byGroup(items) {
  const g = {};
  for (const [n, p] of items) { const k = groupOf(n); if (k && (!g[k] || p < g[k][1])) g[k] = [n, p]; }
  return g;
}

export function compare(nab, comps) {
  const ours = byGroup(nab.items);
  const ourNames = {}; for (const [n] of nab.items) { const k = groupOf(n); if (k) ourNames[n] = k; }
  const groups = [];
  for (const g of GROUPS) {
    const o = ours[g.k]; if (!o) continue;
    const rows = [];
    for (const c of comps) { const x = c.g[g.k]; if (x && x[1] >= o[1] * 0.4 && x[1] <= o[1] * 2.5) rows.push({ s: c.name, mi: c.mi, item: x[0], p: x[1] }); }
    if (!rows.length) continue;
    rows.sort((a, b) => a.p - b.p);
    const m = med(rows.map((r) => r.p));
    groups.push({ k: g.k, t: g.t, ours: o[1], ourItem: o[0], n: rows.length, med: r2(m), lo: rows[0].p, hi: rows[rows.length - 1].p, diff: Math.round((o[1] / m - 1) * 100), rows: rows.slice(0, 12) });
  }
  const solid = groups.filter((g) => g.n >= 2);
  const idx = solid.length ? Math.round(med(solid.map((g) => g.diff))) : null;
  const verdict = idx == null ? 'unknown' : idx >= 8 ? 'high' : idx <= -8 ? 'low' : 'fair';
  return { groups, ourNames, index: idx, verdict, compared: solid.length };
}

export async function runScan() {
  const started = Date.now();
  const nabHtml = await get(NAB);
  const nab = nabHtml && parseStore(nabHtml);
  if (!nab || !nab.lat) throw new Error('Could not read our own Uber page.');
  // 1. discover nearby shops from public category pages
  const paths = CITIES.flatMap((c) => CATS.map((k) => `/category/${c}/${k}`));
  const cards = new Map();
  await pool(paths, 6, async (p) => { const h = await get(p, 1); if (h) for (const c of parseCategory(h)) if (!cards.has(c.path) && TOWNS.test(c.addr) && !/north-avenue-bakery/.test(c.path)) cards.set(c.path, c); });
  // independents first, then a few chains for reference
  const all = [...cards.values()].sort((a, b) => a.chain - b.chain).slice(0, MAX_STORES);
  // 2. read each shop's public menu
  const comps = [];
  await pool(all, 6, async (c) => {
    const h = await get(c.path, 1); const s = h && parseStore(h);
    if (!s || !s.lat) return;
    const mi = miles(nab.lat, nab.lng, s.lat, s.lng);
    if (mi > RADIUS_MI) return;
    const g = byGroup(s.items);
    if (!Object.keys(g).length) return;
    comps.push({ name: s.name || c.title, mi: r2(mi), chain: c.chain, url: UE + c.path, g });
  });
  // at most 2 nearest locations per chain brand
  comps.sort((a, b) => a.mi - b.mi);
  const seen = {}; const kept = comps.filter((c) => { const b = c.name.split(/[(\-–|]/)[0].trim().toLowerCase(); seen[b] = (seen[b] || 0) + 1; return !c.chain || seen[b] <= 2; });
  const res = compare(nab, kept);
  return {
    at: new Date().toISOString(), radius: RADIUS_MI, secs: Math.round((Date.now() - started) / 1000),
    found: cards.size, checked: all.length,
    shops: kept.map((c) => ({ name: c.name, mi: c.mi, chain: c.chain, url: c.url, matches: Object.keys(c.g).length })),
    ...res,
  };
}

export async function saveScan(data) {
  const body = JSON.stringify(data);
  await put(PRICES_PATH, body, { access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
  await put(`nab-prices/history/${data.at.slice(0, 10)}.json`, body, { access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
}
export async function readScan() {
  const r = await list({ prefix: PRICES_PATH, limit: 1 });
  const b = r.blobs[0]; if (!b) return null;
  const x = await fetch(b.url + (b.url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
  return x.ok ? x.json() : null;
}
