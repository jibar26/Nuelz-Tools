import { useEffect, useState } from 'react';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import JSZip from 'jszip';
import { Download, ArrowUp, ArrowDown, RotateCw, Trash2, Copy } from 'lucide-react';
import { pdfjsLib, hexToRgbUnit } from '../../../lib/pdfWorker';
import { downloadBlob, formatBytes } from '../../../lib/security';
import { FileDropzone } from '../../common/FileDropzone';
import { CopyButton } from '../../common/CopyButton';
import { useFileTransfer } from '../../../lib/FileTransferContext';

interface PdfSuiteProps {
  toolId: string;
}

const PAPER_SIZES = [
  { name: 'A0', w: 841, h: 1189, group: 'ISO A' },
  { name: 'A1', w: 594, h: 841, group: 'ISO A' },
  { name: 'A2', w: 420, h: 594, group: 'ISO A' },
  { name: 'A3', w: 297, h: 420, group: 'ISO A' },
  { name: 'A4', w: 210, h: 297, group: 'ISO A' },
  { name: 'A5', w: 148, h: 210, group: 'ISO A' },
  { name: 'A6', w: 105, h: 148, group: 'ISO A' },
  { name: 'B4', w: 250, h: 353, group: 'ISO B' },
  { name: 'B5', w: 176, h: 250, group: 'ISO B' },
  { name: 'F4 / Folio (ID)', w: 215, h: 330, group: 'Indonesia / Asia' },
  { name: 'US Letter', w: 215.9, h: 279.4, group: 'US' },
  { name: 'US Legal', w: 215.9, h: 355.6, group: 'US' },
  { name: '4R Photo', w: 102, h: 152, group: 'Photo' },
  { name: 'Polaroid', w: 88, h: 107, group: 'Photo' },
];

export function PdfSuite({ toolId }: PdfSuiteProps) {
  const { consumePendingFile } = useFileTransfer();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [outputText, setOutputText] = useState('');

  // Tool options
  const [splitRange, setSplitRange] = useState('1-2');
  const [compressQuality, setCompressQuality] = useState(0.68);
  const [compressScale, setCompressScale] = useState(1.2);
  const [imgFormat, setImgFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [watermarkText, setWatermarkText] = useState('NUELZ TOOLZ');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.28);
  const [watermarkColor, setWatermarkColor] = useState('#A23D64');
  const [pageNumPrefix, setPageNumPrefix] = useState('Halaman ');
  const [rotateDeg, setRotateDeg] = useState(90);
  const [cropMargin, setCropMargin] = useState(20);
  const [metaTitle, setMetaTitle] = useState('');
  const [metaAuthor, setMetaAuthor] = useState('');
  const [imposeMode, setImposeMode] = useState<'2up' | 'booklet'>('2up');
  const [ocrLang, setOcrLang] = useState('eng+ind');
  const [pageThumbs, setPageThumbs] = useState<{ index: number; rot: number; thumb: string }[]>([]);
  const [compareTextB, setCompareTextB] = useState('');
  const [preflightInfo, setPreflightInfo] = useState<{ pages: { n: number; wMm: string; hMm: string; orient: string }[]; size: number; title?: string } | null>(null);
  const [selectedPaper, setSelectedPaper] = useState(PAPER_SIZES[4]);

  useEffect(() => {
    setFiles([]);
    setStatus('');
    setOutputText('');
    setPageThumbs([]);
    setPreflightInfo(null);
    const pending = consumePendingFile();
    if (pending) {
      setFiles([pending]);
      if (toolId === 'pdf-organiser') loadPageThumbnails(pending);
      if (toolId === 'pdf-preflight') runPreflight(pending);
    }
  }, [toolId]);

  async function loadPageThumbnails(file: File) {
    setBusy(true);
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const pdf = await pdfjsLib.getDocument({ data }).promise;
      const items: { index: number; rot: number; thumb: string }[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 0.35 });
        const c = document.createElement('canvas');
        c.width = vp.width;
        c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
        items.push({ index: i - 1, rot: 0, thumb: c.toDataURL('image/jpeg', 0.7) });
      }
      setPageThumbs(items);
    } finally {
      setBusy(false);
    }
  }

  async function runPreflight(file: File) {
    const buf = await file.arrayBuffer();
    const doc = await PDFDocument.load(buf);
    const pages = doc.getPages().map((p, idx) => {
      const { width, height } = p.getSize();
      const wMm = (width * 0.352778).toFixed(1);
      const hMm = (height * 0.352778).toFixed(1);
      return { n: idx + 1, wMm, hMm, orient: width > height ? 'Landscape' : 'Portrait' };
    });
    setPreflightInfo({ pages, size: file.size, title: doc.getTitle() || '(Tanpa judul)' });
  }

  async function extractAllText(file: File): Promise<string> {
    const data = new Uint8Array(await file.arrayBuffer());
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    const chunks: string[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const line = content.items.map((it) => ('str' in it ? it.str : '')).join(' ');
      chunks.push(`## Halaman ${i}\n\n${line}`);
    }
    return chunks.join('\n\n---\n\n');
  }

  async function handleRun() {
    if (files.length === 0) return;
    setBusy(true);
    setStatus('Memproses secara lokal di browser...');
    try {
      if (toolId === 'pdf-merge') {
        const merged = await PDFDocument.create();
        for (const f of files) {
          const src = await PDFDocument.load(await f.arrayBuffer());
          const copied = await merged.copyPages(src, src.getPageIndices());
          copied.forEach((p) => merged.addPage(p));
        }
        const out = await merged.save();
        downloadBlob(new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' }), 'nuelz-merged.pdf');
        setStatus(`Berhasil menggabungkan ${files.length} file PDF (${formatBytes(out.byteLength)}).`);
      } else if (toolId === 'pdf-split') {
        const src = await PDFDocument.load(await files[0].arrayBuffer());
        const total = src.getPageCount();
        const indices = new Set<number>();
        splitRange.split(',').forEach((part) => {
          const p = part.trim();
          if (p.includes('-')) {
            const [a, b] = p.split('-').map((n) => parseInt(n.trim(), 10));
            for (let i = Math.max(1, a); i <= Math.min(total, b); i++) indices.add(i - 1);
          } else {
            const n = parseInt(p, 10);
            if (n >= 1 && n <= total) indices.add(n - 1);
          }
        });
        const list = Array.from(indices).sort((a, b) => a - b);
        if (list.length === 0) throw new Error('Rentang halaman tidak valid.');
        const outDoc = await PDFDocument.create();
        const copied = await outDoc.copyPages(src, list);
        copied.forEach((p) => outDoc.addPage(p));
        const out = await outDoc.save();
        downloadBlob(new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' }), 'nuelz-split.pdf');
        setStatus(`Berhasil mengekstrak ${list.length} halaman dari total ${total} halaman.`);
      } else if (toolId === 'pdf-organiser') {
        const src = await PDFDocument.load(await files[0].arrayBuffer());
        const outDoc = await PDFDocument.create();
        for (const item of pageThumbs) {
          const [p] = await outDoc.copyPages(src, [item.index]);
          if (item.rot) p.setRotation(degrees((p.getRotation().angle + item.rot) % 360));
          outDoc.addPage(p);
        }
        const out = await outDoc.save();
        downloadBlob(new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' }), 'nuelz-organised.pdf');
        setStatus('Susunan halaman baru berhasil disimpan!');
      } else if (toolId === 'pdf-compressor' || toolId === 'pdf-redact') {
        const data = new Uint8Array(await files[0].arrayBuffer());
        const pdf = await pdfjsLib.getDocument({ data }).promise;
        const outDoc = await PDFDocument.create();
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const vp = page.getViewport({ scale: compressScale });
          const c = document.createElement('canvas');
          c.width = vp.width;
          c.height = vp.height;
          await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
          const jpgUrl = c.toDataURL('image/jpeg', compressQuality);
          const img = await outDoc.embedJpg(jpgUrl);
          const newPage = outDoc.addPage([vp.width / compressScale, vp.height / compressScale]);
          newPage.drawImage(img, { x: 0, y: 0, width: newPage.getWidth(), height: newPage.getHeight() });
        }
        const out = await outDoc.save({ useObjectStreams: true });
        downloadBlob(
          new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' }),
          toolId === 'pdf-redact' ? 'nuelz-flattened.pdf' : 'nuelz-compressed.pdf'
        );
        setStatus(
          `Selesai! Ukuran awal: ${formatBytes(files[0].size)} → Hasil: ${formatBytes(out.byteLength)}.`
        );
      } else if (toolId === 'pdf-to-images') {
        const data = new Uint8Array(await files[0].arrayBuffer());
        const pdf = await pdfjsLib.getDocument({ data }).promise;
        const zip = new JSZip();
        const ext = imgFormat === 'image/png' ? 'png' : 'jpg';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const vp = page.getViewport({ scale: 2 });
          const c = document.createElement('canvas');
          c.width = vp.width;
          c.height = vp.height;
          await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
          const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), imgFormat, 0.92));
          if (pdf.numPages === 1) {
            downloadBlob(blob, `halaman-1.${ext}`);
            setStatus('1 halaman berhasil dikonversi dan diunduh!');
            return;
          }
          zip.file(`halaman-${String(i).padStart(3, '0')}.${ext}`, blob);
        }
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        downloadBlob(zipBlob, 'nuelz-pdf-images.zip');
        setStatus(`${pdf.numPages} halaman berhasil dikonversi ke ZIP (${ext.toUpperCase()}).`);
      } else if (toolId === 'image-to-pdf') {
        const outDoc = await PDFDocument.create();
        for (const f of files) {
          const imgEl = await createImageBitmap(f);
          const c = document.createElement('canvas');
          c.width = imgEl.width;
          c.height = imgEl.height;
          c.getContext('2d')!.drawImage(imgEl, 0, 0);
          const jpg = c.toDataURL('image/jpeg', 0.92);
          const embedded = await outDoc.embedJpg(jpg);
          const page = outDoc.addPage([imgEl.width, imgEl.height]);
          page.drawImage(embedded, { x: 0, y: 0, width: imgEl.width, height: imgEl.height });
        }
        const out = await outDoc.save();
        downloadBlob(new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' }), 'nuelz-images.pdf');
        setStatus(`${files.length} gambar berhasil diubah menjadi PDF.`);
      } else if (toolId === 'pdf-rotate-crop') {
        const doc = await PDFDocument.load(await files[0].arrayBuffer());
        doc.getPages().forEach((p) => {
          p.setRotation(degrees((p.getRotation().angle + rotateDeg) % 360));
          if (cropMargin > 0) {
            const { width, height } = p.getSize();
            const m = Math.min(cropMargin, width / 4, height / 4);
            p.setCropBox(m, m, width - m * 2, height - m * 2);
          }
        });
        const out = await doc.save();
        downloadBlob(new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' }), 'nuelz-rotated-cropped.pdf');
        setStatus('PDF berhasil diputar dan dipangkas.');
      } else if (toolId === 'pdf-watermark') {
        const doc = await PDFDocument.load(await files[0].arrayBuffer());
        const font = await doc.embedFont(StandardFonts.HelveticaBold);
        const col = hexToRgbUnit(watermarkColor);
        doc.getPages().forEach((p) => {
          const { width, height } = p.getSize();
          p.drawText(watermarkText || 'NUELZ TOOLZ', {
            x: width * 0.18,
            y: height * 0.45,
            size: Math.max(28, width * 0.075),
            font,
            color: rgb(col.r, col.g, col.b),
            opacity: watermarkOpacity,
            rotate: degrees(35),
          });
        });
        const out = await doc.save();
        downloadBlob(new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' }), 'nuelz-watermarked.pdf');
        setStatus('Watermark berhasil ditambahkan ke seluruh halaman.');
      } else if (toolId === 'pdf-page-numberer') {
        const doc = await PDFDocument.load(await files[0].arrayBuffer());
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const pages = doc.getPages();
        pages.forEach((p, i) => {
          const { width } = p.getSize();
          const label = `${pageNumPrefix}${i + 1} / ${pages.length}`;
          const tw = font.widthOfTextAtSize(label, 10);
          p.drawText(label, { x: (width - tw) / 2, y: 20, size: 10, font, color: rgb(0.3, 0.2, 0.25) });
        });
        const out = await doc.save();
        downloadBlob(new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' }), 'nuelz-numbered.pdf');
        setStatus(`Nomor halaman ditambahkan pada ${pages.length} halaman.`);
      } else if (toolId === 'pdf-protect') {
        const doc = await PDFDocument.load(await files[0].arrayBuffer(), { ignoreEncryption: true });
        doc.setTitle(metaTitle);
        doc.setAuthor(metaAuthor);
        doc.setProducer('Nuelz Toolz Local PDF Engine');
        doc.setCreator('Nuelz Toolz');
        const out = await doc.save();
        downloadBlob(new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' }), 'nuelz-metadata-clean.pdf');
        setStatus('Metadata PDF berhasil diperbarui & dibersihkan secara lokal.');
      } else if (toolId === 'pdf-to-text') {
        const md = await extractAllText(files[0]);
        setOutputText(md);
        setStatus('Ekstraksi teks selesai!');
      } else if (toolId === 'pdf-compare') {
        if (files.length < 2) throw new Error('Pilih minimal 2 file PDF untuk dibandingkan.');
        const a = await extractAllText(files[0]);
        const b = await extractAllText(files[1]);
        setOutputText(a);
        setCompareTextB(b);
        setStatus('Perbandingan teks dua PDF siap dilihat di bawah.');
      } else if (toolId === 'pdf-ocr') {
        setStatus('Memuat mesin OCR lokal Tesseract.js...');
        const { createWorker } = await import('tesseract.js');
        const worker = await createWorker(ocrLang.split('+')[0] || 'eng');
        let imageSource: Blob | string = files[0];
        if (files[0].type === 'application/pdf' || files[0].name.endsWith('.pdf')) {
          const data = new Uint8Array(await files[0].arrayBuffer());
          const pdf = await pdfjsLib.getDocument({ data }).promise;
          const page = await pdf.getPage(1);
          const vp = page.getViewport({ scale: 2 });
          const c = document.createElement('canvas');
          c.width = vp.width;
          c.height = vp.height;
          await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
          imageSource = c.toDataURL('image/png');
        }
        const result = await worker.recognize(imageSource);
        await worker.terminate();
        setOutputText(result.data.text);
        setStatus('OCR selesai 100% lokal di browser!');
      } else if (toolId === 'imposer' || toolId === 'zine-imposer') {
        const src = await PDFDocument.load(await files[0].arrayBuffer());
        const outDoc = await PDFDocument.create();
        const count = src.getPageCount();
        if (toolId === 'zine-imposer') {
          const sheet = outDoc.addPage([842, 595]); // A4 landscape
          const embedded = await outDoc.embedPdf(src, src.getPageIndices().slice(0, 8));
          const order = [4, 3, 2, 1, 5, 6, 7, 0]; // 8-page mini zine fold layout
          order.forEach((pIdx, slot) => {
            const emb = embedded[pIdx];
            if (!emb) return;
            const col = slot % 4;
            const row = Math.floor(slot / 4);
            const cellW = 842 / 4;
            const cellH = 595 / 2;
            const topRow = row === 0;
            sheet.drawPage(emb, {
              x: topRow ? (col + 1) * cellW : col * cellW,
              y: topRow ? cellH * 2 : 0,
              width: cellW,
              height: cellH,
              rotate: topRow ? degrees(180) : degrees(0),
            });
          });
        } else {
          const embedded = await outDoc.embedPdf(src, src.getPageIndices());
          const pairs: [number, number][] = [];
          if (imposeMode === 'booklet') {
            const padded = Math.ceil(count / 4) * 4;
            for (let i = 0; i < padded / 2; i++) {
              pairs.push(i % 2 === 0 ? [padded - 1 - i, i] : [i, padded - 1 - i]);
            }
          } else {
            for (let i = 0; i < count; i += 2) pairs.push([i, i + 1]);
          }
          for (const [l, r] of pairs) {
            const sheet = outDoc.addPage([842, 595]);
            if (embedded[l]) sheet.drawPage(embedded[l], { x: 0, y: 0, width: 421, height: 595 });
            if (embedded[r]) sheet.drawPage(embedded[r], { x: 421, y: 0, width: 421, height: 595 });
          }
        }
        const out = await outDoc.save();
        downloadBlob(
          new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' }),
          toolId === 'zine-imposer' ? 'nuelz-mini-zine.pdf' : 'nuelz-imposed.pdf'
        );
        setStatus('Lembar cetak imposition berhasil dibuat!');
      }
    } catch (err) {
      setStatus(`Terjadi kesalahan: ${err instanceof Error ? err.message : 'Gagal memproses'}`);
    } finally {
      setBusy(false);
    }
  }

  // Paper sizes interactive reference
  if (toolId === 'paper-sizes') {
    return (
      <div className="grid md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-7 overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--glass-border)] text-left text-xs text-[var(--ink-muted)]">
                <th className="py-2 pr-3">Ukuran</th>
                <th className="py-2 pr-3">Milimeter (mm)</th>
                <th className="py-2 pr-3">Inci (in)</th>
                <th className="py-2">300 DPI (px)</th>
              </tr>
            </thead>
            <tbody>
              {PAPER_SIZES.map((p) => (
                <tr
                  key={p.name}
                  onClick={() => setSelectedPaper(p)}
                  className={`border-b border-[var(--glass-border)]/50 cursor-pointer transition-colors ${
                    selectedPaper.name === p.name ? 'bg-[var(--berry)]/12 font-semibold' : 'hover:bg-[var(--petal)]/20'
                  }`}
                >
                  <td className="py-2 pr-3">{p.name}</td>
                  <td className="py-2 pr-3 font-mono-code text-xs">
                    {p.w} × {p.h}
                  </td>
                  <td className="py-2 pr-3 font-mono-code text-xs">
                    {(p.w / 25.4).toFixed(2)} × {(p.h / 25.4).toFixed(2)}
                  </td>
                  <td className="py-2 font-mono-code text-xs">
                    {Math.round((p.w / 25.4) * 300)} × {Math.round((p.h / 25.4) * 300)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="md:col-span-5 p-5 rounded-2xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] flex flex-col items-center gap-4">
          <div className="text-center">
            <h2 className="font-display text-2xl font-bold">{selectedPaper.name}</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              {selectedPaper.w} mm × {selectedPaper.h} mm · Rasio {(selectedPaper.h / selectedPaper.w).toFixed(3)}
            </p>
          </div>
          <div
            className="bg-white border-2 border-[var(--berry)] shadow-md flex items-center justify-center text-xs font-mono-code text-[var(--berry)]"
            style={{
              width: `${Math.min(200, (selectedPaper.w / selectedPaper.h) * 240)}px`,
              height: '240px',
            }}
          >
            {selectedPaper.name}
          </div>
        </div>
      </div>
    );
  }

  const accept =
    toolId === 'image-to-pdf'
      ? 'image/*'
      : toolId === 'pdf-ocr'
      ? 'application/pdf,image/*'
      : 'application/pdf,.pdf';
  const multiple = ['pdf-merge', 'image-to-pdf', 'pdf-compare'].includes(toolId);

  return (
    <div className="space-y-5">
      <FileDropzone
        accept={accept}
        multiple={multiple}
        compact={files.length > 0}
        label={
          multiple
            ? 'Pilih atau tarik beberapa file sekaligus'
            : 'Pilih atau tarik file PDF ke sini'
        }
        onFiles={(picked) => {
          setFiles((prev) => (multiple ? [...prev, ...picked] : [picked[0]]));
          setStatus('');
          if (toolId === 'pdf-organiser' && picked[0]) loadPageThumbnails(picked[0]);
          if (toolId === 'pdf-preflight' && picked[0]) runPreflight(picked[0]);
        }}
      />

      {files.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {files.map((f, idx) => (
              <div
                key={`${f.name}-${idx}`}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] text-xs"
              >
                <span className="font-medium truncate max-w-[220px]">{f.name}</span>
                <span className="text-[var(--ink-subtle)]">{formatBytes(f.size)}</span>
                <button
                  type="button"
                  aria-label="Hapus file"
                  onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-[var(--terracotta)] hover:underline cursor-pointer"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          {/* Tool-specific controls */}
          {toolId === 'pdf-split' && (
            <label className="block max-w-sm space-y-1 text-xs font-semibold">
              <span>Rentang halaman (contoh: 1-3, 5, 7-8)</span>
              <input
                type="text"
                value={splitRange}
                onChange={(e) => setSplitRange(e.target.value)}
                className="input-floral w-full"
              />
            </label>
          )}

          {(toolId === 'pdf-compressor' || toolId === 'pdf-redact') && (
            <div className="grid sm:grid-cols-2 gap-4 max-w-lg text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Kualitas JPEG ({Math.round(compressQuality * 100)}%)</span>
                <input
                  type="range"
                  min={0.3}
                  max={0.95}
                  step={0.05}
                  value={compressQuality}
                  onChange={(e) => setCompressQuality(Number(e.target.value))}
                  className="w-full accent-[var(--berry)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Skala Resolusi ({compressScale}×)</span>
                <input
                  type="range"
                  min={0.8}
                  max={2}
                  step={0.1}
                  value={compressScale}
                  onChange={(e) => setCompressScale(Number(e.target.value))}
                  className="w-full accent-[var(--berry)]"
                />
              </label>
            </div>
          )}

          {toolId === 'pdf-to-images' && (
            <div className="flex gap-3 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={imgFormat === 'image/jpeg'}
                  onChange={() => setImgFormat('image/jpeg')}
                />
                JPG (Ringan)
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={imgFormat === 'image/png'}
                  onChange={() => setImgFormat('image/png')}
                />
                PNG (Tajam)
              </label>
            </div>
          )}

          {toolId === 'pdf-watermark' && (
            <div className="grid sm:grid-cols-3 gap-3 max-w-2xl text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Teks Watermark</span>
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  className="input-floral w-full"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Transparansi ({Math.round(watermarkOpacity * 100)}%)</span>
                <input
                  type="range"
                  min={0.08}
                  max={0.85}
                  step={0.04}
                  value={watermarkOpacity}
                  onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                  className="w-full accent-[var(--berry)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Warna</span>
                <input
                  type="color"
                  value={watermarkColor}
                  onChange={(e) => setWatermarkColor(e.target.value)}
                  className="block h-10 w-16 rounded-lg border border-[var(--glass-border)]"
                />
              </label>
            </div>
          )}

          {toolId === 'pdf-page-numberer' && (
            <label className="block max-w-xs space-y-1 text-xs font-semibold">
              <span>Awalan Label</span>
              <input
                type="text"
                value={pageNumPrefix}
                onChange={(e) => setPageNumPrefix(e.target.value)}
                className="input-floral w-full"
              />
            </label>
          )}

          {toolId === 'pdf-rotate-crop' && (
            <div className="grid sm:grid-cols-2 gap-4 max-w-md text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Rotasi (derajat)</span>
                <select
                  value={rotateDeg}
                  onChange={(e) => setRotateDeg(Number(e.target.value))}
                  className="input-floral w-full"
                >
                  <option value={0}>0°</option>
                  <option value={90}>90° Searah Jarum Jam</option>
                  <option value={180}>180°</option>
                  <option value={270}>270°</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Crop Margin ({cropMargin} pt)</span>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={cropMargin}
                  onChange={(e) => setCropMargin(Number(e.target.value))}
                  className="input-floral w-full"
                />
              </label>
            </div>
          )}

          {toolId === 'pdf-protect' && (
            <div className="grid sm:grid-cols-2 gap-3 max-w-xl text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Judul Dokumen Baru (kosongkan untuk hapus)</span>
                <input
                  type="text"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  className="input-floral w-full"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Penulis Baru (kosongkan untuk anonim)</span>
                <input
                  type="text"
                  value={metaAuthor}
                  onChange={(e) => setMetaAuthor(e.target.value)}
                  className="input-floral w-full"
                />
              </label>
            </div>
          )}

          {toolId === 'imposer' && (
            <div className="flex gap-3 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" checked={imposeMode === '2up'} onChange={() => setImposeMode('2up')} />
                2-Up (2 halaman per lembar)
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" checked={imposeMode === 'booklet'} onChange={() => setImposeMode('booklet')} />
                Booklet Saddle-Stitch
              </label>
            </div>
          )}

          {toolId === 'pdf-ocr' && (
            <label className="block max-w-xs space-y-1 text-xs font-semibold">
              <span>Bahasa OCR</span>
              <select value={ocrLang} onChange={(e) => setOcrLang(e.target.value)} className="input-floral w-full">
                <option value="eng">Inggris (Cepat)</option>
                <option value="ind">Indonesia</option>
              </select>
            </label>
          )}

          {/* Organiser Visual Grid */}
          {toolId === 'pdf-organiser' && pageThumbs.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {pageThumbs.map((item, pos) => (
                <div
                  key={`${item.index}-${pos}`}
                  className="p-2 rounded-xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] flex flex-col items-center gap-2"
                >
                  <img
                    src={item.thumb}
                    alt={`Halaman ${item.index + 1}`}
                    style={{ transform: `rotate(${item.rot}deg)` }}
                    className="h-28 object-contain rounded bg-white transition-transform"
                  />
                  <span className="text-[11px] font-semibold">Hal {item.index + 1}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={pos === 0}
                      onClick={() =>
                        setPageThumbs((p) => {
                          const c = [...p];
                          [c[pos - 1], c[pos]] = [c[pos], c[pos - 1]];
                          return c;
                        })
                      }
                      aria-label="Geser ke kiri"
                      className="btn-secondary p-1 rounded"
                    >
                      <ArrowUp className="w-3 h-3 -rotate-90" />
                    </button>
                    <button
                      type="button"
                      disabled={pos === pageThumbs.length - 1}
                      onClick={() =>
                        setPageThumbs((p) => {
                          const c = [...p];
                          [c[pos + 1], c[pos]] = [c[pos], c[pos + 1]];
                          return c;
                        })
                      }
                      aria-label="Geser ke kanan"
                      className="btn-secondary p-1 rounded"
                    >
                      <ArrowDown className="w-3 h-3 -rotate-90" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPageThumbs((p) =>
                          p.map((x, i) => (i === pos ? { ...x, rot: (x.rot + 90) % 360 } : x))
                        )
                      }
                      aria-label="Putar 90 derajat"
                      className="btn-secondary p-1 rounded"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPageThumbs((p) => p.filter((_, i) => i !== pos))}
                      aria-label="Hapus halaman"
                      className="btn-secondary p-1 rounded text-[var(--terracotta)]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {toolId !== 'pdf-preflight' && (
            <button
              type="button"
              disabled={busy}
              onClick={handleRun}
              className="btn-primary px-5 py-2.5 rounded-xl text-sm inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              {busy ? 'Memproses...' : 'Jalankan & Unduh'}
            </button>
          )}
        </div>
      )}

      {/* Preflight Report */}
      {preflightInfo && (
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] space-y-3 text-sm">
          <div className="flex flex-wrap gap-6">
            <div>
              <span className="text-xs text-[var(--ink-muted)] block">Total Halaman</span>
              <strong>{preflightInfo.pages.length}</strong>
            </div>
            <div>
              <span className="text-xs text-[var(--ink-muted)] block">Ukuran File</span>
              <strong>{formatBytes(preflightInfo.size)}</strong>
            </div>
            <div>
              <span className="text-xs text-[var(--ink-muted)] block">Judul Metadata</span>
              <strong>{preflightInfo.title}</strong>
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-2">
            {preflightInfo.pages.map((p) => (
              <div key={p.n} className="p-2.5 rounded-lg bg-[var(--surface-solid)] text-xs font-mono-code">
                Hal {p.n}: {p.wMm} × {p.hMm} mm ({p.orient})
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Output Text / Compare */}
      {outputText && (
        <div className={`grid gap-4 ${compareTextB ? 'md:grid-cols-2' : ''}`}>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">{compareTextB ? 'PDF Pertama' : 'Hasil Teks / Markdown'}</span>
              <CopyButton text={outputText} />
            </div>
            <textarea readOnly rows={12} value={outputText} className="input-floral w-full font-mono-code text-xs" />
          </div>
          {compareTextB && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">PDF Kedua</span>
                <CopyButton text={compareTextB} />
              </div>
              <textarea readOnly rows={12} value={compareTextB} className="input-floral w-full font-mono-code text-xs" />
            </div>
          )}
        </div>
      )}

      {status && (
        <p role="status" className="text-xs font-medium text-[var(--sage-ink)] flex items-center gap-1.5">
          <Copy className="w-3.5 h-3.5 hidden" />
          {status}
        </p>
      )}
    </div>
  );
}
