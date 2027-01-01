import type { VercelRequest, VercelResponse } from '@vercel/node';
import { checkRateLimit, getClientIp, getSql } from './_lib/db.js';

const ALLOWED_CATS = new Set(['suggestion', 'bug', 'praise']);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method tidak diizinkan.' });
  }
  const ip = getClientIp(req.headers);
  if (!checkRateLimit(`fb:${ip}`, 8, 60_000)) {
    return res.status(429).json({ error: 'Terlalu banyak pengiriman. Tunggu 1 menit ya.' });
  }

  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const category = ALLOWED_CATS.has(String(body.category)) ? String(body.category) : 'suggestion';
  const message = String(body.message || '').trim().slice(0, 1000);
  const toolId = body.tool_id ? String(body.tool_id).trim().slice(0, 64) : null;

  if (message.length < 5) {
    return res.status(400).json({ error: 'Pesan terlalu singkat (minimal 5 karakter).' });
  }

  const sql = getSql();
  if (!sql) {
    return res.status(200).json({ ok: true, stored: false });
  }

  try {
    await sql`
      INSERT INTO tool_feedback (category, message, tool_id)
      VALUES (${category}, ${message}, ${toolId})
    `;
    return res.status(201).json({ ok: true, stored: true });
  } catch {
    return res.status(500).json({ error: 'Gagal menyimpan masukan.' });
  }
}
