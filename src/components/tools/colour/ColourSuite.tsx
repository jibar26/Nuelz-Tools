import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { CopyButton } from '../../common/CopyButton';
import { FileDropzone } from '../../common/FileDropzone';
import { useFileTransfer } from '../../../lib/FileTransferContext';

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '').padEnd(6, '0');
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn: h = (gn - bn) / d + (gn < bn ? 6 : 0); break;
      case gn: h = (bn - rn) / d + 2; break;
      case bn: h = (rn - gn) / d + 4; break;
    }
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const k = (n: number) => (n + hn / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hex1: string, hex2: string): number {
  const l1 = luminance(hex1);
  const l2 = luminance(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const CURATED_PALETTES = [
  { name: 'Nuelz Rose & Tulip (Signature)', colors: ['#EDCE62', '#D26C55', '#A23D64', '#BC3F9B', '#E5BED0', '#8E996E'] },
  { name: 'Morning Sakura Conservatory', colors: ['#FDF8F6', '#F4D4E1', '#D986A8', '#9C426B', '#6A7B5B', '#31212B'] },
  { name: 'Terracotta Tea Room', colors: ['#FAF1E6', '#E9C46A', '#D26C55', '#9E4738', '#7A8C6E', '#2B1F1C'] },
  { name: 'Midnight Velvet Orchid', colors: ['#1A1016', '#3B1E32', '#7E2E68', '#BC3F9B', '#E5BED0', '#EDCE62'] },
  { name: 'Botanical Editorial', colors: ['#F7F6F0', '#D9DFC8', '#8E996E', '#4F5D3A', '#C86D57', '#262922'] },
];

export function ColourSuite({ toolId }: { toolId: string }) {
  const { consumePendingFile } = useFileTransfer();
  const [hex, setHex] = useState('#A23D64');
  const [bgHex, setBgHex] = useState('#FDF8F6');
  const [gradA, setGradA] = useState('#A23D64');
  const [gradB, setGradB] = useState('#BC3F9B');
  const [gradC, setGradC] = useState('#EDCE62');
  const [gradAngle, setGradAngle] = useState(135);
  const [gradType, setGradType] = useState<'linear' | 'radial' | 'conic'>('linear');
  const [genPalette, setGenPalette] = useState(['#EDCE62', '#D26C55', '#A23D64', '#BC3F9B', '#8E996E']);
  const [extracted, setExtracted] = useState<string[]>(['#A23D64', '#E5BED0', '#EDCE62', '#8E996E', '#D26C55', '#2D1B24']);
  const [pickedHex, setPickedHex] = useState('#A23D64');
  const [imgUrl, setImgUrl] = useState('');
  const pickerCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const f = consumePendingFile();
    if (f && f.type.startsWith('image/')) handleImage(f);
  }, [toolId]);

  async function handleImage(f: File) {
    const url = URL.createObjectURL(f);
    setImgUrl(url);
    const bmp = await createImageBitmap(f);
    const c = document.createElement('canvas');
    c.width = 90;
    c.height = 90;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(bmp, 0, 0, 90, 90);
    const d = ctx.getImageData(0, 0, 90, 90).data;
    const buckets = new Map<string, number>();
    for (let i = 0; i < d.length; i += 12) {
      const r = Math.round(d[i] / 32) * 32;
      const g = Math.round(d[i + 1] / 32) * 32;
      const b = Math.round(d[i + 2] / 32) * 32;
      const k = rgbToHex(r, g, b);
      buckets.set(k, (buckets.get(k) || 0) + 1);
    }
    const top = Array.from(buckets.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([k]) => k);
    setExtracted(top);

    if (pickerCanvasRef.current) {
      const pc = pickerCanvasRef.current;
      pc.width = Math.min(640, bmp.width);
      pc.height = Math.round((bmp.height / bmp.width) * pc.width);
      pc.getContext('2d')!.drawImage(bmp, 0, 0, pc.width, pc.height);
    }
  }

  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  const cmykK = 1 - Math.max(r, g, b) / 255;
  const cmykC = cmykK < 1 ? Math.round(((1 - r / 255 - cmykK) / (1 - cmykK)) * 100) : 0;
  const cmykM = cmykK < 1 ? Math.round(((1 - g / 255 - cmykK) / (1 - cmykK)) * 100) : 0;
  const cmykY = cmykK < 1 ? Math.round(((1 - b / 255 - cmykK) / (1 - cmykK)) * 100) : 0;
  const ratio = contrastRatio(hex, bgHex);

  if (toolId === 'contrast-checker') {
    return (
      <div className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-1 text-xs font-semibold">
            <span>Warna Teks</span>
            <div className="flex gap-2">
              <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} className="h-10 w-14 rounded-lg" />
              <input value={hex} onChange={(e) => setHex(e.target.value)} className="input-floral flex-1 font-mono-code" />
            </div>
          </label>
          <label className="space-y-1 text-xs font-semibold">
            <span>Warna Latar Belakang</span>
            <div className="flex gap-2">
              <input type="color" value={bgHex} onChange={(e) => setBgHex(e.target.value)} className="h-10 w-14 rounded-lg" />
              <input value={bgHex} onChange={(e) => setBgHex(e.target.value)} className="input-floral flex-1 font-mono-code" />
            </div>
          </label>
        </div>

        <div className="p-6 rounded-2xl border border-[var(--glass-border)] space-y-2" style={{ backgroundColor: bgHex, color: hex }}>
          <p className="font-display text-3xl font-bold">Pratinjau Keterbacaan Mawar &amp; Tulip</p>
          <p className="text-sm">Teks paragraf normal 14px untuk memastikan kontras nyaman dibaca oleh semua pengguna.</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[var(--canvas-alt)]">Rasio Kontras<strong className="block text-xl font-mono-code">{ratio.toFixed(2)}:1</strong></div>
          <div className="p-3.5 rounded-xl bg-[var(--canvas-alt)]">WCAG AA Normal (4.5)<strong className="block text-sm">{ratio >= 4.5 ? 'LOLOS' : 'GAGAL'}</strong></div>
          <div className="p-3.5 rounded-xl bg-[var(--canvas-alt)]">WCAG AA Besar (3.0)<strong className="block text-sm">{ratio >= 3 ? 'LOLOS' : 'GAGAL'}</strong></div>
          <div className="p-3.5 rounded-xl bg-[var(--canvas-alt)]">WCAG AAA (7.0)<strong className="block text-sm">{ratio >= 7 ? 'LOLOS' : 'GAGAL'}</strong></div>
        </div>
      </div>
    );
  }

  if (toolId === 'gradient-genny') {
    const cssVal =
      gradType === 'linear'
        ? `linear-gradient(${gradAngle}deg, ${gradA} 0%, ${gradB} 55%, ${gradC} 100%)`
        : gradType === 'radial'
        ? `radial-gradient(circle, ${gradA} 0%, ${gradB} 55%, ${gradC} 100%)`
        : `conic-gradient(from ${gradAngle}deg, ${gradA}, ${gradB}, ${gradC}, ${gradA})`;
    return (
      <div className="space-y-4">
        <div className="h-52 rounded-2xl border border-[var(--glass-border)] shadow-inner" style={{ background: cssVal }} />
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select value={gradType} onChange={(e) => setGradType(e.target.value as 'linear' | 'radial' | 'conic')} className="input-floral">
            <option value="linear">Linear</option>
            <option value="radial">Radial</option>
            <option value="conic">Conic</option>
          </select>
          <input type="color" value={gradA} onChange={(e) => setGradA(e.target.value)} className="h-9 w-12 rounded" />
          <input type="color" value={gradB} onChange={(e) => setGradB(e.target.value)} className="h-9 w-12 rounded" />
          <input type="color" value={gradC} onChange={(e) => setGradC(e.target.value)} className="h-9 w-12 rounded" />
          <label className="font-semibold">Sudut ({gradAngle}°): <input type="range" min={0} max={360} value={gradAngle} onChange={(e) => setGradAngle(Number(e.target.value))} className="ml-1 accent-[var(--berry)]" /></label>
          <CopyButton text={`background: ${cssVal};`} label="Salin CSS" />
        </div>
        <code className="block p-3 rounded-xl bg-[var(--canvas-alt)] font-mono-code text-xs">background: {cssVal};</code>
      </div>
    );
  }

  if (toolId === 'palette-collection') {
    return (
      <div className="space-y-4">
        {CURATED_PALETTES.map((p) => (
          <div key={p.name} className="p-4 rounded-2xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm">{p.name}</h2>
              <CopyButton text={p.colors.join(', ')} label="Salin Palet" />
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {p.colors.map((c) => (
                <div key={c} className="rounded-xl overflow-hidden border border-black/10 bg-[var(--surface-solid)]">
                  <div className="h-16" style={{ backgroundColor: c }} />
                  <div className="p-1.5 text-center font-mono-code text-[11px]">{c}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (toolId === 'palette-genny') {
    const randomize = () => {
      const baseH = Math.floor(Math.random() * 360);
      setGenPalette([
        hslToHex(baseH, 62, 42),
        hslToHex(baseH + 28, 58, 54),
        hslToHex(baseH + 165, 45, 58),
        hslToHex(baseH + 195, 52, 74),
        hslToHex(baseH + 330, 34, 86),
      ]);
    };
    return (
      <div className="space-y-4">
        <div className="flex gap-2">
          <button type="button" onClick={randomize} className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" /> Acak Palet Harmonis</button>
          <CopyButton text={genPalette.join(', ')} label="Salin Semua HEX" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {genPalette.map((c, idx) => (
            <div key={idx} className="rounded-2xl overflow-hidden border border-[var(--glass-border)] bg-[var(--surface-solid)]">
              <div className="h-36" style={{ backgroundColor: c }} />
              <div className="p-2.5 flex items-center justify-between">
                <span className="font-mono-code text-xs font-semibold">{c}</span>
                <CopyButton text={c} label="HEX" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'palette-extractor' || toolId === 'pixel-picker') {
    return (
      <div className="space-y-4">
        <FileDropzone accept="image/*" compact={Boolean(imgUrl)} label="Pilih foto untuk mengambil palet atau warna piksel" onFiles={(fs) => fs[0] && handleImage(fs[0])} />
        {toolId === 'pixel-picker' && imgUrl && (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl border border-black/15" style={{ backgroundColor: pickedHex }} />
              <span className="font-mono-code font-bold">{pickedHex}</span>
              <CopyButton text={pickedHex} />
            </div>
            <canvas
              ref={pickerCanvasRef}
              onClick={(e) => {
                const pc = pickerCanvasRef.current;
                if (!pc) return;
                const rect = pc.getBoundingClientRect();
                const x = Math.floor(((e.clientX - rect.left) / rect.width) * pc.width);
                const y = Math.floor(((e.clientY - rect.top) / rect.height) * pc.height);
                const px = pc.getContext('2d')!.getImageData(x, y, 1, 1).data;
                setPickedHex(rgbToHex(px[0], px[1], px[2]));
              }}
              className="max-w-full rounded-xl border border-[var(--glass-border)] cursor-crosshair"
            />
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {extracted.map((c) => (
            <div key={c} className="rounded-xl overflow-hidden border border-[var(--glass-border)] bg-[var(--surface-solid)]">
              <div className="h-14" style={{ backgroundColor: c }} />
              <div className="p-2 flex items-center justify-between text-xs font-mono-code">
                <span>{c}</span>
                <CopyButton text={c} label="Salin" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'colorblind-sim') {
    const sims = [
      { name: 'Normal', filter: 'none' },
      { name: 'Protanopia (Merah)', filter: 'saturate(0.55) hue-rotate(-14deg)' },
      { name: 'Deuteranopia (Hijau)', filter: 'saturate(0.6) hue-rotate(16deg)' },
      { name: 'Tritanopia (Biru-Kuning)', filter: 'saturate(0.7) hue-rotate(140deg)' },
      { name: 'Achromatopsia (Monokrom)', filter: 'grayscale(1)' },
    ];
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3 text-xs font-semibold">
          <span>Warna Uji:</span>
          <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} className="h-9 w-12 rounded" />
          <span className="font-mono-code">{hex}</span>
        </div>
        <div className="grid sm:grid-cols-5 gap-3">
          {sims.map((sim) => (
            <div key={sim.name} className="rounded-xl overflow-hidden border border-[var(--glass-border)]">
              <div className="h-24" style={{ backgroundColor: hex, filter: sim.filter }} />
              <div className="p-2 text-xs font-semibold bg-[var(--canvas-alt)]">{sim.name}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'tailwind-shades') {
    const steps = [
      { k: '50', l: 96 }, { k: '100', l: 91 }, { k: '200', l: 83 }, { k: '300', l: 72 },
      { k: '400', l: 60 }, { k: '500', l: 49 }, { k: '600', l: 41 }, { k: '700', l: 33 },
      { k: '800', l: 25 }, { k: '900', l: 18 }, { k: '950', l: 11 },
    ];
    const cssVars = steps.map((st) => `--color-rose-${st.k}: ${hslToHex(h, s, st.l)};`).join('\n');
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} className="h-10 w-14 rounded-lg" />
          <input value={hex} onChange={(e) => setHex(e.target.value)} className="input-floral w-36 font-mono-code" />
          <CopyButton text={cssVars} label="Salin CSS Variables" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-11 gap-2">
          {steps.map((st) => {
            const c = hslToHex(h, s, st.l);
            return (
              <div key={st.k} className="rounded-xl overflow-hidden border border-[var(--glass-border)] text-center">
                <div className="h-16" style={{ backgroundColor: c }} />
                <div className="p-1.5 text-[11px] font-semibold">{st.k}</div>
                <div className="pb-1.5 text-[10px] font-mono-code text-[var(--ink-muted)]">{c}</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Colour Atlas / Converter / Harmony Generator
  const harmonies = [
    { label: 'Asli', color: hex },
    { label: 'Komplementer', color: hslToHex(h + 180, s, l) },
    { label: 'Analog -30°', color: hslToHex(h - 30, s, l) },
    { label: 'Analog +30°', color: hslToHex(h + 30, s, l) },
    { label: 'Triadik 1', color: hslToHex(h + 120, s, l) },
    { label: 'Triadik 2', color: hslToHex(h + 240, s, l) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-4">
        <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} className="h-14 w-20 rounded-xl cursor-pointer" />
        <input value={hex} onChange={(e) => setHex(e.target.value)} className="input-floral w-40 font-mono-code text-base font-bold" />
        <div className="h-14 flex-1 min-w-[160px] rounded-xl border border-[var(--glass-border)]" style={{ backgroundColor: hex }} />
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono-code">
        {[
          { k: 'HEX', v: hex.toUpperCase() },
          { k: 'RGB', v: `rgb(${r}, ${g}, ${b})` },
          { k: 'HSL', v: `hsl(${h}deg, ${s}%, ${l}%)` },
          { k: 'CMYK', v: `cmyk(${cmykC}%, ${cmykM}%, ${cmykY}%, ${Math.round(cmykK * 100)}%)` },
        ].map((item) => (
          <div key={item.k} className="p-3 rounded-xl bg-[var(--canvas-alt)] flex items-center justify-between gap-2">
            <div><span className="text-[var(--ink-subtle)] block font-sans">{item.k}</span><strong>{item.v}</strong></div>
            <CopyButton text={item.v} label="Salin" />
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold">Harmoni Warna</h2>
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          {harmonies.map((hm) => (
            <div key={hm.label} className="rounded-xl overflow-hidden border border-[var(--glass-border)]">
              <div className="h-16" style={{ backgroundColor: hm.color }} />
              <div className="p-2 text-[11px]">
                <span className="block font-semibold">{hm.label}</span>
                <span className="font-mono-code text-[var(--ink-muted)]">{hm.color}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
