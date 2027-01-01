import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Download,
  ImagePlus,
  Trash2,
  Palette,
  Sparkles,
  Frame,
  QrCode,
  Check,
  Copy,
} from 'lucide-react';
import { downloadBlob } from '../../../lib/security';
import { useFileTransfer } from '../../../lib/FileTransferContext';

type DotStyle = 'square' | 'rounded' | 'dots' | 'diamond' | 'petal';
type EyeStyle = 'square' | 'rounded' | 'circle' | 'leaf';
type FrameStyle = 'none' | 'bottom-banner' | 'top-ribbon' | 'floral-card' | 'speech-bubble' | 'double-border';
type LogoShape = 'circle' | 'rounded';

interface QrThemePreset {
  id: string;
  name: string;
  fg1: string;
  fg2: string;
  useGradient: boolean;
  bg: string;
  frameColor: string;
  frameTextColor: string;
  eyeColor: string;
}

const QR_THEMES: QrThemePreset[] = [
  {
    id: 'berry-rose',
    name: 'Mawar Berry',
    fg1: '#A23D64',
    fg2: '#BC3F9B',
    useGradient: true,
    bg: '#FDF8F6',
    frameColor: '#A23D64',
    frameTextColor: '#FFFFFF',
    eyeColor: '#872E51',
  },
  {
    id: 'tulip-sunset',
    name: 'Tulip Senja',
    fg1: '#D26C55',
    fg2: '#A23D64',
    useGradient: true,
    bg: '#FFFBF5',
    frameColor: '#D26C55',
    frameTextColor: '#FFFFFF',
    eyeColor: '#A23D64',
  },
  {
    id: 'botanical-sage',
    name: 'Botanical Sage',
    fg1: '#4A5A32',
    fg2: '#8E996E',
    useGradient: true,
    bg: '#F8FBF3',
    frameColor: '#67744B',
    frameTextColor: '#FFFFFF',
    eyeColor: '#3E4B28',
  },
  {
    id: 'midnight-orchid',
    name: 'Midnight Orchid',
    fg1: '#E5BED0',
    fg2: '#EDCE62',
    useGradient: true,
    bg: '#1D111A',
    frameColor: '#BC3F9B',
    frameTextColor: '#FFFFFF',
    eyeColor: '#EDCE62',
  },
  {
    id: 'rose-gold',
    name: 'Rose Gold',
    fg1: '#A23D64',
    fg2: '#D26C55',
    useGradient: true,
    bg: '#FFFFFF',
    frameColor: '#2D1B24',
    frameTextColor: '#EDCE62',
    eyeColor: '#D26C55',
  },
  {
    id: 'classic-ink',
    name: 'Classic Minimal',
    fg1: '#1E161B',
    fg2: '#1E161B',
    useGradient: false,
    bg: '#FFFFFF',
    frameColor: '#1E161B',
    frameTextColor: '#FFFFFF',
    eyeColor: '#1E161B',
  },
  {
    id: 'royal-magenta',
    name: 'Orchid Velvet',
    fg1: '#6D236B',
    fg2: '#BC3F9B',
    useGradient: true,
    bg: '#FDF5FB',
    frameColor: '#BC3F9B',
    frameTextColor: '#FFFFFF',
    eyeColor: '#6D236B',
  },
  {
    id: 'ocean-glass',
    name: 'Ocean Glass',
    fg1: '#1C4E80',
    fg2: '#0097A7',
    useGradient: true,
    bg: '#F4FBFC',
    frameColor: '#1C4E80',
    frameTextColor: '#FFFFFF',
    eyeColor: '#13375C',
  },
];

const QUICK_SWATCHES = ['#A23D64', '#BC3F9B', '#D26C55', '#EDCE62', '#8E996E', '#E5BED0', '#2D1B24', '#FFFFFF'];

const BUILTIN_LOGOS: { id: string; label: string; svg: string }[] = [
  {
    id: 'tulip',
    label: 'Tulip',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M32 54V33" stroke="#8E996E" stroke-width="4.5" stroke-linecap="round"/><path d="M32 45C24 45 19 40 19 34C26 34 30 38 32 45Z" fill="#8E996E"/><path d="M32 42C40 42 45 37 45 31C38 31 34 35 32 42Z" fill="#8E996E"/><path d="M32 10C25 16 19 22 19 30C19 36 25 39 32 39C39 39 45 36 45 30C45 22 39 16 32 10Z" fill="#A23D64"/><path d="M20 16C19 24 22 34 32 38C25 31 23 23 20 16Z" fill="#BC3F9B"/><path d="M44 16C45 24 42 34 32 38C39 31 41 23 44 16Z" fill="#D26C55"/><circle cx="32" cy="25" r="4" fill="#EDCE62"/></svg>`,
  },
  {
    id: 'rose',
    label: 'Mawar',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#E5BED0"/><circle cx="32" cy="32" r="18" fill="#A23D64"/><circle cx="32" cy="32" r="11" fill="#BC3F9B"/><circle cx="32" cy="32" r="5" fill="#EDCE62"/><path d="M32 22C38 22 42 27 42 32C42 39 36 44 29 43C22 42 18 35 20 28" stroke="#FDF8F6" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg>`,
  },
  {
    id: 'heart',
    label: 'Hati',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M32 54C32 54 10 40 10 24C10 16 16 11 23 11C27.5 11 30.5 13.5 32 17C33.5 13.5 36.5 11 41 11C48 11 54 16 54 24C54 40 32 54 32 54Z" fill="#A23D64"/></svg>`,
  },
  {
    id: 'sparkle',
    label: 'Bintang',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M32 6L38 26L58 32L38 38L32 58L26 38L6 32L26 26Z" fill="#D26C55"/><circle cx="32" cy="32" r="6" fill="#EDCE62"/></svg>`,
  },
  {
    id: 'wifi',
    label: 'Wi-Fi',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="#A23D64" stroke-width="5" stroke-linecap="round"><path d="M10 26C22 14 42 14 54 26"/><path d="M18 35C26 27 38 27 46 35"/><path d="M26 44C29.5 40.5 34.5 40.5 38 44"/><circle cx="32" cy="52" r="3" fill="#A23D64" stroke="none"/></svg>`,
  },
];

const FRAME_OPTIONS: { id: FrameStyle; label: string }[] = [
  { id: 'none', label: 'Tanpa Frame' },
  { id: 'bottom-banner', label: 'Banner Bawah' },
  { id: 'top-ribbon', label: 'Pita Atas' },
  { id: 'floral-card', label: 'Kartu Bunga' },
  { id: 'speech-bubble', label: 'Balon Scan Me' },
  { id: 'double-border', label: 'Bingkai Undangan' },
];

const DOT_OPTIONS: { id: DotStyle; label: string }[] = [
  { id: 'rounded', label: 'Halus' },
  { id: 'dots', label: 'Titik' },
  { id: 'petal', label: 'Kelopak' },
  { id: 'diamond', label: 'Permata' },
  { id: 'square', label: 'Klasik' },
];

const EYE_OPTIONS: { id: EyeStyle; label: string }[] = [
  { id: 'rounded', label: 'Membulat' },
  { id: 'leaf', label: 'Kelopak' },
  { id: 'circle', label: 'Lingkaran' },
  { id: 'square', label: 'Kotak' },
];

const FRAME_TEXT_PRESETS = ['SCAN ME', 'LIHAT MENU', 'UNDANGAN', 'FOLLOW US', 'HUBUNGI KAMI'];

function isFinderModule(r: number, c: number, size: number): boolean {
  const inTopLeft = r < 7 && c < 7;
  const inTopRight = r < 7 && c >= size - 7;
  const inBottomLeft = r >= size - 7 && c < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawLeafPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = Math.min(w, h) * 0.48;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function StyledQrStudio() {
  const { consumePendingUrl } = useFileTransfer();
  const [text, setText] = useState('https://nuelz-toolz.vercel.app');
  const [activeThemeId, setActiveThemeId] = useState('berry-rose');
  const [fg1, setFg1] = useState('#A23D64');
  const [fg2, setFg2] = useState('#BC3F9B');
  const [useGradient, setUseGradient] = useState(true);
  const [eyeColor, setEyeColor] = useState('#872E51');
  const [bg, setBg] = useState('#FDF8F6');

  const [dotStyle, setDotStyle] = useState<DotStyle>('rounded');
  const [eyeStyle, setEyeStyle] = useState<EyeStyle>('leaf');
  const [frameStyle, setFrameStyle] = useState<FrameStyle>('floral-card');
  const [frameText, setFrameText] = useState('SCAN ME');
  const [frameColor, setFrameColor] = useState('#A23D64');
  const [frameTextColor, setFrameTextColor] = useState('#FFFFFF');

  const [logoDataUrl, setLogoDataUrl] = useState<string>('');
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [logoSizePct, setLogoSizePct] = useState(21);
  const [logoShape, setLogoShape] = useState<LogoShape>('circle');
  const [ecLevel, setEcLevel] = useState<'M' | 'Q' | 'H'>('H');

  const [activeTab, setActiveTab] = useState<'theme' | 'style' | 'frame' | 'logo'>('theme');
  const [copiedImg, setCopiedImg] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const pending = consumePendingUrl();
    if (pending) setText(pending);
  }, []);

  // Load Image object whenever logoDataUrl changes
  useEffect(() => {
    if (!logoDataUrl) {
      setLogoImg(null);
      return;
    }
    const img = new Image();
    img.onload = () => setLogoImg(img);
    img.src = logoDataUrl;
  }, [logoDataUrl]);

  function applyTheme(t: QrThemePreset) {
    setActiveThemeId(t.id);
    setFg1(t.fg1);
    setFg2(t.fg2);
    setUseGradient(t.useGradient);
    setBg(t.bg);
    setFrameColor(t.frameColor);
    setFrameTextColor(t.frameTextColor);
    setEyeColor(t.eyeColor);
  }

  function handleUploadLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      setLogoDataUrl(String(reader.result));
      setEcLevel('H');
    };
    reader.readAsDataURL(f);
    e.target.value = '';
  }

  function selectBuiltinLogo(svg: string) {
    const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    setLogoDataUrl(uri);
    setEcLevel('H');
  }

  const qrMatrix = useMemo(() => {
    const payload = text.trim() || 'https://nuelz-toolz.vercel.app';
    try {
      const qr = QRCode.create(payload, { errorCorrectionLevel: logoImg ? 'H' : ecLevel });
      return { size: qr.modules.size, data: qr.modules.data };
    } catch {
      const qr = QRCode.create('https://nuelz-toolz.vercel.app', { errorCorrectionLevel: 'H' });
      return { size: qr.modules.size, data: qr.modules.data };
    }
  }, [text, ecLevel, logoImg]);

  // High-resolution custom QR + Frame + Logo Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const qrBoxSize = 760;
    const padX = frameStyle === 'none' ? 60 : 88;
    const padTop =
      frameStyle === 'top-ribbon'
        ? 156
        : frameStyle === 'speech-bubble'
        ? 168
        : frameStyle === 'none'
        ? 60
        : 88;
    const padBottom =
      frameStyle === 'bottom-banner' || frameStyle === 'floral-card' || frameStyle === 'double-border'
        ? 168
        : frameStyle === 'none'
        ? 60
        : 88;

    const totalW = qrBoxSize + padX * 2;
    const totalH = qrBoxSize + padTop + padBottom;

    canvas.width = totalW;
    canvas.height = totalH;

    // 1. Outer Canvas & Frame Background
    ctx.clearRect(0, 0, totalW, totalH);

    // Outer frame card fill
    drawRoundedRectPath(ctx, 14, 14, totalW - 28, totalH - 28, 44);
    ctx.fillStyle = bg;
    ctx.fill();

    // Decorative Frame Styles
    if (frameStyle === 'bottom-banner') {
      ctx.lineWidth = 10;
      ctx.strokeStyle = frameColor;
      drawRoundedRectPath(ctx, 22, 22, totalW - 44, totalH - 44, 42);
      ctx.stroke();

      const bannerY = totalH - 134;
      const bGrad = ctx.createLinearGradient(54, bannerY, totalW - 54, bannerY + 90);
      bGrad.addColorStop(0, frameColor);
      bGrad.addColorStop(1, useGradient ? fg2 : frameColor);
      drawRoundedRectPath(ctx, 54, bannerY, totalW - 108, 88, 26);
      ctx.fillStyle = bGrad;
      ctx.fill();

      ctx.fillStyle = frameTextColor;
      ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((frameText || 'SCAN ME').slice(0, 28), totalW / 2, bannerY + 45);
    } else if (frameStyle === 'top-ribbon') {
      ctx.lineWidth = 8;
      ctx.strokeStyle = frameColor;
      drawRoundedRectPath(ctx, 22, 22, totalW - 44, totalH - 44, 42);
      ctx.stroke();

      const rGrad = ctx.createLinearGradient(22, 22, totalW - 22, 130);
      rGrad.addColorStop(0, frameColor);
      rGrad.addColorStop(1, useGradient ? fg2 : frameColor);
      ctx.save();
      drawRoundedRectPath(ctx, 22, 22, totalW - 44, totalH - 44, 42);
      ctx.clip();
      ctx.fillStyle = rGrad;
      ctx.fillRect(22, 22, totalW - 44, 112);
      ctx.restore();

      ctx.fillStyle = frameTextColor;
      ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((frameText || 'SCAN ME').slice(0, 28), totalW / 2, 80);
    } else if (frameStyle === 'floral-card') {
      // Soft rose border + subtle corner floral petals
      ctx.lineWidth = 6;
      ctx.strokeStyle = frameColor;
      drawRoundedRectPath(ctx, 24, 24, totalW - 48, totalH - 48, 44);
      ctx.stroke();

      // Corner botanical petal ornaments
      const corners = [
        [60, 60],
        [totalW - 60, 60],
        [60, totalH - 60],
        [totalW - 60, totalH - 60],
      ];
      corners.forEach(([cx, cy]) => {
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.fillStyle = i % 2 === 0 ? '#E5BED0' : frameColor;
          ctx.globalAlpha = 0.55;
          ctx.arc(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14, 9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.fillStyle = '#EDCE62';
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();
      });

      // Editorial serif caption at bottom
      ctx.fillStyle = frameColor;
      ctx.font = 'italic 700 46px "Cormorant Garamond", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((frameText || 'Scan Me').slice(0, 28), totalW / 2, totalH - 86);
    } else if (frameStyle === 'speech-bubble') {
      // Floating callout pill at top pointing down to the QR
      const pillW = Math.min(totalW - 140, Math.max(360, (frameText.length || 7) * 32 + 90));
      const pillX = (totalW - pillW) / 2;
      const pillY = 34;
      const pillH = 88;
      const bGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
      bGrad.addColorStop(0, frameColor);
      bGrad.addColorStop(1, useGradient ? fg2 : frameColor);

      drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 44);
      ctx.fillStyle = bGrad;
      ctx.fill();

      // Pointer triangle
      ctx.beginPath();
      ctx.moveTo(totalW / 2 - 22, pillY + pillH - 2);
      ctx.lineTo(totalW / 2 + 22, pillY + pillH - 2);
      ctx.lineTo(totalW / 2, pillY + pillH + 26);
      ctx.closePath();
      ctx.fillStyle = bGrad;
      ctx.fill();

      ctx.fillStyle = frameTextColor;
      ctx.font = '700 38px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((frameText || 'SCAN ME').slice(0, 24), totalW / 2, pillY + pillH / 2 + 2);

      // Clean frame around QR below
      ctx.lineWidth = 6;
      ctx.strokeStyle = frameColor;
      drawRoundedRectPath(ctx, padX - 24, padTop - 20, qrBoxSize + 48, qrBoxSize + 44, 34);
      ctx.stroke();
    } else if (frameStyle === 'double-border') {
      ctx.lineWidth = 4;
      ctx.strokeStyle = frameColor;
      drawRoundedRectPath(ctx, 26, 26, totalW - 52, totalH - 52, 34);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#8E996E';
      drawRoundedRectPath(ctx, 42, 42, totalW - 84, totalH - 84, 24);
      ctx.stroke();

      // Plaque on bottom border
      const plaqueW = Math.min(totalW - 180, Math.max(300, (frameText.length || 7) * 28 + 80));
      const plaqueX = (totalW - plaqueW) / 2;
      const plaqueY = totalH - 118;
      drawRoundedRectPath(ctx, plaqueX, plaqueY, plaqueW, 66, 33);
      ctx.fillStyle = frameColor;
      ctx.fill();

      ctx.fillStyle = frameTextColor;
      ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((frameText || 'SCAN ME').slice(0, 26), totalW / 2, plaqueY + 34);
    }

    // 2. Render QR Matrix inside [padX, padTop, qrBoxSize, qrBoxSize]
    const n = qrMatrix.size;
    const quiet = 2;
    const cell = qrBoxSize / (n + quiet * 2);
    const originX = padX + quiet * cell;
    const originY = padTop + quiet * cell;

    // Gradient or Solid Fill for QR modules
    let moduleFill: string | CanvasGradient = fg1;
    if (useGradient) {
      const grad = ctx.createLinearGradient(originX, originY, originX + n * cell, originY + n * cell);
      grad.addColorStop(0, fg1);
      grad.addColorStop(1, fg2);
      moduleFill = grad;
    }

    // Center logo clear zone (when logo is present, keep center clean so logo pops and stays scannable with EC=H)
    const logoPixelSize = logoImg ? (qrBoxSize * logoSizePct) / 100 : 0;
    const logoPad = 14;
    const clearHalf = logoImg ? (logoPixelSize + logoPad * 2) / 2 : 0;
    const qrCenterX = padX + qrBoxSize / 2;
    const qrCenterY = padTop + qrBoxSize / 2;

    ctx.fillStyle = moduleFill;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!qrMatrix.data[r * n + c]) continue;
        if (isFinderModule(r, c, n)) continue;

        const mx = originX + c * cell;
        const my = originY + r * cell;
        const cx = mx + cell / 2;
        const cy = my + cell / 2;

        // Skip modules covered by center logo badge
        if (
          logoImg &&
          Math.abs(cx - qrCenterX) < clearHalf &&
          Math.abs(cy - qrCenterY) < clearHalf
        ) {
          continue;
        }

        if (dotStyle === 'square') {
          ctx.fillRect(mx - 0.3, my - 0.3, cell + 0.6, cell + 0.6);
        } else if (dotStyle === 'rounded') {
          drawRoundedRectPath(ctx, mx + cell * 0.06, my + cell * 0.06, cell * 0.88, cell * 0.88, cell * 0.32);
          ctx.fill();
        } else if (dotStyle === 'dots') {
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.43, 0, Math.PI * 2);
          ctx.fill();
        } else if (dotStyle === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(cx, my + cell * 0.05);
          ctx.lineTo(mx + cell * 0.95, cy);
          ctx.lineTo(cx, my + cell * 0.95);
          ctx.lineTo(mx + cell * 0.05, cy);
          ctx.closePath();
          ctx.fill();
        } else if (dotStyle === 'petal') {
          drawLeafPath(ctx, mx + cell * 0.05, my + cell * 0.05, cell * 0.9, cell * 0.9);
          ctx.fill();
        }
      }
    }

    // 3. Draw 3 Styled Corner Finder Eyes (7x7 outer, 5x5 cutout, 3x3 pupil)
    const eyePositions: [number, number][] = [
      [0, 0],
      [0, n - 7],
      [n - 7, 0],
    ];
    for (const [er, ec] of eyePositions) {
      const ex = originX + ec * cell;
      const ey = originY + er * cell;
      const outer = 7 * cell;
      const mid = 5 * cell;
      const inner = 3 * cell;

      const drawEyeShape = (x: number, y: number, sz: number, fill: string) => {
        ctx.fillStyle = fill;
        if (eyeStyle === 'square') {
          ctx.fillRect(x, y, sz, sz);
        } else if (eyeStyle === 'circle') {
          ctx.beginPath();
          ctx.arc(x + sz / 2, y + sz / 2, sz / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (eyeStyle === 'leaf') {
          drawLeafPath(ctx, x, y, sz, sz);
          ctx.fill();
        } else {
          drawRoundedRectPath(ctx, x, y, sz, sz, sz * 0.28);
          ctx.fill();
        }
      };

      drawEyeShape(ex, ey, outer, eyeColor);
      drawEyeShape(ex + cell, ey + cell, mid, bg);
      drawEyeShape(ex + 2 * cell, ey + 2 * cell, inner, eyeColor);
    }

    // 4. Render Center Logo inside Crisp Badge
    if (logoImg) {
      const badgeSize = logoPixelSize + logoPad * 2;
      const bx = qrCenterX - badgeSize / 2;
      const by = qrCenterY - badgeSize / 2;

      ctx.save();
      if (logoShape === 'circle') {
        ctx.beginPath();
        ctx.arc(qrCenterX, qrCenterY, badgeSize / 2, 0, Math.PI * 2);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = frameColor;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(qrCenterX, qrCenterY, logoPixelSize / 2, 0, Math.PI * 2);
        ctx.clip();
      } else {
        drawRoundedRectPath(ctx, bx, by, badgeSize, badgeSize, 26);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = frameColor;
        ctx.stroke();

        drawRoundedRectPath(
          ctx,
          qrCenterX - logoPixelSize / 2,
          qrCenterY - logoPixelSize / 2,
          logoPixelSize,
          logoPixelSize,
          18
        );
        ctx.clip();
      }
      ctx.drawImage(
        logoImg,
        qrCenterX - logoPixelSize / 2,
        qrCenterY - logoPixelSize / 2,
        logoPixelSize,
        logoPixelSize
      );
      ctx.restore();
    }
  }, [
    qrMatrix,
    fg1,
    fg2,
    useGradient,
    eyeColor,
    bg,
    dotStyle,
    eyeStyle,
    frameStyle,
    frameText,
    frameColor,
    frameTextColor,
    logoImg,
    logoSizePct,
    logoShape,
  ]);

  function handleDownloadPng() {
    canvasRef.current?.toBlob((blob) => {
      if (blob) downloadBlob(blob, `nuelz-styled-qr-${activeThemeId}.png`);
    }, 'image/png');
  }

  async function handleCopyPng() {
    if (!canvasRef.current || !navigator.clipboard) return;
    canvasRef.current.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedImg(true);
        setTimeout(() => setCopiedImg(false), 1800);
      } catch {
        handleDownloadPng();
      }
    }, 'image/png');
  }

  async function handleDownloadSvg() {
    const payload = text.trim() || 'https://nuelz-toolz.vercel.app';
    const svg = await QRCode.toString(payload, {
      type: 'svg',
      errorCorrectionLevel: logoImg ? 'H' : ecLevel,
      margin: 4,
      color: { dark: fg1, light: bg },
    });
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `nuelz-styled-qr-${activeThemeId}.svg`);
  }

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left/Top: Live Frosted Glass Preview Stage */}
      <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
        <div className="glass-panel rounded-3xl p-4 sm:p-5 flex flex-col items-center gap-4">
          <div className="w-full flex items-center justify-center rounded-2xl p-3 bg-black/[0.03] dark:bg-white/[0.04]">
            <canvas
              ref={canvasRef}
              className="w-full max-w-[320px] h-auto rounded-2xl shadow-lg"
            />
          </div>

          <div className="w-full grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="btn-primary col-span-2 sm:col-span-1 py-2.5 px-3 rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              PNG HD
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="btn-secondary py-2.5 px-3 rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              SVG
            </button>
            <button
              type="button"
              onClick={handleCopyPng}
              className="btn-secondary py-2.5 px-3 rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
            >
              {copiedImg ? <Check className="w-3.5 h-3.5 text-[var(--sage-ink)]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedImg ? 'Tersalin' : 'Salin'}
            </button>
          </div>
        </div>
      </div>

      {/* Right/Bottom: Glassmorphism Customization Studio */}
      <div className="lg:col-span-7 space-y-4 min-w-0">
        {/* Content URL Input */}
        <div className="glass-panel rounded-2xl p-4 space-y-2">
          <label htmlFor="styled-qr-content" className="text-xs font-semibold block">
            Isi Link, Teks, WhatsApp, atau Wi-Fi QR
          </label>
          <input
            id="styled-qr-content"
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="https://nuelz-toolz.vercel.app"
            className="input-floral w-full"
          />
        </div>

        {/* Section Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'theme', label: 'Tema & Warna', icon: Palette },
            { id: 'style', label: 'Pola & Mata', icon: QrCode },
            { id: 'frame', label: 'Frame & Teks', icon: Frame },
            { id: 'logo', label: 'Logo Tengah', icon: ImagePlus },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as 'theme' | 'style' | 'frame' | 'logo')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                  active ? 'bg-[var(--berry)] text-white shadow-xs' : 'btn-secondary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: Themes & Colors */}
        {activeTab === 'theme' && (
          <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="space-y-2">
              <span className="text-xs font-semibold block">Pilih Tema QR Siap Pakai (8 Tema)</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {QR_THEMES.map((th) => {
                  const active = activeThemeId === th.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => applyTheme(th)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[var(--berry)] bg-[var(--surface-strong)] shadow-xs'
                          : 'border-[var(--glass-stroke)] bg-[var(--surface)] hover:border-[var(--berry)]/50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="w-4 h-4 rounded-full border border-black/15" style={{ background: th.useGradient ? `linear-gradient(135deg, ${th.fg1}, ${th.fg2})` : th.fg1 }} />
                        <span className="w-4 h-4 rounded-full border border-black/15" style={{ backgroundColor: th.bg }} />
                        <span className="w-4 h-4 rounded-full border border-black/15" style={{ backgroundColor: th.frameColor }} />
                      </div>
                      <span className="text-xs font-semibold block truncate">{th.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Floral Swatches + Fine Custom Colors */}
            <div className="pt-3 border-t border-[var(--glass-stroke)] space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Palet Cepat Warna Utama QR</span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useGradient}
                    onChange={(e) => setUseGradient(e.target.checked)}
                    className="accent-[var(--berry)]"
                  />
                  Gradien
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_SWATCHES.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    aria-label={`Pilih warna ${sw}`}
                    onClick={() => {
                      setFg1(sw);
                      setActiveThemeId('custom');
                    }}
                    className={`w-8 h-8 rounded-xl border-2 cursor-pointer transition-transform ${
                      fg1.toUpperCase() === sw ? 'border-[var(--ink)] scale-110' : 'border-white/70'
                    }`}
                    style={{ backgroundColor: sw }}
                  />
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--ink-muted)] block">Warna QR 1</span>
                  <div className="flex items-center gap-1.5 input-floral p-1.5">
                    <input type="color" value={fg1} onChange={(e) => setFg1(e.target.value)} className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent" />
                    <span className="font-mono-code text-[11px]">{fg1.toUpperCase()}</span>
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--ink-muted)] block">Warna QR 2</span>
                  <div className="flex items-center gap-1.5 input-floral p-1.5">
                    <input type="color" value={fg2} onChange={(e) => setFg2(e.target.value)} className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent" />
                    <span className="font-mono-code text-[11px]">{fg2.toUpperCase()}</span>
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--ink-muted)] block">Warna Mata</span>
                  <div className="flex items-center gap-1.5 input-floral p-1.5">
                    <input type="color" value={eyeColor} onChange={(e) => setEyeColor(e.target.value)} className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent" />
                    <span className="font-mono-code text-[11px]">{eyeColor.toUpperCase()}</span>
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--ink-muted)] block">Latar Kartu</span>
                  <div className="flex items-center gap-1.5 input-floral p-1.5">
                    <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent" />
                    <span className="font-mono-code text-[11px]">{bg.toUpperCase()}</span>
                  </div>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Pattern & Eye Styles */}
        {activeTab === 'style' && (
          <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
            <div className="space-y-2">
              <span className="font-semibold block">Gaya Pola Titik (Body Pattern)</span>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {DOT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDotStyle(opt.id)}
                    className={`py-2.5 px-2 rounded-xl font-semibold transition-colors cursor-pointer ${
                      dotStyle === opt.id ? 'bg-[var(--berry)] text-white' : 'btn-secondary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="font-semibold block">Gaya Sudut Mata QR (Finder Eyes)</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {EYE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEyeStyle(opt.id)}
                    className={`py-2.5 px-2 rounded-xl font-semibold transition-colors cursor-pointer ${
                      eyeStyle === opt.id ? 'bg-[var(--berry)] text-white' : 'btn-secondary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="font-semibold block">Koreksi Error (Disarankan High jika memakai logo)</span>
              <div className="flex gap-2">
                {(['M', 'Q', 'H'] as const).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setEcLevel(lv)}
                    className={`px-4 py-2 rounded-xl font-semibold cursor-pointer ${
                      (logoImg ? 'H' : ecLevel) === lv ? 'bg-[var(--berry)] text-white' : 'btn-secondary'
                    }`}
                  >
                    Level {lv} {lv === 'H' ? '(30%)' : lv === 'Q' ? '(25%)' : '(15%)'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: QR Code Frame Styles & Frame Text */}
        {activeTab === 'frame' && (
          <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
            <div className="space-y-2">
              <span className="font-semibold block">QR Code Frame Styles</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {FRAME_OPTIONS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFrameStyle(f.id)}
                    className={`py-2.5 px-3 rounded-xl font-semibold transition-colors cursor-pointer ${
                      frameStyle === f.id ? 'bg-[var(--berry)] text-white' : 'btn-secondary'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {frameStyle !== 'none' && (
              <>
                <div className="space-y-2">
                  <label htmlFor="qr-frame-text" className="font-semibold block">
                    Frame Text (Teks Ajakan Scan)
                  </label>
                  <input
                    id="qr-frame-text"
                    type="text"
                    maxLength={28}
                    value={frameText}
                    onChange={(e) => setFrameText(e.target.value)}
                    placeholder="SCAN ME"
                    className="input-floral w-full font-semibold"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {FRAME_TEXT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setFrameText(preset)}
                        className="btn-secondary px-2.5 py-1 rounded-lg text-[11px]"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-semibold block">Warna Bingkai</span>
                    <div className="flex items-center gap-2 input-floral p-1.5">
                      <input type="color" value={frameColor} onChange={(e) => setFrameColor(e.target.value)} className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent" />
                      <span className="font-mono-code text-xs">{frameColor.toUpperCase()}</span>
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold block">Warna Teks Frame</span>
                    <div className="flex items-center gap-2 input-floral p-1.5">
                      <input type="color" value={frameTextColor} onChange={(e) => setFrameTextColor(e.target.value)} className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent" />
                      <span className="font-mono-code text-xs">{frameTextColor.toUpperCase()}</span>
                    </div>
                  </label>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: Center Logo Upload & Built-in Floral Icons */}
        {activeTab === 'logo' && (
          <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <label className="btn-primary px-4 py-2.5 rounded-xl inline-flex items-center gap-2 cursor-pointer">
                <ImagePlus className="w-4 h-4" />
                Upload Logo Sendiri (PNG/JPG/SVG)
                <input type="file" accept="image/*" onChange={handleUploadLogo} className="sr-only" />
              </label>

              {logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setLogoDataUrl('')}
                  className="btn-secondary px-3 py-2.5 rounded-xl text-[var(--terracotta)] inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Logo
                </button>
              )}
            </div>

            <div className="space-y-2">
              <span className="font-semibold block flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--tulip)]" />
                Atau Pilih Ikon Bunga &amp; Simbol Instan
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {BUILTIN_LOGOS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectBuiltinLogo(item.svg)}
                    className="btn-secondary p-2.5 rounded-xl flex flex-col items-center gap-1.5"
                  >
                    <img
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.svg)}`}
                      alt={item.label}
                      className="w-7 h-7"
                    />
                    <span className="text-[11px] font-semibold">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {logoDataUrl && (
              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--glass-stroke)]">
                <label className="space-y-1">
                  <span className="font-semibold block">Ukuran Logo ({logoSizePct}%)</span>
                  <input
                    type="range"
                    min={14}
                    max={26}
                    value={logoSizePct}
                    onChange={(e) => setLogoSizePct(Number(e.target.value))}
                    className="w-full accent-[var(--berry)]"
                  />
                </label>
                <div className="space-y-1">
                  <span className="font-semibold block">Bentuk Bingkai Logo</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setLogoShape('circle')}
                      className={`flex-1 py-1.5 rounded-xl font-semibold cursor-pointer ${
                        logoShape === 'circle' ? 'bg-[var(--berry)] text-white' : 'btn-secondary'
                      }`}
                    >
                      Lingkaran
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogoShape('rounded')}
                      className={`flex-1 py-1.5 rounded-xl font-semibold cursor-pointer ${
                        logoShape === 'rounded' ? 'bg-[var(--berry)] text-white' : 'btn-secondary'
                      }`}
                    >
                      Kotak Halus
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
