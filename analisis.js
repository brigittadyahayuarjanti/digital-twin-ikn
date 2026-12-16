// analisis.js — tab "Analisis": mode warna bangunan (tinggi / jam sinar matahari / banjir), profil elevasi, ukur luas & beda tinggi,
// cuaca + jam otomatis, bandingkan layer (geser), foto peta. Dimuat SETELAH fitur.js. Kalau file ini error, aplikasi utama tetap jalan.
(function (root) {
  "use strict";

  // ---------- fungsi murni (bisa diuji tanpa browser) ----------
  // Vektor arah matahari (E, N, Up) di lokasi lat/lon pada waktu tgl (Date).
  function vektorMatahari(tgl, latDeg, lonDeg) {
    const rad = Math.PI / 180;
    const N = Math.floor((tgl - Date.UTC(tgl.getUTCFullYear(), 0, 0)) / 864e5);
    const B = 2 * Math.PI * (N - 81) / 364;
    const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B); // menit
    const dek = 23.45 * rad * Math.sin(2 * Math.PI * (284 + N) / 365);
    const utcJam = tgl.getUTCHours() + tgl.getUTCMinutes() / 60;
    const H = 15 * rad * (utcJam + lonDeg / 15 + eot / 60 - 12), lat = latDeg * rad;
    return {
      x: -Math.cos(dek) * Math.sin(H),
      y: Math.sin(dek) * Math.cos(lat) - Math.cos(dek) * Math.cos(H) * Math.sin(lat),
      z: Math.sin(lat) * Math.sin(dek) + Math.cos(lat) * Math.cos(dek) * Math.cos(H)
    };
  }
  function dalamPoligon(x, y, xy) {
    let d = false;
    for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
      const a = xy[i], b = xy[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) d = !d;
    }
    return d;
  }
  // B: [{xy:[[m,m]..], bbox:[mnx,mny,mxx,mxy], base, top, cx, cy}]; arah: [{x,y,z}] (tiap sampel = jamPerSampel jam).
  // Hasil: jam sinar langsung di titik atap tiap bangunan, dengan bangunan lain sebagai penghalang (terrain belum dihitung).
  function jamSinar(B, arah, jamPerSampel, langkah, rMaks) {
    langkah = langkah || 5; rMaks = rMaks || 700;
    const topMax = Math.max.apply(null, B.map((b) => b.top));
    return B.map((bi, i) => {
      const zt = bi.top + 0.3; let n = 0;
      for (const v of arah) {
        if (v.z <= 0.05) continue; // matahari < ±3° di atas horizon tidak dihitung
        const hs = Math.hypot(v.x, v.y);
        if (hs < 1e-6) { n++; continue; }
        const rM = Math.min(rMaks, Math.max(0, (topMax - zt)) * hs / v.z);
        let tertutup = false;
        for (let r = langkah; r <= rM && !tertutup; r += langkah) {
          const px = bi.cx + r * v.x / hs, py = bi.cy + r * v.y / hs, pz = zt + r * v.z / hs;
          for (let j = 0; j < B.length; j++) {
            if (j === i) continue;
            const b = B[j], k = b.bbox;
            if (px < k[0] || px > k[2] || py < k[1] || py > k[3] || pz > b.top || pz < b.base) continue;
            if (dalamPoligon(px, py, b.xy)) { tertutup = true; break; }
          }
        }
        if (!tertutup) n++;
      }
      return n * jamPerSampel;
    });
  }
  function luasPoligon(xy) { let s = 0; for (let i = 0; i < xy.length; i++) { const a = xy[i], b = xy[(i + 1) % xy.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
  function keliling(xy, tutup) { let d = 0; const n = xy.length; for (let i = 0; i < (tutup ? n : n - 1); i++) { const a = xy[i], b = xy[(i + 1) % n]; d += Math.hypot(b[0] - a[0], b[1] - a[1]); } return d; }
  // h: tinggi tiap sampel berjarak sama sepanjang L meter
  function statProfil(h, L) {
    const M = h.length - 1, dx = L / M; let mn = Infinity, mx = -Infinity, miringMaks = 0;
    h.forEach((v) => { if (v < mn) mn = v; if (v > mx) mx = v; });
    for (let i = 0; i + 3 <= M; i++) miringMaks = Math.max(miringMaks, Math.abs(h[i + 3] - h[i]) / (3 * dx) * 100);
    return { min: mn, max: mx, beda: h[M] - h[0], miringRata: (h[M] - h[0]) / L * 100, miringMaks };
  }
  root.AnalisisUtil = { vektorMatahari, dalamPoligon, jamSinar, luasPoligon, keliling, statProfil };
  if (typeof module !== "undefined") module.exports = root.AnalisisUtil;
  if (typeof window === "undefined") return;

  // ---------- bagian browser ----------
  window.addEventListener("dt-siap", () => { try { mulai(window.DT); } catch (e) { console.error("analisis.js gagal:", e); } });

  function mulai(DT) {
    const { viewer, scene, CFG, daftar } = DT, globe = scene.globe, $ = (id) => document.getElementById(id), jt = Cesium.JulianDate.now();
    const C = (s) => Cesium.Color.fromCssColorString(s), rad = Math.PI / 180;
    const lat0 = CFG.center.lat, lon0 = CFG.center.lon, mLat = 110574, mLon = 111320 * Math.cos(lat0 * rad);
    const keXY = (lonD, latD) => [(lonD - lon0) * mLon, (latD - lat0) * mLat];
    const derajat = Cesium.Math.toDegrees;
    const angka = (v, d) => v.toLocaleString("id-ID", { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: d == null ? 0 : d });
    const esc = (s) => String(s).replace(/</g, "&lt;");

    // ---------- data bangunan ----------
    const B = daftar.map((d) => {
      const pg = d.ent.polygon, pos = pg.hierarchy.getValue(jt).positions;
      const cg = pos.map((p) => Cesium.Cartographic.fromCartesian(p));
      const xy = cg.map((c) => keXY(derajat(c.longitude), derajat(c.latitude)));
      const dasar = pg.height.getValue(jt), atas = pg.extrudedHeight.getValue(jt);
      const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
      return {
        ent: d.ent, nama: d.nama, cg, xy, base: dasar, top: atas, tinggi: atas - dasar, asli: pg.material,
        bbox: [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)],
        cx: xs.reduce((s, v) => s + v, 0) / xs.length, cy: ys.reduce((s, v) => s + v, 0) / ys.length, hv: null, jam: null
      };
    });

    // ---------- UI: tab "Analisis" di panel kanan ----------
    const kanan = $("panelKanan"), foot = kanan.querySelector(".foot"), tab = $("tab");
    const kartu = (html) => { const c = document.createElement("div"); c.className = "card"; c.dataset.tab = 4; c.hidden = true; c.innerHTML = html; kanan.insertBefore(c, foot); return c; };
    const kartuAnalisis = [
      kartu('<div class="card-h"><span>Analisis bangunan</span><small>peta warna</small></div>' +
        '<div class="btns"><button class="chip" data-mode="tinggi">Tinggi</button><button class="chip" data-mode="sinar">Sinar matahari</button><button class="chip" data-mode="banjir">Banjir</button></div>' +
        '<div id="aKet" class="muted">Pilih salah satu untuk mewarnai bangunan.</div>' +
        '<div id="aBanjir" hidden><div class="row"><span>Muka air</span><input type="range" id="aLv" min="0" max="15" step="0.5" value="0"><b id="aLvT">+0 m</b></div>' +
        '<div class="btns" style="margin-top:8px"><button class="chip" id="aNaik">Naik otomatis</button></div></div>' +
        '<div id="aHasil" class="muted" style="line-height:1.5"></div>'),
      kartu('<div class="card-h"><span>Profil &amp; ukur</span><small>terrain</small></div>' +
        '<div class="btns"><button class="chip" data-alat="profil">Profil elevasi</button><button class="chip" data-alat="luas">Luas</button><button class="chip" data-alat="beda">Beda tinggi</button><button class="chip" id="aHapus">Hapus</button></div>' +
        '<div id="aPetunjuk" class="muted"></div>' +
        '<svg id="aChart" viewBox="0 0 250 100" style="width:100%;height:100px;display:none;margin-top:6px;cursor:crosshair"></svg>' +
        '<div id="aUkur" class="muted" style="line-height:1.5"></div>'),
      kartu('<div class="card-h"><span>Lainnya</span><small>fitur tambahan</small></div>' +
        '<label><input type="checkbox" id="aAuto"> <span>Cuaca &amp; jam otomatis (real-time)</span></label>' +
        '<div id="aAutoInfo" class="muted"></div>' +
        '<label><input type="checkbox" id="aBanding"> <span>Bandingkan ortho ↔ peta dasar</span></label>' +
        '<div class="btns" style="margin-top:8px"><button class="chip" id="bFoto">Foto peta (PNG)</button></div>' +
        '<div class="muted">Centang "Bayangan" di panel kiri untuk melihat bayangan gedung sesuai jam.</div>')
    ];
    tab.insertAdjacentHTML("beforeend", '<button data-i="4">Analisis</button>');
    tab.style.gridTemplateColumns = "repeat(5,auto)";
    tab.addEventListener("click", (e) => { if (e.target.dataset && e.target.dataset.i !== undefined) kartuAnalisis.forEach((c) => { c.hidden = e.target.dataset.i != 4; }); });

    // bayangan gedung: entity polygon harus ikut jadi pembayang
    $("chkShadow").addEventListener("change", (e) => {
      const m = e.target.checked ? Cesium.ShadowMode.ENABLED : Cesium.ShadowMode.DISABLED;
      B.forEach((b) => { b.ent.polygon.shadows = m; });
      if (viewer.shadowMap) { viewer.shadowMap.softShadows = true; viewer.shadowMap.darkness = 0.5; }
    });

    // ---------- elevasi terrain (diambil sekali, saat pertama dipakai) ----------
    let medan = null, medanJanji = null;
    function siapMedan() {
      if (medan) return Promise.resolve(medan);
      if (medanJanji) return medanJanji;
      medanJanji = (async () => {
        let w = 1e9, e = -1e9, s = 1e9, n = -1e9;
        B.forEach((b) => b.cg.forEach((c) => { w = Math.min(w, derajat(c.longitude)); e = Math.max(e, derajat(c.longitude)); s = Math.min(s, derajat(c.latitude)); n = Math.max(n, derajat(c.latitude)); }));
        const pad = 0.0065; w -= pad; e += pad; s -= pad; n += pad;
        const N = 40, dlon = (e - w) / N, dlat = (n - s) / N, pts = [];
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pts.push(Cesium.Cartographic.fromDegrees(w + (i + 0.5) * dlon, s + (j + 0.5) * dlat));
        const nGrid = pts.length;
        B.forEach((b) => b.cg.forEach((c) => pts.push(new Cesium.Cartographic(c.longitude, c.latitude))));
        const hasil = await Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, pts);
        const g = hasil.slice(0, nGrid).map((c) => c.height);
        let k = nGrid; B.forEach((b) => { b.hv = b.cg.map(() => hasil[k++].height).map((h) => (isFinite(h) ? h : b.base)); });
        const semua = g.filter((h) => isFinite(h)).concat(B.reduce((a, b) => a.concat(b.hv), []));
        medan = { w, e, s, n, N, g, zMin: Math.min.apply(null, semua), zMax: Math.max.apply(null, semua), luasSel: (dlon * mLon) * (dlat * mLat) };
        return medan;
      })();
      medanJanji.catch(() => { medanJanji = null; });
      return medanJanji;
    }

    // ---------- mode warna ----------
    let mode = null, atapAwal = null, tokenMode = 0;
    const ket = (t) => { $("aKet").textContent = t; };
    const hasil = (h) => { $("aHasil").innerHTML = h; };
    const lerp = (a, b, t) => Cesium.Color.lerp(a, b, t, new Cesium.Color());
    function ramp(t, stops) { t = Math.min(1, Math.max(0, t)); const k = (stops.length - 1) * t, i = Math.min(stops.length - 2, Math.floor(k)); return lerp(stops[i], stops[i + 1], k - i); }
    function warnai(fn) { B.forEach((b) => { const c = fn(b); b.ent.polygon.material = c ? c.withAlpha(0.95) : b.asli; }); }
    function sembunyikanAtap(ya) {
      const cb = document.querySelector('[data-layer="atap"]'); if (!cb) return;
      if (ya) { if (atapAwal === null) { atapAwal = cb.checked; cb.checked = false; cb.dispatchEvent(new Event("change", { bubbles: true })); } }
      else if (atapAwal !== null) { cb.checked = atapAwal; cb.dispatchEvent(new Event("change", { bubbles: true })); atapAwal = null; }
    }
    function legenda(a, b, kiri, kanan) {
      return `<div style="height:10px;border-radius:3px;margin-top:6px;background:linear-gradient(90deg,${a.map((c) => c.toCssColorString()).join(",")})"></div><div class="bar-l"><span>${kiri}</span><span>${kanan}</span></div>`;
    }
    function tautan(daftarB, f) {
      return daftarB.map((b, i) => `<div><a href="#" data-b="${B.indexOf(b)}">${esc(b.nama)}</a>: ${f(b)}</div>`).join("");
    }
    function pasangTautan() {
      $("aHasil").querySelectorAll("a[data-b]").forEach((a) => { a.onclick = (e) => { e.preventDefault(); const b = B[a.dataset.b]; viewer.selectedEntity = b.ent; viewer.flyTo(b.ent); }; });
    }
    async function pilihMode(m) {
      const baru = mode === m ? null : m, token = ++tokenMode;
      air.show = false; stopNaik();
      $("aBanjir").hidden = true; hasil(""); ket("");
      mode = baru;
      document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("on", b.dataset.mode === baru));
      if (!baru) { warnai(() => null); sembunyikanAtap(false); return; }
      sembunyikanAtap(true);
      try {
        if (baru === "tinggi") modeTinggi();
        else if (baru === "sinar") await modeSinar(token);
        else await modeBanjir(token);
      } catch (err) { console.error(err); if (token === tokenMode) { ket("Gagal: " + (err.message || err)); } }
    }
    document.querySelectorAll("[data-mode]").forEach((b) => { b.onclick = () => pilihMode(b.dataset.mode); });

    // --- tinggi ---
    function modeTinggi() {
      const hs = B.map((b) => b.tinggi), mn = Math.min.apply(null, hs), mx = Math.max.apply(null, hs);
      const stops = [C("#22c55e"), C("#facc15"), C("#dc2626")];
      warnai((b) => ramp((b.tinggi - mn) / ((mx - mn) || 1), stops));
      ket("Warna menurut tinggi bangunan.");
      const urut = [...B].sort((a, b) => b.tinggi - a.tinggi).slice(0, 5);
      hasil(legenda(stops, null, angka(mn, 1) + " m", angka(mx, 1) + " m") + "<br>Tertinggi:" + tautan(urut, (b) => angka(b.tinggi, 1) + " m")); pasangTautan();
    }

    // --- jam sinar matahari ---
    async function modeSinar(token) {
      ket("Menghitung sinar matahari seharian…");
      await new Promise((r) => setTimeout(r, 30));
      const n = new Date(), tgl0 = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
      const arah = [], langkahJam = 0.25; let terbit = null, terbenam = null;
      for (let h = 4.5; h <= 19.5; h += langkahJam) {
        const v = vektorMatahari(new Date(tgl0 + (h - 8) * 3600e3), lat0, lon0);
        if (v.z > 0) { if (terbit === null) terbit = h; terbenam = h; }
        arah.push(v);
      }
      const jam = jamSinar(B, arah, langkahJam);
      if (token !== tokenMode) return;
      B.forEach((b, i) => { b.jam = jam[i]; tulisDeskripsi(b); });
      const mn = Math.min.apply(null, jam), mx = Math.max.apply(null, jam);
      const stops = [C("#2563eb"), C("#22d3ee"), C("#facc15"), C("#f97316")];
      warnai((b) => ramp((b.jam - mn) / ((mx - mn) || 1), stops));
      const fj = (h) => String(Math.floor(h)).padStart(2, "0") + ":" + String(Math.round((h % 1) * 60)).padStart(2, "0");
      ket(`Jam sinar langsung di atap, hari ini. Matahari di atas horizon ± ${fj(terbit)}–${fj(terbenam)} WITA.`);
      const teduh = [...B].sort((a, b) => a.jam - b.jam).slice(0, 5);
      hasil(legenda(stops, null, angka(mn, 1) + " jam", angka(mx, 1) + " jam") +
        "<br>Paling teduh:" + tautan(teduh, (b) => angka(b.jam, 1) + " jam") +
        '<br><small>Halangan = bangunan lain. Bukit/pohon belum dihitung, awan diabaikan.</small>'); pasangTautan();
    }
    function tulisDeskripsi(b) {
      let d = b.ent.description; d = d && d.getValue ? d.getValue(jt) : String(d || "");
      d = d.replace(/<tr><th>Sinar matahari[\s\S]*?<\/tr>/, "").replace("</tbody>", `<tr><th>Sinar matahari (atap)</th><td>${angka(b.jam, 1)} jam/hari</td></tr></tbody>`);
      b.ent.description = d;
    }

    // --- banjir (model genangan sederhana / bathtub) ---
    let medanBanjir = null, naik = null;
    const air = viewer.entities.add({ show: false, rectangle: { coordinates: Cesium.Rectangle.fromDegrees(116, -1, 117, 0), height: 0,
      material: new Cesium.ColorMaterialProperty(new Cesium.CallbackProperty(() => C("#2e86de").withAlpha(0.55 + 0.05 * Math.sin(Date.now() / 600)), false)) } });
    function stopNaik() { if (naik) { clearInterval(naik); naik = null; } $("aNaik").classList.remove("on"); $("aNaik").textContent = "Naik otomatis"; }
    async function modeBanjir(token) {
      ket("Memuat elevasi terrain…");
      const m = await siapMedan(); if (token !== tokenMode) return;
      medanBanjir = m;
      air.rectangle.coordinates = Cesium.Rectangle.fromDegrees(m.w, m.s, m.e, m.n);
      const lv = $("aLv"); lv.max = Math.min(20, Math.ceil(m.zMax - m.zMin)); lv.value = Math.min(Number(lv.value), Number(lv.max));
      $("aBanjir").hidden = false; air.show = true; ket("Model genangan sederhana (bathtub).");
      hitungBanjir();
    }
    function hitungBanjir() {
      const m = medanBanjir; if (!m) return;
      const rel = Number($("aLv").value), lv = m.zMin + rel;
      $("aLvT").textContent = "+" + angka(rel, 1) + " m";
      air.rectangle.height = lv;
      const sel = m.g.filter((h) => h < lv).length, ha = sel * m.luasSel / 1e4;
      let penuh = 0, sebagian = 0, dmax = 0; const kena = [];
      warnai((b) => {
        const hv = b.hv || [b.base], mn = Math.min.apply(null, hv), mx = Math.max.apply(null, hv);
        if (mn >= lv) return null;
        const dalam = lv - mn; if (dalam > dmax) dmax = dalam; kena.push({ b, dalam });
        if (mx < lv) { penuh++; return C("#dc2626"); }
        sebagian++; return C("#fb923c");
      });
      kena.sort((a, b) => b.dalam - a.dalam);
      hasil(`Elevasi muka air: <b>${angka(lv, 1)} m</b> (+${angka(rel, 1)} m dari titik terendah ${angka(m.zMin, 1)} m).<br>` +
        `<b>${kena.length}</b> dari ${B.length} bangunan terdampak: ${penuh} tergenang penuh (merah), ${sebagian} sebagian (oranye).<br>` +
        `Kedalaman maks di bangunan: ${angka(dmax, 1)} m. Luas genangan ± ${angka(ha, 1)} ha.` +
        (kena.length ? "<br><br>Terdalam:" + tautan(kena.slice(0, 5).map((k) => k.b), (b) => angka(lv - Math.min.apply(null, b.hv || [b.base]), 1) + " m") : "") +
        "<br><small>Semua area lebih rendah dari muka air dianggap tergenang (tanpa aliran & kapasitas sungai). Ilustrasi, bukan peta rawan banjir resmi.</small>");
      pasangTautan();
    }
    $("aLv").oninput = hitungBanjir;
    $("aNaik").onclick = () => {
      if (naik) { stopNaik(); return; }
      const lv = $("aLv"); if (Number(lv.value) >= Number(lv.max)) lv.value = 0;
      $("aNaik").classList.add("on"); $("aNaik").textContent = "Berhenti";
      naik = setInterval(() => { lv.value = Number(lv.value) + 0.25; hitungBanjir(); if (Number(lv.value) >= Number(lv.max)) stopNaik(); }, 140);
    };

    // ---------- alat: profil elevasi, luas, beda tinggi ----------
    const dsA = new Cesium.CustomDataSource("analisis"); viewer.dataSources.add(dsA);
    let alat = null, tt = [], bentuk = false, dataProfil = null, hov = null;
    const petunjuk = { profil: "Klik titik-titik jalur di peta, klik kanan untuk selesai.", luas: "Klik titik-titik batas area (min. 3), klik kanan untuk selesai.", beda: "Klik titik bawah, lalu titik atas (mis. tanah lalu atap gedung)." };
    const ukurHasil = (h) => { $("aUkur").innerHTML = h; };
    function ambil(pos, permukaan) {
      let p = null; if (permukaan && scene.pickPositionSupported) p = scene.pickPosition(pos);
      if (!p) p = globe.pick(viewer.camera.getPickRay(pos), scene);
      return p || null;
    }
    function bersihAlat() { dsA.entities.removeAll(); tt = []; bentuk = false; dataProfil = null; hov = null; $("aChart").style.display = "none"; ukurHasil(""); }
    function matiAlat() { alat = null; scene.pickTranslucentDepth = false; document.querySelectorAll("[data-alat]").forEach((b) => b.classList.remove("on")); $("aPetunjuk").textContent = ""; }
    document.querySelectorAll("[data-alat]").forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.alat; if (alat === a) { matiAlat(); return; }
        if ($("btnUkur").classList.contains("on")) $("btnUkur").click(); // alat ukur jarak lama dimatikan
        bersihAlat(); matiAlat(); alat = a; b.classList.add("on"); $("aPetunjuk").textContent = petunjuk[a];
        scene.pickTranslucentDepth = a === "beda";
      };
    });
    $("btnUkur").addEventListener("click", () => { if ($("btnUkur").classList.contains("on")) matiAlat(); });
    $("aHapus").onclick = () => { bersihAlat(); matiAlat(); };

    const titikEnt = (p) => dsA.entities.add({ position: p, point: { pixelSize: 7, color: C("#22d3ee"), outlineColor: Cesium.Color.WHITE, outlineWidth: 1, disableDepthTestDistance: Number.POSITIVE_INFINITY } });
    function buatBentuk() {
      bentuk = true;
      if (alat === "luas") {
        dsA.entities.add({ polygon: { hierarchy: new Cesium.CallbackProperty(() => new Cesium.PolygonHierarchy(tt.length > 2 ? tt.slice() : []), false), material: C("#22d3ee").withAlpha(0.3) } });
        dsA.entities.add({ polyline: { positions: new Cesium.CallbackProperty(() => (tt.length > 2 ? tt.concat([tt[0]]) : tt.slice()), false), width: 3, material: C("#22d3ee"), clampToGround: true } });
      } else if (alat === "profil") {
        dsA.entities.add({ polyline: { positions: new Cesium.CallbackProperty(() => tt.slice(), false), width: 4, material: C("#22d3ee"), clampToGround: true } });
      } else {
        dsA.entities.add({ polyline: { positions: new Cesium.CallbackProperty(() => tt.slice(), false), width: 3, material: Cesium.Color.YELLOW, depthFailMaterial: Cesium.Color.YELLOW } });
      }
    }
    const h = new Cesium.ScreenSpaceEventHandler(scene.canvas);
    h.setInputAction((m) => {
      if (!alat) return;
      const p = ambil(m.position, alat === "beda"); if (!p) return;
      setTimeout(() => { viewer.selectedEntity = undefined; }, 0);
      tt.push(p); titikEnt(p); if (!bentuk) buatBentuk();
      if (alat === "beda" && tt.length === 2) selesai();
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
    h.setInputAction(() => { if (alat && alat !== "beda") selesai(); }, Cesium.ScreenSpaceEventType.RIGHT_CLICK);

    async function selesai() {
      const a = alat, pts = tt.slice(); matiAlat();
      try {
        if (a === "luas") {
          if (pts.length < 3) { ukurHasil("Butuh minimal 3 titik."); return; }
          const xy = pts.map((p) => { const c = Cesium.Cartographic.fromCartesian(p); return keXY(derajat(c.longitude), derajat(c.latitude)); });
          const L = luasPoligon(xy);
          ukurHasil(`Luas (bidang datar): <b>${angka(L, 1)} m²</b> = ${angka(L / 1e4, 3)} ha<br>Keliling: ${angka(keliling(xy, true), 1)} m`);
        } else if (a === "beda") {
          if (pts.length < 2) return;
          const c = pts.map((p) => Cesium.Cartographic.fromCartesian(p)), xy = c.map((q) => keXY(derajat(q.longitude), derajat(q.latitude)));
          const datar = Math.hypot(xy[1][0] - xy[0][0], xy[1][1] - xy[0][1]), dh = c[1].height - c[0].height;
          ukurHasil(`Beda tinggi: <b>${angka(dh, 2)} m</b> (${angka(c[0].height, 1)} → ${angka(c[1].height, 1)} m)<br>Jarak datar ${angka(datar, 1)} m, jarak miring ${angka(Cesium.Cartesian3.distance(pts[0], pts[1]), 1)} m, sudut ${angka(Math.atan2(dh, datar) / rad, 1)}°`);
        } else {
          if (pts.length < 2) { ukurHasil("Butuh minimal 2 titik."); return; }
          ukurHasil("Mengambil elevasi terrain…");
          await profil(pts);
        }
      } catch (err) { console.error(err); ukurHasil("Gagal: " + (err.message || err)); }
    }
    async function profil(pts) {
      const cg = pts.map((p) => Cesium.Cartographic.fromCartesian(p)), xy = cg.map((c) => keXY(derajat(c.longitude), derajat(c.latitude)));
      const seg = []; let L = 0;
      for (let i = 1; i < cg.length; i++) { const d = Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]); seg.push(d); L += d; }
      if (L < 1) { ukurHasil("Jalur terlalu pendek."); return; }
      const M = Math.min(200, Math.max(30, Math.round(L / 3))), titik = [];
      for (let k = 0; k <= M; k++) {
        let s = (L * k) / M, i = 0; while (i < seg.length - 1 && s > seg[i]) { s -= seg[i]; i++; }
        const t = seg[i] ? Math.min(1, s / seg[i]) : 0;
        titik.push(new Cesium.Cartographic(cg[i].longitude + (cg[i + 1].longitude - cg[i].longitude) * t, cg[i].latitude + (cg[i + 1].latitude - cg[i].latitude) * t));
      }
      const res = await Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, titik);
      const hh = res.map((c) => c.height);
      if (hh.some((v) => !isFinite(v))) throw new Error("elevasi tidak tersedia di sebagian jalur");
      dataProfil = { titik: res, h: hh, L, M };
      const st = statProfil(hh, L);
      gambarProfil();
      ukurHasil(`Panjang: <b>${angka(L, 0)} m</b> · beda tinggi ujung: ${angka(st.beda, 1)} m<br>Elevasi ${angka(st.min, 1)}–${angka(st.max, 1)} m<br>` +
        `Kemiringan rata-rata ${angka(st.miringRata, 1)}%, maks lokal ${angka(st.miringMaks, 1)}%<br><span id="aHov" style="color:var(--mut)">Geser kursor di grafik untuk melihat titiknya di peta.</span>`);
    }
    const PL = 30, PR = 6, PT = 8, PB = 14;
    function gambarProfil() {
      const d = dataProfil, svg = $("aChart"); svg.style.display = "block";
      const mn = Math.min.apply(null, d.h), mx = Math.max.apply(null, d.h), pad = (mx - mn) * 0.08 || 1, lo = mn - pad, hi = mx + pad;
      const X = (k) => PL + (k / d.M) * (250 - PL - PR), Y = (v) => PT + (1 - (v - lo) / (hi - lo)) * (100 - PT - PB);
      const garis = d.h.map((v, k) => (k ? "L" : "M") + X(k).toFixed(1) + " " + Y(v).toFixed(1)).join(" ");
      svg.innerHTML = `<path d="${garis} L${X(d.M)} ${100 - PB} L${X(0)} ${100 - PB} Z" fill="rgba(34,211,238,.22)"/><path d="${garis}" fill="none" stroke="#0891b2" stroke-width="1.6"/>` +
        `<line x1="${PL}" y1="${100 - PB}" x2="${250 - PR}" y2="${100 - PB}" stroke="#9ca3af" stroke-width=".6"/>` +
        `<text x="2" y="${Y(mx) + 3}" font-size="8" fill="#6f6450">${angka(mx, 0)}</text><text x="2" y="${Y(mn) + 3}" font-size="8" fill="#6f6450">${angka(mn, 0)}</text>` +
        `<text x="${PL}" y="98" font-size="8" fill="#6f6450">0</text><text x="${250 - PR}" y="98" font-size="8" fill="#6f6450" text-anchor="end">${angka(d.L, 0)} m</text>` +
        `<line id="aGaris" x1="0" y1="${PT}" x2="0" y2="${100 - PB}" stroke="#dc2626" stroke-width=".8" style="display:none"/>`;
    }
    $("aChart").addEventListener("mousemove", (e) => {
      const d = dataProfil; if (!d) return;
      const r = $("aChart").getBoundingClientRect(), vx = ((e.clientX - r.left) / r.width) * 250;
      const k = Math.max(0, Math.min(d.M, Math.round(((vx - PL) / (250 - PL - PR)) * d.M)));
      const g = $("aGaris"); g.setAttribute("x1", PL + (k / d.M) * (250 - PL - PR)); g.setAttribute("x2", PL + (k / d.M) * (250 - PL - PR)); g.style.display = "";
      const c = d.titik[k], pos = Cesium.Cartesian3.fromRadians(c.longitude, c.latitude, c.height);
      if (!hov || !dsA.entities.contains(hov)) hov = dsA.entities.add({ position: pos, point: { pixelSize: 10, color: C("#dc2626"), outlineColor: Cesium.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY } });
      else hov.position = pos;
      const t = $("aHov"); if (t) t.textContent = `Jarak ${angka((d.L * k) / d.M, 0)} m · elevasi ${angka(d.h[k], 1)} m`;
    });

    // ---------- cuaca & jam otomatis ----------
    const kilat = document.createElement("div");
    kilat.style.cssText = "position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:3;transition:opacity .09s";
    document.body.appendChild(kilat);
    let autoT = null, autoT2 = null, petirOn = false;
    function petirLoop() {
      if (!petirOn) return;
      kilat.style.opacity = 0.55; setTimeout(() => { kilat.style.opacity = 0; }, 90);
      setTimeout(() => { if (petirOn) { kilat.style.opacity = 0.35; setTimeout(() => { kilat.style.opacity = 0; }, 70); } }, 220);
      setTimeout(petirLoop, 3500 + Math.random() * 8000);
    }
    function sinkronJam() {
      const n = new Date(), w = (n.getUTCHours() + 8) % 24 + n.getUTCMinutes() / 60, s = $("jamSun");
      s.value = Math.round(w * 2) / 2; s.dispatchEvent(new Event("input"));
    }
    const NAMA_HUJAN = ["tidak hujan", "hujan ringan", "hujan sedang", "hujan lebat"];
    async function ambilCuaca() {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat0}&longitude=${lon0}&current=precipitation,cloud_cover,weather_code&timezone=Asia%2FMakassar`;
      const r = await fetch(u, { cache: "no-store" }); if (!r.ok) throw new Error("Open-Meteo " + r.status);
      const c = (await r.json()).current, kode = c.weather_code, p = c.precipitation || 0;
      let lv = p > 7.6 ? 3 : p > 2.5 ? 2 : p > 0.05 ? 1 : 0;
      lv = Math.max(lv, { 51: 1, 53: 1, 55: 1, 56: 1, 57: 1, 61: 1, 63: 2, 65: 3, 66: 2, 67: 3, 80: 1, 81: 2, 82: 3, 95: 3, 96: 3, 99: 3 }[kode] || 0);
      $("hjn").value = lv; $("hjn").dispatchEvent(new Event("input"));
      const kabut = kode === 45 || kode === 48;
      if (kabut) scene.fog.density = Math.max(scene.fog.density, 0.0012);
      window.dtCuaca = { awan: (c.cloud_cover || 0) / 100 }; if (window.dtRefreshWaktu) window.dtRefreshWaktu();
      const petir = kode >= 95; if (petir && !petirOn) { petirOn = true; petirLoop(); } else if (!petir) petirOn = false;
      $("aAutoInfo").textContent = `${NAMA_HUJAN[lv]}${kabut ? ", berkabut" : ""}${petir ? ", petir" : ""}, awan ${Math.round(c.cloud_cover || 0)}%. Diperbarui ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Makassar" })} WITA.`;
    }
    function jalankanAuto() { sinkronJam(); ambilCuaca().catch((e) => { $("aAutoInfo").textContent = "Gagal memuat cuaca: " + (e.message || e); }); }
    $("aAuto").onchange = (e) => {
      if (e.target.checked) { jalankanAuto(); autoT = setInterval(() => { sinkronJam(); }, 60000); autoT2 = setInterval(() => { ambilCuaca().catch(() => {}); }, 5 * 60000); }
      else { clearInterval(autoT); clearInterval(autoT2); petirOn = false; window.dtCuaca = { awan: 0 }; if (window.dtRefreshWaktu) window.dtRefreshWaktu(); $("hjn").value = 0; $("hjn").dispatchEvent(new Event("input")); $("aAutoInfo").textContent = ""; }
    };

    // ---------- bandingkan layer (geser) ----------
    const gb = document.createElement("div");
    gb.style.cssText = "position:absolute;top:92px;bottom:0;left:50%;width:34px;margin-left:-17px;z-index:4;cursor:ew-resize;display:none;touch-action:none";
    gb.innerHTML = '<div style="position:absolute;left:15px;top:0;bottom:0;width:4px;background:#fff;box-shadow:0 0 4px rgba(0,0,0,.6)"></div>' +
      '<div style="position:absolute;left:3px;top:50%;margin-top:-14px;width:28px;height:28px;border-radius:50%;background:#fff;box-shadow:0 0 5px rgba(0,0,0,.6);text-align:center;line-height:28px;font:700 13px sans-serif;color:#6b4f1d">↔</div>' +
      '<div style="position:absolute;top:10px;right:30px;background:rgba(23,18,11,.75);color:#f1dfb4;font:600 11px sans-serif;padding:3px 7px;border-radius:4px;white-space:nowrap">Orthophoto</div>' +
      '<div style="position:absolute;top:10px;left:30px;background:rgba(23,18,11,.75);color:#f1dfb4;font:600 11px sans-serif;padding:3px 7px;border-radius:4px;white-space:nowrap">Peta dasar</div>';
    document.body.appendChild(gb);
    let bandingAktif = false;
    function terapkanBanding() {
      const o = DT.layers && DT.layers.ortho && DT.layers.ortho.obj, b = DT.ambilBase && DT.ambilBase();
      if (o) o.splitDirection = bandingAktif ? Cesium.SplitDirection.LEFT : Cesium.SplitDirection.NONE;
      if (b) b.splitDirection = bandingAktif ? Cesium.SplitDirection.RIGHT : Cesium.SplitDirection.NONE;
      gb.style.display = bandingAktif ? "block" : "none";
    }
    // kiri garis = orthophoto, kanan garis = peta dasar
    $("aBanding").onchange = (e) => {
      if (e.target.checked && !(DT.layers && DT.layers.ortho)) { e.target.checked = false; $("aAutoInfo").textContent = "Layer orthophoto tidak tersedia."; return; }
      bandingAktif = e.target.checked; scene.splitPosition = 0.5; gb.style.left = "50%"; terapkanBanding();
    };
    document.querySelectorAll("[data-base]").forEach((b) => b.addEventListener("click", () => setTimeout(() => { if (bandingAktif) terapkanBanding(); }, 80)));
    let seret = false;
    const geser = (x) => { const p = Math.min(0.97, Math.max(0.03, x / scene.canvas.clientWidth)); scene.splitPosition = p; gb.style.left = p * 100 + "%"; };
    gb.addEventListener("pointerdown", (e) => { seret = true; gb.setPointerCapture(e.pointerId); e.preventDefault(); });
    gb.addEventListener("pointermove", (e) => { if (seret) geser(e.clientX); });
    gb.addEventListener("pointerup", () => { seret = false; });

    // ---------- foto peta ----------
    $("bFoto").onclick = () => {
      scene.render();
      const c = scene.canvas, o = document.createElement("canvas"); o.width = c.width; o.height = c.height;
      const x = o.getContext("2d"); x.drawImage(c, 0, 0);
      const tinggi = Math.max(26, Math.round(o.height * 0.045)), tgl = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
      x.fillStyle = "rgba(23,18,11,.78)"; x.fillRect(0, o.height - tinggi, o.width, tinggi);
      x.fillStyle = "#f1dfb4"; x.font = `600 ${Math.round(tinggi * 0.42)}px sans-serif`; x.textBaseline = "middle";
      x.fillText(`Digital Twin IKN · ${tgl} · ${$("jamVal").textContent} WITA · ${lat0.toFixed(4)}, ${lon0.toFixed(4)}`, tinggi * 0.4, o.height - tinggi / 2);
      o.toBlob((blob) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "digital-twin-ikn.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, "image/png");
    };
  }
})(typeof window !== "undefined" ? window : globalThis);
