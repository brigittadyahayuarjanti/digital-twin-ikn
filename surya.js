// surya.js — potensi panel surya atap (estimasi awal, bukan desain PLTS)
window.addEventListener("dt-siap", () => {
  const { viewer, CFG, daftar } = window.DT, $ = (id) => document.getElementById(id), jt = Cesium.JulianDate.now();
  const box = document.createElement("div");
  box.innerHTML = '<h3>Panel surya atap</h3><button class="chip" id="bSurya">Tampilkan potensi</button>' +
    '<div class="row"><span>Atap terpakai</span><input type="range" id="sLuas" min="30" max="80" step="5" value="60"><b id="sLuasT"></b></div>' +
    '<div class="row"><span>Efisiensi panel</span><input type="range" id="sEf" min="15" max="23" step="1" value="20"><b id="sEfT"></b></div>' +
    '<div id="sHasil" class="muted"></div>';
  $("panelKiri").prepend(box);

  // luas tapak (m²), rumus shoelace pada bidang lokal
  const data = daftar.map((d) => {
    const c = d.ent.polygon.hierarchy.getValue(jt).positions.map((p) => Cesium.Cartographic.fromCartesian(p));
    const R = 6371000, k = Math.cos(c[0].latitude);
    const xy = c.map((q) => [(q.longitude - c[0].longitude) * R * k, (q.latitude - c[0].latitude) * R]);
    const luas = Math.abs(xy.reduce((s, a, i) => { const b = xy[(i + 1) % xy.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
    return { d, luas };
  });
  let ghi = 1700, sumber = "asumsi 1.700 (data gagal dimuat)", aktif = false, atapAwal = true;
  const PR = 0.75, angka = (v) => v.toLocaleString("id-ID", { maximumFractionDigits: 0 });

  function hitung() {
    const pakai = $("sLuas").value / 100, ef = $("sEf").value / 100;
    $("sLuasT").textContent = $("sLuas").value + "%"; $("sEfT").textContent = $("sEf").value + "%";
    data.forEach((x) => { x.kwh = x.luas * pakai * ef * PR * ghi; });
    if (!aktif) return;
    const urut = [...data].sort((a, b) => b.kwh - a.kwh);
    urut.forEach((x, i) => { x.d.ent.polygon.material = Cesium.Color.fromCssColorString(i < urut.length * 0.2 ? "#e8590c" : i < urut.length * 0.5 ? "#f59f00" : "#ffe8a1"); });
    const total = data.reduce((s, x) => s + x.kwh, 0);
    $("sHasil").innerHTML = `<b>${angka(total / 1000)} MWh/tahun</b> dari ${data.length} bangunan.<br>Oranye tua: 20% teratas, oranye: 30% berikutnya, kuning: sisanya.<br><br>Lima terbesar:` +
      urut.slice(0, 5).map((x, i) => `<div><a href="#" data-i="${i}">${x.d.nama.replace(/</g, "&lt;")}</a>: ${angka(x.kwh / 1000)} MWh</div>`).join("") +
      `<br>Radiasi: ${angka(ghi)} kWh/m² per tahun, ${sumber}. Rasio performa ${PR}. Bayangan dan kemiringan atap belum dihitung.`;
    $("sHasil").querySelectorAll("a").forEach((a) => { a.onclick = (e) => { e.preventDefault(); const x = urut[a.dataset.i]; viewer.selectedEntity = x.d.ent; viewer.flyTo(x.d.ent); }; });
  }
  $("sLuas").oninput = $("sEf").oninput = hitung;
  $("bSurya").onclick = () => {
    aktif = !aktif;
    $("bSurya").classList.toggle("on", aktif);
    const atap = document.querySelector('[data-layer="atap"]');
    // atap LOD2 menutupi warna gedung, jadi disembunyikan sementara
    if (aktif) { atapAwal = atap.checked; data.forEach((x) => { x.asli = x.d.ent.polygon.material; }); }
    else { data.forEach((x) => { x.d.ent.polygon.material = x.asli; }); $("sHasil").textContent = ""; }
    atap.checked = aktif ? false : atapAwal; atap.dispatchEvent(new Event("change", { bubbles: true }));
    hitung();
  };
  hitung();
  const th = new Date().getFullYear() - 1;
  fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${CFG.center.lat}&longitude=${CFG.center.lon}&start_date=${th}-01-01&end_date=${th}-12-31&daily=shortwave_radiation_sum&timezone=auto`)
    .then((r) => r.json()).then((j) => {
      const v = j.daily.shortwave_radiation_sum.filter((n) => n != null);
      if (v.length < 300) return;
      ghi = v.reduce((s, n) => s + n, 0) / v.length * 365 / 3.6; sumber = `data Open-Meteo ${th}`; hitung();
    }).catch(() => {});
});
