# Digital Twin IKN — Kawasan Inti Pusat Pemerintahan
 
Aplikasi WebGIS 3D berbasis **CesiumJS** untuk kawasan inti pusat pemerintahan Ibu Kota Nusantara (IKN): terrain, orthophoto, bangunan 3D, data lingkungan real-time, dan analisis spasial sederhana. Dibuat sebagai bagian dari tantangan KIPP IKN Digital Twin.
 
**Demo:** https://digital-twin-ikn-ivory.vercel.app
 
## Fitur
 
### Data spasial
- Terrain DTM, orthophoto, hillshade, slope, dan kontur (dari Cesium ion dan data lokal)
- Bangunan 3D dengan atribut: id, nama, jenis, tinggi, elevasi dasar; popup saat diklik
- Atap prosedural (LOD2 perkiraan): pelana atau limas dihitung otomatis dari footprint
 
### Data real-time
- Cuaca dan kualitas udara: Open-Meteo (suhu, kelembapan, angin, hujan, tekanan, tutupan awan, UV, PM2.5); grafik mini 12 jam lalu s.d. 12 jam ke depan
- Lalu lintas: TomTom (kecepatan segmen) dan tile arus lalu lintas
- Gempa: BMKG dan USGS (sekitar IKN)
- Hujan 7 hari terakhir dan prakiraan 7 hari; debit sungai model GloFAS (Open-Meteo Flood API; estimasi model, bukan peringatan resmi)
 
### Analisis (tab "Analisis")
- Warna bangunan menurut tinggi
- Jam sinar matahari langsung di atap (halangan = bangunan lain, untuk hari ini)
- Simulasi banjir: muka air dinaikkan dari titik terendah terrain (DTM), dihitung jumlah bangunan terdampak dan luas genangan. Model sederhana (bathtub), hanya ilustrasi
- Profil elevasi (kemiringan rata-rata dan maksimum), ukur luas, beda tinggi
- Bandingkan orthophoto dengan peta dasar (geser) dan simpan foto peta PNG
 
### Visual dan interaksi
- Peta dasar: OSM, gelap, terang, polos
- Pencahayaan matahari, siklus hari, bayangan, dan lampu jendela malam hari
- Tur otomatis kamera, pencarian bangunan, bahasa ID/EN, alat ukur jarak, koordinat kursor
- Kendaraan simulasi (model 3D mobil dan motor) bergerak di jaringan jalan OSM. **Ini ilustrasi, bukan data kendaraan nyata**
 
## Menjalankan di komputer sendiri
1. Isi `config.js`: `ionToken` (token Cesium ion) dan Asset ID.
2. Buat `config.lokal.js` (tidak ikut Git, sudah ada di `.gitignore`) untuk key rahasia:
   ```js
   Object.assign(CONFIG, {
     tomtomKey: "KEY_TOMTOM_KAMU",
     trafficProxy: "",
     tileProxy: "",
     gempaProxy: ""
   });
   ```
3. Taruh `bangunan.geojson` (dan opsional `kontur.geojson`) di folder `data/`.
4. Jalankan server lokal dari folder ini: `python -m http.server 8080`, atau klik dua kali `jalankan.bat`.
5. Buka http://localhost:8080 lalu tekan Ctrl+Shift+R setelah mengubah file.
 
## Deploy (Vercel)
1. Push repo ke GitHub, lalu impor di Vercel (preset **Other**).
2. Di **Settings → Environment Variables**, tambahkan `TOMTOM_KEY`.
3. Di `config.js`, kosongkan `tomtomKey` dan isi `trafficProxy: "/api/traffic"`, `tileProxy: "/api/tomtomTile"`, `gempaProxy: "/api/gempa"`. Proxy ada di folder `api/` sehingga key tidak terlihat di browser.
4. Tambahkan alamat Vercel ke **Allowed URLs** token Cesium ion (alamat persis, tanpa garis miring di akhir).
 
## Keamanan
- Jangan menaruh key TomTom atau key lain di `config.js` maupun repo.
- Token Cesium ion memang terlihat di browser, jadi batasi dengan scope `assets:read` dan Allowed URLs.
 
## Struktur singkat
| Berkas | Fungsi |
|---|---|
| `index.html`, `style.css` | Halaman dan tampilan |
| `config.js` | Pengaturan (aman untuk dipublikasikan) |
| `app.js` | Aplikasi utama: peta, layer, panel data real-time |
| `atap.js` | Hitungan bentuk atap prosedural |
| `hidup.js`, `simulasi.js`, `surya.js`, `jendela.js` | Tur, kendaraan, matahari, lampu jendela |
| `tambahan.js`, `fitur.js` | Data tambahan (USGS, hujan, debit sungai) dan fitur pendukung |
| `analisis.js` | Tab Analisis (banjir, sinar matahari, profil, ukur) |
| `api/` | Proxy Vercel untuk TomTom dan BMKG |
| `data/` | Data hasil olahan (`bangunan.geojson`) |
| `models/` | Model 3D kendaraan |
 
## Atap prosedural
- Otomatis untuk bangunan yang hampir persegi panjang dengan tinggi di bawah 40 m. Bisa diatur lewat `atap: { semuaJenis, tinggiMaks }` di `config.js`.
- Bisa ditentukan manual lewat kolom `atap` di data (`pelana`, `limas`, atau `datar`); kosong berarti otomatis.
- Atap adalah perkiraan dari footprint, bukan hasil ukur point cloud.
 
## Keterbatasan
- Datum vertikal LiDAR tidak diketahui (`VERT_DATUM unknown`); tinggi dianggap MSL.
- Atap bangunan adalah estimasi, bukan hasil ukur.
- Kendaraan di peta adalah simulasi.
- Data lalu lintas TomTom di area IKN tipis; hanya ruas yang punya data yang berwarna.
- Simulasi banjir adalah model sederhana tanpa aliran air, hujan, atau kapasitas sungai.
- Bayangan bangunan berat untuk laptop dengan spesifikasi rendah; nyalakan seperlunya.
 
## Sumber data
Data © OpenStreetMap contributors, CARTO, Open-Meteo, TomTom, BMKG, USGS, Cesium ion.
