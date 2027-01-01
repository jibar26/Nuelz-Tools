import type { VercelRequest, VercelResponse } from '@vercel/node';
import { checkRateLimit, getClientIp, getSql } from './_lib/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const sql = getSql();

  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
    if (!sql) return res.status(200).json({ stats: [] });
    try {
      const rows = await sql`
        SELECT tool_id, uses_count
        FROM tool_usage_stats
        ORDER BY uses_count DESC
        LIMIT 150
      `;
      return res.status(200).json({ stats: rows });
    } catch {
      return res.status(200).json({ stats: [] });
    }
  }

  if (req.method === 'POST') {
    const ip = getClientIp(req.headers);
    if (!checkRateLimit(`stats:${ip}`, 90, 60_000)) {
      return res.status(429).json({ ok: false });
    }
    const body = typeof req.body === 'object' && req.body ? req.body : {};
    const toolId = String(body.tool_id || '').trim().toLowerCase();
    if (!/^[a-z0-9-]{2,64}$/.test(toolId)) {
      return res.status(400).json({ error: 'tool_id tidak valid.' });
    }
    if (!sql) return res.status(200).json({ ok: true, stored: false });
    try {
      await sql`
        INSERT INTO tool_usage_stats (tool_id, uses_count, updated_at)
        VALUES (${toolId}, 1, NOW())
        ON CONFLICT (tool_id)
        DO UPDATE SET uses_count = tool_usage_stats.uses_count + 1, updated_at = NOW()
      `;
      return res.status(200).json({ ok: true, stored: true });
    } catch {
      return res.status(200).json({ ok: false });
    }
  }

  return res.status(405).json({ error: 'Method tidak diizinkan.' });
}
