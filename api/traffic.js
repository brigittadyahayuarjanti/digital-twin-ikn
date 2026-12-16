// api/traffic.js — OPSIONAL proxy Vercel supaya API key TomTom tidak terlihat di browser.
// Di Vercel: Settings -> Environment Variables -> tambahkan TOMTOM_KEY.
// Lalu di config.js isi: trafficProxy: "/api/traffic"
module.exports = async (req, res) => {
  const { lat, lon } = req.query;
  if (!lat || !lon) {
    res.status(400).json({ error: "lat dan lon wajib diisi" });
    return;
  }
  const url =
    "https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/16/json" +
    `?point=${encodeURIComponent(lat)},${encodeURIComponent(lon)}&key=${process.env.TOMTOM_KEY}`;
  const r = await fetch(url);
  const data = await r.json();
  res.status(r.status).json(data);
};
