// config.js — SEMUA pengaturan yang perlu kamu ganti ada di file ini.
const CONFIG = {
  // Token dari Cesium ion (Access Tokens). Buat token baca-saja dan batasi URL-nya.
  ionToken:"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJub25jZSI6IjZnNlpiajBEMV9Zdl8xVTQiLCJqdGkiOiIzM2NlNDJjZC1kMWZhLTRkMDEtOTcxNy00MmNiOTFiNzEzZjMiLCJpZCI6NTY3ODcyLCJzdWIiOiJicmlnaXR0YWR5YWhheXVhcmphbnRpIiwiaXNzIjoiaHR0cHM6Ly9hcGkuY2VzaXVtLmNvbSIsImF1ZCI6ImRpZ2l0YWwtdHdpbi1pa24iLCJpYXQiOjE3OTc0MTQzNDh9.OyTP0TnEAPKRIKWBSDM4Nz1KHucS7A7vs6D83UyE_CU",

  // Asset ID dari Cesium ion (angka yang tampil di daftar "My Assets").
  // Isi 0 kalau layer itu belum ada -> layer dilewati.
  assets: {
    terrain: 6255466,    // DTM yang diunggah sebagai Terrain
    ortho: 6255531,      // Orthophoto (imagery)
    hillshade: 6255475,  // Hillshade berwarna/abu-abu (imagery, opsional)
    slope: 6255479       // Slope berwarna (imagery, opsional)
  },

  // Titik tengah AOI (WGS84, derajat desimal). GANTI dengan koordinat AOI-mu.
  center: { lat: -0.9726, lon: 116.7092 },

  // File data hasil olahan (ditaruh di folder data/)
  files: {
    bangunan: "data/bangunan.geojson",
    kontur: "data/kontur.geojson"
  },

  // TomTom Traffic: API key + titik yang berada di/dekat JALAN di dalam AOI
  tomtomKey: "",
  trafficPoint: { lat: -0.962760, lon: 116.699664 },
  // Opsional (tingkat lanjut): isi "/api/traffic" kalau memakai proxy Vercel supaya key tidak terlihat publik
  trafficProxy: "/api/traffic",
  tileProxy: "/api/tomtomTile",
  gempaProxy: "/api/gempa",


  refreshMinutes: 1
};