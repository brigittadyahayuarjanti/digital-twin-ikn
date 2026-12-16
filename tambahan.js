// tambahan.js — data API tambahan (tanpa key): gempa sekitar IKN (USGS), hujan 7 hari & debit sungai (Open-Meteo).
// Dimuat SETELAH app.js. Kalau file ini error, aplikasi utama tetap jalan.
(function (root) {
  "use strict";

  // ---------- fungsi murni (bisa diuji tanpa browser) ----------
  function jarakKm(a, b) {
    const R = 6371, r = Math.PI / 180;
    const dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
    const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // geojson USGS -> ringkasan
  function ringkasGempa(gj, pusat) {
    const fs = ((gj && gj.features) || []).filter((f) => f.geometry && f.properties && f.properties.mag != null);
    const ev = fs.map((f) => ({
      mag: f.properties.mag, tempat: f.properties.place || "-", waktu: f.properties.time,
      lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], dalam: f.geometry.coordinates[2],
      jarak: jarakKm(pusat, { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] })
    })).sort((a, b) => b.waktu - a.waktu);
    const terbesar = ev.reduce((m, e) => (!m || e.mag > m.mag ? e : m), null);
    const terdekat = ev.reduce((m, e) => (!m || e.jarak < m.jarak ? e : m), null);
    return { jumlah: ev.length, terbesar, terdekat, terbaru: ev.slice(0, 5), semua: ev };
  }
  // respon Open-Meteo forecast (daily precipitation_sum, past_days=7, forecast_days=7)
  function ringkasHujan(j, pastDays, fcDays) {
    const p = (j && j.daily && j.daily.precipitation_sum) || [];
    if (p.length < pastDays + 1) return null;
    const jum = (a) => a.reduce((s, v) => s + (v || 0), 0);
    return { lalu: jum(p.slice(0, pastDays)), hariIni: p[pastDays] || 0, depan: jum(p.slice(pastDays + 1, pastDays + 1 + fcDays)) };
  }
  // respon Open-Meteo flood (daily river_discharge, river_discharge_mean)
  function ringkasBanjir(j, fcDays) {
    const d = j && j.daily; if (!d || !d.river_discharge) return null;
    const q = d.river_discharge, mean = d.river_discharge_mean || [];
    const idx = q.length - 1 - fcDays; if (idx < 0) return null;
    const ada = q.some((v) => v != null && v > 0); if (!ada) return { kosong: true };
    const ke = q.slice(idx + 1).filter((v) => v != null), maks = ke.length ? Math.max(...ke) : null;
    const rata = mean[idx] != null ? mean[idx] : null, now = q[idx];
    const rasio = rata ? now / rata : null;
    let kat = "-";
    if (rasio != null) kat = rasio < 0.8 ? "Di bawah normal" : rasio < 1.5 ? "Normal" : rasio < 3 ? "Tinggi" : "Sangat tinggi";
    return { sekarang: now, maks, rata, rasio, kategori: kat };
  }
  root.TambahanUtil = { jarakKm, ringkasGempa, ringkasHujan, ringkasBanjir };
  if (typeof module !== "undefined") { module.exports = root.TambahanUtil; }
  if (typeof window === "undefined") return;

  // ---------- bagian browser ----------
  const $ = (id) => document.getElementById(id);
  window.addEventListener("dt-siap", () => {
    try { mulai(window.DT); } catch (e) { console.error("tambahan.js gagal:", e); }
  });

  function mulai(DT) {
    const { viewer, CFG } = DT;
    const pusat = { lat: CFG.center.lat, lon: CFG.center.lon };
    const RADIUS = (CFG.gempaRadiusKm) || 500, HARI = (CFG.gempaHari) || 30, MINMAG = (CFG.gempaMinMag != null) ? CFG.gempaMinMag : 2.5;
    const PAST = 7, FC = 7;
    const wita = (ms) => new Date(ms).toLocaleString("id-ID", { timeZone: "Asia/Makassar", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

    const foot = document.querySelector("#panelKanan .foot");
    const card = (html) => { const c = document.createElement("div"); c.className = "card"; c.innerHTML = html; foot.parentNode.insertBefore(c, foot); return c; };
    card('<div class="card-h"><span>Gempa sekitar IKN</span> <small>USGS</small></div>' +
      '<div class="grid"><div><small>Jumlah</small><b id="uJum">-</b></div><div><small>Terbesar</small><b id="uMax">-</b></div>' +
      '<div><small>Terdekat</small><b id="uDekat">-</b></div><div><small>Radius</small><b>' + RADIUS + ' km</b></div></div>' +
      '<small class="cap" id="uCap">-</small>' +
      '<div id="uList" class="muted" style="font-size:11px;line-height:1.5"></div>');
    card('<div class="card-h"><span>Hujan &amp; debit sungai</span> <small>Open-Meteo</small></div>' +
      '<div class="grid"><div><small>Hujan 7 hari lalu</small><b id="hLalu">-</b></div><div><small>Prakiraan 7 hari</small><b id="hDepan">-</b></div>' +
      '<div><small>Debit sungai</small><b id="hQ">-</b></div><div><small>Maks 7 hari ke depan</small><b id="hQmax">-</b></div></div>' +
      '<small class="cap" id="hCap">-</small>');

    async function gempa() {
      const mulaiT = new Date(Date.now() - HARI * 864e5).toISOString().slice(0, 19);
      const u = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${pusat.lat}&longitude=${pusat.lon}&maxradiuskm=${RADIUS}&minmagnitude=${MINMAG}&starttime=${mulaiT}&orderby=time&limit=200`;
      const r = await fetch(u); if (!r.ok) throw new Error("USGS " + r.status);
      const s = ringkasGempa(await r.json(), pusat);
      $("uJum").textContent = s.jumlah + " kejadian";
      $("uMax").textContent = s.terbesar ? "M " + s.terbesar.mag.toFixed(1) : "-";
      $("uDekat").textContent = s.terdekat ? Math.round(s.terdekat.jarak) + " km" : "-";
      $("uCap").textContent = `${HARI} hari terakhir, M ≥ ${MINMAG}. ` + (s.jumlah ? "" : "Tidak ada kejadian tercatat di radius ini.");
      $("uList").innerHTML = s.terbaru.map((e) => `M${e.mag.toFixed(1)} · ${Math.round(e.jarak)} km · ${wita(e.waktu)}<br><span style="opacity:.7">${String(e.tempat).replace(/</g, "&lt;")}</span>`).join("<hr style='border:0;border-top:1px solid rgba(148,163,184,.2);margin:3px 0'>");
    }
    async function hujanBanjir() {
      const uh = `https://api.open-meteo.com/v1/forecast?latitude=${pusat.lat}&longitude=${pusat.lon}&daily=precipitation_sum&past_days=${PAST}&forecast_days=${FC + 1}&timezone=auto`;
      const ub = `https://flood-api.open-meteo.com/v1/flood?latitude=${pusat.lat}&longitude=${pusat.lon}&daily=river_discharge,river_discharge_mean&past_days=${PAST}&forecast_days=${FC}`;
      const [rh, rb] = await Promise.allSettled([fetch(uh).then((r) => { if (!r.ok) throw new Error("Open-Meteo " + r.status); return r.json(); }), fetch(ub).then((r) => { if (!r.ok) throw new Error("Flood API " + r.status); return r.json(); })]);
      const cat = [];
      if (rh.status === "fulfilled") {
        const h = ringkasHujan(rh.value, PAST, FC);
        if (h) { $("hLalu").textContent = h.lalu.toFixed(0) + " mm"; $("hDepan").textContent = h.depan.toFixed(0) + " mm"; }
      } else cat.push("Hujan: " + rh.reason.message);
      if (rb.status === "fulfilled") {
        const b = ringkasBanjir(rb.value, FC);
        if (!b) cat.push("Debit sungai: data kosong");
        else if (b.kosong) { $("hQ").textContent = "-"; $("hQmax").textContent = "-"; cat.push("Titik pusat tidak berada di sungai pada grid model (±5 km)."); }
        else { $("hQ").textContent = b.sekarang.toFixed(1) + " m³/s"; $("hQmax").textContent = b.maks != null ? b.maks.toFixed(1) + " m³/s" : "-"; cat.push("Debit " + b.kategori.toLowerCase() + " dibanding rata-rata. Estimasi model, bukan pengukuran/peringatan resmi."); }
      } else cat.push("Debit sungai: " + rb.reason.message);
      $("hCap").textContent = cat.join(" ") || "-";
    }
    async function semua() {
      const h = await Promise.allSettled([gempa(), hujanBanjir()]);
      h.forEach((x, i) => { if (x.status === "rejected") { console.warn(["USGS", "Hujan/Banjir"][i], x.reason); if (i === 0) $("uCap").textContent = "Gagal memuat USGS: " + (x.reason.message || x.reason); } });
    }
    semua();
    setInterval(semua, 10 * 60 * 1000);
    const br = $("btnRefresh"); if (br) br.addEventListener("click", semua);
  }
})(typeof window !== "undefined" ? window : globalThis);
