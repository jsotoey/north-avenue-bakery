// Creates an AI preview image of the requested cake.
// Needs the Vercel environment variable OPENAI_API_KEY.
// Optional: IMAGE_MODEL (defaults to gpt-image-2), IMAGE_QUALITY (low | medium | high, default medium).
// Until the key is set, it answers 503 and the page shows the customer's photo or a sketch instead.

const hits = new Map();

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(503).json({ error: "AI preview is not switched on yet" });

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0] || "x";
  const now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (recent.length >= 4) return res.status(429).json({ error: "Preview limit reached, try again later" });
  hits.set(ip, [...recent, now]);

  const { prompt, photo } = req.body || {};
  if (!prompt || String(prompt).length > 2000) return res.status(400).json({ error: "Bad prompt" });
  const model = process.env.IMAGE_MODEL || "gpt-image-2";
  const quality = process.env.IMAGE_QUALITY || "medium";

  try {
    let r;
    const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(photo || "");
    if (m) {
      const form = new FormData();
      form.append("model", model);
      form.append("prompt", String(prompt));
      form.append("size", "1024x1024");
      form.append("quality", quality);
      form.append("output_format", "jpeg");
      form.append("image[]", new Blob([Buffer.from(m[2], "base64")], { type: `image/${m[1]}` }), `reference.${m[1] === "jpeg" ? "jpg" : m[1]}`);
      r = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
    } else {
      r = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, prompt: String(prompt), size: "1024x1024", quality, output_format: "jpeg" }),
      });
    }
    if (!r.ok) throw new Error(`OpenAI ${r.status}: ${await r.text()}`);
    const j = await r.json();
    const b64 = j.data && j.data[0] && j.data[0].b64_json;
    if (!b64) throw new Error("No image returned");
    return res.status(200).json({ image: `data:image/jpeg;base64,${b64}` });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: "Preview failed" });
  }
};
