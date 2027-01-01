# Panduan Deploy Live Nuelz Toolz ke Shared Hosting cPanel + MySQL

Nuelz Toolz dirancang agar **100% kompatibel** dengan Shared Hosting cPanel standar (Apache + PHP 8+ + MySQL/MariaDB) tanpa perlu VPS atau Node.js SSR.

## Langkah 1 — Build Frontend Statis
Di komputer lokal (atau CI):
```bash
npm install
npm run build
```
Hasil build statis berada di folder `dist/`.

## Langkah 2 — Buat Database MySQL di cPanel
1. Buka **cPanel → MySQL® Databases** (atau **Manage My Databases**).
2. Buat database baru (contoh: `user_nuelz_toolz`), buat user + password kuat, lalu berikan **ALL PRIVILEGES** ke database tersebut.
3. Buka **phpMyAdmin**, pilih database tersebut, lalu import file `cpanel/schema.sql`.
   > **Catatan Privasi:** Hanya ada 3 tabel metadata ringan (`floral_qr_links`, `tool_usage_stats`, `tool_feedback`). Tidak ada tabel penyimpanan file pengguna.

## Langkah 3 — Upload File ke `public_html`
1. Upload seluruh isi folder `dist/` ke `public_html/` (pastikan `index.html` dan folder `assets/` ada langsung di `public_html/`).
2. Upload file `cpanel/.htaccess` ke `public_html/.htaccess`.
3. Upload folder `cpanel/api-php/` ke `public_html/api-php/`.
4. Di dalam `public_html/api-php/`, salin `config.example.php` menjadi `config.php` lalu isi `db_host`, `db_name`, `db_user`, dan `db_pass` sesuai database cPanel Anda.

## Langkah 4 — Verifikasi Keamanan & Endpoint
1. Buka `https://domain-anda.com/api/health` → pastikan muncul `{"ok":true,"database":"mysql","zeroFileStorage":true}`.
2. Pastikan membuka `https://domain-anda.com/api-php/config.php` mengembalikan **403 Forbidden** (sudah diblokir otomatis oleh `.htaccess`).
3. Uji buat Floral 3D QR Shortlink, Edit PDF, dan halaman lain. Selesai!
