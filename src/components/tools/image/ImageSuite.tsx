import { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import { Download, ClipboardPaste } from 'lucide-react';
import { FileDropzone } from '../../common/FileDropzone';
import { CopyButton } from '../../common/CopyButton';
import { downloadBlob, formatBytes, sanitizeHtml } from '../../../lib/security';
import { useFileTransfer } from '../../../lib/FileTransferContext';

const SOCIAL_PRESETS = [
  { id: 'ig-sq', label: 'Instagram Feed (1:1)', w: 1080, h: 1080 },
  { id: 'ig-port', label: 'Instagram Portrait (4:5)', w: 1080, h: 1350 },
  { id: 'story', label: 'Story / Reels / TikTok (9:16)', w: 1080, h: 1920 },
  { id: 'yt-thumb', label: 'YouTube Thumbnail (16:9)', w: 1280, h: 720 },
  { id: 'x-header', label: 'X / Threads Banner (3:1)', w: 1500, h: 500 },
];

export function ImageSuite({ toolId }: { toolId: string }) {
  const { consumePendingFile } = useFileTransfer();
  const [files, setFiles] = useState<File[]>([]);
  const [imgBitmap, setImgBitmap] = useState<ImageBitmap | null>(null);
  const [secondBitmap, setSecondBitmap] = useState<ImageBitmap | null>(null);
  const [status, setStatus] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Parameters across image/social tools
  const [quality, setQuality] = useState(0.82);
  const [format, setFormat] = useState<'image/webp' | 'image/jpeg' | 'image/png'>('image/webp');
  const [widthOut, setWidthOut] = useState(1080);
  const [angle, setAngle] = useState(0);
  const [grain, setGrain] = useState(18);
  const [vignette, setVignette] = useState(0.25);
  const [tolerance, setTolerance] = useState(42);
  const [bgKeyHex, setBgKeyHex] = useState('#FFFFFF');
  const [maskShape, setMaskShape] = useState<'circle' | 'heart' | 'flower' | 'rounded' | 'star'>('flower');
  const [splitCols, setSplitCols] = useState(3);
  const [splitRows, setSplitRows] = useState(3);
  const [stitchDir, setStitchDir] = useState<'horizontal' | 'vertical'>('horizontal');
  const [diffSlider, setDiffSlider] = useState(50);
  const [ditherMode, setDitherMode] = useState<'floyd' | 'floral'>('floral');
  const [risoInkA, setRisoInkA] = useState('#A23D64');
  const [risoInkB, setRisoInkB] = useState('#EDCE62');
  const [matteColor, setMatteColor] = useState('#FDF8F6');
  const [matteRatio, setMatteRatio] = useState<'1:1' | '4:5'>('1:1');
  const [carouselSlides, setCarouselSlides] = useState(3);
  const [socialPreset, setSocialPreset] = useState(SOCIAL_PRESETS[0]);
  const [wmText, setWmText] = useState('© Nuelz Toolz');
  const [wmOpacity, setWmOpacity] = useState(0.35);

  // Text-based image tools
  const [base64Str, setBase64Str] = useState('');
  const [svgInput, setSvgInput] = useState('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">\n  <!-- Rose icon -->\n  <circle cx="60" cy="60" r="45" fill="#A23D64" />\n  <circle cx="60" cy="60" r="24" fill="#E5BED0" />\n  <circle cx="60" cy="60" r="9" fill="#EDCE62" />\n</svg>');
  const [tracedSvg, setTracedSvg] = useState('');
  const [phW, setPhW] = useState(800);
  const [phH, setPhH] = useState(500);
  const [phBg, setPhBg] = useState('#E5BED0');
  const [phFg, setPhFg] = useState('#2D1B24');
  const [phText, setPhText] = useState('Nuelz Toolz 800×500');

  useEffect(() => {
    setFiles([]);
    setImgBitmap(null);
    setSecondBitmap(null);
    setStatus('');
    setTracedSvg('');
    const f = consumePendingFile();
    if (f && f.type.startsWith('image/')) loadImages([f]);
  }, [toolId]);

  async function loadImages(picked: File[]) {
    setFiles(picked);
    if (picked[0]) {
      const bmp = await createImageBitmap(picked[0]);
      setImgBitmap(bmp);
      setWidthOut(bmp.width);
      if (toolId === 'base64-image-encoder') {
        const rd = new FileReader();
        rd.onload = () => setBase64Str(String(rd.result));
        rd.readAsDataURL(picked[0]);
      }
    }
    if (picked[1]) {
      setSecondBitmap(await createImageBitmap(picked[1]));
    }
  }

  // Listen to Ctrl+V for Paste Image tool
  useEffect(() => {
    if (toolId !== 'paste-image') return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            loadImages([f]);
            setStatus('Gambar berhasil ditempel dari clipboard!');
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [toolId]);

  // Live canvas renderer for visual image tools
  useEffect(() => {
    if (!imgBitmap || !canvasRef.current) return;
    const c = canvasRef.current;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    let w = imgBitmap.width;
    let h = imgBitmap.height;

    if (toolId === 'image-converter') {
      const ratio = widthOut / Math.max(1, w);
      w = Math.max(16, Math.round(widthOut));
      h = Math.max(16, Math.round(h * ratio));
    } else if (toolId === 'matte-genny') {
      const maxDim = Math.max(w, h);
      w = maxDim;
      h = matteRatio === '1:1' ? maxDim : Math.round(maxDim * 1.25);
    } else if (toolId === 'social-cropper') {
      w = socialPreset.w;
      h = socialPreset.h;
    }

    c.width = w;
    c.height = h;
    ctx.clearRect(0, 0, w, h);

    if (toolId === 'matte-genny') {
      ctx.fillStyle = matteColor;
      ctx.fillRect(0, 0, w, h);
      const scale = Math.min((w * 0.88) / imgBitmap.width, (h * 0.88) / imgBitmap.height);
      const dw = imgBitmap.width * scale;
      const dh = imgBitmap.height * scale;
      ctx.drawImage(imgBitmap, (w - dw) / 2, (h - dh) / 2, dw, dh);
      return;
    }

    if (toolId === 'social-cropper') {
      const scale = Math.max(w / imgBitmap.width, h / imgBitmap.height);
      const dw = imgBitmap.width * scale;
      const dh = imgBitmap.height * scale;
      ctx.drawImage(imgBitmap, (w - dw) / 2, (h - dh) / 2, dw, dh);
      return;
    }

    if (toolId === 'image-deskewer') {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate((angle * Math.PI) / 180);
      ctx.drawImage(imgBitmap, -w / 2, -h / 2, w, h);
      ctx.restore();
      return;
    }

    if (toolId === 'image-masker') {
      ctx.save();
      ctx.beginPath();
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) / 2;
      if (maskShape === 'circle') {
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      } else if (maskShape === 'rounded') {
        ctx.roundRect(0, 0, w, h, Math.min(w, h) * 0.18);
      } else if (maskShape === 'heart') {
        ctx.moveTo(cx, cy + r * 0.8);
        ctx.bezierCurveTo(cx - r * 1.3, cy + r * 0.1, cx - r * 0.9, cy - r * 0.95, cx, cy - r * 0.3);
        ctx.bezierCurveTo(cx + r * 0.9, cy - r * 0.95, cx + r * 1.3, cy + r * 0.1, cx, cy + r * 0.8);
      } else if (maskShape === 'flower') {
        for (let i = 0; i < 360; i++) {
          const rad = (i * Math.PI) / 180;
          const rr = r * (0.76 + 0.22 * Math.cos(6 * rad));
          const x = cx + Math.cos(rad) * rr;
          const y = cy + Math.sin(rad) * rr;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      } else {
        for (let i = 0; i < 10; i++) {
          const rad = (i * Math.PI) / 5 - Math.PI / 2;
          const rr = i % 2 === 0 ? r : r * 0.45;
          const x = cx + Math.cos(rad) * rr;
          const y = cy + Math.sin(rad) * rr;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(imgBitmap, 0, 0, w, h);
      ctx.restore();
      return;
    }

    ctx.drawImage(imgBitmap, 0, 0, w, h);

    if (toolId === 'background-remover') {
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const hex = bgKeyHex.replace('#', '');
      const kr = parseInt(hex.slice(0, 2), 16);
      const kg = parseInt(hex.slice(2, 4), 16);
      const kb = parseInt(hex.slice(4, 6), 16);
      for (let i = 0; i < d.length; i += 4) {
        const dist = Math.hypot(d[i] - kr, d[i + 1] - kg, d[i + 2] - kb);
        if (dist < tolerance) d[i + 3] = 0;
        else if (dist < tolerance + 20) d[i + 3] = Math.round(((dist - tolerance) / 20) * d[i + 3]);
      }
      ctx.putImageData(imgData, 0, 0);
    } else if (toolId === 'artwork-enhancer') {
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const n = (Math.random() - 0.5) * grain * 2;
        d[i] = Math.max(0, Math.min(255, d[i] + n));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
      }
      ctx.putImageData(imgData, 0, 0);
      if (vignette > 0) {
        const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(45,27,36,${vignette})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }
    } else if (toolId === 'image-ditherer') {
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const palette =
        ditherMode === 'floral'
          ? [
              [253, 248, 246],
              [229, 190, 208],
              [237, 206, 98],
              [210, 108, 85],
              [162, 61, 100],
              [142, 153, 110],
              [45, 27, 36],
            ]
          : [
              [255, 255, 255],
              [35, 25, 30],
            ];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          let best = palette[0];
          let bestDist = Infinity;
          for (const p of palette) {
            const dist = (r - p[0]) ** 2 + (g - p[1]) ** 2 + (b - p[2]) ** 2;
            if (dist < bestDist) {
              bestDist = dist;
              best = p;
            }
          }
          d[i] = best[0];
          d[i + 1] = best[1];
          d[i + 2] = best[2];
          const er = r - best[0], eg = g - best[1], eb = b - best[2];
          const push = (nx: number, ny: number, factor: number) => {
            if (nx < 0 || nx >= w || ny >= h) return;
            const ni = (ny * w + nx) * 4;
            d[ni] = Math.max(0, Math.min(255, d[ni] + er * factor));
            d[ni + 1] = Math.max(0, Math.min(255, d[ni + 1] + eg * factor));
            d[ni + 2] = Math.max(0, Math.min(255, d[ni + 2] + eb * factor));
          };
          push(x + 1, y, 7 / 16);
          push(x - 1, y + 1, 3 / 16);
          push(x, y + 1, 5 / 16);
          push(x + 1, y + 1, 1 / 16);
        }
      }
      ctx.putImageData(imgData, 0, 0);
    } else if (toolId === 'riso-separator') {
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const parseH = (hx: string) => [parseInt(hx.slice(1, 3), 16), parseInt(hx.slice(3, 5), 16), parseInt(hx.slice(5, 7), 16)];
      const inkA = parseH(risoInkA);
      const inkB = parseH(risoInkB);
      for (let i = 0; i < d.length; i += 4) {
        const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
        d[i] = Math.round(inkA[0] * (1 - lum) + inkB[0] * lum);
        d[i + 1] = Math.round(inkA[1] * (1 - lum) + inkB[1] * lum);
        d[i + 2] = Math.round(inkA[2] * (1 - lum) + inkB[2] * lum);
      }
      ctx.putImageData(imgData, 0, 0);
    } else if (toolId === 'watermarker') {
      ctx.save();
      ctx.globalAlpha = wmOpacity;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#2D1B24';
      const fSize = Math.max(18, Math.round(w * 0.045));
      ctx.font = `700 ${fSize}px sans-serif`;
      ctx.rotate(-0.35);
      for (let y = -h; y < h * 2; y += fSize * 4) {
        for (let x = -w; x < w * 2; x += fSize * 9) {
          ctx.strokeText(wmText, x, y);
          ctx.fillText(wmText, x, y);
        }
      }
      ctx.restore();
    } else if (toolId === 'image-clipper') {
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      let minX = w, minY = h, maxX = 0, maxY = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > 10) {
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
          }
        }
      }
      if (maxX > minX && maxY > minY) {
        const cw = maxX - minX + 1;
        const ch = maxY - minY + 1;
        c.width = cw;
        c.height = ch;
        ctx.drawImage(imgBitmap, minX, minY, cw, ch, 0, 0, cw, ch);
      }
    }
  }, [imgBitmap, toolId, widthOut, angle, grain, vignette, tolerance, bgKeyHex, maskShape, ditherMode, risoInkA, risoInkB, matteColor, matteRatio, socialPreset, wmText, wmOpacity]);

  function exportCanvas(overrideFormat?: string) {
    const c = canvasRef.current;
    if (!c) return;
    const fmt = overrideFormat || (['background-remover', 'image-masker', 'image-clipper'].includes(toolId) ? 'image/png' : format);
    const ext = fmt === 'image/jpeg' ? 'jpg' : fmt === 'image/webp' ? 'webp' : 'png';
    c.toBlob(
      (b) => {
        if (!b) return;
        downloadBlob(b, `nuelz-${toolId}.${ext}`);
        setStatus(`Berhasil diunduh (${formatBytes(b.size)}, ${c.width}×${c.height}px).`);
      },
      fmt,
      quality
    );
  }

  async function handleGridOrCarouselZip(cols: number, rows: number) {
    if (!imgBitmap) return;
    const zip = new JSZip();
    const tw = Math.floor(imgBitmap.width / cols);
    const th = Math.floor(imgBitmap.height / rows);
    const c = document.createElement('canvas');
    c.width = tw;
    c.height = th;
    const ctx = c.getContext('2d')!;
    let n = 1;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        ctx.clearRect(0, 0, tw, th);
        ctx.drawImage(imgBitmap, col * tw, r * th, tw, th, 0, 0, tw, th);
        const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
        zip.file(`slide-${String(n++).padStart(2, '0')}.png`, blob);
      }
    }
    const z = await zip.generateAsync({ type: 'blob' });
    downloadBlob(z, `nuelz-${toolId}.zip`);
    setStatus(`${cols * rows} potongan gambar berhasil diunduh sebagai ZIP!`);
  }

  async function handleStitchDownload() {
    if (files.length < 2) return;
    const bmps = await Promise.all(files.map((f) => createImageBitmap(f)));
    const w = stitchDir === 'horizontal' ? bmps.reduce((s, b) => s + b.width, 0) : Math.max(...bmps.map((b) => b.width));
    const h = stitchDir === 'vertical' ? bmps.reduce((s, b) => s + b.height, 0) : Math.max(...bmps.map((b) => b.height));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    let offset = 0;
    for (const b of bmps) {
      if (stitchDir === 'horizontal') {
        ctx.drawImage(b, offset, 0);
        offset += b.width;
      } else {
        ctx.drawImage(b, 0, offset);
        offset += b.height;
      }
    }
    c.toBlob((b) => b && downloadBlob(b, 'nuelz-stitched.png'), 'image/png');
    setStatus(`Berhasil menyatukan ${bmps.length} gambar (${w}×${h}px).`);
  }

  async function handleFaviconZip() {
    if (!imgBitmap) return;
    const zip = new JSZip();
    const sizes = [16, 32, 48, 180, 192, 512];
    for (const s of sizes) {
      const c = document.createElement('canvas');
      c.width = s;
      c.height = s;
      c.getContext('2d')!.drawImage(imgBitmap, 0, 0, s, s);
      const b = await new Promise<Blob>((res) => c.toBlob((x) => res(x!), 'image/png'));
      zip.file(s === 180 ? 'apple-touch-icon.png' : `favicon-${s}x${s}.png`, b);
    }
    zip.file(
      'head-tags.html',
      `<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">`
    );
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'nuelz-favicons.zip');
    setStatus('Paket Favicon lengkap + HTML tags berhasil diunduh!');
  }

  function handleTraceToSvg() {
    if (!imgBitmap) return;
    const grid = 36;
    const aspect = imgBitmap.height / imgBitmap.width;
    const rows = Math.max(8, Math.round(grid * aspect));
    const c = document.createElement('canvas');
    c.width = grid;
    c.height = rows;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(imgBitmap, 0, 0, grid, rows);
    const d = ctx.getImageData(0, 0, grid, rows).data;
    const rects: string[] = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < grid; x++) {
        const i = (y * grid + x) * 4;
        if (d[i + 3] < 30) continue;
        const hex = `#${[d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        rects.push(`<rect x="${x}" y="${y}" width="1.05" height="1.05" fill="${hex}"/>`);
      }
    }
    setTracedSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${grid} ${rows}" shape-rendering="crispEdges">${rects.join('')}</svg>`);
    setStatus('Tracing ke vektor SVG selesai!');
  }

  // Standalone SVG Optimiser
  if (toolId === 'svg-optimiser') {
    const optimised = svgInput
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\s+/g, ' ')
      .replace(/>\s+</g, '><')
      .trim();
    const savedPct = svgInput.length ? Math.round((1 - optimised.length / svgInput.length) * 100) : 0;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>Penghematan: <strong className="text-[var(--sage-ink)]">{savedPct}%</strong> ({svgInput.length} B → {optimised.length} B)</span>
          <div className="flex gap-2">
            <CopyButton text={optimised} label="Salin SVG" />
            <button type="button" onClick={() => downloadBlob(new Blob([optimised], { type: 'image/svg+xml' }), 'nuelz-optimised.svg')} className="btn-primary px-3.5 py-1.5 rounded-xl text-xs">Unduh SVG</button>
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <textarea rows={9} value={svgInput} onChange={(e) => setSvgInput(e.target.value)} className="input-floral font-mono-code text-xs" />
          <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--canvas-alt)] p-4 flex items-center justify-center min-h-[200px]">
            <div className="w-36 h-36" dangerouslySetInnerHTML={{ __html: sanitizeHtml(optimised) }} />
          </div>
        </div>
      </div>
    );
  }

  // Placeholder Generator
  if (toolId === 'placeholder-genny') {
    const safeText = phText.replace(/[<>&"]/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${phW}" height="${phH}" viewBox="0 0 ${phW} ${phH}"><rect width="100%" height="100%" fill="${phBg}"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="${phFg}" font-family="sans-serif" font-size="${Math.max(16, Math.round(Math.min(phW, phH) * 0.08))}" font-weight="600">${safeText}</text></svg>`;
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    return (
      <div className="space-y-4">
        <div className="grid sm:grid-cols-5 gap-3 text-xs">
          <label className="space-y-1"><span className="font-semibold block">Lebar</span><input type="number" min={32} max={3000} value={phW} onChange={(e) => setPhW(Number(e.target.value))} className="input-floral w-full" /></label>
          <label className="space-y-1"><span className="font-semibold block">Tinggi</span><input type="number" min={32} max={3000} value={phH} onChange={(e) => setPhH(Number(e.target.value))} className="input-floral w-full" /></label>
          <label className="space-y-1 sm:col-span-1"><span className="font-semibold block">Latar / Teks</span><div className="flex gap-2"><input type="color" value={phBg} onChange={(e) => setPhBg(e.target.value)} className="h-9 w-12 rounded" /><input type="color" value={phFg} onChange={(e) => setPhFg(e.target.value)} className="h-9 w-12 rounded" /></div></label>
          <label className="space-y-1 sm:col-span-2"><span className="font-semibold block">Label Teks</span><input value={phText} onChange={(e) => setPhText(e.target.value)} className="input-floral w-full" /></label>
        </div>
        <img src={dataUri} alt="Preview placeholder" className="max-h-72 rounded-xl border border-[var(--glass-border)]" />
        <div className="flex gap-2">
          <button type="button" onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `placeholder-${phW}x${phH}.svg`)} className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"><Download className="w-3.5 h-3.5" /> Unduh SVG</button>
          <CopyButton text={dataUri} label="Salin Data URI" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {toolId === 'paste-image' && (
        <div className="p-4 rounded-xl bg-[var(--petal)]/25 border border-[var(--berry)]/25 text-xs flex items-center gap-2.5">
          <ClipboardPaste className="w-4 h-4 text-[var(--berry)] shrink-0" />
          <span>Tekan <strong>Ctrl + V</strong> (atau Cmd + V) langsung di halaman ini untuk menempel screenshot dari clipboard, atau pilih file di bawah.</span>
        </div>
      )}

      <FileDropzone
        accept="image/*"
        multiple={['image-stitcher', 'image-diff'].includes(toolId)}
        compact={Boolean(imgBitmap)}
        label={
          ['image-stitcher', 'image-diff'].includes(toolId)
            ? 'Pilih 2 atau lebih gambar sekaligus'
            : 'Tarik atau pilih file gambar (PNG, JPG, WebP)'
        }
        onFiles={loadImages}
      />

      {imgBitmap && (
        <div className="space-y-4">
          {/* Tool-specific controls */}
          {['image-compressor', 'image-converter', 'metadata-stripper', 'paste-image'].includes(toolId) && (
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold block">Format</span>
                <select value={format} onChange={(e) => setFormat(e.target.value as 'image/webp' | 'image/jpeg' | 'image/png')} className="input-floral">
                  <option value="image/webp">WebP (Paling Hemat)</option>
                  <option value="image/jpeg">JPEG</option>
                  <option value="image/png">PNG (Lossless)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">Kualitas ({Math.round(quality * 100)}%)</span>
                <input type="range" min={0.2} max={1} step={0.05} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="accent-[var(--berry)]" />
              </label>
              {toolId === 'image-converter' && (
                <label className="space-y-1">
                  <span className="font-semibold block">Lebar Baru (px)</span>
                  <input type="number" min={16} max={6000} value={widthOut} onChange={(e) => setWidthOut(Number(e.target.value))} className="input-floral w-28" />
                </label>
              )}
              <button type="button" onClick={() => exportCanvas()} className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" /> Unduh Hasil
              </button>
            </div>
          )}

          {toolId === 'background-remover' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 font-semibold">Warna Latar Dihapus: <input type="color" value={bgKeyHex} onChange={(e) => setBgKeyHex(e.target.value)} /></label>
              <label className="flex items-center gap-1.5 font-semibold">Toleransi ({tolerance}): <input type="range" min={5} max={140} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} className="accent-[var(--berry)]" /></label>
              <button type="button" onClick={() => exportCanvas('image/png')} className="btn-primary px-4 py-2 rounded-xl text-xs">Unduh PNG Transparan</button>
            </div>
          )}

          {toolId === 'artwork-enhancer' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="font-semibold">Film Grain ({grain}): <input type="range" min={0} max={60} value={grain} onChange={(e) => setGrain(Number(e.target.value))} className="ml-2 accent-[var(--berry)]" /></label>
              <label className="font-semibold">Vignette ({Math.round(vignette * 100)}%): <input type="range" min={0} max={0.8} step={0.05} value={vignette} onChange={(e) => setVignette(Number(e.target.value))} className="ml-2 accent-[var(--berry)]" /></label>
              <button type="button" onClick={() => exportCanvas('image/png')} className="btn-primary px-4 py-2 rounded-xl text-xs">Unduh Artwork</button>
            </div>
          )}

          {toolId === 'image-deskewer' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="font-semibold">Sudut Rotasi ({angle}°): <input type="range" min={-45} max={45} step={0.5} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="ml-2 w-48 accent-[var(--berry)]" /></label>
              <button type="button" onClick={() => exportCanvas('image/png')} className="btn-primary px-4 py-2 rounded-xl text-xs">Unduh Gambar Lurus</button>
            </div>
          )}

          {toolId === 'image-ditherer' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <select value={ditherMode} onChange={(e) => setDitherMode(e.target.value as 'floyd' | 'floral')} className="input-floral">
                <option value="floral">Palet Floral Mawar &amp; Tulip</option>
                <option value="floyd">Monokrom Klasik</option>
              </select>
              <button type="button" onClick={() => exportCanvas('image/png')} className="btn-primary px-4 py-2 rounded-xl text-xs">Unduh Dither PNG</button>
            </div>
          )}

          {toolId === 'image-masker' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {(['flower', 'heart', 'circle', 'rounded', 'star'] as const).map((sh) => (
                <button key={sh} type="button" onClick={() => setMaskShape(sh)} className={`px-3 py-1.5 rounded-xl capitalize cursor-pointer ${maskShape === sh ? 'bg-[var(--berry)] text-white' : 'btn-secondary'}`}>{sh}</button>
              ))}
              <button type="button" onClick={() => exportCanvas('image/png')} className="btn-primary px-4 py-1.5 rounded-xl">Unduh PNG</button>
            </div>
          )}

          {toolId === 'image-splitter' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="font-semibold">Kolom: <input type="number" min={1} max={10} value={splitCols} onChange={(e) => setSplitCols(Number(e.target.value))} className="input-floral w-16 ml-1" /></label>
              <label className="font-semibold">Baris: <input type="number" min={1} max={10} value={splitRows} onChange={(e) => setSplitRows(Number(e.target.value))} className="input-floral w-16 ml-1" /></label>
              <button type="button" onClick={() => handleGridOrCarouselZip(splitCols, splitRows)} className="btn-primary px-4 py-2 rounded-xl">Unduh {splitCols * splitRows} Potongan (ZIP)</button>
            </div>
          )}

          {toolId === 'scroll-genny' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="font-semibold">Jumlah Slide Carousel: <input type="number" min={2} max={10} value={carouselSlides} onChange={(e) => setCarouselSlides(Number(e.target.value))} className="input-floral w-20 ml-1" /></label>
              <button type="button" onClick={() => handleGridOrCarouselZip(carouselSlides, 1)} className="btn-primary px-4 py-2 rounded-xl">Unduh {carouselSlides} Slide (ZIP)</button>
            </div>
          )}

          {toolId === 'image-stitcher' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <select value={stitchDir} onChange={(e) => setStitchDir(e.target.value as 'horizontal' | 'vertical')} className="input-floral">
                <option value="horizontal">Gabung Mendatar (Horizontal)</option>
                <option value="vertical">Gabung Menurun (Vertikal)</option>
              </select>
              <button type="button" disabled={files.length < 2} onClick={handleStitchDownload} className="btn-primary px-4 py-2 rounded-xl">Gabungkan {files.length} Gambar</button>
            </div>
          )}

          {toolId === 'riso-separator' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 font-semibold">Tinta Gelap <input type="color" value={risoInkA} onChange={(e) => setRisoInkA(e.target.value)} /></label>
              <label className="flex items-center gap-1.5 font-semibold">Tinta Terang <input type="color" value={risoInkB} onChange={(e) => setRisoInkB(e.target.value)} /></label>
              <button type="button" onClick={() => exportCanvas('image/png')} className="btn-primary px-4 py-2 rounded-xl">Unduh Riso PNG</button>
            </div>
          )}

          {toolId === 'matte-genny' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 font-semibold">Warna Bingkai <input type="color" value={matteColor} onChange={(e) => setMatteColor(e.target.value)} /></label>
              <select value={matteRatio} onChange={(e) => setMatteRatio(e.target.value as '1:1' | '4:5')} className="input-floral"><option value="1:1">1:1 Square</option><option value="4:5">4:5 Portrait</option></select>
              <button type="button" onClick={() => exportCanvas('image/jpeg')} className="btn-primary px-4 py-2 rounded-xl">Unduh Matte JPG</button>
            </div>
          )}

          {toolId === 'social-cropper' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {SOCIAL_PRESETS.map((p) => (
                <button key={p.id} type="button" onClick={() => setSocialPreset(p)} className={`px-3 py-1.5 rounded-xl cursor-pointer ${socialPreset.id === p.id ? 'bg-[var(--berry)] text-white' : 'btn-secondary'}`}>{p.label}</button>
              ))}
              <button type="button" onClick={() => exportCanvas('image/jpeg')} className="btn-primary px-4 py-1.5 rounded-xl">Unduh Crop</button>
            </div>
          )}

          {toolId === 'watermarker' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <input value={wmText} onChange={(e) => setWmText(e.target.value)} className="input-floral w-52" />
              <label className="font-semibold">Opasitas: <input type="range" min={0.1} max={0.9} step={0.05} value={wmOpacity} onChange={(e) => setWmOpacity(Number(e.target.value))} className="ml-1 accent-[var(--berry)]" /></label>
              <button type="button" onClick={() => exportCanvas('image/png')} className="btn-primary px-4 py-2 rounded-xl">Unduh Watermark</button>
            </div>
          )}

          {toolId === 'favicon-genny' && (
            <button type="button" onClick={handleFaviconZip} className="btn-primary px-5 py-2.5 rounded-xl text-xs inline-flex items-center gap-2">
              <Download className="w-4 h-4" /> Unduh Paket Favicon (ZIP + HTML)
            </button>
          )}

          {toolId === 'image-clipper' && (
            <button type="button" onClick={() => exportCanvas('image/png')} className="btn-primary px-4 py-2 rounded-xl text-xs">Unduh PNG Terpangkas Rapat</button>
          )}

          {toolId === 'image-tracer' && (
            <div className="space-y-3">
              <button type="button" onClick={handleTraceToSvg} className="btn-primary px-4 py-2 rounded-xl text-xs">Ubah ke Vektor SVG</button>
              {tracedSvg && (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="w-48 h-48 border rounded-xl p-2 bg-white" dangerouslySetInnerHTML={{ __html: sanitizeHtml(tracedSvg) }} />
                  <div className="flex flex-col gap-2">
                    <CopyButton text={tracedSvg} label="Salin Kode SVG" />
                    <button type="button" onClick={() => downloadBlob(new Blob([tracedSvg], { type: 'image/svg+xml' }), 'nuelz-traced.svg')} className="btn-secondary px-3 py-1.5 rounded-xl text-xs">Unduh SVG</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {toolId === 'base64-image-encoder' && base64Str && (
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs"><span className="font-semibold">Data URI Base64 ({formatBytes(base64Str.length)})</span><CopyButton text={base64Str} /></div>
              <textarea readOnly rows={5} value={base64Str} className="input-floral w-full font-mono-code text-xs" />
            </div>
          )}

          {toolId === 'image-atlas' && files[0] && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Dimensi<strong className="block text-sm">{imgBitmap.width} × {imgBitmap.height} px</strong></div>
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Megapiksel<strong className="block text-sm">{((imgBitmap.width * imgBitmap.height) / 1e6).toFixed(2)} MP</strong></div>
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Ukuran File<strong className="block text-sm">{formatBytes(files[0].size)}</strong></div>
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">MIME<strong className="block text-sm">{files[0].type || 'image'}</strong></div>
            </div>
          )}

          {toolId === 'image-diff' && secondBitmap ? (
            <div className="space-y-3">
              <label className="text-xs font-semibold block">Geser Pembanding ({diffSlider}%):
                <input type="range" min={0} max={100} value={diffSlider} onChange={(e) => setDiffSlider(Number(e.target.value))} className="w-full accent-[var(--berry)]" />
              </label>
              <div className="relative max-w-xl overflow-hidden rounded-xl border border-[var(--glass-border)]">
                <img src={URL.createObjectURL(files[1])} alt="Gambar 2" className="w-full block" />
                <div className="absolute inset-0 overflow-hidden" style={{ width: `${diffSlider}%` }}>
                  <img src={URL.createObjectURL(files[0])} alt="Gambar 1" className="max-w-none h-full object-cover" />
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-2xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] overflow-auto flex justify-center">
              <canvas ref={canvasRef} className="max-w-full max-h-[440px] object-contain rounded-lg shadow-sm" />
            </div>
          )}
        </div>
      )}

      {status && <p role="status" className="text-xs font-medium text-[var(--sage-ink)]">{status}</p>}
    </div>
  );
}
