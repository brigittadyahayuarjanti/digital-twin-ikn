// atap.js — hitung bentuk atap (LOD2 prosedural) dari footprint. Fungsi murni, tanpa Cesium.
// pts: [{x,y}] dalam meter (koordinat lokal). Mengembalikan null kalau bentuknya bukan (hampir) persegi panjang.
(function (root) {
  function luas(pts) {
    let s = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a.x * b.y - b.x * a.y; }
    return Math.abs(s) / 2;
  }
  function hitungAtap(pts, opsi) {
    opsi = opsi || {};
    const kemiringan = (opsi.kemiringan || 28) * Math.PI / 180;
    const minPersegi = opsi.minPersegi || 0.78;
    const lebihan = opsi.lebihan == null ? 0.3 : opsi.lebihan;
    if (!pts || pts.length < 3) return null;
    // 1) cari persegi panjang pembungkus terkecil (putar 0..89 derajat)
    let best = null;
    for (let d = 0; d < 90; d += 1) {
      const t = d * Math.PI / 180, ux = Math.cos(t), uy = Math.sin(t), vx = -uy, vy = ux;
      let mnU = 1e18, mxU = -1e18, mnV = 1e18, mxV = -1e18;
      for (const p of pts) {
        const pu = p.x * ux + p.y * uy, pv = p.x * vx + p.y * vy;
        if (pu < mnU) mnU = pu; if (pu > mxU) mxU = pu; if (pv < mnV) mnV = pv; if (pv > mxV) mxV = pv;
      }
      const a = (mxU - mnU) * (mxV - mnV);
      if (!best || a < best.a) best = { a, ux, uy, vx, vy, mnU, mxU, mnV, mxV };
    }
    let { ux, uy, vx, vy, mnU, mxU, mnV, mxV } = best;
    let eU = mxU - mnU, eV = mxV - mnV;
    if (eV > eU) { // pastikan u = sisi panjang
      const t1 = [ux, uy], t2 = [vx, vy];
      ux = t2[0]; uy = t2[1]; vx = -t1[0]; vy = -t1[1];
      const nmnU = mnV, nmxU = mxV, nmnV = -mxU, nmxV = -mnU;
      mnU = nmnU; mxU = nmxU; mnV = nmnV; mxV = nmxV;
      const tmp = eU; eU = eV; eV = tmp;
    }
    const rasio = luas(pts) / (eU * eV);
    if (rasio < minPersegi) return null;
    if (eV < 3) return null; // terlalu kecil
    const a = eU / 2 + lebihan, b = eV / 2 + lebihan;
    const cu = (mnU + mxU) / 2, cv = (mnV + mxV) / 2;
    const cx = ux * cu + vx * cv, cy = uy * cu + vy * cv;
    const P = (su, sv, z) => [cx + ux * su * a + vx * sv * b, cy + uy * su * a + vy * sv * b, z];
    const tipe = opsi.tipe || (eU / eV >= 1.3 ? "pelana" : "limas");
    const tris = [];
    if (tipe === "pelana") {
      const h = b * Math.tan(kemiringan);
      const A = P(1, 1, 0), B = P(-1, 1, 0), C = P(-1, -1, 0), D = P(1, -1, 0);
      const R1 = P(1, 0, h), R2 = P(-1, 0, h);
      tris.push({ p: [A, B, R2], w: 0 }, { p: [A, R2, R1], w: 0 });
      tris.push({ p: [C, D, R1], w: 1 }, { p: [C, R1, R2], w: 1 });
      tris.push({ p: [D, A, R1], w: 2 }, { p: [B, C, R2], w: 2 });
      return { tipe, tinggiAtap: h, rasio, tris };
    }
    const h = Math.min(a, b) * Math.tan(kemiringan);
    const A = P(1, 1, 0), B = P(-1, 1, 0), C = P(-1, -1, 0), D = P(1, -1, 0), T = P(0, 0, h);
    tris.push({ p: [A, B, T], w: 0 }, { p: [B, C, T], w: 1 }, { p: [C, D, T], w: 0 }, { p: [D, A, T], w: 1 });
    return { tipe: "limas", tinggiAtap: h, rasio, tris };
  }
  root.hitungAtap = hitungAtap;
  if (typeof module !== "undefined") module.exports = { hitungAtap, luas };
})(typeof window !== "undefined" ? window : globalThis);
