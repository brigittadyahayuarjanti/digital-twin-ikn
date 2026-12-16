// fitur.js — tata letak panel, tab, gedung utama, mode senja, data dinamis
window.addEventListener("dt-siap", () => {
  const { viewer, CFG, daftar } = window.DT, $ = (id) => document.getElementById(id);
  const kiri = $("panelKiri"), kanan = $("panelKanan");
  const el = (tag, html, cls) => { const e = document.createElement(tag); e.innerHTML = html; if (cls) e.className = cls; return e; };

  // legenda masuk panel kiri supaya tidak menabrak; tiap judul bisa dilipat
  kiri.appendChild($("legenda")); $("legenda").classList.remove("panel");
  kiri.querySelectorAll("h3").forEach((h) => {
    h.classList.add("lipat");
    h.onclick = () => { const tutup = h.classList.toggle("tutup"); for (let n = h.nextElementSibling; n && n.tagName !== "H3"; n = n.nextElementSibling) n.style.display = tutup ? "none" : ""; };
    if (/Matahari|Alat|Statistik/.test(h.textContent)) h.click();
  });
  const bp = el("button", "Lapisan", "chip"); $("kamera").prepend(bp);
  bp.onclick = () => kiri.classList.toggle("sembunyi");

  // kartu dinamis baru
  const foot = kanan.querySelector(".foot");
  const prak = el("div", '<div class="card-h"><span>6 jam ke depan</span><small>Open-Meteo</small></div><div class="jam" id="prak">Memuat</div><small class="cap">Suhu dan peluang hujan</small>', "card");
  const sim = el("div", '<div class="card-h"><span>Arus di peta</span><small>Simulasi</small></div><div class="grid"><div><small>Bergerak</small><b id="sGerak">-</b></div><div><small>Menunggu</small><b id="sAntre">-</b></div></div>', "card");
  kanan.insertBefore(prak, foot); kanan.insertBefore(sim, foot);
  setInterval(() => { const s = window.DT_SIM; if (s) { $("sGerak").textContent = s.gerak; $("sAntre").textContent = s.antre; } }, 1000);

  // keterangan waktu di kartu cuaca & udara: kapan terakhir dicek
  const atas = [...kanan.querySelectorAll(".card")].slice(0, 2).map((c) => c.appendChild(el("small", "", "cap")));
  let cek = Date.now(), jamData = "";
  new MutationObserver(() => { cek = Date.now(); }).observe($("vUpdated"), { childList: true });
  setInterval(() => atas.forEach((a) => { a.textContent = `Dicek ${Math.round((Date.now() - cek) / 1000)} detik lalu${jamData}`; }), 1000);
  async function prakiraan() {
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${CFG.center.lat}&longitude=${CFG.center.lon}&current=temperature_2m&hourly=temperature_2m,precipitation_probability&forecast_hours=7&timezone=Asia%2FMakassar`, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json(), h = j.hourly;
      jamData = `, data model pukul ${j.current.time.slice(11)} WITA`;
      $("prak").innerHTML = h.time.slice(1, 7).map((t, i) => `<div>${t.slice(11, 13)}.00<b>${Math.round(h.temperature_2m[i + 1])}°</b>${h.precipitation_probability[i + 1]}%</div>`).join("");
    } catch (e) { $("prak").textContent = "Gagal memuat"; }
  }
  prakiraan(); setInterval(prakiraan, 5 * 60000); $("btnRefresh").addEventListener("click", prakiraan);

  // tab panel kanan supaya rapi
  const nama = ["Cuaca", "Udara & air", "Gempa", "Lalin"];
  const cards = [...kanan.querySelectorAll(".card")].map((c) => {
    const t = c.querySelector(".card-h span").textContent;
    c.dataset.tab = /Gempa/.test(t) ? 2 : /Lalu|Arus/.test(t) ? 3 : /Kualitas|debit/.test(t) ? 1 : 0; return c;
  });
  const tab = el("div", nama.map((n, i) => `<button data-i="${i}">${n}</button>`).join(""));
  tab.id = "tab"; kanan.querySelector("h3").after(tab);
  const pilih = (i) => { cards.forEach((c) => { c.hidden = c.dataset.tab != i; }); tab.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.i == i)); };
  tab.onclick = (e) => { if (e.target.dataset.i) pilih(e.target.dataset.i); };
  pilih(0);
});
