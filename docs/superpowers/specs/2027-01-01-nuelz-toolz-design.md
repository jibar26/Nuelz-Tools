# Nuelz Toolz — Architecture & Design Specification

**Date:** 2027-01-01
**Product Name:** Nuelz Toolz
**Repository:** `jibar26/Nuelz-Tools`
**Deployment Targets:**
- **Live Demo:** Vercel (GitHub auto-deploy + Serverless API `/api/*` + Neon Postgres Free Tier)
- **Production Self-Host:** cPanel Shared Hosting (`public_html` static build + `.htaccess` + `api-php/` PHP 8+ PDO + MySQL)

---

## 1. Vision & Goals

**Nuelz Toolz** is a privacy-first, floral glassmorphism all-in-one web toolkit combining:
1. The complete local-first utility catalog inspired by `delphi.tools` (107 tools across PDF/Print, Images, Social Media, Audio/Video, Colour, Typography/Text, Dev Tools, Security, Codes, Calculators, and Linguistics).
2. An expanded **iLovePDF-grade PDF Studio**, centered on **Edit PDF** (click-to-edit existing PDF text + add text, signatures, images, highlights, freehand drawing, shapes, redaction) plus Merge, Split, Organize, Compress, Rotate/Crop, Watermark, Page Numbers, Images ↔ PDF, Protect/Unlock, Compare, PDF→Text/Markdown, and in-browser OCR.
3. **Floral 3D QR Garden** (inspired by `tree.icqr.com`), rendering an interactive 3D Rose & Tulip garden in WebGL (`three.js`) whose petals morph on click into a high-contrast, 100%-scannable flat QR code, shareable via shortlink or compressed URL hash.
4. **Free Media & YouTube Studio** (zero paid AI tokens):
   - Local Video/Audio-to-Text transcription via in-browser Whisper ONNX (`@huggingface/transformers`) + live dictation fallback, exporting TXT/SRT/VTT.
   - YouTube Script/Transcript & Thumbnail/Metadata extractor via lightweight proxy API.
   - Local browser-based Video/Audio converter, trimmer, muter, and GIF generator.
   - Optional user-supplied self-hosted worker URL (`yt-dlp` / Cobalt compatible) stored only in browser `localStorage` for future VPS integration.

## 2. Privacy & Zero-File-Storage Guarantee

- **Zero uploaded files are stored in any database or server disk.**
- All file processing (PDFs, images, audio, video, encryption, QR rendering, local Whisper transcription) executes strictly inside the user's browser memory.
- **SQL Database (Neon Postgres on Vercel / MySQL on cPanel)** stores **only non-file metadata**:
  - `floral_qr_links`: short slug, target URL/text, flower theme, view/scan counter, timestamps.
  - `tool_usage_stats`: tool ID and anonymous integer usage count (no IP, no user data, no filenames).
  - `tool_feedback`: optional user tool requests/feedback (sanitized text, rate-limited).
- A persistent **Privacy Trust Badge** and full **Privacy & Disclaimer Modal** (using native `<dialog closedby="any">` with Safari backdrop fallback) clearly state this policy.

## 3. Visual Design System — Glassmorphism Rose & Tulip

### Palette (Strict Role Discipline)
| Token | Hex | Purpose |
| :--- | :--- | :--- |
| `--petal-pink` | `#E5BED0` | Ambient floral mesh accents, subtle glass border tint, soft hover states |
| `--berry-rose` | `#A23D64` | **Primary CTA**, active navigation, focus rings (WCAG AA contrast with white text) |
| `--tulip-magenta` | `#BC3F9B` | Interactive highlights, active floral gradients, featured indicators |
| `--terracotta` | `#D26C55` | PDF Studio & warm alert accents |
| `--marigold-gold` | `#EDCE62` | Warm ambient light, favorite star, decorative petal highlights (never body text on white) |
| `--botanical-sage` | `#8E996E` | Privacy trust badge, success states, botanical leaf artwork |
| `--canvas-light` | `#FDF8F6` | Warm blush ivory background |
| `--ink-primary` | `#2D1B24` | Deep plum charcoal body text (high readability) |
| `--canvas-dark` | `#181016` | Optional "Midnight Rose Garden" dark mode surface |

### UI/UX Principles
- **Selective Glassmorphism:** Frosted glass (`backdrop-filter: blur(16px)`, `rgba(255,255,255,0.74)`) on primary chrome, hero dropzone, and modals; clean high-contrast surfaces inside dense workspaces (PDF Editor, Code/Text tools) to prevent eye strain and maintain 60fps on mobile.
- **Botanical Rose & Tulip Motifs:** Lightweight custom inline SVG rose & tulip line-art/watercolor accents framed at viewport edges (`aria-hidden="true"`), never obstructing readable text.
- **Smart Drop-First Hero:** Drag-and-drop any file (PDF, image, audio, video, font, JSON) or paste a URL to immediately jump to matching tools.
- **Instant Command Palette (`Ctrl+K` / `Cmd+K`):** Search across all 120+ tools by name, Indonesian/English keywords, or category.
- **Accessibility & Modern Web Standards:** Native `<dialog closedby="any">` with click-outside fallback, skip-to-content link, keyboard-navigable sidebar/drawer with `aria-expanded`, `:focus-visible` high-contrast outline (`#A23D64`), `prefers-reduced-motion` support, and `color-scheme` support.

## 4. Architecture (Approach B — Dual Deploy)

```text
Nuelz-Tools/
├── src/
│   ├── styles/              # Design tokens, glassmorphism utilities, dark mode
│   ├── data/                # Complete 120+ tool registry, categories, keywords
│   ├── lib/                 # Shared helpers: API client, security/sanitization, PDF/Image/Audio/QR engines
│   ├── components/
│   │   ├── layout/          # Shell, FloralBackground, Sidebar, CommandPalette, PrivacyModal
│   │   ├── common/          # FileDropzone, ToolShell, DownloadButton, CopyButton
│   │   └── tools/           # Lazy-loaded category suites & flagship studios
│   │       ├── flagship/    # PdfEditStudio, FloralQrGarden, VideoToTextStudio, YouTubeStudio
│   │       ├── pdf/         # All iLovePDF + delphitools PDF & Print tools
│   │       ├── image/       # All 24 Image, Asset & Social Media tools
│   │       ├── media/       # All 16 Audio & Video tools
│   │       ├── colour/      # All 11 Colour & Design tools
│   │       ├── text/        # All 14 Typography & Text tools
│   │       ├── dev/         # All 13 Dev & Security tools
│   │       └── calc/        # All 20 Codes, Calculators & Linguistics tools
│   └── pages/               # HomePage, ToolPage, SharedQrPage (/q/:slug)
├── api/                     # Vercel Serverless Functions (Node.js + Neon Postgres)
│   ├── _lib/                # db.ts (lazy neon()), security.ts (CORS, rate-limit, validation)
│   ├── health.ts
│   ├── qr.ts                # POST create shortlink / GET resolve slug
│   ├── stats.ts             # GET popular counts / POST increment tool usage
│   ├── feedback.ts          # POST submit sanitized feedback/tool request
│   └── youtube.ts           # GET free YouTube transcript + oEmbed metadata/thumbnails
├── cpanel/                  # Drop-in Shared Hosting cPanel Package
│   ├── .htaccess            # SPA fallback + security headers + gzip/caching
│   ├── schema.sql           # MySQL 8 / MariaDB schema (zero file storage)
│   ├── api-php/             # PHP 8+ PDO API matching exact /api/* endpoints
│   └── DEPLOY_CPANEL.md     # Complete deployment checklist for cPanel
├── database/
│   └── neon-schema.sql      # PostgreSQL schema for Neon (Vercel Demo)
├── vercel.json              # SPA rewrites + API routing + Security Headers (CSP, HSTS, etc.)
└── docs/superpowers/specs/  # Design specification
```

## 5. Security Hardening

1. **HTTP Security Headers (`vercel.json` & `cpanel/.htaccess`):**
   - `Content-Security-Policy` (restricting scripts, objects, framing; allowing `blob:` / `data:` / WASM for local tools)
   - `X-Content-Type-Options: nosniff`
   - `X-Frame-Options: DENY`
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `Permissions-Policy` (only allowing microphone/camera/display-capture on self when user activates recorder tools)
2. **Backend API Security (Vercel & PHP):**
   - Parameterized SQL queries only (Neon tagged template literals / PHP PDO prepared statements — zero SQL injection).
   - Strict URL validation (`http:` / `https:` only, rejecting `javascript:` / `data:` / private SSRF IPs on YouTube/QR endpoints).
   - In-memory/DB rate limiting and payload size caps on POST endpoints.
   - Strict JSON responses with HTML entity escaping / no `dangerouslySetInnerHTML` on untrusted strings.
3. **Zero Secret Leakage:**
   - `DATABASE_URL` exists strictly server-side in Vercel environment variables / cPanel `config.php` (never prefixed with `VITE_`).

## 6. Verification Plan

- TypeScript strict check (`tsc --noEmit`) & Vite production build (`npm run build`).
- Automated unit tests (`vitest`) verifying core tool engines (PDF edit/merge/split, QR matrix generation, colour math, ciphers, calculators, URL validation/sanitization).
- Live browser visual & interactive verification on both desktop & mobile viewports (zero console errors, working Edit PDF, working 3D Floral QR morph, working Command Palette & Disclaimer modal).
- Live Vercel deployment + end-to-end API health, Neon Postgres QR shortlink persistence, and security header verification.
