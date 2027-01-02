import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  Download,
  Share2,
  Sparkles,
  QrCode,
  Flower2,
  Check,
  Maximize2,
  Minimize2,
  ExternalLink,
} from 'lucide-react';
import { createFloralQrShortlink } from '../../../lib/api';
import { downloadBlob, encodeSharePayload, isSafeHttpUrl } from '../../../lib/security';
import { useFileTransfer } from '../../../lib/FileTransferContext';
import {
  mountRealisticFloralScene,
  type FloralEngineTheme,
  type FloralSceneController,
} from '../../../lib/floralSceneEngine';
import { CopyButton } from '../../common/CopyButton';

export type FloralThemeConfig = FloralEngineTheme;

export const FLORAL_THEMES: FloralThemeConfig[] = [
  {
    id: 'rose-berry',
    label: 'Mawar Berry Rose',
    flowerType: 'rose',
    petalColors: ['#A23D64', '#BC3F9B', '#E5BED0', '#D26C55'],
    stemColor: '#728252',
    grassColors: ['#8E996E', '#758354', '#A7B385'],
    groundColor: '#FDF9F7',
    qrDarkColor: '#2B1822',
    bgColor: '#FBF0F4',
    causticTint: '#F49FC6',
    sunTint: '#FFE8B6',
  },
  {
    id: 'tulip-magenta',
    label: 'Taman Tulip Magenta',
    flowerType: 'tulip',
    petalColors: ['#BC3F9B', '#E5BED0', '#D26C55', '#A23D64'],
    stemColor: '#728252',
    grassColors: ['#8E996E', '#7A895A', '#A8B58A'],
    groundColor: '#FFFDFB',
    qrDarkColor: '#36132C',
    bgColor: '#F9EDF6',
    causticTint: '#E995D6',
    sunTint: '#FFE8F4',
  },
  {
    id: 'marigold-sunset',
    label: 'Senja Marigold & Terracotta',
    flowerType: 'mixed',
    petalColors: ['#D26C55', '#EDCE62', '#A23D64', '#E5BED0'],
    stemColor: '#788656',
    grassColors: ['#8E996E', '#9BA573', '#6E7C4E'],
    groundColor: '#FFFCF6',
    qrDarkColor: '#311A15',
    bgColor: '#FDF4E9',
    causticTint: '#F5CB6E',
    sunTint: '#FFE4B2',
  },
  {
    id: 'sage-botanical',
    label: 'Botanical Sage & Rose',
    flowerType: 'mixed',
    petalColors: ['#E5BED0', '#A23D64', '#EDCE62', '#8E996E'],
    stemColor: '#637345',
    grassColors: ['#8E996E', '#6D7B4E', '#A9B689'],
    groundColor: '#FAFBF7',
    qrDarkColor: '#202816',
    bgColor: '#F1F5EA',
    causticTint: '#DCE6B8',
    sunTint: '#FFF0C6',
  },
];

interface FloralQrGardenProps {
  initialUrl?: string;
  initialTheme?: string;
  initialTitle?: string;
  readOnlyShare?: boolean;
  immersiveFullscreen?: boolean;
  viewsCount?: number;
}

export function FloralQrGarden({
  initialUrl,
  initialTheme,
  initialTitle,
  readOnlyShare = false,
  immersiveFullscreen = false,
  viewsCount,
}: FloralQrGardenProps) {
  const { consumePendingUrl } = useFileTransfer();
  const [urlInput, setUrlInput] = useState(initialUrl || 'https://nuelz-toolz.vercel.app');
  const [titleInput, setTitleInput] = useState(initialTitle || 'Taman Mawar & Tulip');
  const [themeId, setThemeId] = useState(initialTheme || 'rose-berry');
  const [revealed, setRevealed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(immersiveFullscreen);
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [shareNote, setShareNote] = useState('');

  const mountRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<FloralSceneController | null>(null);
  const revealedRef = useRef(revealed);
  revealedRef.current = revealed;

  useEffect(() => {
    if (!initialUrl) {
      const pending = consumePendingUrl();
      if (pending) setUrlInput(pending);
    }
  }, [initialUrl]);

  // Escape key & iOS body scroll lock while fullscreen portal is open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen && !immersiveFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);

    let prevOverflow = '';
    let prevOverscroll = '';
    if (isFullscreen && !immersiveFullscreen) {
      prevOverflow = document.body.style.overflow;
      prevOverscroll = document.documentElement.style.overscrollBehavior;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overscrollBehavior = 'none';
    }

    return () => {
      window.removeEventListener('keydown', onKey);
      if (isFullscreen && !immersiveFullscreen) {
        document.body.style.overflow = prevOverflow;
        document.documentElement.style.overscrollBehavior = prevOverscroll;
      }
    };
  }, [isFullscreen, immersiveFullscreen]);

  const theme = useMemo(
    () => FLORAL_THEMES.find((t) => t.id === themeId) || FLORAL_THEMES[0],
    [themeId]
  );

  // Sync morph toggle into the live WebGL engine without rebuilding shaders or geometry
  useEffect(() => {
    controllerRef.current?.setRevealed(revealed);
  }, [revealed]);

  // Mount realistic Three.js botanical garden (Procedural Scales, Cloth Sim, SSS, Iridescence,
  // GPU Instancing, Soft Shadows, Floral Caustics, Volumetric Light & Particle System)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const payload = urlInput.trim() || 'https://nuelz-toolz.vercel.app';
    let qrMatrix: { size: number; data: Uint8Array };
    try {
      const qr = QRCode.create(payload, { errorCorrectionLevel: 'H' });
      qrMatrix = { size: qr.modules.size, data: qr.modules.data };
    } catch {
      const qr = QRCode.create('https://nuelz-toolz.vercel.app', { errorCorrectionLevel: 'H' });
      qrMatrix = { size: qr.modules.size, data: qr.modules.data };
    }

    const ctrl = mountRealisticFloralScene(
      container,
      qrMatrix,
      payload,
      theme,
      revealedRef.current
    );
    controllerRef.current = ctrl;

    const syncSize = () => {
      if (!container) return;
      ctrl.resize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    };

    const ro = new ResizeObserver(syncSize);
    ro.observe(container);
    window.addEventListener('resize', syncSize);
    window.visualViewport?.addEventListener('resize', syncSize);

    // Extra delayed resize pass after portal/iOS viewport transition settles
    const tResize = window.setTimeout(syncSize, 120);

    return () => {
      window.clearTimeout(tResize);
      ro.disconnect();
      window.removeEventListener('resize', syncSize);
      window.visualViewport?.removeEventListener('resize', syncSize);
      ctrl.dispose();
      if (controllerRef.current === ctrl) {
        controllerRef.current = null;
      }
    };
  }, [urlInput, theme, isFullscreen]);

  async function handleDownloadPng() {
    const payload = urlInput.trim() || 'https://nuelz-toolz.vercel.app';
    const dataUrl = await QRCode.toDataURL(payload, {
      errorCorrectionLevel: 'H',
      width: 1024,
      margin: 4,
      color: { dark: theme.qrDarkColor, light: '#FFFFFF' },
    });
    const res = await fetch(dataUrl);
    downloadBlob(await res.blob(), `nuelz-floral-qr-${theme.id}.png`);
  }

  async function handleDownloadSvg() {
    const payload = urlInput.trim() || 'https://nuelz-toolz.vercel.app';
    const svg = await QRCode.toString(payload, {
      type: 'svg',
      errorCorrectionLevel: 'H',
      margin: 4,
      color: { dark: theme.qrDarkColor, light: '#FFFFFF' },
    });
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `nuelz-floral-qr-${theme.id}.svg`);
  }

  async function handleCreateShareLink() {
    const target = urlInput.trim();
    if (!target) return;
    setSharing(true);
    setShareNote('');
    const origin = window.location.origin;

    if (isSafeHttpUrl(target)) {
      const saved = await createFloralQrShortlink({
        target_url: target,
        flower_theme: theme.id,
        title: titleInput.trim().slice(0, 100),
      });
      if (saved?.slug) {
        setShareUrl(`${origin}/q/${saved.slug}`);
        setShareNote(
          saved.storage === 'database'
            ? 'Link langsung membuka Taman 3D QR dalam mode layar penuh (disimpan di SQL, tanpa file).'
            : 'Tautan layar penuh siap dibagikan!'
        );
        setSharing(false);
        return;
      }
    }

    const token = encodeSharePayload({ u: target, th: theme.id, ti: titleInput.trim().slice(0, 80) });
    setShareUrl(`${origin}/q/s-${token}`);
    setShareNote('Link layar penuh dibuat langsung di URL (mode stateless tanpa database).');
    setSharing(false);
  }

  function toggleFullscreen() {
    if (immersiveFullscreen) return;
    setIsFullscreen((prev) => !prev);
  }

  const stageViewport = (
    <div
      data-floral-fullscreen={isFullscreen ? 'true' : 'false'}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[9999] w-full h-[100dvh] flex flex-col overflow-hidden'
          : 'relative w-full max-w-full h-[360px] sm:h-[460px] rounded-2xl overflow-hidden border border-[var(--glass-border)] shadow-inner'
      }
      style={{
        backgroundColor: theme.bgColor,
        touchAction: 'manipulation',
      }}
    >
      <div
        onClick={() => setRevealed((r) => !r)}
        role="button"
        tabIndex={0}
        aria-label={revealed ? 'Kembalikan tampilan Taman Bunga 3D' : 'Klik bunga untuk membuka QR Code'}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setRevealed((r) => !r);
          }
        }}
        className="w-full h-full cursor-pointer relative overflow-hidden"
      >
        <div ref={mountRef} className="w-full h-full overflow-hidden" />

        {/* Top Floating Glass Bar (respects iOS notch / Dynamic Island safe area in fullscreen) */}
        <div
          className="absolute left-3 right-3 flex items-center justify-between gap-2 pointer-events-none"
          style={{
            top: isFullscreen ? 'max(0.75rem, env(safe-area-inset-top))' : '0.75rem',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1.5 rounded-xl glass-strong text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5 min-w-0 max-w-[76%]">
            {revealed ? (
              <>
                <QrCode className="w-3.5 h-3.5 text-[var(--berry)] shrink-0" />
                <span className="truncate">Mode Scan QR Aktif — Arahkan kamera HP</span>
              </>
            ) : (
              <>
                <Flower2 className="w-3.5 h-3.5 text-[var(--tulip)] shrink-0" />
                <span className="truncate">
                  {titleInput || 'Sentuh bunga untuk membuka QR'}
                  {typeof viewsCount === 'number' ? ` · ${viewsCount}×` : ''}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
            {!immersiveFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Keluar dari layar penuh' : 'Buka layar penuh'}
                className="p-2.5 rounded-xl glass-strong text-[var(--ink)] hover:text-[var(--berry)] transition-colors cursor-pointer shadow-sm"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Bottom Floating Dock (respects iOS home indicator / Safari bar safe area in fullscreen) */}
        <div
          className="absolute left-3 right-3 flex flex-wrap items-center justify-between gap-2"
          style={{
            bottom: isFullscreen ? 'max(1rem, env(safe-area-inset-bottom))' : '0.75rem',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              className="btn-primary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 shadow-sm"
            >
              {revealed ? <Flower2 className="w-3.5 h-3.5" /> : <QrCode className="w-3.5 h-3.5" />}
              {revealed ? 'Tumbuhkan Bunga' : 'Buka QR Code'}
            </button>

            {isFullscreen && !readOnlyShare && (
              <div className="flex items-center gap-1 p-1 rounded-xl glass-strong">
                {FLORAL_THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    title={th.label}
                    aria-label={th.label}
                    onClick={() => setThemeId(th.id)}
                    className={`w-6 h-6 rounded-lg border-2 cursor-pointer transition-transform ${
                      th.id === theme.id ? 'border-[var(--ink)] scale-110' : 'border-white/70'
                    }`}
                    style={{ backgroundColor: th.petalColors[0] }}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {immersiveFullscreen && isSafeHttpUrl(urlInput) && (
              <a
                href={urlInput}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary px-3 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
              >
                Buka Link
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={handleDownloadPng}
              aria-label="Unduh PNG QR"
              className="glass-strong px-3 py-2 rounded-xl text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Unduh PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (immersiveFullscreen) {
    return stageViewport;
  }

  return (
    <div className="space-y-5 overflow-x-clip">
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 min-w-0 space-y-3">
          {/* When fullscreen is active, portal to document.body to escape .solid-workspace backdrop-filter on iOS Safari */}
          {isFullscreen ? (
            <>
              <div
                className="w-full h-[360px] sm:h-[460px] rounded-2xl border border-dashed border-[var(--glass-border)] flex items-center justify-center text-xs text-[var(--ink-muted)]"
                style={{ backgroundColor: theme.bgColor }}
              >
                Menampilkan Taman 3D dalam mode layar penuh...
              </div>
              {typeof document !== 'undefined' && createPortal(stageViewport, document.body)}
            </>
          ) : (
            stageViewport
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
            >
              {revealed ? <Flower2 className="w-4 h-4" /> : <QrCode className="w-4 h-4" />}
              {revealed ? 'Tumbuhkan Bunga 3D Kembali' : 'Buka QR Code untuk Scan'}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="btn-secondary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[var(--tulip)]" />
              Layar Penuh
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="btn-secondary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              PNG
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="btn-secondary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              SVG
            </button>
          </div>

          <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
            Engine Botani 3D Realistis: kelopak spiral Fibonacci &amp; sisik prosedural, simulasi kain angin (GPU cloth),
            subsurface scattering (SSS), iridescence embun pagi, GPU instancing, soft shadows, kaustik cahaya taman,
            volumetric sunbeams, dan partikel serbuk sari.
          </p>
        </div>

        {!readOnlyShare && (
          <div className="lg:col-span-5 min-w-0 space-y-4 p-4 sm:p-5 rounded-2xl glass-panel">
            <div className="space-y-1.5">
              <label htmlFor="floral-qr-url" className="text-xs font-semibold block">
                Link atau Teks Tujuan QR
              </label>
              <input
                id="floral-qr-url"
                type="text"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setShareUrl('');
                }}
                placeholder="https://instagram.com/namamu"
                className="input-floral w-full"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="floral-qr-title" className="text-xs font-semibold block">
                Judul Kartu Taman (Opsional)
              </label>
              <input
                id="floral-qr-title"
                type="text"
                maxLength={100}
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Undangan / Portofolio / Link Bio"
                className="input-floral w-full"
              />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold block">Pilih Taman Bunga Mawar &amp; Tulip</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FLORAL_THEMES.map((th) => {
                  const active = th.id === theme.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setThemeId(th.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[var(--berry)] bg-[var(--surface-solid)] shadow-sm'
                          : 'border-[var(--glass-border)] bg-[var(--surface-solid)]/60 hover:border-[var(--berry)]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{th.label}</span>
                        {active && <Check className="w-3.5 h-3.5 text-[var(--berry)] shrink-0" />}
                      </div>
                      <div className="flex gap-1.5 mt-2">
                        {th.petalColors.map((col, idx) => (
                          <span
                            key={idx}
                            className="w-4 h-4 rounded-full border border-black/10"
                            style={{ backgroundColor: col }}
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--glass-border)] space-y-2.5">
              <button
                type="button"
                disabled={sharing}
                onClick={handleCreateShareLink}
                className="btn-primary w-full py-2.5 rounded-xl text-sm inline-flex items-center justify-center gap-2"
              >
                <Share2 className="w-4 h-4" />
                {sharing ? 'Membuat Link Layar Penuh...' : 'Buat Link Bagikan Fullscreen'}
              </button>

              {shareUrl && (
                <div className="p-3 rounded-xl bg-[var(--surface-solid)] border border-[var(--berry)]/30 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      value={shareUrl}
                      className="input-floral flex-1 min-w-0 py-1.5 text-xs font-mono-code"
                    />
                    <CopyButton text={shareUrl} />
                  </div>
                  {shareNote && (
                    <p className="text-[11px] text-[var(--sage-ink)] flex items-center gap-1">
                      <Sparkles className="w-3 h-3 shrink-0" />
                      {shareNote}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
