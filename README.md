# Nuelz Toolz

> **Floral Glassmorphism All-in-One Creative & Productivity Toolkit** — 120+ alat dalam satu tempat, 100% lokal di browser, tanpa login, tanpa paywall, dan **Zero File Storage** (file yang diunggah tidak pernah disimpan di server maupun database).

## Fitur Utama

- **PDF & Print Studio (iLovePDF + delphi.tools):**
  - **Edit PDF Studio:** Klik langsung teks lama untuk mengubahnya, tambah kotak teks baru, tanda tangan, gambar, highlight, coretan, dan whiteout, lalu ekspor PDF bersih secara lokal.
  - Merge, Split, Organiser, Compressor, PDF ↔ Images, Rotate & Crop, Watermark, Page Numbers, Protect/Metadata, Redact, Compare, PDF to Text/Markdown, OCR lokal (Tesseract.js), Preflight, Print Imposer, Mini-Zine Imposer, dan Paper Sizes.
- **Floral 3D QR Garden (Mawar & Tulip 3D):**
  - Inspirasi `tree.icqr.com` bertema taman mawar & tulip 3D (`Three.js`) dengan 4 tema bunga palet `#EDCE62`, `#D26C55`, `#A23D64`, `#BC3F9B`, `#E5BED0`, `#8E996E`.
  - Klik taman bunga untuk morph kelopak menjadi QR datar kontras tinggi yang 100% scannable, plus unduh PNG/SVG & tautan berbagi (shortlink SQL atau mode stateless).
- **Audio, Video & YouTube Studio (Gratis Tanpa API AI Berbayar):**
  - **Video & Audio to Script (Auto Subtitle):** Transkripsi gratis di browser (Whisper ONNX WASM + Web Speech API) dengan ekspor TXT, SRT, VTT.
  - **YouTube Script & Converter Hub:** Ekstrak transkrip/subtitle, info, thumbnail HD + opsi koneksi worker `yt-dlp`/Cobalt pribadi.
  - Lengkap dengan 16 utilitas Audio & Video (`delphi.tools`).
- **Katalog Lengkap 107+ Utilitas `delphi.tools`:**
  - Images & Assets (20 alat), Social Media Kit (4 alat), Colour & Palettes (11 alat), Typography & Text (14 alat), Dev Tools (8 alat), Security & AES-256 File Encrypter (5 alat), Codes/Ciphers (7 alat), Calculators (8 alat), Linguistics & Fun (4 alat).

## Privasi & Zero File Storage

Seluruh pemrosesan file berjalan di memori browser perangkat Anda. Database SQL (Neon Postgres pada demo Vercel, MySQL pada live cPanel) **hanya** menyimpan metadata ringan non-file: shortlink Floral QR, angka penggunaan anonim, dan pesan masukan pengguna.

## Pengembangan Lokal

```bash
npm install
npm run dev
npm run test
npm run build
```

## Deploy Dual-Target

- **Demo Otomatis di Vercel:** Terhubung langsung ke repository GitHub dengan Serverless API (`/api/*`) + Neon Postgres (`database/neon-schema.sql`).
- **Live di Shared Hosting cPanel + MySQL:** Ikuti panduan lengkap di [cpanel/DEPLOY_CPANEL.md](cpanel/DEPLOY_CPANEL.md).
