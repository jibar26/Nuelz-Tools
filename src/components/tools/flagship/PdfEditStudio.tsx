import { useEffect, useRef, useState } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  MousePointer2,
  Type,
  Edit3,
  Highlighter,
  PenTool,
  Square,
  Circle,
  Eraser,
  Image as ImageIcon,
  Download,
  Undo2,
  Redo2,
  Trash2,
  Copy,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  FilePlus2,
  Signature,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Maximize,
} from 'lucide-react';
import { pdfjsLib, hexToRgbUnit } from '../../../lib/pdfWorker';
import { downloadBlob } from '../../../lib/security';
import { FileDropzone } from '../../common/FileDropzone';
import { useFileTransfer } from '../../../lib/FileTransferContext';

type EditorTool =
  | 'select'
  | 'edit-text'
  | 'add-text'
  | 'highlight'
  | 'whiteout'
  | 'draw'
  | 'rect'
  | 'ellipse';

type FontFamilyKey = 'Helvetica' | 'TimesRoman' | 'Courier';

interface DetectedTextLine {
  id: string;
  str: string;
  x: number; // normalized 0..1
  y: number; // normalized top-down 0..1
  w: number;
  h: number;
  baselineRatio: number; // baseline Y normalized 0..1 from top
  fontSizePt: number;
  bold: boolean;
  italic: boolean;
  fontFamily: FontFamilyKey;
}

interface PdfAnnotation {
  id: string;
  pageIndex: number;
  kind: 'text' | 'replace-text' | 'highlight' | 'whiteout' | 'rect' | 'ellipse' | 'draw' | 'image';
  x: number; // normalized 0..1
  y: number; // normalized 0..1 top-down
  w: number;
  h: number;
  text?: string;
  fontSizePt?: number;
  fontFamily?: FontFamilyKey;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  bgColor?: string;
  opacity?: number;
  strokeWidth?: number;
  points?: { x: number; y: number }[];
  imageDataUrl?: string;
}

/**
 * Preserve WinAnsi characters supported by PDF StandardFonts (including em-dash —, en-dash –,
 * bullets •, curly quotes “”‘’, €, ™, °) while replacing truly unsupported glyphs cleanly.
 */
export function toWinAnsiSafe(input: string): string {
  const map: Record<string, string> = {
    '\u2014': '\u2014', // em-dash (WinAnsi 0x97)
    '\u2013': '\u2013', // en-dash (WinAnsi 0x96)
    '\u2022': '\u2022', // bullet (WinAnsi 0x95)
    '\u2018': '\u2018',
    '\u2019': '\u2019',
    '\u201C': '\u201C',
    '\u201D': '\u201D',
    '\u2026': '\u2026',
    '\u20AC': '\u20AC',
    '\u2122': '\u2122',
    '\u00A0': ' ',
  };
  let out = '';
  for (const ch of input) {
    if (ch === '\n' || ch === '\r') {
      out += '\n';
    } else if (map[ch]) {
      out += map[ch];
    } else {
      const code = ch.charCodeAt(0);
      if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
        out += ch;
      } else {
        out += '-';
      }
    }
  }
  return out;
}

function rgbToHexStr(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** Sample background color around a detected PDF text line on the rendered canvas */
function sampleCanvasBgHex(canvas: HTMLCanvasElement | null, xNorm: number, yNorm: number): string {
  if (!canvas) return '#FFFFFF';
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '#FFFFFF';
  const px = Math.max(1, Math.min(canvas.width - 2, Math.floor(xNorm * canvas.width) - 2));
  const py = Math.max(1, Math.min(canvas.height - 2, Math.floor(yNorm * canvas.height) + 2));
  try {
    const d = ctx.getImageData(px, py, 1, 1).data;
    // If pixel is very dark (probably landed on ink), default to crisp white
    if (d[0] + d[1] + d[2] < 240) return '#FFFFFF';
    return rgbToHexStr(d[0], d[1], d[2]);
  } catch {
    return '#FFFFFF';
  }
}

export function PdfEditStudio() {
  const { consumePendingFile } = useFileTransfer();
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('dokumen-edit.pdf');
  const [numPages, setNumPages] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(1.0);
  const [basePagePt, setBasePagePt] = useState({ width: 595, height: 842 });
  const [pageThumbs, setPageThumbs] = useState<string[]>([]);

  // Active tool & style defaults
  const [activeTool, setActiveTool] = useState<EditorTool>('edit-text');
  const [textColor, setTextColor] = useState('#1E161B');
  const [bgMaskColor, setBgMaskColor] = useState('#FFFFFF');
  const [fontSizePt, setFontSizePt] = useState(11);
  const [fontFamily, setFontFamily] = useState<FontFamilyKey>('Helvetica');
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [opacity, setOpacity] = useState(1);

  // Undo / Redo annotation history
  const [history, setHistory] = useState<PdfAnnotation[][]>([[]]);
  const [histIdx, setHistIdx] = useState(0);
  const annotations = history[histIdx] || [];

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [detectedLines, setDetectedLines] = useState<DetectedTextLine[]>([]);
  const [pageSizePx, setPageSizePx] = useState({ width: 595, height: 842 });
  const [statusMsg, setStatusMsg] = useState('');
  const [exporting, setExporting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportWrapRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const [drawingId, setDrawingId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    mode: 'move' | 'resize';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  // Signature modal/panel (Draw OR Typed signature!)
  const [showSigPad, setShowSigPad] = useState(false);
  const [sigTab, setSigTab] = useState<'draw' | 'type'>('draw');
  const [typedSig, setTypedSig] = useState('Nuelz');
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const [sigDrawing, setSigDrawing] = useState(false);

  function commitAnnotations(updater: (prev: PdfAnnotation[]) => PdfAnnotation[]) {
    setHistory((prevHist) => {
      const curr = prevHist[histIdx] || [];
      const next = updater(curr);
      const sliced = prevHist.slice(0, histIdx + 1);
      return [...sliced.slice(-39), next];
    });
    setHistIdx((i) => Math.min(i + 1, 39));
  }

  function updateCurrentSilent(updater: (prev: PdfAnnotation[]) => PdfAnnotation[]) {
    setHistory((prevHist) => {
      const copy = [...prevHist];
      copy[histIdx] = updater(copy[histIdx] || []);
      return copy;
    });
  }

  const canUndo = histIdx > 0;
  const canRedo = histIdx < history.length - 1;

  useEffect(() => {
    const f = consumePendingFile();
    if (f && f.name.toLowerCase().endsWith('.pdf')) {
      loadPdfFile(f);
    }
  }, []);

  function fitToWidth(pageW: number = basePagePt.width) {
    const wrapW = viewportWrapRef.current?.clientWidth || Math.min(window.innerWidth - 36, 780);
    const ideal = Math.max(0.45, Math.min(1.35, (wrapW - 28) / Math.max(200, pageW)));
    setZoom(Number(ideal.toFixed(2)));
  }

  async function loadPdfFile(file: File) {
    setStatusMsg('Memuat dokumen PDF...');
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const doc = await pdfjsLib.getDocument({ data: buf.slice() }).promise;
      const p1 = await doc.getPage(1);
      const vp1 = p1.getViewport({ scale: 1 });

      setPdfBytes(buf);
      setFileName(file.name);
      setNumPages(doc.numPages);
      setPageIndex(0);
      setBasePagePt({ width: vp1.width, height: vp1.height });
      setHistory([[]]);
      setHistIdx(0);
      setSelectedId(null);
      setEditingTextId(null);
      setStatusMsg('');

      // Fit page cleanly on mobile or desktop immediately
      setTimeout(() => fitToWidth(vp1.width), 30);

      // Build lightweight thumbnails for left rail (up to 20 pages)
      const thumbs: string[] = [];
      const maxThumbs = Math.min(doc.numPages, 20);
      for (let i = 1; i <= maxThumbs; i++) {
        const pg = await doc.getPage(i);
        const tvp = pg.getViewport({ scale: 0.22 });
        const tc = document.createElement('canvas');
        tc.width = tvp.width;
        tc.height = tvp.height;
        await pg.render({ canvasContext: tc.getContext('2d')!, viewport: tvp }).promise;
        thumbs.push(tc.toDataURL('image/jpeg', 0.65));
      }
      setPageThumbs(thumbs);
    } catch {
      setStatusMsg('Gagal membaca file PDF. Pastikan file valid dan tidak terkunci password.');
    }
  }

  async function createSamplePdf() {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);

    page.drawRectangle({ x: 40, y: 740, width: 515, height: 64, color: rgb(0.98, 0.94, 0.96) });
    page.drawText('SURAT PERJANJIAN — CONTOH DOKUMEN NUELZ TOOLZ', {
      x: 56,
      y: 772,
      size: 15,
      font: fontBold,
      color: rgb(0.635, 0.239, 0.392),
    });
    page.drawText('Tanggal: 1 Januari 2027 — Klik baris teks mana saja untuk mengedit secara presisi.', {
      x: 56,
      y: 750,
      size: 10.5,
      font: fontReg,
      color: rgb(0.35, 0.25, 0.3),
    });

    const lines = [
      'Kepada Yth. Ibu / Bapak Pengguna Nuelz Toolz,',
      '',
      'Editor PDF Pro ini menyatukan fragmen per baris agar tata letak tetap rapi:',
      '• Klik mode "Ubah Teks" lalu klik baris teks mana saja untuk mengubah isinya.',
      '• Gunakan tombol Bold, Italic, Warna, dan Ukuran untuk mencocokkan gaya dokumen.',
      '• Tambahkan Tanda Tangan (gambar atau ketik), Highlight, Whiteout, atau Gambar.',
      '',
      'Nama Penerima : Intan Nuraina Maulida',
      'Nomor Dokumen : NTZ/2027/PRO-01',
      'Privasi       : 100% lokal di browser — file tidak pernah disimpan di server.',
    ];
    lines.forEach((line, idx) => {
      if (line) {
        page.drawText(line, {
          x: 56,
          y: 690 - idx * 24,
          size: 11.5,
          font: fontReg,
          color: rgb(0.14, 0.09, 0.12),
        });
      }
    });

    const saved = await doc.save();
    await loadPdfFile(
      new File([saved.buffer as ArrayBuffer], 'contoh-edit-pro-nuelz.pdf', { type: 'application/pdf' })
    );
  }

  // Render active page cleanly + build column-safe merged text lines
  useEffect(() => {
    if (!pdfBytes || !canvasRef.current) return;
    let cancelled = false;

    (async () => {
      const pdf = await pdfjsLib.getDocument({ data: pdfBytes.slice() }).promise;
      if (cancelled) return;
      const page = await pdf.getPage(pageIndex + 1);
      if (cancelled) return;

      const baseVp = page.getViewport({ scale: 1 });
      setBasePagePt({ width: baseVp.width, height: baseVp.height });
      const viewport = page.getViewport({ scale: zoom });

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      setPageSizePx({ width: viewport.width, height: viewport.height });

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      await page.render({ canvasContext: ctx, viewport }).promise;
      if (cancelled) return;

      // Extract raw fragments and intelligently merge into horizontal lines WITHOUT merging separate columns
      const content = await page.getTextContent();
      interface RawItem {
        str: string;
        xPt: number;
        endXPt: number;
        baselinePt: number;
        fontPt: number;
        bold: boolean;
        italic: boolean;
        family: FontFamilyKey;
      }

      const rawItems: RawItem[] = [];
      for (const raw of content.items) {
        if (!('str' in raw) || !raw.str.trim()) continue;
        const tx = pdfjsLib.Util.transform(baseVp.transform, raw.transform);
        const fontPt = Math.max(7, Math.min(54, Math.hypot(tx[2], tx[3]) || Math.abs(raw.height) || 11));
        const xPt = tx[4];
        const baselinePt = tx[5]; // top-down distance to baseline
        const wPt = Math.max(raw.width || fontPt * raw.str.length * 0.52, fontPt * 0.4);
        const fn = (raw.fontName || '').toLowerCase();
        const styleEntry = content.styles?.[raw.fontName];
        const famHint = ((styleEntry?.fontFamily || '') + ' ' + fn).toLowerCase();
        const bold = /bold|black|heavy|semibold|demi|700|800/.test(famHint);
        const italic = /italic|oblique/.test(famHint);
        const family: FontFamilyKey = /times|serif|georgia|garamond/.test(famHint)
          ? 'TimesRoman'
          : /courier|mono|consolas/.test(famHint)
          ? 'Courier'
          : 'Helvetica';

        rawItems.push({
          str: raw.str,
          xPt,
          endXPt: xPt + wPt,
          baselinePt,
          fontPt,
          bold,
          italic,
          family,
        });
      }

      // Sort top-to-bottom then left-to-right
      rawItems.sort((a, b) =>
        Math.abs(a.baselinePt - b.baselinePt) < Math.min(a.fontPt, b.fontPt) * 0.35
          ? a.xPt - b.xPt
          : a.baselinePt - b.baselinePt
      );

      // Merge contiguous fragments on same baseline with small gap (respects multi-column CVs!)
      const merged: RawItem[] = [];
      for (const item of rawItems) {
        const last = merged[merged.length - 1];
        const sameLine =
          last &&
          Math.abs(last.baselinePt - item.baselinePt) <= Math.min(last.fontPt, item.fontPt) * 0.32 &&
          Math.abs(last.fontPt - item.fontPt) <= 2.5;
        const gap = last ? item.xPt - last.endXPt : Infinity;
        if (sameLine && gap >= -item.fontPt * 0.5 && gap <= item.fontPt * 1.15) {
          const needsSpace = gap > item.fontPt * 0.16 && !last.str.endsWith(' ') && !item.str.startsWith(' ');
          last.str += (needsSpace ? ' ' : '') + item.str;
          last.endXPt = Math.max(last.endXPt, item.endXPt);
          last.bold = last.bold || item.bold;
          last.italic = last.italic || item.italic;
        } else {
          merged.push({ ...item });
        }
      }

      const lines: DetectedTextLine[] = merged.map((m, idx) => {
        const topPt = Math.max(0, m.baselinePt - m.fontPt * 0.88);
        const hPt = m.fontPt * 1.16;
        const wPt = Math.max(16, m.endXPt - m.xPt);
        return {
          id: `line-${pageIndex}-${idx}`,
          str: m.str,
          x: Math.max(0, m.xPt / baseVp.width),
          y: Math.max(0, topPt / baseVp.height),
          w: Math.min(1 - m.xPt / baseVp.width, wPt / baseVp.width),
          h: Math.min(1, hPt / baseVp.height),
          baselineRatio: m.baselinePt / baseVp.height,
          fontSizePt: Number(m.fontPt.toFixed(1)),
          bold: m.bold,
          italic: m.italic,
          fontFamily: m.family,
        };
      });

      if (!cancelled) setDetectedLines(lines);
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfBytes, pageIndex, zoom]);

  function getNormCoords(e: React.PointerEvent<Element>) {
    const rect = overlayRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  }

  function handleOverlayPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.target !== overlayRef.current) return;
    const { x, y } = getNormCoords(e);
    setEditingTextId(null);

    if (activeTool === 'add-text') {
      const id = crypto.randomUUID();
      const item: PdfAnnotation = {
        id,
        pageIndex,
        kind: 'text',
        x,
        y,
        w: 0.34,
        h: (fontSizePt * 1.3) / basePagePt.height,
        text: 'Teks baru',
        fontSizePt,
        fontFamily,
        bold: isBold,
        italic: isItalic,
        align: 'left',
        color: textColor,
        bgColor: 'transparent',
        opacity: 1,
      };
      commitAnnotations((prev) => [...prev, item]);
      setSelectedId(id);
      setEditingTextId(id);
      setActiveTool('select');
    } else if (
      activeTool === 'highlight' ||
      activeTool === 'whiteout' ||
      activeTool === 'rect' ||
      activeTool === 'ellipse'
    ) {
      const id = crypto.randomUUID();
      const item: PdfAnnotation = {
        id,
        pageIndex,
        kind: activeTool,
        x,
        y,
        w: 0.01,
        h: 0.01,
        color:
          activeTool === 'highlight'
            ? '#EDCE62'
            : activeTool === 'whiteout'
            ? bgMaskColor
            : textColor,
        opacity: activeTool === 'highlight' ? 0.42 : opacity,
        strokeWidth: 1.8,
      };
      commitAnnotations((prev) => [...prev, item]);
      setSelectedId(id);
      setDrawingId(id);
    } else if (activeTool === 'draw') {
      const id = crypto.randomUUID();
      const item: PdfAnnotation = {
        id,
        pageIndex,
        kind: 'draw',
        x,
        y,
        w: 0,
        h: 0,
        color: textColor,
        opacity,
        strokeWidth: 2,
        points: [{ x, y }],
      };
      commitAnnotations((prev) => [...prev, item]);
      setSelectedId(id);
      setDrawingId(id);
    } else {
      setSelectedId(null);
    }
  }

  function handleOverlayPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (drawingId) {
      const pt = getNormCoords(e);
      updateCurrentSilent((prev) =>
        prev.map((a) => {
          if (a.id !== drawingId) return a;
          if (a.kind === 'draw') return { ...a, points: [...(a.points || []), pt] };
          return {
            ...a,
            w: Math.max(0.01, pt.x - a.x),
            h: Math.max(0.008, pt.y - a.y),
          };
        })
      );
    } else if (dragState) {
      const pt = getNormCoords(e);
      const dx = pt.x - dragState.startX;
      const dy = pt.y - dragState.startY;
      updateCurrentSilent((prev) =>
        prev.map((a) => {
          if (a.id !== dragState.id) return a;
          if (dragState.mode === 'move') {
            return {
              ...a,
              x: Math.max(0, Math.min(0.96, dragState.origX + dx)),
              y: Math.max(0, Math.min(0.96, dragState.origY + dy)),
            };
          }
          return {
            ...a,
            w: Math.max(0.04, Math.min(1 - a.x, dragState.origW + dx)),
            h: Math.max(0.014, Math.min(1 - a.y, dragState.origH + dy)),
          };
        })
      );
    }
  }

  function handleOverlayPointerUp() {
    setDrawingId(null);
    setDragState(null);
  }

  function handleClickExistingLine(line: DetectedTextLine) {
    // Check if an edited replacement already exists at this exact position
    const existing = annotations.find(
      (a) =>
        a.pageIndex === pageIndex &&
        a.kind === 'replace-text' &&
        Math.abs(a.x - line.x) < 0.01 &&
        Math.abs(a.y - line.y) < 0.01
    );
    if (existing) {
      setSelectedId(existing.id);
      setEditingTextId(existing.id);
      return;
    }

    const sampledBg = sampleCanvasBgHex(canvasRef.current, line.x, line.y);
    const id = crypto.randomUUID();
    const item: PdfAnnotation = {
      id,
      pageIndex,
      kind: 'replace-text',
      x: line.x,
      y: line.y,
      w: Math.max(line.w + 0.015, 0.08),
      h: line.h,
      text: line.str,
      fontSizePt: line.fontSizePt,
      fontFamily: line.fontFamily,
      bold: line.bold,
      italic: line.italic,
      align: 'left',
      color: textColor,
      bgColor: sampledBg,
      opacity: 1,
    };
    commitAnnotations((prev) => [...prev, item]);
    setSelectedId(id);
    setEditingTextId(id);
  }

  function updateSelected(patch: Partial<PdfAnnotation>) {
    if (!selectedId) return;
    commitAnnotations((prev) => prev.map((a) => (a.id === selectedId ? { ...a, ...patch } : a)));
  }

  function duplicateSelected() {
    const sel = annotations.find((a) => a.id === selectedId);
    if (!sel) return;
    const id = crypto.randomUUID();
    commitAnnotations((prev) => [
      ...prev,
      { ...sel, id, x: Math.min(0.9, sel.x + 0.02), y: Math.min(0.9, sel.y + 0.02) },
    ]);
    setSelectedId(id);
  }

  function handleInsertImage(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const id = crypto.randomUUID();
      commitAnnotations((prev) => [
        ...prev,
        {
          id,
          pageIndex,
          kind: 'image',
          x: 0.16,
          y: 0.16,
          w: 0.28,
          h: 0.12,
          imageDataUrl: String(reader.result),
          opacity: 1,
        },
      ]);
      setSelectedId(id);
      setActiveTool('select');
    };
    reader.readAsDataURL(file);
  }

  function saveSignatureToPdf() {
    let dataUrl = '';
    if (sigTab === 'draw') {
      const c = sigCanvasRef.current;
      if (!c) return;
      dataUrl = c.toDataURL('image/png');
    } else {
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 140;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#1E161B';
      ctx.font = 'italic 600 64px "Cormorant Garamond", Georgia, cursive';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(typedSig.trim() || 'Signature', 240, 74);
      dataUrl = c.toDataURL('image/png');
    }
    const id = crypto.randomUUID();
    commitAnnotations((prev) => [
      ...prev,
      {
        id,
        pageIndex,
        kind: 'image',
        x: 0.56,
        y: 0.74,
        w: 0.28,
        h: 0.09,
        imageDataUrl: dataUrl,
        opacity: 1,
      },
    ]);
    setSelectedId(id);
    setActiveTool('select');
    setShowSigPad(false);
  }

  async function handleExportPdf() {
    if (!pdfBytes) return;
    setExporting(true);
    setStatusMsg('Menyusun dokumen PDF presisi tinggi di browser...');
    try {
      const pdfDoc = await PDFDocument.load(pdfBytes);
      const fontPool = {
        Helvetica: {
          n: await pdfDoc.embedFont(StandardFonts.Helvetica),
          b: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
          i: await pdfDoc.embedFont(StandardFonts.HelveticaOblique),
          bi: await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique),
        },
        TimesRoman: {
          n: await pdfDoc.embedFont(StandardFonts.TimesRoman),
          b: await pdfDoc.embedFont(StandardFonts.TimesRomanBold),
          i: await pdfDoc.embedFont(StandardFonts.TimesRomanItalic),
          bi: await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic),
        },
        Courier: {
          n: await pdfDoc.embedFont(StandardFonts.Courier),
          b: await pdfDoc.embedFont(StandardFonts.CourierBold),
          i: await pdfDoc.embedFont(StandardFonts.CourierOblique),
          bi: await pdfDoc.embedFont(StandardFonts.CourierBoldOblique),
        },
      };

      const pages = pdfDoc.getPages();

      for (const ann of annotations) {
        const page = pages[ann.pageIndex];
        if (!page) continue;
        const { width, height } = page.getSize();
        const x = ann.x * width;
        const yTop = ann.y * height;
        const w = ann.w * width;
        const h = ann.h * height;
        const yBottom = height - yTop - h;
        const op = ann.opacity ?? 1;

        if (ann.kind === 'whiteout') {
          const c = hexToRgbUnit(ann.color || '#FFFFFF');
          page.drawRectangle({ x, y: yBottom, width: w, height: h, color: rgb(c.r, c.g, c.b), opacity: op });
        } else if (ann.kind === 'highlight') {
          const c = hexToRgbUnit(ann.color || '#EDCE62');
          page.drawRectangle({ x, y: yBottom, width: w, height: h, color: rgb(c.r, c.g, c.b), opacity: op });
        } else if (ann.kind === 'rect') {
          const c = hexToRgbUnit(ann.color || '#A23D64');
          page.drawRectangle({
            x,
            y: yBottom,
            width: w,
            height: h,
            borderColor: rgb(c.r, c.g, c.b),
            borderWidth: ann.strokeWidth || 1.8,
            opacity: op,
          });
        } else if (ann.kind === 'ellipse') {
          const c = hexToRgbUnit(ann.color || '#A23D64');
          page.drawEllipse({
            x: x + w / 2,
            y: yBottom + h / 2,
            xScale: w / 2,
            yScale: h / 2,
            borderColor: rgb(c.r, c.g, c.b),
            borderWidth: ann.strokeWidth || 1.8,
            opacity: op,
          });
        } else if (ann.kind === 'replace-text' || ann.kind === 'text') {
          // Tight non-overlapping background cover matching sampled paper/banner color
          if (ann.kind === 'replace-text' || (ann.bgColor && ann.bgColor !== 'transparent')) {
            const bg = hexToRgbUnit(ann.bgColor || '#FFFFFF');
            page.drawRectangle({
              x: x - 0.5,
              y: yBottom,
              width: w + 1,
              height: h,
              color: rgb(bg.r, bg.g, bg.b),
            });
          }

          const tc = hexToRgbUnit(ann.color || '#1E161B');
          const size = ann.fontSizePt || 11;
          const fam = fontPool[ann.fontFamily || 'Helvetica'];
          const styleKey = ann.bold && ann.italic ? 'bi' : ann.bold ? 'b' : ann.italic ? 'i' : 'n';
          const font = fam[styleKey];
          const safeText = toWinAnsiSafe(ann.text || '');
          const lines = safeText.split('\n');

          lines.forEach((line, i) => {
            if (!line) return;
            const lineWidth = font.widthOfTextAtSize(line, size);
            let drawX = x;
            if (ann.align === 'center') drawX = x + Math.max(0, (w - lineWidth) / 2);
            else if (ann.align === 'right') drawX = x + Math.max(0, w - lineWidth);

            // Baseline sits precisely 0.86 * fontSize below top edge — matching PDF.js layout
            const baselineY = height - yTop - size * 0.86 - i * (size * 1.18);
            page.drawText(line, {
              x: drawX,
              y: baselineY,
              size,
              font,
              color: rgb(tc.r, tc.g, tc.b),
              opacity: op,
            });
          });
        } else if (ann.kind === 'draw' && ann.points && ann.points.length > 1) {
          const c = hexToRgbUnit(ann.color || '#A23D64');
          for (let i = 1; i < ann.points.length; i++) {
            const p0 = ann.points[i - 1];
            const p1 = ann.points[i];
            page.drawLine({
              start: { x: p0.x * width, y: height - p0.y * height },
              end: { x: p1.x * width, y: height - p1.y * height },
              thickness: ann.strokeWidth || 2,
              color: rgb(c.r, c.g, c.b),
              opacity: op,
            });
          }
        } else if (ann.kind === 'image' && ann.imageDataUrl) {
          const isPng = ann.imageDataUrl.startsWith('data:image/png');
          const img = isPng
            ? await pdfDoc.embedPng(ann.imageDataUrl)
            : await pdfDoc.embedJpg(ann.imageDataUrl);
          page.drawImage(img, { x, y: yBottom, width: w, height: h, opacity: op });
        }
      }

      const outBytes = await pdfDoc.save();
      downloadBlob(
        new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
        fileName.replace(/\.pdf$/i, '') + '-edited.pdf'
      );
      setStatusMsg('PDF hasil edit Pro berhasil diunduh dengan tata letak presisi!');
    } catch (err) {
      setStatusMsg(`Gagal mengekspor PDF: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setExporting(false);
    }
  }

  const pageAnnotations = annotations.filter((a) => a.pageIndex === pageIndex);
  const selectedAnn = annotations.find((a) => a.id === selectedId) || null;

  if (!pdfBytes) {
    return (
      <div className="space-y-5">
        <FileDropzone
          accept="application/pdf,.pdf"
          label="Tarik file PDF ke sini untuk Edit PDF Pro (Ubah Teks, Tambah Teks, Tanda Tangan)"
          hint="Deteksi baris teks cerdas (aman untuk CV 2 kolom), auto-sample warna latar, Bold/Italic, Undo/Redo, 100% lokal."
          onFiles={(files) => files[0] && loadPdfFile(files[0])}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[var(--canvas-alt)] border border-[var(--glass-border)]">
          <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
            Ingin mencoba langsung? Buat dokumen PDF contoh interaktif dalam 1 klik.
          </p>
          <button
            type="button"
            onClick={createSamplePdf}
            className="btn-secondary px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
          >
            <FilePlus2 className="w-4 h-4 text-[var(--berry)]" aria-hidden="true" />
            Buka PDF Contoh
          </button>
        </div>
        {statusMsg && <p className="text-xs text-[var(--terracotta)]">{statusMsg}</p>}
      </div>
    );
  }

  const toolButtons: { id: EditorTool; label: string; icon: typeof Type }[] = [
    { id: 'edit-text', label: 'Ubah Teks', icon: Edit3 },
    { id: 'select', label: 'Pilih / Geser', icon: MousePointer2 },
    { id: 'add-text', label: 'Tambah Teks', icon: Type },
    { id: 'highlight', label: 'Highlight', icon: Highlighter },
    { id: 'whiteout', label: 'Whiteout', icon: Eraser },
    { id: 'draw', label: 'Coret', icon: PenTool },
    { id: 'rect', label: 'Kotak', icon: Square },
    { id: 'ellipse', label: 'Lingkaran', icon: Circle },
  ];

  return (
    <div className="space-y-3.5">
      {/* Pro Primary Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-[var(--canvas-alt)] border border-[var(--glass-border)]">
        <div className="flex flex-wrap items-center gap-1.5">
          {toolButtons.map((t) => {
            const Icon = t.icon;
            const active = activeTool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTool(t.id);
                  if (t.id !== 'select') setEditingTextId(null);
                }}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active ? 'bg-[var(--berry)] text-white shadow-xs' : 'btn-secondary'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowSigPad((v) => !v)}
            className="btn-secondary px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Signature className="w-3.5 h-3.5 text-[var(--tulip)]" />
            Tanda Tangan
          </button>

          <label className="btn-secondary px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <ImageIcon className="w-3.5 h-3.5 text-[var(--terracotta)]" />
            Gambar
            <input
              type="file"
              accept="image/png,image/jpeg"
              className="sr-only"
              onChange={(e) => {
                handleInsertImage(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={() => {
              setHistIdx((i) => Math.max(0, i - 1));
              setSelectedId(null);
            }}
            aria-label="Undo"
            title="Undo"
            className="btn-secondary p-2 rounded-xl disabled:opacity-40"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={() => {
              setHistIdx((i) => Math.min(history.length - 1, i + 1));
              setSelectedId(null);
            }}
            aria-label="Redo"
            title="Redo"
            className="btn-secondary p-2 rounded-xl disabled:opacity-40"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setPdfBytes(null);
              setHistory([[]]);
              setHistIdx(0);
              setPageThumbs([]);
            }}
            className="btn-secondary px-3 py-1.5 rounded-xl text-xs"
          >
            Ganti PDF
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPdf}
            className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Menyimpan...' : 'Unduh PDF'}
          </button>
        </div>
      </div>

      {/* Pro Formatting Inspector & Page Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-[var(--surface-solid)] border border-[var(--glass-border)] text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Font"
            value={selectedAnn?.fontFamily || fontFamily}
            onChange={(e) => {
              const v = e.target.value as FontFamilyKey;
              setFontFamily(v);
              updateSelected({ fontFamily: v });
            }}
            className="input-floral py-1 px-2 text-xs"
          >
            <option value="Helvetica">Sans (Helvetica)</option>
            <option value="TimesRoman">Serif (Times)</option>
            <option value="Courier">Mono (Courier)</option>
          </select>

          <input
            aria-label="Ukuran font"
            type="number"
            min={6}
            max={72}
            step={0.5}
            value={selectedAnn?.fontSizePt ?? fontSizePt}
            onChange={(e) => {
              const v = Number(e.target.value) || 11;
              setFontSizePt(v);
              updateSelected({ fontSizePt: v });
            }}
            className="input-floral w-16 py-1 px-2 text-xs font-mono-code"
          />

          <button
            type="button"
            aria-label="Bold"
            onClick={() => {
              const next = !(selectedAnn?.bold ?? isBold);
              setIsBold(next);
              updateSelected({ bold: next });
            }}
            className={`p-1.5 rounded-lg border cursor-pointer ${
              (selectedAnn?.bold ?? isBold)
                ? 'bg-[var(--berry)] text-white border-[var(--berry)]'
                : 'btn-secondary'
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-label="Italic"
            onClick={() => {
              const next = !(selectedAnn?.italic ?? isItalic);
              setIsItalic(next);
              updateSelected({ italic: next });
            }}
            className={`p-1.5 rounded-lg border cursor-pointer ${
              (selectedAnn?.italic ?? isItalic)
                ? 'bg-[var(--berry)] text-white border-[var(--berry)]'
                : 'btn-secondary'
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>

          {selectedAnn && (selectedAnn.kind === 'text' || selectedAnn.kind === 'replace-text') && (
            <div className="inline-flex rounded-lg border border-[var(--glass-border)] overflow-hidden">
              {(['left', 'center', 'right'] as const).map((al) => {
                const Icon = al === 'left' ? AlignLeft : al === 'center' ? AlignCenter : AlignRight;
                return (
                  <button
                    key={al}
                    type="button"
                    aria-label={`Rata ${al}`}
                    onClick={() => updateSelected({ align: al })}
                    className={`p-1.5 cursor-pointer ${
                      (selectedAnn.align || 'left') === al ? 'bg-[var(--berry)] text-white' : 'bg-transparent'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          )}

          <label className="flex items-center gap-1" title="Warna teks / garis">
            <span className="text-[var(--ink-muted)]">Teks</span>
            <input
              type="color"
              value={selectedAnn?.color || textColor}
              onChange={(e) => {
                setTextColor(e.target.value);
                updateSelected({ color: e.target.value });
              }}
              className="w-7 h-7 rounded cursor-pointer border border-[var(--glass-border)]"
            />
          </label>

          <label className="flex items-center gap-1" title="Warna latar penutup teks lama">
            <span className="text-[var(--ink-muted)]">Latar</span>
            <input
              type="color"
              value={
                selectedAnn?.bgColor && selectedAnn.bgColor !== 'transparent'
                  ? selectedAnn.bgColor
                  : bgMaskColor
              }
              onChange={(e) => {
                setBgMaskColor(e.target.value);
                updateSelected({ bgColor: e.target.value });
              }}
              className="w-7 h-7 rounded cursor-pointer border border-[var(--glass-border)]"
            />
          </label>

          {selectedAnn && (
            <div className="flex items-center gap-1.5 pl-1 border-l border-[var(--glass-border)]">
              <button
                type="button"
                onClick={duplicateSelected}
                title="Duplikat elemen"
                className="btn-secondary p-1.5 rounded-lg"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  commitAnnotations((prev) => prev.filter((a) => a.id !== selectedId));
                  setSelectedId(null);
                  setEditingTextId(null);
                }}
                title="Hapus elemen"
                className="px-2.5 py-1.5 rounded-lg bg-[var(--terracotta)]/15 text-[var(--terracotta)] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={pageIndex === 0}
            onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
            aria-label="Halaman sebelumnya"
            className="btn-secondary p-1.5 rounded-lg disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-semibold px-1">
            {pageIndex + 1}/{numPages}
          </span>
          <button
            type="button"
            disabled={pageIndex >= numPages - 1}
            onClick={() => setPageIndex((p) => Math.min(numPages - 1, p + 1))}
            aria-label="Halaman berikutnya"
            className="btn-secondary p-1.5 rounded-lg disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, +(z - 0.15).toFixed(2)))}
            aria-label="Perkecil"
            className="btn-secondary p-1.5 rounded-lg"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="w-10 text-center font-mono-code">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.15).toFixed(2)))}
            aria-label="Perbesar"
            className="btn-secondary p-1.5 rounded-lg"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => fitToWidth()}
            title="Pas-kan ke lebar layar"
            aria-label="Pas-kan lebar"
            className="btn-secondary p-1.5 rounded-lg"
          >
            <Maximize className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Signature Panel (Draw or Stylized Typed Signature) */}
      {showSigPad && (
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] border border-[var(--berry)]/30 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setSigTab('draw')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  sigTab === 'draw' ? 'bg-[var(--berry)] text-white' : 'btn-secondary'
                }`}
              >
                Gambar Tanda Tangan
              </button>
              <button
                type="button"
                onClick={() => setSigTab('type')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  sigTab === 'type' ? 'bg-[var(--berry)] text-white' : 'btn-secondary'
                }`}
              >
                Ketik Gaya Kaligrafi
              </button>
            </div>
            <div className="flex gap-2">
              {sigTab === 'draw' && (
                <button
                  type="button"
                  onClick={() => {
                    const ctx = sigCanvasRef.current?.getContext('2d');
                    if (ctx && sigCanvasRef.current) {
                      ctx.clearRect(0, 0, sigCanvasRef.current.width, sigCanvasRef.current.height);
                    }
                  }}
                  className="btn-secondary px-2.5 py-1 rounded-lg text-xs"
                >
                  Bersihkan
                </button>
              )}
              <button type="button" onClick={saveSignatureToPdf} className="btn-primary px-3.5 py-1 rounded-lg text-xs">
                Tempel ke PDF
              </button>
            </div>
          </div>

          {sigTab === 'draw' ? (
            <canvas
              ref={sigCanvasRef}
              width={440}
              height={130}
              className="w-full max-w-md h-32 bg-white rounded-xl border border-[var(--glass-border)] touch-none cursor-crosshair"
              onPointerDown={(e) => {
                const c = sigCanvasRef.current;
                const ctx = c?.getContext('2d');
                if (!c || !ctx) return;
                setSigDrawing(true);
                const rect = c.getBoundingClientRect();
                ctx.strokeStyle = '#1E161B';
                ctx.lineWidth = 2.6;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(
                  ((e.clientX - rect.left) / rect.width) * c.width,
                  ((e.clientY - rect.top) / rect.height) * c.height
                );
              }}
              onPointerMove={(e) => {
                if (!sigDrawing) return;
                const c = sigCanvasRef.current;
                const ctx = c?.getContext('2d');
                if (!c || !ctx) return;
                const rect = c.getBoundingClientRect();
                ctx.lineTo(
                  ((e.clientX - rect.left) / rect.width) * c.width,
                  ((e.clientY - rect.top) / rect.height) * c.height
                );
                ctx.stroke();
              }}
              onPointerUp={() => setSigDrawing(false)}
              onPointerLeave={() => setSigDrawing(false)}
            />
          ) : (
            <div className="space-y-2 max-w-md">
              <input
                value={typedSig}
                onChange={(e) => setTypedSig(e.target.value)}
                placeholder="Ketik nama Anda..."
                className="input-floral w-full"
              />
              <div className="p-4 rounded-xl bg-white border border-[var(--glass-border)] text-center font-display italic text-4xl text-[#1E161B]">
                {typedSig || 'Signature'}
              </div>
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-[var(--ink-muted)]">
        {activeTool === 'edit-text' &&
          'Mode Ubah Teks Pro: klik baris teks pada PDF untuk mengedit di tempat tanpa merusak baris lain. Klik area kosong untuk selesai mengedit.'}
        {activeTool === 'select' &&
          'Mode Pilih/Geser: klik elemen untuk menggeser, ubah ukuran dari sudut kanan bawah, atau klik 2× teks untuk mengedit.'}
        {activeTool === 'add-text' && 'Klik area mana saja di halaman PDF untuk menaruh kotak teks baru.'}
        {activeTool === 'highlight' && 'Seret di atas teks untuk memberi sorotan stabilo.'}
        {activeTool === 'whiteout' && 'Seret untuk menutup bagian tertentu dengan warna latar.'}
        {activeTool === 'draw' && 'Seret bebas untuk membuat coretan tangan.'}
        {(activeTool === 'rect' || activeTool === 'ellipse') && 'Seret untuk menggambar bentuk.'}
      </p>

      {/* Main Editor Workspace: Optional Page Thumbnails Sidebar + PDF Canvas */}
      <div className="flex gap-4 items-start">
        {pageThumbs.length > 1 && (
          <div className="hidden lg:flex flex-col gap-2 w-28 shrink-0 max-h-[680px] overflow-y-auto pr-1">
            {pageThumbs.map((src, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setPageIndex(idx);
                  setSelectedId(null);
                  setEditingTextId(null);
                }}
                className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                  idx === pageIndex
                    ? 'border-[var(--berry)] bg-[var(--berry)]/10 shadow-xs'
                    : 'border-[var(--glass-border)] hover:border-[var(--berry)]/45'
                }`}
              >
                <img src={src} alt={`Halaman ${idx + 1}`} className="w-full rounded bg-white" />
                <span className="block text-[10px] font-semibold mt-1 text-center">Hal {idx + 1}</span>
              </button>
            ))}
          </div>
        )}

        <div
          ref={viewportWrapRef}
          className="flex-1 min-w-0 overflow-auto rounded-2xl bg-[#E7DFE3] dark:bg-[#120A0F] p-3 sm:p-5 flex justify-center border border-[var(--glass-border)]"
        >
          <div
            className="relative shadow-xl bg-white select-none shrink-0"
            style={{ width: pageSizePx.width, height: pageSizePx.height }}
          >
            <canvas ref={canvasRef} className="block" />

            {/* Interactive WYSIWYG Overlay */}
            <div
              ref={overlayRef}
              onPointerDown={handleOverlayPointerDown}
              onPointerMove={handleOverlayPointerMove}
              onPointerUp={handleOverlayPointerUp}
              className="absolute inset-0"
              style={{
                cursor:
                  activeTool === 'add-text'
                    ? 'text'
                    : activeTool === 'edit-text' || activeTool === 'select'
                    ? 'default'
                    : 'crosshair',
              }}
            >
              {/* Subtle hover outlines over merged PDF text lines in Edit Text mode */}
              {activeTool === 'edit-text' &&
                detectedLines.map((ln) => (
                  <button
                    key={ln.id}
                    type="button"
                    title={`Klik untuk edit baris: "${ln.str}"`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleClickExistingLine(ln);
                    }}
                    style={{
                      left: `${ln.x * 100}%`,
                      top: `${ln.y * 100}%`,
                      width: `${ln.w * 100}%`,
                      height: `${ln.h * 100}%`,
                    }}
                    className="absolute border border-transparent hover:border-[var(--berry)]/70 hover:bg-[var(--petal)]/25 rounded-[2px] transition-colors cursor-text"
                  />
                ))}

              {/* Freehand SVG strokes */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {pageAnnotations
                  .filter((a) => a.kind === 'draw' && a.points && a.points.length > 1)
                  .map((a) => (
                    <polyline
                      key={a.id}
                      fill="none"
                      stroke={a.color || '#A23D64'}
                      strokeOpacity={a.opacity ?? 1}
                      strokeWidth="0.38"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={a.points!.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                    />
                  ))}
              </svg>

              {/* Seamless rendered annotations (NO ugly textarea // handles!) */}
              {pageAnnotations
                .filter((a) => a.kind !== 'draw')
                .map((ann) => {
                  const isSelected = ann.id === selectedId;
                  const isEditing = ann.id === editingTextId;
                  const isText = ann.kind === 'text' || ann.kind === 'replace-text';
                  const computedFontPx = (ann.fontSizePt || 11) * zoom;
                  const fontCss =
                    ann.fontFamily === 'TimesRoman'
                      ? 'Georgia, "Times New Roman", serif'
                      : ann.fontFamily === 'Courier'
                      ? '"Courier New", monospace'
                      : 'Helvetica, Arial, sans-serif';

                  return (
                    <div
                      key={ann.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedId(ann.id);
                        if (isEditing) return;
                        const pt = getNormCoords(e);
                        setDragState({
                          mode: 'move',
                          id: ann.id,
                          startX: pt.x,
                          startY: pt.y,
                          origX: ann.x,
                          origY: ann.y,
                          origW: ann.w,
                          origH: ann.h,
                        });
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        if (isText) {
                          setSelectedId(ann.id);
                          setEditingTextId(ann.id);
                        }
                      }}
                      style={{
                        left: `${ann.x * 100}%`,
                        top: `${ann.y * 100}%`,
                        width: `${ann.w * 100}%`,
                        height: `${ann.h * 100}%`,
                        opacity: ann.opacity ?? 1,
                        borderRadius: ann.kind === 'ellipse' ? '9999px' : '1px',
                        backgroundColor:
                          ann.kind === 'whiteout'
                            ? ann.color || '#FFFFFF'
                            : ann.kind === 'highlight'
                            ? ann.color || '#EDCE62'
                            : ann.kind === 'replace-text'
                            ? ann.bgColor || '#FFFFFF'
                            : ann.bgColor && ann.bgColor !== 'transparent'
                            ? ann.bgColor
                            : 'transparent',
                        outline:
                          ann.kind === 'rect' || ann.kind === 'ellipse'
                            ? `2px solid ${ann.color || '#A23D64'}`
                            : isSelected
                            ? '1.5px solid #A23D64'
                            : 'none',
                      }}
                      className={`absolute ${isEditing ? 'cursor-text' : 'cursor-move'}`}
                    >
                      {isText &&
                        (isEditing ? (
                          <textarea
                            autoFocus
                            value={ann.text || ''}
                            onPointerDown={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              updateCurrentSilent((prev) =>
                                prev.map((x) => (x.id === ann.id ? { ...x, text: e.target.value } : x))
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingTextId(null);
                            }}
                            style={{
                              color: ann.color || '#1E161B',
                              fontSize: `${computedFontPx}px`,
                              fontFamily: fontCss,
                              fontWeight: ann.bold ? 700 : 400,
                              fontStyle: ann.italic ? 'italic' : 'normal',
                              textAlign: ann.align || 'left',
                              lineHeight: 1.15,
                            }}
                            className="w-full h-full bg-transparent resize-none outline-none p-0 m-0 overflow-hidden block"
                          />
                        ) : (
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              if (activeTool === 'edit-text') {
                                setSelectedId(ann.id);
                                setEditingTextId(ann.id);
                              }
                            }}
                            style={{
                              color: ann.color || '#1E161B',
                              fontSize: `${computedFontPx}px`,
                              fontFamily: fontCss,
                              fontWeight: ann.bold ? 700 : 400,
                              fontStyle: ann.italic ? 'italic' : 'normal',
                              textAlign: ann.align || 'left',
                              lineHeight: 1.15,
                            }}
                            className="w-full h-full whitespace-pre overflow-visible pointer-events-auto"
                          >
                            {ann.text}
                          </div>
                        ))}

                      {ann.kind === 'image' && ann.imageDataUrl && (
                        <img
                          src={ann.imageDataUrl}
                          alt="Gambar atau tanda tangan"
                          className="w-full h-full object-contain pointer-events-none"
                        />
                      )}

                      {/* Single clean Adobe/Figma corner resize handle ONLY when selected */}
                      {isSelected && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            const pt = getNormCoords(e);
                            setDragState({
                              mode: 'resize',
                              id: ann.id,
                              startX: pt.x,
                              startY: pt.y,
                              origX: ann.x,
                              origY: ann.y,
                              origW: ann.w,
                              origH: ann.h,
                            });
                          }}
                          title="Seret untuk ubah ukuran"
                          className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 rounded-full bg-[var(--berry)] border-2 border-white shadow cursor-nwse-resize"
                        />
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>

      {statusMsg && (
        <p role="status" className="text-xs font-medium text-[var(--sage-ink)]">
          {statusMsg}
        </p>
      )}
    </div>
  );
}
