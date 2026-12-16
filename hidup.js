// hidup.js — fitur "IKN hidup": tur otomatis, siklus hari, kendaraan simulasi, warna menurut tinggi, tooltip, jam WITA.
// Dimuat SETELAH app.js. Kalau file ini error, aplikasi utama tetap jalan.
(function (root) {
  "use strict";

  // ---------- fungsi murni (bisa diuji tanpa browser) ----------
  function jarakM(a, b) {
    const R = 6371000, r = Math.PI / 180;
    const dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
    const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function buatJalur(pts) { // pts: [{lat,lon}]
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + jarakM(pts[i - 1], pts[i]));
    return { pts, cum, total: cum[cum.length - 1] };
  }
  function titikPada(w, s, arah) { // posisi pada jalur setelah menempuh s meter (berulang)
    const t = ((s % w.total) + w.total) % w.total;
    const d = arah >= 0 ? t : w.total - t;
    let i = 1;
    while (i < w.cum.length - 1 && w.cum[i] < d) i++;
    const seg = w.cum[i] - w.cum[i - 1] || 1, f = (d - w.cum[i - 1]) / seg;
    const a = w.pts[i - 1], b = w.pts[i];
    return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f };
  }
  function warnaTinggi(t) { // 0..1 -> biru -> kuning -> merah
    const stops = [[59, 130, 246], [250, 204, 21], [239, 68, 68]];
    const x = Math.max(0, Math.min(1, t)) * 2, i = Math.min(1, Math.floor(x)), f = x - i;
    return stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f));
  }
  root.HidupUtil = { jarakM, buatJalur, titikPada, warnaTinggi };
  if (typeof module !== "undefined") { module.exports = root.HidupUtil; }
  if (typeof window === "undefined") return;

  // ---------- bagian browser ----------
  const $ = (id) => document.getElementById(id);
  window.addEventListener("dt-siap", () => {
    try { mulai(window.DT); } catch (e) { console.error("hidup.js gagal:", e); }
  });

  function mulai(DT) {
    const { viewer, scene, CFG } = DT;
    const ents = DT.daftar.map((d) => d.ent);
    const css = document.createElement("style");
    css.textContent = "#tip{position:absolute;z-index:20;pointer-events:none;background:rgba(15,23,42,.95);border:1px solid rgba(148,163,184,.4);color:#e5e7eb;padding:6px 10px;border-radius:8px;font-size:12px;display:none;white-space:nowrap}" +
      "select{background:rgba(30,41,59,.9);color:#e5e7eb;border:1px solid rgba(148,163,184,.3);border-radius:6px;padding:4px}" +
      ".chip.on{background:#38bdf8;color:#06202e}#jamLive{font-variant-numeric:tabular-nums}";
    document.head.appendChild(css);

    // --- panel kontrol ---
    const box = document.createElement("div");
    box.innerHTML = '<h3>Hidupkan IKN</h3>' +
      '<div class="btns"><button id="btnTur" class="chip">Tur otomatis</button><button id="btnHari" class="chip">Siklus hari</button></div>' +
      '<label><input type="checkbox" id="chkKend" checked> <span>Kendaraan (simulasi)</span></label>' +
      '<div class="row"><span>Warna</span><select id="selWarna"><option value="jenis">menurut jenis</option><option value="tinggi">menurut tinggi</option></select></div>' +
      '<div id="infoKend" class="muted"></div>';
    $("panelKiri").appendChild(box);
    const tip = document.createElement("div"); tip.id = "tip"; document.body.appendChild(tip);
    const jl = document.createElement("span"); jl.className = "pill"; jl.id = "jamLive";
    const kanan = document.querySelector("#topbar .right"); if (kanan) kanan.insertBefore(jl, kanan.firstChild);
    const tick = () => { jl.textContent = new Date().toLocaleTimeString("id-ID", { timeZone: "Asia/Makassar", hour12: false }) + " WITA"; };
    tick(); setInterval(tick, 1000);

    const tinggiEnt = (e) => { const t = Cesium.JulianDate.now(); return e.polygon.extrudedHeight.getValue(t) - e.polygon.height.getValue(t); };

    // --- warna menurut tinggi ---
    ents.forEach((e) => { e._warnaAsli = e.polygon.material; });
    const hs = ents.map(tinggiEnt), hMin = Math.min(...hs), hMax = Math.max(...hs);
    const ramp = document.createElement("div");
    ramp.style.display = "none";
    ramp.innerHTML = '<small>Tinggi bangunan (m)</small><div style="height:10px;border-radius:5px;margin-top:4px;background:linear-gradient(90deg,rgb(59,130,246),rgb(250,204,21),rgb(239,68,68))"></div>' +
      `<div class="bar-l"><span>${hMin.toFixed(0)}</span><span>${hMax.toFixed(0)}</span></div>`;
    $("legenda").appendChild(ramp);
    $("selWarna").addEventListener("change", (ev) => {
      const tinggi = ev.target.value === "tinggi";
      ents.forEach((e, i) => {
        if (tinggi) { const c = warnaTinggi((hs[i] - hMin) / ((hMax - hMin) || 1)); e.polygon.material = Cesium.Color.fromBytes(c[0], c[1], c[2], 235); }
        else e.polygon.material = e._warnaAsli;
      });
      ramp.style.display = tinggi ? "block" : "none";
    });

    // --- tooltip saat kursor di atas bangunan ---
    const setEnt = new Set(ents); let lastPick = 0;
    const h = new Cesium.ScreenSpaceEventHandler(scene.canvas);
    h.setInputAction((m) => {
      const n = performance.now(); if (n - lastPick < 90) return; lastPick = n;
      const p = scene.pick(m.endPosition);
      if (p && p.id && setEnt.has(p.id)) {
        tip.textContent = (p.id.name || "Bangunan") + " · " + tinggiEnt(p.id).toFixed(1) + " m";
        tip.style.left = m.endPosition.x + 14 + "px"; tip.style.top = m.endPosition.y + 94 + "px"; tip.style.display = "block";
        scene.canvas.style.cursor = "pointer";
      } else { tip.style.display = "none"; scene.canvas.style.cursor = ""; }
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

    // --- siklus hari ---
    let hari = null;
    $("btnHari").onclick = () => {
      const s = $("jamSun"), c = $("chkSun");
      if (hari) { clearInterval(hari); hari = null; $("btnHari").classList.remove("on"); return; }
      if (c && !c.checked) { c.checked = true; c.dispatchEvent(new Event("change")); }
      $("btnHari").classList.add("on");
      hari = setInterval(() => { let v = Number(s.value) + 0.25; if (v > 23.5) v = 0; s.value = v; s.dispatchEvent(new Event("input")); }, 250);
    };

    // --- tur otomatis ---
    let tur = false;
    const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
    $("btnTur").onclick = async () => {
      if (tur) { tur = false; viewer.camera.cancelFlight(); $("btnTur").classList.remove("on"); return; }
      tur = true; $("btnTur").classList.add("on");
      const urut = ents.map((e, i) => ({ e, t: hs[i] })).sort((a, b) => b.t - a.t).slice(0, 6).map((x) => x.e);
      let hd = 0;
      try {
        while (tur) {
          for (const e of urut) {
            if (!tur) break;
            hd += Cesium.Math.toRadians(70);
            viewer.selectedEntity = e;
            await viewer.flyTo(e, { duration: 5, offset: new Cesium.HeadingPitchRange(hd, Cesium.Math.toRadians(-28), 160 + tinggiEnt(e) * 3) });
            if (tur) await tunggu(2500);
          }
        }
      } catch (err) { console.warn("Tur berhenti:", err); }
      tur = false; $("btnTur").classList.remove("on");
    };

    // --- kendaraan simulasi di jalan OSM ---
    const ds = new Cesium.CustomDataSource("kendaraan"); viewer.dataSources.add(ds);
    const mobil = []; let jalur = [];
    async function muatKendaraan() {
      const c = CFG.center, d = 0.016;
      const q = `[out:json][timeout:25];way["highway"~"^(primary|secondary|tertiary|trunk|unclassified|residential|primary_link|secondary_link)$"](${c.lat - d},${c.lon - d},${c.lat + d},${c.lon + d});out geom;`;
      const r = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q) });
      if (!r.ok) throw new Error("Overpass " + r.status);
      const j = await r.json();
      // satu lajur = satu kecepatan, jarak antar kendaraan tetap, jadi tidak bisa saling menyalip
      jalur = j.elements.filter((e) => e.geometry && e.geometry.length > 1)
        .map((e) => Object.assign(buatJalur(e.geometry.map((g) => ({ lat: g.lat, lon: g.lon }))), { satuArah: !!(e.tags && e.tags.oneway === "yes") }))
        .filter((w) => w.total > 120).sort((a, b) => b.total - a.total).slice(0, 10);
      if (!jalur.length) throw new Error("tidak ada jalan ditemukan");
      const N = (CFG.kendaraan && CFG.kendaraan.jumlah) || 18;
      const lajur = [];
      jalur.forEach((w) => { lajur.push({ w, arah: 1, v: 7 + Math.random() * 4 }); if (!w.satuArah) lajur.push({ w, arah: -1, v: 7 + Math.random() * 4 }); });
      const isi = lajur.map(() => 0);
      for (let i = 0; i < N; i++) isi[i % lajur.length]++;
      let i = 0;
      lajur.forEach((l, n) => { for (let k = 0; k < isi[n]; k++, i++) {
        const motor = i % 3 === 2;
        const uri = motor ? "models/motor_" + (i % 2 ? "merah" : "hitam") + ".glb" : "models/mobil_" + ["putih", "merah", "biru", "hitam"][i % 4] + ".glb";
        const ent = ds.entities.add({ position: Cesium.Cartesian3.fromDegrees(l.w.pts[0].lon, l.w.pts[0].lat), show: false,
          model: { uri, scale: 1.0, minimumPixelSize: 14, maximumScale: 20, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND } });
        mobil.push({ ent, w: l.w, arah: l.arah, v: l.v, satu: l.w.satuArah, s: (k + 0.5 * Math.random()) * l.w.total / isi[n] });
      } });
      $("infoKend").textContent = `${mobil.length} kendaraan simulasi di ${jalur.length} ruas jalan.`;
    }
    // posisi di lajur kiri (lalu lintas Indonesia)
    function posisi(k, s) {
      const p = titikPada(k.w, s, k.arah), q = titikPada(k.w, s + 3, k.arah);
      const cl = Math.cos(p.lat * Math.PI / 180), dx = (q.lon - p.lon) * cl, dy = q.lat - p.lat;
      const b = Math.atan2(dx, dy), g = k.satu ? 0 : 3 / 111320;
      return { b, pos: Cesium.Cartesian3.fromDegrees(p.lon - Math.cos(b) * g / cl, p.lat + Math.sin(b) * g) };
    }
    let tPrev = performance.now();
    scene.preRender.addEventListener(() => {
      const n = performance.now(), dt = Math.min((n - tPrev) / 1000, 0.2); tPrev = n;
      if (!mobil.length || !ds.show) return;
      const m = ($("vSpeed").textContent || "").match(/([\d.]+)\s*\/\s*([\d.]+)/);
      const rasio = m ? Math.max(0.2, Math.min(1, m[1] / m[2])) : 1;
      const skala = 2 * Math.tan(viewer.camera.frustum.fovy / 2) / scene.canvas.clientHeight;
      const terpakai = []; let gerak = 0, antre = 0;
      // pemeriksaan jarak: kendaraan menunggu bila posisi berikutnya terlalu dekat dengan yang lain
      const bebas = (p) => { const gap = Math.max(12, 15 * skala * Cesium.Cartesian3.distance(viewer.camera.positionWC, p)); return terpakai.every((u) => Cesium.Cartesian3.distance(u, p) >= gap); };
      for (const k of mobil) {
        const s = k.s + k.v * rasio * dt;
        let c = posisi(k, s), tampil = true;
        if (bebas(c.pos)) { k.s = s; gerak++; }
        else {
          const diam = posisi(k, k.s);
          if (bebas(diam.pos)) { c = diam; antre++; }
          else { k.s = s; tampil = false; } // tidak ada ruang: sembunyikan sesaat, jangan ditumpuk
        }
        k.ent.show = tampil;
        if (!tampil) continue;
        terpakai.push(c.pos);
        k.ent.position = c.pos;
        k.ent.orientation = Cesium.Transforms.headingPitchRollQuaternion(c.pos, new Cesium.HeadingPitchRoll(c.b - Cesium.Math.PI_OVER_TWO, 0, 0));
      }
      root.DT_SIM = { gerak, antre };
    });
    $("chkKend").addEventListener("change", (e) => { ds.show = e.target.checked; });
    muatKendaraan().catch((e) => { $("infoKend").textContent = "Kendaraan simulasi tidak dimuat: " + (e.message || e); $("chkKend").disabled = true; });
    const note = document.createElement("div"); note.className = "muted"; note.textContent = "model di jalan = kendaraan simulasi (ilustrasi)";
    $("legenda").appendChild(note);
  }
})(typeof window !== "undefined" ? window : globalThis);
