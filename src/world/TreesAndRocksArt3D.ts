import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { UnderwaterShaderUniforms, applyUnderwaterCaustics, createPainterlyRockTexture, fbm3D } from './ProceduralArt';

export interface SharedTreeMaterials {
  oakBarkMat: THREE.MeshStandardMaterial;
  birchBarkMat: THREE.MeshStandardMaterial;
  pineBoughMat: THREE.MeshStandardMaterial;
  broadleafLushMat: THREE.MeshStandardMaterial;
  broadleafGoldenMat: THREE.MeshStandardMaterial;
  willowCrownLeafMat: THREE.MeshStandardMaterial;
  willowFrondMat: THREE.MeshStandardMaterial;
}

let cachedTreeMats: SharedTreeMaterials | null = null;

/**
 * Deeply fissured natural tree bark texture (for Oaks, Pines & Weeping Willow).
 */
function createNaturalBarkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#4e3b2c';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 42; i++) {
    const x = (i / 42) * 256;
    const dark = i % 2 === 0;
    ctx.strokeStyle = dark ? 'rgba(26, 18, 12, 0.62)' : 'rgba(112, 88, 66, 0.45)';
    ctx.lineWidth = dark ? 3.2 : 4.5;
    ctx.beginPath();
    for (let y = 0; y <= 256; y += 16) {
      const wx = x + Math.sin(y * 0.045 + i * 1.3) * 5.5 + Math.cos(y * 0.11 - i) * 2.2;
      if (y === 0) ctx.moveTo(wx, y);
      else ctx.lineTo(wx, y);
    }
    ctx.stroke();
  }

  // Subtle green-grey lichen flecks on bark ridges
  ctx.fillStyle = 'rgba(118, 138, 96, 0.18)';
  for (let k = 0; k < 28; k++) {
    const lx = ((k * 73) % 240) + 8;
    const ly = ((k * 137) % 240) + 8;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 6 + (k % 5), 9 + (k % 6), 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 2.2);
  return tex;
}

/**
 * Authentic Silver Birch bark texture (`Vỏ cây bạch dương trắng có mắt vỏ đen tự nhiên`).
 */
function createSilverBirchBarkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#dcd8cc');
  grad.addColorStop(0.5, '#efece2');
  grad.addColorStop(1, '#d6d2c5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Dark fissured basal bark at the bottom of birch trunk
  const baseGrad = ctx.createLinearGradient(0, 205, 0, 256);
  baseGrad.addColorStop(0, 'rgba(48, 44, 40, 0)');
  baseGrad.addColorStop(1, 'rgba(42, 38, 34, 0.92)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 200, 256, 56);

  // Characteristic horizontal dark lenticel dashes & peeling bark striations
  for (let i = 0; i < 55; i++) {
    const x = (i * 47) % 236;
    const y = (i * 83) % 235;
    const w = 12 + (i % 4) * 9;
    const h = 2.2 + (i % 3) * 1.8;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(42, 38, 35, 0.85)' : 'rgba(68, 62, 56, 0.55)';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y, w * 0.5, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Paints an airy, high-detail botanical spray of ~68 individual serrated/ovate leaves
 * with midrib veins, woody twigs, interior depth shading & crisp alpha cutouts!
 */
function createBroadleafClusterTexture(hueBase: number, satBase: number, lightBoost = 0): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 272;

  // 1. Subtle interior woodybranch twigs radiating from bough stem
  ctx.strokeStyle = 'rgba(76, 56, 38, 0.88)';
  for (let b = 0; b < 7; b++) {
    const ang = -Math.PI * 0.88 + (b / 6) * Math.PI * 0.76;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(cx, 465);
    ctx.quadraticCurveTo(
      cx + Math.cos(ang) * 95,
      355 + Math.sin(ang) * 65,
      cx + Math.cos(ang) * 185,
      cy + Math.sin(ang) * 165
    );
    ctx.stroke();
  }

  // Helper to paint a single crisp botanical leaf with pointed apex & central vein
  const drawSingleLeaf = (
    lx: number,
    ly: number,
    rot: number,
    len: number,
    wid: number,
    hue: number,
    sat: number,
    lit: number
  ) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);

    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, `hsl(${hue - 4}, ${sat}%, ${Math.max(18, lit - 10)}%)`);
    g.addColorStop(0.55, `hsl(${hue}, ${sat + 4}%, ${lit}%)`);
    g.addColorStop(1, `hsl(${hue - 6}, ${sat + 8}%, ${Math.min(78, lit + 9)}%)`);

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.28, -wid, len * 0.74, -wid * 0.72, len, 0);
    ctx.bezierCurveTo(len * 0.74, wid * 0.72, len * 0.28, wid, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle dark leaf outline for crisp individual-leaf definition at all distances!
    ctx.strokeStyle = `hsla(${hue + 6}, ${sat - 8}%, ${Math.max(12, lit - 20)}%, 0.55)`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Central leaf midrib vein
    ctx.strokeStyle = `hsla(${hue - 10}, ${sat + 6}%, ${Math.min(84, lit + 16)}%, 0.52)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(len * 0.84, 0);
    ctx.stroke();

    ctx.restore();
  };

  // Layer 1: Deeper shaded interior leaves (gives rich 3D volume!)
  for (let i = 0; i < 34; i++) {
    const a = i * 2.39996;
    const r = 24 + Math.sqrt(i / 34) * 168;
    const lx = cx + Math.cos(a) * r * 1.04;
    const ly = cy + Math.sin(a) * r * 0.96 - 16;
    const outAng = Math.atan2(ly - (cy + 30), lx - cx) + Math.sin(i * 1.9) * 0.42;
    const len = 54 + (i % 4) * 11;
    const wid = len * 0.44;
    drawSingleLeaf(lx, ly, outAng, len, wid, hueBase + (i % 5) - 2, satBase - 4, 29 + lightBoost + (i % 4) * 3);
  }

  // Layer 2: Sunlit outer & upper individual leaves (crisp leafy silhouette!)
  for (let i = 0; i < 42; i++) {
    const a = i * 2.39996 + 0.85;
    const r = 18 + Math.sqrt((i + 0.4) / 42) * 192;
    const lx = cx + Math.cos(a) * r * 1.02;
    const ly = cy + Math.sin(a) * r * 0.94 - 22;
    const outAng = Math.atan2(ly - (cy + 25), lx - cx) + Math.cos(i * 2.3) * 0.38;
    const len = 48 + (i % 5) * 9;
    const wid = len * 0.42;
    const sunLift = Math.max(0, (cy - ly) / 210) * 10;
    drawSingleLeaf(
      lx,
      ly,
      outAng,
      len,
      wid,
      hueBase - 3 + (i % 6),
      satBase + 4,
      40 + lightBoost + sunLift + (i % 3) * 4
    );
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Paints a feathered Conifer Pine Bough (`Cành lá kim thông chi tiết`) with woody branch
 * and hundreds of radiating individual pine needles!
 */
function createFeatheredPineBoughTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;

  // Central woody pine branchlet + side shoots
  const shoots: [number, number, number, number][] = [
    [cx, 48, cx, 470],
    [cx, 130, cx - 155, 310],
    [cx, 130, cx + 155, 310],
    [cx, 225, cx - 195, 415],
    [cx, 225, cx + 195, 415],
    [cx, 320, cx - 130, 468],
    [cx, 320, cx + 130, 468]
  ];

  // Draw dense radiating pine-needle fans along every shoot!
  shoots.forEach(([x0, y0, x1, y1], sIdx) => {
    const steps = sIdx === 0 ? 22 : 14;
    for (let st = 0; st <= steps; st++) {
      const t = st / steps;
      const sx = x0 + (x1 - x0) * t;
      const sy = y0 + (y1 - y0) * t;
      const branchAng = Math.atan2(y1 - y0, x1 - x0);

      for (let n = 0; n < 14; n++) {
        const side = n % 2 === 0 ? 1 : -1;
        const fanSpread = side * (0.32 + ((n >> 1) / 7) * 0.85);
        const nAng = branchAng + fanSpread;
        const nLen = (34 + ((st + n) % 4) * 10) * (1 - t * 0.22);
        const isBright = n >= 8;
        ctx.strokeStyle = isBright
          ? `hsla(${132 - (n % 5) * 2}, 42%, ${42 + (st % 3) * 5}%, 0.95)`
          : `hsla(${138 + (n % 4)}, 38%, ${25 + (st % 3) * 4}%, 0.92)`;
        ctx.lineWidth = isBright ? 2.6 : 3.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(nAng) * nLen, sy + Math.sin(nAng) * nLen);
        ctx.stroke();
      }
    }

    ctx.strokeStyle = 'rgba(78, 54, 36, 0.85)';
    ctx.lineWidth = sIdx === 0 ? 6 : 4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Paints a slender drooping Weeping Willow whip lined with 38 individual lance-shaped willow leaves!
 */
export function createDetailedWillowLeafSprayTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 192, 512);

  // Slender golden-olive drooping willow stem
  ctx.strokeStyle = 'rgba(116, 112, 62, 0.90)';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(96, 0);
  for (let y = 0; y <= 500; y += 25) {
    ctx.lineTo(96 + Math.sin(y * 0.018) * 6, y);
  }
  ctx.stroke();

  // Alternating narrow lance-shaped willow leaves (`lá liễu thon nhọn hai bên cành`)!
  const pairs = 20;
  for (let p = 0; p < pairs; p++) {
    const t = p / pairs;
    const stemY = 14 + t * 468;
    const stemX = 96 + Math.sin(stemY * 0.018) * 6;
    const leafLen = (58 - t * 20) * (0.9 + (p % 3) * 0.08);
    const leafWid = 8.5 - t * 2.2;

    [-1, 1].forEach((side, sIdx) => {
      const ly = stemY + sIdx * 9;
      const ang = Math.PI * 0.5 + side * (0.48 - t * 0.16);
      const hue = 84 + Math.round((1 - t) * 16) + (p % 3) * 2;
      const lit = 44 + Math.round(t * 18);

      ctx.save();
      ctx.translate(stemX, ly);
      ctx.rotate(ang);

      const g = ctx.createLinearGradient(0, 0, leafLen, 0);
      g.addColorStop(0, `hsl(${hue + 6}, 46%, ${lit - 8}%)`);
      g.addColorStop(0.6, `hsl(${hue}, 54%, ${lit}%)`);
      g.addColorStop(1, `hsl(${hue - 6}, 60%, ${lit + 10}%)`);
      ctx.fillStyle = g;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(leafLen * 0.42, -leafWid, leafLen, 0);
      ctx.quadraticCurveTo(leafLen * 0.42, leafWid, 0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `hsla(${hue + 8}, 40%, ${lit - 16}%, 0.45)`;
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();
    });
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function getSharedTreeMaterials(): SharedTreeMaterials {
  if (cachedTreeMats) return cachedTreeMats;

  const barkTex = createNaturalBarkTexture();
  const birchTex = createSilverBirchBarkTexture();
  const pineTex = createFeatheredPineBoughTexture();
  const lushLeafTex = createBroadleafClusterTexture(108, 44, 2);
  const goldenLeafTex = createBroadleafClusterTexture(88, 50, 7);
  const willowCrownTex = createBroadleafClusterTexture(96, 46, 5);
  const willowFrondTex = createDetailedWillowLeafSprayTexture();

  cachedTreeMats = {
    oakBarkMat: new THREE.MeshStandardMaterial({
      map: barkTex,
      color: 0xcbbfb2,
      roughness: 0.90
    }),
    birchBarkMat: new THREE.MeshStandardMaterial({
      map: birchTex,
      roughness: 0.78
    }),
    pineBoughMat: new THREE.MeshStandardMaterial({
      map: pineTex,
      alphaTest: 0.35,
      roughness: 0.78,
      side: THREE.DoubleSide
    }),
    broadleafLushMat: new THREE.MeshStandardMaterial({
      map: lushLeafTex,
      alphaTest: 0.34,
      roughness: 0.74,
      side: THREE.DoubleSide
    }),
    broadleafGoldenMat: new THREE.MeshStandardMaterial({
      map: goldenLeafTex,
      alphaTest: 0.34,
      roughness: 0.74,
      side: THREE.DoubleSide
    }),
    willowCrownLeafMat: new THREE.MeshStandardMaterial({
      map: willowCrownTex,
      alphaTest: 0.34,
      roughness: 0.74,
      side: THREE.DoubleSide
    }),
    willowFrondMat: new THREE.MeshStandardMaterial({
      map: willowFrondTex,
      alphaTest: 0.28,
      roughness: 0.72,
      side: THREE.DoubleSide
    })
  };

  return cachedTreeMats;
}

/**
 * Builds a lush 3D Leafy Crown Cloud from intersecting curved leaf-spray cards
 * with SPHERICALIZED OUTWARD NORMALS so sunlight shades the entire crown seamlessly
 * while preserving crisp individual-leaf silhouettes!
 */
function createLeafyCrownClusterGeo(radius: number, cardCount: number, seed: number): THREE.BufferGeometry {
  const cards: THREE.BufferGeometry[] = [];

  for (let i = 0; i < cardCount; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / cardCount);
    const theta = i * 2.39996 + seed;

    const rShell = radius * (0.42 + 0.38 * ((i * 7) % 3) * 0.5);
    const cx = Math.sin(phi) * Math.cos(theta) * rShell;
    const cy = Math.cos(phi) * rShell * 0.78 + radius * 0.12;
    const cz = Math.sin(phi) * Math.sin(theta) * rShell;

    const cardSize = radius * (1.12 + ((i * 13) % 4) * 0.08);
    const plane = new THREE.PlaneGeometry(cardSize, cardSize, 2, 2);
    const pp = plane.attributes.position;
    for (let k = 0; k < pp.count; k++) {
      const px = pp.getX(k);
      const py = pp.getY(k);
      // Slight saucer cup so leaf sprays wrap naturally around the crown!
      const dish = -((px * px + py * py) / (cardSize * cardSize)) * (cardSize * 0.28);
      pp.setZ(k, dish);
    }

    const dummy = new THREE.Object3D();
    dummy.position.set(cx, cy, cz);
    dummy.lookAt(cx * 2.2, cy * 2.2 + 0.35, cz * 2.2);
    dummy.rotateZ((i * 1.7 + seed) % (Math.PI * 2));
    dummy.updateMatrix();

    const nonIdx = plane.toNonIndexed();
    nonIdx.applyMatrix4(dummy.matrix);
    cards.push(nonIdx);
    plane.dispose();
  }

  const merged = mergeGeometries(cards, false)!;
  for (const c of cards) c.dispose();

  // Sphericalize normals outward from crown center `(0, 0, 0)` for plush Studio-Ghibli lighting!
  const pos = merged.attributes.position;
  const norm = merged.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i) + radius * 0.15, pos.getZ(i)).normalize();
    norm.setXYZ(i, v.x, v.y, v.z);
  }
  norm.needsUpdate = true;
  return merged;
}

/**
 * Curved tapered wooden trunk / limb with root flare!
 */
function createTaperedBranchGeo(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegs = 8,
  radialSegs = 7
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(uv.getX(i), 0, 1);
    const center = curve.getPoint(t);
    // Natural root flare near t = 0
    const rootFlare = t < 0.18 ? 1.0 + Math.pow((0.18 - t) / 0.18, 2.0) * 0.42 : 1.0;
    const r = THREE.MathUtils.lerp(rStart, rEnd, t) * rootFlare;
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * r,
      center.y + (pos.getY(i) - center.y) * r,
      center.z + (pos.getZ(i) - center.z) * r
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 1. Realistic Feathered Conifer Pine Tree (`Cây thông lá kim có vỏ nhám & cành lá kim rủ tự nhiên`)
 */
export function createRealisticPineTree(height: number, seed: number): THREE.Group {
  const mats = getSharedTreeMaterials();
  const g = new THREE.Group();

  const leanX = Math.sin(seed * 1.7) * 0.18;
  const leanZ = Math.cos(seed * 2.1) * 0.18;
  const trunkGeo = createTaperedBranchGeo(
    [
      new THREE.Vector3(0, -0.15, 0),
      new THREE.Vector3(leanX * 0.4, height * 0.42, leanZ * 0.4),
      new THREE.Vector3(leanX, height * 0.90, leanZ)
    ],
    height * 0.045,
    height * 0.010,
    9,
    7
  );
  const trunk = new THREE.Mesh(trunkGeo, mats.oakBarkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // 5 Tiered Whorls of Curved Feathered Pine-Needle Boughs!
  const tiers = 5;
  const boughCards: THREE.BufferGeometry[] = [];

  for (let t = 0; t < tiers; t++) {
    const frac = t / (tiers - 1); // 0 = bottom wide boughs -> 1 = top leader crown
    const y = height * (0.28 + frac * 0.60);
    const cx = leanX * (0.28 + frac * 0.65);
    const cz = leanZ * (0.28 + frac * 0.65);
    const boughsInTier = t === tiers - 1 ? 4 : 6;
    const boughLen = height * (0.38 - frac * 0.21);
    const boughWid = boughLen * 0.92;

    for (let b = 0; b < boughsInTier; b++) {
      const ang = (b / boughsInTier) * Math.PI * 2 + t * 0.58 + seed;
      const card = new THREE.PlaneGeometry(boughWid, boughLen, 2, 3);
      // Translate so top of texture (y = +boughLen/2) attaches right at the trunk!
      card.translate(0, -boughLen * 0.46, 0);
      const cp = card.attributes.position;
      for (let k = 0; k < cp.count; k++) {
        const py = -cp.getY(k) / boughLen; // 0 at trunk -> 1 at outer tip
        const px = cp.getX(k);
        // Arching pine bough curve with gentle upward-swept pine needle tips!
        const archZ = Math.sin(py * Math.PI * 0.85) * (boughLen * 0.16) - Math.pow(px / boughWid, 2) * 0.12;
        cp.setZ(k, archZ);
      }

      const dummy = new THREE.Object3D();
      dummy.position.set(cx, y, cz);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.y = ang;
      // Tilt bough outward from trunk (~62 deg at bottom, steeper ~38 deg near top!)
      dummy.rotation.x = 1.12 - frac * 0.38;
      dummy.updateMatrix();

      const nonIdx = card.toNonIndexed();
      nonIdx.applyMatrix4(dummy.matrix);
      boughCards.push(nonIdx);
      card.dispose();
    }
  }

  const foliageGeo = mergeGeometries(boughCards, false)!;
  for (const c of boughCards) c.dispose();
  // Soft upward-outward conifer normals for rich sunlit needle shading
  const fPos = foliageGeo.attributes.position;
  const fNorm = foliageGeo.attributes.normal;
  const nv = new THREE.Vector3();
  for (let i = 0; i < fPos.count; i++) {
    nv.set(fPos.getX(i), Math.max(0.35, (fPos.getY(i) - height * 0.35) * 0.65), fPos.getZ(i)).normalize();
    fNorm.setXYZ(i, nv.x, nv.y, nv.z);
  }
  const foliageMesh = new THREE.Mesh(foliageGeo, mats.pineBoughMat);
  foliageMesh.castShadow = true;
  foliageMesh.receiveShadow = true;
  g.add(foliageMesh);

  return g;
}

/**
 * 2. Realistic Forked Silver Birch Tree (`Cây bạch dương thân trắng có cành nhánh & tán lá chi tiết`)
 */
export function createRealisticBirchTree(height: number, seed: number): THREE.Group {
  const mats = getSharedTreeMaterials();
  const g = new THREE.Group();

  const sway = Math.sin(seed * 1.9) * 0.24;
  // Main graceful curved white birch trunk
  const mainTrunk = createTaperedBranchGeo(
    [
      new THREE.Vector3(0, -0.12, 0),
      new THREE.Vector3(sway * 0.5, height * 0.36, 0.08),
      new THREE.Vector3(sway, height * 0.72, -0.06)
    ],
    height * 0.030,
    height * 0.011,
    8,
    7
  );
  const tMesh = new THREE.Mesh(mainTrunk, mats.birchBarkMat);
  tMesh.castShadow = true;
  g.add(tMesh);

  // Secondary forked birch limb!
  const forkLimb = createTaperedBranchGeo(
    [
      new THREE.Vector3(sway * 0.35, height * 0.28, 0.05),
      new THREE.Vector3(sway - 0.38, height * 0.52, 0.28),
      new THREE.Vector3(sway - 0.58, height * 0.66, 0.38)
    ],
    height * 0.020,
    height * 0.008,
    6,
    6
  );
  const fMesh = new THREE.Mesh(forkLimb, mats.birchBarkMat);
  fMesh.castShadow = true;
  g.add(fMesh);

  // Airy, sunlit golden-lime & emerald individual-leaf birch crowns!
  const leafMat = Math.floor(seed) % 2 === 0 ? mats.broadleafGoldenMat : mats.broadleafLushMat;
  const crownSpecs: [number, number, number, number, number][] = [
    [sway, height * 0.76, -0.05, height * 0.27, 11],
    [sway - 0.56, height * 0.66, 0.36, height * 0.21, 9],
    [sway + 0.42, height * 0.62, -0.24, height * 0.20, 8]
  ];
  crownSpecs.forEach(([cx, cy, cz, cr, cards], idx) => {
    const cGeo = createLeafyCrownClusterGeo(cr, cards, seed + idx * 2.1);
    const cMesh = new THREE.Mesh(cGeo, leafMat);
    cMesh.position.set(cx, cy, cz);
    cMesh.castShadow = true;
    cMesh.receiveShadow = true;
    g.add(cMesh);
  });

  return g;
}

/**
 * 3. Realistic Spreading Broadleaf Lakeside Oak / Maple Tree (`Cây cổ thụ thân gỗ xòe cành & tán lá dày`)
 */
export function createRealisticBroadleafTree(height: number, seed: number): THREE.Group {
  const mats = getSharedTreeMaterials();
  const g = new THREE.Group();

  // Sturdy flared oak trunk + 3 spreading wooden boughs!
  const trunkGeo = createTaperedBranchGeo(
    [
      new THREE.Vector3(0, -0.15, 0),
      new THREE.Vector3(0.06, height * 0.25, -0.04),
      new THREE.Vector3(0.02, height * 0.52, 0.02)
    ],
    height * 0.058,
    height * 0.026,
    7,
    8
  );
  const trunk = new THREE.Mesh(trunkGeo, mats.oakBarkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const boughDirs: [number, number, number, number][] = [
    [0.68, height * 0.66, 0.42, height * 0.30],
    [-0.62, height * 0.64, 0.38, height * 0.28],
    [0.05, height * 0.76, -0.52, height * 0.32],
    [-0.12, height * 0.84, 0.08, height * 0.31]
  ];

  const leafMat = Math.floor(seed) % 3 === 0 ? mats.broadleafGoldenMat : mats.broadleafLushMat;
  boughDirs.forEach(([bx, by, bz, cr], bIdx) => {
    const limbGeo = createTaperedBranchGeo(
      [
        new THREE.Vector3(0.03, height * 0.36, 0),
        new THREE.Vector3(bx * 0.55, (height * 0.36 + by) * 0.52, bz * 0.55),
        new THREE.Vector3(bx, by - cr * 0.2, bz)
      ],
      height * 0.028,
      height * 0.011,
      5,
      6
    );
    const limb = new THREE.Mesh(limbGeo, mats.oakBarkMat);
    limb.castShadow = true;
    g.add(limb);

    const crownGeo = createLeafyCrownClusterGeo(cr, 11, seed + bIdx * 3.3);
    const crown = new THREE.Mesh(crownGeo, leafMat);
    crown.position.set(bx, by, bz);
    crown.castShadow = true;
    crown.receiveShadow = true;
    g.add(crown);
  });

  return g;
}

/**
 * 4. Hero Gnarled Lakeside Weeping Willow (`Cây liễu cổ thụ rủ bóng cạnh nhà thuyền`)
 * Zero faceted polygons: gnarled multi-limb bark trunk, leafy dome crown, and 92 feathered leaf-curtain whips!
 */
export function buildRealisticWeepingWillow(
  parentGroup: THREE.Group,
  underwaterUniforms: UnderwaterShaderUniforms,
  willowFrondsOut: THREE.Mesh[]
): void {
  const mats = getSharedTreeMaterials();
  const rockTex = createPainterlyRockTexture();

  const wg = new THREE.Group();
  wg.position.set(-16.8, 0, -8.4);
  parentGroup.add(wg);

  // Mossy sculpted island bank beneath the willow's roots
  let bankGeo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 3);
  bankGeo.deleteAttribute('normal');
  bankGeo = mergeVertices(bankGeo, 1e-4);
  const bp = bankGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    let vx = bp.getX(i);
    let vy = bp.getY(i);
    let vz = bp.getZ(i);
    const n = fbm3D(vx * 1.4 + 17, vy * 1.4 + 11, vz * 1.4 - 17, 4);
    const disp = 0.86 + n * 0.26;
    vx *= 3.25 * disp;
    vy *= 1.25 * disp;
    vz *= 3.05 * disp;
    if (vy > 0.55) vy = 0.55 + (vy - 0.55) * 0.25;
    bp.setXYZ(i, vx, vy, vz);
  }
  bankGeo.computeVertexNormals();
  const bankMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    color: 0x587a52,
    roughness: 0.86
  });
  applyUnderwaterCaustics(bankMat, underwaterUniforms, 0.35);
  const bank = new THREE.Mesh(bankGeo, bankMat);
  bank.position.y = -0.14;
  bank.receiveShadow = true;
  wg.add(bank);

  const shoreRing = new THREE.Mesh(
    new THREE.RingGeometry(2.70, 3.04, 36),
    new THREE.MeshBasicMaterial({
      color: 0xf6fbfb,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  shoreRing.rotation.x = -Math.PI / 2;
  shoreRing.position.y = 0.032;
  wg.add(shoreRing);

  // Gnarled leaning main willow trunk + 4 heavy overarching limbs + buttress roots!
  const willowWoodGeos: THREE.BufferGeometry[] = [];
  willowWoodGeos.push(
    createTaperedBranchGeo(
      [
        new THREE.Vector3(-0.3, -0.1, -0.2),
        new THREE.Vector3(0.25, 1.8, 0.15),
        new THREE.Vector3(0.95, 3.8, 0.42),
        new THREE.Vector3(1.35, 5.2, 0.55)
      ],
      0.62,
      0.26,
      10,
      9
    )
  );

  // Spreading root buttresses gripping the mossy bank
  for (let r = 0; r < 5; r++) {
    const ra = (r / 5) * Math.PI * 2 + 0.3;
    willowWoodGeos.push(
      createTaperedBranchGeo(
        [
          new THREE.Vector3(0.0, 1.05, 0.0),
          new THREE.Vector3(Math.cos(ra) * 0.95, 0.45, Math.sin(ra) * 0.95),
          new THREE.Vector3(Math.cos(ra) * 1.95, 0.08, Math.sin(ra) * 1.85)
        ],
        0.24,
        0.07,
        6,
        6
      )
    );
  }

  const limbTargets: [number, number, number, number][] = [
    [3.55, 5.75, 1.75, 2.55],  // Overarching limb reaching gracefully toward Boathouse!
    [0.55, 6.25, 0.65, 2.75],  // Central high dome bough
    [-1.75, 5.85, 1.45, 2.40], // West lakeside bough
    [2.15, 6.45, -1.55, 2.50], // North bough
    [-0.95, 6.05, -1.45, 2.25] // NW back bough
  ];

  const crownClusterGeos: THREE.BufferGeometry[] = [];
  limbTargets.forEach(([lx, ly, lz, cr], idx) => {
    willowWoodGeos.push(
      createTaperedBranchGeo(
        [
          new THREE.Vector3(0.85, 3.55, 0.38),
          new THREE.Vector3((0.85 + lx) * 0.52, (3.55 + ly) * 0.52 + 0.35, (0.38 + lz) * 0.52),
          new THREE.Vector3(lx, ly - 0.35, lz)
        ],
        0.26,
        0.09,
        7,
        7
      )
    );

    const cGeo = createLeafyCrownClusterGeo(cr, 15, 21 + idx * 4.7);
    cGeo.translate(lx, ly, lz);
    crownClusterGeos.push(cGeo);
  });

  const mergedWood = mergeGeometries(willowWoodGeos.map((g) => g.toNonIndexed()), false)!;
  for (const g of willowWoodGeos) g.dispose();
  const woodMesh = new THREE.Mesh(mergedWood, mats.oakBarkMat);
  woodMesh.castShadow = true;
  woodMesh.receiveShadow = true;
  wg.add(woodMesh);

  const mergedCrown = mergeGeometries(crownClusterGeos, false)!;
  for (const g of crownClusterGeos) g.dispose();
  const crownMesh = new THREE.Mesh(mergedCrown, mats.willowCrownLeafMat);
  crownMesh.castShadow = true;
  crownMesh.receiveShadow = true;
  wg.add(crownMesh);

  // 88 Feathered Multi-Leaf Weeping Willow Curtains cascading down toward the water (2 swaying draw calls!)
  const frondGeosA: THREE.BufferGeometry[] = [];
  const frondGeosB: THREE.BufferGeometry[] = [];
  const pivotCenter = new THREE.Vector3(1.15, 5.75, 0.45);

  for (let i = 0; i < 88; i++) {
    const angle = (i / 88) * Math.PI * 2;
    const ringLayer = i % 3;
    const dist = 1.95 + ringLayer * 1.08 + Math.sin(i * 1.9) * 0.32;
    const fx = 1.15 + Math.cos(angle) * dist - pivotCenter.x;
    const fy = 5.85 - ringLayer * 0.16 - pivotCenter.y;
    const fz = 0.45 + Math.sin(angle) * dist - pivotCenter.z;
    const len = 3.75 + (i % 5) * 0.48;

    const frondGeo = new THREE.PlaneGeometry(0.58, len, 1, 4).toNonIndexed();
    const fp = frondGeo.attributes.position;
    for (let k = 0; k < fp.count; k++) {
      const py = fp.getY(k) - len * 0.5; // 0 at top -> -len at bottom
      const droopFrac = THREE.MathUtils.clamp(-py / len, 0, 1);
      // Gentle outward weeping curve!
      fp.setXYZ(k, fp.getX(k), py, Math.pow(droopFrac, 1.8) * 0.32);
    }
    frondGeo.computeVertexNormals();
    frondGeo.rotateY(angle + (i % 2) * 0.45);
    frondGeo.translate(fx, fy, fz);

    if (i % 2 === 0) frondGeosA.push(frondGeo);
    else frondGeosB.push(frondGeo);
  }

  [frondGeosA, frondGeosB].forEach((list, bIdx) => {
    const merged = mergeGeometries(list, false);
    if (merged) {
      const curtain = new THREE.Mesh(merged, mats.willowFrondMat);
      curtain.position.copy(pivotCenter);
      curtain.castShadow = true;
      curtain.userData.phase = bIdx * 1.85;
      wg.add(curtain);
      willowFrondsOut.push(curtain);
    }
    for (const g of list) g.dispose();
  });
}

/**
 * 5. Realistic Emergent Lake Boulders (`Các tảng đá lớn nhô lên khỏi mặt nước`)
 * Features:
 * - Sculpted weathered granite/slate stratigraphy extending from the riverbed up `0.45m..1.05m` above water!
 * - Underwater Voronoi caustics below `y = 0`, wet glistening dark tide-band at `y = 0..0.24m`,
 *   sun-warmed granite above, and lush green moss + sedge grass tufts on upper ledges!
 * - Form-hugging scalloped white waterline foam collar wrapping the exact `y = 0` boulder contour!
 */
export function buildEmergentLakeBoulders(
  parentGroup: THREE.Group,
  underwaterUniforms: UnderwaterShaderUniforms,
  obstaclesOut: { x: number; z: number; r: number }[]
): void {
  const rockTex = createPainterlyRockTexture();
  const emergentRockMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.05
  });
  applyUnderwaterCaustics(emergentRockMat, underwaterUniforms, 0.14, 0.35);

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x5c9c49,
    roughness: 0.80,
    side: THREE.DoubleSide
  });
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xf7fcfd,
    transparent: true,
    opacity: 0.90,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  // 3 Scenic Emergent Rock Outcrops across the lake (main cove right in view, SW lotus bay, NE waterfall channel)
  const outcrops: {
    x: number;
    z: number;
    rocks: [number, number, number, number, number, number, number][]; // [ox, by, oz, rx, ry, rz, seed]
    obsRadius: number;
  }[] = [
    {
      // Prominent Main-Cove Twin Granite Outcrop (clearly visible right across from Boathouse & starting boat!)
      x: 4.8,
      z: -2.4,
      rocks: [
        [0.0, -0.35, 0.0, 1.55, 1.28, 1.38, 11.4],   // Rises +0.93m above water!
        [1.35, -0.32, 0.65, 0.92, 0.76, 0.84, 23.7], // Companion shoulder rock (+0.44m above water!)
        [-1.05, -0.36, 0.72, 0.68, 0.56, 0.62, 31.2] // Low wet splash rock (+0.20m above water!)
      ],
      obsRadius: 2.35
    },
    {
      // Scenic Mossy Emergent Boulder in the West/SW Lotus & Lily Shallows
      x: -8.6,
      z: 9.8,
      rocks: [
        [0.0, -0.28, 0.0, 1.42, 1.06, 1.26, 44.8],   // Rises +0.78m above water!
        [-1.12, -0.30, -0.55, 0.78, 0.62, 0.72, 52.1]
      ],
      obsRadius: 1.95
    },
    {
      // Dramatic River-Slate Crag on the NE Waterfall Approach
      x: 20.6,
      z: -9.8,
      rocks: [
        [0.0, -0.38, 0.0, 1.62, 1.42, 1.44, 67.3],   // Rises +1.04m above water!
        [-1.35, -0.34, 0.68, 0.88, 0.74, 0.82, 79.5]
      ],
      obsRadius: 2.25
    }
  ];

  const cSubmerged = new THREE.Color(0x5c8b94);
  const cWetTide = new THREE.Color(0x3f4c4f); // Dark wet glistening waterline rock!
  const cDryGranite = new THREE.Color(0xa6aca6); // Sun-warmed dry weathered granite!
  const cMossCap = new THREE.Color(0x64994e); // Lush velvety green moss on top ledges!
  const tmpCol = new THREE.Color();

  const evaluateBoulderDisp = (ux: number, uy: number, uz: number, seed: number): number => {
    const n = fbm3D(ux * 1.45 + seed, uy * 1.45 + seed * 0.7, uz * 1.45 - seed, 4);
    const strata = Math.sin(uy * 9.5 + n * 3.5 + ux * 1.6) * 0.05;
    return 0.86 + n * 0.28 + strata;
  };

  outcrops.forEach((oc) => {
    const ocGroup = new THREE.Group();
    ocGroup.position.set(oc.x, 0, oc.z);
    parentGroup.add(ocGroup);

    oc.rocks.forEach(([ox, by, oz, rx, ry, rz, seed], rIdx) => {
      let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 3);
      geo.deleteAttribute('normal');
      geo = mergeVertices(geo, 1e-4);

      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const ux = pos.getX(i);
        const uy = pos.getY(i);
        const uz = pos.getZ(i);
        const disp = evaluateBoulderDisp(ux, uy, uz, seed);

        let vx = ux * rx * disp;
        let vy = uy * ry * disp;
        let vz = uz * rz * disp;

        // Natural weathered flat-ish top shelf on larger boulders
        if (vy > ry * 0.58) {
          vy = ry * 0.58 + (vy - ry * 0.58) * 0.42;
        }
        pos.setXYZ(i, vx, vy, vz);
      }
      geo.computeVertexNormals();

      // Paint realistic wet tide-line, dry sunlit granite, and mossy upper ledges!
      const norm = geo.attributes.normal;
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const worldY = by + pos.getY(i);
        const ny = norm.getY(i);

        if (worldY < -0.04) {
          tmpCol.copy(cSubmerged);
        } else if (worldY < 0.22) {
          // Dark wet splash band right above the water surface!
          const t = THREE.MathUtils.clamp((worldY + 0.04) / 0.26, 0, 1);
          tmpCol.copy(cWetTide).lerp(cDryGranite, Math.pow(t, 1.8) * 0.45);
        } else {
          const dryT = Math.min(1, (worldY - 0.22) / 0.28);
          tmpCol.copy(cWetTide).lerp(cDryGranite, 0.45 + dryT * 0.55);
          // Velvety green moss naturally colonizing upward-facing ledges above splash zone!
          if (worldY > 0.34 && ny > 0.58) {
            const mossBlend = THREE.MathUtils.clamp((ny - 0.58) * 2.4, 0, 0.88);
            tmpCol.lerp(cMossCap, mossBlend);
          }
        }
        colors[i * 3] = tmpCol.r;
        colors[i * 3 + 1] = tmpCol.g;
        colors[i * 3 + 2] = tmpCol.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const rockMesh = new THREE.Mesh(geo, emergentRockMat);
      rockMesh.position.set(ox, by, oz);
      rockMesh.castShadow = true;
      rockMesh.receiveShadow = true;
      ocGroup.add(rockMesh);

      // Form-hugging 3D Scalloped Waterline Foam Collar around exact `worldY = 0` slice!
      const uySlice = (0.03 - by) / ry;
      if (Math.abs(uySlice) < 0.92) {
        const horizScale = Math.sqrt(Math.max(0.05, 1 - uySlice * uySlice));
        const segs = 36;
        const fVerts: number[] = [];
        const fIdx: number[] = [];
        for (let s = 0; s <= segs; s++) {
          const a = (s / segs) * Math.PI * 2;
          const ux = Math.cos(a) * horizScale;
          const uz = Math.sin(a) * horizScale;
          const disp = evaluateBoulderDisp(ux, uySlice, uz, seed);
          const innerR_x = ux * rx * disp * 0.97;
          const innerR_z = uz * rz * disp * 0.97;
          const foamW = 0.20 + Math.sin(a * 5 + seed) * 0.05;
          const outerR_x = innerR_x + Math.cos(a) * foamW;
          const outerR_z = innerR_z + Math.sin(a) * foamW;

          fVerts.push(ox + innerR_x, 0.034, oz + innerR_z);
          fVerts.push(ox + outerR_x, 0.030, oz + outerR_z);
        }
        for (let s = 0; s < segs; s++) {
          const i0 = s * 2;
          fIdx.push(i0, i0 + 1, i0 + 2);
          fIdx.push(i0 + 2, i0 + 1, i0 + 3);
        }
        const foamGeo = new THREE.BufferGeometry();
        foamGeo.setAttribute('position', new THREE.Float32BufferAttribute(fVerts, 3));
        foamGeo.setIndex(fIdx);
        foamGeo.computeVertexNormals();
        ocGroup.add(new THREE.Mesh(foamGeo, foamMat));
      }

      // Add a cute tuft of wild sedge grass blades sprouting from a crevice on the main boulder!
      if (rIdx === 0) {
        const topY = by + ry * 0.72;
        for (let b = 0; b < 7; b++) {
          const ba = (b / 7) * Math.PI * 2;
          const bladeH = 0.34 + (b % 3) * 0.10;
          const blade = new THREE.Mesh(new THREE.ConeGeometry(0.028, bladeH, 4), grassMat);
          blade.position.set(ox + Math.cos(ba) * 0.16, topY + bladeH * 0.35, oz + Math.sin(ba) * 0.16);
          blade.rotation.z = Math.cos(ba) * 0.34;
          blade.rotation.x = Math.sin(ba) * 0.34;
          ocGroup.add(blade);
        }
      }
    });

    obstaclesOut.push({ x: oc.x, z: oc.z, r: oc.obsRadius });
  });
}
