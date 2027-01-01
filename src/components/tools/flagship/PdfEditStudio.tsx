import { useEffect, useRef, useState } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  Type,
  Edit3,
  Highlighter,
  PenTool,
  Square,
  Eraser,
  Image as ImageIcon,
  Download,
  Undo2,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  FilePlus2,
  Signature,
} from 'lucide-react';
import { pdfjsLib, hexToRgbUnit } from '../../../lib/pdfWorker';
import { downloadBlob } from '../../../lib/security';
import { FileDropzone } from '../../common/FileDropzone';
import { useFileTransfer } from '../../../lib/FileTransferContext';

type EditorTool = 'edit-text' | 'add-text' | 'highlight' | 'whiteout' | 'draw' | 'rect' | 'signature' | 'image';

interface DetectedTextSpan {
  id: string;
  str: string;
  x: number; // normalized 0..1 relative to page width
  y: number; // normalized 0..1 top-down relative to page height
  w: number;
  h: number;
  fontSizePt: number;
}

interface PdfAnnotation {
  id: string;
  pageIndex: number;
  kind: 'text' | 'replace-text' | 'highlight' | 'whiteout' | 'rect' | 'draw' | 'image';
  x: number; // normalized 0..1
  y: number; // normalized 0..1 (top-down)
  w: number;
  h: number;
  text?: string;
  fontSizePt?: number;
  fontFamily?: 'Helvetica' | 'TimesRoman' | 'Courier';
  color?: string;
  bgColor?: string;
  points?: { x: number; y: number }[];
  imageDataUrl?: string;
}

export function PdfEditStudio() {
  const { consumePendingFile } = useFileTransfer();
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('dokumen-edit.pdf');
  const [numPages, setNumPages] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(1.25);
  const [activeTool, setActiveTool] = useState<EditorTool>('edit-text');
  const [textColor, setTextColor] = useState('#2D1B24');
  const [bgMaskColor, setBgMaskColor] = useState('#FFFFFF');
  const [fontSizePt, setFontSizePt] = useState(13);
  const [fontFamily, setFontFamily] = useState<'Helvetica' | 'TimesRoman' | 'Courier'>('Helvetica');
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detectedSpans, setDetectedSpans] = useState<DetectedTextSpan[]>([]);
  const [pageSizePx, setPageSizePx] = useState({ width: 612, height: 792 });
  const [statusMsg, setStatusMsg] = useState('');
  const [exporting, setExporting] = useState(false);

  // Drawing / dragging state
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [drawingId, setDrawingId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{ id: string; dx: number; dy: number } | null>(null);

  // Signature pad state
  const [showSigPad, setShowSigPad] = useState(false);
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const [sigDrawing, setSigDrawing] = useState(false);

  useEffect(() => {
    const f = consumePendingFile();
    if (f && f.name.toLowerCase().endsWith('.pdf')) {
      loadPdfFile(f);
    }
  }, []);

  async function loadPdfFile(file: File) {
    setStatusMsg('Memuat dokumen PDF...');
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const doc = await pdfjsLib.getDocument({ data: buf.slice() }).promise;
      setPdfBytes(buf);
      setFileName(file.name);
      setNumPages(doc.numPages);
      setPageIndex(0);
      setAnnotations([]);
      setSelectedId(null);
      setStatusMsg('');
    } catch {
      setStatusMsg('Gagal membaca file PDF. Pastikan file tidak rusak atau terkunci password.');
    }
  }

  async function createSamplePdf() {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);

    page.drawRectangle({ x: 40, y: 740, width: 515, height: 64, color: rgb(0.98, 0.94, 0.96) });
    page.drawText('SURAT PERJANJIAN / CONTOH DOKUMEN NUELZ TOOLZ', {
      x: 56,
      y: 772,
      size: 16,
      font: fontBold,
      color: rgb(0.635, 0.239, 0.392),
    });
    page.drawText('Tanggal: 1 Januari 2027 — Klik teks mana saja di halaman ini untuk mengedit langsung.', {
      x: 56,
      y: 750,
      size: 10.5,
      font: fontReg,
      color: rgb(0.35, 0.25, 0.3),
    });

    const lines = [
      'Kepada Yth. Ibu / Bapak Pengguna Nuelz Toolz,',
      '',
      'Dokumen contoh ini dibuat langsung di browser Anda untuk mencoba fitur Edit PDF.',
      '1. Pilih mode "Ubah Teks" lalu klik baris teks ini untuk mengganti isinya secara langsung.',
      '2. Pilih mode "Tambah Teks" lalu klik area kosong untuk menambahkan catatan baru.',
      '3. Anda juga dapat menambahkan Tanda Tangan, Highlight, Whiteout, atau Gambar.',
      '',
      'Nama Penerima : Rina Maharani',
      'Nomor Surat   : NTZ/2027/001',
      'Catatan       : File ini diproses 100% lokal tanpa disimpan ke server.',
    ];
    lines.forEach((line, idx) => {
      if (line) {
        page.drawText(line, {
          x: 56,
          y: 690 - idx * 24,
          size: 12,
          font: fontReg,
          color: rgb(0.18, 0.11, 0.14),
        });
      }
    });

    const saved = await doc.save();
    const sampleFile = new File([saved.buffer as ArrayBuffer], 'contoh-edit-nuelz.pdf', {
      type: 'application/pdf',
    });
    await loadPdfFile(sampleFile);
  }

  // Render active page + extract clickable text spans
  useEffect(() => {
    if (!pdfBytes || !canvasRef.current) return;
    let cancelled = false;

    (async () => {
      const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
      const pdf = await loadingTask.promise;
      if (cancelled) return;
      const page = await pdf.getPage(pageIndex + 1);
      if (cancelled) return;

      const viewport = page.getViewport({ scale: zoom });
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      setPageSizePx({ width: viewport.width, height: viewport.height });

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      await page.render({ canvasContext: ctx, viewport }).promise;
      if (cancelled) return;

      // Extract text bounding boxes for click-to-edit existing text
      const content = await page.getTextContent();
      const baseViewport = page.getViewport({ scale: 1 });
      const spans: DetectedTextSpan[] = [];
      let idx = 0;

      for (const raw of content.items) {
        if (!('str' in raw) || !raw.str.trim()) continue;
        const tx = pdfjsLib.Util.transform(baseViewport.transform, raw.transform);
        const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(raw.height) || 12;
        const xPt = tx[4];
        const yTopPt = tx[5] - fontHeight * 0.85;
        const wPt = Math.max(raw.width || fontHeight * raw.str.length * 0.55, 16);
        const hPt = Math.max(fontHeight * 1.2, 12);

        spans.push({
          id: `span-${pageIndex}-${idx++}`,
          str: raw.str,
          x: Math.max(0, xPt / baseViewport.width),
          y: Math.max(0, yTopPt / baseViewport.height),
          w: Math.min(1, wPt / baseViewport.width),
          h: Math.min(1, hPt / baseViewport.height),
          fontSizePt: Math.max(8, Math.min(48, Math.round(fontHeight))),
        });
      }
      if (!cancelled) setDetectedSpans(spans);
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfBytes, pageIndex, zoom]);

  function getNormCoords(e: React.PointerEvent<HTMLDivElement>) {
    const rect = overlayRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  }

  function handleOverlayPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.target !== overlayRef.current) return;
    const { x, y } = getNormCoords(e);

    if (activeTool === 'add-text') {
      const id = crypto.randomUUID();
      const item: PdfAnnotation = {
        id,
        pageIndex,
        kind: 'text',
        x,
        y,
        w: 0.34,
        h: 0.045,
        text: 'Teks baru...',
        fontSizePt,
        fontFamily,
        color: textColor,
        bgColor: 'transparent',
      };
      setAnnotations((prev) => [...prev, item]);
      setSelectedId(id);
    } else if (activeTool === 'highlight' || activeTool === 'whiteout' || activeTool === 'rect') {
      const id = crypto.randomUUID();
      const item: PdfAnnotation = {
        id,
        pageIndex,
        kind: activeTool,
        x,
        y,
        w: 0.01,
        h: 0.01,
        color: activeTool === 'highlight' ? '#EDCE62' : activeTool === 'whiteout' ? bgMaskColor : textColor,
      };
      setAnnotations((prev) => [...prev, item]);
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
        points: [{ x, y }],
      };
      setAnnotations((prev) => [...prev, item]);
      setSelectedId(id);
      setDrawingId(id);
    } else {
      setSelectedId(null);
    }
  }

  function handleOverlayPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (drawingId) {
      const pt = getNormCoords(e);
      setAnnotations((prev) =>
        prev.map((a) => {
          if (a.id !== drawingId) return a;
          if (a.kind === 'draw') {
            return { ...a, points: [...(a.points || []), pt] };
          }
          return {
            ...a,
            w: Math.max(0.01, pt.x - a.x),
            h: Math.max(0.01, pt.y - a.y),
          };
        })
      );
    } else if (dragState) {
      const pt = getNormCoords(e);
      setAnnotations((prev) =>
        prev.map((a) =>
          a.id === dragState.id
            ? { ...a, x: Math.max(0, Math.min(0.95, pt.x - dragState.dx)), y: Math.max(0, Math.min(0.95, pt.y - dragState.dy)) }
            : a
        )
      );
    }
  }

  function handleOverlayPointerUp() {
    setDrawingId(null);
    setDragState(null);
  }

  function handleClickExistingSpan(span: DetectedTextSpan) {
    const id = crypto.randomUUID();
    const item: PdfAnnotation = {
      id,
      pageIndex,
      kind: 'replace-text',
      x: span.x,
      y: span.y,
      w: Math.max(span.w + 0.02, 0.14),
      h: Math.max(span.h + 0.005, 0.028),
      text: span.str,
      fontSizePt: span.fontSizePt,
      fontFamily,
      color: textColor,
      bgColor: bgMaskColor,
    };
    setAnnotations((prev) => [...prev, item]);
    setSelectedId(id);
  }

  function handleInsertImage(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const id = crypto.randomUUID();
      setAnnotations((prev) => [
        ...prev,
        {
          id,
          pageIndex,
          kind: 'image',
          x: 0.15,
          y: 0.15,
          w: 0.28,
          h: 0.14,
          imageDataUrl: String(reader.result),
        },
      ]);
      setSelectedId(id);
    };
    reader.readAsDataURL(file);
  }

  function saveSignatureToPdf() {
    const c = sigCanvasRef.current;
    if (!c) return;
    const dataUrl = c.toDataURL('image/png');
    const id = crypto.randomUUID();
    setAnnotations((prev) => [
      ...prev,
      {
        id,
        pageIndex,
        kind: 'image',
        x: 0.58,
        y: 0.72,
        w: 0.28,
        h: 0.1,
        imageDataUrl: dataUrl,
      },
    ]);
    setSelectedId(id);
    setShowSigPad(false);
  }

  async function handleExportPdf() {
    if (!pdfBytes) return;
    setExporting(true);
    setStatusMsg('Menyusun PDF hasil edit di browser...');
    try {
      const pdfDoc = await PDFDocument.load(pdfBytes);
      const fonts = {
        Helvetica: await pdfDoc.embedFont(StandardFonts.Helvetica),
        TimesRoman: await pdfDoc.embedFont(StandardFonts.TimesRoman),
        Courier: await pdfDoc.embedFont(StandardFonts.Courier),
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

        if (ann.kind === 'whiteout') {
          const c = hexToRgbUnit(ann.color || '#FFFFFF');
          page.drawRectangle({ x, y: yBottom, width: w, height: h, color: rgb(c.r, c.g, c.b) });
        } else if (ann.kind === 'highlight') {
          const c = hexToRgbUnit(ann.color || '#EDCE62');
          page.drawRectangle({
            x,
            y: yBottom,
            width: w,
            height: h,
            color: rgb(c.r, c.g, c.b),
            opacity: 0.42,
          });
        } else if (ann.kind === 'rect') {
          const c = hexToRgbUnit(ann.color || '#A23D64');
          page.drawRectangle({
            x,
            y: yBottom,
            width: w,
            height: h,
            borderColor: rgb(c.r, c.g, c.b),
            borderWidth: 1.8,
          });
        } else if (ann.kind === 'replace-text' || ann.kind === 'text') {
          if (ann.kind === 'replace-text' || (ann.bgColor && ann.bgColor !== 'transparent')) {
            const bg = hexToRgbUnit(ann.bgColor || '#FFFFFF');
            page.drawRectangle({
              x: x - 2,
              y: yBottom - 2,
              width: w + 4,
              height: h + 4,
              color: rgb(bg.r, bg.g, bg.b),
            });
          }
          const tc = hexToRgbUnit(ann.color || '#2D1B24');
          const size = ann.fontSizePt || 12;
          const font = fonts[ann.fontFamily || 'Helvetica'];
          const safeText = (ann.text || '').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '?');
          const lines = safeText.split('\n');
          lines.forEach((line, i) => {
            page.drawText(line, {
              x: x + 2,
              y: height - yTop - size * 0.95 - i * (size * 1.25),
              size,
              font,
              color: rgb(tc.r, tc.g, tc.b),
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
              thickness: 2,
              color: rgb(c.r, c.g, c.b),
            });
          }
        } else if (ann.kind === 'image' && ann.imageDataUrl) {
          const isPng = ann.imageDataUrl.startsWith('data:image/png');
          const img = isPng
            ? await pdfDoc.embedPng(ann.imageDataUrl)
            : await pdfDoc.embedJpg(ann.imageDataUrl);
          page.drawImage(img, { x, y: yBottom, width: w, height: h });
        }
      }

      const outBytes = await pdfDoc.save();
      downloadBlob(
        new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
        fileName.replace(/\.pdf$/i, '') + '-edited.pdf'
      );
      setStatusMsg('PDF berhasil diekspor dan diunduh!');
    } catch (err) {
      setStatusMsg(`Gagal mengekspor PDF: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setExporting(false);
    }
  }

  const pageAnnotations = annotations.filter((a) => a.pageIndex === pageIndex);
  const selectedAnnotation = annotations.find((a) => a.id === selectedId) || null;

  if (!pdfBytes) {
    return (
      <div className="space-y-5">
        <FileDropzone
          accept="application/pdf,.pdf"
          label="Tarik file PDF ke sini untuk mengedit teks, tanda tangan, atau anotasi"
          hint="Klik teks lama untuk mengubah isinya, tambah teks baru, highlight, gambar, atau whiteout. 100% lokal di browser."
          onFiles={(files) => files[0] && loadPdfFile(files[0])}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[var(--canvas-alt)] border border-[var(--glass-border)]">
          <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
            Belum menyiapkan file PDF? Coba langsung dengan dokumen contoh interaktif.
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

  const tools: { id: EditorTool; label: string; icon: typeof Type }[] = [
    { id: 'edit-text', label: 'Ubah Teks', icon: Edit3 },
    { id: 'add-text', label: 'Tambah Teks', icon: Type },
    { id: 'highlight', label: 'Highlight', icon: Highlighter },
    { id: 'whiteout', label: 'Whiteout', icon: Eraser },
    { id: 'draw', label: 'Coret', icon: PenTool },
    { id: 'rect', label: 'Kotak', icon: Square },
  ];

  return (
    <div className="space-y-4">
      {/* Top Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--canvas-alt)] border border-[var(--glass-border)]">
        <div className="flex flex-wrap items-center gap-1.5">
          {tools.map((t) => {
            const Icon = t.icon;
            const active = activeTool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTool(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active ? 'bg-[var(--berry)] text-white' : 'btn-secondary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowSigPad((v) => !v)}
            className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Signature className="w-3.5 h-3.5 text-[var(--tulip)]" aria-hidden="true" />
            Tanda Tangan
          </button>

          <label className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <ImageIcon className="w-3.5 h-3.5 text-[var(--terracotta)]" aria-hidden="true" />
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={annotations.length === 0}
            onClick={() => {
              setAnnotations((prev) => prev.slice(0, -1));
              setSelectedId(null);
            }}
            aria-label="Undo perubahan terakhir"
            className="btn-secondary p-2 rounded-lg"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setPdfBytes(null);
              setAnnotations([]);
            }}
            className="btn-secondary px-3 py-1.5 rounded-lg text-xs"
          >
            Ganti File
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPdf}
            className="btn-primary px-4 py-1.5 rounded-lg text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {exporting ? 'Menyimpan...' : 'Unduh PDF'}
          </button>
        </div>
      </div>

      {/* Style & Page Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5">
            <span>Warna:</span>
            <input
              type="color"
              value={selectedAnnotation?.color || textColor}
              onChange={(e) => {
                setTextColor(e.target.value);
                if (selectedId) {
                  setAnnotations((prev) =>
                    prev.map((a) => (a.id === selectedId ? { ...a, color: e.target.value } : a))
                  );
                }
              }}
              className="w-7 h-7 rounded border border-[var(--glass-border)] cursor-pointer"
            />
          </label>

          <label className="flex items-center gap-1.5">
            <span>Tutup Latar:</span>
            <input
              type="color"
              value={selectedAnnotation?.bgColor && selectedAnnotation.bgColor !== 'transparent' ? selectedAnnotation.bgColor : bgMaskColor}
              onChange={(e) => {
                setBgMaskColor(e.target.value);
                if (selectedId) {
                  setAnnotations((prev) =>
                    prev.map((a) => (a.id === selectedId ? { ...a, bgColor: e.target.value } : a))
                  );
                }
              }}
              className="w-7 h-7 rounded border border-[var(--glass-border)] cursor-pointer"
            />
          </label>

          <label className="flex items-center gap-1.5">
            <span>Ukuran:</span>
            <input
              type="number"
              min={7}
              max={64}
              value={selectedAnnotation?.fontSizePt || fontSizePt}
              onChange={(e) => {
                const v = Number(e.target.value) || 12;
                setFontSizePt(v);
                if (selectedId) {
                  setAnnotations((prev) =>
                    prev.map((a) => (a.id === selectedId ? { ...a, fontSizePt: v } : a))
                  );
                }
              }}
              className="input-floral w-16 py-1 px-2 text-xs"
            />
          </label>

          <label className="flex items-center gap-1.5">
            <span>Font:</span>
            <select
              value={selectedAnnotation?.fontFamily || fontFamily}
              onChange={(e) => {
                const v = e.target.value as 'Helvetica' | 'TimesRoman' | 'Courier';
                setFontFamily(v);
                if (selectedId) {
                  setAnnotations((prev) =>
                    prev.map((a) => (a.id === selectedId ? { ...a, fontFamily: v } : a))
                  );
                }
              }}
              className="input-floral py-1 px-2 text-xs"
            >
              <option value="Helvetica">Sans (Helvetica)</option>
              <option value="TimesRoman">Serif (Times)</option>
              <option value="Courier">Mono (Courier)</option>
            </select>
          </label>

          {selectedId && (
            <button
              type="button"
              onClick={() => {
                setAnnotations((prev) => prev.filter((a) => a.id !== selectedId));
                setSelectedId(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-[var(--terracotta)]/15 text-[var(--terracotta)] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus Elemen
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pageIndex === 0}
            onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
            aria-label="Halaman sebelumnya"
            className="btn-secondary p-1.5 rounded-lg disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-semibold">
            Hal {pageIndex + 1} / {numPages}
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
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
            aria-label="Perkecil"
            className="btn-secondary p-1.5 rounded-lg"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="w-11 text-center font-mono-code">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.15).toFixed(2)))}
            aria-label="Perbesar"
            className="btn-secondary p-1.5 rounded-lg"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Signature Drawer */}
      {showSigPad && (
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] border border-[var(--berry)]/30 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Gambar Tanda Tangan Anda di bawah ini</span>
            <div className="flex gap-2">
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
              <button type="button" onClick={saveSignatureToPdf} className="btn-primary px-3 py-1 rounded-lg text-xs">
                Tempel ke PDF
              </button>
            </div>
          </div>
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
              ctx.strokeStyle = '#2D1B24';
              ctx.lineWidth = 2.6;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(((e.clientX - rect.left) / rect.width) * c.width, ((e.clientY - rect.top) / rect.height) * c.height);
            }}
            onPointerMove={(e) => {
              if (!sigDrawing) return;
              const c = sigCanvasRef.current;
              const ctx = c?.getContext('2d');
              if (!c || !ctx) return;
              const rect = c.getBoundingClientRect();
              ctx.lineTo(((e.clientX - rect.left) / rect.width) * c.width, ((e.clientY - rect.top) / rect.height) * c.height);
              ctx.stroke();
            }}
            onPointerUp={() => setSigDrawing(false)}
            onPointerLeave={() => setSigDrawing(false)}
          />
        </div>
      )}

      {/* Contextual instruction bar */}
      <p className="text-xs text-[var(--ink-muted)]">
        {activeTool === 'edit-text' &&
          'Mode Ubah Teks aktif: klik langsung kotak teks bergaris tipis di halaman PDF untuk mengubah isinya di tempat.'}
        {activeTool === 'add-text' &&
          'Mode Tambah Teks aktif: klik area mana saja pada halaman PDF untuk menaruh kotak teks baru.'}
        {activeTool === 'highlight' && 'Seret di atas teks untuk memberi sorotan stabilo.'}
        {activeTool === 'whiteout' && 'Seret untuk menutup bagian lama/scan dengan kotak warna latar.'}
        {activeTool === 'draw' && 'Seret bebas untuk mencoret atau memberi anotasi tangan.'}
        {activeTool === 'rect' && 'Seret untuk menggambar kotak penanda.'}
      </p>

      {/* Interactive PDF Canvas Viewport */}
      <div className="overflow-auto rounded-2xl bg-[#EAE2E6] dark:bg-[#120A0F] p-4 sm:p-6 flex justify-center border border-[var(--glass-border)]">
        <div
          className="relative shadow-xl bg-white select-none"
          style={{ width: pageSizePx.width, height: pageSizePx.height }}
        >
          <canvas ref={canvasRef} className="block" />

          {/* Interactive Overlay */}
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
                  : activeTool === 'edit-text'
                  ? 'default'
                  : 'crosshair',
            }}
          >
            {/* Clickable detected PDF text spans in Edit Text mode */}
            {activeTool === 'edit-text' &&
              detectedSpans.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  title={`Klik untuk ubah: "${sp.str}"`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleClickExistingSpan(sp);
                  }}
                  style={{
                    left: `${sp.x * 100}%`,
                    top: `${sp.y * 100}%`,
                    width: `${sp.w * 100}%`,
                    height: `${sp.h * 100}%`,
                  }}
                  className="absolute border border-transparent hover:border-[var(--berry)] hover:bg-[var(--petal)]/35 rounded-xs transition-colors cursor-text"
                />
              ))}

            {/* Freehand SVG strokes */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
              {pageAnnotations
                .filter((a) => a.kind === 'draw' && a.points && a.points.length > 1)
                .map((a) => (
                  <polyline
                    key={a.id}
                    fill="none"
                    stroke={a.color || '#A23D64'}
                    strokeWidth="0.45"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={a.points!.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                  />
                ))}
            </svg>

            {/* Rendered editable annotations */}
            {pageAnnotations
              .filter((a) => a.kind !== 'draw')
              .map((ann) => {
                const isSelected = ann.id === selectedId;
                return (
                  <div
                    key={ann.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(ann.id);
                      const pt = getNormCoords(e);
                      setDragState({ id: ann.id, dx: pt.x - ann.x, dy: pt.y - ann.y });
                    }}
                    style={{
                      left: `${ann.x * 100}%`,
                      top: `${ann.y * 100}%`,
                      width: `${ann.w * 100}%`,
                      minHeight: `${ann.h * 100}%`,
                      backgroundColor:
                        ann.kind === 'whiteout'
                          ? ann.color || '#FFFFFF'
                          : ann.kind === 'highlight'
                          ? `${ann.color || '#EDCE62'}66`
                          : ann.kind === 'replace-text'
                          ? ann.bgColor || '#FFFFFF'
                          : ann.bgColor && ann.bgColor !== 'transparent'
                          ? ann.bgColor
                          : 'transparent',
                      border:
                        ann.kind === 'rect'
                          ? `2px solid ${ann.color || '#A23D64'}`
                          : isSelected
                          ? '1.5px dashed #A23D64'
                          : '1px solid transparent',
                    }}
                    className="absolute cursor-move"
                  >
                    {(ann.kind === 'text' || ann.kind === 'replace-text') && (
                      <textarea
                        value={ann.text || ''}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedId(ann.id);
                        }}
                        onChange={(e) =>
                          setAnnotations((prev) =>
                            prev.map((x) => (x.id === ann.id ? { ...x, text: e.target.value } : x))
                          )
                        }
                        rows={Math.max(1, (ann.text || '').split('\n').length)}
                        style={{
                          color: ann.color || '#2D1B24',
                          fontSize: `${(ann.fontSizePt || 12) * zoom}px`,
                          fontFamily:
                            ann.fontFamily === 'TimesRoman'
                              ? 'Georgia, serif'
                              : ann.fontFamily === 'Courier'
                              ? 'monospace'
                              : 'sans-serif',
                          lineHeight: 1.2,
                        }}
                        className="w-full h-full bg-transparent resize outline-none px-0.5 overflow-hidden"
                      />
                    )}
                    {ann.kind === 'image' && ann.imageDataUrl && (
                      <img
                        src={ann.imageDataUrl}
                        alt="Elemen gambar atau tanda tangan"
                        className="w-full h-full object-contain pointer-events-none"
                      />
                    )}
                  </div>
                );
              })}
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
