import * as THREE from 'three';

interface FarmhouseBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Warm wide-plank rustic honey-pine farmhouse floorboards texture.
 */
function createFarmhousePlankTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b98350';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  const palette = ['#c38d58', '#b57e4a', '#cb9662', '#ad7745', '#bf8854'];

  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const offset = (row % 2) * 180 + (row % 3) * 44;
    for (let seg = -1; seg < 3; seg++) {
      const x = seg * 256 + (offset % 256);
      const col = palette[(row * 3 + seg + 5) % palette.length];
      ctx.fillStyle = col;
      ctx.fillRect(x, y + 1, 254, plankH - 2);

      // Subtle organic wood grain streaks
      ctx.strokeStyle = 'rgba(84, 48, 22, 0.16)';
      ctx.lineWidth = 1.4;
      for (let g = 8; g < plankH - 4; g += 9) {
        ctx.beginPath();
        ctx.moveTo(x + 2, y + g);
        ctx.bezierCurveTo(
          x + 85,
          y + g + Math.sin(row + g) * 2.5,
          x + 170,
          y + g - Math.cos(row + g) * 2.5,
          x + 252,
          y + g
        );
        ctx.stroke();
      }

      // Plank seams & small iron nail dots
      ctx.fillStyle = 'rgba(62, 34, 14, 0.42)';
      ctx.fillRect(x, y, 256, 2);
      ctx.fillRect(x, y, 2, plankH);
      ctx.fillStyle = 'rgba(48, 28, 16, 0.45)';
      ctx.beginPath();
      ctx.arc(x + 10, y + 14, 2.1, 0, Math.PI * 2);
      ctx.arc(x + 10, y + plankH - 14, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.repeat.set(2.6, 2.2);
  return tex;
}

/**
 * Rustic red-clay chimney brickwork texture for the farmhouse fireplace.
 */
function createFarmBrickTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d9cfc0'; // warm lime mortar
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  const brickCols = ['#b5533c', '#a84934', '#c15e45', '#9f4430', '#ba5840'];

  for (let r = 0; r < rows; r++) {
    const ox = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + ox;
      const y = r * rh;
      ctx.fillStyle = brickCols[Math.abs(r * 5 + col * 3) % brickCols.length];
      ctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.6, 2.4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Woven braided oval country rug texture in warm terracotta, cream, sage & harvest gold.
 */
function createBraidedCountryRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 384);

  const bands: [number, number, string][] = [
    [248, 184, '#9a4a35'],
    [226, 166, '#efe3cc'],
    [204, 148, '#5f8756'],
    [182, 130, '#e0a94c'],
    [156, 110, '#f4ebd9'],
    [126, 88, '#c26242'],
    [94, 64, '#6e9462'],
    [60, 40, '#f0e2c8']
  ];

  for (const [rx, ry, col] of bands) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(256, 192, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(65, 38, 22, 0.22)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Patchwork rustic farmhouse quilt texture (terracotta, cream, sage & harvest gold squares).
 */
function createFarmQuiltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const colors = ['#d9744f', '#f6ecd9', '#6d9b66', '#e6b85c'];
  const n = 4;
  const sz = 256 / n;

  for (let gx = 0; gx < n; gx++) {
    for (let gy = 0; gy < n; gy++) {
      ctx.fillStyle = colors[(gx + gy * 2) % colors.length];
      ctx.fillRect(gx * sz, gy * sz, sz, sz);
      ctx.strokeStyle = 'rgba(92, 54, 30, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx * sz + 2, gy * sz + 2, sz - 4, sz - 4);
      // Small stitched star center
      ctx.fillStyle = 'rgba(255, 250, 240, 0.45)';
      ctx.beginPath();
      ctx.arc(gx * sz + sz * 0.5, gy * sz + sz * 0.5, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sunny farm pasture window view (blue sky, fluffy clouds, rolling green meadow & orchard).
 */
function createFarmWindowViewTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, 165);
  sky.addColorStop(0, '#6dc2ef');
  sky.addColorStop(0.65, '#bfe9fb');
  sky.addColorStop(1, '#ecf9fe');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 256);

  // Fluffy clouds
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.arc(62, 54, 22, 0, Math.PI * 2);
  ctx.arc(88, 48, 28, 0, Math.PI * 2);
  ctx.arc(116, 56, 20, 0, Math.PI * 2);
  ctx.fill();

  // Rolling sunlit hills & meadow
  ctx.fillStyle = '#74be56';
  ctx.beginPath();
  ctx.moveTo(0, 172);
  ctx.quadraticCurveTo(90, 128, 175, 162);
  ctx.quadraticCurveTo(220, 178, 256, 154);
  ctx.lineTo(256, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#53a142';
  ctx.beginPath();
  ctx.moveTo(0, 204);
  ctx.quadraticCurveTo(128, 174, 256, 206);
  ctx.lineTo(256, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Framed pastoral watercolor artwork hung above the fireplace mantle.
 */
function createFarmPaintingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 176;
  const ctx = c.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, 110);
  sky.addColorStop(0, '#f9cc82');
  sky.addColorStop(1, '#fef0c7');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 176);

  // Golden sun
  ctx.fillStyle = '#fff5d1';
  ctx.beginPath();
  ctx.arc(198, 48, 22, 0, Math.PI * 2);
  ctx.fill();

  // Meadow hills
  ctx.fillStyle = '#6da94e';
  ctx.beginPath();
  ctx.moveTo(0, 122);
  ctx.quadraticCurveTo(105, 86, 256, 118);
  ctx.lineTo(256, 176);
  ctx.lineTo(0, 176);
  ctx.closePath();
  ctx.fill();

  // Little red farmhouse barn silhouette
  ctx.fillStyle = '#b93f32';
  ctx.fillRect(58, 92, 42, 34);
  ctx.fillStyle = '#583424';
  ctx.beginPath();
  ctx.moveTo(52, 94);
  ctx.lineTo(79, 72);
  ctx.lineTo(106, 94);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Cozy wooden exit doormat texture inside the Windmill Farmhouse.
 */
function createFarmExitMatTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 224;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b68049';
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 212, 26);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#633c1e';
  ctx.stroke();

  ctx.fillStyle = '#fff7e6';
  ctx.font = '800 38px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🚪 RA SÂN NÔNG TRẠI', 256, 94);

  ctx.fillStyle = '#fde68a';
  ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Đi lên thảm hoặc nhấn E', 256, 148);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Warm, storybook Countryside Windmill Farmhouse Interior (`farm-interior`).
 * Features honey-pine floorboards, exposed oak beams, animated brick fireplace,
 * farmhouse kitchen with jam jars & simmering copper pot, harvest dining table,
 * patchwork-quilt bedroom nook, fireside sofa, and glowing doorway exit mat!
 */
export class FarmhouseInteriorScene {
  public readonly group = new THREE.Group();
  public readonly halfW = 6.0;
  public readonly halfD = 5.0;

  private readonly colliders: FarmhouseBoxCollider[] = [];
  private readonly lights: THREE.Light[] = [];
  private fireFlames: THREE.Mesh[] = [];
  private fireLight!: THREE.PointLight;
  private exitRingMesh!: THREE.Mesh;
  private exitRingMat!: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.group.name = 'FarmhouseInteriorScene';
    this.group.visible = false;
    this.buildInterior();
    scene.add(this.group);
  }

  public setActive(active: boolean): void {
    this.group.visible = active;
    for (const l of this.lights) {
      l.visible = active;
    }
  }

  public update(elapsed: number): void {
    if (!this.group.visible) return;

    // Gentle pulsing exit doorway ring
    const pulse = 0.52 + 0.34 * Math.sin(elapsed * 3.2);
    this.exitRingMat.opacity = pulse;
    const sc = 1.0 + Math.sin(elapsed * 3.2) * 0.035;
    this.exitRingMesh.scale.set(sc, sc, 1);

    // Warm animated dancing hearth flames & gentle fireplace glow flicker!
    for (let i = 0; i < this.fireFlames.length; i++) {
      const fl = this.fireFlames[i];
      const f = Math.sin(elapsed * (8.5 + i * 2.3) + i * 1.7);
      fl.scale.set(1 + f * 0.14, 1 + Math.abs(f) * 0.34, 1 - f * 0.12);
      fl.rotation.z = Math.sin(elapsed * 6.0 + i) * 0.14;
    }
    if (this.fireLight) {
      this.fireLight.intensity = 1.15 + Math.sin(elapsed * 9.2) * 0.14 + Math.cos(elapsed * 14.5) * 0.08;
    }
  }

  public isAtExitDoor(x: number, z: number): boolean {
    return Math.abs(x) < 1.35 && z > 4.15;
  }

  public resolveMovement(nextX: number, nextZ: number): { x: number; z: number } {
    const r = 0.34;
    let rx = THREE.MathUtils.clamp(nextX, -this.halfW + r, this.halfW - r);
    let rz = THREE.MathUtils.clamp(nextZ, -this.halfD + r, this.halfD - r);

    for (let pass = 0; pass < 2; pass++) {
      for (const b of this.colliders) {
        const minX = b.minX - r;
        const maxX = b.maxX + r;
        const minZ = b.minZ - r;
        const maxZ = b.maxZ + r;
        if (rx > minX && rx < maxX && rz > minZ && rz < maxZ) {
          const dL = rx - minX;
          const dR = maxX - rx;
          const dB = rz - minZ;
          const dF = maxZ - rz;
          const m = Math.min(dL, dR, dB, dF);
          if (m === dL) rx = minX;
          else if (m === dR) rx = maxX;
          else if (m === dB) rz = minZ;
          else rz = maxZ;
        }
      }
    }
    return { x: rx, z: rz };
  }

  private addBoxCollider(cx: number, cz: number, w: number, d: number): void {
    this.colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5
    });
  }

  private buildInterior(): void {
    const plankTex = createFarmhousePlankTexture();
    const brickTex = createFarmBrickTexture();
    const rugTex = createBraidedCountryRugTexture();
    const quiltTex = createFarmQuiltTexture();
    const winViewTex = createFarmWindowViewTexture();
    const paintTex = createFarmPaintingTexture();

    const floorMat = new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.52, metalness: 0.02 });
    const stuccoMat = new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.86 });
    const wainscotMat = new THREE.MeshStandardMaterial({ color: 0xcfa474, roughness: 0.72 });
    const oakBeamMat = new THREE.MeshStandardMaterial({ color: 0x6f4627, roughness: 0.68 });
    const honeyWoodMat = new THREE.MeshStandardMaterial({ color: 0xb77d48, roughness: 0.58 });
    const sageCabinetMat = new THREE.MeshStandardMaterial({ color: 0x6b936d, roughness: 0.62 });
    const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.85 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9fa6ab, roughness: 0.88 });
    const creamLinenMat = new THREE.MeshStandardMaterial({ color: 0xfaf3e6, roughness: 0.85 });
    const terracottaMat = new THREE.MeshStandardMaterial({ color: 0xc95f3f, roughness: 0.72 });
    const quiltMat = new THREE.MeshStandardMaterial({ map: quiltTex, roughness: 0.82 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97b42, roughness: 0.30, metalness: 0.78 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x292d33, roughness: 0.45, metalness: 0.65 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xe3b95d, roughness: 0.28, metalness: 0.82 });
    const warmLampMat = new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: 0xffb84d,
      emissiveIntensity: 0.9,
      roughness: 0.25
    });

    const W = this.halfW * 2; // 12.0m
    const D = this.halfD * 2; // 10.0m
    const H = 4.25;

    // =========================================================================
    // 1. FLOOR, WALLS, WAINSCOTING, EXPOSED BEAMS & SUNLIT FARM WINDOWS
    // =========================================================================
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.24, D + 0.4), floorMat);
    floor.position.y = -0.12;
    floor.receiveShadow = true;
    this.group.add(floor);

    // North Back Wall (z = -5.0)
    const wallN = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, H, 0.28), stuccoMat);
    wallN.position.set(0, H * 0.5, -this.halfD - 0.14);
    wallN.receiveShadow = true;
    const wainscotN = new THREE.Mesh(new THREE.BoxGeometry(W, 1.15, 0.06), wainscotMat);
    wainscotN.position.set(0, 0.58, -this.halfD + 0.03);
    const railN = new THREE.Mesh(new THREE.BoxGeometry(W, 0.09, 0.10), oakBeamMat);
    railN.position.set(0, 1.18, -this.halfD + 0.04);
    this.group.add(wallN, wainscotN, railN);

    // East Wall (x = +6.0)
    const wallE = new THREE.Mesh(new THREE.BoxGeometry(0.28, H, D + 0.4), stuccoMat);
    wallE.position.set(this.halfW + 0.14, H * 0.5, 0);
    wallE.receiveShadow = true;
    const wainscotE = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.15, D), wainscotMat);
    wainscotE.position.set(this.halfW - 0.03, 0.58, 0);
    const railE = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.09, D), oakBeamMat);
    railE.position.set(this.halfW - 0.04, 1.18, 0);
    this.group.add(wallE, wainscotE, railE);

    // West Wall (x = -6.0)
    const wallW = new THREE.Mesh(new THREE.BoxGeometry(0.28, H, D + 0.4), stuccoMat);
    wallW.position.set(-this.halfW - 0.14, H * 0.5, 0);
    wallW.receiveShadow = true;
    const wainscotW = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.15, D), wainscotMat);
    wainscotW.position.set(-this.halfW + 0.03, 0.58, 0);
    const railW = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.09, D), oakBeamMat);
    railW.position.set(-this.halfW + 0.04, 1.18, 0);
    this.group.add(wallW, wainscotW, railW);

    // Exposed Rustic Vertical Corner Posts & Overhead Timber Roof Rafters
    for (const [px, pz] of [
      [-this.halfW + 0.12, -this.halfD + 0.12],
      [this.halfW - 0.12, -this.halfD + 0.12],
      [-this.halfW + 0.12, this.halfD - 0.12],
      [this.halfW - 0.12, this.halfD - 0.12]
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, H, 0.24), oakBeamMat);
      post.position.set(px, H * 0.5, pz);
      post.castShadow = true;
      this.group.add(post);
    }
    // Top North-Wall Crown Timber Beam (keeps 3rd-person isometric view into the cozy room 100% unobstructed!)
    const crownBeam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.22, 0.22), oakBeamMat);
    crownBeam.position.set(0, H - 0.11, -this.halfD + 0.12);
    this.group.add(crownBeam);

    // Low South Cutaway Threshold Molding (keeps isometric camera view 100% unobstructed!)
    const southTrimL = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.16, 0.20), oakBeamMat);
    southTrimL.position.set(-3.75, 0.08, this.halfD + 0.05);
    const southTrimR = southTrimL.clone();
    southTrimR.position.x = 3.75;
    this.group.add(southTrimL, southTrimR);

    // Two Bright Sunlit Countryside Windows on the North Wall with Terracotta Curtains
    const winGlassMat = new THREE.MeshBasicMaterial({ map: winViewTex });
    for (const wx of [-3.35, 3.25]) {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.55, 0.12), oakBeamMat);
      wf.position.set(wx, 2.48, -this.halfD + 0.05);
      const wg = new THREE.Mesh(new THREE.PlaneGeometry(1.50, 1.30), winGlassMat);
      wg.position.set(wx, 2.48, -this.halfD + 0.12);
      const mV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.32, 0.06), creamLinenMat);
      mV.position.set(wx, 2.48, -this.halfD + 0.13);
      const mH = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.07, 0.06), creamLinenMat);
      mH.position.set(wx, 2.48, -this.halfD + 0.13);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.10, 0.26), honeyWoodMat);
      sill.position.set(wx, 1.68, -this.halfD + 0.12);
      // Gingham terracotta side drapes
      for (const side of [-1, 1]) {
        const drape = new THREE.Mesh(new THREE.BoxGeometry(0.30, 1.65, 0.12), terracottaMat);
        drape.position.set(wx + side * 0.86, 2.48, -this.halfD + 0.14);
        this.group.add(drape);
      }
      this.group.add(wf, wg, mV, mH, sill);
    }

    // Center Oval Braided Country Rug
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 3.3),
      new THREE.MeshStandardMaterial({
        map: rugTex,
        transparent: true,
        alphaTest: 0.1,
        roughness: 0.94
      })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.35, 0.015, 0.25);
    rug.receiveShadow = true;
    this.group.add(rug);

    // =========================================================================
    // 2. WARM BRICK FIREPLACE & ANIMATED CRACKLING HEARTH (North-Center)
    // =========================================================================
    const fp = new THREE.Group();
    fp.position.set(0, 0, -4.42);

    const hearthStone = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.18, 1.15), stoneMat);
    hearthStone.position.set(0, 0.09, 0.12);
    hearthStone.receiveShadow = true;
    const chimneyLower = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.65, 0.88), brickMat);
    chimneyLower.position.set(0, 0.92, -0.05);
    chimneyLower.castShadow = true;
    const chimneyUpper = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.45, 0.68), brickMat);
    chimneyUpper.position.set(0, 2.95, -0.14);
    chimneyUpper.castShadow = true;
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.18, 1.05), oakBeamMat);
    mantle.position.set(0, 1.78, 0.02);
    mantle.castShadow = true;

    // Dark firebox recess + burning firewood logs + dancing 3D flames
    const firebox = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.92, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.95 })
    );
    firebox.position.set(0, 0.64, 0.20);
    for (const ang of [-0.28, 0.25]) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.82, 8), oakBeamMat);
      log.rotation.z = Math.PI * 0.5 + ang * 0.35;
      log.rotation.y = ang;
      log.position.set(0, 0.32, 0.28);
      fp.add(log);
    }

    const flameMat1 = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
    const flameMat2 = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.14 - i * 0.02, 0.46 + (i === 1 ? 0.16 : 0), 7),
        i === 1 ? flameMat2 : flameMat1
      );
      cone.position.set((i - 1) * 0.20, 0.56, 0.30);
      fp.add(cone);
      this.fireFlames.push(cone);
    }

    // Framed Farm Landscape Painting above the Mantle
    const artFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.96, 0.08), oakBeamMat);
    artFrame.position.set(0, 2.75, 0.24);
    const artCanvas = new THREE.Mesh(
      new THREE.PlaneGeometry(1.20, 0.80),
      new THREE.MeshBasicMaterial({ map: paintTex })
    );
    artCanvas.position.set(0, 2.75, 0.29);

    // Mantle decorative mini pumpkins & brass candleholders
    const miniPumpkinMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 });
    for (const mx of [-0.88, 0.88]) {
      const candleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.18, 8), brassMat);
      candleBase.position.set(mx, 1.96, 0.22);
      const candleGlow = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), warmLampMat);
      candleGlow.position.set(mx, 2.09, 0.22);
      fp.add(candleBase, candleGlow);
    }
    const mantlePumpkin = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), miniPumpkinMat);
    mantlePumpkin.scale.set(1.15, 0.82, 1.15);
    mantlePumpkin.position.set(-0.52, 1.97, 0.22);

    fp.add(hearthStone, chimneyLower, chimneyUpper, mantle, firebox, artFrame, artCanvas, mantlePumpkin);
    this.group.add(fp);
    this.addBoxCollider(0, -4.38, 2.58, 1.22);

    // =========================================================================
    // 3. COUNTRY KITCHEN & BAKERY COUNTER (North-West Corner)
    // =========================================================================
    const kit = new THREE.Group();
    kit.position.set(-4.35, 0, -4.35);

    const kBase = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.90, 0.88), sageCabinetMat);
    kBase.position.y = 0.45;
    kBase.castShadow = true;
    kBase.receiveShadow = true;
    const kTop = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.08, 0.94), honeyWoodMat);
    kTop.position.y = 0.94;
    kTop.receiveShadow = true;

    // Apron sink & brass faucet
    const sink = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.56), creamLinenMat);
    sink.position.set(-0.72, 0.89, 0.08);
    const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.32, 8), brassMat);
    faucet.position.set(-0.72, 1.14, -0.22);

    // Cast-iron stove top + simmering copper soup pot + fresh golden loaf on cutting board
    const stove = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.62), ironMat);
    stove.position.set(0.68, 1.0, 0.02);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.18, 0.22, 14), copperMat);
    pot.position.set(0.68, 1.12, 0.02);
    pot.castShadow = true;
    const bread = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xd98a36, roughness: 0.78 })
    );
    bread.scale.set(1.35, 0.62, 0.88);
    bread.position.set(0.02, 1.07, 0.06);

    // Wall Spice & Jam Jar Shelf along West Wall
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 2.2), honeyWoodMat);
    shelf.position.set(-1.46, 2.15, 1.25);
    const jarColors = [0xe11d48, 0xf59e0b, 0x22c55e, 0xfef3c7, 0xec4899];
    for (let j = 0; j < 5; j++) {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.20, 10),
        new THREE.MeshStandardMaterial({ color: jarColors[j], roughness: 0.25 })
      );
      jar.position.set(-1.44, 2.29, 0.45 + j * 0.40);
      kit.add(jar);
    }

    kit.add(kBase, kTop, sink, faucet, stove, pot, bread, shelf);
    this.group.add(kit);
    this.addBoxCollider(-4.35, -4.35, 2.95, 0.96);

    // =========================================================================
    // 4. RUSTIC HARVEST DINING TABLE & 4 SPINDLE CHAIRS (South-West)
    // =========================================================================
    const dtX = -3.45;
    const dtZ = 0.85;
    const table = new THREE.Group();
    table.position.set(dtX, 0, dtZ);

    const tTop = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.10, 1.28), honeyWoodMat);
    tTop.position.y = 0.82;
    tTop.castShadow = true;
    tTop.receiveShadow = true;
    const runner = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.015, 0.42), creamLinenMat);
    runner.position.y = 0.878;
    for (const [lx, lz] of [[-0.86, -0.48], [0.86, -0.48], [-0.86, 0.48], [0.86, 0.48]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.80, 0.11), oakBeamMat);
      leg.position.set(lx, 0.40, lz);
      leg.castShadow = true;
      table.add(leg);
    }

    // Centerpiece Harvest Basket (Mini Pumpkin, Red Berries & Milk Jug!)
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.20, 0.14, 12), oakBeamMat);
    basket.position.set(0, 0.94, 0);
    const tblPumpkin = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), miniPumpkinMat);
    tblPumpkin.scale.set(1.12, 0.82, 1.12);
    tblPumpkin.position.set(-0.08, 1.04, 0);
    const tblBerry = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4 })
    );
    tblBerry.position.set(0.11, 1.02, 0.05);
    const milkJug = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.24, 10), creamLinenMat);
    milkJug.position.set(0.55, 0.99, -0.15);
    table.add(tTop, runner, basket, tblPumpkin, tblBerry, milkJug);

    // 4 Country Wooden Chairs
    const chairOffsets: [number, number, number][] = [
      [-0.55, -0.84, 0],
      [0.55, -0.84, 0],
      [-0.55, 0.84, Math.PI],
      [0.55, 0.84, Math.PI]
    ];
    for (const [cx, cz, ry] of chairOffsets) {
      const ch = new THREE.Group();
      ch.position.set(cx, 0, cz);
      ch.rotation.y = ry;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.44), honeyWoodMat);
      seat.position.y = 0.46;
      seat.castShadow = true;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.06), oakBeamMat);
      back.position.set(0, 0.72, -0.19);
      back.castShadow = true;
      ch.add(seat, back);
      for (const [lx, lz] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) {
        const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.46, 6), oakBeamMat);
        lg.position.set(lx, 0.23, lz);
        ch.add(lg);
      }
      table.add(ch);
    }

    this.group.add(table);
    this.addBoxCollider(dtX, dtZ, 2.30, 2.15);

    // =========================================================================
    // 5. COZY PATCHWORK QUILT FARMHOUSE BEDROOM NOOK (North-East)
    // =========================================================================
    const bed = new THREE.Group();
    bed.position.set(4.15, 0, -3.25);

    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.34, 2.38), oakBeamMat);
    bedFrame.position.y = 0.30;
    bedFrame.castShadow = true;
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.15, 0.14), oakBeamMat);
    headboard.position.set(0, 0.65, -1.14);
    headboard.castShadow = true;
    const footboard = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.62, 0.12), oakBeamMat);
    footboard.position.set(0, 0.38, 1.14);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.24, 2.22), creamLinenMat);
    mattress.position.y = 0.56;
    const quilt = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.16, 1.56), quiltMat);
    quilt.position.set(0, 0.64, 0.30);
    quilt.castShadow = true;
    for (const px of [-0.46, 0.46]) {
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 0.44), creamLinenMat);
      pillow.position.set(px, 0.74, -0.78);
      pillow.rotation.x = 0.14;
      bed.add(pillow);
    }
    bed.add(bedFrame, headboard, footboard, mattress, quilt);
    this.group.add(bed);
    this.addBoxCollider(4.15, -3.25, 2.18, 2.46);

    // Bedside Nightstand + Warm Country Table Lamp
    const ns = new THREE.Group();
    ns.position.set(2.48, 0, -4.22);
    const nsBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.56), honeyWoodMat);
    nsBody.position.y = 0.31;
    nsBody.castShadow = true;
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.22, 10), terracottaMat);
    lampBase.position.y = 0.73;
    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.20, 0.22, 12), warmLampMat);
    lampShade.position.y = 0.94;
    ns.add(nsBody, lampBase, lampShade);
    this.group.add(ns);
    this.addBoxCollider(2.48, -4.22, 0.68, 0.64);

    // =========================================================================
    // 6. FIRESIDE PLUSH COUNTRY LOVESEAT, COFFEE TABLE & BOOKSHELF (East/Center)
    // =========================================================================
    const sofa = new THREE.Group();
    sofa.position.set(2.85, 0, 1.25);
    sofa.rotation.y = -Math.PI * 0.5;

    const sBase = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.36, 0.92), sageCabinetMat);
    sBase.position.y = 0.28;
    sBase.castShadow = true;
    const sBack = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.64, 0.22), sageCabinetMat);
    sBack.position.set(0, 0.66, -0.35);
    sBack.castShadow = true;
    for (const sx of [-0.98, 0.98]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.52, 0.90), oakBeamMat);
      arm.position.set(sx, 0.42, 0);
      sofa.add(arm);
    }
    for (const [px, col] of [[-0.58, terracottaMat], [0.58, creamLinenMat]] as [number, THREE.Material][]) {
      const cush = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.34, 0.16), col);
      cush.position.set(px, 0.62, -0.14);
      cush.rotation.z = px < 0 ? 0.14 : -0.14;
      sofa.add(cush);
    }
    sofa.add(sBase, sBack);
    this.group.add(sofa);
    this.addBoxCollider(2.85, 1.25, 1.02, 2.22);

    // Rustic Oak Coffee Table + Teapot & Sunflower Vase
    const ct = new THREE.Group();
    ct.position.set(1.15, 0, 1.25);
    const ctTop = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 1.32), honeyWoodMat);
    ctTop.position.y = 0.46;
    ctTop.castShadow = true;
    ctTop.receiveShadow = true;
    for (const [lx, lz] of [[-0.34, -0.54], [0.34, -0.54], [-0.34, 0.54], [0.34, 0.54]]) {
      const lg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), oakBeamMat);
      lg.position.set(lx, 0.22, lz);
      ct.add(lg);
    }
    const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), terracottaMat);
    teapot.position.set(0.05, 0.58, 0.20);
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.22, 10), creamLinenMat);
    vase.position.set(-0.08, 0.61, -0.25);
    const flower = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 })
    );
    flower.position.set(-0.08, 0.78, -0.25);
    ct.add(ctTop, teapot, vase, flower);
    this.group.add(ct);
    this.addBoxCollider(1.15, 1.25, 0.96, 1.42);

    // Tall Farmhouse Oak Bookshelf & Storage Cabinet along East Wall
    const shelfUnit = new THREE.Group();
    shelfUnit.position.set(5.45, 0, 1.25);
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.25, 1.65), oakBeamMat);
    sb.position.y = 1.125;
    sb.castShadow = true;
    shelfUnit.add(sb);
    const bookColors = [0xc2410c, 0x15803d, 0x1d4ed8, 0xb45309, 0x9f1239];
    for (let row = 0; row < 3; row++) {
      for (let b = 0; b < 5; b++) {
        const bk = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.26, 0.16),
          new THREE.MeshStandardMaterial({ color: bookColors[(row + b) % bookColors.length], roughness: 0.75 })
        );
        bk.position.set(-0.26, 0.78 + row * 0.48, -0.52 + b * 0.24);
        shelfUnit.add(bk);
      }
    }
    this.group.add(shelfUnit);
    this.addBoxCollider(5.45, 1.25, 0.76, 1.72);

    // =========================================================================
    // 7. COZY EXIT DOORWAY MAT (`z = +4.45, x = 0`)
    // =========================================================================
    const exitMat = new THREE.Mesh(
      new THREE.PlaneGeometry(2.25, 1.08),
      new THREE.MeshBasicMaterial({ map: createFarmExitMatTexture() })
    );
    exitMat.rotation.x = -Math.PI / 2;
    exitMat.position.set(0, 0.022, 4.45);
    this.group.add(exitMat);

    this.exitRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.80,
      side: THREE.DoubleSide
    });
    this.exitRingMesh = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.18, 32), this.exitRingMat);
    this.exitRingMesh.rotation.x = -Math.PI / 2;
    this.exitRingMesh.position.set(0, 0.026, 4.45);
    this.group.add(this.exitRingMesh);

    // =========================================================================
    // 8. WARM GOLDEN COUNTRYSIDE INTERIOR LIGHTING
    // =========================================================================
    const hemi = new THREE.HemisphereLight(0xfff5e4, 0x8a613c, 0.84);
    this.group.add(hemi);
    this.lights.push(hemi);

    const sunKey = new THREE.DirectionalLight(0xffeacc, 0.96);
    sunKey.position.set(-6.5, 9.0, 5.0);
    sunKey.castShadow = true;
    sunKey.shadow.mapSize.set(1024, 1024);
    sunKey.shadow.camera.near = 2;
    sunKey.shadow.camera.far = 26;
    const d = 8.5;
    sunKey.shadow.camera.left = -d;
    sunKey.shadow.camera.right = d;
    sunKey.shadow.camera.top = d;
    sunKey.shadow.camera.bottom = -d;
    sunKey.shadow.bias = -0.0005;
    this.group.add(sunKey);
    this.lights.push(sunKey);

    this.fireLight = new THREE.PointLight(0xff9b42, 1.15, 12, 1.5);
    this.fireLight.position.set(0, 1.05, -3.55);
    this.group.add(this.fireLight);
    this.lights.push(this.fireLight);

    const bedLampLight = new THREE.PointLight(0xffd28c, 0.65, 9, 1.6);
    bedLampLight.position.set(2.48, 1.45, -4.0);
    this.group.add(bedLampLight);
    this.lights.push(bedLampLight);

    for (const l of this.lights) {
      l.visible = false;
    }
  }
}
