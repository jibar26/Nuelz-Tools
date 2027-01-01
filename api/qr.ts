import type { VercelRequest, VercelResponse } from '@vercel/node';
import { checkRateLimit, getClientIp, getSql, isSafeHttpUrl, randomSlug } from './_lib/db.js';

const ALLOWED_THEMES = new Set(['rose-berry', 'tulip-magenta', 'marigold-sunset', 'sage-botanical']);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const sql = getSql();

  if (req.method === 'GET') {
    const slug = String(req.query.slug || '').trim().toLowerCase();
    if (!/^[a-z0-9-]{4,24}$/.test(slug)) {
      return res.status(400).json({ error: 'Slug QR tidak valid.' });
    }
    if (!sql) {
      return res.status(503).json({ error: 'Database belum dikonfigurasi.' });
    }
    try {
      const rows = await sql`
        UPDATE floral_qr_links
        SET views = views + 1
        WHERE slug = ${slug}
        RETURNING slug, target_url, flower_theme, title, views, created_at
      `;
      if (!rows.length) return res.status(404).json({ error: 'Tautan QR tidak ditemukan.' });
      return res.status(200).json({ ...rows[0], storage: 'database' });
    } catch {
      return res.status(500).json({ error: 'Gagal memuat tautan QR.' });
    }
  }

  if (req.method === 'POST') {
    const ip = getClientIp(req.headers);
    if (!checkRateLimit(`qr:${ip}`, 20, 60_000)) {
      return res.status(429).json({ error: 'Terlalu banyak permintaan. Coba lagi sebentar.' });
    }
    const body = typeof req.body === 'object' && req.body ? req.body : {};
    const targetUrl = String(body.target_url || '').trim();
    const flowerTheme = ALLOWED_THEMES.has(String(body.flower_theme))
      ? String(body.flower_theme)
      : 'rose-berry';
    const title = String(body.title || '').trim().slice(0, 120);

    if (!targetUrl || targetUrl.length > 2048 || !isSafeHttpUrl(targetUrl)) {
      return res.status(400).json({ error: 'URL tujuan harus berupa tautan http:// atau https:// yang valid.' });
    }
    if (!sql) {
      return res.status(503).json({ error: 'Database tidak tersedia; gunakan mode stateless.' });
    }

    try {
      const slug = randomSlug(8);
      const rows = await sql`
        INSERT INTO floral_qr_links (slug, target_url, flower_theme, title)
        VALUES (${slug}, ${targetUrl}, ${flowerTheme}, ${title})
        RETURNING slug, target_url, flower_theme, title, views, created_at
      `;
      return res.status(201).json({ ...rows[0], storage: 'database' });
    } catch {
      return res.status(500).json({ error: 'Gagal menyimpan tautan pendek QR.' });
    }
  }

  return res.status(405).json({ error: 'Method tidak diizinkan.' });
}
