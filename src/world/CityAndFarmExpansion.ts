import * as THREE from 'three';
import { VillageBoxCollider, VillageCircleCollider } from './VietnameseVillageAndPark';

export interface FarmGatePortal {
  x: number;
  z: number;
  exitX: number;
  exitY: number;
  exitZ: number;
  exitYaw: number;
}

export interface CityAndFarmResult {
  group: THREE.Group;
  boxColliders: VillageBoxCollider[];
  circleColliders: VillageCircleCollider[];
  windowMaterials: THREE.MeshBasicMaterial[];
  farmGatePortal: FarmGatePortal;
  cityGatePortal: FarmGatePortal;
}

function createRoadAsphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3b424c';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle asphalt grain
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp side curb edge lines
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(10, 0, 6, 256);
  ctx.fillRect(240, 0, 6, 256);

  // Dashed yellow/white center road divider
  ctx.fillStyle = '#fde047';
  ctx.fillRect(124, 18, 8, 92);
  ctx.fillRect(124, 146, 8, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFarmDirtRoadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c49d71';
  ctx.fillRect(0, 0, 256, 256);

  // Warm rustic cobbles & wheel tracks
  for (let i = 0; i < 120; i++) {
    const x = (i * 59) % 236 + 10;
    const y = (i * 97) % 246 + 5;
    ctx.fillStyle = i % 3 === 0 ? '#b2885c' : i % 3 === 1 ? '#d4b289' : '#9f774d';
    ctx.beginPath();
    ctx.ellipse(x, y, 10 + (i % 6), 6 + (i % 4), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Soft grassy verge edges
  ctx.fillStyle = 'rgba(104, 146, 72, 0.45)';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createArchSignTexture(title: string, subtitle: string, bgHex: string, borderHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 116, 18);
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = borderHex;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 38px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 48);

  ctx.fillStyle = '#fde68a';
  ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds two grand walkable expansion zones branching directly off the 360-degree White Lakeside Promenade:
 *  1. West Avenue (`ang = 3.10`): Urban Asphalt Boulevard, City Welcome Archway, Bus Stop & Town Shophouses (`THÀNH PHỐ`)
 *  2. North Avenue (`ang = 4.32`): Rustic Country Farm Road, Wooden Archway, Red Barn, Windmill & 6 Lush Crop Plots (`NÔNG TRẠI`)
 */
export function buildCityAndFarmExpansion(
  getGroundY: (x: number, z: number) => number,
  getShorePoint: (ang: number, extraOut: number) => [number, number]
): CityAndFarmResult {
  const group = new THREE.Group();
  group.name = 'CityAndFarmExpansion';

  const boxColliders: VillageBoxCollider[] = [];
  const circleColliders: VillageCircleCollider[] = [];
  const windowMaterials: THREE.MeshBasicMaterial[] = [];
  let farmGatePortal: FarmGatePortal = { x: 0, z: 0, exitX: 0, exitY: 1.15, exitZ: 0, exitYaw: 0 };
  let cityGatePortal: FarmGatePortal = { x: 0, z: 0, exitX: 0, exitY: 1.15, exitZ: 0, exitYaw: 0 };

  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.82 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.45, metalness: 0.55 });
  const woodPostMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2d, roughness: 0.82 });
  const woodLightMat = new THREE.MeshStandardMaterial({ color: 0xb68250, roughness: 0.78 });
  const whiteTrimMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f2, roughness: 0.6 });
  const barnRedMat = new THREE.MeshStandardMaterial({ color: 0xb8382c, roughness: 0.68 });
  const roofDarkMat = new THREE.MeshStandardMaterial({ color: 0x434d59, roughness: 0.72 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x5d402a, roughness: 0.94 });
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xdcb45a, roughness: 0.88 });
  const sharedWinMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  windowMaterials.push(sharedWinMat);

  /**
   * Computes the EXACT 90-degree outward normal yaw perpendicular to the white lakeside promenade at `ang`
   * so every T-junction ("ngã ba") meets the lakeside promenade at a crisp, symmetrical 90-degree right angle!
   */
  const getPerpendicularOutwardYaw = (ang: number, cx: number, cz: number): number => {
    const [pPrevX, pPrevZ] = getShorePoint(ang - 0.08, 6.4);
    const [pNextX, pNextZ] = getShorePoint(ang + 0.08, 6.4);
    const tanX = pNextX - pPrevX;
    const tanZ = pNextZ - pPrevZ;
    let outX = tanZ;
    let outZ = -tanX;
    if (outX * cx + outZ * cz < 0) {
      outX = -outX;
      outZ = -outZ;
    }
    return Math.atan2(outX, outZ);
  };

  /**
   * Builds a pair of smooth concave quarter-circle T-junction corner fillets (`bo góc ngã ba`)
   * flaring seamlessly from a branch road's sides (`+-halfRoadW`) out along the main promenade curb (`zBase`).
   */
  const createTJunctionCornerFillets = (
    halfRoadW: number,
    flareRadius: number,
    zBase: number,
    mat: THREE.Material
  ): THREE.Group => {
    const g = new THREE.Group();
    for (const side of [-1, 1] as const) {
      const shape = new THREE.Shape();
      const xInner = side * halfRoadW;
      const xOuter = side * (halfRoadW + flareRadius);
      shape.moveTo(xInner, zBase);
      shape.lineTo(xOuter, zBase);
      const segs = 12;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * (Math.PI * 0.5);
        const cx = xOuter - side * Math.sin(a) * flareRadius;
        const cz = zBase + flareRadius - Math.cos(a) * flareRadius;
        shape.lineTo(cx, cz);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
      geo.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 0.012;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    return g;
  };

  // =========================================================================
  // 1. LỐI ĐI RA THÀNH PHỐ — WEST URBAN BOULEVARD & CITY GATEWAY (ang = 3.10 rad)
  // =========================================================================
  {
    const cityAng = 3.10;
    const [startX, startZ] = getShorePoint(cityAng, 6.4);
    const roadLen = 52.0;
    const roadYaw = getPerpendicularOutwardYaw(cityAng, startX, startZ);
    const roadY = getGroundY(startX, startZ) + 0.056;

    const cityGroup = new THREE.Group();
    cityGroup.position.set(startX, roadY, startZ);
    cityGroup.rotation.y = roadYaw;
    group.add(cityGroup);

    const toWorld = (lx: number, lz: number): [number, number] => {
      const cos = Math.cos(roadYaw);
      const sin = Math.sin(roadYaw);
      return [startX + lx * cos + lz * sin, startZ - lx * sin + lz * cos];
    };

    // Main urban asphalt avenue (width 5.2m) meeting the white promenade at an EXACT 90-degree T-junction!
    const asphaltTex = createRoadAsphaltTexture();
    asphaltTex.repeat.set(1, Math.max(4, Math.round(roadLen / 4.2)));
    const asphaltMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.85 });
    const roadMesh = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, roadLen - 1.45), asphaltMat);
    roadMesh.position.set(0, -0.055, 1.45 + (roadLen - 1.45) * 0.5);
    roadMesh.receiveShadow = true;
    cityGroup.add(roadMesh);

    // Smooth curved T-junction corner fillets (sidewalks flaring symmetrically into the white promenade outer edge!)
    cityGroup.add(createTJunctionCornerFillets(4.1, 1.65, 1.42, sidewalkMat));

    // Crisp white zebra crosswalk stripes right at the T-junction entrance (`lz = 2.45m`)
    for (let sx = -2.0; sx <= 2.01; sx += 0.8) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 1.25), whiteTrimMat);
      stripe.position.set(sx, 0.018, 2.45);
      cityGroup.add(stripe);
    }

    // Twin urban corner bollards flanking the T-junction entrance
    const bollardYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    for (const bx of [-3.65, 3.65]) {
      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.72, 10), darkMetalMat);
      bol.position.set(bx, 0.36, 2.15);
      bol.castShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.14, 10), bollardYellowMat);
      cap.position.set(bx, 0.62, 2.15);
      cityGroup.add(bol, cap);
    }

    [-3.35, 3.35].forEach((sx) => {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, roadLen - 1.42), sidewalkMat);
      sw.position.set(sx, -0.052, 1.42 + (roadLen - 1.42) * 0.5);
      sw.receiveShadow = true;
      cityGroup.add(sw);
    });

    // Grand City Welcome Archway Gate at lz = 6.8m
    const archZ = 6.8;
    [-3.35, 3.35].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 4.6, 0.52), whiteTrimMat);
      pillar.position.set(px, 2.3, archZ);
      pillar.castShadow = true;
      cityGroup.add(pillar);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.55, 0.72), darkMetalMat);
      base.position.set(px, 0.28, archZ);
      cityGroup.add(base);
      const [wx, wz] = toWorld(px, archZ);
      circleColliders.push({ x: wx, z: wz, r: 0.48 });
    });
    const archBeam = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.45, 0.62), darkMetalMat);
    archBeam.position.set(0, 4.55, archZ);
    archBeam.castShadow = true;
    cityGroup.add(archBeam);

    const citySignTex = createArchSignTexture('🏙️ LỐI RA THÀNH PHỐ', 'SANCTUARY CITY BOULEVARD', '#1e293b', '#38bdf8');
    const citySignMat = new THREE.MeshBasicMaterial({ map: citySignTex });
    const signFront = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.38), citySignMat);
    signFront.position.set(0, 4.55, archZ - 0.34);
    signFront.rotation.y = Math.PI;
    const signBack = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.38), citySignMat);
    signBack.position.set(0, 4.55, archZ + 0.34);
    cityGroup.add(signFront, signBack);

    // Glowing sky-blue portal threshold ring right under the City Archway Gate!
    const cityPortalRing = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.38, 28),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    cityPortalRing.rotation.x = -Math.PI / 2;
    cityPortalRing.position.set(0, 0.04, archZ);
    cityGroup.add(cityPortalRing);

    const [cGateWx, cGateWz] = toWorld(0, archZ);
    const [cExitWx, cExitWz] = toWorld(0, archZ - 3.2);
    cityGatePortal = {
      x: cGateWx,
      z: cGateWz,
      exitX: cExitWx,
      exitY: getGroundY(cExitWx, cExitWz) + 0.06,
      exitZ: cExitWz,
      exitYaw: roadYaw + Math.PI
    };

    // Streetlamps lining both sidewalks along the entire 52m City Boulevard
    for (const lz of [11.5, 18.0, 24.5, 31.0, 37.5, 44.0, 50.0]) {
      for (const sx of [-3.6, 3.6]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.8, 8), darkMetalMat);
        pole.position.set(sx, 1.9, lz);
        pole.castShadow = true;
        cityGroup.add(pole);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.08), darkMetalMat);
        arm.position.set(sx + (sx < 0 ? 0.34 : -0.34), 3.72, lz);
        cityGroup.add(arm);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), sharedWinMat);
        bulb.position.set(sx + (sx < 0 ? 0.68 : -0.68), 3.62, lz);
        cityGroup.add(bulb);
      }
    }

    // Cute City Bus Stop Shelter on the right sidewalk (`lz = 11.2m`)
    const busStop = new THREE.Group();
    busStop.position.set(4.5, 0, 11.2);
    const bsRoof = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 3.2), darkMetalMat);
    bsRoof.position.set(0, 2.45, 0);
    bsRoof.castShadow = true;
    const bsBack = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.35, 3.0), whiteTrimMat);
    bsBack.position.set(0.7, 1.2, 0);
    const bsBench = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 2.2), woodLightMat);
    bsBench.position.set(0.25, 0.52, 0);
    busStop.add(bsRoof, bsBack, bsBench);
    cityGroup.add(busStop);
    {
      const [bx, bz] = toWorld(4.6, 11.2);
      boxColliders.push({ cx: bx, cz: bz, hx: 0.9, hz: 1.65, yaw: roadYaw });
    }

    // 8 Colorful Vietnamese Town Shophouses & Cafés lining both sides of the extended City Boulevard!
    const shophouses: { lx: number; lz: number; w: number; d: number; h: number; wallHex: number; awningHex: number }[] = [
      { lx: -7.0, lz: 15.8, w: 5.0, d: 5.2, h: 6.2, wallHex: 0xf5e6c8, awningHex: 0xd94f3d },
      { lx: -7.0, lz: 22.8, w: 5.2, d: 5.6, h: 7.4, wallHex: 0xd6e6f2, awningHex: 0x2563eb },
      { lx: -7.0, lz: 30.2, w: 5.2, d: 5.4, h: 8.2, wallHex: 0xfce7f3, awningHex: 0xdb2777 },
      { lx: -7.0, lz: 37.6, w: 5.0, d: 5.4, h: 6.6, wallHex: 0xe0f2fe, awningHex: 0x0284c7 },
      { lx: -7.0, lz: 45.0, w: 5.2, d: 5.6, h: 7.8, wallHex: 0xfef3c7, awningHex: 0xd97706 },
      { lx: 7.0, lz: 17.5, w: 5.0, d: 5.4, h: 6.8, wallHex: 0xf7d8c4, awningHex: 0x16a34a },
      { lx: 7.0, lz: 24.5, w: 5.2, d: 5.4, h: 5.8, wallHex: 0xe7f0d8, awningHex: 0xea580c },
      { lx: 7.0, lz: 32.0, w: 5.2, d: 5.6, h: 7.6, wallHex: 0xede9fe, awningHex: 0x7c3aed },
      { lx: 7.0, lz: 39.4, w: 5.0, d: 5.4, h: 6.4, wallHex: 0xdcfce7, awningHex: 0x059669 },
      { lx: 7.0, lz: 46.8, w: 5.2, d: 5.4, h: 8.4, wallHex: 0xf5e6c8, awningHex: 0xb91c1c }
    ];
    for (const sh of shophouses) {
      const b = new THREE.Group();
      b.position.set(sh.lx, 0, sh.lz);
      const faceRoadSign = sh.lx < 0 ? 1 : -1;

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(sh.w, sh.h, sh.d),
        new THREE.MeshStandardMaterial({ color: sh.wallHex, roughness: 0.72 })
      );
      body.position.y = sh.h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      b.add(body);

      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(sh.w + 0.35, 0.35, sh.d + 0.35), roofDarkMat);
      roofCap.position.y = sh.h + 0.16;
      b.add(roofCap);

      // Café striped awning facing the road
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.16, sh.d * 0.76),
        new THREE.MeshStandardMaterial({ color: sh.awningHex, roughness: 0.55 })
      );
      awning.position.set(faceRoadSign * (sh.w * 0.5 + 0.45), 2.55, 0);
      awning.rotation.z = faceRoadSign * -0.25;
      awning.castShadow = true;
      b.add(awning);

      // Glowing shopfront & upper floor windows
      const shopWin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, sh.d * 0.58), sharedWinMat);
      shopWin.position.set(faceRoadSign * (sh.w * 0.5 + 0.02), 1.35, 0);
      b.add(shopWin);

      for (const wz of [-1.2, 1.2]) {
        const upWin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 1.05), sharedWinMat);
        upWin.position.set(faceRoadSign * (sh.w * 0.5 + 0.02), 4.25, wz);
        b.add(upWin);
      }

      cityGroup.add(b);
      const [wx, wz] = toWorld(sh.lx, sh.lz);
      boxColliders.push({ cx: wx, cz: wz, hx: sh.w * 0.52, hz: sh.d * 0.52, yaw: roadYaw });
    }
  }

  // =========================================================================
  // 2. LỐI ĐI RA NÔNG TRẠI — NORTH COUNTRY ROAD, RED BARN, WINDMILL & CROPS (ang = 4.32 rad)
  // =========================================================================
  {
    const farmAng = 4.32;
    const [startX, startZ] = getShorePoint(farmAng, 6.4);
    const roadLen = 52.0;
    const roadYaw = getPerpendicularOutwardYaw(farmAng, startX, startZ);
    const roadY = getGroundY(startX, startZ) + 0.056;

    const farmGroup = new THREE.Group();
    farmGroup.position.set(startX, roadY, startZ);
    farmGroup.rotation.y = roadYaw;
    group.add(farmGroup);

    const toWorld = (lx: number, lz: number): [number, number] => {
      const cos = Math.cos(roadYaw);
      const sin = Math.sin(roadYaw);
      return [startX + lx * cos + lz * sin, startZ - lx * sin + lz * cos];
    };

    // Rustic country farm lane meeting the white promenade at an EXACT 90-degree T-junction!
    const dirtTex = createFarmDirtRoadTexture();
    dirtTex.repeat.set(1, Math.max(4, Math.round(roadLen / 3.8)));
    const dirtMat = new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.92 });
    const laneMesh = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, roadLen - 1.45), dirtMat);
    laneMesh.position.set(0, -0.055, 1.45 + (roadLen - 1.45) * 0.5);
    laneMesh.receiveShadow = true;
    farmGroup.add(laneMesh);

    // Smooth curved T-junction corner fillets flaring symmetrically from the farm road into the white promenade outer edge!
    const farmFilletMat = new THREE.MeshStandardMaterial({ color: 0xc49d71, roughness: 0.92 });
    farmGroup.add(createTJunctionCornerFillets(1.9, 1.45, 1.42, farmFilletMat));

    // Twin rustic corner wooden lantern posts flanking the curved Farm T-junction
    for (const bx of [-2.55, 2.55]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.45, 8), woodPostMat);
      post.position.set(bx, 0.72, 2.25);
      post.castShadow = true;
      const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), sharedWinMat);
      lantern.position.set(bx, 1.56, 2.25);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.2, 4), roofDarkMat);
      cap.rotation.y = Math.PI * 0.25;
      cap.position.set(bx, 1.80, 2.25);
      farmGroup.add(post, lantern, cap);
    }

    // Wooden split-rail farm fences along both sides of the extended 52m country lane
    for (const sx of [-2.45, 2.45]) {
      for (let fz = 3.5; fz <= 49.5; fz += 2.8) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.05, 0.16), woodPostMat);
        post.position.set(sx, 0.52, fz);
        post.castShadow = true;
        farmGroup.add(post);
      }
      for (const ry of [0.38, 0.78]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 46.2), woodLightMat);
        rail.position.set(sx, ry, 26.6);
        farmGroup.add(rail);
      }
    }

    // Wooden Farm Archway Gate (`🌾 NÔNG TRẠI XANH`) at lz = 6.5m
    const gateZ = 6.5;
    [-2.45, 2.45].forEach((px) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.1, 8), woodPostMat);
      p.position.set(px, 2.05, gateZ);
      p.castShadow = true;
      farmGroup.add(p);
      const [wx, wz] = toWorld(px, gateZ);
      circleColliders.push({ x: wx, z: wz, r: 0.35 });
    });
    const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.34, 0.36), woodPostMat);
    gateBeam.position.set(0, 4.05, gateZ);
    gateBeam.castShadow = true;
    farmGroup.add(gateBeam);

    const farmSignTex = createArchSignTexture('🌾 NÔNG TRẠI XANH', 'SANCTUARY FARM & CROPS', '#3f6212', '#fde047');
    const farmSignMat = new THREE.MeshBasicMaterial({ map: farmSignTex });
    const fSignFront = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.2), farmSignMat);
    fSignFront.position.set(0, 4.05, gateZ - 0.21);
    fSignFront.rotation.y = Math.PI;
    const fSignBack = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.2), farmSignMat);
    fSignBack.position.set(0, 4.05, gateZ + 0.21);
    farmGroup.add(fSignFront, fSignBack);

    // Glowing emerald-gold portal threshold ring right under the Farm Archway Gate!
    const farmPortalRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.12, 26),
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    farmPortalRing.rotation.x = -Math.PI / 2;
    farmPortalRing.position.set(0, 0.04, gateZ);
    farmGroup.add(farmPortalRing);

    const [gateWx, gateWz] = toWorld(0, gateZ);
    const [exitWx, exitWz] = toWorld(0, gateZ - 3.0);
    farmGatePortal = {
      x: gateWx,
      z: gateWz,
      exitX: exitWx,
      exitY: getGroundY(exitWx, exitWz) + 0.06,
      exitZ: exitWz,
      exitYaw: roadYaw + Math.PI // Facing back toward the white lakeside promenade!
    };

    // Classic Red Wooden Farm Barn (`Nhà Kho Nông Trại`) on the left (`lx = -7.2, lz = 18.8`)
    {
      const barn = new THREE.Group();
      barn.position.set(-7.2, 0, 18.8);
      barn.rotation.y = Math.PI * 0.5;
      const barnBody = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.8, 5.2), barnRedMat);
      barnBody.position.y = 1.9;
      barnBody.castShadow = true;
      barnBody.receiveShadow = true;
      barn.add(barnBody);

      const barnRoof = new THREE.Mesh(new THREE.ConeGeometry(4.65, 2.4, 4), roofDarkMat);
      barnRoof.rotation.y = Math.PI * 0.25;
      barnRoof.position.y = 5.0;
      barnRoof.castShadow = true;
      barn.add(barnRoof);

      // Iconic white X-framed barn doors
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.5, 0.14), whiteTrimMat);
      doorFrame.position.set(0, 1.25, 2.62);
      const doorInner = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.25, 0.16), barnRedMat);
      doorInner.position.set(0, 1.22, 2.63);
      const xBar1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.18), whiteTrimMat);
      xBar1.position.set(0, 1.25, 2.64);
      xBar1.rotation.z = 0.78;
      const xBar2 = xBar1.clone();
      xBar2.rotation.z = -0.78;
      barn.add(doorFrame, doorInner, xBar1, xBar2);

      const loftWin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.14), sharedWinMat);
      loftWin.position.set(0, 3.1, 2.62);
      barn.add(loftWin);

      farmGroup.add(barn);
      const [bx, bz] = toWorld(-7.2, 18.8);
      boxColliders.push({ cx: bx, cz: bz, hx: 2.8, hz: 3.3, yaw: roadYaw });
    }

    // Tall Wooden Windmill (`Cối Xay Gió`) on the right (`lx = 7.4, lz = 21.5`)
    {
      const mill = new THREE.Group();
      mill.position.set(7.4, 0, 21.5);
      mill.rotation.y = -0.55;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.85, 6.2, 8), whiteTrimMat);
      tower.position.y = 3.1;
      tower.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.5, 8), barnRedMat);
      cap.position.y = 6.95;
      cap.castShadow = true;
      mill.add(tower, cap);

      const hub = new THREE.Group();
      hub.position.set(0, 5.5, 1.25);
      hub.rotation.z = 0.35;
      const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.4, 8), woodPostMat);
      hubCap.rotation.x = Math.PI / 2;
      hub.add(hubCap);
      for (let i = 0; i < 4; i++) {
        const sailArm = new THREE.Group();
        sailArm.rotation.z = (i / 4) * Math.PI * 2;
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.2, 0.10), woodPostMat);
        spar.position.y = 1.6;
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.4, 0.04), hayMat);
        cloth.position.set(0.32, 1.85, 0.03);
        sailArm.add(spar, cloth);
        hub.add(sailArm);
      }
      mill.add(hub);
      farmGroup.add(mill);
      const [mx, mz] = toWorld(7.4, 21.5);
      circleColliders.push({ x: mx, z: mz, r: 2.0 });
    }

    // 14 Raised Lush Crop Plots cleanly spaced off BOTH sides of the extended 52m farm lane (ZERO overlap with road!)
    const pumpkinMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 });
    const cabbageMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.72 });
    const wheatMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.78 });
    const stemGreenMat = new THREE.MeshStandardMaterial({ color: 0x2f6d31, roughness: 0.8 });

    const plotCoords: { lx: number; lz: number; kind: 'pumpkin' | 'cabbage' | 'wheat' }[] = [
      // Right side fields
      { lx: 5.8, lz: 12.6, kind: 'pumpkin' },
      { lx: 5.8, lz: 16.4, kind: 'cabbage' },
      { lx: 9.8, lz: 14.5, kind: 'wheat' },
      { lx: 5.8, lz: 28.5, kind: 'wheat' },
      { lx: 9.8, lz: 28.5, kind: 'pumpkin' },
      { lx: 5.8, lz: 33.0, kind: 'cabbage' },
      { lx: 9.8, lz: 33.0, kind: 'wheat' },
      { lx: 5.8, lz: 39.5, kind: 'pumpkin' },
      { lx: 9.8, lz: 39.5, kind: 'cabbage' },
      // Left side fields
      { lx: -5.8, lz: 12.6, kind: 'wheat' },
      { lx: -9.8, lz: 12.6, kind: 'pumpkin' },
      { lx: -5.8, lz: 26.8, kind: 'cabbage' },
      { lx: -9.8, lz: 26.8, kind: 'wheat' },
      { lx: -5.8, lz: 33.0, kind: 'pumpkin' },
      { lx: -9.8, lz: 33.0, kind: 'cabbage' },
      { lx: -5.8, lz: 39.5, kind: 'wheat' }
    ];

    for (const p of plotCoords) {
      const bed = new THREE.Group();
      bed.position.set(p.lx, 0, p.lz);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.34, 2.4), woodPostMat);
      frame.position.y = 0.17;
      frame.receiveShadow = true;
      const soil = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.36, 2.1), soilMat);
      soil.position.y = 0.18;
      bed.add(frame, soil);

      for (let gx = -1; gx <= 1; gx++) {
        for (let gz = -1; gz <= 1; gz += 2) {
          const cx = gx * 0.85;
          const cz = gz * 0.52;
          if (p.kind === 'pumpkin') {
            const pk = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), pumpkinMat);
            pk.scale.set(1.15, 0.78, 1.15);
            pk.position.set(cx, 0.50, cz);
            pk.castShadow = true;
            const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.14, 6), stemGreenMat);
            stem.position.set(cx, 0.72, cz);
            bed.add(pk, stem);
          } else if (p.kind === 'cabbage') {
            const cb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), cabbageMat);
            cb.position.set(cx, 0.48, cz);
            cb.castShadow = true;
            bed.add(cb);
          } else {
            const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.85, 7), wheatMat);
            stalk.position.set(cx, 0.75, cz);
            stalk.castShadow = true;
            bed.add(stalk);
          }
        }
      }
      farmGroup.add(bed);
    }

    // Golden Hay Bales beside the barn
    for (const [hx, hz, hy] of [
      [-3.4, 17.5, 0.48],
      [-3.4, 19.1, 0.48],
      [-3.4, 18.3, 1.32]
    ]) {
      const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.15, 12), hayMat);
      bale.rotation.z = Math.PI / 2;
      bale.position.set(hx, hy, hz);
      bale.castShadow = true;
      farmGroup.add(bale);
    }
  }

  return { group, boxColliders, circleColliders, windowMaterials, farmGatePortal, cityGatePortal };
}
