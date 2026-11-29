import * as THREE from 'three';
import { VillageBoxCollider, VillageCircleCollider } from './VietnameseVillageAndPark';

export interface PersonalVillaResult {
  group: THREE.Group;
  boxColliders: VillageBoxCollider[];
  circleColliders: VillageCircleCollider[];
  windowMaterials: THREE.MeshBasicMaterial[];
  lampGlassMaterials: THREE.MeshBasicMaterial[];
  lampLights: THREE.PointLight[];
  sampleFloorHeight: (x: number, z: number, curY: number) => { height: number; surface: 'wood' | 'rock' } | null;
  isAtDoorway: (x: number, z: number, curY: number) => boolean;
  getOutsideExitSpawn: () => { x: number; y: number; z: number; yaw: number };
  worldX: number;
  worldZ: number;
}

/**
 * Handcrafted procedural terracotta roof tile texture (`mái ngói đỏ Việt Nam`).
 */
function createVillaRoofTileTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a83c28';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const xOff = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + xOff;
      const y = r * rh;
      const g = ctx.createLinearGradient(x, y, x, y + rh);
      g.addColorStop(0, '#c94e35');
      g.addColorStop(0.75, '#a83c28');
      g.addColorStop(1, '#7c2819');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 1, cw - 2, rh - 2, [0, 0, 8, 8]);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(5, 3);
  return tex;
}

/**
 * Warm polished wooden floorboard texture for the walkable living room & veranda.
 */
function createWarmWoodFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b98352';
  ctx.fillRect(0, 0, 256, 256);

  const planks = 8;
  const pw = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const shade = (i % 3) * 7 - 7;
    ctx.fillStyle = `rgb(${182 + shade}, ${128 + shade}, ${80 + shade})`;
    ctx.fillRect(i * pw + 1, 0, pw - 2, 256);
    ctx.fillStyle = 'rgba(72, 42, 20, 0.35)';
    ctx.fillRect(i * pw, 0, 1.5, 256);
    // Plank cross seam
    const seamY = ((i * 89 + 45) % 210) + 20;
    ctx.fillRect(i * pw, seamY, pw, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(3, 3);
  return tex;
}

/**
 * Crisp custom wooden nameplate plaque (`NHÀ CỦA TÔI · OTTERVPLAY`) mounted above the villa entrance.
 */
function createVillaSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  // Rich mahogany wood plaque with gold border
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#5c331c');
  g.addColorStop(1, '#3b1f0f');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 116, 18);
  ctx.fill();

  ctx.strokeStyle = '#f2c76e';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#ffe59d';
  ctx.font = 'bold 38px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NHÀ CỦA TÔI', 256, 48);

  ctx.fillStyle = '#ffbe5c';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('★  OTTERVPLAY VILLA  ★', 256, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the player's own detailed, fully walkable 2-story Vietnamese lakeside villa
 * with front courtyard, tiled-roof gate, koi lotus basin, covered porch, open doorway,
 * furnished living room, upstairs balcony, and glowing warm evening lanterns!
 */
export function buildPlayerPersonalVilla(
  worldX: number,
  worldZ: number,
  yaw: number,
  groundY: number
): PersonalVillaResult {
  const group = new THREE.Group();
  group.position.set(worldX, groundY, worldZ);
  group.rotation.y = yaw;

  const boxColliders: VillageBoxCollider[] = [];
  const circleColliders: VillageCircleCollider[] = [];
  const windowMaterials: THREE.MeshBasicMaterial[] = [];
  const lampGlassMaterials: THREE.MeshBasicMaterial[] = [];
  const lampLights: THREE.PointLight[] = [];

  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const localToWorld = (lx: number, lz: number): [number, number] => [
    worldX + lx * cosY + lz * sinY,
    worldZ - lx * sinY + lz * cosY
  ];
  const worldToLocal = (wx: number, wz: number): [number, number] => {
    const dx = wx - worldX;
    const dz = wz - worldZ;
    return [dx * cosY - dz * sinY, dx * sinY + dz * cosY];
  };

  const addLocalBoxCollider = (lx: number, lz: number, hx: number, hz: number) => {
    const [wx, wz] = localToWorld(lx, lz);
    boxColliders.push({ cx: wx, cz: wz, hx, hz, yaw });
  };
  const addLocalCircleCollider = (lx: number, lz: number, r: number) => {
    const [wx, wz] = localToWorld(lx, lz);
    circleColliders.push({ x: wx, z: wz, r });
  };

  // Materials
  const wallCreamMat = new THREE.MeshStandardMaterial({ color: 0xfaf3e3, roughness: 0.84 });
  const wallAccentMat = new THREE.MeshStandardMaterial({ color: 0xebd9b7, roughness: 0.86 });
  const stonePlinthMat = new THREE.MeshStandardMaterial({ color: 0xc9c2b6, roughness: 0.82 });
  const teakWoodMat = new THREE.MeshStandardMaterial({ color: 0x6f4326, roughness: 0.72 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4b2b17, roughness: 0.76 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262b30, roughness: 0.48, metalness: 0.55 });
  const roofTex = createVillaRoofTileTexture();
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.74 });
  const woodFloorTex = createWarmWoodFloorTexture();
  const woodFloorMat = new THREE.MeshStandardMaterial({ map: woodFloorTex, roughness: 0.62 });
  const porchTileMat = new THREE.MeshStandardMaterial({ color: 0xe6dbc6, roughness: 0.78 });
  const glassWinMat = new THREE.MeshBasicMaterial({ color: 0x426173 });
  const lanternGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe296 });
  const redSilkMat = new THREE.MeshStandardMaterial({
    color: 0xd93a2b,
    emissive: 0x6b1409,
    emissiveIntensity: 0.45,
    roughness: 0.65
  });
  windowMaterials.push(glassWinMat);
  lampGlassMaterials.push(lanternGlowMat);

  // =========================================================================
  // 1. FOUNDATION PLINTH, WALKABLE LIVING ROOM FLOOR, PORCH & FRONT STEPS
  //    Local +Z faces the lake!
  //    Interior: x in [-4.2, 4.2], z in [-3.4, 2.4]
  //    Front Porch: x in [-4.4, 4.4], z in [2.4, 4.6]
  //    Entry Steps: x in [-1.7, 1.7], z in [4.6, 5.7]
  // =========================================================================
  const floorH = 0.36;

  // Main raised stone foundation + polished wood interior floor
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.8, floorH, 6.2), stonePlinthMat);
  plinth.position.set(0, floorH * 0.5, -0.5);
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);

  const interiorFloor = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.04, 5.6), woodFloorMat);
  interiorFloor.position.set(0, floorH + 0.01, -0.5);
  interiorFloor.receiveShadow = true;
  group.add(interiorFloor);

  // Front covered veranda / porch deck
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(8.8, floorH, 2.2), porchTileMat);
  porchDeck.position.set(0, floorH * 0.5, 3.6);
  porchDeck.receiveShadow = true;
  porchDeck.castShadow = true;
  group.add(porchDeck);

  // 3 wide granite entry steps leading up to the porch (`z = 4.7 .. 5.8`)
  for (let i = 0; i < 3; i++) {
    const sh = floorH * ((3 - i) / 3);
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.4, sh, 0.40), stonePlinthMat);
    step.position.set(0, sh * 0.5, 4.88 + i * 0.38);
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }

  // =========================================================================
  // 2. GROUND FLOOR WALLS (WITH WIDE 2.4m OPEN ENTRANCE SO YOU CAN WALK INSIDE!)
  // =========================================================================
  const gfH = 3.15;
  const wallT = 0.28;

  // Back wall (`z = -3.4`)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.5, gfH, wallT), wallCreamMat);
  backWall.position.set(0, floorH + gfH * 0.5, -3.4);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);
  addLocalBoxCollider(0, -3.4, 4.25, 0.22);

  // Left & Right side walls (`x = +-4.25`) with large panoramic windows
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, gfH, 6.0), wallCreamMat);
    sideWall.position.set(side * 4.25, floorH + gfH * 0.5, -0.5);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    group.add(sideWall);
    addLocalBoxCollider(side * 4.25, -0.5, 0.22, 3.0);

    // Side picture window + teak frame
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.45, 2.1), teakWoodMat);
    winFrame.position.set(side * 4.25, floorH + 1.68, -0.4);
    group.add(winFrame);
    const winPane = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.28, 1.92), glassWinMat);
    winPane.position.set(side * 4.25, floorH + 1.68, -0.4);
    group.add(winPane);
  }

  // Front wall split into Left & Right wings leaving a wide 2.4m walkable central doorway!
  for (const side of [-1, 1]) {
    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(3.05, gfH, wallT), wallCreamMat);
    frontWing.position.set(side * 2.725, floorH + gfH * 0.5, 2.4);
    frontWing.castShadow = true;
    frontWing.receiveShadow = true;
    group.add(frontWing);
    addLocalBoxCollider(side * 2.725, 2.4, 1.52, 0.22);

    // Front living-room window with warm wooden mullions & flower box
    const fWinFrame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.38, 0.34), teakWoodMat);
    fWinFrame.position.set(side * 2.75, floorH + 1.72, 2.4);
    group.add(fWinFrame);
    const fWinPane = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.22, 0.36), glassWinMat);
    fWinPane.position.set(side * 2.75, floorH + 1.72, 2.4);
    group.add(fWinPane);

    // Window flower box
    const fBox = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 0.32), teakWoodMat);
    fBox.position.set(side * 2.75, floorH + 0.92, 2.66);
    group.add(fBox);
    const blossomMat = new THREE.MeshStandardMaterial({
      color: side > 0 ? 0xf25c84 : 0xf7c948,
      roughness: 0.78,
      flatShading: true
    });
    for (let k = -1; k <= 1; k++) {
      const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), blossomMat);
      fl.position.set(side * 2.75 + k * 0.42, floorH + 1.12, 2.68);
      group.add(fl);
    }
  }

  // Grand wooden doorway lintel + double teak doors swung welcomingly open!
  const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.65, wallT + 0.04), wallAccentMat);
  doorHeader.position.set(0, floorH + gfH - 0.325, 2.4);
  group.add(doorHeader);
  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.14, 0.36), darkWoodMat);
  doorFrameTop.position.set(0, floorH + 2.52, 2.4);
  group.add(doorFrameTop);

  for (const side of [-1, 1]) {
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.42, 0.09), teakWoodMat);
    doorLeaf.position.set(side * 1.16, floorH + 1.21, 1.85);
    doorLeaf.rotation.y = side * 1.38; // Swung inward & open!
    doorLeaf.castShadow = true;
    group.add(doorLeaf);
  }

  // =========================================================================
  // 3. COZY FURNISHED LIVING ROOM INTERIOR (WALKABLE!)
  // =========================================================================
  // Woven lakeside area rug
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.025, 2.5),
    new THREE.MeshStandardMaterial({ color: 0xc96a4b, roughness: 0.92 })
  );
  rug.position.set(-0.2, floorH + 0.04, -0.5);
  rug.receiveShadow = true;
  group.add(rug);

  // Cream fabric sofa against the left wall (`x = -2.9`)
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0xf4ead8, roughness: 0.88 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0xd96b43, roughness: 0.85 });
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 2.65), sofaMat);
  sofaBase.position.set(-3.15, floorH + 0.24, -0.5);
  sofaBase.castShadow = true;
  sofaBase.receiveShadow = true;
  group.add(sofaBase);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.82, 2.65), sofaMat);
  sofaBack.position.set(-3.55, floorH + 0.56, -0.5);
  sofaBack.castShadow = true;
  group.add(sofaBack);
  for (const pz of [-1.25, 0.25]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.58, 0.22), sofaMat);
    arm.position.set(-3.15, floorH + 0.36, pz - 0.5 + (pz < 0 ? -0.05 : 1.05));
    group.add(arm);
  }
  for (const pz of [-1.15, -0.5, 0.15]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.38), pillowMat);
    pillow.position.set(-3.32, floorH + 0.62, pz);
    pillow.rotation.z = -0.22;
    group.add(pillow);
  }
  addLocalBoxCollider(-3.2, -0.5, 0.58, 1.38);

  // Low teak coffee table + ceramic teapot & tea cups
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 1.55), teakWoodMat);
  tableTop.position.set(-1.55, floorH + 0.42, -0.5);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  group.add(tableTop);
  for (const [lx, lz] of [[-0.38, -0.65], [0.38, -0.65], [-0.38, 0.65], [0.38, 0.65]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.40, 0.08), darkWoodMat);
    leg.position.set(-1.55 + lx, floorH + 0.20, -0.5 + lz);
    group.add(leg);
  }
  const teapot = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x2c6e63, roughness: 0.35 })
  );
  teapot.position.set(-1.55, floorH + 0.56, -0.5);
  group.add(teapot);
  addLocalBoxCollider(-1.55, -0.5, 0.50, 0.80);

  // TV console, flat-screen TV & framed Ottervplay logo art on back wall (`z = -2.9`)
  const tvStand = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.54, 0.52), darkWoodMat);
  tvStand.position.set(1.3, floorH + 0.27, -2.88);
  tvStand.castShadow = true;
  group.add(tvStand);
  const tvScreen = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 1.02, 0.07),
    new THREE.MeshStandardMaterial({ color: 0x1a232b, roughness: 0.25, metalness: 0.35 })
  );
  tvScreen.position.set(1.3, floorH + 1.25, -3.12);
  group.add(tvScreen);
  addLocalBoxCollider(1.3, -2.88, 1.32, 0.34);

  // Framed Ottervplay personal portrait on the back-left wall!
  const portraitTex = new THREE.TextureLoader().load('/favicon.jpg');
  portraitTex.colorSpace = THREE.SRGBColorSpace;
  const portraitFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.42, 0.08), teakWoodMat);
  portraitFrame.position.set(-1.85, floorH + 1.85, -3.22);
  group.add(portraitFrame);
  const portraitCanvas = new THREE.Mesh(
    new THREE.PlaneGeometry(1.24, 1.24),
    new THREE.MeshBasicMaterial({ map: portraitTex })
  );
  portraitCanvas.position.set(-1.85, floorH + 1.85, -3.17);
  group.add(portraitCanvas);

  // Warm glowing ceiling chandelier + interior PointLight
  const lampCord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6), ironMat);
  lampCord.position.set(0, floorH + gfH - 0.32, -0.5);
  group.add(lampCord);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.32, 12, 1, true), lanternGlowMat);
  lampShade.position.set(0, floorH + gfH - 0.68, -0.5);
  group.add(lampShade);

  const interiorLight = new THREE.PointLight(0xffcb80, 1.8, 14, 1.6);
  interiorLight.position.set(0, floorH + gfH - 0.85, -0.5);
  group.add(interiorLight);
  lampLights.push(interiorLight);

  // =========================================================================
  // 4. FRONT VERANDA COLUMNS, SIGNBOARD, HANGING SILK LANTERNS & PORCH BENCH
  // =========================================================================
  for (const px of [-4.15, -1.65, 1.65, 4.15]) {
    const colBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 0.42), stonePlinthMat);
    colBase.position.set(px, floorH + 0.225, 4.45);
    colBase.castShadow = true;
    group.add(colBase);

    const colShaft = new THREE.Mesh(new THREE.BoxGeometry(0.26, gfH - 0.45, 0.26), wallCreamMat);
    colShaft.position.set(px, floorH + 0.45 + (gfH - 0.45) * 0.5, 4.45);
    colShaft.castShadow = true;
    group.add(colShaft);

    addLocalCircleCollider(px, 4.45, 0.26);
  }

  // Front porch railings on left & right bays (leaving center 3.3m entry wide open!)
  for (const side of [-1, 1]) {
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.09, 0.12), teakWoodMat);
    railTop.position.set(side * 2.9, floorH + 0.88, 4.45);
    group.add(railTop);
    for (let k = -2; k <= 2; k++) {
      const baluster = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.84, 0.06), ironMat);
      baluster.position.set(side * 2.9 + k * 0.46, floorH + 0.44, 4.45);
      group.add(baluster);
    }
    addLocalBoxCollider(side * 2.9, 4.45, 1.18, 0.14);
  }

  // Hanging Vietnamese red silk lanterns flanking the porch entrance
  for (const side of [-1, 1]) {
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), redSilkMat);
    lantern.scale.set(1, 1.22, 1);
    lantern.position.set(side * 1.65, floorH + gfH - 0.52, 4.82);
    group.add(lantern);

    const porchLight = new THREE.PointLight(0xffb454, 1.2, 10, 1.8);
    porchLight.position.set(side * 1.65, floorH + gfH - 0.65, 4.95);
    group.add(porchLight);
    lampLights.push(porchLight);
  }

  // Custom Wooden Villa Nameplate ("NHÀ CỦA TÔI · OTTERVPLAY VILLA")
  const signTex = createVillaSignTexture();
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.85, 0.72, 0.10),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  signBoard.position.set(0, floorH + gfH + 0.12, 4.68);
  group.add(signBoard);

  // =========================================================================
  // 5. SECOND FLOOR, LAKESIDE BALCONY & LAYERED VIETNAMESE TERRACOTTA ROOF
  // =========================================================================
  const f2Y = floorH + gfH;
  const f2H = 2.85;

  // Second floor slab extending over the front porch to form a wide lakeside balcony!
  const f2Slab = new THREE.Mesh(new THREE.BoxGeometry(9.1, 0.28, 8.6), wallAccentMat);
  f2Slab.position.set(0, f2Y + 0.14, 0.65);
  f2Slab.castShadow = true;
  f2Slab.receiveShadow = true;
  group.add(f2Slab);

  // Upper floor main room body
  const f2Body = new THREE.Mesh(new THREE.BoxGeometry(7.8, f2H, 5.4), wallCreamMat);
  f2Body.position.set(0, f2Y + 0.28 + f2H * 0.5, -0.55);
  f2Body.castShadow = true;
  f2Body.receiveShadow = true;
  group.add(f2Body);

  // Decorative wooden sun louvers (`lam gỗ trang trí`) on left & right of upstairs facade
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.10, f2H - 0.35, 0.16), teakWoodMat);
      louver.position.set(side * (2.55 + k * 0.26), f2Y + 0.28 + f2H * 0.5, 2.22);
      group.add(louver);
    }
  }

  // Upstairs lakeside panoramic glass balcony doors
  const balDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.25, 0.18), darkWoodMat);
  balDoorFrame.position.set(0, f2Y + 0.28 + 1.15, 2.18);
  group.add(balDoorFrame);
  const balDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(2.96, 2.04, 0.20), glassWinMat);
  balDoorGlass.position.set(0, f2Y + 0.28 + 1.15, 2.18);
  group.add(balDoorGlass);

  // Upstairs balcony railing (`z = 4.72`)
  const balFrontRail = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.10, 0.12), teakWoodMat);
  balFrontRail.position.set(0, f2Y + 1.18, 4.72);
  group.add(balFrontRail);
  for (let x = -4.2; x <= 4.21; x += 0.6) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.06), ironMat);
    post.position.set(x, f2Y + 0.72, 4.72);
    group.add(post);
  }
  for (const side of [-1, 1]) {
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 2.65), teakWoodMat);
    sideRail.position.set(side * 4.42, f2Y + 1.18, 3.45);
    group.add(sideRail);
  }

  // Grand layered Vietnamese terracotta hip roof (`mái ngói 2 tầng`)
  const roofBaseY = f2Y + 0.28 + f2H;
  const mainRoofH = 2.35;
  const mainRoofGeo = new THREE.ConeGeometry(6.8, mainRoofH, 4);
  mainRoofGeo.rotateY(Math.PI / 4);
  const mainRoof = new THREE.Mesh(mainRoofGeo, roofMat);
  mainRoof.scale.set(1.12, 1.0, 0.94);
  mainRoof.position.set(0, roofBaseY + mainRoofH * 0.5 - 0.12, 0.25);
  mainRoof.castShadow = true;
  mainRoof.receiveShadow = true;
  group.add(mainRoof);

  // Lower veranda overhang roof skirt (`mái hiên ngói`)
  const skirtRoof = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.18, 1.45), roofMat);
  skirtRoof.position.set(0, f2Y + 0.16, 4.85);
  skirtRoof.rotation.x = 0.24;
  skirtRoof.castShadow = true;
  group.add(skirtRoof);

  // =========================================================================
  // 6. PRIVATE FRONT GARDEN COURTYARD, TILED-ROOF GATE & MINI LOTUS POND
  // =========================================================================
  // Front garden fence (`z = 8.4`) with wide 3.0m open tiled-roof gate in center!
  for (const side of [-1, 1]) {
    const fWall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.15, 0.24), wallCreamMat);
    fWall.position.set(side * 3.25, 0.575, 8.4);
    fWall.castShadow = true;
    fWall.receiveShadow = true;
    group.add(fWall);
    addLocalBoxCollider(side * 3.25, 8.4, 1.72, 0.18);

    // Gate pillar + glowing pillar lantern
    const gPillar = new THREE.Mesh(new THREE.BoxGeometry(0.54, 2.55, 0.54), wallAccentMat);
    gPillar.position.set(side * 1.55, 1.275, 8.4);
    gPillar.castShadow = true;
    group.add(gPillar);
    addLocalCircleCollider(side * 1.55, 8.4, 0.32);

    const gLantern = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), lanternGlowMat);
    gLantern.position.set(side * 1.55, 2.72, 8.4);
    group.add(gLantern);
  }

  // Traditional tiled-roof villa gate arch (`cổng mái ngói`)
  const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 0.45), darkWoodMat);
  gateBeam.position.set(0, 2.58, 8.4);
  group.add(gateBeam);
  const gateRoofGeo = new THREE.ConeGeometry(2.65, 0.82, 4);
  gateRoofGeo.rotateY(Math.PI / 4);
  const gateRoof = new THREE.Mesh(gateRoofGeo, roofMat);
  gateRoof.scale.set(1.22, 1.0, 0.55);
  gateRoof.position.set(0, 3.05, 8.4);
  gateRoof.castShadow = true;
  group.add(gateRoof);

  // Garden stepping stones from gate (`z = 8.8`) to front steps (`z = 5.8`)
  for (let i = 0; i < 4; i++) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.08, 12), stonePlinthMat);
    stone.position.set((i % 2 === 0 ? -0.18 : 0.18), 0.04, 6.15 + i * 0.82);
    stone.receiveShadow = true;
    group.add(stone);
  }

  // Right courtyard decorative mini lotus/koi stone basin (`bể sen tiểu cảnh`)
  const basinRim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.16, 8, 20), stonePlinthMat);
  basinRim.rotation.x = Math.PI / 2;
  basinRim.position.set(3.25, 0.22, 6.45);
  basinRim.castShadow = true;
  group.add(basinRim);
  const basinWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.92, 18),
    new THREE.MeshStandardMaterial({ color: 0x2f9db5, roughness: 0.18, metalness: 0.15 })
  );
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.set(3.25, 0.24, 6.45);
  group.add(basinWater);
  addLocalCircleCollider(3.25, 6.45, 1.08);

  // Left courtyard blooming pink frangipani / sakura garden tree
  const treeTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 2.2, 8), darkWoodMat);
  treeTrunk.position.set(-3.35, 1.1, 6.55);
  treeTrunk.castShadow = true;
  group.add(treeTrunk);
  const blossomCanopyMat = new THREE.MeshStandardMaterial({
    color: 0xf48fb1,
    roughness: 0.80,
    flatShading: true
  });
  for (const [bx, by, bz, br] of [
    [0, 2.55, 0, 1.05],
    [-0.65, 2.25, 0.35, 0.78],
    [0.62, 2.35, -0.25, 0.82]
  ]) {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(br, 1), blossomCanopyMat);
    puff.position.set(-3.35 + bx, by, 6.55 + bz);
    puff.castShadow = true;
    group.add(puff);
  }
  addLocalCircleCollider(-3.35, 6.55, 0.38);

  // Exact walkable floor height sampler for the steps, veranda porch, and living room interior!
  const sampleFloorHeight = (
    x: number,
    z: number,
    curY: number
  ): { height: number; surface: 'wood' | 'rock' } | null => {
    const [lx, lz] = worldToLocal(x, z);
    // Front 3 granite steps ramping smoothly from groundY (z = 5.85) to groundY + floorH (z = 4.65)
    if (Math.abs(lx) <= 1.75 && lz >= 4.65 && lz <= 5.95) {
      const t = THREE.MathUtils.clamp((5.95 - lz) / (5.95 - 4.65), 0, 1);
      const stepY = groundY + floorH * t;
      if (curY >= stepY - 0.65) {
        return { height: stepY, surface: 'rock' };
      }
    }
    // Front covered porch & entire living room interior
    if (Math.abs(lx) <= 4.38 && lz >= -3.38 && lz <= 4.68) {
      const deckY = groundY + floorH;
      if (curY >= deckY - 0.65) {
        return { height: deckY, surface: lz > 2.4 ? 'rock' : 'wood' };
      }
    }
    return null;
  };

  // Glowing golden welcome threshold mat right at the front doorway (`z = 2.65`)
  const doorPortalRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.84, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffe08a,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    })
  );
  doorPortalRing.rotation.x = -Math.PI / 2;
  doorPortalRing.position.set(0, floorH + 0.03, 2.55);
  group.add(doorPortalRing);

  const isAtDoorway = (x: number, z: number, curY: number): boolean => {
    const [lx, lz] = worldToLocal(x, z);
    return Math.abs(lx) <= 1.25 && lz >= 1.55 && lz <= 2.75 && curY >= groundY + floorH - 0.35;
  };

  const getOutsideExitSpawn = (): { x: number; y: number; z: number; yaw: number } => {
    const [ex, ez] = localToWorld(0, 3.85);
    return {
      x: ex,
      y: groundY + floorH,
      z: ez,
      yaw
    };
  };

  return {
    group,
    boxColliders,
    circleColliders,
    windowMaterials,
    lampGlassMaterials,
    lampLights,
    sampleFloorHeight,
    isAtDoorway,
    getOutsideExitSpawn,
    worldX,
    worldZ
  };
}
