import { describe, it, expect } from 'vitest';
import {
  isSafeHttpUrl,
  extractYouTubeVideoId,
  encodeSharePayload,
  decodeSharePayload,
  formatBytes,
} from './security';
import { TOOLS, TOOL_MAP, CATEGORIES } from '../data/tools';
import { contrastRatio } from '../components/tools/colour/ColourSuite';
import { cleanWhisperHallucinations } from '../components/tools/flagship/VideoToTextStudio';
import { toWinAnsiSafe } from '../components/tools/flagship/PdfEditStudio';

describe('Nuelz Toolz Security & URL Validation', () => {
  it('accepts safe http/https URLs and rejects javascript/data protocols', () => {
    expect(isSafeHttpUrl('https://nuelz-toolz.vercel.app')).toBe(true);
    expect(isSafeHttpUrl('http://example.com/path?a=1')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('not a url')).toBe(false);
  });

  it('extracts YouTube video IDs from watch, youtu.be, shorts, and embed URLs', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://evil.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  });

  it('round-trips stateless Floral QR share payloads cleanly', () => {
    const payload = { u: 'https://nuelz-toolz.vercel.app', th: 'rose-berry', ti: 'Taman Mawar' };
    const token = encodeSharePayload(payload);
    expect(decodeSharePayload(token)).toEqual(payload);
  });

  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.00 KB');
  });

  it('cleans stuck Whisper syllable repetition hallucinations cleanly', () => {
    expect(cleanWhisperHallucinations('[MENGENGENGENGENGENGENGENGENG]')).toBe('[MENG]');
    expect(cleanWhisperHallucinations('Halo semua selamat datang di Nuelz Toolz.')).toBe(
      'Halo semua selamat datang di Nuelz Toolz.'
    );
  });

  it('preserves PDF WinAnsi punctuation like em-dash and bullets without replacing with question marks', () => {
    expect(toWinAnsiSafe('Systems — Requirements • “Guidance”')).toBe(
      'Systems — Requirements • “Guidance”'
    );
  });
});

describe('Nuelz Toolz Catalog & Palette Integrity', () => {
  it('registers over 115 unique tools across all categories without duplicate IDs', () => {
    expect(TOOLS.length).toBeGreaterThanOrEqual(115);
    expect(Object.keys(TOOL_MAP).length).toBe(TOOLS.length);
    const catIds = new Set(CATEGORIES.map((c) => c.id));
    for (const tool of TOOLS) {
      expect(catIds.has(tool.category)).toBe(true);
    }
  });

  it('includes Edit PDF, Floral 3D QR, Video-to-Text, YouTube, and core delphitools', () => {
    for (const requiredId of [
      'pdf-edit',
      'floral-qr',
      'video-to-text',
      'youtube-tools',
      'pdf-merge',
      'pdf-split',
      'pdf-compressor',
      'image-ditherer',
      'riso-separator',
      'zine-imposer',
      'shavian-transliterator',
      'algebra-calc',
      'file-encrypter',
    ]) {
      expect(TOOL_MAP[requiredId]).toBeDefined();
    }
  });

  it('meets WCAG AA contrast for primary Berry Rose (#A23D64) button with white text', () => {
    expect(contrastRatio('#FFFFFF', '#A23D64')).toBeGreaterThan(4.5);
    expect(contrastRatio('#2D1B24', '#FDF8F6')).toBeGreaterThan(12);
  });
});
