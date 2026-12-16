// jendela.js — lampu rumah menyala saat malam (1 lampu per bangunan kecil, beberapa untuk bangunan besar; menyala bertahap saat senja)
// Warna titik sengaja amber murni (r=1, b<0.1): shader malam di app.js melewatkan piksel semacam ini dari penggelapan.
window.addEventListener("dt-siap", () => {
  const { scene, daftar } = window.DT, $ = (id) => document.getElementById(id), jt = Cesium.JulianDate.now();
  const koleksi = scene.primitives.add(new Cesium.PointPrimitiveCollection());
  const WARNA = [new Cesium.Color(1, 0.85, 0.08, 1), new Cesium.Color(1, 0.72, 0.0, 1), new Cesium.Color(1, 0.93, 0.05, 1)];
  const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const titik = []; // { p, ambang }

  daftar.forEach((d, bi) => {
    try {
      const pg = d.ent.polygon, rnd = mulberry(bi * 7919 + 13);
      const pos = pg.hierarchy.getValue(jt).positions;
      const dasar = pg.height.getValue(jt), tinggi = pg.extrudedHeight.getValue(jt) - dasar;
      if (!(tinggi >= 3) || pos.length < 3) return;
      const cg = pos.map((p) => Cesium.Cartographic.fromCartesian(p));
      const lon = cg.reduce((s, c) => s + c.longitude, 0) / cg.length, lat = cg.reduce((s, c) => s + c.latitude, 0) / cg.length;
      const tf = Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartesian3.fromRadians(lon, lat, dasar));
      const inv = Cesium.Matrix4.inverse(tf, new Cesium.Matrix4());
      const xy = pos.map((p) => { const q = Cesium.Matrix4.multiplyByPoint(inv, p, new Cesium.Cartesian3()); return [q.x, q.y]; });
      const luas2 = xy.reduce((s, a, i) => { const b = xy[(i + 1) % xy.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
      const ccw = luas2 > 0;
      // sisi dinding, diurutkan dari yang terpanjang; gedung kecil = 1 lampu, gedung besar = beberapa
      const sisi = xy.map((a, i) => { const b = xy[(i + 1) % xy.length]; return { a, dx: b[0] - a[0], dy: b[1] - a[1], L: Math.hypot(b[0] - a[0], b[1] - a[1]) }; })
        .filter((e) => e.L >= 2.5).sort((p, q) => q.L - p.L);
      if (!sisi.length) return;
      const keliling = sisi.reduce((s, e) => s + e.L, 0);
      const jumlah = Math.min(sisi.length, Math.max(1, Math.round(keliling / 45)));
      for (let k = 0; k < jumlah; k++) {
        const e = sisi[k], t = 0.3 + 0.4 * rnd();
        const nx = (ccw ? e.dy : -e.dy) / e.L, ny = (ccw ? -e.dx : e.dx) / e.L;
        const z = Math.max(1.8, Math.min(tinggi - 1, tinggi * (0.55 + 0.25 * rnd())));
        const c = Cesium.Matrix4.multiplyByPoint(tf, new Cesium.Cartesian3(e.a[0] + e.dx * t + nx * 0.8, e.a[1] + e.dy * t + ny * 0.8, z), new Cesium.Cartesian3());
        const ambang = 0.3 + 0.7 * rnd();
        const skala = new Cesium.NearFarScalar(40, 1.8, 1500, 0.55);
        const halo = koleksi.add({ position: c, color: new Cesium.Color(1, 0.8, 0.2, 0.3), pixelSize: 20, id: d.ent, show: false, scaleByDistance: skala });
        const inti = koleksi.add({ position: c, color: WARNA[Math.floor(rnd() * WARNA.length)], pixelSize: 8, id: d.ent, show: false, scaleByDistance: skala });
        titik.push({ p: inti, ambang }, { p: halo, ambang });
      }
    } catch (e) { console.warn("Lampu dilewati:", d.nama, e); }
  });

  const box = document.createElement("label");
  box.innerHTML = '<input type="checkbox" id="chkJendela" checked> <span>Lampu rumah menyala (malam)</span>';
  const jam = $("jamSun").closest(".row"); jam.parentNode.insertBefore(box, jam);
  const cbGedung = document.querySelector('[data-layer="bangunan"]');
  let gelap = 0;
  function perbarui() {
    const aktif = $("chkJendela").checked && (!cbGedung || cbGedung.checked);
    koleksi.show = aktif;
    if (!aktif) return;
    titik.forEach((x) => { x.p.show = gelap >= x.ambang; });
  }
  window.addEventListener("dt-waktu", (e) => { gelap = 1 - e.detail.f; perbarui(); });
  $("chkJendela").addEventListener("change", perbarui);
  if (cbGedung) cbGedung.addEventListener("change", perbarui);
  if (window.dtWaktu) gelap = 1 - window.dtWaktu.f;
  perbarui();
  console.log("Lampu malam:", titik.length, "titik");
});
