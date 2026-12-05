import * as THREE from 'three';
import { TimeOfDay } from '../types';
import { DetailedAnimal, FarmAnimalsFactory } from './FarmAnimalsBuilder';
import { CoveFoliageVariant, createFoliageMassAsset } from './FoliageMassDecor';
import { createPainterlyRockTexture, fbm3D } from './ProceduralArt';
import { createDefaultFarmPlacements, FarmPlacementRecord } from '../farm/FarmData';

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
// PAINTERLY STORYBOOK CANVAS TEXTURES (ROOF TILES, WATER, WOOD, STRAW, SIGNS)
// ============================================================================

function createSunlitMeadowGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 250);
  grad.addColorStop(0, 'rgba(176, 224, 96, 0.45)');
  grad.addColorStop(0.6, 'rgba(146, 208, 84, 0.26)');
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

function createPenSignTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff9eb';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 128, 24);
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.fillStyle = '#3b2618';
  ctx.font = '800 44px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 74);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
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
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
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
  g.addColorStop(0, 'rgba(255, 246, 200, 0.22)');
  g.addColorStop(0.55, 'rgba(255, 242, 185, 0.10)');
  g.addColorStop(1, 'rgba(255, 242, 185, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);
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

interface PenGate {
  penX: number;
  penZ: number;
  penRotY: number;
  localGateX: number;
  northLeaf: THREE.Group;
  southLeaf: THREE.Group;
  isOpen: boolean;
  swingSign: 1 | -1; // +1 swings local +X (outward), -1 swings local -X (inward)
  curAngle: number;
  angVel: number;
  closeTimer: number;
}

interface RotatedPenCollider {
  cx: number;
  cz: number;
  rotY: number;
  localBoxes: FarmPenBoxCollider[];
}

/**
 * Dynamic Storybook Cozy Animal Sanctuary (`FarmLivestockManager`):
 * Renders all placed animal pens (`FarmPlacementRecord[]`) at arbitrary `(x, z, rotation_y)`
 * with auto-opening bidirectional double wooden ranch gates, rotated fence colliders, and
 * configurable animal counts (`0..8` per pen), synchronized with Supabase & Admin Portal!
 */
export class FarmLivestockManager {
  public readonly pensRoot = new THREE.Group();
  private readonly factory = new FarmAnimalsFactory();
  private readonly animals: DetailedAnimal[] = [];
  private readonly gates: PenGate[] = [];
  private readonly penColliders: RotatedPenCollider[] = [];
  private readonly glowMats: THREE.MeshStandardMaterial[] = [];
  private readonly penGlowMats: THREE.MeshStandardMaterial[] = [];
  private cottageWindmillHub!: THREE.Group;
  private cottageLight!: THREE.PointLight;
  private cottageDoorRing!: THREE.Mesh;
  private cottageDoorRingMat!: THREE.MeshBasicMaterial;
  private waterTex!: THREE.CanvasTexture;
  private fireflies!: THREE.Points;
  private sunbeamsGroup!: THREE.Group;
  private readonly tmpWorldPos = new THREE.Vector3();

  // Shared pen materials (created once so dynamic rebuildPens() is ultra-fast < 2ms!)
  private woodTex!: THREE.CanvasTexture;
  private postMat!: THREE.MeshStandardMaterial;
  private railMat!: THREE.MeshStandardMaterial;
  private warmWoodMat!: THREE.MeshStandardMaterial;
  private darkWoodMat!: THREE.MeshStandardMaterial;
  private roofTileMat!: THREE.MeshStandardMaterial;
  private strawMat!: THREE.MeshStandardMaterial;
  private stoneRimMat!: THREE.MeshStandardMaterial;
  private skyWaterMat!: THREE.MeshStandardMaterial;
  private gateWoodMat!: THREE.MeshStandardMaterial;
  private gateBraceMat!: THREE.MeshStandardMaterial;
  private ironHardwareMat!: THREE.MeshStandardMaterial;
  private brassLatchMat!: THREE.MeshStandardMaterial;

  constructor(
    private readonly parent: THREE.Group,
    private readonly boxColliders: FarmPenBoxCollider[],
    private readonly circleColliders: FarmPenCircleCollider[]
  ) {
    this.waterTex = createSparklingWaterTexture();
    this.initSharedPenMaterials();
    this.pensRoot.name = 'FarmDynamicPensRoot';
    this.parent.add(this.pensRoot);

    this.buildMeadowAndWildflowers();
    this.rebuildPens(createDefaultFarmPlacements().filter((r) => r.item_type === 'pen'));
    this.buildWindmillCottageAndPlaza();
    this.buildGnarledTreesAndBoulders();
    this.buildSunbeamsAndFireflies();
  }

  private initSharedPenMaterials(): void {
    this.woodTex = createCreamWoodTexture();
    this.postMat = new THREE.MeshStandardMaterial({ map: this.woodTex, color: 0xf9f3e3, roughness: 0.80 });
    this.railMat = new THREE.MeshStandardMaterial({ map: this.woodTex, color: 0xf1e6cc, roughness: 0.82 });
    this.warmWoodMat = new THREE.MeshStandardMaterial({ color: 0xb67d4b, roughness: 0.82 });
    this.darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x7a4c28, roughness: 0.85 });
    this.roofTileMat = new THREE.MeshStandardMaterial({ map: createTerracottaRoofTexture(), roughness: 0.72 });
    this.strawMat = new THREE.MeshStandardMaterial({ map: createWovenStrawTexture(), roughness: 0.94 });
    this.stoneRimMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ec, roughness: 0.78 });
    this.skyWaterMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      emissive: 0x1e6b8a,
      emissiveIntensity: 0.22,
      roughness: 0.18
    });
    this.gateWoodMat = new THREE.MeshStandardMaterial({ map: this.woodTex, color: 0xdca76d, roughness: 0.78 });
    this.gateBraceMat = new THREE.MeshStandardMaterial({ map: this.woodTex, color: 0x9b6434, roughness: 0.82 });
    this.ironHardwareMat = new THREE.MeshStandardMaterial({ color: 0x28303a, roughness: 0.42, metalness: 0.68 });
    this.brassLatchMat = new THREE.MeshStandardMaterial({ color: 0xd4a442, roughness: 0.35, metalness: 0.72 });
  }

  public getAnimalColliders(): FarmPenCircleCollider[] {
    const out: FarmPenCircleCollider[] = [];
    for (const a of this.animals) {
      a.group.getWorldPosition(this.tmpWorldPos);
      out.push({
        x: this.tmpWorldPos.x,
        z: this.tmpWorldPos.z,
        r: a.radius * 0.82
      });
    }
    return out;
  }

  /**
   * Resolves player movement against all currently placed rotated pen fences & interior coops/hutches!
   */
  public resolvePenCollisions(x: number, z: number, radius: number): { x: number; z: number } {
    let rx = x;
    let rz = z;
    for (const pc of this.penColliders) {
      const cosR = Math.cos(pc.rotY);
      const sinR = Math.sin(pc.rotY);
      const dxW = rx - pc.cx;
      const dzW = rz - pc.cz;
      let lx = dxW * cosR - dzW * sinR;
      let lz = dxW * sinR + dzW * cosR;

      let hit = false;
      for (const b of pc.localBoxes) {
        const dx = lx - b.cx;
        const dz = lz - b.cz;
        const ox = b.hx + radius - Math.abs(dx);
        const oz = b.hz + radius - Math.abs(dz);
        if (ox > 0 && oz > 0) {
          hit = true;
          if (ox < oz) lx += dx >= 0 ? ox : -ox;
          else lz += dz >= 0 ? oz : -oz;
        }
      }
      if (hit) {
        rx = pc.cx + lx * cosR + lz * sinR;
        rz = pc.cz - lx * sinR + lz * cosR;
      }
    }
    return { x: rx, z: rz };
  }

  public update(
    dt: number,
    elapsed: number,
    tod: TimeOfDay,
    isRain: boolean,
    actorPositions?: { x: number; z: number }[]
  ): void {
    const safeDt = Math.min(dt, 0.05);

    // Proximity-driven bidirectional swinging ranch gates working at ANY pen rotation!
    for (const gate of this.gates) {
      let openerLocalX: number | null = null;
      let someoneInKeepOpenZone = false;

      if (actorPositions) {
        const cosR = Math.cos(gate.penRotY);
        const sinR = Math.sin(gate.penRotY);
        for (const p of actorPositions) {
          const dxW = p.x - gate.penX;
          const dzW = p.z - gate.penZ;
          const lx = dxW * cosR - dzW * sinR;
          const lz = dxW * sinR + dzW * cosR;
          const dx = Math.abs(lx - gate.localGateX);
          const dz = Math.abs(lz);
          if (dx < 2.05 && dz < 1.65) {
            openerLocalX = lx;
            someoneInKeepOpenZone = true;
            break;
          }
          if (gate.isOpen && dx < 2.55 && dz < 2.05) {
            someoneInKeepOpenZone = true;
          }
        }
      }

      if (!gate.isOpen && openerLocalX !== null) {
        gate.swingSign = openerLocalX >= gate.localGateX ? -1 : 1;
        gate.isOpen = true;
        gate.closeTimer = 0.42;
      } else if (gate.isOpen) {
        if (someoneInKeepOpenZone) {
          gate.closeTimer = 0.42;
        } else {
          gate.closeTimer -= safeDt;
          if (gate.closeTimer <= 0) {
            gate.isOpen = false;
          }
        }
      }

      const targetAngle = gate.isOpen ? gate.swingSign * 1.46 : 0;
      const stiffness = gate.isOpen ? 82.0 : 42.0;
      const damping = gate.isOpen ? 13.8 : 10.2;
      const accel = (targetAngle - gate.curAngle) * stiffness - gate.angVel * damping;
      gate.angVel += accel * safeDt;
      gate.curAngle += gate.angVel * safeDt;
      if (!gate.isOpen && Math.abs(gate.curAngle) < 0.002 && Math.abs(gate.angVel) < 0.005) {
        gate.curAngle = 0;
        gate.angVel = 0;
      }

      gate.northLeaf.rotation.y = gate.curAngle;
      gate.southLeaf.rotation.y = -gate.curAngle;
    }

    if (this.cottageWindmillHub) {
      this.cottageWindmillHub.rotation.z -= safeDt * (isRain ? 1.05 : 0.48);
    }
    if (this.cottageDoorRing && this.cottageDoorRingMat) {
      const pulse = 0.56 + 0.34 * Math.sin(elapsed * 3.2);
      this.cottageDoorRingMat.opacity = pulse;
      const sc = 1.0 + Math.sin(elapsed * 3.2) * 0.05;
      this.cottageDoorRing.scale.set(sc, sc, 1);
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
    for (const mat of this.penGlowMats) {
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

  private buildMeadowAndWildflowers(): void {
    // Seamless radial sunlit meadow glow across the sanctuary
    const sunGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 30),
      new THREE.MeshBasicMaterial({
        map: createSunlitMeadowGlowTexture(),
        transparent: true,
        depthWrite: false
      })
    );
    sunGlow.rotation.x = -Math.PI / 2;
    sunGlow.position.set(0, 0.018, 3.0);
    this.parent.add(sunGlow);

    // Textured natural garden stepping-stone walkway down the central lane (x = 0, z = -10..14)
    const rockTex = createPainterlyRockTexture();
    const stoneMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      color: 0xe9e2d4,
      roughness: 0.86
    });
    for (let z = -9.5; z <= 13.5; z += 1.75) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.68, 0.06, 12), stoneMat);
      st.scale.set(1.25 + Math.sin(z * 2.1) * 0.1, 1, 0.82 + Math.cos(z * 1.7) * 0.08);
      st.position.set(Math.sin(z * 1.3) * 0.24, 0.022, z);
      st.rotation.y = Math.sin(z * 3.1) * 0.35;
      st.receiveShadow = true;
      this.parent.add(st);
    }

    // Soft white & yellow wildflowers scattered across the meadow (smooth, zero spikes!)
    const dummy = new THREE.Object3D();
    const flowerCount = 175;
    const petalGeo = new THREE.SphereGeometry(0.08, 7, 5);
    petalGeo.scale(1.3, 0.35, 1.3);
    const flowerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const flowers = new THREE.InstancedMesh(petalGeo, flowerMat, flowerCount);
    const fCol = new THREE.Color();
    const palette = [0xffffff, 0xfff8dc, 0xfef08a, 0xfde047, 0xffd6e7];
    let placed = 0;
    for (let i = 0; i < 300 && placed < flowerCount; i++) {
      const rx = ((Math.sin(i * 39.17 + 4.1) * 29173.3) % 1 + 1) % 1;
      const rz = ((Math.sin(i * 91.53 + 2.3) * 19283.7) % 1 + 1) % 1;
      const fx = (rx - 0.5) * 52.0;
      const fz = 3.0 + (rz - 0.5) * 22.0;
      if (Math.abs(fx) < 1.6) continue; // Keep central stepping stones clean
      dummy.position.set(fx, 0.05, fz);
      dummy.rotation.set(0, rx * Math.PI, 0);
      dummy.scale.setScalar(0.72 + (placed % 4) * 0.16);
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
  }

  /**
   * Dynamically rebuilds all placed animal pens (`!rec.stored`) from `FarmPlacementRecord[]`,
   * supporting arbitrary `(x, z, rotation_y)`, custom dimensions, custom labels, & dynamic animal counts!
   */
  public rebuildPens(penRecords: FarmPlacementRecord[]): void {
    while (this.pensRoot.children.length > 0) {
      this.pensRoot.remove(this.pensRoot.children[0]);
    }
    this.animals.length = 0;
    this.gates.length = 0;
    this.penColliders.length = 0;
    this.penGlowMats.length = 0;

    const placedPens = penRecords.filter((r) => r.item_type === 'pen' && !r.stored);

    for (const rec of placedPens) {
      const penGroup = new THREE.Group();
      penGroup.position.set(rec.x, 0, rec.z);
      penGroup.rotation.y = rec.rotation_y;
      penGroup.userData.farmPlacementId = rec.id;

      const localBoxes: FarmPenBoxCollider[] = [];
      const hw = Math.max(3.2, (rec.width || 10.5) * 0.5);
      const hd = Math.max(3.0, (rec.depth || 9.0) * 0.5);
      const gateHalf = Math.min(1.35, hd * 0.42);

      // Subtle invisible clickable floor proxy so clicking anywhere inside the pen selects it in Build Mode!
      const hitFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(hw * 2, hd * 2),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitFloor.rotation.x = -Math.PI * 0.5;
      hitFloor.position.y = 0.05;
      hitFloor.userData.farmPlacementId = rec.id;
      penGroup.add(hitFloor);

      const addLantern = (x: number, y: number, z: number) => {
        const capMat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.78 });
        const glowMat = new THREE.MeshStandardMaterial({
          color: 0xfff5cc,
          emissive: 0xffb347,
          emissiveIntensity: 0.75,
          roughness: 0.22
        });
        this.penGlowMats.push(glowMat);
        const lg = new THREE.Group();
        lg.position.set(x, y, z);
        const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.22, 8), glowMat);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 8), capMat);
        roof.position.y = 0.16;
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 8), capMat);
        base.position.y = -0.12;
        lg.add(glass, roof, base);
        penGroup.add(lg);
      };

      const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 0.2) return;
        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        const yaw = Math.atan2(dx, dz);

        for (const ry of [0.34, 0.70]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, len), this.railMat);
          rail.position.set(mx, ry, mz);
          rail.rotation.y = yaw;
          rail.castShadow = true;
          rail.receiveShadow = true;
          penGroup.add(rail);
        }

        const posts = Math.max(2, Math.round(len / 2.2) + 1);
        for (let i = 0; i < posts; i++) {
          const t = i / (posts - 1);
          const px = x1 + dx * t;
          const pz = z1 + dz * t;
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.96, 0.18), this.postMat);
          post.position.set(px, 0.48, pz);
          post.castShadow = true;
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.22), this.postMat);
          cap.position.set(px, 0.98, pz);
          penGroup.add(post, cap);
        }

        if (Math.abs(dx) >= Math.abs(dz)) {
          localBoxes.push({ cx: mx, cz: mz, hx: len * 0.5 + 0.12, hz: 0.28 });
        } else {
          localBoxes.push({ cx: mx, cz: mz, hx: 0.28, hz: len * 0.5 + 0.12 });
        }
      };

      const addPenGate = (gateX: number) => {
        const hingeOffset = gateHalf - 0.09;
        const leafLen = hingeOffset - 0.03;

        const buildLeaf = (dir: 1 | -1): THREE.Group => {
          const pivot = new THREE.Group();
          pivot.position.set(gateX, 0, -dir * hingeOffset);

          const hingeStile = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.86, 0.10), this.gateBraceMat);
          hingeStile.position.set(0, 0.54, dir * 0.05);
          hingeStile.castShadow = true;

          const latchStile = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.86, 0.10), this.gateBraceMat);
          latchStile.position.set(0, 0.54, dir * (leafLen - 0.05));
          latchStile.castShadow = true;

          for (const [ry, rh] of [[0.84, 0.11], [0.54, 0.09], [0.24, 0.11]] as [number, number][]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.085, rh, leafLen), this.gateWoodMat);
            rail.position.set(0, ry, dir * (leafLen * 0.5));
            rail.castShadow = true;
            rail.receiveShadow = true;
            pivot.add(rail);
          }

          const diagLen = Math.hypot(leafLen - 0.14, 0.54);
          const diag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.085, diagLen), this.gateBraceMat);
          diag.position.set(0, 0.54, dir * (leafLen * 0.5));
          diag.rotation.x = -dir * Math.atan2(0.54, leafLen - 0.14);
          diag.castShadow = true;

          for (const hy of [0.84, 0.24]) {
            const strap = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.065, 0.28), this.ironHardwareMat);
            strap.position.set(0, hy, dir * 0.13);
            const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.13, 6), this.ironHardwareMat);
            pin.position.set(0, hy, 0);
            pivot.add(strap, pin);
          }

          const latchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), this.ironHardwareMat);
          latchPlate.position.set(0, 0.68, dir * (leafLen - 0.07));
          const knobL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 6), this.brassLatchMat);
          knobL.position.set(0.08, 0.68, dir * (leafLen - 0.07));
          const knobR = knobL.clone();
          knobR.position.x = -0.08;

          pivot.add(hingeStile, latchStile, diag, latchPlate, knobL, knobR);
          penGroup.add(pivot);
          return pivot;
        };

        const northLeaf = buildLeaf(1);
        const southLeaf = buildLeaf(-1);
        this.gates.push({
          penX: rec.x,
          penZ: rec.z,
          penRotY: rec.rotation_y,
          localGateX: gateX,
          northLeaf,
          southLeaf,
          isOpen: false,
          swingSign: 1,
          curAngle: 0,
          angVel: 0,
          closeTimer: 0
        });
      };

      const addPenSignpost = (x: number, z: number, label: string, accentHex: string) => {
        const sg = new THREE.Group();
        sg.position.set(x, 0, z);
        // Counter-rotate sign board so text stays upright & easy to read at ANY pen rotation!
        sg.rotation.y = -rec.rotation_y;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.55, 8), this.warmWoodMat);
        pole.position.y = 0.78;
        pole.castShadow = true;
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.56, 0.08), this.postMat);
        board.position.set(0, 1.56, 0);
        board.rotation.x = -0.25;
        board.castShadow = true;
        const tex = createPenSignTexture(label, accentHex);
        const faceMat = new THREE.MeshBasicMaterial({ map: tex });
        const front = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 0.52), faceMat);
        front.position.set(0, 1.56, 0.048);
        front.rotation.x = -0.25;
        const back = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 0.52), faceMat);
        back.position.set(0, 1.56, -0.048);
        back.rotation.y = Math.PI;
        back.rotation.x = 0.25;
        sg.add(pole, board, front, back);
        penGroup.add(sg);
      };

      const addHayFeeder = (x: number, z: number, rotY: number) => {
        const f = new THREE.Group();
        f.position.set(x, 0, z);
        f.rotation.y = rotY;
        const bottom = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 0.88), this.railMat);
        bottom.position.y = 0.40;
        bottom.castShadow = true;
        const sideL = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.36, 0.09), this.railMat);
        sideL.position.set(0, 0.58, 0.42);
        sideL.rotation.x = 0.16;
        const sideR = sideL.clone();
        sideR.position.z = -0.42;
        sideR.rotation.x = -0.16;
        const hay = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 0.70), this.strawMat);
        hay.position.y = 0.60;
        for (const lx of [-0.95, 0.95]) {
          const lA = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.62, 0.10), this.warmWoodMat);
          lA.position.set(lx, 0.26, 0);
          lA.rotation.x = 0.46;
          const lB = lA.clone();
          lB.rotation.x = -0.46;
          f.add(lA, lB);
        }
        f.add(bottom, sideL, sideR, hay);
        penGroup.add(f);
      };

      const addWaterTrough = (x: number, z: number, w: number, d: number) => {
        const tg = new THREE.Group();
        tg.position.set(x, 0, z);
        const outer = new THREE.Mesh(new THREE.BoxGeometry(w, 0.38, d), this.stoneRimMat);
        outer.position.y = 0.19;
        outer.castShadow = true;
        outer.receiveShadow = true;
        const water = new THREE.Mesh(new THREE.BoxGeometry(w - 0.28, 0.09, d - 0.28), this.skyWaterMat);
        water.position.y = 0.36;
        tg.add(outer, water);
        penGroup.add(tg);
      };

      const addStrawMat = (x: number, z: number, ry = 0) => {
        const mg = new THREE.Group();
        mg.position.set(x, 0, z);
        mg.rotation.y = ry;
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.07, 0.92), this.strawMat);
        b.position.y = 0.035;
        b.receiveShadow = true;
        const top = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, 0.78), this.strawMat);
        top.position.set(0.03, 0.075, -0.02);
        top.rotation.y = 0.07;
        mg.add(b, top);
        penGroup.add(mg);
      };

      // Build 4 local perimeter fences with double-leaf swinging gate ALWAYS on local `+X` face!
      addFenceSpan(-hw, -hd, hw, -hd);
      addFenceSpan(-hw, hd, hw, hd);
      addFenceSpan(-hw, -hd, -hw, hd);
      addFenceSpan(hw, -hd, hw, -gateHalf);
      addFenceSpan(hw, gateHalf, hw, hd);
      addLantern(hw, 1.16, -gateHalf);
      addLantern(hw, 1.16, gateHalf);
      addPenGate(hw);
      addPenSignpost(hw + 0.12, gateHalf + 1.12, rec.label, rec.accent_color || '#3b82f6');

      const minX = -hw + 2.1;
      const maxX = hw - 1.45;
      const minZ = -hd + 1.85;
      const maxZ = hd - 1.5;

      const sp = rec.species_id;
      const count = Math.max(0, Math.min(8, Math.round(rec.animal_count)));
      const spawnSlot = (idx: number, total: number): [number, number] => {
        if (total <= 1) return [0, 0];
        const ang = (idx / total) * Math.PI * 2 + 0.55;
        const rx = Math.max(0.6, (maxX - minX) * 0.34);
        const rz = Math.max(0.6, (maxZ - minZ) * 0.34);
        const sx = THREE.MathUtils.clamp(Math.cos(ang) * rx, minX + 0.3, maxX - 0.3);
        const sz = THREE.MathUtils.clamp(Math.sin(ang) * rz, minZ + 0.3, maxZ - 0.3);
        return [sx, sz];
      };

      if (sp === 'cow') {
        addHayFeeder(-hw + 1.15, 0, Math.PI * 0.5);
        addWaterTrough(0, -hd + 0.95, 2.3, 1.1);
        addStrawMat(-hw + 2.8, hd - 1.6, 0.15);
        for (let i = 0; i < count; i++) {
          const [ax, az] = spawnSlot(i, count);
          this.animals.push(this.factory.createCow(penGroup, ax, az, minX, maxX, minZ, maxZ));
        }
      } else if (sp === 'pig') {
        addHayFeeder(-hw + 1.15, 0, Math.PI * 0.5);
        addWaterTrough(0, -hd + 0.95, 2.1, 1.05);
        addStrawMat(-hw + 2.8, hd - 1.5, -0.18);
        for (let i = 0; i < count; i++) {
          const [ax, az] = spawnSlot(i, count);
          this.animals.push(this.factory.createPig(penGroup, ax, az, minX, maxX, minZ, maxZ));
        }
      } else if (sp === 'sheep') {
        addHayFeeder(-hw + 1.15, 0, Math.PI * 0.5);
        addWaterTrough(0, -hd + 0.95, 2.1, 1.05);
        addStrawMat(-hw + 2.7, hd - 1.5, 0.12);
        for (let i = 0; i < count; i++) {
          const [ax, az] = spawnSlot(i, count);
          this.animals.push(this.factory.createSheep(penGroup, ax, az, minX, maxX, minZ, maxZ));
        }
      } else if (sp === 'hen') {
        const coop = new THREE.Group();
        coop.position.set(-hw + 2.1, 0, -hd + 1.6);
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.25, 1.6), this.postMat);
        body.position.y = 1.05;
        body.castShadow = true;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.95, 1.05, 4), this.roofTileMat);
        roof.rotation.y = Math.PI * 0.25;
        roof.position.y = 2.18;
        roof.castShadow = true;
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.08), this.darkWoodMat);
        door.position.set(0, 0.76, 0.82);
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 1.15), this.railMat);
        ramp.position.set(0, 0.30, 1.25);
        ramp.rotation.x = 0.42;
        for (const lx of [-1.05, 1.05]) {
          for (const lz of [-0.62, 0.62]) {
            const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 6), this.warmWoodMat);
            l.position.set(lx, 0.22, lz);
            coop.add(l);
          }
        }
        coop.add(body, roof, door, ramp);
        penGroup.add(coop);
        localBoxes.push({ cx: -hw + 2.1, cz: -hd + 1.6, hx: 1.4, hz: 1.0 });

        addWaterTrough(-hw + 1.25, hd - 1.5, 1.35, 1.35);
        addStrawMat(0.8, -hd + 1.6, 0.14);
        const henMinX = minX + 1.0;
        const henMinZ = minZ + 0.5;
        const chickCount = count >= 4 ? 2 : count >= 2 ? 1 : 0;
        const henCount = Math.max(0, count - chickCount);
        for (let i = 0; i < henCount; i++) {
          const [ax, az] = spawnSlot(i, count);
          this.animals.push(
            this.factory.createHen(penGroup, Math.max(henMinX, ax), Math.max(henMinZ, az), henMinX, maxX, henMinZ, maxZ)
          );
        }
        for (let i = 0; i < chickCount; i++) {
          const [ax, az] = spawnSlot(henCount + i, count);
          this.animals.push(
            this.factory.createBabyChick(
              penGroup,
              Math.max(henMinX, ax),
              Math.max(henMinZ, az),
              henMinX,
              maxX,
              henMinZ,
              maxZ
            )
          );
        }
      } else if (sp === 'capy') {
        addWaterTrough(-hw + 1.75, 0, 2.2, 3.4);
        addStrawMat(0.8, -hd + 1.5, -0.15);
        const capyMinX = minX + 1.4;
        for (let i = 0; i < count; i++) {
          const [ax, az] = spawnSlot(i, count);
          this.animals.push(
            this.factory.createCapybara(
              penGroup,
              Math.max(capyMinX, ax),
              az,
              capyMinX,
              maxX,
              minZ,
              maxZ,
              i % 2 === 0
            )
          );
        }
      } else if (sp === 'bunny') {
        const hutch = new THREE.Group();
        hutch.position.set(-hw + 1.8, 0, -hd + 1.4);
        const hBody = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.85, 1.2), this.postMat);
        hBody.position.y = 0.42;
        hBody.castShadow = true;
        const hRoof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 1.45), this.roofTileMat);
        hRoof.position.y = 0.92;
        hRoof.rotation.x = 0.14;
        hRoof.castShadow = true;
        hutch.add(hBody, hRoof);
        penGroup.add(hutch);
        localBoxes.push({ cx: -hw + 1.8, cz: -hd + 1.4, hx: 1.1, hz: 0.75 });

        addWaterTrough(-hw + 1.25, hd - 1.4, 1.25, 1.25);
        addStrawMat(0.8, hd - 1.4, 0.2);
        const bunMinX = minX + 0.6;
        const bunMinZ = minZ + 0.4;
        for (let i = 0; i < count; i++) {
          const [ax, az] = spawnSlot(i, count);
          this.animals.push(
            this.factory.createBunny(penGroup, Math.max(bunMinX, ax), Math.max(bunMinZ, az), bunMinX, maxX, bunMinZ, maxZ)
          );
        }
      } else {
        addHayFeeder(-hw + 1.15, 0, Math.PI * 0.5);
        addWaterTrough(0, -hd + 0.95, 2.0, 1.05);
        addStrawMat(0.8, hd - 1.5, -0.1);
        for (let i = 0; i < count; i++) {
          const [ax, az] = spawnSlot(i, count);
          this.animals.push(this.factory.createAlpaca(penGroup, ax, az, minX, maxX, minZ, maxZ));
        }
      }

      penGroup.traverse((obj) => {
        obj.userData.farmPlacementId = rec.id;
      });

      this.pensRoot.add(penGroup);
      this.penColliders.push({
        cx: rec.x,
        cz: rec.z,
        rotY: rec.rotation_y,
        localBoxes
      });
    }
  }

  private buildWindmillCottageAndPlaza(): void {
    // Fairytale Windmill Cottage, Striped Farm Stall & TWO Sunflower Carts crowning the North end of the central avenue!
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
    cottage.position.set(5.4, 0, -14.2);
    cottage.rotation.y = -0.18;

    const baseStone = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.8, 5.6), stoneMat);
    baseStone.position.y = 0.4;
    baseStone.castShadow = true;
    const walls = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.6, 5.2), stuccoMat);
    walls.position.y = 2.5;
    walls.castShadow = true;
    walls.receiveShadow = true;
    cottage.add(baseStone, walls);

    for (const cx of [-3.18, 3.18]) {
      for (const cz of [-2.58, 2.58]) {
        const timber = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.7, 0.24), trimWoodMat);
        timber.position.set(cx, 2.5, cz);
        cottage.add(timber);
      }
    }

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
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.9), brickMat);
    chimney.position.set(2.1, 6.1, -1.1);
    chimney.castShadow = true;
    const chimneyRim = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 1.1), creamTrimMat);
    chimneyRim.position.set(2.1, 7.25, -1.1);
    cottage.add(roofL, roofR, gable, ridge, chimney, chimneyRim);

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

    // Glowing golden entrance portal ring on top of the stone porch step + warm wooden sign ("🏠 VÀO NHÀ (E)")
    this.cottageDoorRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.cottageDoorRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.62, 24), this.cottageDoorRingMat);
    this.cottageDoorRing.rotation.x = -Math.PI / 2;
    this.cottageDoorRing.position.set(0, 0.235, 3.30);

    const doorSignMat = new THREE.MeshBasicMaterial({
      map: createPenSignTexture('🏠 NHÀ NÔNG TRẠI', '#d97706')
    });
    const doorSign = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.46), doorSignMat);
    doorSign.position.set(0, 3.50, 3.12);

    cottage.add(doorArch, doorWood, doorWin, porchRoof, step, this.cottageDoorRing, doorSign);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4ca64c, roughness: 0.8 });
    const yellowBloom = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
    const redBloom = new THREE.MeshStandardMaterial({ color: 0xf87171, roughness: 0.6 });
    for (const wx of [-2.05, 2.05]) {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.25, 0.18), trimWoodMat);
      wf.position.set(wx, 2.32, 2.62);
      const wg = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.0, 0.22), winGlowMat);
      wg.position.set(wx, 2.32, 2.64);
      const mV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.02, 0.26), creamTrimMat);
      mV.position.set(wx, 2.32, 2.65);
      const mH = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 0.26), creamTrimMat);
      mH.position.set(wx, 2.32, 2.65);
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

    const atticFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.20, 14), trimWoodMat);
    atticFrame.rotation.x = Math.PI * 0.5;
    atticFrame.position.set(0, 4.92, 2.58);
    const atticGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.24, 14), winGlowMat);
    atticGlow.rotation.x = Math.PI * 0.5;
    atticGlow.position.set(0, 4.92, 2.60);
    cottage.add(atticFrame, atticGlow);

    // Attached Windmill Tower + 4 Wooden-Lattice Cloth Sails (positioned cleanly clear of cottage gable roof!)
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 2.05, 6.8, 12), stuccoMat);
    tower.position.set(-3.35, 3.4, 1.25);
    tower.castShadow = true;
    const towerBand = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.62, 0.34, 12), trimWoodMat);
    towerBand.position.set(-3.35, 5.85, 1.25);
    const towerCap = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.9, 12), roofTileMat);
    towerCap.position.set(-3.35, 7.75, 1.25);
    towerCap.castShadow = true;
    cottage.add(tower, towerBand, towerCap);

    this.cottageWindmillHub = new THREE.Group();
    this.cottageWindmillHub.position.set(-3.35, 5.65, 2.95);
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

    this.cottageLight = new THREE.PointLight(0xffb454, 0.7, 28, 1.5);
    this.cottageLight.position.set(0, 3.2, 4.5);
    cottage.add(this.cottageLight);
    this.parent.add(cottage);
    // Keep front stone porch step (`world ≈ 4.82, -11.00`) 100% walkable so players can step right up to the front door!
    this.boxColliders.push({ cx: 5.4, cz: -14.70, hx: 4.05, hz: 2.75 });

    // Striped-Awning Farm Stall left of Cottage
    const stand = new THREE.Group();
    stand.position.set(-2.4, 0, -13.2);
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
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.72 });
    for (let k = 0; k < 4; k++) {
      const veg = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), k < 2 ? carrotMat : cabMat);
      veg.position.set(-0.9 + k * 0.58, 1.08, 0.1);
      stand.add(veg);
    }
    this.parent.add(stand);
    this.boxColliders.push({ cx: -2.4, cz: -13.2, hx: 1.8, hz: 0.9 });

    // TWO Multi-Petal Sunflower & Daisy Carts along the North garden lane!
    const warmWoodMat = new THREE.MeshStandardMaterial({ color: 0xb67d4b, roughness: 0.82 });
    const sunPetalMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    const sunCenterMat = new THREE.MeshStandardMaterial({ color: 0x6b3b14, roughness: 0.85 });
    const daisyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f8f3b, roughness: 0.85 });

    const addSunflowerCart = (x: number, z: number, rotY: number) => {
      const cart = new THREE.Group();
      cart.position.set(x, 0, z);
      cart.rotation.y = rotY;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.56, 1.18), warmWoodMat);
      bed.position.y = 0.68;
      bed.castShadow = true;
      const soilBed = new THREE.Mesh(
        new THREE.BoxGeometry(1.86, 0.12, 1.0),
        new THREE.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.95 })
      );
      soilBed.position.y = 0.94;
      cart.add(bed, soilBed);
      for (const [wx, wz] of [[-0.65, 0.62], [0.65, 0.62], [-0.65, -0.62], [0.65, -0.62]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 14), darkWoodMat);
        w.rotation.x = Math.PI * 0.5;
        w.position.set(wx, 0.32, wz);
        w.castShadow = true;
        cart.add(w);
      }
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
    addSunflowerCart(-8.2, -9.8, 0.22);
    addSunflowerCart(-5.2, -10.0, -0.14);
  }

  private buildGnarledTreesAndBoulders(): void {
    // Realistic GPU-wind-animated hero trees framing the Windmill Cottage & animal pens (100% clear of Barn, Hay Bales & all 7 pens!)
    const heroTrees: [number, number, CoveFoliageVariant, number, number, boolean][] = [
      [-15.2, -21.8, 'ghibli-cloud-oak', 8.2, 0, true],
      [-9.8, -17.4, 'sakura-bonsai', 7.2, 0, true],
      [15.4, -14.8, 'painterly-oak', 8.8, 0, true],
      [30.5, -8.5, 'maple-autumn', 7.8, 0, false],
      [30.8, 4.5, 'meadow-birch', 8.0, 0, false],
      [-30.8, 4.5, 'painterly-oak', 7.8, 1, false],
      [-24.4, -5.2, 'willow-hero', 8.2, 0, true]
    ];
    for (let i = 0; i < heroTrees.length; i++) {
      const [tx, tz, variant, height, vIdx, isHero] = heroTrees[i];
      const tr = createFoliageMassAsset(variant, vIdx, height, isHero);
      tr.position.set(tx, 0, tz);
      tr.rotation.y = i * 1.37;
      this.parent.add(tr);
      this.circleColliders.push({ x: tx, z: tz, r: variant === 'willow-hero' ? 1.15 : 0.95 });
    }

    // Sculpted mossy granite boulders with tucked ferns & hydrangeas flanking the North plaza
    const rockTex = createPainterlyRockTexture();
    const boulderMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      color: 0xd8d5cb,
      roughness: 0.90,
      metalness: 0.04
    });
    const makeSculptedRock = (seed: number) => {
      const geo = new THREE.IcosahedronGeometry(1.0, 2);
      const pos = geo.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const vx = pos.getX(k);
        const vy = pos.getY(k);
        const vz = pos.getZ(k);
        const n = fbm3D(vx * 1.6 + seed, vy * 1.6, vz * 1.6 - seed, 3);
        const d = 0.84 + n * 0.34;
        pos.setXYZ(k, vx * d, vy * d, vz * d);
      }
      geo.computeVertexNormals();
      return geo;
    };
    const boulderSpecs: [number, number, number, number, number][] = [
      [-12.2, -11.5, 1.85, 0.86, 1.38],
      [12.2, -11.8, 1.95, 0.94, 1.48]
    ];
    boulderSpecs.forEach(([bx, bz, sx, sy, sz], idx) => {
      const rock = new THREE.Mesh(makeSculptedRock(idx * 7.3 + 2.1), boulderMat);
      rock.scale.set(sx, sy, sz);
      rock.position.set(bx, sy * 0.42, bz);
      rock.rotation.y = idx * 1.8;
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.parent.add(rock);
      this.circleColliders.push({ x: bx, z: bz, r: Math.max(sx, sz) * 0.82 });

      const fern = createFoliageMassAsset('fern-clump', idx % 2, 0.95, false);
      fern.position.set(bx + (idx === 0 ? 1.55 : -1.55), 0, bz + 0.72);
      fern.rotation.y = idx * 2.1;
      this.parent.add(fern);

      const hyd = createFoliageMassAsset('hydrangea-bush', idx % 2, 0.82, false);
      hyd.position.set(bx + (idx === 0 ? -1.45 : 1.45), 0, bz + 0.55);
      this.parent.add(hyd);
    });
  }

  private buildSunbeamsAndFireflies(): void {
    this.sunbeamsGroup = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      map: createSunbeamTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    for (const [bx, bz, w] of [
      [-9.5, 2.0, 4.8],
      [-1.5, 5.5, 5.2],
      [7.5, 1.5, 4.8]
    ]) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, 16), beamMat);
      plane.position.set(bx, 6.2, bz);
      plane.rotation.z = -0.48;
      plane.rotation.y = 0.25;
      this.sunbeamsGroup.add(plane);
    }
    this.parent.add(this.sunbeamsGroup);

    const count = 68;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 52;
      pos[i * 3 + 1] = 0.55 + Math.random() * 2.8;
      pos[i * 3 + 2] = 2.0 + (Math.random() - 0.5) * 24;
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
}
