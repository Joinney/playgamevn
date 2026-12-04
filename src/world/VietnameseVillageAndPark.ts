import * as THREE from 'three';
import { buildPlayerPersonalVilla } from './PlayerPersonalVilla';

export interface VillageBoxCollider {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  yaw: number;
}

export interface VillageCircleCollider {
  x: number;
  z: number;
  r: number;
}

export interface VillageHousePlot {
  plotId: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  doorX: number;
  doorY: number;
  doorZ: number;
  exitX: number;
  exitY: number;
  exitZ: number;
  exitYaw: number;
  signSprite: THREE.Sprite;
  portalRing: THREE.Mesh;
  lastOwnerLabel: string;
}

export interface VillageBuildResult {
  group: THREE.Group;
  boxColliders: VillageBoxCollider[];
  circleColliders: VillageCircleCollider[];
  windowMaterials: THREE.MeshBasicMaterial[];
  lampGlassMaterials: THREE.MeshBasicMaterial[];
  lampLights: THREE.PointLight[];
  sampleVillaFloor: (x: number, z: number, curY: number) => { height: number; surface: 'wood' | 'rock' } | null;
  isAtVillaDoorway: (x: number, z: number, curY: number) => boolean;
  getVillaExitSpawn: () => { x: number; y: number; z: number; yaw: number };
  housePlots: VillageHousePlot[];
}

interface WalkablePad {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  yaw: number;
  yStart: number;
  yEnd: number;
  surface: 'wood' | 'rock';
}

/**
 * Procedural Vietnamese Terrazzo Sidewalk Tile texture (`gạch lát vỉa hè công viên Việt Nam`)
 */
export function createVietnameseSidewalkTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#8b877d';
  ctx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;

  for (let gy = 0; gy < tiles; gy++) {
    for (let gx = 0; gx < tiles; gx++) {
      const x = gx * step + 2;
      const y = gy * step + 2;
      const w = step - 4;
      const h = step - 4;

      const alt = (gx + gy) % 2 === 0;
      ctx.fillStyle = alt ? '#cec7b8' : '#c2b9a7';
      ctx.fillRect(x, y, w, h);

      ctx.strokeStyle = 'rgba(92, 86, 76, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

      ctx.beginPath();
      ctx.moveTo(x + w * 0.5, y + 2);
      ctx.lineTo(x + w * 0.5, y + h - 2);
      ctx.moveTo(x + 2, y + h * 0.5);
      ctx.lineTo(x + w - 2, y + h * 0.5);
      ctx.stroke();

      for (let s = 0; s < 18; s++) {
        const sx = x + ((gx * 37 + gy * 19 + s * 29) % (w - 6)) + 3;
        const sy = y + ((gx * 17 + gy * 43 + s * 23) % (h - 6)) + 3;
        ctx.fillStyle = s % 3 === 0 ? 'rgba(255,252,244,0.45)' : 'rgba(95,88,78,0.28)';
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural Vietnamese Red Terracotta Brick Path texture (`gạch tàu đỏ lát ngõ xóm / sân nhà`)
 */
export function createTerracottaTileTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#755344';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + offset + 2;
      const y = r * rh + 2;
      const w = cw - 4;
      const h = rh - 4;

      const shade = ((r * 17 + col * 31) & 7) - 3;
      const red = Math.min(255, Math.max(0, 180 + shade * 4));
      const grn = Math.min(255, Math.max(0, 98 + shade * 3));
      const blu = Math.min(255, Math.max(0, 74 + shade * 2));
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      ctx.fillRect(x, y, w, h);

      ctx.fillStyle = 'rgba(255,222,198,0.18)';
      ctx.fillRect(x, y, w, 3);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural Lush Realistic Grass & Soil Ground Texture
 */
export function createRealisticGrassTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#6da34e';
  ctx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 16 + rand() * 38;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    if (i % 3 === 0) {
      g.addColorStop(0, 'rgba(136, 186, 86, 0.34)');
      g.addColorStop(1, 'rgba(136, 186, 86, 0)');
    } else if (i % 3 === 1) {
      g.addColorStop(0, 'rgba(72, 122, 54, 0.28)');
      g.addColorStop(1, 'rgba(72, 122, 54, 0)');
    } else {
      g.addColorStop(0, 'rgba(155, 178, 92, 0.22)');
      g.addColorStop(1, 'rgba(155, 178, 92, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 4 + rand() * 7;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 0.7;
    ctx.strokeStyle =
      i % 4 === 0
        ? 'rgba(164, 208, 102, 0.45)'
        : i % 4 === 1
          ? 'rgba(62, 108, 46, 0.42)'
          : 'rgba(108, 160, 74, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the redesigned, seamlessly terraced Vietnamese lakeside village (`xóm thôn`),
 * continuous zero-gap tiled promenade & brick alleys, grounded stone staircases & retaining walls,
 * detailed traditional Vietnamese houses with verandas & balconies, and walkable lakeside park plaza!
 */
export function buildVietnameseVillageAndPark(
  getGroundY: (x: number, z: number) => number,
  getShorePoint: (ang: number, extraOut: number) => [number, number]
): VillageBuildResult {
  const group = new THREE.Group();
  group.name = 'VietnameseVillageAndPark';

  const boxColliders: VillageBoxCollider[] = [];
  const circleColliders: VillageCircleCollider[] = [];
  const windowMaterials: THREE.MeshBasicMaterial[] = [];
  const lampGlassMaterials: THREE.MeshBasicMaterial[] = [];
  const lampLights: THREE.PointLight[] = [];
  const walkablePads: WalkablePad[] = [];

  const sidewalkTex = createVietnameseSidewalkTexture();
  const terracottaTex = createTerracottaTileTexture();

  // Shared realistic architectural materials
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c5, roughness: 0.84 });
  const stoneWallMat = new THREE.MeshStandardMaterial({ color: 0xb7b0a2, roughness: 0.88 });
  const graniteStepMat = new THREE.MeshStandardMaterial({ color: 0xc8c1b4, roughness: 0.80 });
  const roofTileMat = new THREE.MeshStandardMaterial({ color: 0xbd4a34, roughness: 0.76 });
  const roofTileDarkMat = new THREE.MeshStandardMaterial({ color: 0x9c3b28, roughness: 0.78 });
  const eavesTrimMat = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.84 });
  const ridgeTimberMat = new THREE.MeshStandardMaterial({ color: 0x523420, roughness: 0.82 });
  const awningBlueMat = new THREE.MeshStandardMaterial({ color: 0x3b768e, roughness: 0.72 });
  const shutterGreenMat = new THREE.MeshStandardMaterial({ color: 0x2c6e4f, roughness: 0.72 });
  const woodDoorMat = new THREE.MeshStandardMaterial({ color: 0x6d452a, roughness: 0.76 });
  const pillarWoodMat = new THREE.MeshStandardMaterial({ color: 0x7a4e30, roughness: 0.74 });
  const fenceWallMat = new THREE.MeshStandardMaterial({ color: 0xefe5d0, roughness: 0.86 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.52, metalness: 0.48 });
  const benchStoneMat = new THREE.MeshStandardMaterial({ color: 0xcbc6ba, roughness: 0.82 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x624938, roughness: 0.90 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x3d7f3e, roughness: 0.88, flatShading: true });
  const potMat = new THREE.MeshStandardMaterial({ color: 0xb85a3a, roughness: 0.80 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a84e, roughness: 0.42, metalness: 0.65 });

  const sharedWindowMat = new THREE.MeshBasicMaterial({ color: 0x354b57 });
  windowMaterials.push(sharedWindowMat);

  const sharedLampGlassMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
  lampGlassMaterials.push(sharedLampGlassMat);

  const sidewalkPathMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    roughness: 0.84,
    metalness: 0.02
  });
  const terracottaPathMat = new THREE.MeshStandardMaterial({
    map: terracottaTex,
    roughness: 0.84,
    metalness: 0.02
  });

  // =========================================================================
  // HELPER 1: Continuous Grounded Tiled Path Ribbon (ZERO floating, ZERO side-tilt!)
  // =========================================================================
  const buildTiledPath = (
    points: [number, number][],
    width: number,
    useTerracotta: boolean,
    withCurbs: boolean,
    layerOffset = 0,
    closed = false
  ) => {
    if (points.length < 2) return;
    const ctrl = points.map(([px, pz]) => new THREE.Vector3(px, 0, pz));
    const curve = new THREE.CatmullRomCurve3(ctrl, closed, 'centripetal', 0.45);
    const totalLen = curve.getLength();
    const steps = Math.max(12, Math.ceil(totalLen / 0.55));

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const curbPositions: number[] = [];
    const curbIndices: number[] = [];

    const halfW = width * 0.5;
    const curbW = withCurbs ? 0.17 : 0.07;
    const tileScale = useTerracotta ? 0.65 : 0.72;
    let accumLen = 0;
    let prevPt = curve.getPoint(0);

    const samples: { x: number; z: number; nx: number; nz: number; yTop: number; dist: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      if (i > 0) accumLen += pt.distanceTo(prevPt);
      prevPt = pt;

      const tLen = Math.hypot(tan.x, tan.z) || 1;
      const nx = -tan.z / tLen;
      const nz = tan.x / tLen;

      // Level cross-section across path width so sidewalks NEVER twist sideways or get clipped by grass!
      const yC = getGroundY(pt.x, pt.z);
      const yL = getGroundY(pt.x + nx * halfW, pt.z + nz * halfW);
      const yR = getGroundY(pt.x - nx * halfW, pt.z - nz * halfW);
      const yTop = Math.max(yC, yL, yR) + 0.068 + layerOffset;
      samples.push({ x: pt.x, z: pt.z, nx, nz, yTop, dist: accumLen });
    }

    // Smooth longitudinal heights gently (1 pass) so transitions are silky
    for (let i = 1; i < steps; i++) {
      samples[i].yTop = samples[i - 1].yTop * 0.22 + samples[i].yTop * 0.56 + samples[i + 1].yTop * 0.22;
    }

    for (let i = 0; i <= steps; i++) {
      const { x, z, nx, nz, yTop, dist } = samples[i];
      const vCoord = dist * tileScale;

      positions.push(x + nx * halfW, yTop, z + nz * halfW);
      uvs.push(0, vCoord);
      positions.push(x - nx * halfW, yTop, z - nz * halfW);
      uvs.push(width * tileScale, vCoord);

      if (i < steps) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }

      // Sleek FLUSH grounded masonry border (+0.004m only — NEVER sticks up like white bars across junctions!)
      // Deep skirt (-1.15m into earth — NEVER floats on any embankment!)
      const yCurb = withCurbs ? yTop + 0.004 : yTop - 0.004;
      const ySkirtBot = yTop - 1.15;
      const outer = halfW + curbW;

      curbPositions.push(
        x + nx * halfW, yCurb, z + nz * halfW,
        x + nx * outer, yCurb, z + nz * outer,
        x + nx * outer, ySkirtBot, z + nz * outer,
        x - nx * halfW, yCurb, z - nz * halfW,
        x - nx * outer, yCurb, z - nz * outer,
        x - nx * outer, ySkirtBot, z - nz * outer
      );

      if (i < steps) {
        const base = i * 6;
        const nxt = (i + 1) * 6;
        curbIndices.push(base + 0, base + 1, nxt + 0, base + 1, nxt + 1, nxt + 0);
        curbIndices.push(base + 1, base + 2, nxt + 1, base + 2, nxt + 2, nxt + 1);
        curbIndices.push(base + 3, nxt + 3, base + 4, base + 4, nxt + 3, nxt + 4);
        curbIndices.push(base + 4, nxt + 4, base + 5, base + 5, nxt + 4, nxt + 5);
      }
    }

    const pathGeo = new THREE.BufferGeometry();
    pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    pathGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    pathGeo.setIndex(indices);
    pathGeo.computeVertexNormals();

    const pathMesh = new THREE.Mesh(pathGeo, useTerracotta ? terracottaPathMat : sidewalkPathMat);
    pathMesh.receiveShadow = true;
    group.add(pathMesh);

    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPositions, 3));
    curbGeo.setIndex(curbIndices);
    curbGeo.computeVertexNormals();
    const curbMesh = new THREE.Mesh(curbGeo, curbMat);
    curbMesh.receiveShadow = true;
    curbMesh.castShadow = true;
    group.add(curbMesh);
  };

  // =========================================================================
  // HELPER 2: Grounded Sculpted 3D Stone Staircase with Retaining Cheek Walls
  //           Handles high <-> low terrain differences realistically (NEVER floating!)
  // =========================================================================
  const buildStoneStaircase = (
    fromPt: [number, number],
    toPt: [number, number],
    width: number,
    stepCount: number
  ) => {
    const [x0, z0] = fromPt;
    const [x1, z1] = toPt;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.4) return;

    const yaw = Math.atan2(dx, dz); // local +Z goes from `fromPt` -> `toPt`
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const y0 = getGroundY(x0, z0) + 0.06;
    const y1 = getGroundY(x1, z1) + 0.06;
    const minBaseY = Math.min(y0, y1) - 1.25;

    const stairGroup = new THREE.Group();
    stairGroup.position.set(cx, 0, cz);
    stairGroup.rotation.y = yaw;

    const stepDepth = len / stepCount;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const stepTops: number[] = [];
    for (let i = 0; i < stepCount; i++) {
      const t = (i + 0.5) / stepCount;
      const localZ = -len * 0.5 + t * len;
      const wx = cx + sinY * localZ;
      const wz = cz + cosY * localZ;
      const linearY = THREE.MathUtils.lerp(y0, y1, (i + 0.85) / (stepCount + 0.1));
      // Guarantee EVERY step sits strictly ABOVE the convex terrain slope (ZERO grass triangles poking through!)
      const groundAtStep = Math.max(
        getGroundY(wx, wz),
        getGroundY(wx + cosY * width * 0.45, wz - sinY * width * 0.45),
        getGroundY(wx - cosY * width * 0.45, wz + sinY * width * 0.45)
      );
      const stepTopY = Math.max(linearY, groundAtStep + 0.145);
      stepTops.push(stepTopY);
      const stepH = Math.max(0.2, stepTopY - minBaseY);

      // Solid masonry tread anchored deep into terrain
      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(width, stepH, stepDepth + 0.08),
        graniteStepMat
      );
      tread.position.set(0, minBaseY + stepH * 0.5, localZ);
      tread.castShadow = true;
      tread.receiveShadow = true;
      stairGroup.add(tread);

      // Crisp overhanging stone nosing edge on each step
      const nosing = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.06, 0.045, stepDepth + 0.10),
        curbMat
      );
      nosing.position.set(0, stepTopY - 0.015, localZ);
      nosing.receiveShadow = true;
      stairGroup.add(nosing);
    }

    // Left & Right sleek low stone cheek borders hugging the exact step profile
    const wallW = 0.22;
    for (const side of [-1, 1]) {
      const lx = side * (width * 0.5 + wallW * 0.5);
      for (let i = 0; i < stepCount; i++) {
        const t = (i + 0.5) / stepCount;
        const localZ = -len * 0.5 + t * len;
        const wallTopY = stepTops[i] + 0.12;
        const wallH = Math.max(0.25, wallTopY - minBaseY);
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(wallW, wallH, stepDepth + 0.06),
          stoneWallMat
        );
        wall.position.set(lx, minBaseY + wallH * 0.5, localZ);
        wall.castShadow = true;
        wall.receiveShadow = true;
        stairGroup.add(wall);

        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(wallW + 0.05, 0.05, stepDepth + 0.08),
          curbMat
        );
        cap.position.set(lx, wallTopY + 0.02, localZ);
        cap.receiveShadow = true;
        stairGroup.add(cap);
      }
    }

    group.add(stairGroup);

    // Register smooth walkable staircase ramp surface so player feet step cleanly!
    walkablePads.push({
      cx,
      cz,
      hx: width * 0.5 + 0.15,
      hz: len * 0.5 + 0.25,
      yaw,
      yStart: y0,
      yEnd: y1,
      surface: 'rock'
    });
  };

  // =========================================================================
  // HELPER 4: Curved Terraced Stone Retaining Wall + Hedge along embankment
  // =========================================================================
  const buildTerraceRetainingWall = (angStart: number, angEnd: number, extraOut: number) => {
    const segs = Math.max(4, Math.ceil(Math.abs(angEnd - angStart) / 0.08));
    for (let i = 0; i < segs; i++) {
      const a0 = THREE.MathUtils.lerp(angStart, angEnd, i / segs);
      const a1 = THREE.MathUtils.lerp(angStart, angEnd, (i + 1) / segs);
      const [x0, z0] = getShorePoint(a0, extraOut);
      const [x1, z1] = getShorePoint(a1, extraOut);
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      const yTop = 1.76; // neatly caps the upper terrace (y = 1.68m)
      const wallH = 1.25;

      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.32, wallH, segLen + 0.08), stoneWallMat);
      wall.position.set(mx, yTop - wallH * 0.5, mz);
      wall.rotation.y = yaw;
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, segLen + 0.10), curbMat);
      cap.position.set(mx, yTop + 0.04, mz);
      cap.rotation.y = yaw;
      cap.receiveShadow = true;
      group.add(cap);

      // Low trimmed tropical hedge tucked right behind the stone coping
      const [hx, hz] = getShorePoint((a0 + a1) * 0.5, extraOut + 0.65);
      const hedge = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, segLen * 0.92), hedgeMat);
      hedge.position.set(hx, 1.68 + 0.18, hz);
      hedge.rotation.y = yaw;
      hedge.castShadow = true;
      hedge.receiveShadow = true;
      group.add(hedge);
    }
  };

  // =========================================================================
  // HELPER 5: Vintage Vietnamese Park Streetlamp
  // =========================================================================
  const addStreetLamp = (x: number, z: number, addLight = false) => {
    const y = getGroundY(x, z);
    const lamp = new THREE.Group();
    lamp.position.set(x, y, z);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.26, 0.65, 8), ironMat);
    plinth.position.y = 0.08;
    plinth.castShadow = true;
    lamp.add(plinth);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 3.3, 8), ironMat);
    pole.position.y = 1.95;
    pole.castShadow = true;
    lamp.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.65), ironMat);
    arm.position.set(0, 3.55, 0.28);
    lamp.add(arm);

    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 8), ironMat);
    hood.position.set(0, 3.56, 0.56);
    lamp.add(hood);

    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), sharedLampGlassMat);
    globe.position.set(0, 3.40, 0.56);
    lamp.add(globe);

    if (addLight) {
      const pt = new THREE.PointLight(0xffba63, 0.95, 14.0, 1.8);
      pt.position.set(0, 3.25, 0.56);
      lamp.add(pt);
      lampLights.push(pt);
    }

    group.add(lamp);
    circleColliders.push({ x, z, r: 0.28 });
  };

  // =========================================================================
  // HELPER 6: Classic Vietnamese Stone Park Bench (`ghế đá công viên`)
  // =========================================================================
  const addParkBench = (x: number, z: number, yaw: number) => {
    const y = getGroundY(x, z);
    const bench = new THREE.Group();
    bench.position.set(x, y, z);
    bench.rotation.y = yaw;

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.11, 0.54), benchStoneMat);
    seat.position.set(0, 0.48, 0);
    seat.castShadow = true;
    seat.receiveShadow = true;
    bench.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.42, 0.09), benchStoneMat);
    back.position.set(0, 0.74, -0.22);
    back.rotation.x = -0.16;
    back.castShadow = true;
    bench.add(back);

    for (const lx of [-0.64, 0.64]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.46), benchStoneMat);
      leg.position.set(lx, 0.10, 0);
      leg.castShadow = true;
      bench.add(leg);
    }

    group.add(bench);
    boxColliders.push({ cx: x, cz: z, hx: 0.96, hz: 0.36, yaw });
  };

  // =========================================================================
  // HELPER 7: Shady Vietnamese Park Tree (`cây phượng đỏ` / banyan)
  // =========================================================================
  const addParkTree = (x: number, z: number, scale: number, isFlamboyant: boolean) => {
    const y = getGroundY(x, z);
    const tree = new THREE.Group();
    tree.position.set(x, y, z);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 * scale, 0.30 * scale, 2.7 * scale, 8),
      trunkMat
    );
    trunk.position.y = 1.15 * scale;
    trunk.castShadow = true;
    tree.add(trunk);

    const foliageMat = new THREE.MeshStandardMaterial({
      color: isFlamboyant ? 0xd9432e : 0x3f8a42,
      roughness: 0.86,
      flatShading: true
    });
    const foliageHiMat = new THREE.MeshStandardMaterial({
      color: isFlamboyant ? 0xf26438 : 0x56a84c,
      roughness: 0.84,
      flatShading: true
    });

    const puffs: [number, number, number, number, boolean][] = [
      [0, 3.1, 0, 1.55, false],
      [-0.95, 2.75, 0.45, 1.15, true],
      [0.95, 2.80, -0.35, 1.18, true],
      [0.15, 2.70, 0.90, 1.05, false],
      [-0.25, 2.85, -0.88, 1.08, false]
    ];
    for (const [px, py, pz, r, hi] of puffs) {
      const puff = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r * scale, 1),
        hi ? foliageHiMat : foliageMat
      );
      puff.position.set(px * scale, py * scale, pz * scale);
      puff.scale.set(1.18, 0.72, 1.12);
      puff.castShadow = true;
      puff.receiveShadow = true;
      tree.add(puff);
    }

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 0.65, 10), curbMat);
    ring.position.y = -0.08;
    ring.receiveShadow = true;
    tree.add(ring);

    group.add(tree);
    circleColliders.push({ x, z, r: 0.80 });
  };

  // =========================================================================
  // HELPER 8: Detailed Realistic Vietnamese House (`nhà mái ngói hiên cột + ban công`)
  //           Deep grounded foundation skirt (-1.4m) + private entry walkway to lane!
  // =========================================================================
  const addVietnameseHouse = (
    x: number,
    z: number,
    yaw: number,
    w: number,
    d: number,
    h: number,
    wallHex: number,
    twoStory: boolean,
    hasGardenWall: boolean,
    laneTargetPt?: [number, number]
  ) => {
    const y = getGroundY(x, z);
    const house = new THREE.Group();
    house.position.set(x, y, z);
    house.rotation.y = yaw;

    const wallMat = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.85 });

    // 1. Deep grounded stone foundation plinth (extends 1.4m below terrain -> ZERO floating!)
    const plinthTop = 0.34;
    const plinthH = 1.74;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.32, plinthH, d + 0.32), stoneWallMat);
    plinth.position.y = plinthTop - plinthH * 0.5;
    plinth.receiveShadow = true;
    house.add(plinth);

    const plinthCap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.38, 0.08, d + 0.38), curbMat);
    plinthCap.position.y = plinthTop - 0.02;
    plinthCap.receiveShadow = true;
    house.add(plinthCap);

    // 2. Main plastered house body + corner pilasters
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = plinthTop + h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    house.add(body);

    for (const cx of [-w * 0.5, w * 0.5]) {
      for (const cz of [-d * 0.5, d * 0.5]) {
        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.22, h + 0.04, 0.22), eavesTrimMat);
        pilaster.position.set(cx, plinthTop + h * 0.5, cz);
        house.add(pilaster);
      }
    }

    // White horizontal cornice belt
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.14, d + 0.28), eavesTrimMat);
    cornice.position.y = plinthTop + h + 0.04;
    cornice.castShadow = true;
    house.add(cornice);

    // 3. Layered Vietnamese terracotta pitched roof + ridge beam (`đòn nóc`) + finials
    const roofH = 1.55;
    const roofGeo = new THREE.ConeGeometry(Math.hypot(w, d) * 0.58, roofH, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, twoStory ? roofTileDarkMat : roofTileMat);
    roof.scale.set((w / Math.hypot(w, d)) * 1.64, 1, (d / Math.hypot(w, d)) * 1.64);
    roof.position.y = plinthTop + h + roofH * 0.5 + 0.02;
    roof.castShadow = true;
    roof.receiveShadow = true;
    house.add(roof);

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.14, 0.16), ridgeTimberMat);
    ridge.position.y = plinthTop + h + roofH + 0.03;
    house.add(ridge);

    // 4. Front Veranda (`hiên nhà`) with round timber columns, tiled awning & 2 stone entry steps
    const porchD = 1.35;
    const porchFloorH = 1.55;
    const porchFloor = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.16, porchFloorH, porchD),
      terracottaPathMat
    );
    porchFloor.position.set(0, plinthTop - 0.04 - porchFloorH * 0.5, d * 0.5 + porchD * 0.5);
    porchFloor.receiveShadow = true;
    house.add(porchFloor);

    // 2 grounded stone entry steps descending from veranda to ground walkway
    for (let st = 0; st < 2; st++) {
      const stepY = plinthTop - 0.14 * (st + 1);
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.45, 0.36), graniteStepMat);
      step.position.set(0, stepY - 0.225, d * 0.5 + porchD + 0.18 + st * 0.32);
      step.receiveShadow = true;
      house.add(step);
    }

    // Round wooden veranda columns
    const colPositions = w >= 4.4 ? [-w * 0.44, -w * 0.18, w * 0.18, w * 0.44] : [-w * 0.42, w * 0.42];
    for (const px of colPositions) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 2.38, 8), pillarWoodMat);
      col.position.set(px, plinthTop + 1.19, d * 0.5 + porchD - 0.16);
      col.castShadow = true;
      house.add(col);
    }

    // Pitched tiled veranda canopy (`mái hiên ngói`)
    const porchRoof = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.42, 0.12, porchD + 0.35),
      twoStory ? roofTileMat : awningBlueMat
    );
    porchRoof.position.set(0, plinthTop + 2.48, d * 0.5 + porchD * 0.5 + 0.06);
    porchRoof.rotation.x = 0.24;
    porchRoof.castShadow = true;
    house.add(porchRoof);

    // Warm glowing Vietnamese hanging porch lantern (`đèn lồng hiên nhà`)
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), sharedLampGlassMat);
    lantern.scale.set(0.95, 1.25, 0.95);
    lantern.position.set(0, plinthTop + 2.18, d * 0.5 + porchD * 0.65);
    house.add(lantern);

    // 5. Carved Wooden Front Door + Transom + Brass Handle
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.22, 0.12), eavesTrimMat);
    doorFrame.position.set(0, plinthTop + 1.11, d * 0.5 + 0.02);
    house.add(doorFrame);

    const door = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.08, 0.14), woodDoorMat);
    door.position.set(0, plinthTop + 1.04, d * 0.5 + 0.03);
    house.add(door);

    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), brassMat);
    handle.position.set(0.42, plinthTop + 1.02, d * 0.5 + 0.12);
    house.add(handle);

    // 6. Iconic Vietnamese Green-Shuttered Windows (`cửa sổ chớp xanh`) + White Sills
    const winLevels = twoStory ? [plinthTop + 1.48, plinthTop + 3.68] : [plinthTop + 1.48];
    for (const wy of winLevels) {
      for (const wx of [-w * 0.32, w * 0.32]) {
        if (wy < plinthTop + 2.4 && Math.abs(wx) < 0.92) continue;
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.96), sharedWindowMat);
        pane.position.set(wx, wy, d * 0.5 + 0.04);
        house.add(pane);

        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.09, 0.16), eavesTrimMat);
        sill.position.set(wx, wy - 0.52, d * 0.5 + 0.06);
        house.add(sill);

        for (const sSide of [-1, 1]) {
          const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.02, 0.06), shutterGreenMat);
          shutter.position.set(wx + sSide * 0.54, wy, d * 0.5 + 0.05);
          house.add(shutter);
        }
      }
    }

    // 7. Upper-floor Balcony (`ban công tầng 2`) on 2-story houses!
    if (twoStory) {
      const balcY = plinthTop + 2.68;
      const balcSlab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.14, 0.95), eavesTrimMat);
      balcSlab.position.set(0, balcY, d * 0.5 + 0.46);
      balcSlab.castShadow = true;
      house.add(balcSlab);

      const railTop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.07, 0.07), ironMat);
      railTop.position.set(0, balcY + 0.82, d * 0.5 + 0.90);
      house.add(railTop);

      for (let bi = -3; bi <= 3; bi++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.80, 0.05), ironMat);
        post.position.set((bi / 3) * (w * 0.33), balcY + 0.42, d * 0.5 + 0.90);
        house.add(post);
      }

      const balcDoor = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.75, 0.10), woodDoorMat);
      balcDoor.position.set(0, balcY + 0.92, d * 0.5 + 0.03);
      house.add(balcDoor);
    }

    // 8. Potted Terracotta Plants flanking the front steps
    for (const side of [-1, 1]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.14, 0.32, 8), potMat);
      pot.position.set(side * 1.15, plinthTop + 0.14, d * 0.5 + porchD - 0.18);
      house.add(pot);

      const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 1), hedgeMat);
      shrub.position.set(side * 1.15, plinthTop + 0.42, d * 0.5 + porchD - 0.18);
      house.add(shrub);
    }

    // 9. Cozy Plastered Courtyard Wall with Stone Gate Pillars & Bougainvillea (`hoa giấy`)
    if (hasGardenWall) {
      const wallZ = d * 0.5 + porchD + 0.85;
      for (const side of [-1, 1]) {
        const gw = new THREE.Mesh(new THREE.BoxGeometry(w * 0.30, 1.35, 0.20), fenceWallMat);
        gw.position.set(side * (w * 0.35), 0.28, wallZ);
        gw.castShadow = true;
        gw.receiveShadow = true;
        house.add(gw);

        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.65, 0.32), curbMat);
        pillar.position.set(side * (w * 0.18), 0.42, wallZ);
        pillar.castShadow = true;
        house.add(pillar);
      }
      const bougainvillea = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.54, 1),
        new THREE.MeshStandardMaterial({ color: 0xe33d7a, roughness: 0.82, flatShading: true })
      );
      bougainvillea.position.set(w * 0.40, 1.18, wallZ);
      bougainvillea.castShadow = true;
      house.add(bougainvillea);
    }

    group.add(house);

    boxColliders.push({
      cx: x,
      cz: z,
      hx: w * 0.5 + 0.32,
      hz: d * 0.5 + (hasGardenWall ? 1.45 : 0.95),
      yaw
    });

    // 10. Private Terracotta Entry Walkway connecting front steps DIRECTLY into the Village Main Alley!
    if (laneTargetPt) {
      const fwdX = Math.sin(yaw);
      const fwdZ = Math.cos(yaw);
      const startDist = d * 0.5 + porchD + 0.45;
      const sx = x + fwdX * startDist;
      const sz = z + fwdZ * startDist;
      buildTiledPath([[sx, sz], laneTargetPt], 1.65, true, false, 0.012);
    }
  };

  // =========================================================================
  // 1. CONTINUOUS LAKESIDE TILED PROMENADE (Lower Terrace y = 1.15m)
  //    Flows smoothly past the Villa (`extra = 6.6m`) and meets a 4-step granite staircase
  //    climbing cleanly up to the Villa's flat Upper Terrace gate (`y = 1.68m`, `extra = 12.8m`)!
  // =========================================================================
  const [villaX, villaZ] = getShorePoint(2.36, 20.6);
  const villaYaw = Math.atan2(-villaX, -villaZ);
  const fwdX = Math.sin(villaYaw);
  const fwdZ = Math.cos(villaYaw);
  const rightX = Math.cos(villaYaw);
  const rightZ = -Math.sin(villaYaw);
  const gateCenterX = villaX + fwdX * 7.6;
  const gateCenterZ = villaZ + fwdZ * 7.6;
  const gateStairTopX = villaX + fwdX * 8.5;
  const gateStairTopZ = villaZ + fwdZ * 8.5;
  const gateStairBotX = villaX + fwdX * 12.2;
  const gateStairBotZ = villaZ + fwdZ * 12.2;
  const gatePromenadeX = villaX + fwdX * 13.9;
  const gatePromenadeZ = villaZ + fwdZ * 13.9;
  const promEndX = gatePromenadeX + rightX * 1.9;
  const promEndZ = gatePromenadeZ + rightZ * 1.9;

  const promenadePoints: [number, number][] = [
    // South / SE / SW Village, Park & Villa Promenade (exact alignment with all staircases & Villa gate!)
    getShorePoint(0.40, 6.4),
    getShorePoint(0.62, 6.4),
    getShorePoint(0.86, 6.4),
    getShorePoint(1.12, 6.4),
    getShorePoint(1.36, 6.4),
    getShorePoint(1.50, 6.4),
    getShorePoint(1.78, 6.4),
    getShorePoint(2.04, 6.4),
    getShorePoint(2.22, 6.4),
    [gatePromenadeX, gatePromenadeZ],
    [promEndX, promEndZ],
    // West Shore Promenade (curving smoothly past Villa & West Willow Bay)
    getShorePoint(2.60, 6.4),
    getShorePoint(2.90, 6.4),
    getShorePoint(3.20, 6.4),
    getShorePoint(3.52, 6.4),
    // North Shore Scenic Lakeside Promenade (behind Boathouse & North meadow)
    getShorePoint(3.84, 6.4),
    getShorePoint(4.16, 6.4),
    getShorePoint(4.48, 6.4),
    getShorePoint(4.80, 6.4),
    getShorePoint(5.10, 6.6),
    // Smooth scenic detour behind the NE Waterfall Cliff (ang ~ 5.64 rad / -0.64 rad)
    getShorePoint(5.38, 10.4),
    getShorePoint(5.64, 12.8),
    getShorePoint(5.90, 10.2),
    // East Shore closing seamlessly back into East Park Promenade (0.40 rad)
    getShorePoint(6.14, 7.0),
    getShorePoint(0.14, 6.5)
  ];
  buildTiledPath(promenadePoints, 3.4, false, true, 0.0, true);

  // 3 Sculpted Stone Beach Staircases descending from Lower Promenade (y=1.15m) -> Sandy Beach (y=0.08m)
  // Aligned 100% STRAIGHT on the exact same radial axes as the Terrace Staircases (0.84, 1.50, 2.06)!
  for (const beachAng of [0.84, 1.50, 2.06]) {
    const topPt = getShorePoint(beachAng, 4.9);
    const botPt = getShorePoint(beachAng, 1.2);
    buildStoneStaircase(topPt, botPt, 2.6, 7);
  }

  // =========================================================================
  // 2. TERRACED STONE RETAINING WALL & 4 SCULPTED STONE STAIRCASES
  //    Clean architectural handling of Lower Promenade (y=1.15m) -> Upper Terrace (y=1.68m)!
  // =========================================================================
  buildTerraceRetainingWall(0.50, 0.78, 10.6);
  buildTerraceRetainingWall(0.90, 1.44, 10.6);
  buildTerraceRetainingWall(1.56, 2.00, 10.6);

  const terraceStairAngles = [0.44, 0.84, 1.50, 2.06];
  for (const sAng of terraceStairAngles) {
    // Flush walkway starting cleanly at Promenade inner edge (7.9m) -> base of stairs (9.1m) (zero inner seam!)
    buildTiledPath([getShorePoint(sAng, 7.9), getShorePoint(sAng, 9.1)], 2.6, false, false, 0.004);
    // Grounded 5-step stone staircase climbing the embankment (9.0m -> 12.8m)
    buildStoneStaircase(getShorePoint(sAng, 9.0), getShorePoint(sAng, 12.8), 2.6, 5);
  }

  // =========================================================================
  // 3. UPPER LAKESIDE PARK PLAZA & WALKABLE DOUBLE-TIER HEXAGONAL PAVILION (y = 1.68m)
  // =========================================================================
  const [parkCenterX, parkCenterZ] = getShorePoint(0.64, 19.6);
  const parkY = getGroundY(parkCenterX, parkCenterZ);
  const parkRadius = 7.2;

  const getParkRimPoint = (tx: number, tz: number, inset = 0.45): [number, number] => {
    const dx = tx - parkCenterX;
    const dz = tz - parkCenterZ;
    const len = Math.hypot(dx, dz) || 1;
    const r = parkRadius - inset;
    return [parkCenterX + (dx / len) * r, parkCenterZ + (dz / len) * r];
  };

  // Connect East Staircase (0.44) smoothly to the OUTER RIM of Park Plaza!
  const eastTop = getShorePoint(0.44, 12.7);
  const eastMid = getShorePoint(0.48, 16.4);
  buildTiledPath([eastTop, eastMid, getParkRimPoint(eastMid[0], eastMid[1])], 2.6, false, true, 0.0);

  // Connect Staircase (0.84) straight up into the Village Main Alley (0.84, 16.4) — ZERO path crossing!
  buildTiledPath([getShorePoint(0.84, 12.7), getShorePoint(0.84, 16.5)], 2.6, true, false, 0.014);

  // Deep grounded circular park plaza terrace — sits +0.025m ABOVE incoming path edges so ZERO curb lines cross inside!
  const plazaTex = createVietnameseSidewalkTexture();
  plazaTex.repeat.set(7, 7);
  const plazaSlabH = 1.55;
  const plazaTopY = parkY + 0.095;
  const plazaSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(parkRadius, parkRadius + 0.35, plazaSlabH, 32),
    new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.84 })
  );
  plazaSlab.position.set(parkCenterX, plazaTopY - plazaSlabH * 0.5, parkCenterZ);
  plazaSlab.receiveShadow = true;
  group.add(plazaSlab);

  const plazaRim = new THREE.Mesh(
    new THREE.CylinderGeometry(parkRadius + 0.32, parkRadius + 0.50, plazaSlabH - 0.04, 32),
    curbMat
  );
  plazaRim.position.set(parkCenterX, plazaTopY - 0.022 - (plazaSlabH - 0.04) * 0.5, parkCenterZ);
  plazaRim.receiveShadow = true;
  group.add(plazaRim);

  // Traditional Double-Tier Hexagonal Vietnamese Pavilion (`chòi lục giác ven hồ` — walkable!)
  const pavGroup = new THREE.Group();
  pavGroup.position.set(parkCenterX, parkY + 0.08, parkCenterZ);

  const pavFloor = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.45, 0.22, 6), curbMat);
  pavFloor.position.y = 0.11;
  pavFloor.receiveShadow = true;
  pavGroup.add(pavFloor);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const px = Math.cos(ang) * 2.65;
    const pz = Math.sin(ang) * 2.65;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.15, 8), pillarWoodMat);
    col.position.set(px, 1.72, pz);
    col.castShadow = true;
    pavGroup.add(col);
    circleColliders.push({ x: parkCenterX + px, z: parkCenterZ + pz, r: 0.26 });
  }
  const pavRoofLower = new THREE.Mesh(new THREE.ConeGeometry(4.25, 1.35, 6), roofTileMat);
  pavRoofLower.position.y = 3.75;
  pavRoofLower.castShadow = true;
  pavGroup.add(pavRoofLower);

  const pavRoofUpper = new THREE.Mesh(new THREE.ConeGeometry(2.55, 1.15, 6), roofTileDarkMat);
  pavRoofUpper.position.y = 4.65;
  pavRoofUpper.castShadow = true;
  pavGroup.add(pavRoofUpper);

  const pavFinial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), brassMat);
  pavFinial.position.y = 5.32;
  pavGroup.add(pavFinial);

  const pavLantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), sharedLampGlassMat);
  pavLantern.position.y = 2.95;
  pavGroup.add(pavLantern);
  group.add(pavGroup);

  // Lakeside stone benches & vintage street lamps cleanly spaced along the ENTIRE 360-degree White Promenade!
  const benchSpecs: [number, number][] = [
    // South / Village promenade
    [0.62, 8.4],
    [1.14, 8.4],
    [1.32, 8.4],
    [1.76, 8.4],
    [1.94, 8.4],
    // West Shore promenade (clear of City Boulevard T-junction at ang = 3.10!)
    [2.72, 8.4],
    [3.44, 8.4],
    // North Shore promenade (clear of Farm Road T-junction at ang = 4.32!)
    [3.80, 8.4],
    [4.66, 8.4],
    [4.96, 8.4],
    // NE Waterfall Scenic Overlook & East Shore promenade
    [5.64, 14.8],
    [6.18, 9.0],
    [0.18, 8.5]
  ];
  for (const [bAng, bExtra] of benchSpecs) {
    const [bx, bz] = getShorePoint(bAng, bExtra);
    addParkBench(bx, bz, Math.atan2(-bx, -bz));
  }
  for (const [a, extra, lit] of [
    // South / Village promenade
    [0.52, 8.3, true],
    [0.98, 8.3, false],
    [1.42, 8.3, true],
    [1.64, 8.3, false],
    [2.00, 8.3, true],
    [0.64, 27.4, true],
    // West Shore promenade (flanking City Boulevard T-junction at ang = 3.10!)
    [2.56, 8.3, false],
    [2.86, 8.3, false],
    [3.34, 8.3, false],
    // North Shore promenade (flanking Farm Road T-junction at ang = 4.32!)
    [3.66, 8.3, false],
    [4.04, 8.3, false],
    [4.58, 8.3, false],
    [4.92, 8.3, false],
    // NE Waterfall detour & East Shore promenade
    [5.38, 12.4, false],
    [5.88, 12.2, false],
    [0.02, 8.5, false]
  ] as [number, number, boolean][]) {
    const [lx, lz] = getShorePoint(a, extra);
    addStreetLamp(lx, lz, lit);
  }

  // Park benches around outer rim of Park Plaza (extra = 25.5m, cleanly behind the 19.6m plaza)
  for (const pbAng of [0.57, 0.71]) {
    const [pbx, pbz] = getShorePoint(pbAng, 25.6);
    addParkBench(pbx, pbz, Math.atan2(parkCenterX - pbx, parkCenterZ - pbz));
  }

  // Shady flamboyant (`cây phượng đỏ`) & lush green park trees (well clear of paths & houses)
  const treeSpecs: [number, number, number, boolean][] = [
    [0.42, 23.2, 1.28, true],
    [0.86, 25.2, 1.32, false],
    [0.34, 12.2, 1.16, true],
    [1.02, 14.2, 1.15, false],
    [2.18, 13.8, 1.20, true],
    [1.56, 29.2, 1.28, false]
  ];
  for (const [a, extra, sc, flamb] of treeSpecs) {
    const [tx, tz] = getShorePoint(a, extra);
    addParkTree(tx, tz, sc, flamb);
  }

  // =========================================================================
  // 4. UPPER VILLAGE MAIN TERRACOTTA ALLEY (y = 1.68m, extra = 16.4m)
  //    100% Continuous, Closed Loop: West Stair (2.06) -> Center (1.50) -> Stair (0.84) -> Park Plaza Rim!
  //    Leaves a clean 3.4m lakeside garden strip in front and 2.1m private front-yard walkways to Row A!
  // =========================================================================
  const laneEntryNearPark = getShorePoint(0.84, 16.5);
  const villageMainLane: [number, number][] = [
    getShorePoint(2.06, 12.4),
    getShorePoint(2.06, 14.4),
    getShorePoint(2.00, 16.3),
    getShorePoint(1.80, 16.4),
    getShorePoint(1.50, 16.4),
    getShorePoint(1.22, 16.4),
    laneEntryNearPark,
    getParkRimPoint(laneEntryNearPark[0], laneEntryNearPark[1])
  ];
  buildTiledPath(villageMainLane, 3.2, true, true, 0.008);

  // Connect Central Staircase (1.50, 12.7) straight into Village Main Alley (1.50, 16.4) — flush, zero ring!
  buildTiledPath(
    [getShorePoint(1.50, 12.7), getShorePoint(1.50, 16.4)],
    2.6,
    true,
    false,
    0.014
  );

  // Village alley lamps & scenic lakeside-facing benches along the open garden verge (extra = 13.8m)
  // Guaranteed 100% clear of paths (14.8m..18.0m), retaining wall (10.6m..11.4m), and staircases!
  for (const [a, extra, lit] of [
    [1.92, 13.8, true],
    [1.64, 13.8, false],
    [1.36, 13.8, true],
    [1.06, 13.8, false]
  ] as [number, number, boolean][]) {
    const [lx, lz] = getShorePoint(a, extra);
    addStreetLamp(lx, lz, lit);
  }
  for (const vbAng of [1.20, 1.78]) {
    const [vbx, vbz] = getShorePoint(vbAng, 13.8);
    addParkBench(vbx, vbz, Math.atan2(-vbx, -vbz));
  }

  // Warm Vietnamese pastel wall palette (`vàng phố cổ, trắng kem, xanh cốm, cam đào, xanh nhạt`)
  const wallPalette = [0xf2dfaa, 0xf5eee0, 0xd7e8d4, 0xf5d6bf, 0xd5e4ee, 0xefe0b9];

  // 8 spacious, detailed Vietnamese houses lining the outer side of the Village Alley (`extra = 24.4m`)
  // Exact clearance: Alley outer edge = 18.0m | Garden gate = 20.1m | Porch = 21.0m | House body = 22.3m..26.5m
  // -> ZERO house, porch, step, or fence EVER touches or overlaps the walkway!
  const housePlots: VillageHousePlot[] = [];

  const createPlotSignAndRing = (
    signX: number,
    signY: number,
    signZ: number,
    doorX: number,
    doorY: number,
    doorZ: number
  ): { signSprite: THREE.Sprite; portalRing: THREE.Mesh } => {
    const signMat = new THREE.SpriteMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    const signSprite = new THREE.Sprite(signMat);
    signSprite.position.set(signX, signY, signZ);
    signSprite.visible = false;
    signSprite.renderOrder = 28;
    group.add(signSprite);

    const portalRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    portalRing.rotation.x = -Math.PI / 2;
    portalRing.position.set(doorX, doorY + 0.04, doorZ);
    portalRing.visible = false;
    group.add(portalRing);

    return { signSprite, portalRing };
  };

  // =========================================================================
  // 5. PLAYER'S OWN LAKESIDE VILLA (Plot #1 — prime lakeside villa!)
  // =========================================================================
  const villaY = getGroundY(villaX, villaZ);
  const villa = buildPlayerPersonalVilla(villaX, villaZ, villaYaw, villaY);
  group.add(villa.group);
  boxColliders.push(...villa.boxColliders);
  circleColliders.push(...villa.circleColliders);
  windowMaterials.push(...villa.windowMaterials);
  lampGlassMaterials.push(...villa.lampGlassMaterials);
  lampLights.push(...villa.lampLights);

  const villaExit = villa.getOutsideExitSpawn();
  const villaPlotVisuals = createPlotSignAndRing(
    villaX,
    villaY + 6.4,
    villaZ,
    villaExit.x,
    villaExit.y,
    villaExit.z
  );
  // Villa already has its own glowing doorway ring inside PlayerPersonalVilla
  villaPlotVisuals.portalRing.visible = false;
  housePlots.push({
    plotId: 1,
    x: villaX,
    y: villaY,
    z: villaZ,
    yaw: villaYaw,
    doorX: villaExit.x - fwdX * 0.9,
    doorY: villaExit.y,
    doorZ: villaExit.z - fwdZ * 0.9,
    exitX: villaExit.x,
    exitY: villaExit.y,
    exitZ: villaExit.z,
    exitYaw: villaExit.yaw,
    signSprite: villaPlotVisuals.signSprite,
    portalRing: villaPlotVisuals.portalRing,
    lastOwnerLabel: ''
  });

  // Plots #2..#9: 8 spacious Vietnamese Village Houses along the Main Alley!
  const outerAngles = [1.02, 1.16, 1.30, 1.44, 1.58, 1.72, 1.86, 2.00];
  outerAngles.forEach((a, idx) => {
    const [hx, hz] = getShorePoint(a, 24.4);
    const lanePt = getShorePoint(a, 16.4);
    const faceLaneYaw = Math.atan2(lanePt[0] - hx, lanePt[1] - hz);
    const twoStory = idx % 2 === 1;
    const houseH = twoStory ? 5.0 : 3.25;
    addVietnameseHouse(
      hx,
      hz,
      faceLaneYaw,
      4.5 + (idx % 3) * 0.2,
      4.2,
      houseH,
      wallPalette[idx % wallPalette.length],
      twoStory,
      idx % 2 === 0,
      lanePt
    );

    const hy = getGroundY(hx, hz);
    const hFwdX = Math.sin(faceLaneYaw);
    const hFwdZ = Math.cos(faceLaneYaw);
    const doorX = hx + hFwdX * 3.1;
    const doorZ = hz + hFwdZ * 3.1;
    const exitX = hx + hFwdX * 4.55;
    const exitZ = hz + hFwdZ * 4.55;
    const vis = createPlotSignAndRing(hx, hy + houseH + 2.3, hz, doorX, hy + 0.08, doorZ);

    housePlots.push({
      plotId: idx + 2,
      x: hx,
      y: hy,
      z: hz,
      yaw: faceLaneYaw,
      doorX,
      doorY: hy + 0.08,
      doorZ,
      exitX,
      exitY: hy + 0.08,
      exitZ,
      exitYaw: faceLaneYaw,
      signSprite: vis.signSprite,
      portalRing: vis.portalRing,
      lastOwnerLabel: ''
    });
  });

  // Clean 4-step granite staircase from Promenade inner edge (y=1.15m) up to flat Villa Gate (y=1.68m)
  // + flush threshold landing straight under the red gate roof!
  buildStoneStaircase([gateStairBotX, gateStairBotZ], [gateStairTopX, gateStairTopZ], 2.6, 4);
  buildTiledPath(
    [
      [gateStairTopX, gateStairTopZ],
      [gateCenterX, gateCenterZ]
    ],
    2.6,
    false,
    false,
    0.012
  );

  // Combined floor sampler: Player Villa interior/porch + all Village Stone Staircases!
  const sampleVillageAndVillaFloor = (
    x: number,
    z: number,
    curY: number
  ): { height: number; surface: 'wood' | 'rock' } | null => {
    const villaHit = villa.sampleFloorHeight(x, z, curY);
    if (villaHit) return villaHit;

    for (const pad of walkablePads) {
      const dx = x - pad.cx;
      const dz = z - pad.cz;
      const cosY = Math.cos(-pad.yaw);
      const sinY = Math.sin(-pad.yaw);
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;
      if (Math.abs(lx) <= pad.hx && Math.abs(lz) <= pad.hz) {
        const t = THREE.MathUtils.clamp((lz + pad.hz) / (pad.hz * 2), 0, 1);
        const h = THREE.MathUtils.lerp(pad.yStart, pad.yEnd, t);
        if (Math.abs(curY - h) < 1.35) {
          return { height: h, surface: pad.surface };
        }
      }
    }
    return null;
  };

  return {
    group,
    boxColliders,
    circleColliders,
    windowMaterials,
    lampGlassMaterials,
    lampLights,
    sampleVillaFloor: sampleVillageAndVillaFloor,
    isAtVillaDoorway: villa.isAtDoorway,
    getVillaExitSpawn: villa.getOutsideExitSpawn,
    housePlots
  };
}
