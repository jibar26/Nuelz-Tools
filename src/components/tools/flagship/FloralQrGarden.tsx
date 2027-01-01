import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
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
import { CopyButton } from '../../common/CopyButton';

export interface FloralThemeConfig {
  id: string;
  label: string;
  flowerType: 'rose' | 'tulip' | 'mixed';
  petalColors: string[];
  stemColor: string;
  grassColors: string[];
  groundColor: string;
  qrDarkColor: string;
  bgColor: string;
}

export const FLORAL_THEMES: FloralThemeConfig[] = [
  {
    id: 'rose-berry',
    label: 'Mawar Berry Rose',
    flowerType: 'rose',
    petalColors: ['#A23D64', '#BC3F9B', '#E5BED0', '#D26C55'],
    stemColor: '#768456',
    grassColors: ['#8E996E', '#758354', '#A7B385'],
    groundColor: '#FDF9F7',
    qrDarkColor: '#2B1822',
    bgColor: '#FBF0F4',
  },
  {
    id: 'tulip-magenta',
    label: 'Taman Tulip Magenta',
    flowerType: 'tulip',
    petalColors: ['#BC3F9B', '#E5BED0', '#D26C55', '#A23D64'],
    stemColor: '#768456',
    grassColors: ['#8E996E', '#7A895A', '#A8B58A'],
    groundColor: '#FFFDFB',
    qrDarkColor: '#36132C',
    bgColor: '#F9EDF6',
  },
  {
    id: 'marigold-sunset',
    label: 'Senja Marigold & Terracotta',
    flowerType: 'mixed',
    petalColors: ['#D26C55', '#EDCE62', '#A23D64', '#E5BED0'],
    stemColor: '#7A8759',
    grassColors: ['#8E996E', '#9BA573', '#6E7C4E'],
    groundColor: '#FFFCF6',
    qrDarkColor: '#311A15',
    bgColor: '#FDF4E9',
  },
  {
    id: 'sage-botanical',
    label: 'Botanical Sage & Rose',
    flowerType: 'mixed',
    petalColors: ['#E5BED0', '#A23D64', '#EDCE62', '#8E996E'],
    stemColor: '#667449',
    grassColors: ['#8E996E', '#6D7B4E', '#A9B689'],
    groundColor: '#FAFBF7',
    qrDarkColor: '#202816',
    bgColor: '#F1F5EA',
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

/** Sculpt a smooth organic cupped petal geometry (no blocky boxes!) */
function createOrganicPetalGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.45, 0.25, 0.65, 0.95, 0.32, 1.55);
  shape.bezierCurveTo(0.14, 1.82, -0.14, 1.82, -0.32, 1.55);
  shape.bezierCurveTo(-0.65, 0.95, -0.45, 0.25, 0, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.center();
  // Gently cup the petal along Z
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setZ(i, z + (x * x) * 0.32 - (y * y) * 0.08);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Build a sculpted 3D Rose or Tulip flower head on top of a curved stem */
function buildSculptedFlower(
  kind: 'rose' | 'tulip',
  petalGeo: THREE.BufferGeometry,
  primaryHex: string,
  accentHex: string,
  rand: () => number
): THREE.Group {
  const group = new THREE.Group();
  const matOuter = new THREE.MeshStandardMaterial({ color: primaryHex, roughness: 0.55, metalness: 0.04 });
  const matInner = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.5, metalness: 0.05 });
  const matCore = new THREE.MeshStandardMaterial({ color: '#EDCE62', roughness: 0.45 });

  // Warm Marigold stamen core
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 10), matCore);
  core.position.y = 0.28;
  group.add(core);

  if (kind === 'tulip') {
    // Cupped Tulip: 2 rings of 3 overlapping curved upright petals
    for (let ring = 0; ring < 2; ring++) {
      const petalsInRing = 3;
      for (let i = 0; i < petalsInRing; i++) {
        const a = (i / petalsInRing) * Math.PI * 2 + ring * (Math.PI / 3);
        const p = new THREE.Mesh(petalGeo, ring === 0 ? matInner : matOuter);
        const radius = ring === 0 ? 0.38 : 0.52;
        p.position.set(Math.cos(a) * radius, 0.48 + ring * 0.06, Math.sin(a) * radius);
        p.rotation.y = -a + Math.PI / 2;
        p.rotation.x = ring === 0 ? -0.18 : -0.34;
        p.scale.set(0.76 + rand() * 0.14, 0.92 + rand() * 0.14, 0.85);
        group.add(p);
      }
    }
  } else {
    // Layered Spiral Rose: inner bud (4), mid petals (6), outer bloom (8)
    const rings = [
      { n: 4, r: 0.28, y: 0.38, tilt: -0.25, sc: 0.52, mat: matInner },
      { n: 6, r: 0.54, y: 0.32, tilt: -0.58, sc: 0.72, mat: matOuter },
      { n: 8, r: 0.82, y: 0.22, tilt: -0.96, sc: 0.86, mat: matOuter },
    ];
    rings.forEach((rg, rIdx) => {
      for (let i = 0; i < rg.n; i++) {
        const a = (i / rg.n) * Math.PI * 2 + rIdx * 0.55;
        const p = new THREE.Mesh(petalGeo, rg.mat);
        p.position.set(Math.cos(a) * rg.r, rg.y, Math.sin(a) * rg.r);
        p.rotation.y = -a + Math.PI / 2;
        p.rotation.x = rg.tilt;
        p.scale.setScalar(rg.sc * (0.92 + rand() * 0.16));
        group.add(p);
      }
    });
  }
  return group;
}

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
  const stageRef = useRef<HTMLDivElement>(null);
  const revealedRef = useRef(revealed);
  revealedRef.current = revealed;

  useEffect(() => {
    if (!initialUrl) {
      const pending = consumePendingUrl();
      if (pending) setUrlInput(pending);
    }
  }, [initialUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen && !immersiveFullscreen) {
        setIsFullscreen(false);
      }
    };
    const onFsChange = () => {
      if (!document.fullscreenElement && !immersiveFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [isFullscreen, immersiveFullscreen]);

  const theme = useMemo(
    () => FLORAL_THEMES.find((t) => t.id === themeId) || FLORAL_THEMES[0],
    [themeId]
  );

  // Build Three.js 3D Sculpted Rose & Tulip Garden + Lush Grass + Fine Sub-Tile QR Morph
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
    const half = (size - 1) / 2;
    const rand = seededRand(hashString(payload + theme.id));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme.bgColor);
    scene.fog = new THREE.Fog(theme.bgColor, size * 2.4, size * 5.2);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 460;
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 350);

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight('#ffffff', 0.95);
    scene.add(ambient);
    const hemi = new THREE.HemisphereLight('#fff8f5', '#c8d4b2', 0.65);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight('#fff4e8', 1.35);
    keyLight.position.set(size * 0.85, size * 1.6, size * 0.95);
    scene.add(keyLight);

    // Soft white QR garden terrace (with generous 4-module quiet zone)
    const quietPad = 4;
    const plotSpan = size + quietPad * 2;
    const plotGeo = new THREE.BoxGeometry(plotSpan, 0.6, plotSpan);
    const plotMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 });
    const plotMesh = new THREE.Mesh(plotGeo, plotMat);
    plotMesh.position.y = -0.34;
    scene.add(plotMesh);

    // Botanical sage outer meadow border (outside quiet zone)
    const rimGeo = new THREE.BoxGeometry(plotSpan + 3.4, 0.48, plotSpan + 3.4);
    const rimMat = new THREE.MeshStandardMaterial({ color: theme.grassColors[0], roughness: 0.92 });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.y = -0.52;
    scene.add(rimMesh);

    // Collect dark QR modules
    const darkModules: { x: number; z: number }[] = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (qrMatrix.data[r * size + c]) {
          darkModules.push({ x: c - half, z: r - half });
        }
      }
    }

    // Group holding ALL 3D botanical elements (curved stems, sculpted roses/tulips, lush grass blades, mini buds)
    // Retracts gracefully into the earth when morphing into the flat scannable QR code!
    const gardenGroup = new THREE.Group();
    const petalGeo = createOrganicPetalGeometry();
    const stemMat = new THREE.MeshStandardMaterial({ color: theme.stemColor, roughness: 0.78 });
    const leafShapeGeo = createOrganicPetalGeometry();

    const flowerCount = Math.min(22, Math.max(13, Math.floor(size * 0.58)));
    const flowerAnchors: { x: number; y: number; z: number; radius: number }[] = [];

    for (let i = 0; i < flowerCount; i++) {
      const goldenAngle = i * 2.399963 + rand() * 0.25;
      const dist = Math.sqrt((i + 0.5) / flowerCount) * (size * 0.44);
      const sx = Math.cos(goldenAngle) * dist;
      const sz = Math.sin(goldenAngle) * dist;
      const h = 4.2 + (1 - dist / (size * 0.55)) * 4.5 + rand() * 2.2;
      const leanX = (rand() - 0.5) * 1.6;
      const leanZ = (rand() - 0.5) * 1.6;

      // Graceful curved stem
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, 0, sz),
        new THREE.Vector3(sx + leanX * 0.45, h * 0.52, sz + leanZ * 0.45),
        new THREE.Vector3(sx + leanX, h, sz + leanZ),
      ]);
      const stemMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.16, 6, false), stemMat);
      gardenGroup.add(stemMesh);

      // Pair of curved organic leaves hugging the stem
      const midPt = curve.getPoint(0.45);
      for (let side = -1; side <= 1; side += 2) {
        const leaf = new THREE.Mesh(leafShapeGeo, stemMat);
        leaf.position.set(midPt.x + side * 0.42, midPt.y + side * 0.25, midPt.z);
        leaf.rotation.set(0.45, side > 0 ? 0.5 : -2.6, side * -0.75);
        leaf.scale.set(0.58, 1.05, 0.5);
        gardenGroup.add(leaf);
      }

      // Sculpted 3D Rose or Tulip blossom at the tip
      const fKind: 'rose' | 'tulip' =
        theme.flowerType === 'mixed' ? (i % 2 === 0 ? 'rose' : 'tulip') : theme.flowerType;
      const colPrimary = theme.petalColors[i % theme.petalColors.length];
      const colInner = theme.petalColors[(i + 1) % theme.petalColors.length];
      const bloom = buildSculptedFlower(fKind, petalGeo, colPrimary, colInner, rand);
      bloom.position.set(sx + leanX, h, sz + leanZ);
      const bloomScale = 1.15 + rand() * 0.5;
      bloom.scale.setScalar(bloomScale);
      bloom.rotation.y = rand() * Math.PI * 2;
      gardenGroup.add(bloom);

      flowerAnchors.push({ x: sx + leanX, y: h + 0.5, z: sz + leanZ, radius: 1.5 * bloomScale });
    }

    // Lush 3D miniature grass blades clustered beneath the flowers & along the garden edges!
    const grassCount = 460;
    const grassBladeGeo = new THREE.ConeGeometry(0.11, 1.35, 4);
    grassBladeGeo.translate(0, 0.67, 0);
    const grassMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    const grassInstanced = new THREE.InstancedMesh(grassBladeGeo, grassMat, grassCount);
    const gDummy = new THREE.Object3D();
    const gColors = theme.grassColors.map((hex) => new THREE.Color(hex));

    for (let i = 0; i < grassCount; i++) {
      let gx: number;
      let gz: number;
      if (i < grassCount * 0.62) {
        // Tufts right beneath flower stems
        const anc = flowerAnchors[i % flowerAnchors.length];
        const a = rand() * Math.PI * 2;
        const r = 0.25 + rand() * 2.4;
        gx = Math.max(-half - 2, Math.min(half + 2, anc.x + Math.cos(a) * r));
        gz = Math.max(-half - 2, Math.min(half + 2, anc.z + Math.sin(a) * r));
      } else {
        // Soft grass border around the outer rim
        const side = i % 4;
        const span = plotSpan * 0.5 + 0.4 + rand() * 1.1;
        const along = (rand() - 0.5) * (plotSpan + 2.4);
        gx = side === 0 ? along : side === 1 ? along : side === 2 ? -span : span;
        gz = side === 0 ? -span : side === 1 ? span : along;
      }
      gDummy.position.set(gx, -0.05, gz);
      gDummy.rotation.set((rand() - 0.5) * 0.55, rand() * Math.PI * 2, (rand() - 0.5) * 0.55);
      const gh = 0.55 + rand() * 1.15;
      gDummy.scale.set(0.8 + rand() * 0.6, gh, 0.8 + rand() * 0.6);
      gDummy.updateMatrix();
      grassInstanced.setMatrixAt(i, gDummy.matrix);
      grassInstanced.setColorAt(i, gColors[i % gColors.length]);
    }
    grassInstanced.instanceMatrix.needsUpdate = true;
    if (grassInstanced.instanceColor) grassInstanced.instanceColor.needsUpdate = true;
    gardenGroup.add(grassInstanced);

    // Tiny colorful meadow buds peeking out from the grass
    const miniBudCount = 48;
    const budGeo = new THREE.SphereGeometry(0.18, 7, 7);
    const budMat = new THREE.MeshStandardMaterial({ roughness: 0.5 });
    const budInstanced = new THREE.InstancedMesh(budGeo, budMat, miniBudCount);
    const paletteThree = theme.petalColors.map((h) => new THREE.Color(h));
    for (let i = 0; i < miniBudCount; i++) {
      const anc = flowerAnchors[i % flowerAnchors.length];
      const a = rand() * Math.PI * 2;
      const r = 0.8 + rand() * 2.5;
      gDummy.position.set(
        Math.max(-half - 2, Math.min(half + 2, anc.x + Math.cos(a) * r)),
        0.22 + rand() * 0.35,
        Math.max(-half - 2, Math.min(half + 2, anc.z + Math.sin(a) * r))
      );
      gDummy.rotation.set(0, 0, 0);
      gDummy.scale.setScalar(0.75 + rand() * 0.65);
      gDummy.updateMatrix();
      budInstanced.setMatrixAt(i, gDummy.matrix);
      budInstanced.setColorAt(i, paletteThree[i % paletteThree.length]);
    }
    budInstanced.instanceMatrix.needsUpdate = true;
    if (budInstanced.instanceColor) budInstanced.instanceColor.needsUpdate = true;
    gardenGroup.add(budInstanced);

    scene.add(gardenGroup);

    // QR Micro-Petal Morph Layer: 4 delicate thin sub-petals per dark QR module (2x2 grid)!
    // Tiny & feathery while floating around the flowers, fusing seamlessly into a crisp flat QR code on tap!
    const subsPerModule = 4;
    const totalMicro = darkModules.length * subsPerModule;
    const microGeo = new THREE.BoxGeometry(0.505, 0.06, 0.505);
    const microMat = new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0.03 });
    const microMesh = new THREE.InstancedMesh(microGeo, microMat, totalMicro);

    const startPos = new Float32Array(totalMicro * 3);
    const targetPos = new Float32Array(totalMicro * 3);
    const startRot = new Float32Array(totalMicro * 3);
    const startColors: THREE.Color[] = [];
    const targetColor = new THREE.Color(theme.qrDarkColor);

    const subOffsets: [number, number][] = [
      [-0.25, -0.25],
      [0.25, -0.25],
      [-0.25, 0.25],
      [0.25, 0.25],
    ];

    for (let m = 0; m < darkModules.length; m++) {
      const mod = darkModules[m];
      const anc = flowerAnchors[m % flowerAnchors.length];
      for (let s = 0; s < subsPerModule; s++) {
        const idx = m * subsPerModule + s;
        const a = rand() * Math.PI * 2;
        const r = rand() * anc.radius * 0.95;
        startPos[idx * 3] = anc.x + Math.cos(a) * r;
        startPos[idx * 3 + 1] = anc.y + (rand() - 0.35) * 1.4;
        startPos[idx * 3 + 2] = anc.z + Math.sin(a) * r;

        targetPos[idx * 3] = mod.x + subOffsets[s][0];
        targetPos[idx * 3 + 1] = 0.01;
        targetPos[idx * 3 + 2] = mod.z + subOffsets[s][1];

        startRot[idx * 3] = (rand() - 0.5) * 2.2;
        startRot[idx * 3 + 1] = a;
        startRot[idx * 3 + 2] = (rand() - 0.5) * 2.2;

        startColors.push(paletteThree[Math.floor(rand() * paletteThree.length)].clone());
      }
    }
    scene.add(microMesh);

    const dummy = new THREE.Object3D();
    const workColor = new THREE.Color();
    let morph = revealedRef.current ? 1 : 0;
    let orbitAngle = 0.72;
    let time = 0;
    let rafId = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function animate() {
      rafId = requestAnimationFrame(animate);
      time += 0.018;

      const target = revealedRef.current ? 1 : 0;
      const speed = reducedMotion ? 1 : 0.085;
      morph += (target - morph) * speed;
      if (Math.abs(target - morph) < 0.002) morph = target;

      const eased = morph < 0.5 ? 2 * morph * morph : 1 - Math.pow(-2 * morph + 2, 2) / 2;

      if (!reducedMotion && morph < 0.95) {
        orbitAngle += 0.0028 * (1 - eased);
      }

      // Compute camera framing cleanly for both tall portrait phones (390x844) & landscape desktops
      const aspect = camera.aspect || 1;
      const portraitBoost = aspect < 1 ? 1 / Math.max(0.38, aspect) : 1;
      const isoDist = size * 1.48 * Math.min(2.15, portraitBoost);
      const isoX = Math.cos(orbitAngle) * isoDist;
      const isoZ = Math.sin(orbitAngle) * isoDist;
      const isoY = size * 0.95 * Math.max(1, Math.min(1.65, portraitBoost * 0.85));
      // Guarantee full plotSpan + quiet zone fits inside horizontal FOV on narrow mobile screens
      const topY = size * 1.88 * portraitBoost;

      camera.position.set(
        THREE.MathUtils.lerp(isoX, 0, eased),
        THREE.MathUtils.lerp(isoY, topY, eased),
        THREE.MathUtils.lerp(isoZ, 0.001, eased)
      );
      camera.lookAt(0, THREE.MathUtils.lerp(2.4, 0, eased), 0);

      // Lighting shifts cleanly to flat high-contrast lighting when resolved
      ambient.intensity = THREE.MathUtils.lerp(0.95, 2.35, eased);
      hemi.intensity = THREE.MathUtils.lerp(0.65, 0.2, eased);
      keyLight.intensity = THREE.MathUtils.lerp(1.35, 0.05, eased);

      // Sculpted flowers + grass gracefully tuck down into the soil as QR unfolds
      const gardenScale = Math.max(0.0001, 1 - eased * 1.9);
      gardenGroup.scale.set(gardenScale, gardenScale, gardenScale);
      gardenGroup.visible = gardenScale > 0.01;

      // Micro-petals stay subtle/small in the 3D garden (0.45x) and expand cleanly to 1.0x crisp QR modules!
      const microScale = THREE.MathUtils.lerp(0.42, 1.0, eased);
      for (let i = 0; i < totalMicro; i++) {
        const flutter = reducedMotion ? 0 : Math.sin(time + i * 0.37) * 0.14 * (1 - eased);
        dummy.position.set(
          THREE.MathUtils.lerp(startPos[i * 3], targetPos[i * 3], eased),
          THREE.MathUtils.lerp(startPos[i * 3 + 1] + flutter, targetPos[i * 3 + 1], eased),
          THREE.MathUtils.lerp(startPos[i * 3 + 2], targetPos[i * 3 + 2], eased)
        );
        dummy.rotation.set(
          THREE.MathUtils.lerp(startRot[i * 3], 0, eased),
          THREE.MathUtils.lerp(startRot[i * 3 + 1], 0, eased),
          THREE.MathUtils.lerp(startRot[i * 3 + 2], 0, eased)
        );
        dummy.scale.set(microScale, 1, microScale);
        dummy.updateMatrix();
        microMesh.setMatrixAt(i, dummy.matrix);

        workColor.copy(startColors[i]).lerp(targetColor, eased);
        microMesh.setColorAt(i, workColor);
      }

      microMesh.instanceMatrix.needsUpdate = true;
      if (microMesh.instanceColor) microMesh.instanceColor.needsUpdate = true;

      renderer.render(scene, camera);
    }

    animate();

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(container);

    // Extra delayed resize pass after fullscreen transitions settle on mobile browsers
    const tResize = window.setTimeout(() => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }, 120);

    return () => {
      window.clearTimeout(tResize);
      cancelAnimationFrame(rafId);
      ro.disconnect();
      plotGeo.dispose();
      plotMat.dispose();
      rimGeo.dispose();
      rimMat.dispose();
      petalGeo.dispose();
      leafShapeGeo.dispose();
      stemMat.dispose();
      grassBladeGeo.dispose();
      grassMat.dispose();
      budGeo.dispose();
      budMat.dispose();
      microGeo.dispose();
      microMat.dispose();
      renderer.dispose();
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
    const next = !isFullscreen;
    setIsFullscreen(next);
    if (!next && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }

  const stageViewport = (
    <div
      ref={stageRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 w-full h-[100dvh] flex flex-col overflow-hidden'
          : 'relative w-full max-w-full h-[360px] sm:h-[460px] rounded-2xl overflow-hidden border border-[var(--glass-border)] shadow-inner'
      }
      style={{ backgroundColor: theme.bgColor }}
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

        {/* Top Floating Glass Bar */}
        <div
          className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1.5 rounded-xl glass-strong text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5 min-w-0 max-w-[75%]">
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
                className="p-2 rounded-xl glass-strong text-[var(--ink)] hover:text-[var(--berry)] transition-colors cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Bottom Floating Dock */}
        <div
          className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              className="btn-primary px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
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
          {stageViewport}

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
