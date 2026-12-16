// simulasi.js — hujan, kebakaran hutan, dan hitungan bangunan terpapar. Ilustrasi, bukan model resmi.
window.addEventListener("dt-siap", () => {
  const { viewer, scene, daftar } = window.DT, $ = (id) => document.getElementById(id);
  const box = document.createElement("div");
  box.innerHTML = '<h3>Simulasi bencana</h3>' +
    '<div class="row"><span>Hujan</span><input type="range" id="hjn" min="0" max="3" value="0"><b id="hjnT">Mati</b></div>' +
    '<div class="btns" style="margin-top:8px"><button class="chip" id="bApi">Mulai kebakaran</button><button class="chip" id="bPadam">Reset api</button></div>' +
    '<div id="infoApi" class="muted">Api menjalar mengikuti arah angin, dan melemah kalau hujan.</div>';
  $("panelKiri").prepend(box);

  // ---------- hujan ----------
  const cv = document.createElement("canvas"), cx = cv.getContext("2d");
  cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2";
  document.body.appendChild(cv);
  let hujan = 0, tetes = [];
  $("hjn").oninput = (e) => {
    hujan = +e.target.value; $("hjnT").textContent = ["Mati", "Ringan", "Sedang", "Lebat"][hujan];
    cv.width = innerWidth; cv.height = innerHeight;
    tetes = Array.from({ length: hujan * 350 }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, v: 9 + Math.random() * 8 }));
    scene.skyAtmosphere.brightnessShift = -0.15 * hujan;
    scene.fog.density = 0.0002 + hujan * 0.00015;
    if (!hujan) cx.clearRect(0, 0, cv.width, cv.height);
  };
  (function gambar() {
    requestAnimationFrame(gambar);
    if (!hujan) return;
    cx.clearRect(0, 0, cv.width, cv.height);
    cx.fillStyle = `rgba(20,30,45,${0.08 * hujan})`; cx.fillRect(0, 0, cv.width, cv.height);
    cx.strokeStyle = "rgba(205,225,245,.55)"; cx.beginPath();
    for (const t of tetes) {
      cx.moveTo(t.x, t.y); cx.lineTo(t.x - 3, t.y + t.v * 1.6);
      t.y += t.v; t.x -= 2;
      if (t.y > cv.height) { t.y = -20; t.x = Math.random() * (cv.width + 100); }
    }
    cx.stroke();
  })();

  // ---------- kebakaran: kotak 20 m yang menjalar ----------
  const ds = new Cesium.CustomDataSource("api"); viewer.dataSources.add(ds);
  const SEL = 20, MAKS = 450, jt = Cesium.JulianDate.now();
  const gedung = daftar.map((d) => {
    const b = Cesium.BoundingSphere.fromPoints(d.ent.polygon.hierarchy.getValue(jt).positions);
    const c = Cesium.Cartographic.fromCartesian(b.center);
    return { lon: Cesium.Math.toDegrees(c.longitude), lat: Cesium.Math.toDegrees(c.latitude), r: b.radius };
  });
  let sel = new Map(), asal = null, timer = null, siap = false;
  const geo = (i, j) => ({ lat: asal.lat + j * SEL / 111320, lon: asal.lon + i * SEL / (111320 * Math.cos(asal.lat * Math.PI / 180)) });
  const jarak = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos(a.lat * Math.PI / 180));
  const warna = (c) => Cesium.Color.fromCssColorString(c);
  function bakar(i, j) {
    const k = i + "," + j; if (sel.has(k) || sel.size >= MAKS) return;
    const p = geo(i, j);
    if (gedung.some((g) => jarak(p, g) < g.r)) return;
    const ent = ds.entities.add({ position: Cesium.Cartesian3.fromDegrees(p.lon, p.lat), point: { pixelSize: 11, color: warna("#ff6a00"), outlineColor: warna("#ffd34d"), outlineWidth: 2, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: 2000 } });
    sel.set(k, { i, j, p, ent, umur: 0, nyala: true });
  }
  function langkah() {
    const arah = (parseFloat(($("vWdir").textContent.match(/\d+/) || [0])[0]) + 180) * Math.PI / 180;
    const angin = parseFloat($("vWind").textContent) || 0;
    const redam = [1, 0.55, 0.25, 0.05][hujan];
    let aktif = 0;
    for (const c of [...sel.values()]) {
      if (!c.nyala) continue;
      if (++c.umur > 8 || Math.random() < hujan * 0.12) { c.nyala = false; c.ent.point.color = warna("#3a332c"); c.ent.point.outlineWidth = 0; continue; }
      aktif++;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const searah = di * Math.sin(arah) + dj * Math.cos(arah);
        if (Math.random() < redam * Math.max(0.02, 0.12 + searah * Math.min(angin, 30) / 100)) bakar(c.i + di, c.j + dj);
      }
    }
    const semua = [...sel.values()];
    const dekat = gedung.filter((g) => semua.some((c) => jarak(c.p, g) < g.r + 100)).length;
    $("infoApi").textContent = `Terbakar ±${(sel.size * SEL * SEL / 1e4).toFixed(1)} ha, ${dekat} bangunan dalam 100 m. ` + (aktif ? "Api masih aktif." : "Api padam.");
    if (!aktif) { clearInterval(timer); timer = null; }
  }
  const reset = () => { clearInterval(timer); timer = null; sel = new Map(); ds.entities.removeAll(); siap = false; $("bApi").classList.remove("on"); };
  $("bPadam").onclick = () => { reset(); $("infoApi").textContent = "Sudah direset."; };
  $("bApi").onclick = () => { reset(); siap = true; $("bApi").classList.add("on"); $("infoApi").textContent = "Klik titik lahan di peta untuk menyalakan api."; };
  new Cesium.ScreenSpaceEventHandler(scene.canvas).setInputAction((m) => {
    if (!siap) return;
    const hit = scene.globe.pick(viewer.camera.getPickRay(m.position), scene); if (!hit) return;
    const c = Cesium.Cartographic.fromCartesian(hit);
    asal = { lat: Cesium.Math.toDegrees(c.latitude), lon: Cesium.Math.toDegrees(c.longitude) };
    siap = false; $("bApi").classList.remove("on");
    bakar(0, 0);
    if (!sel.size) { $("infoApi").textContent = "Itu di atas bangunan, pilih lahan kosong."; return; }
    timer = setInterval(langkah, 700); langkah();
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
});
