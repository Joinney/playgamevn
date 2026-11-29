import * as THREE from 'three';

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

export interface VillageBuildResult {
  group: THREE.Group;
  boxColliders: VillageBoxCollider[];
  circleColliders: VillageCircleCollider[];
  windowMaterials: THREE.MeshBasicMaterial[];
  lampGlassMaterials: THREE.MeshBasicMaterial[];
  lampLights: THREE.PointLight[];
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

  // Base mortar grout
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

      // Alternate warm gray & subtle terracotta-tinted Vietnamese terrazzo tiles
      const alt = (gx + gy) % 2 === 0;
      ctx.fillStyle = alt ? '#c9c2b4' : '#beb5a3';
      ctx.fillRect(x, y, w, h);

      // Subtle Vietnamese terrazzo geometric fan/cross grooves
      ctx.strokeStyle = 'rgba(92, 86, 76, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

      ctx.beginPath();
      ctx.moveTo(x + w * 0.5, y + 2);
      ctx.lineTo(x + w * 0.5, y + h - 2);
      ctx.moveTo(x + 2, y + h * 0.5);
      ctx.lineTo(x + w - 2, y + h * 0.5);
      ctx.stroke();

      // Tiny stone aggregate speckles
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

  ctx.fillStyle = '#7b5848';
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
      const red = Math.min(255, Math.max(0, 178 + shade * 4));
      const grn = Math.min(255, Math.max(0, 96 + shade * 3));
      const blu = Math.min(255, Math.max(0, 72 + shade * 2));
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      ctx.fillRect(x, y, w, h);

      // Subtle warm highlight on top edge
      ctx.fillStyle = 'rgba(255,220,195,0.16)';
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
 * Procedural Lush Realistic Grass & Soil Ground Texture (gives real blade & clover richness!)
 */
export function createRealisticGrassTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Rich natural base turf
  ctx.fillStyle = '#6da34e';
  ctx.fillRect(0, 0, size, size);

  // Soft mossy/sunlit patches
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

  // Crisp grass blade strokes & tiny wildflower/clover dots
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
 * Builds the expanded Vietnamese lakeside hamlet (`xóm thôn`), tiled sidewalk promenade,
 * cozy clustered houses, stone benches, streetlamps, flamboyant trees, and lakeside park plaza!
 */
export function buildVietnameseVillageAndPark(
  getGroundY: (x: number, z: number) => number
): VillageBuildResult {
  const group = new THREE.Group();
  group.name = 'VietnameseVillageAndPark';

  const boxColliders: VillageBoxCollider[] = [];
  const circleColliders: VillageCircleCollider[] = [];
  const windowMaterials: THREE.MeshBasicMaterial[] = [];
  const lampGlassMaterials: THREE.MeshBasicMaterial[] = [];
  const lampLights: THREE.PointLight[] = [];

  const sidewalkTex = createVietnameseSidewalkTexture();
  const terracottaTex = createTerracottaTileTexture();

  // Only place textured grass strictly on dry terrain vertices (`getGroundY(x, z) > 1.25`)
  // so it NEVER overlaps or covers a single centimeter of the lake!
  const parkGrassTex = createRealisticGrassTexture();
  parkGrassTex.repeat.set(14, 10);
  const dryLawnGeo = new THREE.PlaneGeometry(86, 40, 48, 28);
  dryLawnGeo.rotateX(-Math.PI / 2);
  const posAttr = dryLawnGeo.attributes.position;
  const isDry: boolean[] = new Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    const wx = posAttr.getX(i) + 6;
    const wz = posAttr.getZ(i) + 46;
    const gy = getGroundY(wx, wz);
    isDry[i] = gy > 1.32;
    posAttr.setY(i, gy + 0.015);
  }
  const srcIdx = dryLawnGeo.index;
  if (srcIdx) {
    const dryTris: number[] = [];
    const arr = srcIdx.array;
    for (let t = 0; t < arr.length; t += 3) {
      const a = arr[t], b = arr[t + 1], c = arr[t + 2];
      if (isDry[a] && isDry[b] && isDry[c]) {
        dryTris.push(a, b, c);
      }
    }
    dryLawnGeo.setIndex(dryTris);
  }
  dryLawnGeo.computeVertexNormals();
  const dryLawnMat = new THREE.MeshStandardMaterial({
    map: parkGrassTex,
    roughness: 0.92,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });
  const dryLawnMesh = new THREE.Mesh(dryLawnGeo, dryLawnMat);
  dryLawnMesh.position.set(6, 0, 46);
  dryLawnMesh.receiveShadow = true;
  group.add(dryLawnMesh);

  // Shared materials
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xd9d4c9, roughness: 0.85 });
  const roofTileMat = new THREE.MeshStandardMaterial({ color: 0xb94732, roughness: 0.78 });
  const roofTileDarkMat = new THREE.MeshStandardMaterial({ color: 0x993a28, roughness: 0.80 });
  const awningBlueMat = new THREE.MeshStandardMaterial({ color: 0x3f788f, roughness: 0.72 });
  const shutterGreenMat = new THREE.MeshStandardMaterial({ color: 0x2d6b4f, roughness: 0.72 });
  const woodDoorMat = new THREE.MeshStandardMaterial({ color: 0x6b442a, roughness: 0.76 });
  const fenceWallMat = new THREE.MeshStandardMaterial({ color: 0xede2cb, roughness: 0.86 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.55, metalness: 0.45 });
  const benchStoneMat = new THREE.MeshStandardMaterial({ color: 0xc9c4b8, roughness: 0.82 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x624938, roughness: 0.90 });

  const sharedWindowMat = new THREE.MeshBasicMaterial({ color: 0x354b57 });
  windowMaterials.push(sharedWindowMat);

  const sharedLampGlassMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
  lampGlassMaterials.push(sharedLampGlassMat);

  // Helper: Seamless continuous curved tiled sidewalk ribbon (CatmullRomCurve3)
  // Conforms smoothly to terrain, zero overlapping boxes, zero Z-fighting, continuous tile UVs!
  const buildTiledPath = (
    points: [number, number][],
    width: number,
    useTerracotta: boolean,
    withCurbs: boolean,
    layerOffset = 0
  ) => {
    if (points.length < 2) return;
    const ctrl = points.map(([px, pz]) => new THREE.Vector3(px, 0, pz));
    const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.45);
    const totalLen = curve.getLength();
    const steps = Math.max(12, Math.ceil(totalLen / 0.65));

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const curbPositions: number[] = [];
    const curbIndices: number[] = [];

    const halfW = width * 0.5;
    const curbW = 0.16;
    const tileScale = useTerracotta ? 0.65 : 0.72;
    let accumLen = 0;
    let prevPt = curve.getPoint(0);

    // Pre-sample smoothed heights along the ribbon so the sidewalk never ripples or clips grass
    const rawCenters: { x: number; z: number; nx: number; nz: number; y: number; dist: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      if (i > 0) accumLen += pt.distanceTo(prevPt);
      prevPt = pt;

      const tLen = Math.hypot(tan.x, tan.z) || 1;
      const nx = -tan.z / tLen;
      const nz = tan.x / tLen;

      const yC = getGroundY(pt.x, pt.z);
      const yL = getGroundY(pt.x + nx * halfW, pt.z + nz * halfW);
      const yR = getGroundY(pt.x - nx * halfW, pt.z - nz * halfW);
      // Lift cleanly above terrain fbm ripple (+0.11m) + layerOffset so zero grass pokes through
      const y = Math.max(yC, yL, yR) + 0.11 + layerOffset;
      rawCenters.push({ x: pt.x, z: pt.z, nx, nz, y, dist: accumLen });
    }

    // 3-tap height smoothing pass for buttery-smooth ramps
    const smoothY = rawCenters.map((c, idx) => {
      const prev = rawCenters[Math.max(0, idx - 1)].y;
      const next = rawCenters[Math.min(rawCenters.length - 1, idx + 1)].y;
      return prev * 0.25 + c.y * 0.5 + next * 0.25;
    });

    for (let i = 0; i <= steps; i++) {
      const { x, z, nx, nz, dist } = rawCenters[i];
      const yTop = smoothY[i];
      const vCoord = dist * tileScale;

      // Left & Right top vertices for the tiled surface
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

      // Continuous beveled stone curbs extending 0.30m down into the ground (never float!)
      const yBot = yTop - 0.32;
      const yCurbTop = withCurbs ? yTop + 0.045 : yTop;
      const outer = halfW + (withCurbs ? curbW : 0.06);

      // Left curb profile (4 verts per step: innerTop, outerTop, outerBot, innerBot -> 2 visible faces)
      // Right curb profile (4 verts per step)
      curbPositions.push(
        // Left side (0, 1, 2)
        x + nx * halfW, yCurbTop, z + nz * halfW,
        x + nx * outer, yCurbTop, z + nz * outer,
        x + nx * outer, yBot, z + nz * outer,
        // Right side (3, 4, 5)
        x - nx * halfW, yCurbTop, z - nz * halfW,
        x - nx * outer, yCurbTop, z - nz * outer,
        x - nx * outer, yBot, z - nz * outer
      );

      if (i < steps) {
        const base = i * 6;
        const nxt = (i + 1) * 6;
        // Left curb top + outer wall
        curbIndices.push(base + 0, base + 1, nxt + 0, base + 1, nxt + 1, nxt + 0);
        curbIndices.push(base + 1, base + 2, nxt + 1, base + 2, nxt + 2, nxt + 1);
        // Right curb top + outer wall
        curbIndices.push(base + 3, nxt + 3, base + 4, base + 4, nxt + 3, nxt + 4);
        curbIndices.push(base + 4, nxt + 4, base + 5, base + 5, nxt + 4, nxt + 5);
      }
    }

    const pathGeo = new THREE.BufferGeometry();
    pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    pathGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    pathGeo.setIndex(indices);
    pathGeo.computeVertexNormals();

    const pathMat = new THREE.MeshStandardMaterial({
      map: useTerracotta ? terracottaTex : sidewalkTex,
      roughness: 0.84,
      metalness: 0.02
    });
    const pathMesh = new THREE.Mesh(pathGeo, pathMat);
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

  // Helper: Vietnamese park streetlamp
  const addStreetLamp = (x: number, z: number, addLight = false) => {
    const y = getGroundY(x, z);
    const lamp = new THREE.Group();
    lamp.position.set(x, y, z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.45, 8), ironMat);
    base.position.y = 0.225;
    base.castShadow = true;
    lamp.add(base);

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
      const pt = new THREE.PointLight(0xffba63, 0.9, 13.5, 1.8);
      pt.position.set(0, 3.25, 0.56);
      lamp.add(pt);
      lampLights.push(pt);
    }

    group.add(lamp);
    circleColliders.push({ x, z, r: 0.28 });
  };

  // Helper: Classic Vietnamese stone park bench (`ghế đá công viên`)
  const addParkBench = (x: number, z: number, yaw: number) => {
    const y = getGroundY(x, z);
    const bench = new THREE.Group();
    bench.position.set(x, y, z);
    bench.rotation.y = yaw;

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.11, 0.52), benchStoneMat);
    seat.position.set(0, 0.48, 0);
    seat.castShadow = true;
    seat.receiveShadow = true;
    bench.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.09), benchStoneMat);
    back.position.set(0, 0.74, -0.22);
    back.rotation.x = -0.16;
    back.castShadow = true;
    bench.add(back);

    for (const lx of [-0.62, 0.62]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.44), benchStoneMat);
      leg.position.set(lx, 0.23, 0);
      leg.castShadow = true;
      bench.add(leg);
    }

    group.add(bench);
    boxColliders.push({ cx: x, cz: z, hx: 0.96, hz: 0.36, yaw });
  };

  // Helper: Shady Vietnamese park tree (Flamboyant red `cây phượng` or lush green banyan)
  const addParkTree = (x: number, z: number, scale: number, isFlamboyant: boolean) => {
    const y = getGroundY(x, z);
    const tree = new THREE.Group();
    tree.position.set(x, y, z);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 * scale, 0.30 * scale, 2.5 * scale, 8),
      trunkMat
    );
    trunk.position.y = 1.25 * scale;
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

    // Small raised stone tree planter ring (`bồn cây công viên`)
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.82, 0.24, 10), curbMat);
    ring.position.y = 0.12;
    ring.receiveShadow = true;
    tree.add(ring);

    group.add(tree);
    circleColliders.push({ x, z, r: 0.78 });
  };

  // Helper: Cozy Vietnamese village / town house (`nhà mái ngói đỏ / nhà ống xóm thôn`)
  const addVietnameseHouse = (
    x: number,
    z: number,
    yaw: number,
    w: number,
    d: number,
    h: number,
    wallHex: number,
    twoStory: boolean,
    hasAwning: boolean,
    hasGardenWall: boolean
  ) => {
    const y = getGroundY(x, z);
    const house = new THREE.Group();
    house.position.set(x, y, z);
    house.rotation.y = yaw;

    const wallMat = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.86 });

    // Raised foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.30, d + 0.24), curbMat);
    plinth.position.y = 0.15;
    plinth.receiveShadow = true;
    house.add(plinth);

    // Main plastered body
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = 0.30 + h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    house.add(body);

    // Traditional Vietnamese pitched terracotta roof (`mái ngói đỏ`)
    const roofH = 1.45;
    const roofGeo = new THREE.ConeGeometry(Math.hypot(w, d) * 0.56, roofH, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, twoStory ? roofTileDarkMat : roofTileMat);
    roof.scale.set(w / Math.hypot(w, d) * 1.56, 1, d / Math.hypot(w, d) * 1.56);
    roof.position.y = 0.30 + h + roofH * 0.5 - 0.05;
    roof.castShadow = true;
    roof.receiveShadow = true;
    house.add(roof);

    // Wooden main front door (+Z face)
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.05, 0.12), woodDoorMat);
    door.position.set(0, 0.30 + 1.025, d * 0.5 + 0.02);
    house.add(door);

    // Iconic Vietnamese green-shuttered windows (`cửa sổ chớp xanh`)
    const winLevels = twoStory ? [1.75, 4.15] : [1.75];
    for (const wy of winLevels) {
      for (const wx of [-w * 0.30, w * 0.30]) {
        if (wy < 2.5 && Math.abs(wx) < 0.85) continue;
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.96), sharedWindowMat);
        pane.position.set(wx, wy, d * 0.5 + 0.03);
        house.add(pane);

        for (const sSide of [-1, 1]) {
          const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.02, 0.06), shutterGreenMat);
          shutter.position.set(wx + sSide * 0.52, wy, d * 0.5 + 0.04);
          house.add(shutter);
        }
      }
    }

    // Front porch awning (`mái hiên che nắng`) + red-tiled porch step
    if (hasAwning) {
      const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.10, 1.25), awningBlueMat);
      awning.position.set(0, 2.65, d * 0.5 + 0.55);
      awning.rotation.x = 0.22;
      awning.castShadow = true;
      house.add(awning);

      const porchStep = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 1.2), curbMat);
      porchStep.position.set(0, 0.07, d * 0.5 + 0.65);
      porchStep.receiveShadow = true;
      house.add(porchStep);
    }

    // Cozy low plastered front garden wall & bougainvillea bush (`hoa giấy`)
    if (hasGardenWall) {
      for (const side of [-1, 1]) {
        const gw = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, 0.85, 0.18), fenceWallMat);
        gw.position.set(side * (w * 0.34), 0.425, d * 0.5 + 1.35);
        gw.castShadow = true;
        gw.receiveShadow = true;
        house.add(gw);
      }
      const bougainvillea = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.55, 1),
        new THREE.MeshStandardMaterial({ color: 0xe33d7a, roughness: 0.82, flatShading: true })
      );
      bougainvillea.position.set(w * 0.42, 1.15, d * 0.5 + 1.32);
      bougainvillea.castShadow = true;
      house.add(bougainvillea);
    }

    group.add(house);
    boxColliders.push({
      cx: x,
      cz: z,
      hx: w * 0.5 + 0.35,
      hz: d * 0.5 + (hasGardenWall ? 0.85 : 0.40),
      yaw
    });
  };

  // =========================================================================
  // 1. VIETNAMESE LAKESIDE TILED SIDEWALK PROMENADE (`vỉa hè lát gạch ven hồ`)
  //    Curves smoothly from the SW Fishing Pier all along the South shore to SE!
  // =========================================================================
  const promenadePoints: [number, number][] = [
    [-26, 22],
    [-19, 30],
    [-9, 35],
    [2, 37],
    [14, 36],
    [25, 32],
    [34, 24],
    [39, 13]
  ];
  buildTiledPath(promenadePoints, 3.8, false, true, 0.0);

  // =========================================================================
  // 2. EXPANDED LAKESIDE PARK PLAZA & HEXAGONAL PAVILION (`công viên & chòi lục giác`)
  //    Located on the South-East sunlit waterfront terrace at (24, 42)
  // =========================================================================
  const parkCenterX = 24;
  const parkCenterZ = 42;
  const parkY = getGroundY(parkCenterX, parkCenterZ);

  // Circular tiled park plaza (cleanly raised above paths so zero Z-fighting at entry points!)
  const plazaTex = createVietnameseSidewalkTexture();
  plazaTex.repeat.set(8, 8);
  const plazaSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(8.5, 8.8, 0.24, 32),
    new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.84 })
  );
  plazaSlab.position.set(parkCenterX, parkY + 0.05, parkCenterZ);
  plazaSlab.receiveShadow = true;
  group.add(plazaSlab);

  // Connect promenade to park plaza & park walking loop
  buildTiledPath(
    [
      [14, 36],
      [18, 39],
      [24, 42],
      [33, 44],
      [41, 37],
      [42, 26],
      [34, 24]
    ],
    2.8,
    false,
    true,
    0.014
  );

  // Traditional Vietnamese Hexagonal Park Pavilion (`chòi lục giác ven hồ` — walkable inside!)
  const pavGroup = new THREE.Group();
  pavGroup.position.set(parkCenterX, parkY + 0.12, parkCenterZ);
  const pavFloor = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.18, 6), curbMat);
  pavFloor.position.y = 0.09;
  pavFloor.receiveShadow = true;
  pavGroup.add(pavFloor);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const px = Math.cos(ang) * 2.65;
    const pz = Math.sin(ang) * 2.65;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.1, 8), woodDoorMat);
    col.position.set(px, 1.65, pz);
    col.castShadow = true;
    pavGroup.add(col);
    circleColliders.push({ x: parkCenterX + px, z: parkCenterZ + pz, r: 0.26 });
  }
  const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 1.75, 6), roofTileMat);
  pavRoof.position.y = 3.95;
  pavRoof.castShadow = true;
  pavGroup.add(pavRoof);
  const pavFinial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), benchStoneMat);
  pavFinial.position.y = 4.92;
  pavGroup.add(pavFinial);
  group.add(pavGroup);

  // Park benches & lampposts around promenade & plaza
  addParkBench(-11, 33.2, 0.35);
  addParkBench(2, 34.8, 0.05);
  addParkBench(14, 33.8, -0.25);
  addParkBench(18.5, 44.8, 2.65);
  addParkBench(29.5, 44.5, -2.55);
  addParkBench(38.5, 34.0, -1.25);

  addStreetLamp(-18, 28.5, true);
  addStreetLamp(-5, 34.0, false);
  addStreetLamp(8, 35.5, true);
  addStreetLamp(21, 35.2, false);
  addStreetLamp(32, 30.5, true);
  addStreetLamp(24, 50.2, true);
  addStreetLamp(39, 41.0, false);

  // Shady flamboyant (`cây phượng đỏ`) & green park trees
  addParkTree(15.5, 48.0, 1.25, true);
  addParkTree(33.5, 49.5, 1.30, false);
  addParkTree(45.5, 34.0, 1.20, true);
  addParkTree(44.0, 20.5, 1.15, false);
  addParkTree(-24.0, 33.5, 1.22, true);
  addParkTree(-12.5, 47.5, 1.25, false);

  // =========================================================================
  // 3. COZY VIETNAMESE VILLAGE HAMLET (`xóm thôn nhà cửa san sát nhau`)
  //    Red terracotta brick alley (`ngõ xóm lát gạch đỏ`) branching South & West
  //    with 14 charming closely-clustered Vietnamese houses!
  // =========================================================================
  const villageMainLane: [number, number][] = [
    [-9, 35],
    [-9, 43],
    [-4, 49],
    [6, 51],
    [16, 48],
    [24, 42]
  ];
  buildTiledPath(villageMainLane, 3.2, true, true, 0.024);

  const westAlley: [number, number][] = [
    [-19, 30],
    [-25, 37],
    [-22, 46],
    [-9, 43]
  ];
  buildTiledPath(westAlley, 2.6, true, false, 0.032);

  // Village alley lamps
  addStreetLamp(-8.5, 45.5, true);
  addStreetLamp(4.5, 50.0, true);
  addStreetLamp(-21.0, 41.0, false);

  // Warm Vietnamese pastel wall palette (`vàng kem, trắng ngà, xanh cốm, cam đào nhạt, xanh dương nhạt`)
  const wallPalette = [
    0xf2dfaa, // Iconic Vietnamese heritage yellow (`vàng phố cổ`)
    0xf5eee0, // Warm cream white
    0xd7e8d4, // Soft mint green (`xanh cốm`)
    0xf5d6bf, // Warm peach plaster
    0xd5e4ee, // Soft coastal blue
    0xefe0b9  // Warm ochre cream
  ];

  // Row A: Clustered houses lining the South side of the village lane (`nhà san sát nhau`)
  const southHouses: [number, number, number, number, number, number, number, boolean, boolean, boolean][] = [
    [-25.5, 49.8, 0.25, 4.6, 4.4, 3.2, wallPalette[0], false, true, true],
    [-19.8, 51.2, 0.15, 4.4, 4.2, 4.8, wallPalette[1], true, true, false],
    [-14.4, 52.0, 0.10, 4.5, 4.4, 3.3, wallPalette[2], false, true, true],
    [-8.6, 53.6, -0.05, 4.8, 4.5, 5.1, wallPalette[0], true, true, true],
    [-2.8, 55.2, -0.12, 4.5, 4.4, 3.2, wallPalette[3], false, true, false],
    [3.0, 56.2, -0.08, 4.6, 4.4, 5.0, wallPalette[4], true, true, true],
    [8.8, 56.0, 0.06, 4.4, 4.2, 3.3, wallPalette[5], false, true, true],
    [14.5, 54.4, 0.22, 4.6, 4.4, 4.9, wallPalette[1], true, true, false]
  ];

  // Row B: Clustered houses tucked between the promenade and village lane (`xóm nhỏ sát hồ`)
  const innerHouses: [number, number, number, number, number, number, number, boolean, boolean, boolean][] = [
    [-16.2, 38.2, 2.95, 4.2, 4.0, 3.2, wallPalette[5], false, true, false],
    [-29.5, 34.0, 1.05, 4.5, 4.2, 4.7, wallPalette[0], true, true, true],
    [-31.0, 41.2, 1.35, 4.4, 4.2, 3.2, wallPalette[2], false, true, false],
    [1.8, 43.2, 3.05, 4.4, 4.0, 3.3, wallPalette[1], false, true, true],
    [7.4, 43.0, -3.02, 4.2, 4.0, 4.8, wallPalette[3], true, true, false],
    [31.0, 36.5, -1.95, 4.4, 4.2, 3.2, wallPalette[0], false, true, true]
  ];

  for (const h of [...southHouses, ...innerHouses]) {
    addVietnameseHouse(...h);
  }

  return {
    group,
    boxColliders,
    circleColliders,
    windowMaterials,
    lampGlassMaterials,
    lampLights
  };
}
