import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { CHAPTERS, MODEL_SLOTS, MOBILE_BREAKPOINT, MOBILE_MODEL_SCALE } from '../data/chapters.js';

function isMobileViewport() {
  return window.innerWidth < MOBILE_BREAKPOINT;
}

/** Celular: no máximo 1.5x de densidade de pixels (economiza bateria e GPU). */
function targetPixelRatio() {
  return Math.min(window.devicePixelRatio || 1, isMobileViewport() ? 1.5 : 2);
}

function disposeObject(root) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.geometry?.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      if (!m) return;
      Object.values(m).forEach((v) => {
        if (v && v.isTexture) v.dispose();
      });
      m.dispose();
    });
  });
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(t) {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/** Curva bem suave (começa e termina sem tranco): usada no caminho do 3D entre capítulos. */
function smootherstep(t) {
  const c = clamp01(t);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/** Amortecimento que não depende do fps: quanto menor k, mais o movimento "desliza". */
function dampFactor(k, dt) {
  return 1 - Math.exp(-k * dt);
}

/** Textura de brilho redondo (centro claro que some nas bordas), usada no halo atrás do modelo. */
function createGlowTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Textura de raios de luz saindo do centro (como luz de estúdio atravessando o ar). */
function createRaysTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + (i % 3) * 0.09;
    const w = 0.035 + (i % 4) * 0.018;
    const len = cx * (0.72 + ((i * 37) % 10) / 36);
    const g = ctx.createRadialGradient(cx, cx, 0, cx, cx, len);
    g.addColorStop(0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, cx);
    ctx.lineTo(cx + Math.cos(a - w) * len, cx + Math.sin(a - w) * len);
    ctx.lineTo(cx + Math.cos(a + w) * len, cx + Math.sin(a + w) * len);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Poeira de luz: pontinhos que sobem devagar em volta do modelo e piscam como
 * partículas atravessando a luz de um estúdio.
 */
function createLightDust(count) {
  const positions = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 1.25 + Math.random() * 1.6;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 2.6;
    positions[i * 3 + 2] = Math.sin(a) * r * 0.7 - 0.2;
    phase[i] = Math.random();
    size[i] = 0.45 + Math.random() * 0.95;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uSize: { value: 26 },
      uOpacity: { value: 0 },
      uColor: { value: new THREE.Color('#d9a95e') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uSize;
      attribute float aPhase;
      attribute float aSize;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float rise = mod(uTime * 0.07 + aPhase * 3.0, 3.0) - 1.5;
        p.y += rise;
        p.x += sin(uTime * 0.3 + aPhase * 6.2831) * 0.12;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * aSize * uPixelRatio * (6.0 / -mv.z);
        float twinkle = 0.5 + 0.5 * sin(uTime * (1.1 + aPhase * 1.6) + aPhase * 20.0);
        float edge = 1.0 - smoothstep(1.1, 1.5, abs(rise));
        vAlpha = twinkle * twinkle * edge;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = pow(smoothstep(0.5, 0.0, d), 1.7);
        gl_FragColor = vec4(mix(uColor, vec3(1.0), a * 0.55), a * vAlpha * uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

/**
 * Tamanho do canvas. Ele usa 100lvh no CSS, que não muda quando a barra de endereço
 * do celular some ou aparece. Medir pelo window.innerHeight fazia o modelo dar um
 * pulo no primeiro movimento do scroll.
 */
function canvasSize(canvas) {
  return {
    w: canvas.clientWidth || window.innerWidth,
    h: canvas.clientHeight || window.innerHeight,
  };
}

function collectMaterials(root) {
  const list = [];
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) => {
      if (m && !list.includes(m)) list.push(m);
    });
  });
  return list;
}

/**
 * Bright, airy Swiss product-photography light tent baked into a PMREM cubemap.
 * Gives porcelain and champagne titanium realistic studio specular ribbons on a light canvas.
 */
function createLightStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#eae6de');

  const addSoftbox = (color, intensity, size, position, lookAt = [0, 0, 0]) => {
    const geo = new THREE.PlaneGeometry(size[0], size[1]);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...position);
    mesh.lookAt(...lookAt);
    envScene.add(mesh);
  };

  // Large overhead pure white diffuser
  addSoftbox('#ffffff', 2.4, [14, 9], [0, 9, 2]);
  // Right warm champagne studio reflector
  addSoftbox('#f6e1be', 1.9, [4.5, 11], [8.5, 2.0, 3.5]);
  // Left crisp clinical white fill
  addSoftbox('#eef4fb', 1.8, [6, 10], [-8.5, 2.0, 3.0]);
  // Dark studio negative-fill flags on side-back to create crisp Apple-style contour edges!
  addSoftbox('#2b303a', 0.45, [3.5, 11], [-7.0, 0.5, -5.5]);
  addSoftbox('#36312a', 0.45, [3.5, 11], [7.0, 0.5, -5.5]);
  // Subtle clean floor bounce
  addSoftbox('#dfd9ce', 1.0, [18, 18], [0, -7, 0]);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

function createSharedMaterials() {
  return {
    porcelain: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#fcfaf5'),
      roughness: 0.14,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.9,
      iridescence: 0.16,
      iridescenceIOR: 1.38,
      sheen: 0.25,
      sheenColor: new THREE.Color('#fff4e0'),
      envMapIntensity: 1.15,
    }),
    veneer: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      roughness: 0.08,
      metalness: 0.0,
      transmission: 0.34,
      ior: 1.52,
      thickness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      iridescence: 0.26,
      side: THREE.DoubleSide,
      envMapIntensity: 1.3,
    }),
    champagne: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#c9a670'),
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.25,
      clearcoatRoughness: 0.2,
      envMapIntensity: 1.3,
    }),
    titanium: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#a7b0bd'),
      metalness: 0.9,
      roughness: 0.25,
      clearcoat: 0.15,
      envMapIntensity: 1.25,
    }),
    slateMetal: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#474f5c'),
      metalness: 0.85,
      roughness: 0.3,
      envMapIntensity: 1.1,
    }),
    crystal: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f4f8fc'),
      roughness: 0.08,
      metalness: 0.0,
      transmission: 0.82,
      ior: 1.48,
      thickness: 0.4,
      clearcoat: 1.0,
      envMapIntensity: 1.2,
    }),
    gumMatte: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e3b8b2'),
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: 0.32,
      clearcoatRoughness: 0.35,
      sheen: 0.3,
      sheenColor: new THREE.Color('#f8dcd8'),
      envMapIntensity: 0.85,
    }),
  };
}

function createCrownGeometry() {
  const geo = new THREE.CylinderGeometry(0.74, 0.54, 1.04, 68, 40, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = (y + 0.52) / 1.04;
    const angle = Math.atan2(z, x);
    const r = Math.hypot(x, z);

    const squareBlend = 1 + 0.075 * Math.cos(4 * angle) + 0.03 * Math.cos(2 * angle);
    const bulge = Math.sin(Math.pow(ny, 0.82) * Math.PI) * 0.22;
    const crownTaper = ny > 0.78 ? 1 - Math.pow((ny - 0.78) / 0.22, 1.9) * 0.24 : 1.0;
    const scale = (0.86 + bulge) * crownTaper * squareBlend;

    x *= scale;
    z *= scale;

    if (ny > 0.72) {
      const topWeight = smoothstep((ny - 0.72) / 0.28);
      const normR = Math.min(1, r / 0.7);
      const cuspWave =
        Math.pow(normR, 1.2) *
        (0.1 * Math.cos(4 * (angle - 0.35)) + 0.045 * Math.sin(2 * angle));
      const centralFossa = -0.13 * Math.exp(-normR * normR * 4.5);
      y += topWeight * (cuspWave + centralFossa);
    }

    if (ny < 0.14) {
      const baseWeight = 1 - ny / 0.14;
      x *= 1 - baseWeight * 0.12;
      z *= 1 - baseWeight * 0.12;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createHelicalThreadGeometry() {
  const points = [];
  const turns = 7.5;
  const segments = 240;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * turns * Math.PI * 2;
    const y = lerp(0.6, -0.76, t);
    const radius = lerp(0.4, 0.2, Math.pow(t, 0.92));
    points.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 240, 0.035, 10, false);
}

/**
 * MODEL 1: Sculpted Porcelain Crown + Champagne Abutment + Helical Titanium Implant
 * Supports smooth Apple-style exploded layer separation on scroll.
 */
function buildProceduralImplant(mats) {
  const root = new THREE.Group();

  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, 0.88, 0);
  crownGroup.add(new THREE.Mesh(createCrownGeometry(), mats.porcelain));

  const crownRim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.024, 16, 64), mats.champagne);
  crownRim.rotation.x = Math.PI / 2;
  crownRim.position.y = -0.5;
  crownGroup.add(crownRim);
  root.add(crownGroup);

  const abutmentGroup = new THREE.Group();
  abutmentGroup.position.set(0, 0.06, 0);
  const abutmentProfile = [
    new THREE.Vector2(0.0, -0.32),
    new THREE.Vector2(0.24, -0.32),
    new THREE.Vector2(0.26, -0.2),
    new THREE.Vector2(0.43, -0.05),
    new THREE.Vector2(0.46, 0.12),
    new THREE.Vector2(0.41, 0.24),
    new THREE.Vector2(0.31, 0.4),
    new THREE.Vector2(0.25, 0.44),
    new THREE.Vector2(0.0, 0.44),
  ];
  abutmentGroup.add(new THREE.Mesh(new THREE.LatheGeometry(abutmentProfile, 60), mats.champagne));

  const hexLock = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.26, 6), mats.slateMetal);
  hexLock.position.y = -0.42;
  abutmentGroup.add(hexLock);

  const crystalRing = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.06, 22, 64), mats.crystal);
  crystalRing.rotation.x = Math.PI / 2;
  crystalRing.position.y = 0.05;
  abutmentGroup.add(crystalRing);
  root.add(abutmentGroup);

  const implantGroup = new THREE.Group();
  implantGroup.position.set(0, -0.82, 0);
  const implantProfile = [
    new THREE.Vector2(0.0, -0.9),
    new THREE.Vector2(0.14, -0.86),
    new THREE.Vector2(0.2, -0.74),
    new THREE.Vector2(0.36, 0.46),
    new THREE.Vector2(0.4, 0.62),
    new THREE.Vector2(0.37, 0.7),
    new THREE.Vector2(0.25, 0.7),
    new THREE.Vector2(0.25, 0.46),
    new THREE.Vector2(0.0, 0.46),
  ];
  implantGroup.add(new THREE.Mesh(new THREE.LatheGeometry(implantProfile, 60), mats.titanium));
  implantGroup.add(new THREE.Mesh(createHelicalThreadGeometry(), mats.titanium));

  for (let i = 0; i < 3; i++) {
    const groove = new THREE.Mesh(
      new THREE.TorusGeometry(0.395 - i * 0.004, 0.011, 14, 60),
      mats.champagne
    );
    groove.rotation.x = Math.PI / 2;
    groove.position.y = 0.62 + i * 0.03;
    implantGroup.add(groove);
  }
  root.add(implantGroup);

  // Subtle architectural champagne calibration ring
  const haloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#b69158'),
    transparent: true,
    opacity: 0.32,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.0045, 12, 120, Math.PI * 1.3), haloMat);
  halo.rotation.set(Math.PI * 0.42, 0.3, 0.2);
  root.add(halo);

  return { root, crownGroup, abutmentGroup, implantGroup, halo };
}

/**
 * MODEL 2: Ultrathin Translucent Porcelain Veneer Showcase Arc (4 anatomical laminate shells)
 */
function buildProceduralVeneers(mats) {
  const root = new THREE.Group();

  const shellConfigs = [
    { x: -0.92, z: -0.26, rotY: -0.34, scaleX: 0.78, scaleY: 0.94 },
    { x: -0.32, z: 0.06, rotY: -0.11, scaleX: 0.96, scaleY: 1.06 },
    { x: 0.32, z: 0.06, rotY: 0.11, scaleX: 0.96, scaleY: 1.06 },
    { x: 0.92, z: -0.26, rotY: 0.34, scaleX: 0.78, scaleY: 0.94 },
  ];

  // Create sculpted anterior laminate veneer shell
  const makeShellGeo = () => {
    const geo = new THREE.SphereGeometry(0.46, 40, 32, -0.58, 1.16, 0.85, 1.38);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const ny = (y + 0.36) / 0.72;
      // Gently taper cervical edge and flatten incisal edge like a real porcelain veneer
      const incisalFlat = ny < 0.25 ? 0.96 : 1.0;
      const cervicalTaper = ny > 0.72 ? 1 - (ny - 0.72) * 0.45 : 1.0;
      pos.setXYZ(i, x * 0.95 * cervicalTaper, y * 1.38 * incisalFlat, z * 0.55);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const shellGeo = makeShellGeo();
  const shells = [];

  shellConfigs.forEach((cfg, idx) => {
    const holder = new THREE.Group();
    const mesh = new THREE.Mesh(shellGeo, idx === 1 || idx === 2 ? mats.porcelain : mats.veneer);
    mesh.rotation.y = Math.PI * 0.5;
    mesh.scale.set(cfg.scaleX, cfg.scaleY, 1);
    holder.add(mesh);

    // Subtle thin champagne backing frame highlight
    const edgeWire = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.005, 10, 48, Math.PI * 0.85),
      mats.champagne
    );
    edgeWire.position.set(0, -0.42 * cfg.scaleY, -0.05);
    edgeWire.rotation.z = Math.PI * 1.08;
    holder.add(edgeWire);

    holder.position.set(cfg.x, 0.05, cfg.z);
    holder.rotation.y = cfg.rotY;
    root.add(holder);
    shells.push({ holder, baseY: 0.05, idx });
  });

  // Fine golden-ratio architectural rings around the veneer arc
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#b69158'),
    transparent: true,
    opacity: 0.35,
  });
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.005, 12, 128), ringMat);
  outerRing.rotation.x = Math.PI * 0.5;
  outerRing.position.y = -0.58;
  root.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.0035, 10, 128, Math.PI * 1.4),
    ringMat
  );
  innerRing.rotation.set(Math.PI * 0.46, 0.15, 0.2);
  root.add(innerRing);

  return { root, shells, outerRing, innerRing };
}

/**
 * MODEL 3: Full-Arch Aesthetic Dental Prosthesis on minimalist sculpted gum base + titanium anchors
 */
function buildProceduralProsthesis(mats) {
  const root = new THREE.Group();

  // Horseshoe anatomical arch curve
  const archPoints = [];
  const archSteps = 32;
  for (let i = 0; i <= archSteps; i++) {
    const t = i / archSteps;
    const angle = lerp(-Math.PI * 0.44, Math.PI * 0.44, t);
    const x = Math.sin(angle) * 1.12;
    const z = Math.cos(angle) * 0.96 - 0.35;
    archPoints.push(new THREE.Vector3(x, -0.22, z));
  }
  const archCurve = new THREE.CatmullRomCurve3(archPoints);

  // Sculpted matte gingival base
  const gumGeo = new THREE.TubeGeometry(archCurve, 64, 0.24, 24, false);
  gumGeo.scale(1, 0.78, 1);
  const gumBase = new THREE.Mesh(gumGeo, mats.gumMatte);
  root.add(gumBase);

  // Titanium structural reinforcement bar subtly visible underneath
  const barGeo = new THREE.TubeGeometry(archCurve, 52, 0.075, 16, false);
  const titaniumBar = new THREE.Mesh(barGeo, mats.champagne);
  titaniumBar.position.y = -0.21;
  root.add(titaniumBar);

  // 4 precision titanium anchor posts underneath (protocolo / prótese sobre implante)
  [-0.78, -0.3, 0.3, 0.78].forEach((xPos) => {
    const zPos = Math.cos((xPos / 1.12) * 1.15) * 0.96 - 0.35;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.32, 24), mats.titanium);
    post.position.set(xPos, -0.52, zPos);
    root.add(post);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 12, 32), mats.champagne);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(xPos, -0.39, zPos);
    root.add(collar);
  });

  // 10 sculpted porcelain teeth seated cleanly along the arch
  const toothGeo = new THREE.SphereGeometry(0.18, 28, 24);
  toothGeo.scale(0.95, 1.48, 0.78);

  const toothCount = 10;
  for (let i = 0; i < toothCount; i++) {
    const t = (i + 0.5) / toothCount;
    const pt = archCurve.getPointAt(t);
    const tangent = archCurve.getTangentAt(t);
    const centerFactor = 1 - Math.abs(t - 0.5) * 2; // 1 at front incisors, 0 at back molars

    const tooth = new THREE.Mesh(toothGeo, mats.porcelain);
    tooth.position.set(pt.x, pt.y + 0.24, pt.z);
    tooth.rotation.y = Math.atan2(tangent.x, tangent.z) + Math.PI * 0.5;
    // Slight anatomical scale variation from central incisors to premolars
    const sx = lerp(1.05, 0.96, centerFactor);
    const sy = lerp(0.86, 1.12, centerFactor);
    const sz = lerp(1.15, 0.85, centerFactor);
    tooth.scale.set(sx, sy, sz);
    root.add(tooth);
  }

  // Subtle architectural base ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#b69158'),
    transparent: true,
    opacity: 0.28,
  });
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.0045, 12, 120), ringMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = -0.78;
  root.add(baseRing);

  return { root, baseRing };
}

/**
 * Soft radial floor contact shadow under the 3D showcase (clean Apple product look).
 */
function createContactShadowPlane() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(20, 24, 31, 0.16)');
  grad.addColorStop(0.55, 'rgba(20, 24, 31, 0.05)');
  grad.addColorStop(1, 'rgba(20, 24, 31, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 4.2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -1.92;
  return mesh;
}

export class DentalStageScene {
  constructor(canvas, { onSlotsUpdate } = {}) {
    this.canvas = canvas;
    this.onSlotsUpdate = onSlotsUpdate || (() => {});
    this.disposed = false;
    this.inspectMode = false;
    this.inspectKey = null;
    /** Celular: em que ponto do scroll o modelo some antes de uma seção sem 3D (ver setExitFades). */
    this.exitFades = {};

    this.targetProgress = 0;
    this.currentProgress = 0;
    this.pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 };

    // Renderer with AgX tone mapping for lifelike porcelain highlights
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    const { w: initialW, h: initialH } = canvasSize(canvas);
    this.renderer.setPixelRatio(targetPixelRatio());
    this.renderer.setSize(initialW, initialH, false);
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.envTexture = createLightStudioEnvironment(this.renderer);
    this.scene.environment = this.envTexture;

    this.camera = new THREE.PerspectiveCamera(
      35,
      initialW / initialH,
      0.1,
      60
    );
    this.camera.position.set(0, 0.3, 6.2);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.8;
    this.controls.maxDistance = 10.5;
    this.controls.enabled = false;

    // Clean bright studio lighting (Key / Fill / Rim)
    this.keyLight = new THREE.DirectionalLight(0xfffaf2, 2.2);
    this.keyLight.position.set(4.5, 7.0, 5.5);
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xe4edf8, 1.15);
    this.fillLight.position.set(-5.5, 2.5, 4.0);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xf3d7a8, 1.45);
    this.rimLight.position.set(1.0, 4.5, -6.0);
    this.scene.add(this.rimLight);

    // Duas luzes coloridas que giram devagar em volta do modelo: o brilho anda pela
    // porcelana e pelo titânio o tempo todo. As cores mudam com o capítulo (chapters.js → stage.light).
    this.orbitA = new THREE.PointLight(0xf0c27a, 0, 0, 2);
    this.orbitB = new THREE.PointLight(0x9fc3ff, 0, 0, 2);
    this.scene.add(this.orbitA, this.orbitB);

    // Cores atuais das luzes (vão mudando suavemente de um capítulo para o outro)
    this.lightState = {
      key: new THREE.Color('#fff4e2'),
      accent: new THREE.Color('#f0c27a'),
      cool: new THREE.Color('#9fc3ff'),
      halo: new THREE.Color('#f6dcae'),
    };
    this._colorA = new THREE.Color();
    this._colorB = new THREE.Color();
    // 0 → 1: as luzes "acendem" quando o primeiro modelo aparece
    this.lightRamp = 0;
    // brilho extra quando um modelo novo entra
    this.flash = 0;

    // Halo de luz atrás do modelo + raios de estúdio girando bem devagar
    this.haloTexture = createGlowTexture();
    this.raysTexture = createRaysTexture();
    this.halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.haloTexture, transparent: true, depthWrite: false, opacity: 0 })
    );
    this.haloOuter = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.haloTexture, transparent: true, depthWrite: false, opacity: 0 })
    );
    this.rays = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.raysTexture, transparent: true, depthWrite: false, opacity: 0 })
    );
    [this.haloOuter, this.rays, this.halo].forEach((sp, i) => {
      sp.renderOrder = -10 + i;
      this.scene.add(sp);
    });

    // Poeira de luz em volta do modelo (menos pontos no celular)
    this.dust = createLightDust(isMobileViewport() ? 46 : 90);
    this.scene.add(this.dust);

    // Master stage pivot
    this.stageRoot = new THREE.Group();
    this.scene.add(this.stageRoot);

    this.contactShadow = createContactShadowPlane();
    this.stageRoot.add(this.contactShadow);

    // Build all 3 procedure model slots (procedural out-of-the-box + custom GLB override)
    const mats = createSharedMaterials();
    this.proceduralRefs = {
      implante: buildProceduralImplant(mats),
      lentes: buildProceduralVeneers(mats),
      protese: buildProceduralProsthesis(mats),
    };

    this.slots = {};
    this.slotStatus = {};

    MODEL_SLOTS.forEach(({ key, label }) => {
      const container = new THREE.Group();
      const proc = this.proceduralRefs[key].root;
      const custom = new THREE.Group();
      custom.visible = false;
      container.add(proc);
      container.add(custom);
      this.stageRoot.add(container);

      // ready: só aparece depois que o .glb carregou (ou, se não houver .glb, com o modelo padrão).
      // appear: 0 → 1 para o modelo surgir esmaecendo em vez de piscar na tela.
      this.slots[key] = { container, proc, custom, hasGLB: false, materials: null, opacity: 1, ready: false, appear: 0 };
      this.slotStatus[key] = { mode: 'procedural', label };
    });

    this.gltfLoader = new GLTFLoader();
    // Os .glb em public/models/ são comprimidos com meshopt e precisam deste decodificador.
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this.camPos = new THREE.Vector3(0, 0.3, 6.2);
    this.camTarget = new THREE.Vector3(-0.85, 0, 0);
    this.clock = new THREE.Clock();

    this._onResize = this.handleResize.bind(this);
    this._onPointerMove = this.handlePointerMove.bind(this);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });

    // Auto-detect any Tripo .GLB placed in public/models/
    this.autoDetectGLBs();

    this.rafId = requestAnimationFrame(this.animate.bind(this));
  }

  /**
   * Procura os .glb em public/models/. No celular tenta primeiro a versão leve
   * (implante-mobile.glb etc.) e, se ela não existir, usa a versão normal.
   * Carrega um modelo por vez, na ordem em que aparecem na página.
   */
  async autoDetectGLBs() {
    const mobile = isMobileViewport();
    for (const slot of MODEL_SLOTS) {
      const candidates = mobile ? [slot.file.replace(/\.glb$/, '-mobile.glb'), slot.file] : [slot.file];
      for (const file of candidates) {
        if (this.disposed) return;
        const url = `/models/${file}`;
        try {
          const res = await fetch(url, { method: 'HEAD' });
          const type = res.headers.get('content-type') || '';
          // Servidores com fallback de SPA respondem 200 com HTML para arquivos que não existem.
          if (!res.ok || type.includes('text/html')) continue;
          await this.loadGLBUrl(slot.key, url, file);
          break;
        } catch (err) {
          console.warn(`Não foi possível carregar ${url}:`, err);
        }
      }
      // Sem .glb para este modelo: usa o modelo padrão desenhado no código
      if (!this.disposed) this.slots[slot.key].ready = true;
    }
  }

  loadGLBUrl(slotKey, url, label) {
    return new Promise((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          if (this.disposed) {
            disposeObject(gltf.scene);
            resolve(gltf);
            return;
          }
          this.mountCustomModel(slotKey, gltf.scene, label);
          resolve(gltf);
        },
        undefined,
        (err) => reject(err)
      );
    });
  }

  async loadGLBFile(slotKey, file) {
    const objectUrl = URL.createObjectURL(file);
    try {
      await this.loadGLBUrl(slotKey, objectUrl, file.name);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  mountCustomModel(slotKey, modelScene, label) {
    const slot = this.slots[slotKey];
    if (!slot) return;

    while (slot.custom.children.length > 0) {
      const old = slot.custom.children[0];
      slot.custom.remove(old);
      disposeObject(old);
    }

    // Center and normalize bounding box to studio showcase scale
    const box = new THREE.Box3().setFromObject(modelScene);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const fitSize = MODEL_SLOTS.find((m) => m.key === slotKey)?.fitSize ?? 2.9;
    const scale = fitSize / maxDim;

    modelScene.scale.setScalar(scale);
    modelScene.position.sub(center.multiplyScalar(scale));

    modelScene.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if ('envMapIntensity' in m) m.envMapIntensity = 1.3;
          // um pouco mais polido, para as luzes que giram desenharem reflexos no modelo
          if ('roughness' in m) m.roughness = Math.min(1, (m.roughness ?? 1) * 0.8);
          m.needsUpdate = true;
        });
      }
    });

    slot.custom.add(modelScene);
    slot.custom.visible = true;
    slot.proc.visible = false;
    slot.hasGLB = true;
    slot.ready = true;
    this.resetSlotFade(slot);
    this.slotStatus[slotKey] = { mode: 'glb', label };
    this.onSlotsUpdate({ ...this.slotStatus });
  }

  resetSlotToProcedural(slotKey) {
    const slot = this.slots[slotKey];
    const meta = MODEL_SLOTS.find((s) => s.key === slotKey);
    if (!slot || !meta) return;
    slot.custom.visible = false;
    slot.proc.visible = true;
    slot.hasGLB = false;
    slot.ready = true;
    this.resetSlotFade(slot);
    this.slotStatus[slotKey] = { mode: 'procedural', label: meta.label };
    this.onSlotsUpdate({ ...this.slotStatus });
  }

  setProgress(progress, { immediate = false } = {}) {
    this.targetProgress = clamp01(progress);
    if (immediate) this.currentProgress = this.targetProgress;
  }

  /**
   * Celular: { índiceDoCapítulo: [início, fim] } em fração do caminho até o capítulo seguinte.
   * Define quando o modelo some ao chegar numa seção sem 3D, medido pela posição real
   * da seção seguinte na tela (ver App.jsx).
   */
  setExitFades(fades) {
    this.exitFades = fades || {};
  }

  /** Volta os materiais de um modelo ao normal e esquece a lista (ela muda quando o .glb troca). */
  resetSlotFade(slot) {
    if (slot.materials) this.applySlotOpacity(slot, 1);
    slot.materials = null;
    slot.opacity = 1;
  }

  /** Esmaecimento de verdade (transparência) enquanto um modelo aparece ou some. */
  applySlotOpacity(slot, w) {
    if (!slot.materials) {
      slot.materials = collectMaterials(slot.hasGLB ? slot.custom : slot.proc);
      slot.materials.forEach((m) => {
        if (m.userData.baseOpacity === undefined) {
          m.userData.baseOpacity = m.opacity;
          m.userData.baseTransparent = m.transparent;
        }
      });
      slot.opacity = -1;
    }
    const opacity = w > 0.995 ? 1 : Math.round(w * 100) / 100;
    if (opacity === slot.opacity) return;
    slot.opacity = opacity;
    const fading = opacity < 1;
    slot.materials.forEach((m) => {
      const transparent = fading || m.userData.baseTransparent;
      if (m.transparent !== transparent) {
        m.transparent = transparent;
        m.needsUpdate = true;
      }
      m.opacity = m.userData.baseOpacity * opacity;
    });
  }

  /** Modelo mostrado no giro 360°: o do capítulo atual ou, se ele não tiver 3D, o último antes dele. */
  modelKeyNear(scaled) {
    for (let i = Math.min(CHAPTERS.length - 1, Math.round(scaled)); i >= 0; i--) {
      if (CHAPTERS[i].modelKey) return CHAPTERS[i].modelKey;
    }
    return MODEL_SLOTS[0].key;
  }

  setInspectMode(enabled) {
    const wasInspecting = this.inspectMode;
    this.inspectMode = Boolean(enabled);
    this.controls.enabled = this.inspectMode;
    if (wasInspecting && !this.inspectMode) {
      // Volta suavemente da posição do giro 360° para a câmera do scroll, sem salto.
      this.camPos.copy(this.camera.position);
      this.camTarget.copy(this.controls.target);
    }
    this.canvas.style.pointerEvents = this.inspectMode ? 'auto' : 'none';
    this.inspectKey = this.inspectMode ? this.modelKeyNear(this.currentProgress * (CHAPTERS.length - 1)) : null;
    if (this.inspectMode) {
      this.controls.target.copy(this.stageRoot.position);
      this.controls.update();
    }
  }

  handlePointerMove(e) {
    this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  }

  handleResize() {
    if (this.disposed) return;
    const { w, h } = canvasSize(this.canvas);
    const current = this.renderer.getSize(new THREE.Vector2());
    if (current.x === w && current.y === h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(targetPixelRatio());
    this.renderer.setSize(w, h, false);
  }

  sampleStage(progress) {
    const isMobile = isMobileViewport();
    const count = CHAPTERS.length;
    const scaled = progress * (count - 1);
    const i0 = Math.min(count - 1, Math.floor(scaled));
    const i1 = Math.min(count - 1, i0 + 1);
    // Celular: o modelo fica um pouco parado perto de cada capítulo antes de seguir para o próximo
    const linear = isMobile ? clamp01((scaled - i0 - 0.12) / 0.76) : scaled - i0;
    const t = smootherstep(linear);

    const s0 = CHAPTERS[i0].stage;
    const s1 = CHAPTERS[i1].stage;

    const cPos0 = isMobile && s0.mobile ? s0.mobile.cameraPos : s0.cameraPos;
    const cPos1 = isMobile && s1.mobile ? s1.mobile.cameraPos : s1.cameraPos;
    const cTgt0 = isMobile && s0.mobile ? s0.mobile.cameraTarget : s0.cameraTarget;
    const cTgt1 = isMobile && s1.mobile ? s1.mobile.cameraTarget : s1.cameraTarget;
    const mPos0 = isMobile && s0.mobile ? s0.mobile.modelPos : s0.modelPos;
    const mPos1 = isMobile && s1.mobile ? s1.mobile.modelPos : s1.modelPos;
    const fov0 = isMobile && s0.mobile ? s0.mobile.fov : s0.fov;
    const fov1 = isMobile && s1.mobile ? s1.mobile.fov : s1.fov;

    // Celular: o modelo novo chega por um lado (swingX) e volta um pouco para o meio da tela
    let modelX = lerp(mPos0[0], mPos1[0], t);
    const swingX = isMobile && i1 !== i0 ? s1.mobile?.swingX : undefined;
    if (swingX !== undefined) {
      modelX =
        linear < 0.7
          ? lerp(mPos0[0], swingX, smootherstep(linear / 0.7))
          : lerp(swingX, mPos1[0], smootherstep((linear - 0.7) / 0.3));
    }

    return {
      scaled,
      t,
      light0: s0.light,
      light1: s1.light,
      cameraPos: [
        lerp(cPos0[0], cPos1[0], t),
        lerp(cPos0[1], cPos1[1], t),
        lerp(cPos0[2], cPos1[2], t),
      ],
      cameraTarget: [
        lerp(cTgt0[0], cTgt1[0], t),
        lerp(cTgt0[1], cTgt1[1], t),
        lerp(cTgt0[2], cTgt1[2], t),
      ],
      fov: lerp(fov0, fov1, t),
      modelPos: [
        modelX,
        lerp(mPos0[1], mPos1[1], t),
        lerp(mPos0[2], mPos1[2], t),
      ],
      modelRot: [
        lerp(s0.modelRot[0], s1.modelRot[0], t),
        lerp(s0.modelRot[1], s1.modelRot[1], t),
        lerp(s0.modelRot[2], s1.modelRot[2], t),
      ],
      explode: lerp(s0.explode, s1.explode, t),
    };
  }

  /**
   * Pesos de visibilidade (0..1) de cada modelo, a partir do modelKey de cada capítulo.
   * Entre dois capítulos com modelos diferentes, o primeiro some e o segundo aparece
   * logo depois, sem os dois ficarem sobrepostos. Capítulos com modelKey null não têm 3D.
   */
  computeModelWeights(scaled) {
    const count = CHAPTERS.length;
    const i0 = Math.max(0, Math.min(count - 1, Math.floor(scaled)));
    const i1 = Math.min(count - 1, i0 + 1);
    const t = scaled - i0;
    const weights = Object.fromEntries(MODEL_SLOTS.map((s) => [s.key, 0]));
    const k0 = CHAPTERS[i0].modelKey;
    const k1 = CHAPTERS[i1].modelKey;
    // Saindo para uma seção sem 3D: o modelo só esmaece, sem encolher e cair como na troca de modelos
    this.fadingOut = Boolean(k0 && !k1) && !this.inspectMode;
    if (this.inspectMode && this.inspectKey) {
      weights[this.inspectKey] = 1;
    } else if (k0 === k1) {
      if (k0) weights[k0] = 1;
    } else if (k0 && !k1 && this.exitFades[i0] && isMobileViewport()) {
      const [start, end] = this.exitFades[i0];
      weights[k0] = 1 - smoothstep((t - start) / Math.max(0.01, end - start));
    } else {
      // Saindo para uma seção sem 3D, o modelo some mais cedo para não ficar por cima do texto novo
      const fadeStart = k1 ? 0.35 : 0.05;
      const fadeLength = k1 ? 0.42 : 0.3;
      if (k0) weights[k0] = 1 - smoothstep((t - fadeStart) / fadeLength);
      if (k1) weights[k1] = smoothstep((t - 0.52) / 0.42);
    }
    return weights;
  }

  /** Mistura as cores de luz de dois capítulos. */
  updateLightColors(st, k) {
    const l0 = st.light0 || {};
    const l1 = st.light1 || l0;
    ['key', 'accent', 'cool', 'halo'].forEach((name) => {
      if (!l0[name]) return;
      this._colorA.set(l0[name]);
      this._colorB.set(l1[name] || l0[name]);
      this._colorA.lerp(this._colorB, st.t);
      this.lightState[name].lerp(this._colorA, k);
    });
  }

  animate() {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate.bind(this));

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();
    const mobile = isMobileViewport();

    // Movimento suave: o 3D vai atrás do scroll "deslizando" e chega devagar
    this.currentProgress = lerp(this.currentProgress, this.targetProgress, dampFactor(4.2, dt));
    const pointerDamp = dampFactor(2.4, dt);
    this.pointer.smoothX = lerp(this.pointer.smoothX, this.pointer.x, pointerDamp);
    this.pointer.smoothY = lerp(this.pointer.smoothY, this.pointer.y, pointerDamp);

    const st = this.sampleStage(this.currentProgress);
    const weights = this.computeModelWeights(st.scaled);
    // Enquanto o .glb não chega, o modelo fica escondido; quando chega, surge em 0,8 s
    let incoming = 0;
    Object.entries(this.slots).forEach(([key, slot]) => {
      slot.appear = slot.ready ? Math.min(1, slot.appear + dt / 0.8) : 0;
      weights[key] *= smootherstep(slot.appear);
      // brilho extra no meio da entrada de cada modelo (máximo quando ele está pela metade)
      const w = weights[key];
      if (w > 0.02 && w < 0.98) incoming = Math.max(incoming, 4 * w * (1 - w));
    });

    // Flutuação bem lenta
    const floatY = Math.sin(elapsed * 0.9) * 0.055;
    const idleSpin = this.inspectMode ? 0 : Math.sin(elapsed * 0.42) * 0.08;

    this.stageRoot.position.set(st.modelPos[0], st.modelPos[1] + floatY, st.modelPos[2]);
    const rootScale = mobile ? MOBILE_MODEL_SCALE : 1;
    this.stageRoot.scale.setScalar(rootScale);

    if (!this.inspectMode) {
      this.stageRoot.rotation.set(
        st.modelRot[0] + this.pointer.smoothY * 0.06,
        st.modelRot[1] + idleSpin + this.pointer.smoothX * 0.16,
        st.modelRot[2]
      );
    }

    // Sem nenhum modelo na tela (capítulo 5 em diante): limpa o canvas uma vez e para de desenhar,
    // para economizar bateria no celular.
    const maxWeight = Math.max(...Object.values(weights));
    const anyModel = maxWeight > 0.005 || this.inspectMode;
    this.contactShadow.material.opacity = maxWeight;
    if (!anyModel) {
      if (this.hasRenderedFrame) {
        this.renderer.clear();
        this.hasRenderedFrame = false;
      }
      return;
    }
    this.hasRenderedFrame = true;

    // ---------- Luzes ----------
    // As luzes acendem junto com o primeiro modelo e depois acompanham cada capítulo
    if (maxWeight > 0.05) this.lightRamp = Math.min(1, this.lightRamp + dt / 1.9);
    const on = 1 - Math.pow(1 - this.lightRamp, 3); // acende rápido e termina devagar
    this.flash = lerp(this.flash, incoming, dampFactor(5, dt));
    this.updateLightColors(st, dampFactor(3, dt));
    const L = this.lightState;

    // Luz principal varre o modelo de um lado para o outro a cada troca de capítulo
    // (seno do progresso: lado a lado, sem pular) e segue de leve o dedo / mouse.
    const sweep = Math.sin(st.scaled * Math.PI) * 0.75 + this.pointer.smoothX * 0.35;
    const keyAngle = 0.68 + sweep;
    this.keyLight.position.set(Math.sin(keyAngle) * 7.2, 6.4 - this.pointer.smoothY * 1.2, Math.cos(keyAngle) * 7.2);
    this.keyLight.color.copy(L.key);
    this.keyLight.intensity = (1.2 + 1.25 * on) * (1 + this.flash * 0.25);
    this.fillLight.intensity = 0.55 + 0.6 * on;
    this.rimLight.color.copy(L.accent);
    this.rimLight.intensity = (0.6 + 1.6 * on) * (1 + this.flash * 0.5);

    // Luzes que giram em volta do modelo
    const orbitR = 2.3 * rootScale;
    const c = this.stageRoot.position;
    const a = elapsed * 0.34;
    this.orbitA.position.set(c.x + Math.cos(a) * orbitR, c.y + 0.9 + Math.sin(a * 0.7) * 0.4, c.z + Math.sin(a) * orbitR);
    this.orbitB.position.set(c.x + Math.cos(a + Math.PI) * orbitR, c.y - 0.6, c.z + Math.sin(a + Math.PI) * orbitR);
    this.orbitA.color.copy(L.accent);
    this.orbitB.color.copy(L.cool);
    const orbitPower = (mobile ? 7 : 8.5) * on * maxWeight;
    this.orbitA.intensity = orbitPower * (0.85 + 0.15 * Math.sin(elapsed * 1.3));
    this.orbitB.intensity = orbitPower * 0.7;

    // Halo e raios atrás do modelo (ficam um pouco atrás dele, sempre virados para a câmera)
    const haloPos = this._haloPos || (this._haloPos = new THREE.Vector3());
    haloPos.set(c.x, c.y + 0.05, c.z - 1.3);
    const breathe = 1 + Math.sin(elapsed * 0.8) * 0.04;
    const glow = on * maxWeight;
    this.halo.position.copy(haloPos);
    this.halo.scale.setScalar(3.4 * rootScale * breathe * (1 + this.flash * 0.18));
    this.halo.material.color.copy(L.halo);
    this.halo.material.opacity = Math.min(1, glow * (0.78 + this.flash * 0.3));
    this.haloOuter.position.copy(haloPos);
    this.haloOuter.scale.setScalar(6.6 * rootScale * breathe);
    this.haloOuter.material.color.copy(L.accent);
    this.haloOuter.material.opacity = glow * 0.22;
    this.rays.position.copy(haloPos);
    this.rays.scale.setScalar(7.4 * rootScale * (1 + this.flash * 0.1));
    this.rays.material.color.copy(L.accent);
    this.rays.material.rotation = elapsed * 0.035 + st.scaled * 0.4;
    this.rays.material.opacity = glow * (0.13 + this.flash * 0.2);

    // Poeira de luz acompanha o modelo
    this.dust.position.copy(c);
    this.dust.scale.setScalar(rootScale);
    const du = this.dust.material.uniforms;
    du.uTime.value = elapsed;
    du.uPixelRatio.value = this.renderer.getPixelRatio();
    du.uOpacity.value = glow * 0.9;
    du.uColor.value.copy(L.accent).lerp(this._colorA.set('#c99a52'), 0.55);

    // Apply smooth Apple-style scale + rotation + vertical handoff per procedure model
    Object.entries(weights).forEach(([key, w]) => {
      const slot = this.slots[key];
      const active = w > 0.005;
      slot.container.visible = active;
      if (!active) return;
      this.applySlotOpacity(slot, w);

      const soft = this.fadingOut;
      const e = smootherstep(w);
      slot.container.scale.setScalar(lerp(soft ? 0.92 : 0.62, 1.0, e));
      slot.container.position.y = lerp(soft ? -0.1 : -0.38, 0.0, e);
      slot.container.rotation.y = lerp(soft ? 0.2 : 0.7, 0.0, e);
    });

    // Exploded view animation for Implante (Chapter 1 -> Chapter 2)
    const imp = this.proceduralRefs.implante;
    const ex = st.explode;
    imp.crownGroup.position.y = lerp(0.88, 1.48, ex);
    imp.crownGroup.rotation.y = ex * 0.25;
    imp.abutmentGroup.position.y = lerp(0.06, 0.0, ex);
    imp.implantGroup.position.y = lerp(-0.82, -1.42, ex);
    imp.implantGroup.rotation.y = -ex * 0.35;
    imp.halo.rotation.z = elapsed * 0.12;

    // Gentle living breathing motion on Veneers
    const ven = this.proceduralRefs.lentes;
    ven.shells.forEach(({ holder, baseY, idx }) => {
      holder.position.y = baseY + Math.sin(elapsed * 1.4 + idx * 0.7) * 0.035;
    });
    ven.innerRing.rotation.z = elapsed * 0.1;

    // Gentle ring motion on Prosthesis
    this.proceduralRefs.protese.baseRing.rotation.z = -elapsed * 0.08;

    // Camera choreography vs free 360° Orbit Inspect
    if (this.inspectMode) {
      this.controls.update();
    } else {
      const camDamp = dampFactor(3.4, dt);
      const targetCamPos = this._camGoal || (this._camGoal = new THREE.Vector3());
      targetCamPos.set(
        st.cameraPos[0] + this.pointer.smoothX * 0.16,
        st.cameraPos[1] - this.pointer.smoothY * 0.1,
        st.cameraPos[2]
      );
      const targetLookAt = this._lookGoal || (this._lookGoal = new THREE.Vector3());
      targetLookAt.set(...st.cameraTarget);

      this.camPos.lerp(targetCamPos, camDamp);
      this.camTarget.lerp(targetLookAt, camDamp);

      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);

      if (Math.abs(this.camera.fov - st.fov) > 0.02) {
        this.camera.fov = lerp(this.camera.fov, st.fov, camDamp);
        this.camera.updateProjectionMatrix();
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    this.controls.dispose();
    disposeObject(this.scene);
    this.envTexture.dispose();
    this.haloTexture.dispose();
    this.raysTexture.dispose();
    this.renderer.dispose();
  }
}
