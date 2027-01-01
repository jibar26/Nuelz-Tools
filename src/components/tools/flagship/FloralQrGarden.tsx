import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import QRCode from 'qrcode';
import { Download, Share2, Sparkles, QrCode, Flower2, Check } from 'lucide-react';
import { createFloralQrShortlink } from '../../../lib/api';
import { downloadBlob, encodeSharePayload, isSafeHttpUrl } from '../../../lib/security';
import { useFileTransfer } from '../../../lib/FileTransferContext';
import { CopyButton } from '../../common/CopyButton';

export interface FloralThemeConfig {
  id: string;
  label: string;
  flowerType: 'rose' | 'tulip' | 'mixed';
  petalColors: string[];
  stemColor: string;
  groundColor: string;
  qrDarkColor: string;
  bgColor: string;
}

export const FLORAL_THEMES: FloralThemeConfig[] = [
  {
    id: 'rose-berry',
    label: 'Mawar Berry Rose',
    flowerType: 'rose',
    petalColors: ['#A23D64', '#E5BED0', '#BC3F9B', '#EDCE62'],
    stemColor: '#8E996E',
    groundColor: '#FDF8F6',
    qrDarkColor: '#2D1B24',
    bgColor: '#FBF1F5',
  },
  {
    id: 'tulip-magenta',
    label: 'Taman Tulip Magenta',
    flowerType: 'tulip',
    petalColors: ['#BC3F9B', '#E5BED0', '#D26C55', '#EDCE62'],
    stemColor: '#8E996E',
    groundColor: '#FFFDFB',
    qrDarkColor: '#3A1530',
    bgColor: '#F9EEF6',
  },
  {
    id: 'marigold-sunset',
    label: 'Senja Marigold & Terracotta',
    flowerType: 'mixed',
    petalColors: ['#D26C55', '#EDCE62', '#A23D64', '#E5BED0'],
    stemColor: '#8E996E',
    groundColor: '#FFFCF6',
    qrDarkColor: '#341D18',
    bgColor: '#FDF5EB',
  },
  {
    id: 'sage-botanical',
    label: 'Botanical Sage & Rose',
    flowerType: 'mixed',
    petalColors: ['#8E996E', '#E5BED0', '#A23D64', '#EDCE62'],
    stemColor: '#6E7A50',
    groundColor: '#FAFBF7',
    qrDarkColor: '#222A18',
    bgColor: '#F2F5EC',
  },
];

function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

interface FloralQrGardenProps {
  initialUrl?: string;
  initialTheme?: string;
  initialTitle?: string;
  readOnlyShare?: boolean;
}

export function FloralQrGarden({
  initialUrl,
  initialTheme,
  initialTitle,
  readOnlyShare = false,
}: FloralQrGardenProps) {
  const { consumePendingUrl } = useFileTransfer();
  const [urlInput, setUrlInput] = useState(initialUrl || 'https://nuelz-toolz.vercel.app');
  const [titleInput, setTitleInput] = useState(initialTitle || 'Taman Mawar & Tulip');
  const [themeId, setThemeId] = useState(initialTheme || 'rose-berry');
  const [revealed, setRevealed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [shareNote, setShareNote] = useState('');

  const mountRef = useRef<HTMLDivElement>(null);
  const revealedRef = useRef(revealed);
  revealedRef.current = revealed;

  useEffect(() => {
    if (!initialUrl) {
      const pending = consumePendingUrl();
      if (pending) setUrlInput(pending);
    }
  }, [initialUrl]);

  const theme = useMemo(
    () => FLORAL_THEMES.find((t) => t.id === themeId) || FLORAL_THEMES[0],
    [themeId]
  );

  // Build Three.js 3D Rose & Tulip QR Garden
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

    const size = qrMatrix.size;
    const cell = 1;
    const half = (size - 1) / 2;
    const rand = seededRand(hashString(payload + theme.id));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme.bgColor);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 440;
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 300);

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight('#ffffff', 0.9);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight('#fff5ec', 1.25);
    keyLight.position.set(size * 0.8, size * 1.4, size * 0.9);
    scene.add(keyLight);

    // White quiet-zone garden plot
    const quietPad = 4;
    const plotSpan = size + quietPad * 2;
    const plotGeo = new THREE.BoxGeometry(plotSpan, 0.5, plotSpan);
    const plotMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
    const plotMesh = new THREE.Mesh(plotGeo, plotMat);
    plotMesh.position.y = -0.35;
    scene.add(plotMesh);

    // Soft sage botanical grass rim outside quiet zone
    const rimGeo = new THREE.BoxGeometry(plotSpan + 2.2, 0.35, plotSpan + 2.2);
    const rimMat = new THREE.MeshStandardMaterial({ color: theme.stemColor, roughness: 0.9 });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.y = -0.5;
    scene.add(rimMesh);

    // Collect dark modules
    const darkModules: { x: number; z: number }[] = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (qrMatrix.data[r * size + c]) {
          darkModules.push({ x: (c - half) * cell, z: (r - half) * cell });
        }
      }
    }

    // Create 16-24 floral bloom clusters (Roses & Tulips) anchored on the garden
    const stemCount = Math.min(26, Math.max(12, Math.floor(size * 0.65)));
    const stemGroup = new THREE.Group();
    const stemCenters: { x: number; y: number; z: number; radius: number }[] = [];
    const stemMat = new THREE.MeshStandardMaterial({ color: theme.stemColor, roughness: 0.8 });
    const leafGeo = new THREE.ConeGeometry(0.65, 2.2, 5);

    for (let i = 0; i < stemCount; i++) {
      const angle = (i / stemCount) * Math.PI * 2 + rand() * 0.4;
      const dist = (0.14 + rand() * 0.34) * size;
      const sx = Math.cos(angle) * dist;
      const sz = Math.sin(angle) * dist;
      const h = 4.5 + rand() * (size * 0.24);
      const stemGeo = new THREE.CylinderGeometry(0.16, 0.26, h, 7);
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.set(sx, h / 2, sz);
      stem.rotation.z = (rand() - 0.5) * 0.22;
      stem.rotation.x = (rand() - 0.5) * 0.22;
      stemGroup.add(stem);

      // Pair of botanical sage leaves
      const leafL = new THREE.Mesh(leafGeo, stemMat);
      leafL.position.set(sx - 0.55, h * 0.45, sz);
      leafL.rotation.z = 0.85;
      stemGroup.add(leafL);

      const leafR = new THREE.Mesh(leafGeo, stemMat);
      leafR.position.set(sx + 0.55, h * 0.6, sz);
      leafR.rotation.z = -0.85;
      stemGroup.add(leafR);

      stemCenters.push({ x: sx, y: h + 0.8, z: sz, radius: 1.8 + rand() * 1.6 });
    }
    scene.add(stemGroup);

    // Instanced petals — each dark QR module owns one lush petal/tile that starts inside a rose/tulip bloom
    // and smoothly lands flat on its exact dark module at uniform height so phones scan it 100% reliably!
    const count = darkModules.length;
    const petalGeo = new THREE.BoxGeometry(0.99, 0.14, 0.99);
    const petalMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 });
    const instanced = new THREE.InstancedMesh(petalGeo, petalMat, count);

    const startPos = new Float32Array(count * 3);
    const startRot = new Float32Array(count * 3);
    const startScale = new Float32Array(count * 3);
    const startColors: THREE.Color[] = [];
    const targetColor = new THREE.Color(theme.qrDarkColor);
    const palette = theme.petalColors.map((h) => new THREE.Color(h));

    for (let i = 0; i < count; i++) {
      const cluster = stemCenters[i % stemCenters.length];
      const u = rand() * Math.PI * 2;
      const v = rand();

      let px: number;
      let py: number;
      let pz: number;
      if (theme.flowerType === 'tulip' || (theme.flowerType === 'mixed' && i % 2 === 0)) {
        // Cupped Tulip silhouette
        const cupR = cluster.radius * (0.45 + 0.65 * Math.sin(v * Math.PI * 0.85));
        px = cluster.x + Math.cos(u) * cupR;
        py = cluster.y + v * 2.8 - 0.6;
        pz = cluster.z + Math.sin(u) * cupR;
      } else {
        // Layered spiral Rose rosette
        const spiralR = cluster.radius * Math.sqrt(v);
        const spiralA = u + v * 5.2;
        px = cluster.x + Math.cos(spiralA) * spiralR;
        py = cluster.y + (1 - v) * 1.4 + Math.sin(spiralA * 3) * 0.25;
        pz = cluster.z + Math.sin(spiralA) * spiralR;
      }

      startPos[i * 3] = px;
      startPos[i * 3 + 1] = py;
      startPos[i * 3 + 2] = pz;

      startRot[i * 3] = (rand() - 0.5) * 1.6;
      startRot[i * 3 + 1] = u;
      startRot[i * 3 + 2] = (rand() - 0.5) * 1.6;

      startScale[i * 3] = 0.85 + rand() * 0.55;
      startScale[i * 3 + 1] = 1.6 + rand() * 1.4;
      startScale[i * 3 + 2] = 0.85 + rand() * 0.55;

      const c = palette[Math.floor(rand() * palette.length)].clone();
      startColors.push(c);
    }

    scene.add(instanced);

    const dummy = new THREE.Object3D();
    const workColor = new THREE.Color();
    let morph = revealedRef.current ? 1 : 0;
    let orbitAngle = 0.72;
    let rafId = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function animate() {
      rafId = requestAnimationFrame(animate);
      const target = revealedRef.current ? 1 : 0;
      const speed = reducedMotion ? 1 : 0.085;
      morph += (target - morph) * speed;
      if (Math.abs(target - morph) < 0.002) morph = target;

      const eased = morph < 0.5 ? 2 * morph * morph : 1 - Math.pow(-2 * morph + 2, 2) / 2;

      if (!reducedMotion && morph < 0.95) {
        orbitAngle += 0.0032 * (1 - eased);
      }

      // Camera smoothly swings from isometric garden view to straight overhead QR view
      const isoDist = size * 1.48;
      const isoX = Math.cos(orbitAngle) * isoDist;
      const isoZ = Math.sin(orbitAngle) * isoDist;
      const isoY = size * 0.95;

      const topY = size * 1.68;
      camera.position.set(
        THREE.MathUtils.lerp(isoX, 0, eased),
        THREE.MathUtils.lerp(isoY, topY, eased),
        THREE.MathUtils.lerp(isoZ, 0.001, eased)
      );
      camera.lookAt(0, THREE.MathUtils.lerp(2.2, 0, eased), 0);

      // Lighting shifts to flat high-contrast scanner illumination when resolved
      ambient.intensity = THREE.MathUtils.lerp(0.9, 2.35, eased);
      keyLight.intensity = THREE.MathUtils.lerp(1.25, 0.08, eased);

      // Retract stems into garden ground cleanly before halfway
      const stemScale = Math.max(0.0001, 1 - eased * 1.85);
      stemGroup.scale.set(stemScale, stemScale, stemScale);
      stemGroup.visible = stemScale > 0.01;

      for (let i = 0; i < count; i++) {
        const mod = darkModules[i];
        const x = THREE.MathUtils.lerp(startPos[i * 3], mod.x, eased);
        const y = THREE.MathUtils.lerp(startPos[i * 3 + 1], 0.01, eased);
        const z = THREE.MathUtils.lerp(startPos[i * 3 + 2], mod.z, eased);

        dummy.position.set(x, y, z);
        dummy.rotation.set(
          THREE.MathUtils.lerp(startRot[i * 3], 0, eased),
          THREE.MathUtils.lerp(startRot[i * 3 + 1], 0, eased),
          THREE.MathUtils.lerp(startRot[i * 3 + 2], 0, eased)
        );
        dummy.scale.set(
          THREE.MathUtils.lerp(startScale[i * 3], 1, eased),
          THREE.MathUtils.lerp(startScale[i * 3 + 1], 1, eased),
          THREE.MathUtils.lerp(startScale[i * 3 + 2], 1, eased)
        );
        dummy.updateMatrix();
        instanced.setMatrixAt(i, dummy.matrix);

        workColor.copy(startColors[i]).lerp(targetColor, eased);
        instanced.setColorAt(i, workColor);
      }

      instanced.instanceMatrix.needsUpdate = true;
      if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;

      renderer.render(scene, camera);
    }

    animate();

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 440;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      plotGeo.dispose();
      plotMat.dispose();
      rimGeo.dispose();
      rimMat.dispose();
      petalGeo.dispose();
      petalMat.dispose();
      stemMat.dispose();
      leafGeo.dispose();
      renderer.dispose();
    };
  }, [urlInput, theme]);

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
            ? 'Shortlink tersimpan di database SQL (hanya link & tema bunga, tanpa file).'
            : 'Tautan interaktif siap dibagikan!'
        );
        setSharing(false);
        return;
      }
    }

    // Stateless fallback encoding directly in URL (works 100% offline/without DB too!)
    const token = encodeSharePayload({ u: target, th: theme.id, ti: titleInput.trim().slice(0, 80) });
    setShareUrl(`${origin}/q/s-${token}`);
    setShareNote('Tautan interaktif dibuat langsung di URL (mode stateless tanpa database).');
    setSharing(false);
  }

  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Interactive 3D Viewport */}
        <div className="lg:col-span-7 space-y-3">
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
            className="relative w-full h-[380px] sm:h-[440px] rounded-2xl overflow-hidden border border-[var(--glass-border)] shadow-inner cursor-pointer group"
          >
            <div ref={mountRef} className="w-full h-full" />

            <div className="pointer-events-none absolute top-3 left-3 px-3 py-1.5 rounded-xl glass-strong text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
              {revealed ? (
                <>
                  <QrCode className="w-3.5 h-3.5 text-[var(--berry)]" />
                  Mode Scan QR Aktif — Arahkan kamera HP Anda
                </>
              ) : (
                <>
                  <Flower2 className="w-3.5 h-3.5 text-[var(--tulip)]" />
                  Sentuh taman bunga untuk membuka QR Code
                </>
              )}
            </div>

            {titleInput && (
              <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex justify-between items-center">
                <span className="px-3 py-1 rounded-xl glass-strong text-xs font-medium truncate max-w-[70%]">
                  {titleInput}
                </span>
                <span className="px-3 py-1 rounded-xl bg-[var(--berry)] text-white text-xs font-semibold">
                  {revealed ? 'Tampilkan Bunga' : 'Buka QR'}
                </span>
              </div>
            )}
          </div>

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
              onClick={handleDownloadPng}
              className="btn-secondary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh QR PNG
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="btn-secondary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh SVG
            </button>
          </div>
        </div>

        {/* Controls Panel */}
        {!readOnlyShare && (
          <div className="lg:col-span-5 space-y-4 p-5 rounded-2xl bg-[var(--canvas-alt)] border border-[var(--glass-border)]">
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
                        {active && <Check className="w-3.5 h-3.5 text-[var(--berry)]" />}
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
                {sharing ? 'Membuat Link Interaktif...' : 'Buat Link Bagikan Taman 3D'}
              </button>

              {shareUrl && (
                <div className="p-3 rounded-xl bg-[var(--surface-solid)] border border-[var(--berry)]/30 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      value={shareUrl}
                      className="input-floral flex-1 py-1.5 text-xs font-mono-code"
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
