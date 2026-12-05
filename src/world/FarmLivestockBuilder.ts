import * as THREE from 'three';
import { TimeOfDay } from '../types';
import { DetailedAnimal, FarmAnimalsFactory } from './FarmAnimalsBuilder';

export interface FarmPenBoxCollider {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
}

export interface FarmPenCircleCollider {
  x: number;
  z: number;
  r: number;
}

// ============================================================================
// PAINTERLY STORYBOOK CANVAS TEXTURES (ROOF TILES, WATER, WOOD, STRAW, MEADOW)
// ============================================================================

function createSunlitMeadowGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 250);
  grad.addColorStop(0, 'rgba(176, 224, 96, 0.52)');
  grad.addColorStop(0.55, 'rgba(146, 208, 84, 0.34)');
  grad.addColorStop(0.85, 'rgba(122, 188, 72, 0.12)');
  grad.addColorStop(1, 'rgba(122, 188, 72, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCreamWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f3e9d2';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(196, 172, 134, 0.22)' : 'rgba(255, 252, 244, 0.28)';
    ctx.fillRect(0, (i * 19) % 256, 256, 4 + (i % 5));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTerracottaRoofTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d4623b';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const ox = (r % 2) * (cw * 0.5);
      const x = (col * cw + ox) % 256;
      const y = r * rh;
      ctx.fillStyle = (r + col) % 3 === 0 ? '#de7149' : (r + col) % 3 === 1 ? '#c85832' : '#d6643c';
      ctx.beginPath();
      ctx.roundRect(x - 1, y + 1, cw - 2, rh - 3, [0, 0, 10, 10]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(98, 34, 16, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSparklingWaterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#72dcf6');
  g.addColorStop(0.5, '#59cae8');
  g.addColorStop(1, '#7ce3fa');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    const x = (i * 53) % 220 + 18;
    const y = (i * 71) % 220 + 18;
    ctx.beginPath();
    ctx.ellipse(x, y, 22 + (i % 14), 8 + (i % 6), 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWovenStrawTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e5be65';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 95; i++) {
    ctx.strokeStyle = i % 3 === 0 ? '#f4d986' : i % 3 === 1 ? '#cca046' : '#dbb256';
    ctx.lineWidth = 3;
    const y = (i * 11) % 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + ((i % 5) - 2) * 3);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSunbeamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, 'rgba(255, 246, 200, 0.24)');
  g.addColorStop(0.55, 'rgba(255, 242, 185, 0.11)');
  g.addColorStop(1, 'rgba(255, 242, 185, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);
  // Soft horizontal fade at left/right edges
  const mask = ctx.createLinearGradient(0, 0, 256, 0);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(0.25, 'rgba(0,0,0,0)');
  mask.addColorStop(0.75, 'rgba(0,0,0,0)');
  mask.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 256, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Storybook Cozy Animal Pasture (`FarmLivestockManager`):
 * Recreates the warm sunlit pastoral meadow from the reference videos:
 * - Seamless radial sunlit meadow + 400+ 3D grass blades & wildflowers
 * - Chunky cream-ivory wooden ranch fence + stone lantern bollard + barrel
 * - Fairytale Windmill Cottage (terracotta tiled roof, arched brick door, glowing mullioned
 *   windows, flower boxes, attached round windmill tower with wooden-lattice cloth sails)
 * - Striped-awning stand with veggie crates + TWO sunflower/daisy wooden carts
 * - X-legged slatted wooden hay feeder (left), sparkling stone blue water troughs (right),
 *   woven golden straw mats, giant gnarled flared-root trees, diagonal sunbeams & fireflies
 * - 7 ultra-detailed sculpted chibi animals (Cow w/ cowbell, Caramel-faced Sheep, Piggy,
 *   White Hen w/ red comb, Zen Capybara, White Bunny & Cream Alpaca) + floating emote bubbles!
 */
export class FarmLivestockManager {
  private readonly factory = new FarmAnimalsFactory();
  private readonly animals: DetailedAnimal[] = [];
  private readonly glowMats: THREE.MeshStandardMaterial[] = [];
  private cottageWindmillHub!: THREE.Group;
  private cottageLight!: THREE.PointLight;
  private waterTex!: THREE.CanvasTexture;
  private fireflies!: THREE.Points;
  private sunbeamsGroup!: THREE.Group;

  constructor(
    private readonly parent: THREE.Group,
    private readonly boxColliders: FarmPenBoxCollider[],
    private readonly circleColliders: FarmPenCircleCollider[]
  ) {
    this.buildSeamlessMeadowAndFence();
    this.buildWindmillCottageAndStall();
    this.buildFlowerCartsAndProps();
    this.buildGnarledTreesAndBoulders();
    this.buildSunbeamsAndFireflies();
    this.spawnAllAnimals();
  }

  public getAnimalColliders(): FarmPenCircleCollider[] {
    return this.animals.map((a) => ({
      x: a.group.position.x,
      z: a.group.position.z,
      r: a.radius * 0.82
    }));
  }

  public update(dt: number, elapsed: number, tod: TimeOfDay, isRain: boolean): void {
    const safeDt = Math.min(dt, 0.05);

    if (this.cottageWindmillHub) {
      this.cottageWindmillHub.rotation.z -= safeDt * (isRain ? 1.05 : 0.48);
    }

    if (this.waterTex) {
      this.waterTex.offset.x = (elapsed * 0.04) % 1;
      this.waterTex.offset.y = Math.sin(elapsed * 0.6) * 0.03;
    }

    const isNight = tod === 'starlight';
    const isWarm = tod === 'golden' || tod === 'dawn';
    const targetGlow = isNight ? 2.2 : isWarm ? 1.4 : 0.48;
    for (const mat of this.glowMats) {
      mat.emissiveIntensity += (targetGlow - mat.emissiveIntensity) * Math.min(1, safeDt * 4);
    }
    if (this.cottageLight) {
      const targetLight = isNight ? 3.8 : isWarm ? 1.9 : 0.35;
      this.cottageLight.intensity += (targetLight - this.cottageLight.intensity) * Math.min(1, safeDt * 4);
    }
    if (this.fireflies) {
      this.fireflies.visible = isNight || isWarm;
      if (this.fireflies.visible) {
        this.fireflies.position.y = Math.sin(elapsed * 1.4) * 0.22;
        this.fireflies.rotation.y = elapsed * 0.045;
      }
    }
    if (this.sunbeamsGroup) {
      this.sunbeamsGroup.visible = !isNight && !isRain;
    }

    this.factory.updateAnimals(this.animals, safeDt, elapsed);
  }

  private buildSeamlessMeadowAndFence(): void {
    // 1. Soft radial sunlit meadow highlight blended seamlessly into the surrounding grass (ZERO rectangular seam!)
    const sunGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 26),
      new THREE.MeshBasicMaterial({
        map: createSunlitMeadowGlowTexture(),
        transparent: true,
        depthWrite: false
      })
    );
    sunGlow.rotation.x = -Math.PI / 2;
    sunGlow.position.set(0, 0.018, 2.0);
    this.parent.add(sunGlow);

    // 2. Delicate white daisies & sunny yellow buttercups clustered softly across the sunlit meadow
    //    (NO spiky dark grass cones! And keep clear of straw mats & troughs!)
    const dummy = new THREE.Object3D();
    const flowerCount = 135;
    const petalGeo = new THREE.SphereGeometry(0.082, 7, 5);
    petalGeo.scale(1.3, 0.35, 1.3);
    const flowerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const flowers = new THREE.InstancedMesh(petalGeo, flowerMat, flowerCount);
    const fCol = new THREE.Color();
    const palette = [0xffffff, 0xfff8dc, 0xfef08a, 0xfde047, 0xffd6e7];
    let placed = 0;
    for (let i = 0; i < 240 && placed < flowerCount; i++) {
      const rx = ((Math.sin(i * 39.17 + 4.1) * 29173.3) % 1 + 1) % 1;
      const rz = ((Math.sin(i * 91.53 + 2.3) * 19283.7) % 1 + 1) % 1;
      const fx = (rx - 0.5) * 24.5;
      const fz = 2.0 + (rz - 0.5) * 17.5;
      // Avoid straw mats, hay feeder & water troughs so flowers never poke through props
      if (fx < -7.5 && Math.abs(fz - 0.2) < 2.6) continue;
      if (fx > 8.2 && Math.abs(fz - 3.8) < 2.4) continue;
      if (Math.hypot(fx - 5.8, fz - 7.8) < 1.3) continue;
      if (Math.hypot(fx + 8.8, fz - 6.2) < 1.3 || Math.hypot(fx + 4.6, fz - 8.2) < 1.3 || Math.hypot(fx - 3.8, fz + 2.6) < 1.3) continue;
      dummy.position.set(fx, 0.055, fz);
      dummy.rotation.set(0, rx * Math.PI, 0);
      const sc = 0.72 + (placed % 4) * 0.16;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      flowers.setMatrixAt(placed, dummy.matrix);
      fCol.setHex(palette[placed % palette.length]);
      flowers.setColorAt(placed, fCol);
      placed++;
    }
    flowers.count = placed;
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    this.parent.add(flowers);

    // 3. Hand-crafted cream-ivory wooden ranch fence framing the big open pasture
    const woodTex = createCreamWoodTexture();
    const postMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xf9f3e3, roughness: 0.80 });
    const railMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xf1e6cc, roughness: 0.82 });

    const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) return;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const yaw = Math.atan2(dx, dz);

      for (const ry of [0.36, 0.74]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, len), railMat);
        rail.position.set(mx, ry, mz);
        rail.rotation.y = yaw;
        rail.castShadow = true;
        rail.receiveShadow = true;
        this.parent.add(rail);
      }

      const posts = Math.max(2, Math.round(len / 2.2) + 1);
      for (let i = 0; i < posts; i++) {
        const t = i / (posts - 1);
        const px = x1 + dx * t;
        const pz = z1 + dz * t;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.20, 1.02, 0.20), postMat);
        post.position.set(px, 0.51, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.24), postMat);
        cap.position.set(px, 1.04, pz);
        this.parent.add(post, cap);
      }

      if (Math.abs(dx) >= Math.abs(dz)) {
        this.boxColliders.push({ cx: mx, cz: mz, hx: len * 0.5 + 0.14, hz: 0.30 });
      } else {
        this.boxColliders.push({ cx: mx, cz: mz, hx: 0.30, hz: len * 0.5 + 0.14 });
      }
    };

    // North fence (with small cozy cottage gate gap at x: 1.5..4.2 facing the windmill cottage!)
    addFenceSpan(-13.5, -7.5, 1.5, -7.5);
    addFenceSpan(4.2, -7.5, 13.5, -7.5);
    // West & East fences
    addFenceSpan(-13.5, -7.5, -13.5, 11.5);
    addFenceSpan(13.5, -7.5, 13.5, 11.5);
    // South fence with wide open central entrance (x: -2.6 to 2.6)
    addFenceSpan(-13.5, 11.5, -2.6, 11.5);
    addFenceSpan(2.6, 11.5, 13.5, 11.5);

    // Warm glowing lanterns on fence posts + cute stone pedestal lantern beside back gate!
    const addLantern = (x: number, y: number, z: number) => {
      const capMat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.78 });
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0xfff5cc,
        emissive: 0xffb347,
        emissiveIntensity: 0.75,
        roughness: 0.22
      });
      this.glowMats.push(glowMat);
      const lg = new THREE.Group();
      lg.position.set(x, y, z);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.10, 0.26, 8), glowMat);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.14, 8), capMat);
      roof.position.y = 0.18;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 8), capMat);
      base.position.y = -0.14;
      lg.add(glass, roof, base);
      this.parent.add(lg);
    };

    addLantern(-2.6, 1.24, 11.5);
    addLantern(2.6, 1.24, 11.5);
    addLantern(1.5, 1.24, -7.5);
    addLantern(4.2, 1.24, -7.5);
    addLantern(-13.5, 1.24, -7.5);
    addLantern(13.5, 1.24, -7.5);
  }

  private buildWindmillCottageAndStall(): void {
    // Faithful Storybook Windmill Cottage from Video 2 (00:00..00:08) right behind the pasture!
    const stuccoMat = new THREE.MeshStandardMaterial({ color: 0xfbf4e4, roughness: 0.84 });
    const trimWoodMat = new THREE.MeshStandardMaterial({ color: 0x9c653b, roughness: 0.80 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.84 });
    const roofTileMat = new THREE.MeshStandardMaterial({ map: createTerracottaRoofTexture(), roughness: 0.72 });
    const creamTrimMat = new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.76 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.88 });
    const brickMat = new THREE.MeshStandardMaterial({ color: 0xc25b3f, roughness: 0.82 });
    const sailCanvasMat = new THREE.MeshStandardMaterial({ color: 0xf9ebd0, roughness: 0.82, side: THREE.DoubleSide });
    const winGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffefb0,
      emissive: 0xffa638,
      emissiveIntensity: 0.9,
      roughness: 0.22
    });
    this.glowMats.push(winGlowMat);

    const cottage = new THREE.Group();
    cottage.position.set(5.2, 0, -11.4);
    cottage.rotation.y = -0.20;

    // Stone foundation + cozy cream stucco cottage walls
    const baseStone = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.8, 5.6), stoneMat);
    baseStone.position.y = 0.4;
    baseStone.castShadow = true;
    const walls = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.6, 5.2), stuccoMat);
    walls.position.y = 2.5;
    walls.castShadow = true;
    walls.receiveShadow = true;
    cottage.add(baseStone, walls);

    // Timber corner posts & horizontal timber beam
    for (const cx of [-3.18, 3.18]) {
      for (const cz of [-2.58, 2.58]) {
        const timber = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.7, 0.24), trimWoodMat);
        timber.position.set(cx, 2.5, cz);
        cottage.add(timber);
      }
    }

    // Steep pitched terracotta tiled roof + thick cream bargeboard trim + gable wall
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.30, 6.2), roofTileMat);
    roofL.position.set(-1.82, 5.38, 0);
    roofL.rotation.z = 0.60;
    roofL.castShadow = true;
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.30, 6.2), roofTileMat);
    roofR.position.set(1.82, 5.38, 0);
    roofR.rotation.z = -0.60;
    roofR.castShadow = true;
    const gable = new THREE.Mesh(new THREE.ConeGeometry(4.55, 2.45, 4), stuccoMat);
    gable.rotation.y = Math.PI * 0.25;
    gable.scale.set(1.0, 1.0, 0.82);
    gable.position.y = 5.45;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 6.35), creamTrimMat);
    ridge.position.set(0, 6.55, 0);
    // Cute brick/stone chimney on right roof slope
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.9), brickMat);
    chimney.position.set(2.1, 6.1, -1.1);
    chimney.castShadow = true;
    const chimneyRim = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 1.1), creamTrimMat);
    chimneyRim.position.set(2.1, 7.25, -1.1);
    cottage.add(roofL, roofR, gable, ridge, chimney, chimneyRim);

    // Brick-framed arched wooden cottage door + warm porch canopy + stone steps!
    const doorArch = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.45, 0.24), brickMat);
    doorArch.position.set(0, 1.62, 2.64);
    const doorWood = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.15, 0.28), darkWoodMat);
    doorWood.position.set(0, 1.56, 2.67);
    const doorWin = new THREE.Mesh(new THREE.CircleGeometry(0.32, 12), winGlowMat);
    doorWin.position.set(0, 2.08, 2.83);
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 1.35), roofTileMat);
    porchRoof.position.set(0, 3.05, 3.08);
    porchRoof.rotation.x = 0.28;
    porchRoof.castShadow = true;
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 1.2), stoneMat);
    step.position.set(0, 0.11, 3.25);
    cottage.add(doorArch, doorWood, doorWin, porchRoof, step);

    // Glowing mullioned cottage windows + cute flower boxes filled with colorful blooms!
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4ca64c, roughness: 0.8 });
    const yellowBloom = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
    const redBloom = new THREE.MeshStandardMaterial({ color: 0xf87171, roughness: 0.6 });
    for (const wx of [-2.05, 2.05]) {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.25, 0.18), trimWoodMat);
      wf.position.set(wx, 2.32, 2.62);
      const wg = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.0, 0.22), winGlowMat);
      wg.position.set(wx, 2.32, 2.64);
      // Cross mullions
      const mV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.02, 0.26), creamTrimMat);
      mV.position.set(wx, 2.32, 2.65);
      const mH = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 0.26), creamTrimMat);
      mH.position.set(wx, 2.32, 2.65);
      // Flower box under window
      const fbox = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.30, 0.38), trimWoodMat);
      fbox.position.set(wx, 1.56, 2.80);
      cottage.add(wf, wg, mV, mH, fbox);
      for (let b = -2; b <= 2; b++) {
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), leafMat);
        bush.position.set(wx + b * 0.24, 1.76, 2.82);
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), b % 2 === 0 ? yellowBloom : redBloom);
        fl.position.set(wx + b * 0.24, 1.88, 2.85);
        cottage.add(bush, fl);
      }
    }

    // Round glowing attic gable window
    const atticFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.20, 14), trimWoodMat);
    atticFrame.rotation.x = Math.PI * 0.5;
    atticFrame.position.set(0, 4.92, 2.58);
    const atticGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.24, 14), winGlowMat);
    atticGlow.rotation.x = Math.PI * 0.5;
    atticGlow.position.set(0, 4.92, 2.60);
    cottage.add(atticFrame, atticGlow);

    // Attached round Windmill Tower on the LEFT-FRONT side of cottage so sails are clearly visible from the pasture!
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 2.05, 6.4, 12), stuccoMat);
    tower.position.set(-2.65, 3.2, 0.2);
    tower.castShadow = true;
    const towerBand = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.62, 0.34, 12), trimWoodMat);
    towerBand.position.set(-2.65, 5.5, 0.2);
    const towerCap = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.9, 12), roofTileMat);
    towerCap.position.set(-2.65, 7.35, 0.2);
    towerCap.castShadow = true;
    cottage.add(tower, towerBand, towerCap);

    // Detailed 4-wing wooden-lattice cloth windmill sails mounted clearly on the front of the tower!
    this.cottageWindmillHub = new THREE.Group();
    this.cottageWindmillHub.position.set(-2.65, 5.2, 1.85);
    const hubCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.55, 12), darkWoodMat);
    hubCyl.rotation.x = Math.PI * 0.5;
    this.cottageWindmillHub.add(hubCyl);

    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i / 4) * Math.PI * 2 + 0.35;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.8, 0.11), darkWoodMat);
      spar.position.y = 1.9;
      const outerRail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 2.9, 0.085), trimWoodMat);
      outerRail.position.set(1.02, 2.25, 0);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 2.8), sailCanvasMat);
      sail.position.set(0.52, 2.25, 0.04);
      arm.add(spar, outerRail, sail);
      for (let r = 0; r < 5; r++) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.075, 0.095), trimWoodMat);
        rung.position.set(0.51, 0.98 + r * 0.65, 0.05);
        arm.add(rung);
      }
      this.cottageWindmillHub.add(arm);
    }
    cottage.add(this.cottageWindmillHub);

    // Warm golden ambient glow light from cottage
    this.cottageLight = new THREE.PointLight(0xffb454, 0.7, 26, 1.5);
    this.cottageLight.position.set(0, 3.2, 4.5);
    cottage.add(this.cottageLight);

    this.parent.add(cottage);
    this.boxColliders.push({ cx: 5.2, cz: -11.4, hx: 4.2, hz: 3.4 });

    // Striped-Awning Farm Stall right next to cottage (left of windmill!)
    const stand = new THREE.Group();
    stand.position.set(-1.3, 0, -10.8);
    stand.rotation.y = 0.14;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.96, 1.35), trimWoodMat);
    counter.position.y = 0.48;
    counter.castShadow = true;
    stand.add(counter);
    for (const px of [-1.5, 1.5]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 2.6, 8), darkWoodMat);
      p.position.set(px, 1.3, -0.48);
      stand.add(p);
    }
    const beigeMat = new THREE.MeshStandardMaterial({ color: 0xe6c89c, roughness: 0.8 });
    for (let s = 0; s < 6; s++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.12, 1.95),
        s % 2 === 0 ? creamTrimMat : beigeMat
      );
      stripe.position.set(-1.45 + s * 0.58, 2.62, 0.1);
      stripe.rotation.x = 0.24;
      stripe.castShadow = true;
      stand.add(stripe);
    }
    // Veggie crates on counter (carrots & cabbages)
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.72 });
    for (let k = 0; k < 4; k++) {
      const veg = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), k < 2 ? carrotMat : cabMat);
      veg.position.set(-0.9 + k * 0.58, 1.08, 0.1);
      stand.add(veg);
    }
    this.parent.add(stand);
    this.boxColliders.push({ cx: -1.3, cz: -10.8, hx: 1.8, hz: 0.9 });
  }

  private buildFlowerCartsAndProps(): void {
    const warmWoodMat = new THREE.MeshStandardMaterial({ color: 0xb67d4b, roughness: 0.82 });
    const creamWoodMat = new THREE.MeshStandardMaterial({ map: createCreamWoodTexture(), roughness: 0.80 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x7a4c28, roughness: 0.85 });
    const strawMat = new THREE.MeshStandardMaterial({ map: createWovenStrawTexture(), roughness: 0.94 });
    const stoneRimMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ec, roughness: 0.78 });
    this.waterTex = createSparklingWaterTexture();
    const skyWaterMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      emissive: 0x1e6b8a,
      emissiveIntensity: 0.22,
      roughness: 0.18
    });

    // 1. Slatted X-Legged Wooden Hay Feeder on the LEFT side (just like Video 1 & 2!)
    const feeder = new THREE.Group();
    feeder.position.set(-9.4, 0, 0.2);
    feeder.rotation.y = Math.PI * 0.5;
    const trayBottom = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 1.08), creamWoodMat);
    trayBottom.position.y = 0.44;
    trayBottom.castShadow = true;
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.44, 0.10), creamWoodMat);
    sideL.position.set(0, 0.66, 0.52);
    sideL.rotation.x = 0.16;
    const sideR = sideL.clone();
    sideR.position.z = -0.52;
    sideR.rotation.x = -0.16;
    const endF = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 1.08), warmWoodMat);
    endF.position.set(1.78, 0.64, 0);
    const endB = endF.clone();
    endB.position.x = -1.78;
    const hayMound = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.28, 0.86), strawMat);
    hayMound.position.y = 0.68;
    // X-crossed trestle legs
    for (const lx of [-1.35, 1.35]) {
      const legA = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.12), warmWoodMat);
      legA.position.set(lx, 0.30, 0);
      legA.rotation.x = 0.48;
      const legB = legA.clone();
      legB.rotation.x = -0.48;
      feeder.add(legA, legB);
    }
    feeder.add(trayBottom, sideL, sideR, endF, endB, hayMound);
    this.parent.add(feeder);
    this.boxColliders.push({ cx: -9.4, cz: 0.2, hx: 0.68, hz: 1.95 });

    // 2. Sparkling Pale-Stone Sky-Blue Water Troughs on the RIGHT side (exact match!)
    const addWaterTrough = (x: number, z: number, w: number, d: number) => {
      const tg = new THREE.Group();
      tg.position.set(x, 0, z);
      const outer = new THREE.Mesh(new THREE.BoxGeometry(w, 0.44, d), stoneRimMat);
      outer.position.y = 0.22;
      outer.castShadow = true;
      outer.receiveShadow = true;
      const water = new THREE.Mesh(new THREE.BoxGeometry(w - 0.32, 0.10, d - 0.32), skyWaterMat);
      water.position.y = 0.42;
      tg.add(outer, water);
      this.parent.add(tg);
      this.boxColliders.push({ cx: x, cz: z, hx: w * 0.5 + 0.1, hz: d * 0.5 + 0.1 });
    };
    addWaterTrough(9.8, 3.8, 1.72, 3.25);
    addWaterTrough(5.8, 7.8, 1.30, 1.30);

    // 3. TWO Rustic Wooden Flower Carts overflowing with Sunflowers & White Daisies (exact match to Video 2!)
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4ca64c, roughness: 0.82 });
    const sunPetalMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    const sunCenterMat = new THREE.MeshStandardMaterial({ color: 0x6b3b14, roughness: 0.85 });
    const daisyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });

    const addSunflowerCart = (x: number, z: number, rotY: number) => {
      const cart = new THREE.Group();
      cart.position.set(x, 0, z);
      cart.rotation.y = rotY;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.56, 1.18), warmWoodMat);
      bed.position.y = 0.68;
      bed.castShadow = true;
      const soilBed = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.12, 1.0), new THREE.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.95 }));
      soilBed.position.y = 0.94;
      cart.add(bed, soilBed);
      for (const [wx, wz] of [[-0.65, 0.62], [0.65, 0.62], [-0.65, -0.62], [0.65, -0.62]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 14), darkWoodMat);
        w.rotation.x = Math.PI * 0.5;
        w.position.set(wx, 0.32, wz);
        w.castShadow = true;
        cart.add(w);
      }
      // Sculpted multi-petal Sunflowers & White Daisies on leafy stems (no bowling balls!)
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f8f3b, roughness: 0.85 });
      for (let i = 0; i < 8; i++) {
        const fx = -0.74 + (i % 4) * 0.49;
        const fz = i < 4 ? -0.26 : 0.26;
        const h = 0.44 + (i % 3) * 0.12;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, h, 6), stemMat);
        stem.position.set(fx, 0.98 + h * 0.5, fz);
        const leaf1 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), leafMat);
        leaf1.scale.set(1.4, 0.35, 0.85);
        leaf1.position.set(fx + 0.12, 1.06, fz + 0.06);
        const leaf2 = leaf1.clone();
        leaf2.position.set(fx - 0.12, 1.12, fz - 0.06);

        const head = new THREE.Group();
        head.position.set(fx, 0.98 + h, fz);
        head.rotation.x = 0.48;
        const isSun = i % 3 !== 2;
        const pMat = isSun ? sunPetalMat : daisyMat;
        const cMat = isSun ? sunCenterMat : sunPetalMat;
        // 8 distinct sculpted flower petals around center disc
        for (let p = 0; p < 8; p++) {
          const ang = (p / 8) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), pMat);
          petal.scale.set(0.75, 1.65, 0.35);
          petal.position.set(Math.cos(ang) * 0.16, Math.sin(ang) * 0.16, 0);
          petal.rotation.z = ang - Math.PI * 0.5;
          head.add(petal);
        }
        const center = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 6), cMat);
        center.scale.set(1.0, 1.0, 0.45);
        center.position.z = 0.025;
        head.add(center);
        cart.add(stem, leaf1, leaf2, head);
      }
      this.parent.add(cart);
      this.boxColliders.push({ cx: x, cz: z, hx: 1.15, hz: 0.72 });
    };
    addSunflowerCart(-6.2, -6.2, 0.24);
    addSunflowerCart(-3.4, -6.5, -0.14);

    // 4. Soft Layered Golden Straw Mats scattered on the left grass
    for (const [hx, hz, ry] of [
      [-8.8, 6.2, 0.18],
      [-4.6, 8.2, -0.22],
      [3.8, -2.6, 0.12]
    ]) {
      const mg = new THREE.Group();
      mg.position.set(hx, 0, hz);
      mg.rotation.y = ry;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 0.96), strawMat);
      base.position.y = 0.04;
      base.receiveShadow = true;
      const topLayer = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.06, 0.82), strawMat);
      topLayer.position.set(0.04, 0.085, -0.02);
      topLayer.rotation.y = 0.08;
      mg.add(base, topLayer);
      this.parent.add(mg);
    }
  }

  private buildGnarledTreesAndBoulders(): void {
    // Giant ancient storybook trees with flared root trunks & layered sunlit emerald canopies (Video 1 & 2!)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x764f32, roughness: 0.92 });
    const canopyLightMat = new THREE.MeshStandardMaterial({ color: 0x70c048, roughness: 0.84 });
    const canopyMidMat = new THREE.MeshStandardMaterial({ color: 0x519e3c, roughness: 0.86 });
    const canopyDeepMat = new THREE.MeshStandardMaterial({ color: 0x3b7a35, roughness: 0.88 });

    // Sculpted flared-root trunk profile via LatheGeometry!
    const trunkPts = [
      new THREE.Vector2(1.32, 0.0),
      new THREE.Vector2(0.95, 0.65),
      new THREE.Vector2(0.72, 1.8),
      new THREE.Vector2(0.62, 3.2),
      new THREE.Vector2(0.84, 4.2)
    ];
    const trunkGeo = new THREE.LatheGeometry(trunkPts, 12);

    const treePositions: [number, number, number][] = [
      [-17.4, -10.5, 1.32],
      [-10.8, -14.2, 1.42],
      [15.8, -10.0, 1.38],
      [18.2, 2.5, 1.24],
      [-18.0, 4.0, 1.26]
    ];
    for (const [tx, tz, sc] of treePositions) {
      const tr = new THREE.Group();
      tr.position.set(tx, 0, tz);
      tr.scale.setScalar(sc);

      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tr.add(trunk);

      const crownPuffs: [number, number, number, number, THREE.Material][] = [
        [0, 5.2, 0, 2.5, canopyMidMat],
        [-1.6, 4.5, 0.8, 1.85, canopyDeepMat],
        [1.6, 4.7, -0.6, 1.9, canopyLightMat],
        [0.2, 6.4, -0.3, 1.85, canopyLightMat],
        [-0.9, 4.7, -1.3, 1.7, canopyDeepMat],
        [1.1, 4.4, 1.2, 1.65, canopyMidMat]
      ];
      for (const [cx, cy, cz, r, mat] of crownPuffs) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat);
        puff.position.set(cx, cy, cz);
        puff.castShadow = true;
        tr.add(puff);
      }
      this.parent.add(tr);
      this.circleColliders.push({ x: tx, z: tz, r: 1.25 * sc });
    }

    // Smooth pale flat-topped meadow boulders near back fence (just like top-left of Video 2!)
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0xe2dfd6, roughness: 0.88 });
    for (const [bx, bz, sx, sy, sz] of [
      [-9.2, -10.2, 1.85, 0.82, 1.35],
      [11.4, -10.0, 1.95, 0.92, 1.45]
    ]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), boulderMat);
      rock.scale.set(sx, sy, sz);
      rock.position.set(bx, sy * 0.42, bz);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.parent.add(rock);
      this.circleColliders.push({ x: bx, z: bz, r: Math.max(sx, sz) * 0.85 });
    }
  }

  private buildSunbeamsAndFireflies(): void {
    // Soft diagonal golden sunbeam light shafts (matching Video 1 & 2 upper-left rays!)
    this.sunbeamsGroup = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      map: createSunbeamTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    for (const [bx, bz, w] of [
      [-7.5, -2.5, 4.2],
      [-2.5, 1.5, 5.0],
      [3.5, -1.0, 4.5]
    ]) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, 16), beamMat);
      plane.position.set(bx, 6.2, bz);
      plane.rotation.z = -0.48;
      plane.rotation.y = 0.25;
      this.sunbeamsGroup.add(plane);
    }
    this.parent.add(this.sunbeamsGroup);

    // Warm golden fireflies twinkling across the meadow at dusk & night
    const count = 56;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 26;
      pos[i * 3 + 1] = 0.55 + Math.random() * 2.8;
      pos[i * 3 + 2] = 2.0 + (Math.random() - 0.5) * 18;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.fireflies = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xffe88c,
        size: 0.24,
        transparent: true,
        opacity: 0.88,
        depthWrite: false
      })
    );
    this.fireflies.visible = false;
    this.parent.add(this.fireflies);
  }

  private spawnAllAnimals(): void {
    const minX = -7.6;
    const maxX = 7.6;
    const minZ = -5.2;
    const maxZ = 9.2;

    // Exact iconic layout from Videos 1 & 2 + shop favorites!
    // Right-center: 2× Holstein Dairy Cows (with red collar & golden cowbell!)
    this.animals.push(this.factory.createCow(this.parent, 3.8, 2.2, minX, maxX, minZ, maxZ));
    this.animals.push(this.factory.createCow(this.parent, -1.8, -2.6, minX, maxX, minZ, maxZ));

    // Left beside hay feeder: 2× Fluffy Caramel-Faced Sheep (绵羊)
    this.animals.push(this.factory.createSheep(this.parent, -6.2, 0.8, minX, maxX, minZ, maxZ));
    this.animals.push(this.factory.createSheep(this.parent, -4.8, -3.4, minX, maxX, minZ, maxZ));

    // Front-center: 2× Chubby Peach-Pink Piggies (小猪)
    this.animals.push(this.factory.createPig(this.parent, -0.4, 4.2, minX, maxX, minZ, maxZ));
    this.animals.push(this.factory.createPig(this.parent, 4.6, -1.8, minX, maxX, minZ, maxZ));

    // Center: 2× Chubby Snow-White Hens (母鸡 with red comb & fanned tail!)
    this.animals.push(this.factory.createHen(this.parent, -1.6, 0.2, minX, maxX, minZ, maxZ));
    this.animals.push(this.factory.createHen(this.parent, 2.2, 5.4, minX, maxX, minZ, maxZ));

    // Lower-left next to sheep: 2× Warm-Brown Zen Capybaras (水豚)
    this.animals.push(this.factory.createCapybara(this.parent, -4.6, 3.6, minX, maxX, minZ, maxZ));
    this.animals.push(this.factory.createCapybara(this.parent, 5.8, 0.8, minX, maxX, minZ, maxZ));

    // Shop card bonus favorites: 1× White Bunny (兔子) & 1× Cream Alpaca (羊驼)
    this.animals.push(this.factory.createBunny(this.parent, -3.2, 6.2, minX, maxX, minZ, maxZ));
    this.animals.push(this.factory.createAlpaca(this.parent, 1.6, -3.8, minX, maxX, minZ, maxZ));
  }
}
