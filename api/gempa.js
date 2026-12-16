// api/gempa.js — OPSIONAL proxy Vercel kalau browser memblokir panggilan langsung ke BMKG (CORS).
// Lalu di config.js isi: gempaProxy: "/api/gempa"
module.exports = async (req, res) => {
  try {
    const r = await fetch("https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json");
    const data = await r.json();
    res.setHeader("Cache-Control", "s-maxage=60");
    res.status(r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: "BMKG tidak terjangkau" });
  }
};
