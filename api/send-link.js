// Emails a customer their order link (add photos + pay) from the staff screen.
// Uses the same Resend settings as cake-request.js. No phone needed.
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hits = new Map();

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const { RESEND_API_KEY: key, BAKERY_EMAIL: bakery, FROM_EMAIL: from } = process.env;
  if (!key || !from) return res.status(503).json({ error: "Sending is not switched on yet" });

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0] || "x";
  const now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (recent.length >= 30) return res.status(429).json({ error: "Too many emails, try again later" });
  hits.set(ip, [...recent, now]);

  const b = req.body || {};
  const to = String(b.to || "").trim(), name = String(b.name || "").trim().slice(0, 80);
  const link = String(b.link || ""), date = String(b.date || "").slice(0, 40), id = String(b.id || "").slice(0, 20);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return res.status(400).json({ error: "Check the email address" });
  let u; try { u = new URL(link); } catch (e) { return res.status(400).json({ error: "Bad link" }); }
  if (u.host !== req.headers.host) return res.status(400).json({ error: "Bad link" });

  const first = esc(name.split(" ")[0] || "there");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from, to: [to], reply_to: bakery ? bakery.split(",")[0].trim() : undefined,
      subject: `Your cake order${date ? " for " + date : ""}: add photos or pay`,
      html: `<div style="font:15px Arial,sans-serif;color:#222;line-height:1.55"><p>Hi ${first},</p><p>Thanks for your order${id ? " (" + esc(id) + ")" : ""}! Use this link to see what we wrote down, add photos of the cake you want, and pay if you'd like to now.</p><p><a href="${esc(link)}" style="display:inline-block;background:#4A6B4E;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">Open my cake order</a></p><p>Questions? Just reply to this email or call (908) 352-9145.</p><p>North Avenue Bakery<br>1034 North Avenue, Elizabeth, NJ</p></div>`,
    }),
  });
  if (!r.ok) {
    const t = await r.text();
    console.error("send-link", r.status, t);
    const testMode = r.status === 403 || /testing emails|verify a domain/i.test(t);
    return res.status(502).json({ error: testMode ? "Demo mode: emails only go to Jon's address until the bakery's email domain is set up" : "Email failed" });
  }
  return res.status(200).json({ ok: true });
};
