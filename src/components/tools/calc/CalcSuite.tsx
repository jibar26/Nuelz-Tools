import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { evaluate, simplify, derivative } from 'mathjs';
import { Download, Volume2 } from 'lucide-react';
import { CopyButton } from '../../common/CopyButton';
import { downloadBlob } from '../../../lib/security';

const MORSE_MAP: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
  K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
  U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....',
  '6': '-....', '7': '--...', '8': '---..', '9': '----.', ' ': '/',
};

const NATO_MAP: Record<string, string> = {
  A: 'Alfa', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf', H: 'Hotel',
  I: 'India', J: 'Juliett', K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November', O: 'Oscar', P: 'Papa',
  Q: 'Quebec', R: 'Romeo', S: 'Sierra', T: 'Tango', U: 'Uniform', V: 'Victor', W: 'Whiskey',
  X: 'X-ray', Y: 'Yankee', Z: 'Zulu',
};

const BRAILLE_MAP: Record<string, string> = {
  a: '⠁', b: '⠃', c: '⠉', d: '⠙', e: '⠑', f: '⠋', g: '⠛', h: '⠓', i: '⠊', j: '⠚',
  k: '⠅', l: '⠇', m: '⠍', n: '⠝', o: '⠕', p: '⠏', q: '⠟', r: '⠗', s: '⠎', t: '⠞',
  u: '⠥', v: '⠧', w: '⠺', x: '⠭', y: '⠽', z: '⠵', ' ': '⠀',
};

const SHAVIAN_MAP: Record<string, string> = {
  th: '𐑞', sh: '𐑖', ch: '𐑗', ng: '𐑙', a: '𐑨', b: '𐑚', c: '𐑒', d: '𐑛', e: '𐑧', f: '𐑓',
  g: '𐑜', h: '𐑣', i: '𐑦', j: '𐑡', k: '𐑒', l: '𐑤', m: '𐑥', n: '𐑯', o: '𐑪', p: '𐑐',
  q: '𐑒', r: '𐑮', s: '𐑕', t: '𐑑', u: '𐑳', v: '𐑝', w: '𐑢', x: '𐑒𐑕', y: '𐑘', z: '𐑟',
};

const IPA_DICT: Record<string, string> = {
  hello: '/həˈloʊ/', world: '/wɜːrld/', rose: '/roʊz/', tulip: '/ˈtjuːlɪp/', flower: '/ˈflaʊər/',
  garden: '/ˈɡɑːrdən/', design: '/dɪˈzaɪn/', tools: '/tuːlz/', beauty: '/ˈbjuːti/', water: '/ˈwɔːtər/',
};

export function CalcSuite({ toolId }: { toolId: string }) {
  // QR & Barcode
  const [qrText, setQrText] = useState('https://nuelz-toolz.vercel.app');
  const [qrFg, setQrFg] = useState('#A23D64');
  const [qrBg, setQrBg] = useState('#FFFFFF');
  const [qrUrl, setQrUrl] = useState('');
  const [bcValue, setBcValue] = useState('NUELZ-2027');
  const [bcFormat, setBcFormat] = useState('CODE128');
  const bcSvgRef = useRef<SVGSVGElement>(null);

  // Encoders / Ciphers / Linguistics
  const [textIn, setTextIn] = useState('Hello Rose Tulip');
  const [sha256Hex, setSha256Hex] = useState('');
  const [caesarShift, setCaesarShift] = useState(3);
  const [recipeRaw, setRecipeRaw] = useState('Tepung Terigu 200g | Aduk bahan kering\nGula Halus 80g | Aduk bahan kering\nMentega 100g | Kocok lembut lalu campur\nAir Mawar 1 sdt | Panggang 170°C 20 menit');

  // Math & Calculators
  const [algExpr, setAlgExpr] = useState('x^3 + 2*x^2 - 5*x + 7');
  const [sciExpr, setSciExpr] = useState('sin(45 deg) + sqrt(144)');
  const [sciHist, setSciHist] = useState<string[]>([]);
  const [latexExpr, setLatexExpr] = useState('\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
  const [graphFn, setGraphFn] = useState('sin(x) * 2');
  const graphCanvasRef = useRef<HTMLCanvasElement>(null);

  // Base, Crop, Time, Units
  const [baseVal, setBaseVal] = useState('2027');
  const [baseFrom, setBaseFrom] = useState(10);
  const [focalMm, setFocalMm] = useState(50);
  const [aperture, setAperture] = useState(1.8);
  const [cropFactor, setCropFactor] = useState(1.5);
  const [unixSec, setUnixSec] = useState(() => Math.floor(Date.now() / 1000));
  const [unitVal, setUnitVal] = useState(100);
  const [unitCat, setUnitCat] = useState<'length' | 'weight' | 'temp' | 'data'>('length');

  useEffect(() => {
    if (toolId === 'qr-genny') {
      QRCode.toDataURL(qrText || 'Nuelz Toolz', { width: 320, margin: 3, color: { dark: qrFg, light: qrBg } })
        .then(setQrUrl)
        .catch(() => {});
    }
  }, [toolId, qrText, qrFg, qrBg]);

  useEffect(() => {
    if (toolId === 'code-genny' && bcSvgRef.current) {
      try {
        JsBarcode(bcSvgRef.current, bcValue || '123456', { format: bcFormat, lineColor: '#2D1B24', background: '#FFFFFF', displayValue: true });
      } catch {
        // invalid digits for specific barcode format
      }
    }
  }, [toolId, bcValue, bcFormat]);

  useEffect(() => {
    if (toolId === 'encoder') {
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(textIn)).then((buf) => {
        setSha256Hex(Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join(''));
      });
    }
  }, [toolId, textIn]);

  useEffect(() => {
    if (toolId !== 'graph-calc' || !graphCanvasRef.current) return;
    const c = graphCanvasRef.current;
    const ctx = c.getContext('2d')!;
    const w = c.width, h = c.height;
    ctx.fillStyle = '#FDF8F6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#E5BED0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.stroke();

    ctx.strokeStyle = '#A23D64';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    let started = false;
    for (let px = 0; px < w; px++) {
      const x = ((px - w / 2) / (w / 2)) * 10;
      try {
        const y = Number(evaluate(graphFn, { x }));
        if (!Number.isFinite(y)) { started = false; continue; }
        const py = h / 2 - (y / 6) * (h / 2);
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      } catch {
        break;
      }
    }
    ctx.stroke();
  }, [toolId, graphFn]);

  if (toolId === 'qr-genny') {
    return (
      <div className="grid md:grid-cols-2 gap-6 items-start">
        <div className="space-y-3 text-xs">
          <input value={qrText} onChange={(e) => setQrText(e.target.value)} className="input-floral w-full" placeholder="URL atau teks..." />
          <div className="flex gap-4">
            <label className="flex items-center gap-2 font-semibold">Warna QR <input type="color" value={qrFg} onChange={(e) => setQrFg(e.target.value)} /></label>
            <label className="flex items-center gap-2 font-semibold">Latar <input type="color" value={qrBg} onChange={(e) => setQrBg(e.target.value)} /></label>
          </div>
          {qrUrl && (
            <button type="button" onClick={async () => downloadBlob(await (await fetch(qrUrl)).blob(), 'nuelz-qr.png')} className="btn-primary px-4 py-2 rounded-xl inline-flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> Unduh PNG
            </button>
          )}
        </div>
        <div className="flex justify-center p-4 rounded-2xl bg-[var(--canvas-alt)]">
          {qrUrl && <img src={qrUrl} alt="QR Code" className="w-60 h-60 rounded-xl shadow-sm" />}
        </div>
      </div>
    );
  }

  if (toolId === 'code-genny') {
    return (
      <div className="space-y-4 max-w-xl">
        <div className="flex flex-wrap gap-2">
          <input value={bcValue} onChange={(e) => setBcValue(e.target.value)} className="input-floral flex-1 font-mono-code" />
          <select value={bcFormat} onChange={(e) => setBcFormat(e.target.value)} className="input-floral">
            <option value="CODE128">Code 128</option>
            <option value="CODE39">Code 39</option>
            <option value="EAN13">EAN-13 (12-13 digit)</option>
            <option value="UPC">UPC (11-12 digit)</option>
          </select>
        </div>
        <div className="p-4 rounded-xl bg-white border border-[var(--glass-border)] flex justify-center">
          <svg ref={bcSvgRef} />
        </div>
        <button
          type="button"
          onClick={() => bcSvgRef.current && downloadBlob(new Blob([bcSvgRef.current.outerHTML], { type: 'image/svg+xml' }), 'nuelz-barcode.svg')}
          className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" /> Unduh Barcode SVG
        </button>
      </div>
    );
  }

  if (toolId === 'encoder') {
    let b64 = '';
    try { b64 = btoa(unescape(encodeURIComponent(textIn))); } catch { b64 = ''; }
    const urlEnc = encodeURIComponent(textIn);
    const hexEnc = Array.from(new TextEncoder().encode(textIn), (b) => b.toString(16).padStart(2, '0')).join(' ');
    return (
      <div className="space-y-4">
        <textarea rows={3} value={textIn} onChange={(e) => setTextIn(e.target.value)} className="input-floral w-full font-mono-code text-sm" />
        <div className="grid sm:grid-cols-2 gap-3 text-xs font-mono-code">
          {[
            { k: 'Base64', v: b64 },
            { k: 'URL Encoded', v: urlEnc },
            { k: 'Hex Bytes', v: hexEnc },
            { k: 'SHA-256 Hash', v: sha256Hex },
          ].map((r) => (
            <div key={r.k} className="p-3 rounded-xl bg-[var(--canvas-alt)] space-y-1.5">
              <div className="flex justify-between items-center font-sans font-semibold"><span>{r.k}</span><CopyButton text={r.v} /></div>
              <p className="break-all text-[var(--ink-muted)]">{r.v}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'decoder') {
    const caesar = (str: string, shift: number) =>
      str.replace(/[a-z]/gi, (c) => {
        const base = c <= 'Z' ? 65 : 97;
        return String.fromCharCode(((c.charCodeAt(0) - base + shift + 260) % 26) + base);
      });
    const atbash = textIn.replace(/[a-z]/gi, (c) => {
      const base = c <= 'Z' ? 65 : 97;
      return String.fromCharCode(base + 25 - (c.charCodeAt(0) - base));
    });
    return (
      <div className="space-y-4">
        <textarea rows={3} value={textIn} onChange={(e) => setTextIn(e.target.value)} className="input-floral w-full font-mono-code text-sm" />
        <label className="text-xs font-semibold block">Geser Caesar ({caesarShift}): <input type="range" min={-25} max={25} value={caesarShift} onChange={(e) => setCaesarShift(Number(e.target.value))} className="ml-2 accent-[var(--berry)]" /></label>
        <div className="grid sm:grid-cols-3 gap-3 text-xs font-mono-code">
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]"><strong className="font-sans block mb-1">Caesar ({caesarShift})</strong>{caesar(textIn, caesarShift)}</div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]"><strong className="font-sans block mb-1">ROT13</strong>{caesar(textIn, 13)}</div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]"><strong className="font-sans block mb-1">Atbash</strong>{atbash}</div>
        </div>
      </div>
    );
  }

  if (toolId === 'morse-code') {
    const morse = textIn.toUpperCase().split('').map((c) => MORSE_MAP[c] || '').filter(Boolean).join(' ');
    function playMorse() {
      const ctx = new AudioContext();
      let t = ctx.currentTime + 0.05;
      for (const ch of morse) {
        if (ch === '.' || ch === '-') {
          const dur = ch === '.' ? 0.08 : 0.24;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.frequency.value = 660;
          osc.connect(g); g.connect(ctx.destination);
          osc.start(t); osc.stop(t + dur);
          t += dur + 0.08;
        } else {
          t += 0.16;
        }
      }
    }
    return (
      <div className="space-y-4 max-w-2xl">
        <input value={textIn} onChange={(e) => setTextIn(e.target.value)} className="input-floral w-full" />
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] font-mono-code text-lg tracking-widest break-all">{morse}</div>
        <div className="flex gap-2">
          <button type="button" onClick={playMorse} className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"><Volume2 className="w-4 h-4" /> Putar Suara Morse</button>
          <CopyButton text={morse} />
        </div>
      </div>
    );
  }

  if (toolId === 'nato-phonetic') {
    const out = textIn.toUpperCase().split('').map((c) => NATO_MAP[c] || (c === ' ' ? '·' : c)).join(' ');
    return (
      <div className="space-y-4 max-w-2xl">
        <input value={textIn} onChange={(e) => setTextIn(e.target.value)} className="input-floral w-full" />
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] text-base font-medium leading-relaxed">{out}</div>
        <CopyButton text={out} />
      </div>
    );
  }

  if (toolId === 'braille-converter') {
    const out = textIn.toLowerCase().split('').map((c) => BRAILLE_MAP[c] || c).join('');
    return (
      <div className="space-y-4 max-w-2xl">
        <input value={textIn} onChange={(e) => setTextIn(e.target.value)} className="input-floral w-full" />
        <div className="p-5 rounded-xl bg-[var(--canvas-alt)] text-3xl tracking-widest">{out}</div>
        <CopyButton text={out} />
      </div>
    );
  }

  if (toolId === 'shavian-transliterator') {
    let s = textIn.toLowerCase();
    for (const [k, v] of Object.entries(SHAVIAN_MAP)) s = s.replaceAll(k, v);
    return (
      <div className="space-y-4 max-w-2xl">
        <input value={textIn} onChange={(e) => setTextIn(e.target.value)} className="input-floral w-full" />
        <div className="p-5 rounded-xl bg-[var(--canvas-alt)] text-2xl">{s}</div>
        <CopyButton text={s} />
      </div>
    );
  }

  if (toolId === 'ipa-transcriber') {
    const ipaOut = textIn
      .split(/\s+/)
      .map((w) => IPA_DICT[w.toLowerCase().replace(/[^a-z]/g, '')] || `/${w.toLowerCase()}/`)
      .join(' ');
    return (
      <div className="space-y-4 max-w-2xl">
        <input value={textIn} onChange={(e) => setTextIn(e.target.value)} className="input-floral w-full" placeholder="Contoh: hello rose tulip flower garden" />
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] font-mono-code text-lg">{ipaOut}</div>
        <div className="flex flex-wrap gap-1.5">
          {['ˈ', 'ˌ', 'ː', 'ə', 'æ', 'ɑ', 'ɔ', 'ɛ', 'ɪ', 'ʊ', 'ʌ', 'ʃ', 'ʒ', 'θ', 'ð', 'ŋ'].map((sym) => (
            <button key={sym} type="button" onClick={() => setTextIn((t) => t + sym)} className="btn-secondary px-2.5 py-1 rounded-lg font-mono-code text-sm">{sym}</button>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'recipe-table') {
    const rows = recipeRaw.split('\n').filter(Boolean).map((l) => l.split('|').map((s) => s.trim()));
    return (
      <div className="space-y-4">
        <textarea rows={5} value={recipeRaw} onChange={(e) => setRecipeRaw(e.target.value)} className="input-floral w-full font-mono-code text-xs" placeholder="Bahan | Langkah" />
        <table className="w-full text-sm border border-[var(--glass-border)] rounded-xl overflow-hidden">
          <thead className="bg-[var(--petal)]/30">
            <tr><th className="p-2.5 text-left">Bahan &amp; Takaran</th><th className="p-2.5 text-left">Langkah Pemrosesan</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-[var(--glass-border)]">
                <td className="p-2.5 font-semibold">{r[0]}</td>
                <td className="p-2.5 text-[var(--ink-muted)]">{r[1] || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (toolId === 'algebra-calc') {
    let simp = '—', deriv = '—', valAt2 = '—';
    try { simp = simplify(algExpr).toString(); } catch { simp = 'Format ekspresi tidak valid'; }
    try { deriv = derivative(algExpr, 'x').toString(); } catch { deriv = '—'; }
    try { valAt2 = String(evaluate(algExpr, { x: 2 })); } catch { valAt2 = '—'; }
    return (
      <div className="space-y-4 max-w-xl">
        <input value={algExpr} onChange={(e) => setAlgExpr(e.target.value)} className="input-floral w-full font-mono-code text-base" />
        <div className="grid sm:grid-cols-3 gap-3 text-xs font-mono-code">
          <div className="p-3.5 rounded-xl bg-[var(--canvas-alt)]"><span className="font-sans text-[var(--ink-muted)] block">Sederhana</span><strong>{simp}</strong></div>
          <div className="p-3.5 rounded-xl bg-[var(--canvas-alt)]"><span className="font-sans text-[var(--ink-muted)] block">Turunan d/dx</span><strong className="text-[var(--berry)]">{deriv}</strong></div>
          <div className="p-3.5 rounded-xl bg-[var(--canvas-alt)]"><span className="font-sans text-[var(--ink-muted)] block">Nilai saat x = 2</span><strong>{valAt2}</strong></div>
        </div>
      </div>
    );
  }

  if (toolId === 'expression-builder') {
    const tokens = ['\\frac{a}{b}', '\\sqrt{x}', '\\sum_{i=1}^{n}', '\\int_{a}^{b}', '\\pi', '\\theta', '\\pm', '\\infty', 'x^2', 'x_n'];
    return (
      <div className="space-y-4 max-w-2xl">
        <div className="flex flex-wrap gap-1.5">
          {tokens.map((tk) => (
            <button key={tk} type="button" onClick={() => setLatexExpr((e) => e + ' ' + tk)} className="btn-secondary px-2.5 py-1.5 rounded-lg font-mono-code text-xs">{tk}</button>
          ))}
        </div>
        <textarea rows={3} value={latexExpr} onChange={(e) => setLatexExpr(e.target.value)} className="input-floral w-full font-mono-code text-sm" />
        <CopyButton text={latexExpr} label="Salin LaTeX" />
      </div>
    );
  }

  if (toolId === 'graph-calc') {
    return (
      <div className="space-y-4 max-w-2xl">
        <div className="flex items-center gap-2">
          <span className="font-mono-code font-bold text-sm">y =</span>
          <input value={graphFn} onChange={(e) => setGraphFn(e.target.value)} className="input-floral flex-1 font-mono-code" placeholder="sin(x) * 2" />
        </div>
        <canvas ref={graphCanvasRef} width={640} height={340} className="w-full rounded-2xl border border-[var(--glass-border)]" />
      </div>
    );
  }

  if (toolId === 'sci-calc') {
    let ans = '';
    try { ans = String(evaluate(sciExpr)); } catch { ans = '…'; }
    return (
      <div className="space-y-4 max-w-xl">
        <div className="flex gap-2">
          <input value={sciExpr} onChange={(e) => setSciExpr(e.target.value)} className="input-floral flex-1 font-mono-code text-base" />
          <button type="button" onClick={() => setSciHist((h) => [`${sciExpr} = ${ans}`, ...h.slice(0, 7)])} className="btn-primary px-4 rounded-xl text-xs">Simpan</button>
        </div>
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] flex items-center justify-between">
          <strong className="font-mono-code text-2xl text-[var(--berry)]">{ans}</strong>
          <CopyButton text={ans} />
        </div>
        {sciHist.length > 0 && (
          <div className="space-y-1 text-xs font-mono-code text-[var(--ink-muted)]">
            {sciHist.map((h, i) => <div key={i}>{h}</div>)}
          </div>
        )}
      </div>
    );
  }

  if (toolId === 'base-converter') {
    const dec = parseInt(baseVal, baseFrom);
    const valid = Number.isFinite(dec);
    return (
      <div className="space-y-4 max-w-xl">
        <div className="flex gap-2">
          <input value={baseVal} onChange={(e) => setBaseVal(e.target.value)} className="input-floral flex-1 font-mono-code" />
          <select value={baseFrom} onChange={(e) => setBaseFrom(Number(e.target.value))} className="input-floral">
            <option value={2}>Base 2 (Biner)</option>
            <option value={8}>Base 8 (Oktal)</option>
            <option value={10}>Base 10 (Desimal)</option>
            <option value={16}>Base 16 (Hex)</option>
          </select>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-code">
          {[2, 8, 10, 16].map((b) => (
            <div key={b} className="p-3 rounded-xl bg-[var(--canvas-alt)]">Base {b}<strong className="block text-sm break-all">{valid ? dec.toString(b).toUpperCase() : '—'}</strong></div>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'crop-factor') {
    return (
      <div className="space-y-4 max-w-xl text-xs">
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="space-y-1 font-semibold"><span>Focal Length (mm)</span><input type="number" value={focalMm} onChange={(e) => setFocalMm(Number(e.target.value))} className="input-floral w-full" /></label>
          <label className="space-y-1 font-semibold"><span>Aperture (f/)</span><input type="number" step={0.1} value={aperture} onChange={(e) => setAperture(Number(e.target.value))} className="input-floral w-full" /></label>
          <label className="space-y-1 font-semibold"><span>Sensor</span>
            <select value={cropFactor} onChange={(e) => setCropFactor(Number(e.target.value))} className="input-floral w-full">
              <option value={1.5}>APS-C Sony/Nikon/Fuji (1.5×)</option>
              <option value={1.6}>APS-C Canon (1.6×)</option>
              <option value={2}>Micro Four Thirds (2.0×)</option>
              <option value={0.79}>Medium Format GFX (0.79×)</option>
            </select>
          </label>
        </div>
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] text-sm">
          Ekuivalen Full-Frame: <strong className="text-[var(--berry)] text-lg">{(focalMm * cropFactor).toFixed(1)}mm f/{(aperture * cropFactor).toFixed(2)}</strong>
        </div>
      </div>
    );
  }

  if (toolId === 'time-calc') {
    const dt = new Date(unixSec * 1000);
    return (
      <div className="space-y-4 max-w-xl">
        <div className="flex gap-2">
          <input type="number" value={unixSec} onChange={(e) => setUnixSec(Number(e.target.value))} className="input-floral flex-1 font-mono-code" />
          <button type="button" onClick={() => setUnixSec(Math.floor(Date.now() / 1000))} className="btn-primary px-4 rounded-xl text-xs">Sekarang</button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-xs font-mono-code">
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">WIB (Jakarta)<strong className="block">{dt.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}</strong></div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">UTC / ISO<strong className="block">{dt.toISOString()}</strong></div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">WITA (Makassar)<strong className="block">{dt.toLocaleString('id-ID', { timeZone: 'Asia/Makassar' })}</strong></div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">WIT (Jayapura)<strong className="block">{dt.toLocaleString('id-ID', { timeZone: 'Asia/Jayapura' })}</strong></div>
        </div>
      </div>
    );
  }

  if (toolId === 'stupid-units') {
    return (
      <div className="space-y-4 max-w-xl">
        <label className="text-xs font-semibold block">Panjang dalam Meter:
          <input type="number" value={unitVal} onChange={(e) => setUnitVal(Number(e.target.value))} className="input-floral ml-2 w-32" />
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Pisang (18 cm)<strong className="block text-lg text-[var(--berry)]">{(unitVal / 0.18).toFixed(1)}×</strong></div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Jerapah (5.5 m)<strong className="block text-lg">{(unitVal / 5.5).toFixed(2)}×</strong></div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Bus Kota (12 m)<strong className="block text-lg">{(unitVal / 12).toFixed(2)}×</strong></div>
          <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Lapangan Bola<strong className="block text-lg">{(unitVal / 105).toFixed(3)}×</strong></div>
        </div>
      </div>
    );
  }

  // Unit Converter
  const convRows =
    unitCat === 'length'
      ? [{ k: 'Centimeter', v: `${(unitVal * 100).toFixed(2)} cm` }, { k: 'Kilometer', v: `${(unitVal / 1000).toFixed(4)} km` }, { k: 'Inci', v: `${(unitVal * 39.3701).toFixed(2)} in` }, { k: 'Kaki (ft)', v: `${(unitVal * 3.28084).toFixed(2)} ft` }]
      : unitCat === 'weight'
      ? [{ k: 'Gram', v: `${(unitVal * 1000).toFixed(1)} g` }, { k: 'Pound (lbs)', v: `${(unitVal * 2.20462).toFixed(3)} lbs` }, { k: 'Ounce (oz)', v: `${(unitVal * 35.274).toFixed(2)} oz` }, { k: 'Ton', v: `${(unitVal / 1000).toFixed(4)} t` }]
      : unitCat === 'temp'
      ? [{ k: 'Celsius', v: `${unitVal} °C` }, { k: 'Fahrenheit', v: `${(unitVal * 9 / 5 + 32).toFixed(2)} °F` }, { k: 'Kelvin', v: `${(unitVal + 273.15).toFixed(2)} K` }, { k: 'Reaumur', v: `${(unitVal * 0.8).toFixed(2)} °R` }]
      : [{ k: 'Kilobyte', v: `${(unitVal * 1024).toFixed(0)} KB` }, { k: 'Gigabyte', v: `${(unitVal / 1024).toFixed(4)} GB` }, { k: 'Megabit', v: `${(unitVal * 8).toFixed(1)} Mb` }, { k: 'Bytes', v: `${(unitVal * 1024 * 1024).toLocaleString()} B` }];

  return (
    <div className="space-y-4 max-w-xl">
      <div className="flex flex-wrap gap-2 text-xs">
        <select value={unitCat} onChange={(e) => setUnitCat(e.target.value as 'length' | 'weight' | 'temp' | 'data')} className="input-floral">
          <option value="length">Panjang (dari Meter)</option>
          <option value="weight">Berat (dari Kilogram)</option>
          <option value="temp">Suhu (dari Celsius)</option>
          <option value="data">Data Digital (dari MB)</option>
        </select>
        <input type="number" value={unitVal} onChange={(e) => setUnitVal(Number(e.target.value))} className="input-floral w-36 font-mono-code" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-code">
        {convRows.map((r) => (
          <div key={r.k} className="p-3 rounded-xl bg-[var(--canvas-alt)]"><span className="font-sans text-[var(--ink-muted)] block">{r.k}</span><strong className="text-sm">{r.v}</strong></div>
        ))}
      </div>
    </div>
  );
}
