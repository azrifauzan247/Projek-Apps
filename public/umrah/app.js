/* Panduan Umrah — Mantop Travel Ipoh
   App statik, berfungsi tanpa internet. Data jemaah disimpan dalam telefon sendiri
   (localStorage untuk teks, IndexedDB untuk gambar dokumen). */
(function () {
  "use strict";
  const D = window.UMRAH_DATA;
  const KEY = "mantop-umrah-v1";
  const $ = (s, el = document) => el.querySelector(s);
  const view = $("#view");

  /* ================= Utiliti ================= */
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => ymd(new Date());
  const HARI = ["Ahd", "Isn", "Sel", "Rab", "Kha", "Jum", "Sab"];
  const BULAN = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];
  const fmtDate = (s) => { if (!s) return ""; const [y, m, d] = s.split("-").map(Number); return `${d} ${BULAN[m - 1]} ${y}`; };
  const fmtTs = (t) => { const d = new Date(t); return `${d.getDate()} ${BULAN[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const rm = (n) => "RM " + (Math.round(n * 100) / 100).toLocaleString("ms-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = (v) => { const n = parseFloat(String(v).replace(",", ".")); return isFinite(n) ? n : 0; };

  function toast(msg) {
    const t = document.createElement("div");
    t.className = "toast"; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  /* ================= Simpanan ================= */
  function defaults() {
    const checklist = [];
    Object.entries(D.checklist).forEach(([cat, items]) => items.forEach((text) => checklist.push({ id: uid(), cat, text, done: false })));
    return {
      profil: { nama: "" },
      checklist,
      amal: {},          // { "2026-12-05": { subuh: true, quran: 4, ... } }
      doa: [],           // { id, nama, hajat, tel, done, doneAt, tempat }
      belanja: [],       // { id, tarikh, ket, kat, jumlah, mata }
      kadar: 1.2,        // 1 SAR = ? MYR
      bajet: 0,          // RM
      dok: {},           // medan maklumat penting
      arSize: 26,
      counters: {},
      jadual: [],        // { id, tarikh, masa, aktiviti, lokasi, catatan, done }
    };
  }
  let S;
  try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || "null") || {}); }
  catch (e) { S = defaults(); }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast("Ruang simpanan penuh. Muat turun sandaran dan padam sebahagian data."); }
  }
  document.documentElement.style.setProperty("--ar-size", S.arSize + "px");

  /* IndexedDB untuk gambar dokumen */
  const idb = (() => {
    let p;
    const open = () => p || (p = new Promise((res, rej) => {
      const r = indexedDB.open("mantop-umrah", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("files", { keyPath: "id" });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => {
      const db = await open();
      return new Promise((res, rej) => {
        const t = db.transaction("files", mode); const st = t.objectStore("files");
        const out = fn(st);
        t.oncomplete = () => res(out && "result" in out ? out.result : undefined);
        t.onerror = () => rej(t.error);
      });
    };
    return {
      all: () => tx("readonly", (s) => s.getAll()),
      put: (o) => tx("readwrite", (s) => s.put(o)),
      del: (id) => tx("readwrite", (s) => s.delete(id)),
      clear: () => tx("readwrite", (s) => s.clear()),
    };
  })();

  function compressImage(file, max = 1600, q = 0.75) {
    return new Promise((res, rej) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const sc = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        res(c.toDataURL("image/jpeg", q));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Gambar tidak dapat dibaca")); };
      img.src = url;
    });
  }

  /* ================= Modal ================= */
  function modal(html, onMount) {
    const m = document.createElement("div");
    m.className = "modal";
    m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
    m.addEventListener("click", (e) => { if (e.target === m || e.target.closest("[data-close]")) m.remove(); });
    document.body.appendChild(m);
    const first = m.querySelector("input,textarea,select");
    if (first && !first.matches("[type=date],[type=file]")) setTimeout(() => first.focus(), 50);
    onMount && onMount(m, () => m.remove());
    return m;
  }
  const confirmBox = (msg) => window.confirm(msg);

  /* ================= Router ================= */
  const routes = {};
  function setHeader(title, back) {
    $("#title").textContent = title;
    const b = $("#back");
    b.hidden = !back;
    b.onclick = () => { location.hash = back; };
  }
  function render() {
    document.querySelectorAll(".toast,.modal,.viewer").forEach((x) => x.remove());
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    const r = parts[0] || "";
    const navKey = ["panduan", "bacaan", "amal"].includes(r) ? r : r === "" ? "" : "lagi";
    document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.r === navKey));
    (routes[r] || routes[""])(parts.slice(1));
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", render);

  /* ================= UTAMA ================= */
  function nextJadual() {
    const now = new Date();
    return [...S.jadual].filter((j) => !j.done && j.tarikh)
      .sort(jadualSort)
      .find((j) => new Date(`${j.tarikh}T${j.masa || "23:59"}`) >= new Date(now.getTime() - 30 * 60000));
  }
  routes[""] = () => {
    setHeader(D.brand.app);
    const nama = S.profil.nama ? `Assalamualaikum, ${esc(S.profil.nama)}` : "Assalamualaikum";
    let count = "";
    if (S.dok.pergi_tarikh) {
      const diff = Math.ceil((new Date(S.dok.pergi_tarikh + "T00:00:00") - new Date(today() + "T00:00:00")) / 864e5);
      if (diff > 0) count = `<div class="count"><b>${diff}</b> hari lagi ke Tanah Suci</div>`;
      else if (diff === 0) count = `<div class="count"><b>Hari ini</b> berangkat. Selamat jalan!</div>`;
      else if (S.dok.balik_tarikh && new Date(S.dok.balik_tarikh) >= new Date(today())) count = `<div class="count">Hari ke-<b>${1 - diff}</b> di Tanah Suci</div>`;
    }
    const nx = nextJadual();
    const next = nx ? `<a class="next" href="#/jadual"><small>Program seterusnya${nx.tarikh === today() ? " · hari ini" : " · " + fmtDate(nx.tarikh)}</small><b>${nx.masa ? esc(nx.masa) + " · " : ""}${esc(nx.aktiviti)}</b></a>` : "";
    const ck = S.checklist; const ckDone = ck.filter((c) => c.done).length;
    const doaDone = S.doa.filter((d) => d.done).length;
    const am = amalScore(today());
    const totalB = S.belanja.reduce((a, b) => a + toRM(b), 0);
    const tiles = [
      ["#/panduan", "🕋", "Panduan Umrah", "Langkah demi langkah"],
      ["#/bacaan", "📖", "Bacaan & Doa", `${D.bacaan.length} bacaan`],
      ["#/jadual", "🗓️", "Jadual Program", S.jadual.length ? `${S.jadual.length} aktiviti` : "Isi ikut pakej anda"],
      ["#/checklist", "🧳", "Checklist Barang", `${ckDone}/${ck.length} siap`],
      ["#/amal", "✅", "Mutaba'ah Amal", `Hari ini ${am.pct}%`],
      ["#/doa", "🤲", "Kiriman Doa", `${doaDone}/${S.doa.length} didoakan`],
      ["#/belanja", "💰", "Perbelanjaan", rm(totalB)],
      ["#/dokumen", "🗂️", "Maklumat Penting", "Hotel, flight, visa..."],
      ["#/kaunter", "🔢", "Kaunter Tawaf & Sa'ie", "Kira pusingan"],
      ["#/hubungi", "📞", "Hubungi Mantop", "Hotline Cawangan Ipoh"],
    ];
    const pk = D.pakej, utama = pk.tokoh.find((t) => t.foto);
    view.innerHTML = `
      <section class="hero">
        <div class="hero-top">
          <img class="logo" src="${D.brand.logo}" alt="${esc(D.brand.name)}">
          <div><div class="brand">${esc(D.brand.name)}</div><div class="cawangan">${esc(D.brand.cawangan)}</div></div>
        </div>
        <h2>${nama}</h2>
        <p class="slogan">“${esc(D.brand.tagline)}”</p>
        ${count}${next}
      </section>
      <div class="tiles">
        ${tiles.map(([h, i, t, s]) => `<a class="tile" href="${h}"><span class="i">${i}</span><b>${t}</b><small>${esc(s)}</small></a>`).join("")}
      </div>
      <a class="cta" href="#/pakej">
        ${utama ? `<img src="${utama.foto}" alt="${esc(utama.nama)}">` : ""}
        <div class="grow">
          <small>${esc(pk.tajukCTA)}</small>
          <b>${esc(pk.nama)}</b>
          <span>${esc(pk.ringkasCTA)}</span>
          <em>Baca lanjut & hubungi kami ›</em>
        </div>
      </a>
      <p class="foot">${esc(D.brand.name)} · ${esc(D.brand.cawangan)}<br>Data anda disimpan dalam telefon ini sahaja</p>`;
  };

  /* ================= PAKEJ & HUBUNGI ================= */
  const waLink = (tel) => `https://wa.me/${tel}?text=${encodeURIComponent(D.waMesej)}`;
  function hotlineHTML() {
    return `<div class="card hotline"><h3>📞 Hubungi Kami</h3>
      <p class="muted" style="margin-top:0">${esc(D.brand.name)} · ${esc(D.brand.cawangan)}</p>
      ${D.hotline.map((h) => `<div class="hl">
        <div class="grow"><b>${esc(h.nama)}</b><br><span class="muted">${esc(h.papar)}</span></div>
        <a class="btn sec sm" href="tel:+${h.tel}">📞 Panggil</a>
        <a class="btn sm wa" href="${waLink(h.tel)}" target="_blank" rel="noopener">WhatsApp</a>
      </div>`).join("")}</div>`;
  }
  routes.hubungi = () => {
    setHeader("Hubungi Mantop", "#/lagi");
    view.innerHTML = `<div class="card" style="text-align:center"><img src="${D.brand.logo}" alt="" style="width:120px"><p class="slogan-d">“${esc(D.brand.tagline)}”</p></div>${hotlineHTML()}
      <a class="list-link" href="#/pakej"><span class="num">🕋</span><b class="grow">Pakej ${esc(D.pakej.nama)}</b><span class="chev">›</span></a>`;
  };
  routes.pakej = () => {
    setHeader(D.pakej.nama, "#/");
    const pk = D.pakej;
    view.innerHTML = `
      <img class="poster" src="${pk.poster}" alt="Poster ${esc(pk.nama)}" id="poster">
      <div class="card pakej-head">
        <small>Pakej ${esc(pk.tempoh)}</small>
        <h2>${esc(pk.nama)}</h2>
        <div class="harga">Hanya <b>${esc(pk.harga)}</b></div>
        <p class="slogan-d">“${esc(D.brand.tagline)}”</p>
      </div>
      <div class="card story">${pk.cerita.map((c) => `<p>${esc(c)}</p>`).join("")}</div>
      <div class="sec-title">Percuma ziarah ${pk.ziarah.length} bandar</div>
      <div class="ziarah">${pk.ziarah.map((z) => `<span>📍 ${esc(z)}</span>`).join("")}</div>
      <div class="sec-title">Kelebihan pakej</div>
      <div class="kelebihan">${pk.kelebihan.map(([i, t, d]) => `<div><span class="i">${i}</span><b>${esc(t)}</b><small>${esc(d)}</small></div>`).join("")}</div>
      <div class="sec-title">Bersama</div>
      <div class="card">${pk.tokoh.map((t) => `<div class="tokoh">${t.foto ? `<img src="${t.foto}" alt="">` : `<span class="ph">👤</span>`}<div><b>${esc(t.nama)}</b><br><span class="muted">${esc(t.peranan)}</span></div></div>`).join("")}</div>
      ${hotlineHTML()}`;
    $("#poster").onclick = () => {
      const v = document.createElement("div"); v.className = "viewer";
      v.innerHTML = `<img src="${pk.poster}" alt=""><button class="btn sm">Tutup ✕</button>`;
      v.onclick = () => v.remove(); document.body.appendChild(v);
    };
  };

  /* ================= JADUAL PROGRAM ================= */
  const jadualSort = (a, b) => (a.tarikh || "9999").localeCompare(b.tarikh || "9999") || (a.masa || "99").localeCompare(b.masa || "99");
  const LOKASI = ["Lapangan Terbang", "Hotel", "Masjidil Haram", "Masjid Nabawi", "Makkah", "Madinah", "Jeddah", "Thoif", "Badar", "Masjid Quba'", "Bukit Uhud", "Jabal Rahmah", "Bir Ali (Miqat)"];
  routes.jadual = () => {
    setHeader("Jadual Program", "#/lagi");
    const list = [...S.jadual].sort(jadualSort);
    const byDate = {};
    list.forEach((j) => (byDate[j.tarikh] = byDate[j.tarikh] || []).push(j));
    const hariKe = (d) => {
      if (!S.dok.pergi_tarikh || !d) return "";
      const n = Math.round((new Date(d + "T12:00:00") - new Date(S.dok.pergi_tarikh + "T12:00:00")) / 864e5) + 1;
      return n >= 1 ? `Hari ${n} · ` : "";
    };
    const nx = nextJadual();
    view.innerHTML = `
      <div class="card muted" style="font-size:14px">Setiap pakej berbeza. Masukkan jadual anda sendiri mengikut taklimat atau jadual yang diberi oleh mutawwif.${S.dok.pergi_tarikh ? "" : ` <a href="#/dokumen">Isi tarikh berlepas</a> untuk paparan "Hari 1, Hari 2...".`}</div>
      <div class="row" style="margin-bottom:12px">
        <button class="btn emas grow" id="add">+ Tambah aktiviti</button>
        ${list.length ? `<button class="btn sec" id="share">Kongsi</button>` : ""}
      </div>
      ${list.length ? Object.entries(byDate).map(([d, items]) => `
        <div class="sec-title ${d === today() ? "today" : ""}">${hariKe(d)}${d ? `${HARI[new Date(d + "T12:00:00").getDay()]}, ${fmtDate(d)}` : "Tiada tarikh"}${d === today() ? " · HARI INI" : ""}</div>
        <div class="card" style="padding:4px 14px">${items.map((j) => `
          <div class="jd ${j.done ? "done" : ""} ${nx && nx.id === j.id ? "nx" : ""}">
            <input type="checkbox" data-done="${j.id}" ${j.done ? "checked" : ""} aria-label="Selesai">
            <div class="masa">${esc(j.masa || "–")}</div>
            <div class="grow" data-edit="${j.id}">
              <div class="nm">${esc(j.aktiviti)}</div>
              ${j.lokasi ? `<div class="muted" style="font-size:13px">📍 ${esc(j.lokasi)}</div>` : ""}
              ${j.catatan ? `<div class="muted" style="font-size:13px;white-space:pre-wrap">${esc(j.catatan)}</div>` : ""}
            </div>
            <button class="icon-btn" data-edit="${j.id}" aria-label="Ubah">✏️</button>
          </div>`).join("")}</div>`).join("")
      : `<div class="empty"><div class="i">🗓️</div>Belum ada jadual. Tekan <b>+ Tambah aktiviti</b> untuk mula, contohnya "Berkumpul di lapangan terbang", "Ziarah Thoif" atau "Tawaf wada'".</div>`}`;
    $("#add").onclick = () => jadualForm();
    view.querySelectorAll("[data-edit]").forEach((el) => (el.onclick = () => jadualForm(S.jadual.find((j) => j.id === el.dataset.edit))));
    view.querySelectorAll("[data-done]").forEach((cb) => (cb.onchange = () => { S.jadual.find((j) => j.id === cb.dataset.done).done = cb.checked; save(); routes.jadual(); }));
    const sh = $("#share");
    if (sh) sh.onclick = () => {
      const txt = `Jadual Program Umrah\n` + Object.entries(byDate).map(([d, items]) =>
        `\n${hariKe(d)}${fmtDate(d)}\n` + items.map((j) => `• ${j.masa ? j.masa + " " : ""}${j.aktiviti}${j.lokasi ? " (" + j.lokasi + ")" : ""}`).join("\n")).join("\n");
      if (navigator.share) navigator.share({ text: txt }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast("Jadual disalin"));
    };
  };
  function jadualForm(j) {
    const last = [...S.jadual].sort(jadualSort).pop();
    const defDate = j?.tarikh || last?.tarikh || S.dok.pergi_tarikh || today();
    modal(`<h3>${j ? "Ubah" : "Tambah"} aktiviti</h3>
      <div class="row">
        <label class="f grow"><span>Tarikh</span><input type="date" id="m-t" value="${defDate}"></label>
        <label class="f" style="width:120px"><span>Masa</span><input type="time" id="m-m" value="${esc(j?.masa)}"></label>
      </div>
      <label class="f"><span>Aktiviti</span><input type="text" id="m-a" value="${esc(j?.aktiviti)}" placeholder="cth: Ziarah Thoif"></label>
      <label class="f"><span>Lokasi (pilihan)</span><input type="text" id="m-l" list="lokasi" value="${esc(j?.lokasi)}">
        <datalist id="lokasi">${LOKASI.map((l) => `<option value="${esc(l)}">`).join("")}</datalist></label>
      <label class="f"><span>Catatan (pilihan)</span><textarea id="m-c" placeholder="cth: Pakai ihram dari hotel, bawa air">${esc(j?.catatan)}</textarea></label>
      <div class="row">${j ? `<button class="btn danger" id="m-del">Padam</button>` : ""}<button class="btn sec grow" data-close>Batal</button><button class="btn grow" id="m-ok">Simpan</button></div>
      ${j ? "" : `<button class="btn sec block" id="m-again" style="margin-top:8px">Simpan & tambah lagi</button>`}`,
    (m, close) => {
      setTimeout(() => $("#m-a", m).focus(), 60);
      const doSave = () => {
        const aktiviti = $("#m-a", m).value.trim(); if (!aktiviti) { $("#m-a", m).focus(); return false; }
        const o = { tarikh: $("#m-t", m).value, masa: $("#m-m", m).value, aktiviti, lokasi: $("#m-l", m).value.trim(), catatan: $("#m-c", m).value.trim() };
        if (j) Object.assign(j, o); else S.jadual.push({ id: uid(), done: false, ...o });
        save(); return true;
      };
      $("#m-ok", m).onclick = () => { if (doSave()) { close(); routes.jadual(); } };
      if (!j) $("#m-again", m).onclick = () => {
        if (!doSave()) return;
        ["#m-m", "#m-a", "#m-l", "#m-c"].forEach((x) => ($(x, m).value = "")); $("#m-a", m).focus(); toast("Disimpan"); routes.jadual();
      };
      if (j) $("#m-del", m).onclick = () => { if (confirmBox("Padam aktiviti ini?")) { S.jadual = S.jadual.filter((x) => x !== j); save(); close(); routes.jadual(); } };
    });
  }

  /* ================= PANDUAN ================= */
  routes.panduan = ([id]) => {
    if (id === "hukum") return panduanHukum();
    const p = D.panduan.find((x) => x.id === id);
    if (p) return panduanDetail(p);
    setHeader("Panduan Umrah");
    view.innerHTML = `
      <div class="card muted">Ikut urutan di bawah. Rujuk mutawwif untuk sebarang kemusykilan.</div>
      ${D.panduan.map((x, i) => `
        <a class="list-link" href="#/panduan/${x.id}">
          <span class="num">${i + 1}</span>
          <span class="grow"><b>${x.icon} ${esc(x.title)}</b><br><small class="muted">${esc(x.intro)}</small></span>
          <span class="chev">›</span>
        </a>`).join("")}
      <div class="sec-title">Hukum-hakam</div>
      <a class="list-link" href="#/panduan/hukum">
        <span class="num">⚖️</span>
        <span class="grow"><b>Rukun, Wajib & Larangan Ihram</b></span>
        <span class="chev">›</span>
      </a>`;
  };
  function panduanDetail(p) {
    setHeader(p.title, "#/panduan");
    const idx = D.panduan.indexOf(p);
    const prev = D.panduan[idx - 1], next = D.panduan[idx + 1];
    const doas = (p.doa || []).map((id) => D.bacaan.find((b) => b.id === id)).filter(Boolean);
    view.innerHTML = `
      <div class="card"><h3>${p.icon} ${esc(p.title)}</h3><p class="muted" style="margin:0">${esc(p.intro)}</p></div>
      <div class="card"><ol class="steps">${p.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>
      ${p.counter ? `<a class="btn block emas" style="display:block;text-align:center;text-decoration:none;margin-bottom:12px" href="#/kaunter/${p.id}">🔢 Buka Kaunter ${esc(p.counter.label)}</a>` : ""}
      ${doas.length ? `<div class="sec-title">Bacaan berkaitan</div>${doas.map(doaCard).join("")}` : ""}
      <div class="row" style="margin-top:14px">
        ${prev ? `<a class="btn sec grow" style="text-align:center;text-decoration:none" href="#/panduan/${prev.id}">‹ Sebelum</a>` : `<span class="grow"></span>`}
        ${next ? `<a class="btn grow" style="text-align:center;text-decoration:none" href="#/panduan/${next.id}">Seterusnya ›</a>` : `<span class="grow"></span>`}
      </div>`;
  }
  function panduanHukum() {
    setHeader("Rukun, Wajib & Larangan", "#/panduan");
    const h = D.hukum;
    const ul = (a) => `<ul class="ul">${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    view.innerHTML = `
      <div class="card"><h3>Rukun Umrah</h3>${ul(h.rukun)}<p class="muted">${esc(h.rukunNote)}</p></div>
      <div class="card"><h3>Wajib Umrah</h3>${ul(h.wajib)}<p class="muted">${esc(h.wajibNote)}</p></div>
      <div class="card"><h3>Larangan Ihram</h3>
        <p><b>Lelaki</b></p>${ul(h.larangan.lelaki)}
        <p><b>Perempuan</b></p>${ul(h.larangan.perempuan)}
        <p><b>Lelaki & perempuan</b></p>${ul(h.larangan.semua)}
        <p class="muted">Melanggar larangan tertentu dikenakan dam atau fidyah. Rujuk mutawwif dengan segera jika terlanggar.</p>
      </div>`;
  }

  /* ================= KAUNTER ================= */
  routes.kaunter = ([id]) => {
    const opts = D.panduan.filter((p) => p.counter);
    const cur = opts.find((p) => p.id === id) || opts[0];
    setHeader("Kaunter", id ? "#/panduan/" + cur.id : "#/");
    const n = S.counters[cur.id] || 0, max = cur.counter.max;
    view.innerHTML = `
      <div class="chips">${opts.map((p) => `<button class="chip ${p === cur ? "on" : ""}" data-go="${p.id}">${esc(p.counter.label)}</button>`).join("")}</div>
      <div class="card counter">
        <div class="muted">${esc(cur.counter.label)}</div>
        <div class="big">${n}<span style="font-size:28px;color:var(--kelabu)">/${max}</span></div>
        <div class="dots">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</div>
        ${n >= max ? `<p><b>Alhamdulillah, selesai ${max} ${cur.id === "tawaf" ? "pusingan" : "perjalanan"}.</b></p>` : `<p class="muted">${cur.id === "saie" ? (n % 2 === 0 ? "Sekarang: Safa → Marwah" : "Sekarang: Marwah → Safa") : "Tekan selepas setiap kali melepasi garisan Hajar Aswad"}</p>`}
        <button class="btn block" style="padding:22px;font-size:20px" id="plus" ${n >= max ? "disabled" : ""}>+1</button>
        <div class="row" style="margin-top:10px">
          <button class="btn sec grow" id="minus">−1</button>
          <button class="btn danger grow" id="reset">Set semula</button>
        </div>
      </div>`;
    const set = (v) => { S.counters[cur.id] = Math.max(0, Math.min(max, v)); save(); if (navigator.vibrate) navigator.vibrate(30); routes.kaunter([cur.id]); };
    $("#plus").onclick = () => set(n + 1);
    $("#minus").onclick = () => set(n - 1);
    $("#reset").onclick = () => set(0);
    view.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => routes.kaunter([b.dataset.go])));
  };

  /* ================= BACAAN ================= */
  function doaCard(b) {
    const alt = b.extra ? `<div class="alt"><div class="when">Lafaz niat lain</div><div class="ar" lang="ar">${esc(b.extra.ar)}</div><div class="rumi">${esc(b.extra.rumi)}</div><div class="maksud">${esc(b.extra.maksud)}</div></div>` : "";
    return `<div class="card doa" id="d-${b.id}">
      <h3>${esc(b.title)}</h3>
      <div class="when">${esc(b.when)}</div>
      <div class="ar" lang="ar">${esc(b.ar)}</div>
      <div class="rumi">${esc(b.rumi)}</div>
      <div class="maksud">${esc(b.maksud)}</div>${alt}
      ${b.audio ? `<audio controls preload="none" src="${esc(b.audio)}"></audio>` : ""}
    </div>`;
  }
  routes.bacaan = () => {
    setHeader("Bacaan & Doa");
    view.innerHTML = `
      <div class="fontbar"><span class="muted">Saiz tulisan Arab</span>
        <button class="btn sec sm" id="fs-">A−</button><button class="btn sec sm" id="fs+">A+</button></div>
      <input type="text" id="cari" placeholder="Cari bacaan (cth: tawaf, zamzam)" style="margin-bottom:12px">
      <div id="senarai">${D.bacaan.map(doaCard).join("")}</div>`;
    const fs = (d) => { S.arSize = Math.max(18, Math.min(44, S.arSize + d)); document.documentElement.style.setProperty("--ar-size", S.arSize + "px"); save(); };
    $("#fs-").onclick = () => fs(-2); $("#fs\\+").onclick = () => fs(2);
    view.querySelectorAll("audio").forEach((a) => a.addEventListener("play", () => view.querySelectorAll("audio").forEach((o) => o !== a && o.pause())));
    $("#cari").oninput = (e) => {
      const q = e.target.value.toLowerCase().trim();
      D.bacaan.forEach((b) => {
        const hit = !q || [b.title, b.when, b.rumi, b.maksud].join(" ").toLowerCase().includes(q);
        $("#d-" + b.id).style.display = hit ? "" : "none";
      });
    };
  };

  /* ================= CHECKLIST ================= */
  let ckFilter = "Semua";
  routes.checklist = () => {
    setHeader("Checklist Barang", "#/lagi");
    const cats = ["Semua", ...new Set(S.checklist.map((c) => c.cat))];
    if (!cats.includes(ckFilter)) ckFilter = "Semua";
    const done = S.checklist.filter((c) => c.done).length, total = S.checklist.length;
    const shown = cats.filter((c) => c !== "Semua" && (ckFilter === "Semua" || c === ckFilter));
    view.innerHTML = `
      <div class="card">
        <div class="row"><b class="grow">${done} / ${total} barang siap</b><span class="muted">${total ? Math.round((done / total) * 100) : 0}%</span></div>
        <div class="progress" style="margin-top:8px"><i style="width:${total ? (done / total) * 100 : 0}%"></i></div>
      </div>
      <div class="chips">${cats.map((c) => `<button class="chip ${c === ckFilter ? "on" : ""}" data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div>
      ${shown.map((cat) => {
        const items = S.checklist.filter((c) => c.cat === cat);
        return `<div class="sec-title">${esc(cat)} · ${items.filter((i) => i.done).length}/${items.length}</div>
        <div class="card" style="padding:4px 14px">${items.map((it) => `
          <label class="check ${it.done ? "done" : ""}">
            <input type="checkbox" data-id="${it.id}" ${it.done ? "checked" : ""}>
            <span class="t">${esc(it.text)}</span>
            <button class="icon-btn" data-del="${it.id}" aria-label="Padam">✕</button>
          </label>`).join("")}</div>`;
      }).join("")}
      <div class="row" style="margin-top:6px">
        <button class="btn grow" id="add">+ Tambah barang</button>
        <button class="btn sec" id="reset">Set semula</button>
      </div>`;
    view.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { ckFilter = b.dataset.c; routes.checklist(); }));
    view.querySelectorAll("input[data-id]").forEach((cb) => (cb.onchange = () => {
      const it = S.checklist.find((c) => c.id === cb.dataset.id); it.done = cb.checked; save(); routes.checklist();
    }));
    view.querySelectorAll("[data-del]").forEach((b) => (b.onclick = (e) => {
      e.preventDefault();
      const it = S.checklist.find((c) => c.id === b.dataset.del);
      if (confirmBox(`Padam "${it.text}"?`)) { S.checklist = S.checklist.filter((c) => c !== it); save(); routes.checklist(); }
    }));
    $("#reset").onclick = () => { if (confirmBox("Nyahtanda semua barang?")) { S.checklist.forEach((c) => (c.done = false)); save(); routes.checklist(); } };
    $("#add").onclick = () => {
      const allCats = [...new Set([...Object.keys(D.checklist), ...S.checklist.map((c) => c.cat)])];
      modal(`<h3>Tambah barang</h3>
        <label class="f"><span>Nama barang</span><input type="text" id="m-t" required></label>
        <label class="f"><span>Kategori</span><select id="m-c">${allCats.map((c) => `<option ${c === ckFilter ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
        <div class="row"><button class="btn sec grow" data-close>Batal</button><button class="btn grow" id="m-ok">Simpan</button></div>`,
      (m, close) => {
        $("#m-ok", m).onclick = () => {
          const t = $("#m-t", m).value.trim(); if (!t) return $("#m-t", m).focus();
          S.checklist.push({ id: uid(), cat: $("#m-c", m).value, text: t, done: false }); save(); close(); routes.checklist();
        };
      });
    };
  };

  /* ================= MUTABA'AH AMAL ================= */
  let amalDate = today();
  function amalScore(date) {
    const r = S.amal[date] || {};
    const n = D.amal.filter((a) => r[a.id]).length;
    return { n, total: D.amal.length, pct: Math.round((n / D.amal.length) * 100) };
  }
  routes.amal = () => {
    setHeader("Mutaba'ah Amal");
    const base = new Date(amalDate + "T12:00:00");
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(base); d.setDate(base.getDate() - 3 + i); return d; });
    const rec = S.amal[amalDate] || {};
    const sc = amalScore(amalDate);
    const groups = [...new Set(D.amal.map((a) => a.group))];
    view.innerHTML = `
      <div class="row" style="margin-bottom:8px">
        <button class="btn sec sm" id="prev">‹</button>
        <input type="date" id="tgl" class="grow" value="${amalDate}">
        <button class="btn sec sm" id="next">›</button>
      </div>
      <div class="week">${days.map((d) => {
        const k = ymd(d), p = amalScore(k).pct;
        return `<button data-d="${k}" class="${k === amalDate ? "on" : ""}">${HARI[d.getDay()]}<b>${d.getDate()}</b><i class="${p >= 80 ? "p3" : p >= 40 ? "p2" : p > 0 ? "p1" : ""}"></i></button>`;
      }).join("")}</div>
      <div class="card">
        <div class="row"><b class="grow">${amalDate === today() ? "Hari ini" : fmtDate(amalDate)}</b><span>${sc.n}/${sc.total} amalan</span></div>
        <div class="progress" style="margin-top:8px"><i style="width:${sc.pct}%"></i></div>
      </div>
      ${groups.map((g) => `<div class="sec-title">${esc(g)}</div><div class="card" style="padding:4px 14px">
        ${D.amal.filter((a) => a.group === g).map((a) => `
          <label class="check amal ${rec[a.id] ? "done" : ""}"><input type="checkbox" data-a="${a.id}" ${rec[a.id] ? "checked" : ""}><span class="t">${esc(a.label)}</span></label>`).join("")}
      </div>`).join("")}
      <div class="sec-title">Bilangan</div>
      <div class="card" style="padding:4px 14px">
        ${D.amalKira.map((k) => `<div class="check"><span class="t">${esc(k.label)}</span>
          <div class="stepper"><button data-k="${k.id}" data-v="-1">−</button><input type="number" inputmode="numeric" min="0" data-ki="${k.id}" value="${rec[k.id] || 0}"><button data-k="${k.id}" data-v="1">+</button></div></div>`).join("")}
      </div>
      <div class="card"><label class="f" style="margin:0"><span>Muhasabah / catatan hari ini</span>
        <textarea id="nota" placeholder="Apa yang saya syukuri hari ini?">${esc(rec.nota || "")}</textarea></label></div>
      ${amalRingkasan()}`;
    const upd = (fn) => { const r = (S.amal[amalDate] = S.amal[amalDate] || {}); fn(r); save(); };
    const go = (d) => { amalDate = d; routes.amal(); };
    $("#prev").onclick = () => { const d = new Date(amalDate + "T12:00:00"); d.setDate(d.getDate() - 1); go(ymd(d)); };
    $("#next").onclick = () => { const d = new Date(amalDate + "T12:00:00"); d.setDate(d.getDate() + 1); go(ymd(d)); };
    $("#tgl").onchange = (e) => e.target.value && go(e.target.value);
    view.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => go(b.dataset.d)));
    view.querySelectorAll("[data-a]").forEach((cb) => (cb.onchange = () => { upd((r) => (r[cb.dataset.a] = cb.checked)); routes.amal(); }));
    view.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => {
      const k = b.dataset.k; upd((r) => (r[k] = Math.max(0, (r[k] || 0) + Number(b.dataset.v))));
      view.querySelector(`[data-ki="${k}"]`).value = S.amal[amalDate][k];
    }));
    view.querySelectorAll("[data-ki]").forEach((i) => (i.onchange = () => upd((r) => (r[i.dataset.ki] = Math.max(0, parseInt(i.value) || 0)))));
    $("#nota").oninput = (e) => upd((r) => (r.nota = e.target.value));
  };
  function amalRingkasan() {
    const dates = Object.keys(S.amal).filter((d) => amalScore(d).n > 0 || D.amalKira.some((k) => S.amal[d][k.id]));
    if (!dates.length) return "";
    const tot = (id) => dates.reduce((a, d) => a + (S.amal[d][id] || 0), 0);
    const jemaah = dates.reduce((a, d) => a + ["subuh", "zohor", "asar", "maghrib", "isyak"].filter((k) => S.amal[d][k]).length, 0);
    return `<div class="sec-title">Ringkasan keseluruhan (${dates.length} hari)</div>
      <div class="stat">
        <div><small>Solat berjemaah</small><b>${jemaah}</b></div>
        <div><small>Al-Quran</small><b>${tot("quran")} ms</b></div>
        <div><small>Selawat</small><b>${tot("selawat")}</b></div>
        <div><small>Istighfar</small><b>${tot("istighfar")}</b></div>
      </div>`;
  }

  /* ================= KIRIMAN DOA ================= */
  let doaFilter = "belum";
  routes.doa = () => {
    setHeader("Kiriman Doa", "#/lagi");
    const belum = S.doa.filter((d) => !d.done), sudah = S.doa.filter((d) => d.done);
    const list = doaFilter === "belum" ? belum : doaFilter === "sudah" ? sudah : S.doa;
    view.innerHTML = `
      <div class="stat">
        <div><small>Belum didoakan</small><b>${belum.length}</b></div>
        <div><small>Sudah didoakan</small><b>${sudah.length}</b></div>
      </div>
      <button class="btn block emas" id="add" style="margin-bottom:12px">+ Tambah kiriman doa</button>
      <div class="chips">
        ${[["belum", "Belum"], ["sudah", "Sudah"], ["semua", "Semua"]].map(([k, l]) => `<button class="chip ${doaFilter === k ? "on" : ""}" data-f="${k}">${l}</button>`).join("")}
      </div>
      ${list.length ? `<div class="card" style="padding:4px 14px">${list.map((d) => `
        <div class="item">
          <div class="row"><span class="nm grow">${esc(d.nama)}</span>
            ${d.done ? `<span class="badge">✓ ${esc(d.tempat || "Didoakan")}</span>` : `<span class="badge w">Belum</span>`}</div>
          <div style="margin:4px 0;white-space:pre-wrap">${esc(d.hajat)}</div>
          ${d.done ? `<div class="muted" style="font-size:12.5px">Didoakan ${fmtTs(d.doneAt)}</div>` : ""}
          <div class="row" style="margin-top:6px;flex-wrap:wrap">
            ${d.done ? `<button class="btn sec sm" data-undo="${d.id}">Batal tanda</button><button class="btn sec sm" data-msg="${d.id}">Mesej makluman</button>`
                     : `<button class="btn sm" data-done="${d.id}">✓ Sudah didoakan</button>`}
            <button class="btn sec sm" data-edit="${d.id}">Ubah</button>
            <button class="btn danger sm" data-del="${d.id}">Padam</button>
          </div>
        </div>`).join("")}</div>`
      : `<div class="empty"><div class="i">🤲</div>${S.doa.length ? "Tiada dalam senarai ini." : "Simpan hajat dan doa yang dikirim oleh keluarga dan sahabat di sini, supaya tiada yang terlupa."}</div>`}`;
    view.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { doaFilter = b.dataset.f; routes.doa(); }));
    const find = (id) => S.doa.find((d) => d.id === id);
    $("#add").onclick = () => doaForm();
    view.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => doaForm(find(b.dataset.edit))));
    view.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
      const d = find(b.dataset.del);
      if (confirmBox(`Padam kiriman doa daripada ${d.nama}?`)) { S.doa = S.doa.filter((x) => x !== d); save(); routes.doa(); }
    }));
    view.querySelectorAll("[data-undo]").forEach((b) => (b.onclick = () => { const d = find(b.dataset.undo); d.done = false; d.doneAt = null; d.tempat = ""; save(); routes.doa(); }));
    view.querySelectorAll("[data-done]").forEach((b) => (b.onclick = () => {
      const d = find(b.dataset.done);
      modal(`<h3>Di mana didoakan?</h3>
        <div class="chips" style="flex-wrap:wrap">${D.tempatDoa.map((t) => `<button class="chip" data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div>
        <button class="btn sec block" data-close>Batal</button>`,
      (m, close) => m.querySelectorAll("[data-t]").forEach((c) => (c.onclick = () => {
        d.done = true; d.doneAt = Date.now(); d.tempat = c.dataset.t; save(); close(); toast("Semoga Allah makbulkan 🤲"); routes.doa();
      })));
    }));
    view.querySelectorAll("[data-msg]").forEach((b) => (b.onclick = () => {
      const d = find(b.dataset.msg);
      const txt = `Assalamualaikum ${d.nama}. Alhamdulillah, hajat dan doa yang dikirim telah saya doakan di ${d.tempat || "Tanah Suci"}. Semoga Allah memakbulkannya. Aamiin.`;
      if (navigator.share) navigator.share({ text: txt }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast("Mesej disalin"));
      else window.prompt("Salin mesej:", txt);
    }));
  };
  function doaForm(d) {
    modal(`<h3>${d ? "Ubah" : "Tambah"} kiriman doa</h3>
      <label class="f"><span>Nama pengirim</span><input type="text" id="m-n" value="${esc(d?.nama)}"></label>
      <label class="f"><span>Hajat / doa yang dikirim</span><textarea id="m-h" placeholder="cth: Dimudahkan jodoh, sembuh daripada sakit...">${esc(d?.hajat)}</textarea></label>
      <div class="row"><button class="btn sec grow" data-close>Batal</button><button class="btn grow" id="m-ok">Simpan</button></div>`,
    (m, close) => {
      $("#m-ok", m).onclick = () => {
        const nama = $("#m-n", m).value.trim(), hajat = $("#m-h", m).value.trim();
        if (!nama) return $("#m-n", m).focus();
        if (d) Object.assign(d, { nama, hajat });
        else S.doa.unshift({ id: uid(), nama, hajat, done: false, doneAt: null, tempat: "" });
        save(); close(); routes.doa();
      };
    });
  }

  /* ================= PERBELANJAAN ================= */
  const toRM = (b) => (b.mata === "SAR" ? b.jumlah * S.kadar : b.jumlah);
  routes.belanja = () => {
    setHeader("Perbelanjaan", "#/lagi");
    const total = S.belanja.reduce((a, b) => a + toRM(b), 0);
    const byKat = {};
    S.belanja.forEach((b) => (byKat[b.kat] = (byKat[b.kat] || 0) + toRM(b)));
    const sorted = [...S.belanja].sort((a, b) => (b.tarikh || "").localeCompare(a.tarikh || "") || b.id.localeCompare(a.id));
    const byDate = {};
    sorted.forEach((b) => (byDate[b.tarikh] = byDate[b.tarikh] || []).push(b));
    const max = Math.max(1, ...Object.values(byKat));
    view.innerHTML = `
      <div class="stat">
        <div><small>Jumlah belanja</small><b>${rm(total)}</b></div>
        <div><small>${S.bajet ? "Baki bajet" : "Bajet"}</small><b style="${S.bajet && S.bajet - total < 0 ? "color:var(--merah)" : ""}">${S.bajet ? rm(S.bajet - total) : "–"}</b></div>
      </div>
      ${S.bajet ? `<div class="progress" style="margin:-4px 0 12px"><i style="width:${Math.min(100, (total / S.bajet) * 100)}%;${total > S.bajet ? "background:var(--merah)" : ""}"></i></div>` : ""}
      <div class="row" style="margin-bottom:12px">
        <button class="btn emas grow" id="add">+ Tambah belanja</button>
        <button class="btn sec" id="set">⚙︎ Kadar & bajet</button>
      </div>
      <p class="muted" style="margin:-4px 4px 12px;font-size:13px">Kadar tukaran: 1 SAR = RM ${S.kadar.toFixed(3)}</p>
      ${Object.keys(byKat).length ? `<div class="card"><h3>Ikut kategori</h3>${Object.entries(byKat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `
        <div class="bar-row"><span>${esc(k)}</span><b>${rm(v)}</b><div class="progress"><i style="width:${(v / max) * 100}%"></i></div></div>`).join("")}</div>` : ""}
      ${sorted.length ? Object.entries(byDate).map(([d, items]) => `
        <div class="sec-title">${fmtDate(d) || "Tiada tarikh"} · ${rm(items.reduce((a, b) => a + toRM(b), 0))}</div>
        <div class="card" style="padding:4px 14px">${items.map((b) => `
          <div class="item row" data-edit="${b.id}" style="cursor:pointer">
            <div class="grow"><div class="nm">${esc(b.ket || b.kat)}</div><div class="muted" style="font-size:12.5px">${esc(b.kat)}</div></div>
            <div style="text-align:right"><div class="amt">${b.mata} ${b.jumlah.toFixed(2)}</div>${b.mata === "SAR" ? `<div class="muted" style="font-size:12px">${rm(toRM(b))}</div>` : ""}</div>
          </div>`).join("")}</div>`).join("")
      : `<div class="empty"><div class="i">💰</div>Rekod setiap perbelanjaan dalam Riyal atau Ringgit. Jumlah ditukar ke RM secara automatik.</div>`}`;
    $("#add").onclick = () => belanjaForm();
    $("#set").onclick = () => modal(`<h3>Kadar & bajet</h3>
      <label class="f"><span>1 SAR = berapa RM?</span><input type="number" step="0.001" inputmode="decimal" id="m-k" value="${S.kadar}"></label>
      <label class="f"><span>Bajet keseluruhan (RM, kosongkan jika tiada)</span><input type="number" step="1" inputmode="decimal" id="m-b" value="${S.bajet || ""}"></label>
      <div class="row"><button class="btn sec grow" data-close>Batal</button><button class="btn grow" id="m-ok">Simpan</button></div>`,
    (m, close) => ($("#m-ok", m).onclick = () => {
      const k = num($("#m-k", m).value); if (k <= 0) return $("#m-k", m).focus();
      S.kadar = k; S.bajet = num($("#m-b", m).value); save(); close(); routes.belanja();
    }));
    view.querySelectorAll("[data-edit]").forEach((el) => (el.onclick = () => belanjaForm(S.belanja.find((b) => b.id === el.dataset.edit))));
  };
  function belanjaForm(b) {
    const lastMata = S.belanja.length ? S.belanja[S.belanja.length - 1].mata : "SAR";
    modal(`<h3>${b ? "Ubah" : "Tambah"} perbelanjaan</h3>
      <div class="row">
        <label class="f grow"><span>Jumlah</span><input type="number" step="0.01" inputmode="decimal" id="m-j" value="${b ? b.jumlah : ""}"></label>
        <label class="f" style="width:96px"><span>Mata wang</span><select id="m-m">${["SAR", "MYR"].map((x) => `<option ${(b ? b.mata : lastMata) === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
      </div>
      <label class="f"><span>Keterangan</span><input type="text" id="m-k" value="${esc(b?.ket)}" placeholder="cth: Kurma Ajwa 1kg"></label>
      <label class="f"><span>Kategori</span><select id="m-c">${D.kategoriBelanja.map((c) => `<option ${b?.kat === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      <label class="f"><span>Tarikh</span><input type="date" id="m-t" value="${b?.tarikh || today()}"></label>
      <div class="row">${b ? `<button class="btn danger" id="m-del">Padam</button>` : ""}<button class="btn sec grow" data-close>Batal</button><button class="btn grow" id="m-ok">Simpan</button></div>`,
    (m, close) => {
      setTimeout(() => $("#m-j", m).focus(), 60);
      $("#m-ok", m).onclick = () => {
        const jumlah = num($("#m-j", m).value); if (jumlah <= 0) return $("#m-j", m).focus();
        const o = { jumlah, mata: $("#m-m", m).value, ket: $("#m-k", m).value.trim(), kat: $("#m-c", m).value, tarikh: $("#m-t", m).value || today() };
        if (b) Object.assign(b, o); else S.belanja.push({ id: uid(), ...o });
        save(); close(); routes.belanja();
      };
      if (b) $("#m-del", m).onclick = () => { if (confirmBox("Padam rekod ini?")) { S.belanja = S.belanja.filter((x) => x !== b); save(); close(); routes.belanja(); } };
    });
  }

  /* ================= MAKLUMAT PENTING ================= */
  routes.dokumen = () => {
    setHeader("Maklumat Penting", "#/lagi");
    const val = (f) => S.dok[f[0]];
    const show = (f) => {
      const v = val(f); if (!v) return "";
      let out = esc(f[2] === "date" ? fmtDate(v) : v);
      if (f[2] === "tel") out = `<a href="tel:${esc(v.replace(/[^\d+]/g, ""))}">${esc(v)} 📞</a>`;
      return `<div class="kv"><span>${esc(f[1])}</span><b>${out}</b></div>`;
    };
    view.innerHTML = `
      <p class="muted" style="margin:0 4px 12px">Isi sekali, rujuk bila-bila masa walaupun tanpa internet. Tekan kumpulan untuk lihat atau ubah.</p>
      ${D.dokumen.map((g) => {
        const filled = g.fields.filter(val).length;
        return `<details class="grp">
          <summary><span>${g.icon}</span>${esc(g.title)}<span class="s">${filled ? filled + "/" + g.fields.length : "Belum diisi"}</span></summary>
          <div class="body">${filled ? g.fields.map(show).join("") : `<p class="muted">Tiada maklumat lagi.</p>`}
            <button class="btn sec sm" style="margin:8px 0 10px" data-g="${g.id}">✏️ ${filled ? "Ubah" : "Isi"}</button></div>
        </details>`;
      }).join("")}
      <div class="sec-title">Gambar dokumen</div>
      <div class="card">
        <p class="muted" style="margin-top:0">Simpan gambar pasport, visa, e-tiket, tempahan hotel dan sebagainya.</p>
        <div class="photos" id="photos"><span class="muted" style="grid-column:1/-1">Memuatkan…</span></div>
        <label class="btn block" style="display:block;text-align:center;margin-top:12px">📷 Tambah gambar
          <input type="file" accept="image/*" id="file" hidden multiple></label>
      </div>`;
    view.querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => dokForm(D.dokumen.find((g) => g.id === b.dataset.g))));
    loadPhotos();
    $("#file").onchange = async (e) => {
      const files = [...e.target.files]; e.target.value = "";
      for (const f of files) {
        try {
          const data = await compressImage(f);
          const label = window.prompt("Label gambar (cth: Pasport, Visa, Tiket):", f.name.replace(/\.[^.]+$/, "")) || "Dokumen";
          await idb.put({ id: uid(), label, data, created: Date.now() });
        } catch (err) { toast("Gagal menyimpan gambar"); }
      }
      loadPhotos();
    };
  };
  async function loadPhotos() {
    const box = $("#photos"); if (!box) return;
    let list = [];
    try { list = (await idb.all()).sort((a, b) => a.created - b.created); } catch (e) { box.innerHTML = `<span class="muted" style="grid-column:1/-1">Simpanan gambar tidak disokong pelayar ini.</span>`; return; }
    box.innerHTML = list.length ? list.map((p) => `<figure><img src="${p.data}" alt="${esc(p.label)}" data-id="${p.id}"><figcaption>${esc(p.label)}</figcaption></figure>`).join("") : `<span class="muted" style="grid-column:1/-1">Belum ada gambar.</span>`;
    box.querySelectorAll("img").forEach((img) => (img.onclick = () => {
      const p = list.find((x) => x.id === img.dataset.id);
      const v = document.createElement("div");
      v.className = "viewer";
      v.innerHTML = `<img src="${p.data}" alt=""><div style="position:absolute;top:calc(12px + env(safe-area-inset-top,0px));left:12px;right:12px;display:flex;gap:8px;justify-content:flex-end">
        <button class="btn danger sm" id="v-del" style="position:static">Padam</button><button class="btn sm" id="v-x" style="position:static">Tutup ✕</button></div>`;
      document.body.appendChild(v);
      $("#v-x", v).onclick = () => v.remove();
      $("#v-del", v).onclick = async () => { if (confirmBox(`Padam gambar "${p.label}"?`)) { await idb.del(p.id); v.remove(); loadPhotos(); } };
    }));
  }
  function dokForm(g) {
    const input = (f) => {
      const [k, l, t] = f, v = esc(S.dok[k]);
      return `<label class="f"><span>${esc(l)}</span>${t === "textarea" ? `<textarea data-k="${k}">${v}</textarea>` : `<input type="${t || "text"}" data-k="${k}" value="${v}" ${t === "tel" ? 'inputmode="tel"' : ""}>`}</label>`;
    };
    modal(`<h3>${g.icon} ${esc(g.title)}</h3>${g.fields.map(input).join("")}
      <div class="row"><button class="btn sec grow" data-close>Batal</button><button class="btn grow" id="m-ok">Simpan</button></div>`,
    (m, close) => ($("#m-ok", m).onclick = () => {
      m.querySelectorAll("[data-k]").forEach((i) => { const v = i.value.trim(); if (v) S.dok[i.dataset.k] = v; else delete S.dok[i.dataset.k]; });
      save(); close(); routes.dokumen(); toast("Disimpan");
    }));
  }

  /* ================= LAGI & TETAPAN ================= */
  routes.lagi = () => {
    setHeader("Lagi");
    const items = [
      ["#/jadual", "🗓️", "Jadual Program"],
      ["#/checklist", "🧳", "Checklist Barang"],
      ["#/doa", "🤲", "Kiriman Doa"],
      ["#/belanja", "💰", "Perbelanjaan"],
      ["#/dokumen", "🗂️", "Maklumat Penting"],
      ["#/kaunter", "🔢", "Kaunter Tawaf & Sa'ie"],
      ["#/panduan/hukum", "⚖️", "Rukun, Wajib & Larangan Ihram"],
      ["#/hubungi", "📞", "Hubungi Mantop"],
      ["#/pakej", "🕋", "Pakej " + D.pakej.nama],
      ["#/tetapan", "⚙️", "Tetapan & Sandaran"],
    ];
    view.innerHTML = items.map(([h, i, t]) => `<a class="list-link" href="${h}"><span class="num">${i}</span><b class="grow">${t}</b><span class="chev">›</span></a>`).join("") +
      `<p class="foot">${esc(D.brand.app)} · ${esc(D.brand.name)} ${esc(D.brand.cawangan)}</p>`;
  };

  routes.tetapan = () => {
    setHeader("Tetapan & Sandaran", "#/lagi");
    view.innerHTML = `
      <div class="card">
        <label class="f"><span>Nama anda (untuk ucapan di halaman utama)</span><input type="text" id="nama" value="${esc(S.profil.nama)}"></label>
        <button class="btn" id="simpan">Simpan</button>
      </div>
      <div class="card">
        <h3>Sandaran data</h3>
        <p class="muted" style="margin-top:0">Semua data disimpan dalam telefon ini sahaja. Muat turun sandaran sebelum menukar telefon atau memadam pelayar.</p>
        <div class="row" style="flex-wrap:wrap">
          <button class="btn sec" id="exp">⬇️ Muat turun sandaran</button>
          <label class="btn sec">⬆️ Pulihkan sandaran<input type="file" accept="application/json,.json" id="imp" hidden></label>
        </div>
      </div>
      <div class="card">
        <h3>Pasang sebagai app</h3>
        <p class="muted" style="margin:0"><b>Android (Chrome):</b> menu ⋮ → <i>Tambah ke skrin utama</i>.<br><b>iPhone (Safari):</b> butang Kongsi → <i>Add to Home Screen</i>.<br>Selepas dipasang, app boleh dibuka tanpa internet.</p>
      </div>
      <div class="card">
        <h3>Padam semua data</h3>
        <p class="muted" style="margin-top:0">Kembalikan app kepada keadaan asal. Tindakan ini tidak boleh dibatalkan.</p>
        <button class="btn danger" id="wipe">Padam semua data</button>
      </div>`;
    $("#simpan").onclick = () => { S.profil.nama = $("#nama").value.trim(); save(); toast("Disimpan"); };
    $("#exp").onclick = async () => {
      let files = []; try { files = await idb.all(); } catch (e) {}
      const blob = new Blob([JSON.stringify({ app: "mantop-umrah", v: 1, at: new Date().toISOString(), state: S, files })], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `sandaran-umrah-${today()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    $("#imp").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (j.app !== "mantop-umrah" || !j.state) throw new Error();
        if (!confirmBox("Gantikan data sekarang dengan sandaran ini?")) return;
        S = Object.assign(defaults(), j.state); save();
        await idb.clear(); for (const p of j.files || []) await idb.put(p);
        document.documentElement.style.setProperty("--ar-size", S.arSize + "px");
        toast("Sandaran dipulihkan"); location.hash = "#/";
      } catch (err) { toast("Fail sandaran tidak sah"); }
    };
    $("#wipe").onclick = async () => {
      if (!confirmBox("Padam SEMUA data (jadual, checklist, amal, doa, belanja, dokumen, gambar)?")) return;
      S = defaults(); save(); try { await idb.clear(); } catch (e) {}
      toast("Semua data dipadam"); location.hash = "#/";
    };
  };

  /* ================= Mula ================= */
  render();
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
