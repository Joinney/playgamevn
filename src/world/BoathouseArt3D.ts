import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  UnderwaterShaderUniforms,
  applyUnderwaterCaustics,
  createPainterlyRockTexture,
  createRoofShingleTexture,
  createWoodPlankTexture
} from './ProceduralArt';

export interface BoathouseBuildContext {
  parentGroup: THREE.Group;
  underwaterUniforms: UnderwaterShaderUniforms;
  windowPaneMat: THREE.MeshBasicMaterial;
  lanternGlassMat: THREE.MeshBasicMaterial;
  haloTex: THREE.CanvasTexture;
}

export interface BoathouseBuildResult {
  boathouseGroup: THREE.Group;
  mooredDinghy: THREE.Group;
  boathouseHalo: THREE.Sprite;
  lanternWorldPos: THREE.Vector3;
}

/**
 * Rich procedural clapboard lap-siding texture with crisp horizontal board shadow lines & woodgrain!
 */
function createCedarClapboardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const boards = 14;
  const bh = 512 / boards;
  for (let b = 0; b < boards; b++) {
    const y0 = b * bh;
    const v = ((b * 29) % 18) - 9;
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + bh);
    grad.addColorStop(0, `rgb(${108 + v}, ${116 + v}, ${96 + v})`);
    grad.addColorStop(0.78, `rgb(${122 + v}, ${130 + v}, ${108 + v})`);
    grad.addColorStop(1, `rgb(${84 + v}, ${90 + v}, ${74 + v})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, 512, bh);

    // Subtle horizontal cedar grain streaks
    for (let g = 0; g < 8; g++) {
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(42, 48, 36, 0.16)' : 'rgba(186, 196, 168, 0.12)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const gy = y0 + 4 + (g / 8) * (bh - 8);
      ctx.moveTo(0, gy);
      for (let x = 0; x <= 512; x += 32) {
        ctx.lineTo(x, gy + Math.sin(x * 0.03 + b * 1.7 + g) * 1.5);
      }
      ctx.stroke();
    }

    // Crisp lap-siding drop-shadow under each overlapping board!
    ctx.fillStyle = 'rgba(24, 28, 20, 0.68)';
    ctx.fillRect(0, y0 + bh - 3.2, 512, 3.2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * River-stone cobblestone masonry texture for the cabin's hearth chimney!
 */
function createRiverStoneMasonryTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5c615e';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 9;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 5 + (r % 2);
    const cw = 256 / cols;
    const off = (r % 2) * (cw * 0.45);
    for (let col = -1; col <= cols; col++) {
      const sx = col * cw + off + 3;
      const sy = r * rh + 3;
      const sw = cw - 5;
      const sh = rh - 5;
      const tone = ((r * 23 + col * 41) % 34) - 17;
      const warm = (r + col) % 3 === 0 ? 10 : 0;
      ctx.fillStyle = `rgb(${118 + tone + warm}, ${122 + tone}, ${118 + tone - warm * 0.4})`;
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, 6);
      ctx.fill();

      ctx.strokeStyle = 'rgba(34, 38, 36, 0.65)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Fine diamond-mesh fishing net texture for hanging/drying nets on the porch!
 */
function createFishingNetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  ctx.strokeStyle = 'rgba(216, 202, 172, 0.82)';
  ctx.lineWidth = 1.6;
  const step = 12;
  for (let i = -128; i < 256; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.5);
  return tex;
}

function batchStaticContainer(container: THREE.Group): void {
  container.updateMatrixWorld(true);
  const invRoot = container.matrixWorld.clone().invert();
  const buckets = new Map<
    string,
    {
      mat: THREE.Material;
      cast: boolean;
      receive: boolean;
      geos: THREE.BufferGeometry[];
    }
  >();

  container.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mat = mesh.material as THREE.Material;
    const key = `${mat.uuid}_${mesh.castShadow ? 1 : 0}_${mesh.receiveShadow ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = { mat, cast: mesh.castShadow, receive: mesh.receiveShadow, geos: [] };
      buckets.set(key, b);
    }

    const relMat = invRoot.clone().multiply(mesh.matrixWorld);
    let g = mesh.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(relMat);

    const hasMap = Boolean((mat as THREE.MeshStandardMaterial).map);
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && !(hasMap && attr === 'uv')) {
        g.deleteAttribute(attr);
      }
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (hasMap && !g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    b.geos.push(g);
  });

  container.clear();
  for (const b of buckets.values()) {
    if (b.geos.length === 0) continue;
    const merged = mergeGeometries(b.geos, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, b.mat);
    m.castShadow = b.cast;
    m.receiveShadow = b.receive;
    container.add(m);
    for (const g of b.geos) g.dispose();
  }
}

/**
 * Builds a Richly Detailed, Architecturally Authentic Waterfront Timber Boathouse,
 * Covered Veranda, Boat-Landing Steps, Stone Chimney & Lived-In Angler Props!
 */
export function buildRealisticWaterfrontBoathouse(ctx: BoathouseBuildContext): BoathouseBuildResult {
  const bhGroup = new THREE.Group();
  bhGroup.position.set(-10.8, 0, -8.2);
  bhGroup.rotation.y = 0.18;
  bhGroup.scale.setScalar(0.86);
  ctx.parentGroup.add(bhGroup);

  // Static architecture batch group (collapses ~220 detailed timber/stone/prop meshes into ~9 draw calls!)
  const staticArch = new THREE.Group();
  bhGroup.add(staticArch);

  const plankTex = createWoodPlankTexture();
  const deckTex = plankTex.clone();
  deckTex.needsUpdate = true;
  deckTex.repeat.set(1.5, 1.1);

  const clapboardTex = createCedarClapboardTexture();
  clapboardTex.repeat.set(1.6, 1.5);

  const shingleTex = createRoofShingleTexture();
  shingleTex.repeat.set(2.4, 1.8);

  const stoneTex = createRiverStoneMasonryTexture();
  stoneTex.repeat.set(1.4, 2.8);

  const rockTex = createPainterlyRockTexture();

  // Materials
  const sunBleachedDeckMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    color: 0xc2b69e,
    roughness: 0.84
  });
  const warmCedarDeckMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    color: 0xd8b589,
    roughness: 0.78
  });
  const cabinWallMat = new THREE.MeshStandardMaterial({
    map: clapboardTex,
    color: 0xbec7b2,
    roughness: 0.84
  });
  const darkTimberMat = new THREE.MeshStandardMaterial({
    color: 0x4a392b,
    roughness: 0.86
  });
  const warmTrimWoodMat = new THREE.MeshStandardMaterial({
    color: 0xd6c3a5,
    roughness: 0.76
  });
  const shutterSageMat = new THREE.MeshStandardMaterial({
    color: 0x4b6b58,
    roughness: 0.80
  });
  const doorCedarMat = new THREE.MeshStandardMaterial({
    color: 0x7d4c31,
    roughness: 0.74
  });
  const roofShingleMat = new THREE.MeshStandardMaterial({
    map: shingleTex,
    color: 0xb87e63,
    roughness: 0.80
  });
  const stoneChimneyMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    roughness: 0.88
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x24282b,
    roughness: 0.48,
    metalness: 0.55
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4ad59,
    roughness: 0.34,
    metalness: 0.68
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xd2bc8e,
    roughness: 0.90
  });
  const mossAccentMat = new THREE.MeshStandardMaterial({
    color: 0x62964b,
    roughness: 0.90
  });
  const lifeRingWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.55 });
  const lifeRingRedMat = new THREE.MeshStandardMaterial({ color: 0xc93b2b, roughness: 0.52 });
  const flowerLeafMat = new THREE.MeshStandardMaterial({ color: 0x4d8742, roughness: 0.82 });
  const flowerRedMat = new THREE.MeshStandardMaterial({ color: 0xe3566b, roughness: 0.6 });

  const pilingMat = new THREE.MeshStandardMaterial({ color: 0x594e41, roughness: 0.88 });
  applyUnderwaterCaustics(pilingMat, ctx.underwaterUniforms);
  const wetMossPilingMat = new THREE.MeshStandardMaterial({ color: 0x354a38, roughness: 0.92 });

  const foamCollarMat = new THREE.MeshBasicMaterial({
    color: 0xf7fbfb,
    transparent: true,
    opacity: 0.90,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  const deckY = 1.46;

  // ============================================================================
  // 1. HEAVY SUBMERGED TIMBER PILINGS, TIDE-LINE MOSS, CROSS-CAPS & X-BRACING
  // ============================================================================
  const pilingGrid: [number, number, boolean][] = [
    [-2.25, -2.35, false],
    [0.0, -2.35, false],
    [2.25, -2.35, false],
    [-2.25, 0.85, false],
    [0.0, 0.85, false],
    [2.25, 0.85, false],
    [-2.25, 3.85, true],
    [0.0, 3.85, false],
    [2.25, 3.85, true]
  ];

  pilingGrid.forEach(([px, pz, isBollard]) => {
    const postH = isBollard ? 6.45 : 5.85;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, postH, 12), pilingMat);
    post.position.set(px, isBollard ? -0.52 : -0.82, pz);
    post.castShadow = true;
    bhGroup.add(post);

    // Realistic dark green wet algae/tide band right around the waterline (`y = 0.0..0.38`)
    const tideBand = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.198, 0.42, 12), wetMossPilingMat);
    tideBand.position.set(px, 0.16, pz);
    staticArch.add(tideBand);

    // Crisp waterline foam ring
    const foam = new THREE.Mesh(new THREE.RingGeometry(0.20, 0.44, 18), foamCollarMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(px, 0.035, pz);
    bhGroup.add(foam);

    if (isBollard) {
      // Chamfered bollard cap + multi-turn coiled hemp mooring rope!
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.12, 12), darkTimberMat);
      cap.position.set(px, deckY + 1.30, pz);
      staticArch.add(cap);

      for (let r = 0; r < 3; r++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.032, 6, 16), ropeMat);
        coil.rotation.x = Math.PI / 2 + (r - 1) * 0.06;
        coil.position.set(px, deckY + 0.36 + r * 0.058, pz);
        staticArch.add(coil);
      }
    }
  });

  // Heavy Bolted Transverse Ledger Beams (`Đà ngang đỡ gầm sàn`)
  [-2.35, 0.85, 3.85].forEach((bz) => {
    const ledger = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.22, 0.20), darkTimberMat);
    ledger.position.set(0, deckY - 0.24, bz);
    ledger.castShadow = true;
    staticArch.add(ledger);
  });

  // Longitudinal Stringer Joists (`Dầm dọc`)
  [-2.15, -0.72, 0.72, 2.15].forEach((sx) => {
    const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 6.75), darkTimberMat);
    stringer.position.set(sx, deckY - 0.12, 0.78);
    staticArch.add(stringer);
  });

  // Diagonal Timber X-Bracing between pilings under the dock (`Thanh giằng chéo chữ X chân cọc`)!
  const addXBrace = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const horizLen = Math.hypot(dx, dz);
    const dy = 1.08;
    const braceLen = Math.hypot(horizLen, dy);
    const yaw = Math.atan2(dx, dz);
    const tilt = Math.atan2(dy, horizLen);

    [-1, 1].forEach((dir) => {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, braceLen), darkTimberMat);
      br.position.set((x1 + x2) * 0.5, 0.62, (z1 + z2) * 0.5);
      br.rotation.order = 'YXZ';
      br.rotation.y = yaw;
      br.rotation.x = dir * tilt;
      staticArch.add(br);
    });
  };
  addXBrace(-2.25, 3.85, 0.0, 3.85);
  addXBrace(0.0, 3.85, 2.25, 3.85);
  addXBrace(-2.25, 0.85, -2.25, 3.85);
  addXBrace(2.25, 0.85, 2.25, 3.85);

  // Shoreward Stone & Boulder Abutment anchoring back of boathouse to the headland
  const shoreRockMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    color: 0x7b8d8a,
    roughness: 0.84,
    flatShading: true
  });
  [
    [-1.8, 0.25, -2.85, 1.15, 0.65, 0.95],
    [0.2, 0.18, -2.95, 1.35, 0.58, 1.05],
    [1.85, 0.22, -2.80, 1.05, 0.62, 0.90]
  ].forEach(([rx, ry, rz, sx, sy, sz]) => {
    const rMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), shoreRockMat);
    rMesh.scale.set(sx, sy, sz);
    rMesh.position.set(rx, ry, rz);
    rMesh.receiveShadow = true;
    staticArch.add(rMesh);
  });

  // ============================================================================
  // 2. INDIVIDUAL WEATHERED DECK PLANKS, LOWER BOAT-LANDING STEPS & GUARDRAILS
  // ============================================================================
  for (let i = 0; i < 16; i++) {
    const pz = -2.55 + i * 0.445;
    const isCoveredCabinOrPorch = i < 10;
    const pMat = isCoveredCabinOrPorch ? warmCedarDeckMat : sunBleachedDeckMat;

    // Split some rows into 2 realistic staggered planks with butt-joint seams!
    if (i % 3 === 1) {
      const splitX = (i % 2 === 0 ? -0.45 : 0.55);
      const wLeft = splitX - (-2.50) - 0.02;
      const wRight = 2.50 - splitX - 0.02;

      const pL = new THREE.Mesh(new THREE.BoxGeometry(wLeft, 0.095, 0.405), pMat);
      pL.position.set(-2.50 + wLeft * 0.5, deckY + (i % 2) * 0.004, pz);
      pL.castShadow = true;
      pL.receiveShadow = true;
      staticArch.add(pL);

      const pR = new THREE.Mesh(new THREE.BoxGeometry(wRight, 0.095, 0.405), pMat);
      pR.position.set(2.50 - wRight * 0.5, deckY + ((i + 1) % 2) * 0.004, pz);
      pR.castShadow = true;
      pR.receiveShadow = true;
      staticArch.add(pR);
    } else {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.095, 0.405), pMat);
      plank.position.set(0, deckY + ((i * 5) % 3) * 0.004, pz);
      plank.castShadow = true;
      plank.receiveShadow = true;
      staticArch.add(plank);
    }
  }

  // Fascia rim boards framing deck perimeter cleanly
  const frontRim = new THREE.Mesh(new THREE.BoxGeometry(5.06, 0.16, 0.07), darkTimberMat);
  frontRim.position.set(0, deckY - 0.03, 4.35);
  staticArch.add(frontRim);

  // Wooden Boat-Landing Staircase (`Cầu thang 5 bậc gỗ dẫn xuống bến cập thuyền bên phải +X`)!
  const stairX = 2.82;
  for (let s = 0; s < 5; s++) {
    const sy = deckY - 0.22 * (s + 1);
    const sz = 1.65 + s * 0.34;
    const stepPlank = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.30), sunBleachedDeckMat);
    stepPlank.position.set(stairX, sy, sz);
    stepPlank.castShadow = true;
    stepPlank.receiveShadow = true;
    staticArch.add(stepPlank);
  }
  // Stair stringers + handrail!
  [-0.31, 0.31].forEach((ox) => {
    const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 1.85), darkTimberMat);
    stringer.position.set(stairX + ox, deckY - 0.66, 2.32);
    stringer.rotation.x = 0.56;
    staticArch.add(stringer);
  });
  const stairHandrail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, 1.90), warmTrimWoodMat);
  stairHandrail.position.set(stairX - 0.31, deckY + 0.18, 2.30);
  stairHandrail.rotation.x = 0.56;
  staticArch.add(stairHandrail);

  // Water-level Timber Boat-Landing Platform (`Bệ cập thuyền sát mặt nước` at y = 0.28)!
  for (let lp = 0; lp < 4; lp++) {
    const lPlank = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.075, 0.28), sunBleachedDeckMat);
    lPlank.position.set(stairX + 0.04, 0.28, 3.22 + lp * 0.30);
    lPlank.castShadow = true;
    lPlank.receiveShadow = true;
    staticArch.add(lPlank);
  }
  // Short stub pilings under landing platform
  [3.22, 4.10].forEach((lpz) => {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.11, 2.2, 8), pilingMat);
    sp.position.set(stairX + 0.36, -0.75, lpz);
    bhGroup.add(sp);
  });

  // Slatted Wooden Submerged Fish-Holding Livebox (`Lồng gỗ trữ cá ngâm mặt nước`)!
  const livebox = new THREE.Group();
  livebox.position.set(-2.68, 0.12, 2.35);
  const boxFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.92), darkTimberMat);
  livebox.add(boxFrame);
  for (let sl = -3; sl <= 3; sl++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.03, 0.84), sunBleachedDeckMat);
    slat.position.set(sl * 0.088, 0.22, 0);
    livebox.add(slat);
  }
  staticArch.add(livebox);

  // Left-side Rustic Timber & Sagging Hemp-Rope Dock Guardrail (`Lan can gỗ & dây thừng`)!
  [-1.95, -0.45, 1.05, 2.55, 3.85].forEach((rz, idx, arr) => {
    if (rz > 1.2) {
      const rPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.88, 0.12), darkTimberMat);
      rPost.position.set(-2.38, deckY + 0.46, rz);
      rPost.castShadow = true;
      staticArch.add(rPost);

      const postCap = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.15), warmTrimWoodMat);
      postCap.position.set(-2.38, deckY + 0.91, rz);
      staticArch.add(postCap);
    }

    if (idx > 0 && arr[idx - 1] >= 1.0) {
      const zPrev = arr[idx - 1];
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-2.38, deckY + 0.78, zPrev),
        new THREE.Vector3(-2.38, deckY + 0.64, (zPrev + rz) * 0.5),
        new THREE.Vector3(-2.38, deckY + 0.78, rz)
      );
      const sagRope = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.022, 6, false), ropeMat);
      staticArch.add(sagRope);
    }
  });

  // ============================================================================
  // 3. REALISTIC L-SHAPED CLAPBOARD CABIN, TRIM BOARDS, DOOR & MULLIONED WINDOWS
  // ============================================================================
  const wallH = 2.86;
  const wallCenterY = deckY + 0.05 + wallH * 0.5;

  // Main Left Wing (`x = -2.25 .. +0.25`, `z = -2.35 .. +1.85`, width = 2.5, depth = 4.2)
  const mainWing = new THREE.Mesh(new THREE.BoxGeometry(2.50, wallH, 4.20), cabinWallMat);
  mainWing.position.set(-1.00, wallCenterY, -0.25);
  mainWing.castShadow = true;
  mainWing.receiveShadow = true;
  staticArch.add(mainWing);

  // Rear Alcove Wing (`x = +0.25 .. +2.25`, `z = -2.35 .. +0.35`, width = 2.0, depth = 2.7)
  // Leaves a cozy covered front-right veranda alcove (`x = +0.25 .. +2.35`, `z = +0.35 .. +2.05`)!
  const rearWing = new THREE.Mesh(new THREE.BoxGeometry(2.02, wallH, 2.70), cabinWallMat);
  rearWing.position.set(1.24, wallCenterY, -1.00);
  rearWing.castShadow = true;
  rearWing.receiveShadow = true;
  staticArch.add(rearWing);

  // Baseboard Timber Sill & Vertical Corner Trim Posts (`Nẹp góc cột gỗ & chân tường`)
  const cornerCoords: [number, number][] = [
    [-2.25, 1.85],
    [0.25, 1.85],
    [0.25, 0.35],
    [2.25, 0.35],
    [-2.25, -2.35],
    [2.25, -2.35]
  ];
  cornerCoords.forEach(([cx, cz]) => {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallH + 0.06, 0.14), darkTimberMat);
    trim.position.set(cx, wallCenterY, cz);
    trim.castShadow = true;
    staticArch.add(trim);
  });

  // Front & Rear Gable Pediment Walls (`Đầu hồi tam giác ốp gỗ`)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.32, 0);
  gableShape.lineTo(2.32, 0);
  gableShape.lineTo(0, 1.62);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 4.22, bevelEnabled: false });
  // Map UVs cleanly for clapboard texture on gable!
  const gPos = gableGeo.attributes.position;
  const gUv = gableGeo.attributes.uv;
  for (let i = 0; i < gPos.count; i++) {
    gUv.setXY(i, gPos.getX(i) * 0.35 + 0.5, gPos.getY(i) * 0.55);
  }
  const gableMesh = new THREE.Mesh(gableGeo, cabinWallMat);
  gableMesh.position.set(0, deckY + wallH + 0.02, -2.36);
  gableMesh.castShadow = true;
  staticArch.add(gableMesh);

  // Helper: Detailed 4-Pane Mullioned Glass Window + Louvered Shutters + Optional Flower Box!
  const addDetailedWindow = (
    wx: number,
    wy: number,
    wz: number,
    rotY: number,
    wWidth: number,
    wHeight: number,
    withShutters: boolean,
    withFlowerBox: boolean
  ) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    wg.rotation.y = rotY;

    // Outer projecting timber casing frame + sloped rain-drip header + bottom sill
    const casingBack = new THREE.Mesh(new THREE.BoxGeometry(wWidth + 0.16, wHeight + 0.16, 0.08), warmTrimWoodMat);
    wg.add(casingBack);

    const headerCap = new THREE.Mesh(new THREE.BoxGeometry(wWidth + 0.24, 0.07, 0.14), darkTimberMat);
    headerCap.position.set(0, wHeight * 0.5 + 0.09, 0.03);
    wg.add(headerCap);

    const bottomSill = new THREE.Mesh(new THREE.BoxGeometry(wWidth + 0.26, 0.06, 0.16), darkTimberMat);
    bottomSill.position.set(0, -wHeight * 0.5 - 0.07, 0.04);
    wg.add(bottomSill);

    // Interior cabin depth / dusk-lit pane (`ctx.windowPaneMat`, dynamic day/night!)
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(wWidth, wHeight), ctx.windowPaneMat);
    pane.position.set(0, 0, 0.046);
    // Add pane directly to bhGroup in world-aligned transform so `windowPaneMat` isn't merged with static standard mats if needed,
    // actually batchStaticContainer groups by `mat.uuid`, so `windowPaneMat` stays live & dynamic even when batched!
    wg.add(pane);

    // Crisp 3D Wooden Cross Mullions (`Đố cửa sổ chia 6 ô kính`)!
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.035, wHeight, 0.03), warmTrimWoodMat);
    vBar.position.set(0, 0, 0.056);
    wg.add(vBar);

    [-wHeight * 0.17, wHeight * 0.17].forEach((hy) => {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(wWidth, 0.032, 0.03), warmTrimWoodMat);
      hBar.position.set(0, hy, 0.056);
      wg.add(hBar);
    });

    if (withShutters) {
      const shW = wWidth * 0.46;
      [-1, 1].forEach((side) => {
        const sh = new THREE.Group();
        sh.position.set(side * (wWidth * 0.5 + 0.08 + shW * 0.5), 0, 0.045);
        sh.rotation.y = -side * 0.18; // Slightly angled open against the clapboard wall!
        const shBoard = new THREE.Mesh(new THREE.BoxGeometry(shW, wHeight + 0.04, 0.035), shutterSageMat);
        shBoard.castShadow = true;
        sh.add(shBoard);

        // Shutter louver slats
        for (let sl = -3; sl <= 3; sl++) {
          const louver = new THREE.Mesh(new THREE.BoxGeometry(shW * 0.78, 0.025, 0.048), darkTimberMat);
          louver.position.set(0, sl * (wHeight * 0.11), 0);
          louver.rotation.x = 0.35;
          sh.add(louver);
        }
        wg.add(sh);
      });
    }

    if (withFlowerBox) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(wWidth + 0.12, 0.18, 0.20), doorCedarMat);
      box.position.set(0, -wHeight * 0.5 - 0.18, 0.11);
      box.castShadow = true;
      wg.add(box);

      for (let f = -3; f <= 3; f++) {
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), flowerLeafMat);
        tuft.position.set(f * (wWidth * 0.14), -wHeight * 0.5 - 0.06, 0.12 + (f % 2) * 0.03);
        wg.add(tuft);

        if (f % 2 === 0) {
          const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), flowerRedMat);
          bloom.position.set(f * (wWidth * 0.14), -wHeight * 0.5 - 0.01, 0.15);
          wg.add(bloom);
        }
      }
    }

    staticArch.add(wg);
  };

  // Front Lakeside Window with Sage Shutters & Geranium Flower Box!
  addDetailedWindow(-1.02, deckY + 1.62, 1.86, 0, 0.88, 0.98, true, true);
  // East Boat-Landing Side Window overlooking the moored dinghy!
  addDetailedWindow(2.26, deckY + 1.62, -0.95, Math.PI / 2, 0.82, 0.92, true, false);
  // Upper Attic Gable Window under the roof peak!
  addDetailedWindow(0.0, deckY + wallH + 0.68, 1.87, 0, 0.56, 0.62, false, false);

  // Detailed Paneled Cedar Cabin Door (`Cửa chính gỗ pano + bản lề sắt + tay nắm đồng`) inside Veranda!
  const doorGroup = new THREE.Group();
  doorGroup.position.set(1.22, deckY + 1.12, 0.36);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.12, 0.10), warmTrimWoodMat);
  doorGroup.add(doorFrame);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.90, 1.98, 0.07), doorCedarMat);
  doorLeaf.position.set(0, -0.03, 0.02);
  doorGroup.add(doorLeaf);

  // 4 Recessed Door Panels + Brass Doorknob + Iron Hinges + Threshold Step!
  [
    [-0.20, 0.44, 0.58],
    [0.20, 0.44, 0.58],
    [-0.20, -0.46, 0.62],
    [0.20, -0.46, 0.62]
  ].forEach(([px, py, ph]) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.30, ph, 0.03), darkTimberMat);
    panel.position.set(px, py, 0.048);
    doorGroup.add(panel);
  });
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), brassMat);
  knob.position.set(-0.34, -0.06, 0.09);
  doorGroup.add(knob);
  [-0.65, 0.55].forEach((hy) => {
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.025), ironMat);
    hinge.position.set(0.35, hy, 0.06);
    doorGroup.add(hinge);
  });
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.32), darkTimberMat);
  threshold.position.set(0, -1.03, 0.14);
  doorGroup.add(threshold);
  staticArch.add(doorGroup);

  // ============================================================================
  // 4. COVERED VERANDA PORCH POSTS, KNEE BRACES, STEEP SHINGLE ROOF, RAFTER TAILS & STONE CHIMNEY
  // ============================================================================
  // Veranda Roof Posts + Diagonal Timber Knee Braces (`Cột hiên gỗ & con sơn chéo`)
  const porchPosts: [number, number][] = [
    [-2.22, 3.05],
    [0.18, 3.05],
    [2.22, 3.05],
    [2.22, 1.65]
  ];
  porchPosts.forEach(([px, pz]) => {
    const pPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.52, 0.16), darkTimberMat);
    pPost.position.set(px, deckY + 1.30, pz);
    pPost.castShadow = true;
    staticArch.add(pPost);

    // Decorative plinth base on each porch post
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), warmTrimWoodMat);
    plinth.position.set(px, deckY + 0.14, pz);
    staticArch.add(plinth);

    // Diagonal knee braces at top of front posts
    if (pz > 2.5) {
      [-1, 1].forEach((s) => {
        if ((px < -2 && s < 0) || (px > 2 && s > 0)) return;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.10), darkTimberMat);
        brace.position.set(px + s * 0.22, deckY + 2.28, pz);
        brace.rotation.z = -s * 0.72;
        staticArch.add(brace);
      });
    }
  });

  // Veranda Header Plate Beam
  const porchBeam = new THREE.Mesh(new THREE.BoxGeometry(4.68, 0.18, 0.18), darkTimberMat);
  porchBeam.position.set(0, deckY + 2.54, 3.05);
  porchBeam.castShadow = true;
  staticArch.add(porchBeam);

  const sidePorchBeam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 2.85), darkTimberMat);
  sidePorchBeam.position.set(2.22, deckY + 2.54, 1.70);
  staticArch.add(sidePorchBeam);

  // Lower Veranda Shed Roof (`Mái hiên che bến trước cửa`)
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(4.92, 0.12, 1.65), roofShingleMat);
  porchRoof.position.set(0, deckY + 2.82, 2.48);
  porchRoof.rotation.x = 0.30;
  porchRoof.castShadow = true;
  porchRoof.receiveShadow = true;
  staticArch.add(porchRoof);

  // Veranda Alcove Shed Roof over front door (`x = 0.25..2.35, z = 0.35..1.85`)
  const alcoveRoof = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.12, 1.68), roofShingleMat);
  alcoveRoof.position.set(1.28, deckY + 2.98, 1.08);
  alcoveRoof.rotation.z = -0.22;
  alcoveRoof.castShadow = true;
  staticArch.add(alcoveRoof);

  // Main Steep Cedar-Shingled Gable Roof + Fascia Bargeboards + Exposed Rafter Tails!
  const roofSlopeAngle = 0.58;
  const roofLenZ = 5.05;
  [-1, 1].forEach((side) => {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.14, roofLenZ), roofShingleMat);
    slope.position.set(side * 1.24, deckY + 3.66, -0.22);
    slope.rotation.z = -side * roofSlopeAngle;
    slope.castShadow = true;
    slope.receiveShadow = true;
    staticArch.add(slope);

    // Cream-trimmed Gable Bargeboards (`Diềm mái đầu hồi trước & sau`)
    [-2.74, 2.30].forEach((bz) => {
      const barge = new THREE.Mesh(new THREE.BoxGeometry(3.12, 0.16, 0.06), warmTrimWoodMat);
      barge.position.set(side * 1.24, deckY + 3.64, bz);
      barge.rotation.z = -side * roofSlopeAngle;
      staticArch.add(barge);
    });

    // 10 Exposed Timber Rafter Tails along both eaves (`Hàng đầu đòn tay kèo gỗ dưới mái`)!
    for (let rt = 0; rt < 10; rt++) {
      const rtz = -2.45 + rt * 0.50;
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.09, 0.08), darkTimberMat);
      rafter.position.set(side * 2.48, deckY + 2.82, rtz);
      rafter.rotation.z = -side * roofSlopeAngle;
      staticArch.add(rafter);
    }
  });

  // Timber Ridge Cap + Organic Lakeside Moss Tufts on Shingles (subtle & realistic!)
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, roofLenZ + 0.08), darkTimberMat);
  ridgeCap.position.set(0, deckY + 4.50, -0.22);
  staticArch.add(ridgeCap);

  [
    [-0.85, deckY + 3.98, 0.65, 0.58, 0.58],
    [-1.45, deckY + 3.60, -1.10, 0.68, 0.58],
    [0.95, deckY + 3.92, -0.45, 0.52, -0.58]
  ].forEach(([mx, my, mz, s, rz]) => {
    const mossPatch = new THREE.Mesh(new THREE.DodecahedronGeometry(s * 0.42, 1), mossAccentMat);
    mossPatch.scale.set(1.2, 0.22, 1.4);
    mossPatch.position.set(mx, my, mz);
    mossPatch.rotation.z = rz;
    staticArch.add(mossPatch);
  });

  // Authentic River-Stone Fireplace Chimney + Corbel Cap + Terracotta Flue Pot (`Ống khói đá cuội`)!
  const chimneyX = -2.32;
  const chimneyZ = -0.85;
  const chimneyBase = new THREE.Mesh(new THREE.BoxGeometry(0.72, 4.85, 0.88), stoneChimneyMat);
  chimneyBase.position.set(chimneyX, deckY + 2.42, chimneyZ);
  chimneyBase.castShadow = true;
  chimneyBase.receiveShadow = true;
  staticArch.add(chimneyBase);

  const chimneyCorbel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 1.00), darkTimberMat);
  chimneyCorbel.position.set(chimneyX, deckY + 4.88, chimneyZ);
  staticArch.add(chimneyCorbel);

  const chimneyPot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.38, 10), roofShingleMat);
  chimneyPot.position.set(chimneyX, deckY + 5.12, chimneyZ);
  staticArch.add(chimneyPot);

  // ============================================================================
  // 5. LIVED-IN LAKESIDE ANGLER PROPS (Life Ring, Hanging Net, Rods, Chair, Firewood, Lantern)
  // ============================================================================
  // A. Red-and-White Life Preserver Ring (`Phao cứu sinh trắng-đỏ`) hung on front porch wall!
  const lifeRing = new THREE.Group();
  lifeRing.position.set(0.02, deckY + 1.68, 1.92);
  const ringTorus = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.068, 8, 20), lifeRingWhiteMat);
  ringTorus.castShadow = true;
  lifeRing.add(ringTorus);
  for (let b = 0; b < 4; b++) {
    const ba = (b / 4) * Math.PI * 2 + Math.PI / 4;
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.262, 0.072, 8, 6, 0.36),
      lifeRingRedMat
    );
    band.rotation.z = ba - 0.18;
    lifeRing.add(band);
  }
  staticArch.add(lifeRing);

  // B. Draped Drying Fishing Net + Cork Floats (`Lưới đánh cá phơi hiên nhà`)!
  const netMat = new THREE.MeshStandardMaterial({
    map: createFishingNetTexture(),
    transparent: true,
    alphaTest: 0.18,
    roughness: 0.88,
    side: THREE.DoubleSide
  });
  const netGeo = new THREE.PlaneGeometry(1.75, 1.10, 8, 6);
  const np = netGeo.attributes.position;
  for (let i = 0; i < np.count; i++) {
    const u = np.getX(i) / 0.875; // -1..1
    const v = np.getY(i) / 0.55;  // -1..1
    const sag = (1 - u * u) * 0.18 * (0.6 - v * 0.4);
    np.setY(i, np.getY(i) - sag);
    np.setZ(i, Math.sin(u * 3.0 + v * 2.0) * 0.06);
  }
  netGeo.computeVertexNormals();
  const netMesh = new THREE.Mesh(netGeo, netMat);
  netMesh.position.set(-1.18, deckY + 1.92, 3.06);
  staticArch.add(netMesh);

  for (let fl = -3; fl <= 3; fl++) {
    const cork = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 6), doorCedarMat);
    cork.scale.set(1.3, 0.85, 0.85);
    cork.position.set(-1.18 + fl * 0.24, deckY + 2.42 - (1 - Math.pow(fl / 3, 2)) * 0.08, 3.08);
    staticArch.add(cork);
  }

  // C. Rustic Wooden Porch Chair + Side Table + Enamel Coffee Mug + Stacked Firewood!
  const chair = new THREE.Group();
  chair.position.set(1.68, deckY + 0.05, 1.45);
  chair.rotation.y = -0.45;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.48), warmCedarDeckMat);
  seat.position.y = 0.42;
  seat.castShadow = true;
  chair.add(seat);
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.52, 0.05), warmCedarDeckMat);
  backrest.position.set(0, 0.70, -0.22);
  backrest.rotation.x = -0.14;
  backrest.castShadow = true;
  chair.add(backrest);
  [
    [-0.21, -0.19],
    [0.21, -0.19],
    [-0.21, 0.19],
    [0.21, 0.19]
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), darkTimberMat);
    leg.position.set(lx, 0.21, lz);
    chair.add(leg);
  });
  staticArch.add(chair);

  // Stacked split firewood logs tucked neatly under the front porch overhang!
  for (let row = 0; row < 3; row++) {
    const cols = 4 - (row % 2);
    for (let col = 0; col < cols; col++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.082, 0.56, 7), darkTimberMat);
      log.rotation.z = Math.PI / 2;
      log.position.set(-1.72, deckY + 0.13 + row * 0.135, 2.08 + col * 0.155 + (row % 2) * 0.075);
      log.castShadow = true;
      staticArch.add(log);
    }
  }

  // Leaning Spare Fishing Rod & Wooden Oar beside the cabin door + Oak Rain Barrel & Tackle Crate!
  const leanOar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 2.05, 8), warmCedarDeckMat);
  leanOar.position.set(0.46, deckY + 1.02, 0.52);
  leanOar.rotation.z = -0.16;
  leanOar.rotation.x = 0.12;
  staticArch.add(leanOar);

  const oarPaddle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.03), lifeRingRedMat);
  oarPaddle.position.set(0.32, deckY + 1.82, 0.42);
  oarPaddle.rotation.z = -0.16;
  staticArch.add(oarPaddle);

  const barrel = new THREE.Group();
  barrel.position.set(1.78, deckY + 0.48, 2.48);
  const barrelBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.86, 14), doorCedarMat);
  barrelBody.castShadow = true;
  barrel.add(barrelBody);
  [-0.22, 0.22].forEach((hy) => {
    const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.348, 0.348, 0.045, 14), ironMat);
    hoop.position.y = hy;
    barrel.add(hoop);
  });
  staticArch.add(barrel);

  // Coiled mooring rope + slatted fish crate on front dock apron
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.58), warmCedarDeckMat);
  crate.position.set(-1.58, deckY + 0.32, 3.55);
  crate.rotation.y = 0.18;
  crate.castShadow = true;
  staticArch.add(crate);

  for (let c = 0; c < 3; c++) {
    const deckCoil = new THREE.Mesh(new THREE.TorusGeometry(0.24 - c * 0.055, 0.026, 6, 14), ropeMat);
    deckCoil.rotation.x = Math.PI / 2;
    deckCoil.position.set(1.42, deckY + 0.075, 3.68);
    staticArch.add(deckCoil);
  }

  // D. Wrought-Iron Gooseneck Dock Oil Lantern at Front-Right Bollard!
  const lPostX = 2.25;
  const lPostZ = 3.55;
  const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.88, 8), ironMat);
  lanternPost.position.set(lPostX, deckY + 0.98, lPostZ);
  lanternPost.castShadow = true;
  staticArch.add(lanternPost);

  const archCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(lPostX, deckY + 1.88, lPostZ),
    new THREE.Vector3(lPostX, deckY + 2.15, lPostZ + 0.22),
    new THREE.Vector3(lPostX, deckY + 1.88, lPostZ + 0.42)
  );
  const gooseneck = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 8, 0.026, 6, false), ironMat);
  staticArch.add(gooseneck);

  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.14, 8), ironMat);
  lCap.position.set(lPostX, deckY + 1.78, lPostZ + 0.42);
  staticArch.add(lCap);

  const lCageBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.04, 8), ironMat);
  lCageBase.position.set(lPostX, deckY + 1.48, lPostZ + 0.42);
  staticArch.add(lCageBase);

  const lanternGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.082, 0.22, 10),
    ctx.lanternGlassMat
  );
  lanternGlass.position.set(lPostX, deckY + 1.62, lPostZ + 0.42);
  bhGroup.add(lanternGlass);

  const boathouseHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: ctx.haloTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  boathouseHalo.scale.set(1.35, 1.35, 1);
  boathouseHalo.position.set(lPostX, deckY + 1.62, lPostZ + 0.42);
  bhGroup.add(boathouseHalo);

  // Merge all ~220 static architectural meshes by material into ~9 draw calls!
  batchStaticContainer(staticArch);

  // ============================================================================
  // 6. DETAILED BOBBING MOORED WOODEN DINGHY BESIDE THE LANDING STEPS!
  // ============================================================================
  const dinghy = new THREE.Group();
  dinghy.position.set(3.95, 0.08, 2.85);
  dinghy.rotation.y = 0.24;

  // Sculpted hollow wooden dinghy hull (NOT a solid filled cylinder!)
  const dSteps = 14;
  const dLen = 2.55;
  const dHalfW = 0.62;
  const dH = 0.40;
  const dVerts: number[] = [];
  const dIdx: number[] = [];
  for (let i = 0; i <= dSteps; i++) {
    const t = i / dSteps;
    const z = (t - 0.48) * dLen;
    const w = Math.max(
      0.03,
      t < 0.35
        ? dHalfW * (0.75 + (t / 0.35) * 0.25)
        : dHalfW * Math.pow(Math.cos(((t - 0.35) / 0.65) * (Math.PI * 0.5)), 0.78)
    );
    const sheer = Math.pow(Math.abs(t - 0.45) * 1.3, 2.0) * 0.09;
    dVerts.push(
      -w, dH + sheer, z,
      -w * 0.78, 0.06, z,
      0, 0.02, z,
      w * 0.78, 0.06, z,
      w, dH + sheer, z
    );
  }
  for (let i = 0; i < dSteps; i++) {
    const rA = i * 5;
    const rB = (i + 1) * 5;
    for (let j = 0; j < 4; j++) {
      dIdx.push(rA + j, rB + j, rA + j + 1);
      dIdx.push(rA + j + 1, rB + j, rB + j + 1);
    }
  }
  const dHullGeo = new THREE.BufferGeometry();
  dHullGeo.setAttribute('position', new THREE.Float32BufferAttribute(dVerts, 3));
  dHullGeo.setIndex(dIdx);
  dHullGeo.computeVertexNormals();
  const dinghyHullMat = new THREE.MeshStandardMaterial({
    color: 0x8b5638,
    roughness: 0.74,
    side: THREE.DoubleSide
  });
  const dHull = new THREE.Mesh(dHullGeo, dinghyHullMat);
  dHull.castShadow = true;
  dinghy.add(dHull);

  const dTransom = new THREE.Mesh(new THREE.BoxGeometry(dHalfW * 1.5, 0.38, 0.06), dinghyHullMat);
  dTransom.position.set(0, 0.24, -0.48 * dLen);
  dinghy.add(dTransom);

  [-0.55, 0.15, 0.75].forEach((bz, bi) => {
    const bw = bi === 2 ? 0.68 : 1.02;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.055, 0.24), warmCedarDeckMat);
    bench.position.set(0, 0.28, bz);
    dinghy.add(bench);
  });

  // Stowed wooden oar resting inside moored dinghy
  const stowedDinghyOar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 1.85, 6), sunBleachedDeckMat);
  stowedDinghyOar.rotation.x = Math.PI / 2;
  stowedDinghyOar.rotation.z = 0.12;
  stowedDinghyOar.position.set(0.14, 0.32, -0.05);
  dinghy.add(stowedDinghyOar);

  bhGroup.add(dinghy);

  // Mooring painter rope from landing platform bollard to dinghy bow!
  const tieRopeGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(stairX + 0.35, 0.34, 4.02),
    new THREE.Vector3(3.55, 0.22, 4.06),
    new THREE.Vector3(4.22, 0.38, 4.10)
  ]);
  bhGroup.add(new THREE.Line(tieRopeGeo, new THREE.LineBasicMaterial({ color: 0xd8c398 })));

  bhGroup.updateMatrixWorld(true);
  const lanternWorldPos = new THREE.Vector3(lPostX, deckY + 1.55, lPostZ + 0.42).applyMatrix4(
    bhGroup.matrixWorld
  );

  return {
    boathouseGroup: bhGroup,
    mooredDinghy: dinghy,
    boathouseHalo,
    lanternWorldPos
  };
}
