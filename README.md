# Digital Twin KIPP IKN

Aplikasi WebGIS 3D (CesiumJS) — terrain DTM, orthophoto, bangunan LOD1, dan data real-time (Open-Meteo cuaca + kualitas udara, TomTom lalu lintas).

## Fitur
- Header + status data hidup, pencarian bangunan, bahasa ID/EN
- Peta dasar: OSM / gelap / terang / polos
- Layer: ortho, bangunan 3D, hillshade, slope, kontur, marker AQI, segmen lalu lintas
- Legenda, tombol kamera (beranda, atas, miring, putar), alat ukur jarak, koordinat kursor
- Grafik mini suhu dan PM2.5 (12 jam lalu s.d. 12 jam ke depan)
- Popup bangunan (id, jenis, tinggi, elevasi dasar, puncak)

## Cara jalan lokal
1. Isi `config.js` (ionToken, Asset ID, tomtomKey, trafficPoint).
2. Taruh `bangunan.geojson` (+ `kontur.geojson`) di folder `data/`.
3. Terminal: `cd` ke folder ini, lalu `python -m http.server 8080`
4. Buka http://localhost:8080 (tekan Ctrl+F5 setelah mengubah file).

## Deploy
Vercel (static). Tambahkan URL Vercel ke Allowed URLs token Cesium ion.
Supaya key TomTom tidak terlihat publik: pakai `api/traffic.js`, set env `TOMTOM_KEY` di Vercel, lalu isi `trafficProxy: "/api/traffic"` dan kosongkan `tomtomKey`.

## Catatan
Datum vertikal LiDAR tidak diketahui (VERT_DATUM unknown); tinggi dianggap MSL. Bangunan = LOD1.
Data © OpenStreetMap contributors, CARTO, Open-Meteo, TomTom, Cesium ion.

## Cara paling mudah menjalankan
Klik dua kali `jalankan.bat` (butuh Python di PATH; kalau gagal, buka Miniforge Prompt, `cd` ke folder ini, `python -m http.server 8080`).
Di pojok kanan atas header harus ada label **v3**. Kalau tidak ada, browser masih membaca file lama (tutup semua tab, Ctrl+Shift+R).

## LOD2 atap (prosedural)
- Otomatis untuk SEMUA jenis bangunan yang hampir persegi panjang (tinggi < 40 m). Untuk membatasi hanya Hunian, tambahkan di config.js: atap: { semuaJenis: false, tinggiMaks: 15 }.
- Atur manual lewat kolom baru `atap` di QGIS: `pelana`, `limas`, atau `datar` (lewati). Kosong = otomatis.
- Hitungan bentuk ada di `atap.js` (fungsi murni, mudah dibaca). Kemiringan default 28 derajat.
- Atap adalah perkiraan dari footprint, bukan hasil ukuran point cloud. Tulis begitu di laporan.

## v5: data tambahan
- Cuaca lanjutan (Open-Meteo): tekanan, tutupan awan, arah dan hembusan angin, peluang hujan, UV maks, matahari terbit/terbenam.
- Gempa terbaru (BMKG): magnitudo, kedalaman, waktu, wilayah, jarak dari titik tengah. Wajib mencantumkan BMKG sebagai sumber.
  Kalau browser memblokir (CORS), deploy ke Vercel dan isi `gempaProxy: "/api/gempa"` di config.js.
- Data -> 3D: kecerahan langit mengikuti tutupan awan/hujan; panel Matahari mengatur pencahayaan dan jam (WITA). Bayangan berat untuk laptop lemah, nyalakan seperlunya.

## v6: IKN hidup (hidup.js)
- Tur otomatis: kamera terbang mengelilingi 6 bangunan tertinggi (klik lagi untuk berhenti).
- Siklus hari: jam matahari berjalan otomatis (menyalakan pencahayaan).
- Kendaraan simulasi: titik bergerak di jalan OSM (Overpass API). INI ILUSTRASI, bukan data kendaraan nyata; kecepatannya diskalakan dengan rasio kecepatan TomTom bila ada. Tulis begitu di laporan dan video.
- Warna bangunan menurut jenis atau menurut tinggi (dengan legenda gradien).
- Tooltip nama dan tinggi saat kursor di atas bangunan, jam WITA di header.
- Opsional di config.js: kendaraan: { jumlah: 50 }
- Semua fitur ini ada di hidup.js; kalau error, aplikasi utama tetap jalan (cek Console).

## v7: lalu lintas semua jalan
- Layer "Lalu lintas semua jalan" memakai TomTom Raster Flow Tiles (warna per ruas: hijau lancar, kuning/merah padat). Hanya ruas yang punya data TomTom yang berwarna.
- Saat deploy: pakai proxy tile supaya key tersembunyi dan hasil di-cache: di config.js isi `tileProxy: "/api/tomtomTile"` dan kosongkan `tomtomKey`.
- Zoom panggilan segmen sudah 16 (bukan 10).

## v8 — Jalan & lalu lintas
Field opsional di config.js (kosong = fitur tidak aktif, aplikasi tetap jalan):
Jaringan jalan OSM selalu tampil tanpa key. Kendaraan di hidup.js adalah simulasi (ilustrasi).

## v9
- Kendaraan simulasi sekarang model 3D mobil & motor (folder `models/`), menghadap arah jalan. Tetap ILUSTRASI. Opsional di config.js: `kendaraan: { jumlah: 50, porsiMotor: 0.4 }`.
- `tambahan.js`: data API tanpa key.
  - Gempa sekitar IKN dari USGS (radius & hari bisa diatur: `gempaRadiusKm`, `gempaHari`, `gempaMinMag` di config.js), dengan titik di peta.
  - Hujan 7 hari terakhir & prakiraan 7 hari (Open-Meteo), debit sungai model GloFAS (Open-Meteo Flood API; estimasi model, bukan peringatan resmi).
- Semua data cuaca, udara, gempa BMKG, USGS, hujan, banjir memakai API langsung dari browser.

## v20 — tab "Analisis" (panel kanan)
- **Analisis bangunan:** warna menurut tinggi; jam sinar matahari langsung di atap (halangan = bangunan lain, hari ini); simulasi banjir (muka air naik dari titik terendah, hitung bangunan terdampak & luas genangan; model sederhana, ilustrasi).
- **Profil & ukur:** profil elevasi (grafik, kemiringan rata-rata/maks, geser kursor di grafik untuk melihat titiknya di peta), ukur luas, beda tinggi (klik tanah lalu atap).
- **Lainnya:** cuaca & jam otomatis (hujan/kabut/petir/awan dari Open-Meteo), bandingkan ortho ↔ peta dasar (geser), foto peta PNG.
- Lampu rumah malam: `jendela.js`. Bayangan gedung: centang "Bayangan" di panel kiri.
