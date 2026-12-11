# RekapQ — Catat Order & Deadline

Aplikasi web ringan, satu kode untuk dua tampilan: layar kecil (HP/Android) tampil seperti aplikasi, layar lebar (≥ 900px) tampil sebagai versi web. Mencatat order, membaca deadline otomatis dari teks bahasa Indonesia, dan memantau status pekerjaan. Data disimpan di browser (localStorage).

## Struktur
- `index.html` — halaman Order dan Info (cara pakai, FAQ, privasi, dll.), navigasi bawah, sheet tambah/edit
- `style.css` — tema gelap/terang, layout mobile-first
- `js/parser.js` — pembaca tanggal & jam dari teks bebas
- `js/app.js` — logika (order, status, urutan manual, undo, tema)
- `manifest.webmanifest`, `icons/` — agar bisa dipasang ke layar utama (Add to Home screen)
- `robots.txt`, `sitemap.xml` — SEO

## Cara pakai singkat
- Tombol ＋ di tengah bawah → tulis order (satu per baris) → Tambah
- Ketuk tombol status di kartu: Belum → Proses → Selesai
- Urutan **Manual** menampilkan tombol ▲ ▼ di kartu

## Pasang di HP (Android)
Buka di Chrome → menu ⋮ → **Tambahkan ke layar utama** / **Instal aplikasi**.

## Dua tampilan otomatis
- **HP (< 900px):** navigasi bawah, tombol ＋, form tambah berupa sheet dari bawah.
- **Web (≥ 900px):** tampilan dashboard: sidebar menu di kiri, bar tambah cepat (Enter = tambah, Shift+Enter = baris baru), kartu ringkasan, daftar order bergaya tabel (Status | Order | Deadline | Sisa waktu | Aksi), dan panel kanan berisi progres + deadline terdekat.
- Memutar/mengubah ukuran layar langsung berganti tampilan tanpa muat ulang.
