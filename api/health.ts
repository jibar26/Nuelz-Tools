import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSql } from './_lib/db.js';

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const sql = getSql();
  let dbConnected = false;
  if (sql) {
    try {
      await sql`SELECT 1 AS ok`;
      dbConnected = true;
    } catch {
      dbConnected = false;
    }
  }
  return res.status(200).json({
    ok: true,
    service: 'nuelz-toolz-api',
    zeroFileStorage: true,
    database: dbConnected ? 'neon-postgres' : 'stateless-fallback',
  });
}
