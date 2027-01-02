import * as THREE from 'three';

export interface FloralEngineTheme {
  id: string;
  label: string;
  flowerType: 'rose' | 'tulip' | 'mixed';
  petalColors: string[];
  stemColor: string;
  grassColors: string[];
  groundColor: string;
  qrDarkColor: string;
  bgColor: string;
  causticTint: string;
  sunTint: string;
}

export interface FloralSceneController {
  setRevealed: (revealed: boolean) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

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

/**
 * Create a lightweight procedural studio greenhouse environment map via PMREMGenerator
 * so MeshPhysicalMaterial iridescence, clearcoat dew drops, and velvety sheen reflect realistically.
 */
function createGreenhouseEnvMap(renderer: THREE.WebGLRenderer, tintHex: string): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(tintHex);

  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color('#FFF8F0') },
      uMid: { value: new THREE.Color(tintHex) },
      uBot: { value: new THREE.Color('#DCE3CC') },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      varying vec3 vPos;
      void main() {
        float h = vPos.y;
        vec3 col = h > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.85, h)) : mix(uMid, uBot, smoothstep(0.0, 0.7, -h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Warm sun panel & soft pink bounce panels for specular iridescence highlights
  const panelGeo = new THREE.PlaneGeometry(12, 12);
  const sunPanel = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ color: '#FFF4D6' }));
  sunPanel.position.set(10, 12, 8);
  sunPanel.lookAt(0, 0, 0);
  envScene.add(sunPanel);

  const roseBounce = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ color: '#F3D2E2' }));
  roseBounce.position.set(-10, 5, -8);
  roseBounce.lookAt(0, 0, 0);
  envScene.add(roseBounce);

  const envRT = pmrem.fromScene(envScene, 0.04);
  domeGeo.dispose();
  domeMat.dispose();
  panelGeo.dispose();
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Procedurally synthesize botanical petal micro-veins + velvety cellular scale bump/color textures.
 */
function createProceduralPetalTextures(): { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;

  // Smooth base-to-tip botanical translucency gradient (deeper near stem base, luminous at edge)
  const grad = cCtx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0, '#D4B8C4');
  grad.addColorStop(0.28, '#F4EAEF');
  grad.addColorStop(0.75, '#FFFFFF');
  grad.addColorStop(1, '#FFF9FB');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  // Delicate radiating botanical veins
  cCtx.strokeStyle = 'rgba(130, 70, 95, 0.14)';
  for (let i = -9; i <= 9; i++) {
    cCtx.lineWidth = i === 0 ? 1.8 : 0.9;
    cCtx.beginPath();
    cCtx.moveTo(size / 2 + i * 3, size);
    cCtx.quadraticCurveTo(
      size / 2 + i * 11,
      size * 0.52,
      size / 2 + i * 16,
      size * 0.04
    );
    cCtx.stroke();
  }

  // Procedural micro-scales bump map (velvety epidermal cells + radial ribs)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  bCtx.strokeStyle = 'rgba(225,225,225,0.45)';
  for (let i = -10; i <= 10; i++) {
    bCtx.lineWidth = i === 0 ? 3 : 1.4;
    bCtx.beginPath();
    bCtx.moveTo(size / 2 + i * 2.5, size);
    bCtx.quadraticCurveTo(size / 2 + i * 10, size * 0.55, size / 2 + i * 15, 0);
    bCtx.stroke();
  }

  // Subtle cellular velvet micro-scales
  for (let y = 0; y < size; y += 6) {
    for (let x = 0; x < size; x += 6) {
      const v = 118 + (((x * 19 + y * 37) % 23) - 11);
      bCtx.fillStyle = `rgba(${v},${v},${v},0.22)`;
      bCtx.fillRect(x, y, 4, 4);
    }
  }

  const colorMap = new THREE.CanvasTexture(colCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return { colorMap, bumpMap };
}

/**
 * Create a high-detail double-curved botanical petal mesh with UV.y = 0 at attachment base and UV.y = 1 at tip
 * so the GPU cloth-simulation shader anchors the base and flutters the ruffled edge realistically!
 */
function createRealisticPetalGeometry(kind: 'rose' | 'tulip'): THREE.BufferGeometry {
  const segX = 10;
  const segY = 12;
  const geo = new THREE.PlaneGeometry(1, 1, segX, segY);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i); // 0..1 across width
    const v = uv.getY(i); // 0..1 base to tip
    const nx = (u - 0.5) * 2; // -1..1

    let widthProfile: number;
    let cupZ: number;
    let tipCurlZ: number;
    let heightScale: number;

    if (kind === 'rose') {
      // Broad heart-like rose petal with gently recurved velvety lip at the tip
      widthProfile = Math.pow(Math.sin(Math.pow(v, 0.72) * Math.PI), 0.78) * 0.78;
      // Subtle central heart cleft at the very tip
      const cleft = v > 0.88 ? Math.cos(nx * Math.PI) * (v - 0.88) * 0.35 : 0;
      const y = (v - cleft) * 1.48;
      cupZ = -(1 - nx * nx) * Math.sin(v * Math.PI) * 0.34;
      tipCurlZ = Math.pow(Math.max(0, v - 0.58), 2.1) * 0.95;
      // Organic ruffled edge micro-wave
      const ruffle = Math.sin(nx * 4.5 + v * 3.0) * 0.03 * v;
      pos.setXYZ(i, nx * widthProfile, y, cupZ + tipCurlZ + ruffle);
    } else {
      // Tall, sculpted, deeply cupped tulip petal curving inward like a silk chalice
      heightScale = 1.95;
      widthProfile = Math.pow(Math.sin(Math.pow(v, 0.8) * Math.PI), 0.85) * 0.64;
      cupZ = -(1 - nx * nx) * Math.sin(v * Math.PI) * 0.42;
      // Tulip petals curve inward toward the blossom center
      tipCurlZ = -Math.pow(v, 1.85) * 0.52;
      pos.setXYZ(i, nx * widthProfile, v * heightScale, cupZ + tipCurlZ);
    }
  }

  geo.computeVertexNormals();
  return geo;
}

/** Create curved botanical leaf geometry anchored at y=0 */
function createRealisticLeafGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 6, 10);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = (uv.getX(i) - 0.5) * 2;
    const v = uv.getY(i);
    const width = Math.sin(Math.pow(v, 0.68) * Math.PI) * 0.46;
    const archZ = -Math.pow(v, 1.7) * 0.72 + Math.abs(nx) * 0.08 * Math.sin(v * Math.PI);
    pos.setXYZ(i, nx * width, v * 2.2, archZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Create curved 3D blade of grass anchored at y=0 */
function createGrassBladeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.14, 1.35, 1, 5);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const v = uv.getY(i);
    const x = pos.getX(i) * (1 - v * 0.88); // Taper to sharp botanical tip
    const y = v * 1.35;
    const bendZ = Math.pow(v, 2.0) * 0.38;
    pos.setXYZ(i, x, y, bendZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Inject GPU Cloth Simulation (multi-harmonic wind flutter) + Subsurface Scattering (SSS) glow
 * directly into Three.js MeshPhysicalMaterial via onBeforeCompile!
 */
function enhanceBotanicalMaterial(
  mat: THREE.MeshPhysicalMaterial,
  uniformsRef: { uTime: { value: number }; uSunDir: { value: THREE.Vector3 }; uSssColor: { value: THREE.Color } },
  windAmp: number,
  sssStrength: number
) {
  mat.customProgramCacheKey = () => `floral-botanical-${windAmp.toFixed(4)}-${sssStrength.toFixed(3)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniformsRef.uTime;
    shader.uniforms.uSunDir = uniformsRef.uSunDir;
    shader.uniforms.uSssColor = uniformsRef.uSssColor;

    shader.vertexShader =
      `
      uniform float uTime;
      varying float vPetalTip;
      varying vec3 vWorldPosCustom;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vPetalTip = uv.y;
      // GPU Cloth Simulation: base anchored (uv.y == 0), edge & tip flutter in gentle breeze
      vec4 instOrigin = vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        instOrigin = instanceMatrix * instOrigin;
      #endif
      float phase = instOrigin.x * 0.45 + instOrigin.z * 0.37 + position.x * 2.4;
      float clothWeight = pow(clamp(uv.y, 0.0, 1.0), 1.65);
      float wave1 = sin(uTime * 1.9 + phase) * ${windAmp.toFixed(4)};
      float wave2 = cos(uTime * 3.4 + phase * 1.7 + uv.x * 3.1) * ${(windAmp * 0.38).toFixed(4)};
      transformed.z += (wave1 + wave2) * clothWeight;
      transformed.x += sin(uTime * 1.3 + phase * 0.8) * ${(windAmp * 0.35).toFixed(4)} * clothWeight;
      `
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vec4 wpCustom = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wpCustom = instanceMatrix * wpCustom;
      #endif
      wpCustom = modelMatrix * wpCustom;
      vWorldPosCustom = wpCustom.xyz;
      `
    );

    shader.fragmentShader =
      `
      uniform vec3 uSunDir;
      uniform vec3 uSssColor;
      varying float vPetalTip;
      varying vec3 vWorldPosCustom;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      // Physically-inspired Backlit Subsurface Scattering (SSS) through translucent petals
      vec3 viewDirCustom = normalize(cameraPosition - vWorldPosCustom);
      float backLight = pow(clamp(dot(viewDirCustom, -normalize(uSunDir)), 0.0, 1.0), 2.6);
      float wrapDiffuse = clamp((dot(normalize(normal), normalize(uSunDir)) + 0.55) / 1.55, 0.0, 1.0);
      float thickness = mix(0.28, 1.0, smoothstep(0.15, 0.95, vPetalTip));
      vec3 sssGlow = uSssColor * (backLight * 0.72 + wrapDiffuse * 0.24) * thickness * ${sssStrength.toFixed(3)};
      gl_FragColor.rgb += sssGlow;
      #include <dithering_fragment>
      `
    );
  };
}

/**
 * Create the complete realistic Three.js Floral 3D QR Garden scene.
 */
export function mountRealisticFloralScene(
  container: HTMLDivElement,
  qrMatrix: { size: number; data: Uint8Array },
  payload: string,
  theme: FloralEngineTheme,
  initialRevealed: boolean
): FloralSceneController {
  const size = qrMatrix.size;
  const half = (size - 1) / 2;
  const rand = seededRand(hashString(payload + theme.id));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.bgColor);
  scene.fog = new THREE.FogExp2(theme.bgColor, 0.0085);

  const initW = container.clientWidth || 360;
  const initH = container.clientHeight || 420;
  const camera = new THREE.PerspectiveCamera(35, initW / Math.max(1, initH), 0.1, 400);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(initW, initH, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  // Studio greenhouse environment reflection map (powers iridescence, dew clearcoat, velvety sheen)
  const envMap = createGreenhouseEnvMap(renderer, theme.bgColor);
  scene.environment = envMap;

  // Lighting rig: Ambient + Hemisphere + Soft-Shadow Sun Key + Warm Rim Backlight for SSS
  const ambient = new THREE.AmbientLight('#ffffff', 0.65);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight('#FFFBF5', '#C2CEAA', 0.72);
  scene.add(hemi);

  const sunDirVec = new THREE.Vector3(0.55, 1.0, 0.58).normalize();
  const keyLight = new THREE.DirectionalLight('#FFF3E0', 1.85);
  keyLight.position.copy(sunDirVec).multiplyScalar(size * 1.65);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  const shadowExtent = size * 0.9;
  keyLight.shadow.camera.left = -shadowExtent;
  keyLight.shadow.camera.right = shadowExtent;
  keyLight.shadow.camera.top = shadowExtent;
  keyLight.shadow.camera.bottom = -shadowExtent;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = size * 4.5;
  keyLight.shadow.bias = -0.0008;
  keyLight.shadow.radius = 4;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(theme.sunTint, 0.75);
  rimLight.position.set(-size * 0.9, size * 0.85, -size * 0.9);
  scene.add(rimLight);

  // Shared GPU shader uniforms
  const sharedUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: sunDirVec.clone() },
    uSssColor: { value: new THREE.Color(theme.causticTint) },
  };

  // Garden terrace plot (receives soft shadows in 3D mode, crisp white quiet zone in QR scan mode)
  const quietPad = 4;
  const plotSpan = size + quietPad * 2;
  const plotGeo = new THREE.BoxGeometry(plotSpan, 0.7, plotSpan);
  const plotMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.92, metalness: 0.0 });
  const plotMesh = new THREE.Mesh(plotGeo, plotMat);
  plotMesh.position.y = -0.36;
  plotMesh.receiveShadow = true;
  scene.add(plotMesh);

  // Outer botanical sage frame terrace
  const rimGeo = new THREE.BoxGeometry(plotSpan + 3.6, 0.56, plotSpan + 3.6);
  const rimMat = new THREE.MeshStandardMaterial({ color: theme.grassColors[0], roughness: 0.9 });
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.position.y = -0.54;
  rimMesh.receiveShadow = true;
  scene.add(rimMesh);

  // ========== FLORAL CAUSTICS SHADER OVERLAY ON GARDEN TERRACE ==========
  const causticGeo = new THREE.PlaneGeometry(plotSpan - 0.6, plotSpan - 0.6);
  const causticUniforms = {
    uTime: sharedUniforms.uTime,
    uOpacity: { value: 0.34 },
    uColorA: { value: new THREE.Color(theme.causticTint) },
    uColorB: { value: new THREE.Color(theme.sunTint) },
  };
  const causticMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: causticUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      float causticPattern(vec2 p, float t) {
        vec2 i = p;
        float c = 0.0;
        float inten = 0.05;
        for (int n = 0; n < 3; n++) {
          float tn = t * (0.45 - 0.12 * float(n));
          i = p + vec2(cos(tn - i.x) + sin(tn + i.y), sin(tn - i.y) + cos(tn + i.x));
          c += 1.0 / max(0.06, length(vec2(p.x / (sin(i.x + tn) / inten), p.y / (cos(i.y + tn) / inten))));
        }
        c /= 3.0;
        return pow(clamp(1.22 - c * 0.015, 0.0, 1.0), 4.0);
      }
      void main() {
        vec2 centered = (vUv - 0.5) * 2.0;
        float radialFade = 1.0 - smoothstep(0.45, 0.98, length(centered));
        float wave = sin(vUv.x * 16.0 + uTime * 0.8) * cos(vUv.y * 16.0 - uTime * 0.6);
        float c1 = causticPattern(vUv * 4.2, uTime);
        float glow = clamp(c1 * 0.85 + max(0.0, wave) * 0.18, 0.0, 1.0) * radialFade;
        vec3 col = mix(uColorA, uColorB, clamp(vUv.x * 0.6 + vUv.y * 0.4, 0.0, 1.0));
        gl_FragColor = vec4(col, glow * uOpacity);
      }
    `,
  });
  const causticMesh = new THREE.Mesh(causticGeo, causticMat);
  causticMesh.rotation.x = -Math.PI / 2;
  causticMesh.position.y = 0.006;
  scene.add(causticMesh);

  // ========== VOLUMETRIC LIGHT SHAFTS (MORNING GREENHOUSE SUNBEAMS) ==========
  const volGroup = new THREE.Group();
  const volUniforms = {
    uTime: sharedUniforms.uTime,
    uOpacity: { value: 0.16 },
    uColor: { value: new THREE.Color(theme.sunTint) },
  };
  const volGeo = new THREE.CylinderGeometry(size * 0.18, size * 0.48, size * 1.9, 20, 1, true);
  const volMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: volUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        float fresnel = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 1.6);
        float vertical = smoothstep(0.0, 0.32, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
        float shimmer = 0.85 + 0.15 * sin(vUv.x * 18.0 + uTime * 0.9);
        float alpha = fresnel * vertical * shimmer * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const beamOffsets = [
    { x: -size * 0.18, z: -size * 0.1, rotZ: -0.36, rotX: 0.24 },
    { x: size * 0.12, z: size * 0.08, rotZ: -0.34, rotX: 0.22 },
    { x: size * 0.0, z: -size * 0.22, rotZ: -0.38, rotX: 0.26 },
  ];
  beamOffsets.forEach((b) => {
    const beam = new THREE.Mesh(volGeo, volMat);
    beam.position.set(b.x, size * 0.72, b.z);
    beam.rotation.set(b.rotX, 0, b.rotZ);
    volGroup.add(beam);
  });
  scene.add(volGroup);

  // ========== COLLECT QR MODULES ==========
  const darkModules: { x: number; z: number }[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (qrMatrix.data[r * size + c]) {
        darkModules.push({ x: c - half, z: r - half });
      }
    }
  }

  // ========== GARDEN GROUP: GPU-INSTANCED REALISTIC ROSES, TULIPS, LEAVES, GRASS & DEW ==========
  const gardenGroup = new THREE.Group();
  const { colorMap: petalColorMap, bumpMap: petalBumpMap } = createProceduralPetalTextures();

  // PBR Botanical Petal Materials: Iridescence + Velvet Sheen + Micro-Veins + Cloth Sim + Backlit SSS
  const rosePetalMat = new THREE.MeshPhysicalMaterial({
    map: petalColorMap,
    bumpMap: petalBumpMap,
    bumpScale: 0.04,
    roughness: 0.44,
    metalness: 0.02,
    sheen: 0.9,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color('#FFF1F6'),
    iridescence: 0.62,
    iridescenceIOR: 1.36,
    iridescenceThicknessRange: [140, 420],
    clearcoat: 0.16,
    clearcoatRoughness: 0.38,
    side: THREE.DoubleSide,
  });
  enhanceBotanicalMaterial(rosePetalMat, sharedUniforms, 0.075, 0.42);

  const tulipPetalMat = new THREE.MeshPhysicalMaterial({
    map: petalColorMap,
    bumpMap: petalBumpMap,
    bumpScale: 0.032,
    roughness: 0.34,
    metalness: 0.03,
    sheen: 0.72,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color('#FFF7EA'),
    iridescence: 0.78,
    iridescenceIOR: 1.4,
    iridescenceThicknessRange: [160, 480],
    clearcoat: 0.28,
    clearcoatRoughness: 0.26,
    side: THREE.DoubleSide,
  });
  enhanceBotanicalMaterial(tulipPetalMat, sharedUniforms, 0.06, 0.48);

  const leafMat = new THREE.MeshPhysicalMaterial({
    color: '#FFFFFF',
    bumpMap: petalBumpMap,
    bumpScale: 0.03,
    roughness: 0.56,
    metalness: 0.02,
    sheen: 0.35,
    sheenColor: new THREE.Color('#DCE8C4'),
    iridescence: 0.22,
    side: THREE.DoubleSide,
  });
  enhanceBotanicalMaterial(leafMat, sharedUniforms, 0.095, 0.22);

  const stemMat = new THREE.MeshStandardMaterial({
    color: theme.stemColor,
    roughness: 0.72,
    metalness: 0.02,
  });

  // Plan flower placements (Golden-angle phyllotaxis meadow distribution)
  const flowerCount = Math.min(20, Math.max(13, Math.floor(size * 0.56)));
  interface FlowerMeta {
    x: number;
    y: number;
    z: number;
    radius: number;
    kind: 'rose' | 'tulip';
    scale: number;
    colA: THREE.Color;
    colB: THREE.Color;
    yaw: number;
  }
  const flowers: FlowerMeta[] = [];
  const paletteThree = theme.petalColors.map((h) => new THREE.Color(h));

  // Build curved stems + collect matrices for GPU-instanced petals, leaves, calyx scales, stamens & dew
  const roseMatrices: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  const tulipMatrices: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  const leafMatrices: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  const stamenMatrices: THREE.Matrix4[] = [];
  const dewMatrices: THREE.Matrix4[] = [];

  const dummy = new THREE.Object3D();
  const childDummy = new THREE.Object3D();
  const parentMat = new THREE.Matrix4();
  const stemGeos: THREE.BufferGeometry[] = [];
  const leafColBase = new THREE.Color(theme.stemColor);
  const leafColLight = new THREE.Color(theme.grassColors[2] || theme.grassColors[0]);

  for (let i = 0; i < flowerCount; i++) {
    const goldenAngle = i * 2.399963 + rand() * 0.22;
    const dist = Math.sqrt((i + 0.45) / flowerCount) * (size * 0.43);
    const sx = Math.cos(goldenAngle) * dist;
    const sz = Math.sin(goldenAngle) * dist;
    const h = 4.6 + (1 - dist / (size * 0.55)) * 4.4 + rand() * 2.0;
    const leanX = (rand() - 0.5) * 1.9;
    const leanZ = (rand() - 0.5) * 1.9;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, -0.05, sz),
      new THREE.Vector3(sx + leanX * 0.42, h * 0.52, sz + leanZ * 0.42),
      new THREE.Vector3(sx + leanX, h, sz + leanZ),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 12, 0.15, 7, false);
    stemGeos.push(tubeGeo);
    const stemMesh = new THREE.Mesh(tubeGeo, stemMat);
    stemMesh.castShadow = true;
    stemMesh.receiveShadow = true;
    gardenGroup.add(stemMesh);

    // 2–3 lush botanical leaves along the curved stem
    for (let lIdx = 0; lIdx < 3; lIdx++) {
      const t = 0.28 + lIdx * 0.22;
      const pt = curve.getPoint(t);
      const sideAngle = goldenAngle + lIdx * 2.15 + rand() * 0.4;
      dummy.position.copy(pt);
      dummy.rotation.set(0.52 + rand() * 0.25, sideAngle, 0);
      const lScale = 0.9 + rand() * 0.55;
      dummy.scale.set(lScale, lScale * 1.15, lScale);
      dummy.updateMatrix();
      leafMatrices.push({
        m: dummy.matrix.clone(),
        c: leafColBase.clone().lerp(leafColLight, rand() * 0.55),
      });
    }

    const kind: 'rose' | 'tulip' =
      theme.flowerType === 'mixed' ? (i % 2 === 0 ? 'rose' : 'tulip') : theme.flowerType;
    const fScale = 1.08 + rand() * 0.44;
    const colA = paletteThree[i % paletteThree.length].clone();
    const colB = paletteThree[(i + 1) % paletteThree.length].clone();
    const headX = sx + leanX;
    const headY = h;
    const headZ = sz + leanZ;
    const yaw = rand() * Math.PI * 2;

    flowers.push({ x: headX, y: headY, z: headZ, radius: 1.65 * fScale, kind, scale: fScale, colA, colB, yaw });

    // Flower head base transform (gently tilted outward toward the sun)
    dummy.position.set(headX, headY, headZ);
    dummy.rotation.set((rand() - 0.5) * 0.28, yaw, (rand() - 0.5) * 0.28);
    dummy.scale.setScalar(fScale);
    dummy.updateMatrix();
    parentMat.copy(dummy.matrix);

    // Golden stamen center
    childDummy.position.set(0, 0.24, 0);
    childDummy.rotation.set(0, 0, 0);
    childDummy.scale.setScalar(0.36);
    childDummy.updateMatrix();
    stamenMatrices.push(parentMat.clone().multiply(childDummy.matrix));

    // Procedural sepal calyx scales cupping the underside of every blossom
    for (let sp = 0; sp < 5; sp++) {
      const a = (sp / 5) * Math.PI * 2;
      childDummy.position.set(Math.cos(a) * 0.14, -0.05, Math.sin(a) * 0.14);
      childDummy.rotation.set(1.25, -a + Math.PI / 2, 0);
      childDummy.scale.set(0.45, 0.42, 0.45);
      childDummy.updateMatrix();
      leafMatrices.push({
        m: parentMat.clone().multiply(childDummy.matrix),
        c: leafColBase.clone(),
      });
    }

    if (kind === 'rose') {
      // Procedural Fibonacci Phyllotaxis Rose Scales (22 overlapping petals in golden-angle spiral!)
      const totalRosePetals = 22;
      for (let p = 0; p < totalRosePetals; p++) {
        const frac = p / (totalRosePetals - 1); // 0 = tight center bud, 1 = wide outer petal
        const angle = p * 2.399963; // 137.508° Fibonacci golden angle
        const r = 0.08 + Math.pow(frac, 0.85) * 0.68;
        const py = 0.26 - frac * 0.22;
        const tiltOut = 0.18 + Math.pow(frac, 1.15) * 1.08;
        const pScale = 0.42 + frac * 0.72;

        childDummy.position.set(Math.cos(angle) * r, py, Math.sin(angle) * r);
        childDummy.rotation.set(0, -angle + Math.PI / 2, 0);
        childDummy.rotateX(tiltOut);
        childDummy.scale.set(pScale * 1.08, pScale, pScale);
        childDummy.updateMatrix();

        // Rich inner-to-outer color depth (deeper heart, softer luminous outer petals)
        const pColor = colA.clone().lerp(colB, frac * 0.65);
        pColor.offsetHSL(0, (0.5 - frac) * 0.08, (frac - 0.35) * 0.12);
        roseMatrices.push({ m: parentMat.clone().multiply(childDummy.matrix), c: pColor });

        // Morning dew drop glistening on select outer petals
        if (p === 16 || p === 20) {
          childDummy.position.set(Math.cos(angle) * (r + 0.55), py + 0.52, Math.sin(angle) * (r + 0.55));
          childDummy.rotation.set(0, 0, 0);
          childDummy.scale.setScalar(0.08 + rand() * 0.05);
          childDummy.updateMatrix();
          dewMatrices.push(parentMat.clone().multiply(childDummy.matrix));
        }
      }
    } else {
      // Sculpted Realistic Tulip Chalice: 2 staggered rings of 3 tall cupped silk petals
      for (let ring = 0; ring < 2; ring++) {
        for (let k = 0; k < 3; k++) {
          const angle = (k / 3) * Math.PI * 2 + ring * (Math.PI / 3);
          const r = ring === 0 ? 0.24 : 0.38;
          const tiltOut = ring === 0 ? 0.22 : 0.38;
          const pScale = ring === 0 ? 0.92 : 1.04;

          childDummy.position.set(Math.cos(angle) * r, 0.02, Math.sin(angle) * r);
          childDummy.rotation.set(0, -angle + Math.PI / 2, 0);
          childDummy.rotateX(tiltOut);
          childDummy.scale.set(pScale, pScale * 1.06, pScale);
          childDummy.updateMatrix();

          const pColor = (ring === 0 ? colB : colA).clone();
          pColor.offsetHSL(0, 0.04, ring === 0 ? 0.05 : -0.02);
          tulipMatrices.push({ m: parentMat.clone().multiply(childDummy.matrix), c: pColor });
        }
      }
      // Dew drop on tulip rim
      childDummy.position.set(0.32, 1.05, 0.18);
      childDummy.rotation.set(0, 0, 0);
      childDummy.scale.setScalar(0.09);
      childDummy.updateMatrix();
      dewMatrices.push(parentMat.clone().multiply(childDummy.matrix));
    }
  }

  // GPU Instanced Rose Petals
  const roseGeo = createRealisticPetalGeometry('rose');
  const roseInst = new THREE.InstancedMesh(roseGeo, rosePetalMat, Math.max(1, roseMatrices.length));
  roseInst.castShadow = true;
  roseInst.receiveShadow = true;
  roseMatrices.forEach((item, idx) => {
    roseInst.setMatrixAt(idx, item.m);
    roseInst.setColorAt(idx, item.c);
  });
  roseInst.count = roseMatrices.length;
  roseInst.instanceMatrix.needsUpdate = true;
  if (roseInst.instanceColor) roseInst.instanceColor.needsUpdate = true;
  gardenGroup.add(roseInst);

  // GPU Instanced Tulip Petals
  const tulipGeo = createRealisticPetalGeometry('tulip');
  const tulipInst = new THREE.InstancedMesh(tulipGeo, tulipPetalMat, Math.max(1, tulipMatrices.length));
  tulipInst.castShadow = true;
  tulipInst.receiveShadow = true;
  tulipMatrices.forEach((item, idx) => {
    tulipInst.setMatrixAt(idx, item.m);
    tulipInst.setColorAt(idx, item.c);
  });
  tulipInst.count = tulipMatrices.length;
  tulipInst.instanceMatrix.needsUpdate = true;
  if (tulipInst.instanceColor) tulipInst.instanceColor.needsUpdate = true;
  gardenGroup.add(tulipInst);

  // GPU Instanced Leaves & Calyx Scales
  const leafGeo = createRealisticLeafGeometry();
  const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, leafMatrices.length));
  leafInst.castShadow = true;
  leafInst.receiveShadow = true;
  leafMatrices.forEach((item, idx) => {
    leafInst.setMatrixAt(idx, item.m);
    leafInst.setColorAt(idx, item.c);
  });
  leafInst.count = leafMatrices.length;
  leafInst.instanceMatrix.needsUpdate = true;
  if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
  gardenGroup.add(leafInst);

  // GPU Instanced Marigold Stamens
  const stamenGeo = new THREE.SphereGeometry(1, 10, 10);
  const stamenMat = new THREE.MeshStandardMaterial({
    color: '#EDCE62',
    emissive: '#B38512',
    emissiveIntensity: 0.25,
    roughness: 0.45,
  });
  const stamenInst = new THREE.InstancedMesh(stamenGeo, stamenMat, Math.max(1, stamenMatrices.length));
  stamenMatrices.forEach((m, idx) => stamenInst.setMatrixAt(idx, m));
  stamenInst.count = stamenMatrices.length;
  stamenInst.instanceMatrix.needsUpdate = true;
  gardenGroup.add(stamenInst);

  // GPU Instanced Glistening Morning Dew Drops (Iridescent Clearcoat Glass, iOS-friendly single pass)
  const dewGeo = new THREE.SphereGeometry(1, 10, 10);
  const dewMat = new THREE.MeshPhysicalMaterial({
    color: '#FFFFFF',
    roughness: 0.04,
    metalness: 0.14,
    transparent: true,
    opacity: 0.72,
    ior: 1.33,
    iridescence: 0.92,
    iridescenceIOR: 1.38,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 2.1,
  });
  const dewInst = new THREE.InstancedMesh(dewGeo, dewMat, Math.max(1, dewMatrices.length));
  dewMatrices.forEach((m, idx) => dewInst.setMatrixAt(idx, m));
  dewInst.count = dewMatrices.length;
  dewInst.instanceMatrix.needsUpdate = true;
  gardenGroup.add(dewInst);

  // ========== GPU INSTANCED 680 CURVED MEADOW GRASS BLADES WITH WIND SWAY ==========
  const grassCount = 680;
  const grassGeo = createGrassBladeGeometry();
  const grassMat = new THREE.MeshPhysicalMaterial({
    bumpMap: petalBumpMap,
    bumpScale: 0.015,
    roughness: 0.65,
    metalness: 0.0,
    sheen: 0.4,
    sheenColor: new THREE.Color('#E3EBC9'),
    side: THREE.DoubleSide,
  });
  enhanceBotanicalMaterial(grassMat, sharedUniforms, 0.14, 0.18);

  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassInst.receiveShadow = true;
  const gColors = theme.grassColors.map((hex) => new THREE.Color(hex));

  for (let i = 0; i < grassCount; i++) {
    let gx: number;
    let gz: number;
    if (i < grassCount * 0.66) {
      const anc = flowers[i % flowers.length];
      const a = rand() * Math.PI * 2;
      const r = 0.2 + rand() * 2.8;
      gx = Math.max(-half - 2.2, Math.min(half + 2.2, anc.x + Math.cos(a) * r));
      gz = Math.max(-half - 2.2, Math.min(half + 2.2, anc.z + Math.sin(a) * r));
    } else {
      const side = i % 4;
      const span = plotSpan * 0.5 + 0.35 + rand() * 1.2;
      const along = (rand() - 0.5) * (plotSpan + 2.6);
      gx = side === 0 ? along : side === 1 ? along : side === 2 ? -span : span;
      gz = side === 0 ? -span : side === 1 ? span : along;
    }
    dummy.position.set(gx, -0.02, gz);
    dummy.rotation.set((rand() - 0.5) * 0.35, rand() * Math.PI * 2, (rand() - 0.5) * 0.35);
    const gh = 0.5 + rand() * 1.25;
    dummy.scale.set(0.85 + rand() * 0.65, gh, 0.85 + rand() * 0.65);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    grassInst.setColorAt(i, gColors[i % gColors.length]);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  gardenGroup.add(grassInst);

  scene.add(gardenGroup);

  // ========== PARTICLE SYSTEM: GOLDEN POLLEN MOTES + DRIFTING FALLING PETALS ==========
  const pollenCount = 150;
  const pollenPos = new Float32Array(pollenCount * 3);
  const pollenPhase = new Float32Array(pollenCount);
  for (let i = 0; i < pollenCount; i++) {
    pollenPos[i * 3] = (rand() - 0.5) * plotSpan * 0.95;
    pollenPos[i * 3 + 1] = 0.6 + rand() * (size * 0.55);
    pollenPos[i * 3 + 2] = (rand() - 0.5) * plotSpan * 0.95;
    pollenPhase[i] = rand() * Math.PI * 2;
  }
  const pollenGeo = new THREE.BufferGeometry();
  pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
  const pollenMat = new THREE.PointsMaterial({
    color: theme.sunTint,
    size: 0.34,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pollenPoints = new THREE.Points(pollenGeo, pollenMat);
  scene.add(pollenPoints);

  // 34 GPU-instanced drifting falling petals swirling gently through the air
  const driftCount = 34;
  const driftInst = new THREE.InstancedMesh(roseGeo, rosePetalMat, driftCount);
  const driftSeeds = Array.from({ length: driftCount }, () => ({
    r: 1.5 + rand() * (size * 0.45),
    angle: rand() * Math.PI * 2,
    y: 1 + rand() * (size * 0.42),
    speed: 0.22 + rand() * 0.35,
    scale: 0.22 + rand() * 0.16,
  }));
  driftSeeds.forEach((_, idx) => driftInst.setColorAt(idx, paletteThree[idx % paletteThree.length]));
  if (driftInst.instanceColor) driftInst.instanceColor.needsUpdate = true;
  scene.add(driftInst);

  // ========== GPU INSTANCED QR MICRO-PETALS MORPH LAYER (4 SUB-TILES PER DARK MODULE) ==========
  const subsPerModule = 4;
  const totalMicro = darkModules.length * subsPerModule;
  const microGeo = new THREE.BoxGeometry(0.506, 0.055, 0.506);
  const microMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.02 });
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
    const anc = flowers[m % flowers.length];
    for (let s = 0; s < subsPerModule; s++) {
      const idx = m * subsPerModule + s;
      const a = rand() * Math.PI * 2;
      const r = rand() * anc.radius * 0.68;
      startPos[idx * 3] = anc.x + Math.cos(a) * r;
      startPos[idx * 3 + 1] = anc.y + 0.3 + rand() * 0.85;
      startPos[idx * 3 + 2] = anc.z + Math.sin(a) * r;

      targetPos[idx * 3] = mod.x + subOffsets[s][0];
      targetPos[idx * 3 + 1] = 0.015;
      targetPos[idx * 3 + 2] = mod.z + subOffsets[s][1];

      startRot[idx * 3] = (rand() - 0.5) * 2.0;
      startRot[idx * 3 + 1] = a;
      startRot[idx * 3 + 2] = (rand() - 0.5) * 2.0;
      startColors.push(paletteThree[Math.floor(rand() * paletteThree.length)].clone());
    }
  }
  scene.add(microMesh);

  // ========== REAL-TIME ANIMATION LOOP ==========
  let isRevealed = initialRevealed;
  let morph = initialRevealed ? 1 : 0;
  let orbitAngle = 0.72;
  let rafId = 0;
  const workColor = new THREE.Color();

  function animate() {
    rafId = requestAnimationFrame(animate);
    if (!reducedMotion) {
      sharedUniforms.uTime.value += 0.016;
    }
    const t = sharedUniforms.uTime.value;

    const target = isRevealed ? 1 : 0;
    const speed = reducedMotion ? 1 : 0.08;
    morph += (target - morph) * speed;
    if (Math.abs(target - morph) < 0.002) morph = target;

    const eased = morph < 0.5 ? 2 * morph * morph : 1 - Math.pow(-2 * morph + 2, 2) / 2;

    if (!reducedMotion && morph < 0.95) {
      orbitAngle += 0.0024 * (1 - eased);
    }

    // Portrait + Landscape adaptive framing
    const aspect = camera.aspect || 1;
    const portraitBoost = aspect < 1 ? 1 / Math.max(0.38, aspect) : 1;
    const isoDist = size * 1.44 * Math.min(2.1, portraitBoost);
    const isoX = Math.cos(orbitAngle) * isoDist;
    const isoZ = Math.sin(orbitAngle) * isoDist;
    const isoY = size * 0.9 * Math.max(1, Math.min(1.62, portraitBoost * 0.84));
    const topY = size * 1.9 * portraitBoost;

    camera.position.set(
      THREE.MathUtils.lerp(isoX, 0, eased),
      THREE.MathUtils.lerp(isoY, topY, eased),
      THREE.MathUtils.lerp(isoZ, 0.001, eased)
    );
    camera.lookAt(0, THREE.MathUtils.lerp(2.6, 0, eased), 0);

    // Lighting transitions from dramatic backlit golden greenhouse → flat pure-white QR scanner illumination
    ambient.intensity = THREE.MathUtils.lerp(0.65, 2.45, eased);
    hemi.intensity = THREE.MathUtils.lerp(0.72, 0.12, eased);
    keyLight.intensity = THREE.MathUtils.lerp(1.85, 0.02, eased);
    rimLight.intensity = THREE.MathUtils.lerp(0.75, 0.0, eased);

    // Caustics, Volumetric Light, Pollen, Drifting Petals fade away smoothly in QR scan mode
    const gardenFade = Math.max(0, 1 - eased * 1.75);
    causticUniforms.uOpacity.value = 0.36 * gardenFade;
    volUniforms.uOpacity.value = 0.16 * gardenFade;
    volGroup.visible = gardenFade > 0.01;

    pollenMat.opacity = 0.82 * gardenFade;
    pollenPoints.visible = gardenFade > 0.01;
    if (pollenPoints.visible && !reducedMotion) {
      const pAttr = pollenGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pollenCount; i++) {
        let py = pAttr.getY(i) + 0.014;
        if (py > size * 0.62) py = 0.6;
        pAttr.setY(i, py);
        pAttr.setX(i, pAttr.getX(i) + Math.sin(t + pollenPhase[i]) * 0.006);
      }
      pAttr.needsUpdate = true;
    }

    driftInst.visible = gardenFade > 0.01;
    if (driftInst.visible) {
      for (let i = 0; i < driftCount; i++) {
        const ds = driftSeeds[i];
        const a = ds.angle + t * ds.speed * 0.45;
        const y = ((ds.y - t * ds.speed * 0.9) % (size * 0.46) + size * 0.46) % (size * 0.46) + 0.5;
        dummy.position.set(Math.cos(a) * ds.r, y, Math.sin(a) * ds.r);
        dummy.rotation.set(t * ds.speed + i, a, Math.sin(t + i) * 0.8);
        dummy.scale.setScalar(ds.scale * gardenFade);
        dummy.updateMatrix();
        driftInst.setMatrixAt(i, dummy.matrix);
      }
      driftInst.instanceMatrix.needsUpdate = true;
    }

    // Sculpted roses, tulips, leaves, grass & dew smoothly retract into garden bed during QR reveal
    const gardenScale = Math.max(0.0001, 1 - eased * 1.85);
    gardenGroup.scale.set(gardenScale, gardenScale, gardenScale);
    gardenGroup.visible = gardenScale > 0.01;

    // QR Micro-Petals stay hidden inside blooms at morph=0 and glide into sharp flat QR at morph=1!
    const microVisible = eased > 0.03;
    microMesh.visible = microVisible;
    if (microVisible) {
      const microScale = THREE.MathUtils.lerp(0.28, 1.0, eased);
      for (let i = 0; i < totalMicro; i++) {
        dummy.position.set(
          THREE.MathUtils.lerp(startPos[i * 3], targetPos[i * 3], eased),
          THREE.MathUtils.lerp(startPos[i * 3 + 1], targetPos[i * 3 + 1], eased),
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
    }

    renderer.render(scene, camera);
  }

  animate();

  return {
    setRevealed(rev: boolean) {
      isRevealed = rev;
    },
    resize(w: number, h: number) {
      const safeW = Math.max(240, w);
      const safeH = Math.max(240, h);
      camera.aspect = safeW / safeH;
      camera.updateProjectionMatrix();
      renderer.setSize(safeW, safeH, false);
    },
    dispose() {
      cancelAnimationFrame(rafId);
      envMap.dispose();
      petalColorMap.dispose();
      petalBumpMap.dispose();
      plotGeo.dispose();
      plotMat.dispose();
      rimGeo.dispose();
      rimMat.dispose();
      causticGeo.dispose();
      causticMat.dispose();
      volGeo.dispose();
      volMat.dispose();
      roseGeo.dispose();
      rosePetalMat.dispose();
      tulipGeo.dispose();
      tulipPetalMat.dispose();
      leafGeo.dispose();
      leafMat.dispose();
      stemMat.dispose();
      stemGeos.forEach((g) => g.dispose());
      stamenGeo.dispose();
      stamenMat.dispose();
      dewGeo.dispose();
      dewMat.dispose();
      grassGeo.dispose();
      grassMat.dispose();
      pollenGeo.dispose();
      pollenMat.dispose();
      microGeo.dispose();
      microMat.dispose();
      renderer.dispose();
    },
  };
}
