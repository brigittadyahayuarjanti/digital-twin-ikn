// app.js — Digital Twin KIPP IKN (versi tampilan lengkap)
(async function () {
  console.log("Digital Twin app.js v8 dimuat");
  "use strict";
  const $ = (id) => document.getElementById(id);
  const CFG = CONFIG;

  // ---------- Bahasa ----------
  const T = {
    id: { subtitle:"Model 3D, terrain, dan data real-time", cari:"Cari bangunan...", peta_dasar:"Peta dasar", layer:"Layer",
      l_ortho:"Orthophoto", l_bangunan:"Bangunan 3D (LOD1)", l_hillshade:"Hillshade", l_slope:"Slope (kemiringan)", l_kontur:"Kontur",
      l_udara:"Marker kualitas udara", l_lalin:"Segmen lalu lintas", exag:"Tinggi terrain ×", opa:"Opasitas ortho", alat:"Alat",
      ukur:"Ukur jarak", hapus:"Hapus", env:"Kondisi real-time", cuaca:"Cuaca", suhu:"Suhu", lembab:"Kelembapan", angin:"Angin", hujan:"Hujan",
      cap_suhu:"Suhu 12 jam terakhir & 12 jam ke depan", udara:"Kualitas udara", kategori:"Kategori", cap_pm:"PM2.5 12 jam terakhir & 12 jam ke depan",
      lalin:"Lalu lintas", kec:"Kecepatan", kondisi:"Kondisi", segarkan:"Segarkan", update:"Diperbarui", legenda:"Legenda",
      j_pem:"Pemerintahan", j_hun:"Hunian", j_fas:"Fasilitas umum", j_lain:"Lainnya", slope_lbl:"Slope (°)",
      home:"Beranda", top:"Atas", miring:"Miring", putar:"Putar", berhenti:"Berhenti",
      memuat:"Memuat...", online:"Data hidup", sebagian:"Sebagian data gagal", ukur_on:"Klik titik-titik di peta. Klik kanan = selesai.", total:"Total" },
    en: { subtitle:"3D model, terrain, and real-time data", cari:"Search building...", peta_dasar:"Basemap", layer:"Layers",
      l_ortho:"Orthophoto", l_bangunan:"3D buildings (LOD1)", l_hillshade:"Hillshade", l_slope:"Slope", l_kontur:"Contours",
      l_udara:"Air quality marker", l_lalin:"Traffic segment", exag:"Terrain exaggeration ×", opa:"Ortho opacity", alat:"Tools",
      ukur:"Measure", hapus:"Clear", env:"Real-time conditions", cuaca:"Weather", suhu:"Temp", lembab:"Humidity", angin:"Wind", hujan:"Rain",
      cap_suhu:"Temperature past 12 h & next 12 h", udara:"Air quality", kategori:"Category", cap_pm:"PM2.5 past 12 h & next 12 h",
      lalin:"Traffic", kec:"Speed", kondisi:"Condition", segarkan:"Refresh", update:"Updated", legenda:"Legend",
      j_pem:"Government", j_hun:"Residential", j_fas:"Public facility", j_lain:"Other", slope_lbl:"Slope (°)",
      home:"Home", top:"Top", miring:"Oblique", putar:"Orbit", berhenti:"Stop",
      memuat:"Loading...", online:"Live data", sebagian:"Some data failed", ukur_on:"Click points on the map. Right-click = finish.", total:"Total" }
  };
  let lang = "id";
  const tr = (k) => T[lang][k] || k;
  function terapkanBahasa() {
    document.querySelectorAll("[data-i18n]").forEach((e) => { e.innerHTML = tr(e.dataset.i18n); });
    document.querySelectorAll("[data-i18n-ph]").forEach((e) => { e.placeholder = tr(e.dataset.i18nPh); });
    $("btnLang").textContent = lang.toUpperCase();
    document.documentElement.lang = lang;
  }
  $("btnLang").onclick = () => { lang = lang === "id" ? "en" : "id"; terapkanBahasa(); };
  terapkanBahasa();

  const setStatus = (cls, txt) => { $("statusPill").className = "pill " + cls; $("statusText").textContent = txt; };

  // ---------- Viewer ----------
  Cesium.Ion.defaultAccessToken = CFG.ionToken;
  const viewer = new Cesium.Viewer("cesiumContainer", {
    baseLayer: false, baseLayerPicker: false, geocoder: false, timeline: false, animation: false,
    sceneModePicker: false, homeButton: false, navigationHelpButton: false, fullscreenButton: false,
    infoBox: true, selectionIndicator: true, terrainShadows: Cesium.ShadowMode.DISABLED
  });
  const scene = viewer.scene, globe = scene.globe;
  globe.baseColor = Cesium.Color.fromCssColorString("#2b2f36");
  scene.backgroundColor = Cesium.Color.fromCssColorString("#0b1220");
  globe.enableLighting = false;
  globe.depthTestAgainstTerrain = true;
  if (scene.skyAtmosphere) scene.skyAtmosphere.show = true;
  viewer.cesiumWidget.creditContainer.style.display = "none"; // atribusi tetap kamu cantumkan di laporan

  // Terrain
  if (CFG.assets.terrain) {
    try {
      viewer.terrainProvider = await Cesium.CesiumTerrainProvider.fromIonAssetId(CFG.assets.terrain, { requestVertexNormals: true });
    } catch (e) { console.error("Terrain gagal:", e); }
  }

  // ---------- Peta dasar (tanpa token) ----------
  const BASE = {
    osm:    () => new Cesium.UrlTemplateImageryProvider({ url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", maximumLevel: 19, credit: "© OpenStreetMap" }),
    gelap:  () => new Cesium.UrlTemplateImageryProvider({ url: "https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png", maximumLevel: 19, credit: "© CARTO, OSM" }),
    terang: () => new Cesium.UrlTemplateImageryProvider({ url: "https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png", maximumLevel: 19, credit: "© CARTO, OSM" }),
    kosong: () => null
  };
  let baseLayer = null;
  function setBase(k) {
    if (baseLayer) viewer.imageryLayers.remove(baseLayer, true);
    baseLayer = null;
    const p = BASE[k]();
    if (p) { baseLayer = viewer.imageryLayers.addImageryProvider(p, 0); }
  }
  setBase("osm");
  $("basemap").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-base]"); if (!b) return;
    document.querySelectorAll("#basemap button").forEach((x) => x.classList.toggle("on", x === b));
    setBase(b.dataset.base);
  });

  // ---------- Layer imagery dari Cesium ion ----------
  const layers = {}; // kunci -> {tipe, obj}
  async function tambahImagery(kunci, assetId, alpha) {
    if (!assetId) return;
    try {
      const p = await Cesium.IonImageryProvider.fromAssetId(assetId);
      const l = viewer.imageryLayers.addImageryProvider(p);
      l.alpha = alpha;
      layers[kunci] = { tipe: "img", obj: l };
    } catch (e) { console.error("Imagery gagal:", kunci, e); }
  }
  await tambahImagery("ortho", CFG.assets.ortho, 1.0);
  await tambahImagery("hillshade", CFG.assets.hillshade, 0.55);
  await tambahImagery("slope", CFG.assets.slope, 0.6);
  // urutan: ortho di bawah, hillshade, lalu slope paling atas
  ["ortho", "hillshade", "slope"].forEach((k) => { if (layers[k]) viewer.imageryLayers.raiseToTop(layers[k].obj); });

  // Lalu lintas SEMUA jalan: tile aliran lalu lintas TomTom (diperbarui tiap menit oleh TomTom)
  (function () {
    const tp = CFG.tileProxy;
    const ada = tp || (CFG.tomtomKey && !/^ISI_/.test(CFG.tomtomKey));
    if (!ada) return;
    const url = tp ? `${tp}?z={z}&x={x}&y={y}` : `https://api.tomtom.com/traffic/map/4/tile/flow/relative/{z}/{x}/{y}.png?key=${CFG.tomtomKey}`;
    try {
      const prov = new Cesium.UrlTemplateImageryProvider({ url, maximumLevel: 18, credit: "© TomTom Traffic" });
      const l = viewer.imageryLayers.addImageryProvider(prov);
      l.alpha = 0.9;
      layers.lalinTile = { tipe: "img", obj: l };
      viewer.imageryLayers.raiseToTop(l);
    } catch (e) { console.warn("Tile lalu lintas gagal:", e); }
  })();

  // ---------- Bangunan ----------
  const WARNA = { pemerintahan: "#3b82f6", hunian: "#f59e0b", "fasilitas umum": "#10b981" };
  const warnaJenis = (j) => Cesium.Color.fromCssColorString(WARNA[String(j || "").trim().toLowerCase()] || "#9ca3af");
  const dsBangunan = new Cesium.CustomDataSource("bangunan");
  viewer.dataSources.add(dsBangunan);
  layers.bangunan = { tipe: "ds", obj: dsBangunan };
  const daftar = []; // untuk pencarian
  const kandidat = []; // bahan untuk atap LOD2
  let atapPrim = null;

  async function muatBangunan() {
    try {
      const gj = await Cesium.GeoJsonDataSource.load(CFG.files.bangunan, { clampToGround: false });
      const ents = gj.entities.values.filter((e) => e.polygon);
      for (const ent of ents) {
        const p = ent.properties || {};
        const g = (k) => (p[k] && p[k].getValue ? p[k].getValue() : undefined);
        const tinggi = Number(g("tinggi")) || 3;
        const elev = Number(g("elev_dasar"));
        const posisi = ent.polygon.hierarchy.getValue().positions;
        let dasar = isFinite(elev) ? elev : 0;
        try {
          const carto = posisi.map((x) => Cesium.Cartographic.fromCartesian(x));
          const s = await Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, carto);
          const hs = s.map((c) => c.height).filter((h) => isFinite(h));
          if (hs.length) dasar = Math.min.apply(null, hs);
        } catch (e) {}
        const nama = String(g("nama") || "Bangunan " + g("id")).replace(/\s+/g, " ").trim();
        const jenis = String(g("jenis") || "-").trim();
        const w = warnaJenis(jenis);
        ent.name = nama;
        ent.polygon.height = dasar;
        ent.polygon.extrudedHeight = dasar + tinggi;
        ent.polygon.material = w.withAlpha(0.92);
        ent.polygon.outline = true;
        ent.polygon.outlineColor = Cesium.Color.WHITE.withAlpha(0.6);
        ent.polygon.closeTop = true;
        ent.description =
          '<table class="cesium-infoBox-defaultTable"><tbody>' +
          `<tr><th>ID</th><td>${g("id") ?? "-"}</td></tr>` +
          `<tr><th>Jenis</th><td>${jenis}</td></tr>` +
          `<tr><th>Tinggi</th><td>${tinggi.toFixed(1)} m</td></tr>` +
          `<tr><th>Elevasi dasar</th><td>${dasar.toFixed(1)} m</td></tr>` +
          `<tr><th>Puncak</th><td>${(dasar + tinggi).toFixed(1)} m</td></tr>` +
          `<tr><th>LOD</th><td>1 (blok)</td></tr></tbody></table>`;
        dsBangunan.entities.add(ent);
        daftar.push({ nama, ent });
        kandidat.push({ ent, posisi, dasar, tinggi, jenis: jenis.toLowerCase(), atap: String(g("atap") || "").trim().toLowerCase() });
      }
      if (daftar.length) {
        const hs = daftar.map((d) => { const x = d.ent.polygon.extrudedHeight.getValue() - d.ent.polygon.height.getValue(); return x; });
        const rata = hs.reduce((s, x) => s + x, 0) / hs.length;
        $("statBox").innerHTML = `${daftar.length} bangunan<br>Tinggi rata-rata: ${rata.toFixed(1)} m<br>Tertinggi: ${Math.max(...hs).toFixed(1)} m`;
      }
      $("daftarGedung").innerHTML = daftar.map((d) => `<option value="${d.nama.replace(/"/g, "")}">`).join("");
    } catch (e) { console.error("Bangunan gagal dimuat:", e); }
  }

  // ---------- LOD2 prosedural: atap ----------
  function bangunAtap() {
    if (typeof hitungAtap !== "function") { console.warn("atap.js belum dimuat"); return 0; }
    const WARNA_ATAP = [Cesium.Color.fromCssColorString("#b45309"), Cesium.Color.fromCssColorString("#92400e"), Cesium.Color.fromCssColorString("#d6d3d1")];
    const instances = []; let jumlah = 0;
    // Pengaturan atap. Bisa ditimpa dari config.js dengan: atap: { semuaJenis:false, tinggiMaks:15, minPersegi:0.78, kemiringan:28 }
    const AT = Object.assign({ semuaJenis: true, tinggiMaks: 40, minPersegi: 0.7, kemiringan: 28 }, CFG.atap || {});
    for (const k of kandidat) {
      if (k.atap === "datar") continue;
      const otomatis = (AT.semuaJenis || k.jenis === "hunian") && k.tinggi < AT.tinggiMaks;
      const manual = k.atap === "pelana" || k.atap === "limas";
      if (!otomatis && !manual) continue;
      const carto = k.posisi.map((p) => Cesium.Cartographic.fromCartesian(p));
      const lon = carto.reduce((s, c) => s + c.longitude, 0) / carto.length;
      const lat = carto.reduce((s, c) => s + c.latitude, 0) / carto.length;
      const origin = Cesium.Cartesian3.fromRadians(lon, lat, k.dasar + k.tinggi);
      const tf = Cesium.Transforms.eastNorthUpToFixedFrame(origin);
      const inv = Cesium.Matrix4.inverse(tf, new Cesium.Matrix4());
      const lokal = k.posisi.map((p) => { const q = Cesium.Matrix4.multiplyByPoint(inv, p, new Cesium.Cartesian3()); return { x: q.x, y: q.y }; });
      const r = hitungAtap(lokal, { tipe: manual ? k.atap : undefined, minPersegi: manual ? 0.65 : AT.minPersegi, kemiringan: AT.kemiringan });
      if (!r) continue;
      for (let w = 0; w < 3; w++) {
        const ts = r.tris.filter((t) => t.w === w); if (!ts.length) continue;
        const pos = []; const idx = [];
        ts.forEach((t, i) => {
          t.p.forEach((q) => { const c = Cesium.Matrix4.multiplyByPoint(tf, new Cesium.Cartesian3(q[0], q[1], q[2]), new Cesium.Cartesian3()); pos.push(c.x, c.y, c.z); });
          idx.push(i * 3, i * 3 + 1, i * 3 + 2);
        });
        const posArr = new Float64Array(pos);
        instances.push(new Cesium.GeometryInstance({
          id: k.ent,
          geometry: new Cesium.Geometry({
            attributes: { position: new Cesium.GeometryAttribute({ componentDatatype: Cesium.ComponentDatatype.DOUBLE, componentsPerAttribute: 3, values: posArr }) },
            indices: new Uint16Array(idx), primitiveType: Cesium.PrimitiveType.TRIANGLES, boundingSphere: Cesium.BoundingSphere.fromVertices(Array.from(posArr))
          }),
          attributes: { color: Cesium.ColorGeometryInstanceAttribute.fromColor(WARNA_ATAP[w]) }
        }));
      }
      // keterangan di popup
      const d = k.ent.description.getValue ? k.ent.description.getValue() : String(k.ent.description);
      k.ent.description = d.replace("<td>1 (blok)</td>", `<td>2 (atap ${r.tipe}, diperkirakan)</td>`);
      jumlah++;
    }
    if (instances.length) {
      atapPrim = scene.primitives.add(new Cesium.Primitive({
        geometryInstances: instances, asynchronous: false,
        appearance: new Cesium.PerInstanceColorAppearance({ flat: true, translucent: false, closed: false })
      }));
    }
    const cb = document.querySelector('[data-layer="atap"]'); if (cb && atapPrim) atapPrim.show = cb.checked;
    $("statBox").innerHTML += `<br>Atap LOD2: ${jumlah} bangunan`;
    return jumlah;
  }
  await muatBangunan();
  try { bangunAtap(); } catch (e) { console.error("Atap gagal dibuat:", e); }
  // Buka akses untuk hidup.js (fitur tambahan), lalu beri tahu bahwa aplikasi siap
  window.DT = { viewer, scene, CFG, daftar, layers, ambilBase: () => baseLayer };
  setTimeout(() => window.dispatchEvent(new Event("dt-siap")), 0);

  $("cari").addEventListener("change", (e) => {
    const q = e.target.value.trim().toLowerCase();
    const d = daftar.find((x) => x.nama.toLowerCase() === q) || daftar.find((x) => x.nama.toLowerCase().includes(q));
    if (d) { viewer.selectedEntity = d.ent; viewer.flyTo(d.ent, { duration: 1.5, offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-35), 250) }); }
  });

  // ---------- Kontur ----------
  try {
    const k = await Cesium.GeoJsonDataSource.load(CFG.files.kontur, { clampToGround: true, stroke: Cesium.Color.fromCssColorString("#fde68a"), strokeWidth: 1 });
    k.show = false; viewer.dataSources.add(k); layers.kontur = { tipe: "ds", obj: k };
  } catch (e) { console.warn("Kontur belum ada:", e.message || e); }

  // ---------- Kamera ----------
  const pusat = Cesium.Cartesian3.fromDegrees(CFG.center.lon, CFG.center.lat, 0);
  function home() {
    const bs = new Cesium.BoundingSphere(pusat, 1200);
    viewer.camera.flyToBoundingSphere(bs, { duration: 2, offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-40), 2600) });
  }
  function dariAtas() {
    const bs = new Cesium.BoundingSphere(pusat, 1200);
    viewer.camera.flyToBoundingSphere(bs, { duration: 1.5, offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-90), 3200) });
  }
  function miring() {
    const bs = new Cesium.BoundingSphere(pusat, 800);
    viewer.camera.flyToBoundingSphere(bs, { duration: 1.5, offset: new Cesium.HeadingPitchRange(Cesium.Math.toRadians(30), Cesium.Math.toRadians(-25), 1600) });
  }
  let orbit = null, hdg = 0;
  function togglePutar() {
    if (orbit) {
      viewer.clock.onTick.removeEventListener(orbit); orbit = null;
      viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
      $("btnPutar").classList.remove("on"); return;
    }
    const tf = Cesium.Transforms.eastNorthUpToFixedFrame(pusat);
    hdg = viewer.camera.heading;
    const pitch = Cesium.Math.toRadians(-30);
    let last = Date.now();
    orbit = () => {
      const n = Date.now(), dt = (n - last) / 1000; last = n; hdg += dt * 0.1;
      viewer.camera.lookAtTransform(tf, new Cesium.HeadingPitchRange(hdg, pitch, 1800));
    };
    viewer.clock.onTick.addEventListener(orbit);
    $("btnPutar").classList.add("on");
  }
  $("btnHome").onclick = home; $("btnTop").onclick = dariAtas; $("btnMiring").onclick = miring; $("btnPutar").onclick = togglePutar;
  if (dsBangunan.entities.values.length) {
    viewer.zoomTo(dsBangunan.entities, new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-40), 1800));
  } else home();

  // ---------- Toggle layer ----------
  function toggleLayer(k, on) {
    if (k === "atap") { if (atapPrim) atapPrim.show = on; return; }
    if (k === "udara") { dsEnv.entities.getById("udara").show = on; return; }
    if (k === "lalin") { dsEnv.entities.getById("lalin").show = on; return; }
    const l = layers[k]; if (!l) return;
    if (l.tipe === "img") l.obj.show = on; else l.obj.show = on;
    if (k === "slope") $("rampSlope").hidden = !on;
  }
  document.querySelectorAll("[data-layer]").forEach((c) => {
    c.addEventListener("change", () => toggleLayer(c.dataset.layer, c.checked));
  });
  ["hillshade", "slope"].forEach((k) => { if (layers[k]) layers[k].obj.show = false; });
  $("exag").addEventListener("input", (e) => { globe.terrainExaggeration = Number(e.target.value); $("exagVal").textContent = e.target.value; });
  $("opaOrtho").addEventListener("input", (e) => { if (layers.ortho) layers.ortho.obj.alpha = Number(e.target.value); });


  // ---------- Matahari & waktu (data -> 3D) ----------
  // Elevasi matahari di AOI dihitung dari tanggal + jam, lalu dipakai untuk menerangi / menggelapkan seluruh scene.
  // Penggelapan malam dikerjakan di dalam Cesium (post-process), bukan overlay CSS, supaya lampu jendela (warna amber murni, lihat jendela.js) tetap menyala.
  const tintWaktu = new Cesium.Cartesian3(1, 1, 1);
  scene.postProcessStages.add(new Cesium.PostProcessStage({
    fragmentShader:
      "uniform sampler2D colorTexture;\n" +
      "uniform vec3 u_tint;\n" +
      "in vec2 v_textureCoordinates;\n" +
      "void main() {\n" +
      "  vec4 c = texture(colorTexture, v_textureCoordinates);\n" +
      "  float lampu = smoothstep(0.6, 0.95, c.r) * smoothstep(0.25, 0.5, c.g) * (1.0 - smoothstep(0.1, 0.3, c.b));\n" +
      "  out_FragColor = vec4(mix(c.rgb * u_tint, c.rgb, lampu), c.a);\n" +
      "}",
    uniforms: { u_tint: () => tintWaktu }
  }));

  function elevasiMatahari(tgl) {
    const rad = Math.PI / 180, lat = CFG.center.lat * rad, lon = CFG.center.lon;
    const N = Math.floor((tgl - Date.UTC(tgl.getUTCFullYear(), 0, 0)) / 864e5);
    const B = 2 * Math.PI * (N - 81) / 364;
    const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B); // menit
    const dek = 23.45 * rad * Math.sin(2 * Math.PI * (284 + N) / 365);
    const utcJam = tgl.getUTCHours() + tgl.getUTCMinutes() / 60;
    const H = 15 * rad * (utcJam + lon / 15 + eot / 60 - 12);
    return Math.asin(Math.sin(lat) * Math.sin(dek) + Math.cos(lat) * Math.cos(dek) * Math.cos(H)) / rad;
  }

  let waktuTerakhir = null;
  window.dtRefreshWaktu = () => { if (waktuTerakhir) terapkanWaktu(waktuTerakhir[0], waktuTerakhir[1]); };
  function terapkanWaktu(tgl, jam) {
    waktuTerakhir = [tgl, jam];
    const el = elevasiMatahari(tgl);
    const t = Math.min(1, Math.max(0, (el + 6) / 18)); // -6° (gelap) .. 12° (terang penuh)
    const f = t * t * (3 - 2 * t);
    const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
    const malam = [52, 64, 112], terang = [255, 255, 255], hangat = [255, 200, 150];
    let c = mix(malam, terang, f);
    c = mix(c, hangat, Math.sin(Math.PI * f) * 0.35); // semburat senja / fajar
    const mendung = (window.dtCuaca && window.dtCuaca.awan) || 0; // awan menggelapkan sedikit
    c = c.map((v) => Math.round(v * (1 - 0.25 * mendung)));
    tintWaktu.x = c[0] / 255; tintWaktu.y = c[1] / 255; tintWaktu.z = c[2] / 255;
    window.dtWaktu = { f, el };
    window.dispatchEvent(new CustomEvent("dt-waktu", { detail: window.dtWaktu }));
    globe.baseColor = Cesium.Color.fromCssColorString("#2b2f36");
    let fasa;
    if (f <= 0) fasa = "Malam";
    else if (f < 1) fasa = jam < 12 ? "Fajar" : "Senja";
    else fasa = jam < 10 ? "Pagi" : jam < 15 ? "Siang" : "Sore";
    const e = $("fasaHari"); if (e) e.textContent = fasa + " · matahari " + (el >= 0 ? "di atas" : "di bawah") + " horizon (" + el.toFixed(0) + "°)";
  }

  function setJamWITA(jam) {
    const n = new Date(); const h = Math.floor(jam), m = Math.round((jam - h) * 60);
    const utc = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate(), h - 8, m);
    viewer.clock.currentTime = Cesium.JulianDate.fromDate(new Date(utc));
    $("jamVal").textContent = String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
    terapkanWaktu(new Date(utc), jam);
  }
  // pencahayaan matahari di terrain/langit aktif sejak awal; Lambert diperkuat supaya pagi & sore tetap terang
  globe.lambertDiffuseMultiplier = 3.0;
  globe.vertexShadowDarkness = 0.4;
  globe.enableLighting = true; $("chkSun").checked = true;
  (function () {
    const n = new Date(); const wita = (n.getUTCHours() + 8) % 24 + n.getUTCMinutes() / 60;
    $("jamSun").value = Math.round(wita * 2) / 2; viewer.clock.shouldAnimate = false; setJamWITA(Number($("jamSun").value));
  })();
  $("jamSun").addEventListener("input", (e) => setJamWITA(Number(e.target.value)));
  $("chkSun").addEventListener("change", (e) => { globe.enableLighting = e.target.checked; });
  $("chkShadow").addEventListener("change", (e) => { viewer.shadows = e.target.checked; viewer.terrainShadows = e.target.checked ? Cesium.ShadowMode.RECEIVE_ONLY : Cesium.ShadowMode.DISABLED; });

  // ---------- Alat ukur ----------
  const dsUkur = new Cesium.CustomDataSource("ukur"); viewer.dataSources.add(dsUkur);
  let ukurAktif = false, titik = [], garis = null;
  const handler = new Cesium.ScreenSpaceEventHandler(scene.canvas);
  function posisiKlik(pos) {
    const r = viewer.camera.getPickRay(pos);
    return scene.globe.pick(r, scene) || null;
  }
  function jarak(pts) { let d = 0; for (let i = 1; i < pts.length; i++) d += Cesium.Cartesian3.distance(pts[i - 1], pts[i]); return d; }
  function perbaruiUkur() {
    $("hasilUkur").textContent = titik.length > 1 ? tr("total") + ": " + jarak(titik).toFixed(1) + " m" : (ukurAktif ? tr("ukur_on") : "");
  }
  $("btnUkur").onclick = () => {
    ukurAktif = !ukurAktif; $("btnUkur").classList.toggle("on", ukurAktif); perbaruiUkur();
  };
  $("btnHapusUkur").onclick = () => { dsUkur.entities.removeAll(); titik = []; garis = null; $("hasilUkur").textContent = ""; };
  handler.setInputAction((m) => {
    if (!ukurAktif) return;
    const p = posisiKlik(m.position); if (!p) return;
    titik.push(p);
    dsUkur.entities.add({ position: p, point: { pixelSize: 7, color: Cesium.Color.YELLOW, disableDepthTestDistance: Number.POSITIVE_INFINITY } });
    if (!garis) garis = dsUkur.entities.add({ polyline: { positions: new Cesium.CallbackProperty(() => titik, false), width: 3, material: Cesium.Color.YELLOW, depthFailMaterial: Cesium.Color.YELLOW } });
    perbaruiUkur();
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  handler.setInputAction(() => { if (ukurAktif) { ukurAktif = false; $("btnUkur").classList.remove("on"); perbaruiUkur(); titik = []; garis = null; } }, Cesium.ScreenSpaceEventType.RIGHT_CLICK);
  // koordinat kursor
  handler.setInputAction((m) => {
    const p = posisiKlik(m.endPosition); if (!p) return;
    const c = Cesium.Cartographic.fromCartesian(p);
    $("koord").textContent = Cesium.Math.toDegrees(c.latitude).toFixed(5) + ", " + Cesium.Math.toDegrees(c.longitude).toFixed(5) + "  |  " + c.height.toFixed(1) + " m";
  }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

  // ---------- Data real-time ----------
  const dsEnv = new Cesium.CustomDataSource("env"); viewer.dataSources.add(dsEnv);
  dsEnv.entities.add({ id: "udara" });
  dsEnv.entities.add({ id: "lalin" });
  const { lat, lon } = CFG.center;
  const wmo = (n) => (n == null ? "-" : n);

  function spark(svgId, vals, warna) {
    const svg = $(svgId); const v = vals.filter((x) => x != null && isFinite(x));
    if (v.length < 2) { svg.innerHTML = ""; return; }
    const mn = Math.min(...v), mx = Math.max(...v), sp = mx - mn || 1;
    const pts = vals.map((x, i) => (x == null ? null : [(i / (vals.length - 1)) * 200, 36 - ((x - mn) / sp) * 32]));
    const d = pts.filter(Boolean).map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    const now = (vals.length - 1) / 2;
    svg.innerHTML = `<path d="${d}" fill="none" stroke="${warna}" stroke-width="2"/>` +
      `<line x1="${(now / (vals.length - 1)) * 200}" x2="${(now / (vals.length - 1)) * 200}" y1="0" y2="40" stroke="#94a3b8" stroke-dasharray="2 3"/>`;
  }

  async function ambilCuaca() {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,wind_direction_10m,wind_gusts_10m,cloud_cover,surface_pressure,is_day&hourly=temperature_2m&daily=sunrise,sunset,uv_index_max,precipitation_probability_max&past_hours=12&forecast_hours=13&forecast_days=1&timezone=auto`;
    const j = await (await fetch(u)).json();
    if (!j.current) throw new Error("respon Open-Meteo kosong");
    const c = j.current, d = j.daily || {};
    $("vTemp").textContent = c.temperature_2m + " °C";
    $("vHum").textContent = c.relative_humidity_2m + " %";
    $("vWind").textContent = c.wind_speed_10m + " km/j";
    $("vRain").textContent = c.precipitation + " mm";
    $("vPres").textContent = Math.round(c.surface_pressure) + " hPa";
    $("vCloud").textContent = c.cloud_cover + " %";
    $("vWdir").textContent = arahMata(c.wind_direction_10m) + " " + Math.round(c.wind_direction_10m) + "°";
    $("arrow").style.transform = `rotate(${(c.wind_direction_10m + 90) % 360}deg)`; // panah menunjuk ke arah angin BERTIUP
    $("vGust").textContent = c.wind_gusts_10m + " km/j";
    $("vPop").textContent = d.precipitation_probability_max ? d.precipitation_probability_max[0] + " %" : "-";
    $("vUv").textContent = d.uv_index_max ? d.uv_index_max[0] : "-";
    const jam = (s) => (s ? String(s).slice(11, 16) : "-");
    $("vSunrise").textContent = d.sunrise ? jam(d.sunrise[0]) : "-";
    $("vSunset").textContent = d.sunset ? jam(d.sunset[0]) : "-";
    spark("chTemp", j.hourly.temperature_2m, "#38bdf8");
    // data -> tampilan 3D: langit lebih redup kalau berawan / hujan
    if (scene.skyAtmosphere) scene.skyAtmosphere.brightnessShift = -(c.cloud_cover / 100) * 0.25 - (c.precipitation > 0 ? 0.1 : 0);
    return c;
  }
  const arahMata = (d) => ["U", "TL", "T", "TG", "S", "BD", "B", "BL"][Math.round(d / 45) % 8];
  const katAqi = (a) => a == null ? "-" : a <= 50 ? "Baik" : a <= 100 ? "Sedang" : a <= 150 ? "Sensitif" : a <= 200 ? "Tidak sehat" : "Berbahaya";
  const warnaAqi = (a) => a == null ? "#9ca3af" : a <= 50 ? "#22c55e" : a <= 100 ? "#eab308" : a <= 150 ? "#f97316" : a <= 200 ? "#ef4444" : "#a21caf";
  async function ambilUdara() {
    const u = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm2_5,pm10,us_aqi&hourly=pm2_5&past_hours=12&forecast_hours=13&timezone=auto`;
    const j = await (await fetch(u)).json();
    const c = j.current;
    $("vPm25").textContent = wmo(c.pm2_5) + " µg/m³";
    $("vPm10").textContent = wmo(c.pm10) + " µg/m³";
    $("vAqi").textContent = wmo(c.us_aqi);
    $("vAqiCat").textContent = katAqi(c.us_aqi);
    spark("chPm", j.hourly.pm2_5, warnaAqi(c.us_aqi));
    const ent = dsEnv.entities.getById("udara");
    ent.position = Cesium.Cartesian3.fromDegrees(lon, lat, 150);
    ent.point = { pixelSize: 16, color: Cesium.Color.fromCssColorString(warnaAqi(c.us_aqi)), outlineColor: Cesium.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY };
    ent.label = { text: "AQI " + wmo(c.us_aqi), font: "13px sans-serif", pixelOffset: new Cesium.Cartesian2(0, -24), fillColor: Cesium.Color.WHITE, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE, disableDepthTestDistance: Number.POSITIVE_INFINITY };
    // kabut tipis menurut PM2.5
    scene.fog.density = 0.0002 + Math.min(c.pm2_5 || 0, 150) * 0.0000015;
    return c;
  }
  async function ambilLalin() {
    const tp = CFG.trafficPoint;
    let url;
    if (CFG.trafficProxy) url = `${CFG.trafficProxy}?lat=${tp.lat}&lon=${tp.lon}`;
    else if (CFG.tomtomKey && !/^ISI_/.test(CFG.tomtomKey))
      url = `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/16/json?point=${tp.lat},${tp.lon}&key=${CFG.tomtomKey}`;
    else throw new Error("API key TomTom belum diisi");
    const r = await fetch(url); if (!r.ok) throw new Error("TomTom " + r.status);
    const d = (await r.json()).flowSegmentData;
    const rasio = d.freeFlowSpeed ? d.currentSpeed / d.freeFlowSpeed : 1;
    const kond = rasio > 0.8 ? "Lancar" : rasio > 0.5 ? "Padat" : "Macet";
    const warna = rasio > 0.8 ? "#22c55e" : rasio > 0.5 ? "#eab308" : "#ef4444";
    $("vSpeed").textContent = d.currentSpeed + " / " + d.freeFlowSpeed + " km/j";
    $("vTraffic").textContent = kond;
    const pts = (d.coordinates && d.coordinates.coordinate) || [];
    const ent = dsEnv.entities.getById("lalin");
    if (pts.length > 1) {
      ent.polyline = { positions: Cesium.Cartesian3.fromDegreesArray(pts.flatMap((p) => [p.longitude, p.latitude])), width: 7, clampToGround: true, material: Cesium.Color.fromCssColorString(warna) };
    }
    return d;
  }

  async function ambilGempa() {
    const url = CFG.gempaProxy || CFG.gempaUrl || "https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json";
    let r;
    try { r = await fetch(url); } catch (e) { throw new Error("BMKG diblokir browser (CORS). Pakai proxy: isi gempaProxy di config.js"); }
    if (!r.ok) throw new Error("BMKG " + r.status);
    const d = await r.json();
    const g = (d.Infogempa && d.Infogempa.gempa) || d.gempa || d;
    const [glat, glon] = String(g.Coordinates || "").split(",").map(Number);
    $("vMag").textContent = g.Magnitude ? "M " + g.Magnitude : "-";
    $("vDep").textContent = g.Kedalaman || "-";
    $("vGTime").textContent = (g.Tanggal || "") + " " + (g.Jam || "");
    $("vGWil").textContent = g.Wilayah || "";
    if (isFinite(glat) && isFinite(glon)) {
      const R = 6371, rad = Math.PI / 180;
      const dl = (glat - lat) * rad, dn = (glon - lon) * rad;
      const h = Math.sin(dl / 2) ** 2 + Math.cos(lat * rad) * Math.cos(glat * rad) * Math.sin(dn / 2) ** 2;
      $("vGDist").textContent = Math.round(2 * R * Math.asin(Math.sqrt(h))) + " km";
    }
    return g;
  }

  async function perbarui() {
    setStatus("wait", tr("memuat")); $("vStatus").textContent = "";
    const hasil = await Promise.allSettled([ambilCuaca(), ambilUdara(), ambilLalin(), ambilGempa()]);
    const gagal = hasil.map((h, i) => (h.status === "rejected" ? ["Cuaca", "Udara", "Lalin", "Gempa"][i] + ": " + (h.reason.message || h.reason) : null)).filter(Boolean);
    $("vUpdated").textContent = new Date().toLocaleTimeString("id-ID");
    $("vStatus").textContent = gagal.join(" • ");
    // cuaca & udara = 2 API wajib; lalin opsional-hijau
    setStatus(hasil[0].status === "fulfilled" && hasil[1].status === "fulfilled" ? "ok" : "err", gagal.length === 0 ? tr("online") : tr("sebagian"));
  }
  $("btnRefresh").onclick = perbarui;
  perbarui();
  setInterval(perbarui, (CFG.refreshMinutes || 5) * 60 * 1000);
})();
