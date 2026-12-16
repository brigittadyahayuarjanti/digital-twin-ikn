// api/tomtomTile.js — OPSIONAL proxy Vercel untuk tile lalu lintas TomTom (menyembunyikan key, dan di-cache 60 detik).
// Di Vercel: Environment Variables -> TOMTOM_KEY. Lalu di config.js isi: tileProxy: "/api/tomtomTile"
module.exports = async (req, res) => {
  const { z, x, y } = req.query;
  if (![z, x, y].every((v) => /^\d+$/.test(String(v)))) { res.status(400).end("parameter z/x/y harus angka"); return; }
  try {
    const r = await fetch(`https://api.tomtom.com/traffic/map/4/tile/flow/relative/${z}/${x}/${y}.png?key=${process.env.TOMTOM_KEY}`);
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, s-maxage=60");
    res.status(r.status).send(buf);
  } catch (e) { res.status(502).end("TomTom tidak terjangkau"); }
};
