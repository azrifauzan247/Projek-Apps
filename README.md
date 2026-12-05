# AJK COMMAND CENTER 2026

Sistem pantau jawatankuasa & susulan tugasan untuk **Hari Anugerah Kecemerlangan dan Apresiasi Ashabul Yamin 2026** (28 Nov 2026).
Laman web biasa (boleh dibuka di telefon), **tiada login**, **percuma**. Data dikongsi oleh semua AJK melalui pangkalan data Supabase percuma.

## Persediaan (sekali sahaja, ±10 minit)

### A. Pangkalan data (Supabase, percuma)
1. Daftar di https://supabase.com → **New project**.
2. **SQL Editor → New query** → tampal kandungan [`supabase/setup.sql`](supabase/setup.sql) → **Run**.
3. **Project Settings → API**: salin *Project URL* dan kunci *anon public*.

### B. Hoskan laman (GitHub Pages, percuma)
1. Merge PR ke `main`.
2. Di GitHub: **Settings → Pages → Source: GitHub Actions**.
3. Tunggu tab **Actions** siap. Alamat: `https://<nama-github>.github.io/Projek-Apps/`

### C. Sambung
1. Buka alamat laman di telefon. Tampal *Project URL* dan kunci → **Sambung & Mula**.
2. Pergi ke **Tetapan → Pautan untuk AJK** → **Salin**, hantar melalui WhatsApp. AJK hanya perlu tekan pautan itu.

Kali pertama, 13 unit, 31 AJK, 24 tugasan draf dan senarai semak disemai automatik.

## Keselamatan (penting)
Tiada login: **sesiapa yang ada pautan boleh melihat dan mengubah data**. Hantar pautan kepada AJK sahaja. Jika pautan bocor, jana semula kunci di Supabase (*Settings → API*) dan hantar pautan baharu. Sandaran: **Tetapan → Muat turun sandaran**.

## Modul
Dashboard · Direktori AJK · Pengurusan Tugasan (lampiran, sejarah kemajuan) · Pusat Susulan (WhatsApp melalui pautan `wa.me`, tiada API key) · Prestasi Unit · Senarai Semak Majlis · Laporan (PDF/Excel + sejarah) · Tetapan.
Pilih nama anda pada kali pertama supaya kemas kini direkodkan atas nama anda (bukan kata laluan).

## Nota
- Hanya no. telefon Pengarah diisi; tambah no. AJK lain di Direktori untuk guna butang WhatsApp.
- 24 tugasan permulaan ialah **draf** dengan tarikh akhir **cadangan** (kertas cadangan rasmi tidak dibekalkan). Semak dan laraskan.
- Pelan percuma Supabase menghentikan projek yang tidak aktif 7 hari; buka app sekali seminggu atau klik *Restore* jika berhenti.

## Pembangunan
```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # hasil statik dalam out/
npm test             # ujian logik terhadap Postgres (PGURL=postgres://... )
```

## Halaman RSVP (jemputan awam)

Halaman jemputan bergaya kad kahwin dengan tema laut, muzik latar, gelembung dan ikan bergerak. Terletak di `public/JemputanHariAnugerahAkramin2026/` (alamat untuk ibu bapa: `<laman>/JemputanHariAnugerahAkramin2026/`; `/rsvp/` dialihkan ke sini). Halaman admin di `/rsvp/admin/`. Tiada pergantungan; semua dalam satu fail.

- **Pengesahan kehadiran:** jalankan `supabase/rsvp.sql` sekali. Pengunjung hanya boleh *menambah* rekod; data dilihat di SQL Editor. Pautan yang diberi kepada ibu bapa membawa konfigurasi Supabase di `#k=` (sama seperti app AJK).
- **Surat jemputan mengikut nama pelajar (cara disyorkan, tanpa kod):** jalankan `supabase/surat.sql` sekali (tukar `GANTI-KATA-LALUAN` dahulu). Kemudian buka `<laman>/rsvp/admin/`, masukkan kata laluan, dan muat naik PDF. **Nama fail = nama penuh pelajar** (cth `AHMAD BIN ABDULLAH.pdf`). Ibu bapa taip nama pelajar di halaman RSVP dan terus memuat turun. Jadual surat tidak boleh dibaca terus; akses hanya melalui fungsi yang dilindungi (muat naik, senarai dan padam memerlukan kata laluan admin; muat turun memerlukan cincang nama yang betul).
- **Sandaran tanpa pangkalan data:** `python3 scripts/rsvp-surat.py <folder-pdf>` menyalin PDF ke `public/JemputanHariAnugerahAkramin2026/surat/` dengan nama rawak dan menulis `index.json` (cincang nama sahaja).

**Pautan bersih tanpa `#k=`:** tambah dua pembolehubah repo di GitHub (Settings, Secrets and variables, Actions, tab Variables): `SUPABASE_URL` (alamat asas, tanpa `/rest/v1/`) dan `SUPABASE_ANON_KEY`. Semasa deploy, workflow menulis `config.js` (kunci anon memang awam; keselamatan dijaga oleh RLS dan fungsi berkata laluan). Tiada kunci disimpan dalam git. Tanpa pembolehubah ini, guna pautan dengan `#k=...`.

**Bukti pembayaran RM30:** jalankan `supabase/bukti.sql` sekali (selepas `surat.sql`). Ibu bapa memuat naik resit (gambar atau PDF) di bahagian pembayaran halaman jemputan; gambar dikecilkan di pelayar sebelum dihantar. Admin melihat dan memadam bukti di `/rsvp/admin/`. Jadual tidak boleh dibaca terus; had: 5 bukti setiap nama dan 3000 keseluruhan.

**Semakan surat oleh guru (baca sahaja):** jalankan `supabase/semak.sql` sekali, kemudian tetapkan kata laluan guru (arahan di hujung fail itu). Guru membuka `<laman>/rsvp/semak/` atau menekan "Semak Surat Jemputan" dalam menu app AJK, memasukkan kata laluan guru, mencari nama, dan melihat PDF. Mereka tidak boleh memuat naik atau memadam. Butang "Lapor Kesalahan" membuka WhatsApp dengan nama surat. Kata laluan guru berasingan daripada kata laluan admin.

**Carian surat (terkini):** jalankan `supabase/surat3.sql` sekali. Carian terus membaca nama fail yang dimuat naik (contoh `SURAT JEMPUTAN ANUGERAH 2026 - FALISHA (TM).pdf` dibaca sebagai nama FALISHA, kod TM). Ibu bapa cukup menaip satu perkataan (minimum 3 huruf, permulaan perkataan sepadan), maksimum 10 padanan. Tiada langkah "bina carian" dan tiada muat naik semula diperlukan.

**Kehadiran RSVP (admin):** jalankan `supabase/rsvp2.sql` sekali. Halaman admin kemudian memaparkan jumlah keluarga hadir, jumlah hadirin, tidak hadir, bawa lebih 3 orang dan status yuran, dengan tapis dan carian. Hanya RSVP terkini bagi setiap pelajar dikira.

---

# Panduan Umrah · Mantop Travel Ipoh (`public/umrah/`)

Web app (PWA) untuk jemaah umrah. Boleh dipasang di skrin utama telefon dan **berfungsi tanpa internet**. Tiada login: data setiap jemaah disimpan dalam telefon mereka sendiri.

Alamat selepas deploy: `https://<nama-github>.github.io/Projek-Apps/umrah/`

**Modul:** Jadual program (diisi sendiri oleh jemaah ikut pakej) · Pakej *My 1st Time Umrah* + hotline (Panggil / WhatsApp) · Panduan langkah demi langkah (persediaan → ihram → tawaf → sa'ie → tahallul → Madinah → wada') · Rukun, wajib & larangan ihram · Bacaan & doa (Arab, rumi, maksud, saiz tulisan boleh diubah) · Kaunter tawaf & sa'ie · Checklist barang · Mutaba'ah amal harian · Kiriman doa (tanda tempat didoakan + mesej makluman) · Perbelanjaan (SAR/RM, kadar tukaran, bajet) · Maklumat penting (pasport, visa, flight, hotel, mutawwif, kecemasan + gambar dokumen) · Sandaran / pulih data.

**Ubah kandungan:** semua teks panduan, doa, checklist, harga pakej, cerita CTA dan nombor hotline ada dalam `public/umrah/data.js`. Gambar dalam `public/umrah/img/`.

**Audio doa:** letak fail (cth. `talbiyah.mp3`) dalam `public/umrah/audio/`, kemudian tambah `audio: "audio/talbiyah.mp3",` pada bacaan berkenaan dalam `data.js`. Butang main akan muncul secara automatik.
Selepas mengubah fail, naikkan nombor `CACHE` dalam `public/umrah/sw.js` supaya telefon jemaah menerima versi baharu.

> ⚠️ Kandungan agama (terutamanya teks Arab dan hukum) perlu disemak oleh mutawwif / ustaz sebelum diedarkan kepada jemaah.
