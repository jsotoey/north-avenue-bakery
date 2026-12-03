// Texts a customer their order link from the bakery's business number (Quo), so nobody's cell is used.
// Needs Vercel environment variables:
//   QUO_API_KEY   - from Quo: Settings > API
//   QUO_FROM      - the bakery's Quo number, e.g. +19083529145 (or its Quo phone number ID, PN...)
// Until they're set it answers 503 and the staff screen falls back to the phone's Messages app.
const hits = new Map();

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const { QUO_API_KEY: key, QUO_FROM: from } = process.env;
  if (!key || !from) return res.status(503).json({ error: "Texting from the bakery number isn't connected yet" });

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0] || "x";
  const now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (recent.length >= 40) return res.status(429).json({ error: "Too many texts, try again later" });
  hits.set(ip, [...recent, now]);

  const b = req.body || {};
  const digits = String(b.phone || "").replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) return res.status(400).json({ error: "Check the phone number" });
  let u; try { u = new URL(String(b.link || "")); } catch (e) { return res.status(400).json({ error: "Bad link" }); }
  if (u.host !== req.headers.host) return res.status(400).json({ error: "Bad link" });
  const first = String(b.name || "").trim().split(" ")[0].slice(0, 30) || "there";
  const date = String(b.date || "").slice(0, 30);
  const content = `Hi ${first}, it's North Avenue Bakery! Here's your cake order${date ? " for " + date : ""}. Add photos and pay here: ${u.href}`;

  const r = await fetch("https://api.openphone.com/v1/messages", {
    method: "POST",
    headers: { Authorization: key, "Content-Type": "application/json" },
    body: JSON.stringify({ content, from, to: ["+1" + digits] }),
  });
  if (!r.ok) { console.error("send-text", r.status, await r.text()); return res.status(502).json({ error: "Text didn't go through" }); }
  return res.status(200).json({ ok: true });
};
