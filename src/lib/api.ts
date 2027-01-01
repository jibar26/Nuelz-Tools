/**
 * Dual-Deploy API client for Nuelz Toolz.
 * Works seamlessly with:
 *  - Vercel Serverless Functions (/api/*) connected to Neon Postgres
 *  - cPanel Shared Hosting PHP API (/api/* rewritten via .htaccess to /api-php/*.php) + MySQL
 *  - Graceful local fallback when offline or DB unavailable.
 *
 * ZERO uploaded files are ever sent to these endpoints.
 */

const API_BASE = import.meta.env.VITE_API_BASE || '/api';

export interface FloralQrRecord {
  slug: string;
  target_url: string;
  flower_theme: string;
  title?: string;
  views?: number;
  created_at?: string;
  storage?: 'database' | 'stateless';
}

export interface YouTubeInfoResult {
  videoId: string;
  title: string;
  author: string;
  thumbnails: { quality: string; url: string }[];
  transcript: { start: number; duration: number; text: string }[];
  transcriptLanguage?: string;
  transcriptAvailable: boolean;
  note?: string;
}

export async function createFloralQrShortlink(payload: {
  target_url: string;
  flower_theme: string;
  title?: string;
}): Promise<FloralQrRecord | null> {
  try {
    const res = await fetch(`${API_BASE}/qr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    return (await res.json()) as FloralQrRecord;
  } catch {
    return null;
  }
}

export async function resolveFloralQrShortlink(slug: string): Promise<FloralQrRecord | null> {
  try {
    const res = await fetch(`${API_BASE}/qr?slug=${encodeURIComponent(slug)}`);
    if (!res.ok) return null;
    return (await res.json()) as FloralQrRecord;
  } catch {
    return null;
  }
}

export async function trackToolUsage(toolId: string): Promise<void> {
  try {
    await fetch(`${API_BASE}/stats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool_id: toolId }),
      keepalive: true,
    });
  } catch {
    // Non-critical telemetry failure should never interrupt tools
  }
}

export async function fetchPopularTools(): Promise<Record<string, number>> {
  try {
    const res = await fetch(`${API_BASE}/stats`);
    if (!res.ok) return {};
    const data = (await res.json()) as { stats?: { tool_id: string; uses_count: number }[] };
    const map: Record<string, number> = {};
    for (const row of data.stats || []) {
      map[row.tool_id] = Number(row.uses_count) || 0;
    }
    return map;
  } catch {
    return {};
  }
}

export async function submitFeedback(payload: {
  category: string;
  message: string;
  tool_id?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || 'Gagal mengirim masukan.' };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Tidak dapat terhubung ke server API.' };
  }
}

export async function fetchYouTubeInfo(url: string, lang = 'id'): Promise<YouTubeInfoResult> {
  const res = await fetch(
    `${API_BASE}/youtube?url=${encodeURIComponent(url)}&lang=${encodeURIComponent(lang)}`
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengambil data YouTube.');
  }
  return data as YouTubeInfoResult;
}
