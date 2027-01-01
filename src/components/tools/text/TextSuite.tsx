import { useMemo, useState } from 'react';
import { marked } from 'marked';
import { diffWords } from 'diff';
import { Download } from 'lucide-react';
import { CopyButton } from '../../common/CopyButton';
import { FileDropzone } from '../../common/FileDropzone';
import { downloadBlob, sanitizeHtml } from '../../../lib/security';

const GLYPH_GROUPS = [
  { name: 'Bunga & Ornamen', items: ['✿', '❀', '❁', '✾', '✽', '❃', '❋', '❦', '❧', '✦', '✧', '✩', '❖', '♡', '♥', '❥'] },
  { name: 'Panah & Navigasi', items: ['→', '←', '↑', '↓', '↔', '↕', '↗', '↘', '↙', '↖', '⇒', '⇐', '⟶', '⟵', '↩', '↪'] },
  { name: 'Matematika & Sains', items: ['±', '×', '÷', '≠', '≈', '≤', '≥', '∞', '√', '∑', '∏', '∫', '∂', 'π', '°', 'µ'] },
  { name: 'Tipografi & Mata Uang', items: ['—', '–', '…', '•', '·', '©', '®', '™', '§', '¶', '€', '£', '¥', '₩', '₹', '฿'] },
];

const RHYME_WORDS = [
  'mawar', 'sabar', 'kabar', 'mekar', 'sinar', 'benar', 'segar', 'getar', 'hangat', 'semangat',
  'bunga', 'cinta', 'cerita', 'pelita', 'jelita', 'cita', 'kita', 'nyata', 'rasa', 'asa', 'bahasa',
  'senja', 'manja', 'puja', 'tulip', 'kelip', 'titip', 'langit', 'bait', 'indah', 'cerah', 'ramah',
  'rose', 'prose', 'close', 'glows', 'bloom', 'room', 'plume', 'light', 'bright', 'night', 'sight',
  'heart', 'art', 'start', 'part', 'dream', 'gleam', 'stream', 'grace', 'place', 'space',
];

export function TextSuite({ toolId }: { toolId: string }) {
  const [textA, setTextA] = useState('# Selamat Datang di Nuelz Toolz\n\nTulis catatan, artikel, atau dokumen **Markdown** dengan nyaman.\n\n- 100% lokal di browser\n- Aman dengan sanitasi DOMPurify');
  const [textB, setTextB] = useState('# Selamat Datang di Nuelz Toolz\n\nTulis catatan kreatif, artikel, atau dokumen **Markdown** dengan nyaman.\n\n- 100% lokal di browser\n- Privasi terjaga tanpa database file');
  const [docFormat, setDocFormat] = useState<'html' | 'txt' | 'md'>('html');
  const [largeText, setLargeText] = useState('NUELZ-2027');
  const [basePx, setBasePx] = useState(16);
  const [pxInput, setPxInput] = useState(24);
  const [lhFontSize, setLhFontSize] = useState(16);
  const [lhWidth, setLhWidth] = useState(640);
  const [scaleRatio, setScaleRatio] = useState(1.25);
  const [fontName, setFontName] = useState('');
  const [fontSample, setFontSample] = useState('Mawar & Tulip bermekaran di taman kaca Nuelz Toolz 0123456789');
  const [rhymeQuery, setRhymeQuery] = useState('mawar');

  const safeMarkdownHtml = useMemo(() => {
    const raw = marked.parse(textA, { async: false }) as string;
    return sanitizeHtml(raw);
  }, [textA]);

  if (toolId === 'markdown-writer') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 justify-end">
          <CopyButton text={textA} label="Salin Markdown" />
          <CopyButton text={safeMarkdownHtml} label="Salin HTML" />
          <button type="button" onClick={() => downloadBlob(new Blob([textA], { type: 'text/markdown' }), 'nuelz-note.md')} className="btn-primary px-3.5 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> Unduh .MD
          </button>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <textarea rows={14} value={textA} onChange={(e) => setTextA(e.target.value)} className="input-floral font-mono-code text-xs leading-relaxed" />
          <div className="p-5 rounded-xl border border-[var(--glass-border)] bg-[var(--canvas-alt)] prose prose-sm max-w-none overflow-auto" dangerouslySetInnerHTML={{ __html: safeMarkdownHtml }} />
        </div>
      </div>
    );
  }

  if (toolId === 'doc-converter') {
    const output =
      docFormat === 'html'
        ? `<!doctype html>\n<html lang="id">\n<head><meta charset="utf-8"><title>Nuelz Doc</title></head>\n<body>\n${safeMarkdownHtml}\n</body>\n</html>`
        : docFormat === 'txt'
        ? textA.replace(/[#*_`>-]/g, '').replace(/\n{3,}/g, '\n\n').trim()
        : textA;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="font-semibold">Konversi ke:
            <select value={docFormat} onChange={(e) => setDocFormat(e.target.value as 'html' | 'txt' | 'md')} className="input-floral ml-2">
              <option value="html">HTML Dokumen (.html)</option>
              <option value="txt">Plain Text (.txt)</option>
              <option value="md">Markdown (.md)</option>
            </select>
          </label>
          <CopyButton text={output} />
          <button type="button" onClick={() => downloadBlob(new Blob([output], { type: 'text/plain;charset=utf-8' }), `nuelz-doc.${docFormat}`)} className="btn-primary px-3.5 py-1.5 rounded-xl text-xs">Unduh .{docFormat}</button>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <textarea rows={12} value={textA} onChange={(e) => setTextA(e.target.value)} className="input-floral font-mono-code text-xs" />
          <textarea rows={12} readOnly value={output} className="input-floral font-mono-code text-xs bg-[var(--canvas-alt)]" />
        </div>
      </div>
    );
  }

  if (toolId === 'word-counter') {
    const words = textA.trim() ? textA.trim().split(/\s+/) : [];
    const sentences = textA.split(/[.!?]+/).filter((s) => s.trim().length > 0).length;
    const paragraphs = textA.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length;
    const freq = new Map<string, number>();
    words.forEach((w) => {
      const clean = w.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]/gi, '');
      if (clean.length >= 3) freq.set(clean, (freq.get(clean) || 0) + 1);
    });
    const topWords = Array.from(freq.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Kata<strong className="block text-xl text-[var(--berry)]">{words.length}</strong></div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Karakter<strong className="block text-xl">{textA.length}</strong></div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Kalimat<strong className="block text-xl">{sentences}</strong></div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Paragraf<strong className="block text-xl">{paragraphs}</strong></div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Waktu Baca<strong className="block text-xl">{Math.max(1, Math.ceil(words.length / 200))} mnt</strong></div>
        </div>
        <textarea rows={9} value={textA} onChange={(e) => setTextA(e.target.value)} className="input-floral w-full text-sm" placeholder="Ketik atau tempel naskah di sini..." />
        {topWords.length > 0 && (
          <div className="flex flex-wrap gap-2 text-xs">
            {topWords.map(([w, n]) => (
              <span key={w} className="px-2.5 py-1 rounded-lg bg-[var(--petal)]/35">{w} <strong>({n})</strong></span>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (toolId === 'text-diff') {
    const parts = diffWords(textA, textB);
    return (
      <div className="space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          <label className="space-y-1 text-xs font-semibold"><span>Teks Asli</span><textarea rows={7} value={textA} onChange={(e) => setTextA(e.target.value)} className="input-floral w-full font-mono-code text-xs" /></label>
          <label className="space-y-1 text-xs font-semibold"><span>Teks Revisi</span><textarea rows={7} value={textB} onChange={(e) => setTextB(e.target.value)} className="input-floral w-full font-mono-code text-xs" /></label>
        </div>
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] text-sm leading-relaxed whitespace-pre-wrap">
          {parts.map((p, i) => (
            <span
              key={i}
              className={
                p.added
                  ? 'bg-[var(--sage)]/35 text-[var(--sage-ink)] font-semibold px-0.5 rounded'
                  : p.removed
                  ? 'bg-[var(--terracotta)]/25 text-[var(--terracotta)] line-through px-0.5 rounded'
                  : ''
              }
            >
              {p.value}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'large-type') {
    return (
      <div className="space-y-4">
        <input value={largeText} onChange={(e) => setLargeText(e.target.value)} className="input-floral w-full text-base" placeholder="Ketik teks untuk ditampilkan raksasa..." />
        <div className="p-8 sm:p-12 rounded-2xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] text-center overflow-x-auto">
          <div className="font-mono-code font-bold tracking-wider break-all text-[clamp(2rem,8vw,6.5rem)] text-[var(--berry)]">
            {largeText || '—'}
          </div>
          <div className="flex flex-wrap justify-center gap-1.5 mt-6">
            {Array.from(largeText).map((ch, i) => (
              <div key={i} className="w-8 py-1 rounded-lg bg-[var(--surface-solid)] border border-[var(--glass-border)] text-center">
                <span className="block font-mono-code font-bold text-sm">{ch === ' ' ? '␣' : ch}</span>
                <span className="text-[10px] text-[var(--ink-subtle)]">{i + 1}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (toolId === 'px-to-rem') {
    const rem = +(pxInput / Math.max(1, basePx)).toFixed(4);
    return (
      <div className="space-y-4 max-w-xl">
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1 font-semibold"><span>Root Font Size (px)</span><input type="number" min={8} max={32} value={basePx} onChange={(e) => setBasePx(Number(e.target.value))} className="input-floral w-full" /></label>
          <label className="space-y-1 font-semibold"><span>Nilai Pixel (px)</span><input type="number" value={pxInput} onChange={(e) => setPxInput(Number(e.target.value))} className="input-floral w-full" /></label>
        </div>
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] flex items-center justify-between">
          <div><span className="text-xs text-[var(--ink-muted)] block">Hasil REM</span><strong className="font-mono-code text-2xl text-[var(--berry)]">{rem}rem</strong></div>
          <CopyButton text={`${rem}rem`} />
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs font-mono-code">
          {[12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72, 96].map((p) => (
            <div key={p} className="p-2 rounded-lg bg-[var(--canvas-alt)] text-center">{p}px → <strong>{+(p / basePx).toFixed(3)}rem</strong></div>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'line-height-calc') {
    const golden = +(1.618 - (1 / (2 * 1.618)) * (1 - lhWidth / (lhFontSize * lhFontSize * 1.618))).toFixed(2);
    const clamped = Math.max(1.2, Math.min(1.85, golden));
    return (
      <div className="space-y-4 max-w-2xl">
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <label className="font-semibold space-y-1"><span>Ukuran Font ({lhFontSize}px)</span><input type="range" min={12} max={36} value={lhFontSize} onChange={(e) => setLhFontSize(Number(e.target.value))} className="w-full accent-[var(--berry)]" /></label>
          <label className="font-semibold space-y-1"><span>Lebar Paragraf ({lhWidth}px)</span><input type="range" min={280} max={960} step={20} value={lhWidth} onChange={(e) => setLhWidth(Number(e.target.value))} className="w-full accent-[var(--berry)]" /></label>
        </div>
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] flex items-center justify-between">
          <div><span className="text-xs text-[var(--ink-muted)] block">Rekomendasi Line Height</span><strong className="font-mono-code text-2xl text-[var(--berry)]">{clamped} ({Math.round(lhFontSize * clamped)}px)</strong></div>
          <CopyButton text={`font-size: ${lhFontSize}px;\nline-height: ${clamped};`} label="Salin CSS" />
        </div>
        <p className="p-4 rounded-xl border border-[var(--glass-border)]" style={{ fontSize: `${lhFontSize}px`, lineHeight: clamped, maxWidth: `${lhWidth}px` }}>
          Tipografi yang baik membuat mata pengguna beristirahat nyaman saat membaca baris demi baris, selembut kelopak mawar di atas kaca buram.
        </p>
      </div>
    );
  }

  if (toolId === 'typo-calc') {
    const steps = [
      { label: 'Display', pow: 4 },
      { label: 'H1', pow: 3 },
      { label: 'H2', pow: 2 },
      { label: 'H3', pow: 1 },
      { label: 'Body', pow: 0 },
      { label: 'Small', pow: -1 },
    ];
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-3 text-xs">
          <label className="font-semibold">Base (px): <input type="number" min={12} max={24} value={basePx} onChange={(e) => setBasePx(Number(e.target.value))} className="input-floral w-20 ml-1" /></label>
          <label className="font-semibold">Skala:
            <select value={scaleRatio} onChange={(e) => setScaleRatio(Number(e.target.value))} className="input-floral ml-1">
              <option value={1.125}>1.125 — Major Second</option>
              <option value={1.2}>1.200 — Minor Third</option>
              <option value={1.25}>1.250 — Major Third</option>
              <option value={1.333}>1.333 — Perfect Fourth</option>
              <option value={1.618}>1.618 — Golden Ratio</option>
            </select>
          </label>
        </div>
        <div className="space-y-3">
          {steps.map((s) => {
            const px = +(basePx * scaleRatio ** s.pow).toFixed(1);
            return (
              <div key={s.label} className="p-3 rounded-xl bg-[var(--canvas-alt)] flex items-baseline justify-between gap-4 overflow-hidden">
                <span className="font-mono-code text-xs text-[var(--ink-muted)] w-28 shrink-0">{s.label} · {px}px</span>
                <span className="font-display font-bold truncate flex-1" style={{ fontSize: `${Math.min(54, px)}px` }}>Nuelz Rose &amp; Tulip</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (toolId === 'font-explorer') {
    async function loadFont(f: File) {
      const buf = await f.arrayBuffer();
      const family = `NuelzPreview_${Date.now()}`;
      const face = new FontFace(family, buf);
      await face.load();
      document.fonts.add(face);
      setFontName(family);
    }
    return (
      <div className="space-y-4">
        <FileDropzone accept=".ttf,.otf,.woff,.woff2" compact={Boolean(fontName)} label="Tarik file font (.TTF, .OTF, .WOFF, .WOFF2) untuk pratinjau lokal" onFiles={(fs) => fs[0] && loadFont(fs[0])} />
        <input value={fontSample} onChange={(e) => setFontSample(e.target.value)} className="input-floral w-full" />
        <div className="space-y-3 p-4 rounded-xl bg-[var(--canvas-alt)]" style={{ fontFamily: fontName || 'var(--font-display)' }}>
          {[42, 28, 20, 15].map((sz) => (
            <p key={sz} style={{ fontSize: `${sz}px` }} className="leading-snug truncate">{fontSample}</p>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'font-subsetter') {
    const uniq = Array.from(new Set(Array.from(textA))).sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!);
    const ranges = uniq.map((c) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`).join(', ');
    const cssRule = `@font-face {\n  font-family: 'CustomSubset';\n  src: url('/fonts/custom.woff2') format('woff2');\n  unicode-range: ${ranges};\n}`;
    return (
      <div className="space-y-3">
        <textarea rows={4} value={textA} onChange={(e) => setTextA(e.target.value)} className="input-floral w-full text-sm" />
        <div className="flex items-center justify-between text-xs"><span className="font-semibold">{uniq.length} karakter unik terdeteksi</span><CopyButton text={cssRule} label="Salin @font-face CSS" /></div>
        <pre className="p-3 rounded-xl bg-[var(--canvas-alt)] font-mono-code text-xs overflow-x-auto">{cssRule}</pre>
      </div>
    );
  }

  if (toolId === 'glyph-browser') {
    return (
      <div className="space-y-5">
        {GLYPH_GROUPS.map((g) => (
          <div key={g.name} className="space-y-2">
            <h2 className="text-sm font-semibold">{g.name}</h2>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {g.items.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(sym)}
                  title={`Klik untuk salin ${sym}`}
                  className="p-3 rounded-xl bg-[var(--canvas-alt)] hover:bg-[var(--petal)]/40 border border-[var(--glass-border)] text-2xl text-center transition-colors cursor-pointer"
                >
                  {sym}
                  <span className="block text-[10px] font-mono-code text-[var(--ink-subtle)] mt-1">
                    U+{sym.codePointAt(0)!.toString(16).toUpperCase()}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (toolId === 'unicode-inspector') {
    const chars = Array.from(textA.slice(0, 120));
    return (
      <div className="space-y-4">
        <textarea rows={3} value={textA} onChange={(e) => setTextA(e.target.value)} className="input-floral w-full font-mono-code text-sm" />
        <div className="flex flex-wrap gap-1.5">
          {chars.map((ch, idx) => {
            const cp = ch.codePointAt(0)!;
            const hidden = cp === 0x200b || cp === 0xfeff || cp === 0x00a0 || cp < 32;
            return (
              <div key={idx} className={`px-2 py-1.5 rounded-lg border text-center font-mono-code text-xs ${hidden ? 'bg-[var(--terracotta)]/20 border-[var(--terracotta)]' : 'bg-[var(--canvas-alt)] border-[var(--glass-border)]'}`}>
                <span className="block font-bold">{hidden ? '∅' : ch}</span>
                <span className="text-[10px] text-[var(--ink-subtle)]">U+{cp.toString(16).toUpperCase().padStart(4, '0')}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (toolId === 'rhyme-finder') {
    const q = rhymeQuery.trim().toLowerCase();
    const suf = q.slice(-2);
    const matches = RHYME_WORDS.filter((w) => w !== q && (suf.length >= 2 ? w.endsWith(suf) : w.endsWith(q.slice(-1))));
    return (
      <div className="space-y-4 max-w-xl">
        <input value={rhymeQuery} onChange={(e) => setRhymeQuery(e.target.value)} className="input-floral w-full" placeholder="Ketik kata (misal: mawar, cinta, rose, bloom)..." />
        <div className="flex flex-wrap gap-2">
          {matches.length > 0 ? matches.map((m) => (
            <button key={m} type="button" onClick={() => navigator.clipboard?.writeText(m)} className="px-3 py-1.5 rounded-xl bg-[var(--petal)]/35 hover:bg-[var(--berry)] hover:text-white text-sm font-medium transition-colors cursor-pointer">
              {m}
            </button>
          )) : <p className="text-xs text-[var(--ink-muted)]">Belum ada rima di kamus lokal untuk akhiran "{suf}".</p>}
        </div>
      </div>
    );
  }

  // Default: Text Scratchpad
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-xs">
        <button type="button" onClick={() => setTextA((t) => t.toUpperCase())} className="btn-secondary px-3 py-1.5 rounded-xl">UPPERCASE</button>
        <button type="button" onClick={() => setTextA((t) => t.toLowerCase())} className="btn-secondary px-3 py-1.5 rounded-xl">lowercase</button>
        <button type="button" onClick={() => setTextA((t) => t.replace(/\b\w/g, (c) => c.toUpperCase()))} className="btn-secondary px-3 py-1.5 rounded-xl">Title Case</button>
        <button type="button" onClick={() => setTextA((t) => t.split('\n').sort().join('\n'))} className="btn-secondary px-3 py-1.5 rounded-xl">Urutkan Baris</button>
        <button type="button" onClick={() => setTextA((t) => Array.from(new Set(t.split('\n'))).join('\n'))} className="btn-secondary px-3 py-1.5 rounded-xl">Hapus Duplikat</button>
        <button type="button" onClick={() => setTextA((t) => t.split('\n').map((l) => l.trim()).filter(Boolean).join('\n'))} className="btn-secondary px-3 py-1.5 rounded-xl">Trim &amp; Rapikan</button>
        <CopyButton text={textA} />
      </div>
      <textarea rows={12} value={textA} onChange={(e) => setTextA(e.target.value)} className="input-floral w-full font-mono-code text-sm" />
    </div>
  );
}
