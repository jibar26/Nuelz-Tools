import type { VercelRequest, VercelResponse } from '@vercel/node';
import { checkRateLimit, getClientIp } from './_lib/db.js';

function extractVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (['youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if (['shorts', 'embed', 'live', 'v'].includes(parts[0]) && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/<[^>]+>/g, '');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method tidak diizinkan.' });
  const ip = getClientIp(req.headers);
  if (!checkRateLimit(`yt:${ip}`, 25, 60_000)) {
    return res.status(429).json({ error: 'Terlalu banyak permintaan YouTube. Tunggu sebentar.' });
  }

  const rawUrl = String(req.query.url || '');
  const preferredLang = String(req.query.lang || 'id').replace(/[^a-zA-Z-]/g, '').slice(0, 8) || 'id';
  const videoId = extractVideoId(rawUrl);

  if (!videoId) {
    return res.status(400).json({ error: 'URL YouTube tidak valid.' });
  }

  const thumbnails = [
    { quality: 'Max HD (1280×720)', url: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg` },
    { quality: 'Standard (640×480)', url: `https://i.ytimg.com/vi/${videoId}/sddefault.jpg` },
    { quality: 'High (480×360)', url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` },
  ];

  let title = `YouTube Video (${videoId})`;
  let author = 'YouTube';

  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { headers: { 'User-Agent': 'NuelzToolz/1.0' } }
    );
    if (oembedRes.ok) {
      const meta = (await oembedRes.json()) as { title?: string; author_name?: string };
      if (meta.title) title = meta.title;
      if (meta.author_name) author = meta.author_name;
    }
  } catch {
    // Non-fatal
  }

  let transcript: { start: number; duration: number; text: string }[] = [];
  let transcriptLanguage = '';
  let note = '';

  try {
    const watchRes = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=${preferredLang}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': `${preferredLang},en;q=0.9`,
      },
    });
    const html = await watchRes.text();
    const match = html.match(/"captionTracks":(\[.*?\])/);
    if (match) {
      const tracks = JSON.parse(match[1]) as { baseUrl?: string; languageCode?: string; name?: { simpleText?: string } }[];
      const chosen =
        tracks.find((t) => t.languageCode === preferredLang) ||
        tracks.find((t) => t.languageCode === 'en') ||
        tracks[0];
      if (chosen?.baseUrl && chosen.baseUrl.startsWith('https://www.youtube.com/api/timedtext')) {
        transcriptLanguage = chosen.name?.simpleText || chosen.languageCode || '';
        const capRes = await fetch(chosen.baseUrl);
        const xml = await capRes.text();
        const segRegex = /<text start="([^"]+)"(?: dur="([^"]+)")?[^>]*>([\s\S]*?)<\/text>/g;
        let m: RegExpExecArray | null;
        while ((m = segRegex.exec(xml)) !== null) {
          const text = decodeXmlEntities(m[3]).trim();
          if (text) {
            transcript.push({
              start: parseFloat(m[1]) || 0,
              duration: parseFloat(m[2] || '3') || 3,
              text,
            });
          }
        }
      }
    } else {
      note = 'YouTube tidak mengekspos track caption publik untuk video ini dari IP serverless saat ini.';
    }
  } catch {
    note = 'Gagal mengambil caption publik YouTube saat ini.';
  }

  return res.status(200).json({
    videoId,
    title,
    author,
    thumbnails,
    transcript,
    transcriptLanguage,
    transcriptAvailable: transcript.length > 0,
    note: note || undefined,
  });
}
