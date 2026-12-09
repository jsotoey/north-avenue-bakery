// Sends a custom cake request to the bakery and a copy to the customer.
// Needs these Vercel environment variables:
//   RESEND_API_KEY  - from resend.com
//   BAKERY_EMAIL    - where requests go, e.g. orders@example.com (comma-separate for more)
//   FROM_EMAIL      - a sender on a domain verified in Resend, e.g. "North Avenue Bakery <cakes@yourdomain.com>"
// Until they're set, it answers 503 and the page stays in preview mode.

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hits = new Map(); // light per-IP limit, best effort

function attachment(dataUrl, name) {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(dataUrl || "");
  return m ? { filename: `${name}.${m[1] === "jpeg" ? "jpg" : m[1]}`, content: m[2] } : null;
}

async function sendMail(key, msg) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(msg),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const { RESEND_API_KEY: key, BAKERY_EMAIL: to, FROM_EMAIL: from } = process.env;
  if (!key || !to || !from) return res.status(503).json({ error: "Sending is not switched on yet" });

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0] || "x";
  const now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (recent.length >= 25) return res.status(429).json({ error: "Too many requests, try again later" });
  hits.set(ip, [...recent, now]);

  const b = req.body || {};
  const email = String(b.email || "").trim(), name = String(b.name || "").trim().slice(0, 80);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) return res.status(400).json({ error: "Name and email are required" });
  const answers = Object.entries(b.answers || {}).filter(([, v]) => v).slice(0, 30).map(([k, v]) => [String(k).slice(0, 40), String(v).slice(0, 500)]);
  const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 5).map((p, i) => attachment(p, `inspiration-${i + 1}`)).filter(Boolean);
  const render = attachment(b.render, "ai-preview");
  const diagram = attachment(b.diagram, "cake-layers");
  const files = [render, diagram, ...photos].filter(Boolean);

  const payment = (answers.find(([k]) => k === "Payment") || [, ""])[1];
  const paid = /^(Paid|50%)/.test(payment);
  const prompt = String(b.gptPrompt || "").slice(0, 2500);
  const inside = String(b.gptInside || "").slice(0, 1500);
  const gpt = prompt ? `<div style="margin:18px 0;padding:14px 16px;background:#F5EDE5;border-radius:10px"><b>Optional: make a picture of this cake in ChatGPT</b><ol style="margin:8px 0 10px 18px;padding:0;line-height:1.6"><li>Open ChatGPT and start a new chat.</li><li>Attach the photos from this email.</li><li>Copy and paste the text below, then send.</li><li>Reply to this email with the picture and your price.</li></ol><div style="font-size:13px;font-weight:600;margin:4px 0">Picture 1: the outside</div><div style="background:#fff;border:1px solid #e5d9cc;border-radius:8px;padding:12px;font:14px/1.5 Arial,sans-serif">${esc(prompt)}</div>${inside ? `<div style="font-size:13px;font-weight:600;margin:12px 0 4px">Picture 2: the inside (paste in the same chat after picture 1)</div><div style="background:#fff;border:1px solid #e5d9cc;border-radius:8px;padding:12px;font:14px/1.5 Arial,sans-serif">${esc(inside)}</div>` : ""}</div>` : "";
  const rows = answers.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#6f6f6f;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;font-weight:600">${esc(v)}</td></tr>`).join("");
  const table = `<table style="font:15px Arial,sans-serif;border-collapse:collapse">${rows}</table>`;
  const needed = (answers.find(([k]) => k === "Needed by" || k === "Date") || [, ""])[1];
  const rb = b.brand === "rosebud", W = rb ? "flower" : "cake";
  const sender = rb ? from.replace(/^[^<]*</, "Rosebud Studio Florist <") : from;
  const sig = rb ? "Rosebud Studio Florist<br>2315 John F. Kennedy Blvd, Jersey City, NJ" : "${sig}";
  const allergy = (answers.find(([k]) => k === "Allergies") || [, ""])[1];
  const alert = allergy && allergy !== "None" ? `<p style="background:#FDECEC;color:#A12020;padding:10px 14px;border-radius:8px;font-weight:600">Allergies: ${esc(allergy)}</p>` : "";
  const existing = b.kind === "existing";
  const orderId = String(b.orderId || "").slice(0, 20);
  if (existing) {
    const head = orderId ? `Photos for order ${esc(orderId)}` : "Photos for an order we couldn't find";
    const msg = orderId ? "The customer added photos to an order you already took. Add them to the ticket." : `${esc(name)} couldn't find their order. Match these photos to it, or call them back.`;
    const fix = answers.find(([k]) => k === "Customer says to fix");
    try {
      await sendMail(key, {
        from: sender, to: to.split(",").map(s => s.trim()), reply_to: /example\.com$/.test(email) ? undefined : email,
        subject: `${fix ? "Fix needed + photos" : "Photos added"}: ${orderId ? orderId + ", " : ""}${name}${needed ? ", " + needed : ""}`,
        html: `<div style="font:15px Arial,sans-serif;color:#222"><h2 style="font-weight:600;margin-bottom:4px">${head}</h2><p style="margin-top:0;color:#C87941;font-weight:600">${msg}${fix ? " The customer also asked for a change, see below." : ""}</p>${table}<p style="color:#6f6f6f">${photos.length} photo${photos.length === 1 ? "" : "s"} attached.</p></div>`,
        attachments: photos,
      });
      return res.status(200).json({ ok: true });
    } catch (e) { console.error(e); return res.status(502).json({ error: "Email failed" }); }
  }

  try {
    await sendMail(key, {
      from: sender, to: to.split(",").map(s => s.trim()), reply_to: email,
      subject: `${paid ? `Paid ${W} order` : `${rb ? "Flower" : "Cake"} request: needs a price`}: ${name}${needed ? ", " + needed : ""}`,
      html: `<div style="font:15px Arial,sans-serif;color:#222"><h2 style="font-weight:600;margin-bottom:4px">${paid ? `New paid ${W} order` : `New ${W} request`}</h2><p style="margin-top:0;color:#C87941;font-weight:600">${paid ? `Paid online. Add it to the schedule.` : `Needs a price. Reply to ${esc(name.split(" ")[0])} with the price and a payment link.`}</p>${alert}${table}${gpt}<p style="color:#6f6f6f">${files.length ? `${files.length} image${files.length > 1 ? "s" : ""} attached${render ? ", including the AI preview" : ""}${diagram ? " and the layer diagram" : ""}.` : "No photos attached."} Reply to this email to answer ${esc(name)} directly.</p></div>`,
      attachments: files,
    });
    // The customer copy is best effort: the bakery already has the request.
    await sendMail(key, {
      from: sender, to: [email], reply_to: to.split(",")[0].trim(),
      subject: paid ? (rb ? "Your flowers are booked!" : "Your cake is booked!") : `We got your ${W} request`,
      html: `<div style="font:15px Arial,sans-serif;color:#222"><p>Hi ${esc(name.split(" ")[0])},</p><p>${paid ? `Thanks for your order! Your ${rb ? "flowers are" : "cake is"} booked${needed ? " for " + esc(needed) : ""}. Here are your order details:` : `Thanks for your ${rb ? "flower" : "custom cake"} request. ${rb ? "Our florists" : "Our bakers"} will review it and email you your price soon. Here's what you sent:`}</p>${table}<p>Questions? Just reply to this email.</p><p>${sig}</p></div>`,
      attachments: [render, diagram].filter(Boolean),
    }).catch(e => console.error("Customer copy not sent:", e.message));
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: "Email failed" });
  }
};
