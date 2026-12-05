import * as THREE from 'three';
import { TimeOfDay, WeatherMode } from '../types';
import { FarmLivestockManager } from './FarmLivestockBuilder';
import {
  CoveFoliageVariant,
  createFoliageMassAsset,
  updateFoliageMassWind
} from './FoliageMassDecor';
import {
  createPainterlyRockTexture,
  createRoofShingleTexture,
  createWatercolorLilyPadTexture,
  createWoodPlankTexture,
  createWovenStrawTexture,
  fbm3D
} from './ProceduralArt';
import {
  computeCropGrowth,
  createDefaultFarmPlacements,
  DEFAULT_FARM_CATALOG,
  FarmCatalogItem,
  FarmCropStage,
  FarmCropType,
  FarmHarvestBag,
  FarmPlacementRecord,
  getCropMeta,
  getPenMeta
} from '../farm/FarmData';

interface FarmBoxCollider {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
}

interface FarmCircleCollider {
  x: number;
  z: number;
  r: number;
}

interface FarmButterfly {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  cx: number;
  cz: number;
  radius: number;
  baseY: number;
  speed: number;
  phase: number;
}

interface FarmParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface GhostPlacementSession {
  mode: 'move' | 'deploy' | 'new';
  record: FarmPlacementRecord;
  cursorX: number;
  cursorZ: number;
  valid: boolean;
}

// ============================================================================
// PROCEDURAL REALISTIC COUNTRYSIDE PBR TEXTURES
// ============================================================================

function createFarmPathTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c49f74';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle sunlit warm dirt & packed earth variation
  for (let i = 0; i < 48; i++) {
    const x = (i * 113) % 512;
    const y = (i * 179) % 512;
    const r = 32 + (i % 5) * 18;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(222, 194, 154, 0.28)' : 'rgba(146, 108, 70, 0.24)');
    g.addColorStop(1, 'rgba(196, 159, 116, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smooth river pebbles & fine gravel grit
  for (let i = 0; i < 540; i++) {
    const x = (i * 67 + (i % 7) * 13) % 496 + 8;
    const y = (i * 109 + (i % 5) * 19) % 496 + 8;
    const rx = 3.2 + (i % 6) * 1.4;
    const ry = 2.4 + (i % 4) * 1.1;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(218, 200, 174, 0.72)'
        : i % 4 === 1
          ? 'rgba(154, 122, 86, 0.65)'
          : i % 4 === 2
            ? 'rgba(128, 100, 72, 0.55)'
            : 'rgba(186, 168, 142, 0.62)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (i % 7) * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFarmGrassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  // Rich painterly natural sunlit countryside meadow base
  ctx.fillStyle = '#539940';
  ctx.fillRect(0, 0, 1024, 1024);

  // Broad organic sunlit chartreuse, deep clover-moss & warm olive washes
  for (let i = 0; i < 140; i++) {
    const x = (i * 173) % 1024;
    const y = (i * 257) % 1024;
    const r = 56 + (i % 6) * 28;
    const grad = ctx.createRadialGradient(x, y, 8, x, y, r);
    const kind = i % 3;
    if (kind === 0) {
      grad.addColorStop(0, 'rgba(146, 208, 86, 0.28)');
      grad.addColorStop(1, 'rgba(146, 208, 86, 0.0)');
    } else if (kind === 1) {
      grad.addColorStop(0, 'rgba(44, 104, 46, 0.26)');
      grad.addColorStop(1, 'rgba(44, 104, 46, 0.0)');
    } else {
      grad.addColorStop(0, 'rgba(114, 166, 68, 0.22)');
      grad.addColorStop(1, 'rgba(114, 166, 68, 0.0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine directional grass-blade strokes & clover flecks for realistic ground texture
  for (let i = 0; i < 4200; i++) {
    const x = (i * 131 + (i % 11) * 19) % 1024;
    const y = (i * 227 + (i % 7) * 23) % 1024;
    const len = 7 + (i % 9);
    const tilt = ((i % 5) - 2) * 1.1;
    ctx.strokeStyle =
      i % 5 === 0
        ? 'rgba(176, 230, 104, 0.28)'
        : i % 5 === 1
          ? 'rgba(38, 86, 38, 0.24)'
          : i % 5 === 2
            ? 'rgba(120, 186, 72, 0.22)'
            : 'rgba(64, 128, 48, 0.20)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + tilt, y - len);
    ctx.stroke();
  }

  // Subtle tiny meadow clover clusters & dappled golden pollen flecks
  for (let i = 0; i < 360; i++) {
    const x = (i * 197 + 41) % 1024;
    const y = (i * 313 + 73) % 1024;
    ctx.fillStyle = i % 6 === 0 ? 'rgba(255, 250, 210, 0.28)' : 'rgba(68, 132, 54, 0.26)';
    ctx.beginPath();
    ctx.arc(x, y, 2.2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBarnPlankTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a93227';
  ctx.fillRect(0, 0, 512, 512);

  const plankCount = 16;
  const pw = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const x = i * pw;
    const shade = (i % 3 === 0 ? 10 : i % 3 === 1 ? -8 : 2);
    ctx.fillStyle = `rgb(${172 + shade}, ${50 + Math.round(shade * 0.4)}, ${40 + Math.round(shade * 0.3)})`;
    ctx.fillRect(x + 2, 0, pw - 4, 512);

    // Subtle vertical wood grain streaks
    for (let g = 0; g < 10; g++) {
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(72, 16, 12, 0.16)' : 'rgba(235, 130, 110, 0.10)';
      ctx.lineWidth = 1.5;
      const gx = x + 4 + ((g * 9 + i * 5) % Math.max(4, Math.floor(pw - 8)));
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx + Math.sin(i + g) * 2.5, 512);
      ctx.stroke();
    }

    // Recessed dark plank seam & highlight edge
    ctx.fillStyle = 'rgba(42, 10, 8, 0.55)';
    ctx.fillRect(x, 0, 2.5, 512);
    ctx.fillStyle = 'rgba(255, 190, 175, 0.12)';
    ctx.fillRect(x + 2.5, 0, 1.5, 512);
  }

  // Subtle horizontal weathered bottom dust gradient
  const dust = ctx.createLinearGradient(0, 400, 0, 512);
  dust.addColorStop(0, 'rgba(92, 66, 46, 0)');
  dust.addColorStop(1, 'rgba(92, 66, 46, 0.24)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, 400, 512, 112);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCorrugatedMetalTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d4d9df';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal galvanized sheet seams & subtle vertical corrugation
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(95,108,124,0.16)';
    ctx.fillRect(x, 0, 4, 256);
  }
  for (let y = 0; y < 256; y += 64) {
    ctx.fillStyle = 'rgba(70, 82, 96, 0.45)';
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.fillRect(0, y + 3, 256, 2);
    // Tiny rivets along seam
    ctx.fillStyle = 'rgba(55, 65, 80, 0.5)';
    for (let rx = 12; rx < 256; rx += 24) {
      ctx.beginPath();
      ctx.arc(rx, y + 8, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFurrowedSoilTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4e3523';
  ctx.fillRect(0, 0, 256, 256);

  // Tilled garden soil rows
  for (let row = 0; row < 6; row++) {
    const y = row * (256 / 6);
    const g = ctx.createLinearGradient(0, y, 0, y + 42);
    g.addColorStop(0, '#3a2617');
    g.addColorStop(0.45, '#65462f');
    g.addColorStop(0.65, '#593c26');
    g.addColorStop(1, '#392517');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, 256, 44);
  }
  // Organic soil clods
  for (let i = 0; i < 320; i++) {
    const x = (i * 59) % 256;
    const y = (i * 97) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(34, 20, 12, 0.35)' : 'rgba(116, 84, 58, 0.30)';
    ctx.beginPath();
    ctx.arc(x, y, 1.8 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPondWaterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 256);
  grad.addColorStop(0, '#2a9db8');
  grad.addColorStop(0.55, '#3cb5cf');
  grad.addColorStop(1, '#58cad8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Luminous sunlit caustic ripples
  for (let i = 0; i < 28; i++) {
    const x = (i * 83) % 440 + 36;
    const y = (i * 127) % 440 + 36;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(232, 252, 255, 0.42)' : 'rgba(182, 240, 252, 0.28)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(x, y, 26 + (i % 18), 10 + (i % 8), (i % 5) * 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignboardTexture(title: string, subtitle: string, bgHex: string, borderHex: string): THREE.CanvasTexture {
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
 * Dedicated 3D Countryside Farm Sanctuary (`/nongtrai`):
 * - Sculpted 360° rolling countryside valley hills & dense multi-species surrounding forest
 * - Detailed Red Gambrel Barn, Galvanized Grain Silo, Windmill Cottage & Tranquil Willow Farm Pond
 * - 7 dedicated cream-fenced animal pens with lively animated farm animals
 * - 12 rich raised organic crop beds (pumpkins, cabbages, carrots, wheat, sunflowers, berries) + Scarecrow
 * - GPU-wind-animated trees, flowering hedges, ferns, meadow grass tufts, drifting clouds & butterflies
 */
export class FarmWorldScene {
  public readonly group = new THREE.Group();
  private readonly boxColliders: FarmBoxCollider[] = [];
  private readonly circleColliders: FarmCircleCollider[] = [];
  private livestock!: FarmLivestockManager;
  private exitPortalRing!: THREE.Mesh;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private pondWaterTex!: THREE.CanvasTexture;
  private readonly lanternGlowMats: THREE.MeshStandardMaterial[] = [];
  private readonly lanternLights: THREE.PointLight[] = [];
  private readonly clouds: { group: THREE.Group; speed: number; baseY: number; phase: number }[] = [];
  private readonly butterflies: FarmButterfly[] = [];
  private readonly grassWindUniforms = {
    uGrassTime: { value: 0 },
    uGrassStrength: { value: 0.08 }
  };
  private readonly skyColor = new THREE.Color(0xbce6ff);

  private readonly exitGateZ = 24.5;
  private readonly halfExtent = 34.0;

  // Dynamic Farm Data, 5-Stage Crop Growth, Harvesting & 3D Build Mode State
  public catalog: FarmCatalogItem[] = [...DEFAULT_FARM_CATALOG];
  public placements: FarmPlacementRecord[] = createDefaultFarmPlacements();
  public harvestBag: FarmHarvestBag = {
    coins: 0,
    totalHarvested: 0,
    byCrop: { pumpkin: 0, cabbage: 0, wheat: 0, berry: 0 }
  };
  public buildMode = false;
  public selectedPlacementId: string | null = null;
  public ghostSession: GhostPlacementSession | null = null;

  public onPlacementSaved?: (rec: FarmPlacementRecord) => void;
  public onPlacementDeleted?: (id: string) => void;
  public onFarmUiStateChanged?: () => void;

  private readonly cropsRoot = new THREE.Group();
  private readonly ripeBeacons: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  private readonly particles: FarmParticle[] = [];
  private readonly particleRoot = new THREE.Group();
  private selectionGroup!: THREE.Group;
  private ghostGroup!: THREE.Group;
  private ghostBoxMat!: THREE.MeshBasicMaterial;
  private ghostEdgeMat!: THREE.LineBasicMaterial;
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly tmpHit = new THREE.Vector3();
  private cropGrowthCheckTimer = 0;

  // Shared crop bed materials
  private cropWoodMat!: THREE.MeshStandardMaterial;
  private cropPostMat!: THREE.MeshStandardMaterial;
  private cropSoilDryMat!: THREE.MeshStandardMaterial;
  private cropSoilWetMat!: THREE.MeshStandardMaterial;
  private cropSeedMat!: THREE.MeshStandardMaterial;
  private cropSproutMat!: THREE.MeshStandardMaterial;
  private cropPumpkinMat!: THREE.MeshStandardMaterial;
  private cropPumpkinAltMat!: THREE.MeshStandardMaterial;
  private cropPumpkinGreenMat!: THREE.MeshStandardMaterial;
  private cropCabbageOuterMat!: THREE.MeshStandardMaterial;
  private cropCabbageInnerMat!: THREE.MeshStandardMaterial;
  private cropCarrotMat!: THREE.MeshStandardMaterial;
  private cropWheatStalkMat!: THREE.MeshStandardMaterial;
  private cropWheatGreenMat!: THREE.MeshStandardMaterial;
  private cropWheatHeadMat!: THREE.MeshStandardMaterial;
  private cropSunPetalMat!: THREE.MeshStandardMaterial;
  private cropSunCenterMat!: THREE.MeshStandardMaterial;
  private cropBerryMat!: THREE.MeshStandardMaterial;
  private cropBlossomMat!: THREE.MeshStandardMaterial;
  private cropLeafDarkMat!: THREE.MeshStandardMaterial;
  private cropLeafBrightMat!: THREE.MeshStandardMaterial;
  private ripeBeaconMat!: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.group.name = 'FarmWorldScene';
    this.group.visible = false;
    scene.add(this.group);

    this.cropsRoot.name = 'FarmDynamicCropsRoot';
    this.particleRoot.name = 'FarmParticlesRoot';

    this.buildLighting();
    this.buildRainSystem();
    this.buildGroundAndValley();
    this.buildExitGate();
    this.buildBarnAndSilo();
    this.buildFarmPond();
    this.initCropMaterials();
    this.group.add(this.cropsRoot, this.particleRoot);
    this.buildGardenProps();
    this.rebuildCropPlots();
    this.livestock = new FarmLivestockManager(this.group, this.boxColliders, this.circleColliders);
    this.livestock.rebuildPens(this.placements);
    this.buildOrchardAndSurroundingForest();
    this.buildMeadowGrassTufts();
    this.buildCloudsAndButterflies();
    this.buildEditorOverlays();
  }

  public setActive(active: boolean): void {
    this.group.visible = active;
  }

  /**
   * Computes rolling countryside hillside height cleanly OUTSIDE the flat playable farm plateau
   * (`|x| <= 36.2`, `z in [-36.2, 27.5]`) so playable grounds stay 100% level `y = 0` while the
   * surrounding valley rises smoothly into forested green ridges!
   */
  private sampleHillHeight(x: number, z: number): number {
    const ox = Math.max(0, Math.abs(x) - 36.2);
    const ozNorth = Math.max(0, -36.2 - z);
    const ozSouth = Math.max(0, z - 27.5);
    const outDist = Math.hypot(ox, Math.max(ozNorth, ozSouth));
    if (outDist <= 0.01) return 0;

    // Gentle valley apron opening near the South entrance road so the gate never looks walled-in
    const southRoadClear = z > 25 ? Math.max(0.22, THREE.MathUtils.smoothstep(Math.abs(x), 4.0, 18.0)) : 1.0;
    const ramp = THREE.MathUtils.smoothstep(outDist, 0.0, 26.0);
    const farRise = THREE.MathUtils.smoothstep(outDist, 14.0, 68.0) * 9.5;
    const n1 = fbm3D(x * 0.022 + 3.1, 0.4, z * 0.022 - 1.7, 3);
    const n2 = fbm3D(x * 0.055 - 4.2, 1.2, z * 0.055 + 2.8, 2);
    const undulation = (n1 * 7.8 + n2 * 2.4 + 2.2) * ramp;
    return (undulation + farRise) * southRoadClear;
  }

  public update(
    dt: number,
    elapsed: number,
    tod: TimeOfDay,
    weather: WeatherMode,
    focusPos: THREE.Vector3,
    scene: THREE.Scene,
    actorPositions?: { x: number; z: number }[]
  ): void {
    if (!this.group.visible) return;
    const isRain = weather === 'rain';
    const isNight = tod === 'starlight';
    const isWarm = tod === 'golden' || tod === 'dawn';

    // Real-time GPU foliage & meadow grass wind sway!
    updateFoliageMassWind(elapsed, isRain);
    this.grassWindUniforms.uGrassTime.value = elapsed;
    const targetGrassWind = isRain ? 0.16 : 0.075;
    this.grassWindUniforms.uGrassStrength.value +=
      (targetGrassWind - this.grassWindUniforms.uGrassStrength.value) * Math.min(1, dt * 3.0);

    if (this.pondWaterTex) {
      this.pondWaterTex.offset.x = (elapsed * 0.024) % 1;
      this.pondWaterTex.offset.y = Math.sin(elapsed * 0.45) * 0.02;
    }

    if (this.exitPortalRing) {
      const pulse = 1 + Math.sin(elapsed * 3.4) * 0.06;
      this.exitPortalRing.scale.set(pulse, pulse, 1);
    }

    // Warm countryside lantern glow at dawn, golden hour & starlight
    const targetGlow = isNight ? 2.4 : isWarm ? 1.45 : 0.35;
    for (const mat of this.lanternGlowMats) {
      mat.emissiveIntensity += (targetGlow - mat.emissiveIntensity) * Math.min(1, dt * 4.0);
    }
    const targetPt = isNight ? 2.6 : isWarm ? 1.25 : 0.0;
    for (const pt of this.lanternLights) {
      pt.intensity += (targetPt - pt.intensity) * Math.min(1, dt * 4.0);
    }

    // Gentle sky cloud drift
    for (const c of this.clouds) {
      c.group.position.x += dt * c.speed;
      if (c.group.position.x > 118) c.group.position.x = -118;
      c.group.position.y = c.baseY + Math.sin(elapsed * 0.25 + c.phase) * 0.45;
    }

    // Daytime fluttering garden butterflies
    const showButterflies = !isNight && !isRain;
    for (const bf of this.butterflies) {
      bf.group.visible = showButterflies;
      if (!showButterflies) continue;
      const t = elapsed * bf.speed + bf.phase;
      const nx = bf.cx + Math.cos(t) * bf.radius + Math.sin(t * 1.7) * 0.6;
      const nz = bf.cz + Math.sin(t * 0.85) * bf.radius;
      const ny = bf.baseY + Math.sin(t * 3.2) * 0.28;
      const dx = nx - bf.group.position.x;
      const dz = nz - bf.group.position.z;
      bf.group.position.set(nx, ny, nz);
      if (dx * dx + dz * dz > 1e-6) {
        bf.group.rotation.y = Math.atan2(dx, dz);
      }
      const flap = Math.sin(elapsed * 18.0 + bf.phase * 5.0) * 0.92;
      bf.wingL.rotation.z = 0.22 + flap;
      bf.wingR.rotation.z = -0.22 - flap;
    }

    const gateActors = actorPositions && actorPositions.length > 0 ? actorPositions : [focusPos];
    this.livestock.update(dt, elapsed, tod, isRain, gateActors);
    this.updateCropLifecycleAndVfx(dt, elapsed);
    this.updateAtmosphere(dt, tod, weather, focusPos, scene);
  }

  private buildRainSystem(): void {
    const count = 480;
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 48;
      const y = Math.random() * 20;
      const z = (Math.random() - 0.5) * 48;
      const idx = i * 6;
      pos[idx] = x;
      pos[idx + 1] = y;
      pos[idx + 2] = z;
      pos[idx + 3] = x - 0.16;
      pos[idx + 4] = y - 0.95;
      pos[idx + 5] = z;
    }
    this.rainPositions = pos;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);
  }

  private updateAtmosphere(
    dt: number,
    tod: TimeOfDay,
    weather: WeatherMode,
    focusPos: THREE.Vector3,
    scene: THREE.Scene
  ): void {
    const isRain = weather === 'rain';
    const skyHex =
      tod === 'starlight'
        ? isRain ? 0x0d1524 : 0x132038
        : tod === 'golden'
          ? isRain ? 0x807570 : 0xf0aa72
          : tod === 'dawn'
            ? isRain ? 0x828496 : 0xdcb9cc
            : isRain ? 0x7d92a6 : 0xb5e2ff;

    this.skyColor.lerp(new THREE.Color(skyHex), Math.min(1, dt * 4.5));
    (scene.background as THREE.Color).copy(this.skyColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(this.skyColor);
      fog.density = isRain ? 0.0085 : 0.0038;
    }

    if (this.hemiLight && this.sunLight) {
      const sunInt =
        tod === 'starlight'
          ? isRain ? 0.35 : 0.58
          : tod === 'golden'
            ? isRain ? 0.88 : 1.65
            : tod === 'dawn'
              ? isRain ? 0.82 : 1.35
              : isRain ? 0.95 : 1.78;
      const sunCol =
        tod === 'starlight' ? 0x88b0e8 : tod === 'golden' ? 0xffb86c : tod === 'dawn' ? 0xffd5b5 : 0xfff5dc;
      this.sunLight.intensity += (sunInt - this.sunLight.intensity) * Math.min(1, dt * 4.5);
      this.sunLight.color.lerp(new THREE.Color(sunCol), Math.min(1, dt * 4.5));
      this.hemiLight.intensity +=
        ((tod === 'starlight' ? 0.48 : isRain ? 0.74 : 1.12) - this.hemiLight.intensity) * Math.min(1, dt * 4.5);
      if (this.fillLight) {
        const targetFill = tod === 'starlight' ? 0.16 : isRain ? 0.24 : 0.36;
        this.fillLight.intensity += (targetFill - this.fillLight.intensity) * Math.min(1, dt * 4.5);
      }
    }

    if (this.rainLines) {
      this.rainLines.visible = isRain;
      if (isRain) {
        this.rainLines.position.set(focusPos.x, 0, focusPos.z);
        const pos = this.rainPositions;
        const drop = dt * 24.0;
        for (let i = 0; i < pos.length; i += 6) {
          pos[i + 1] -= drop;
          pos[i + 4] -= drop;
          if (pos[i + 1] < 0) {
            const ny = 18 + Math.random() * 4;
            pos[i + 1] = ny;
            pos[i + 4] = ny - 0.95;
          }
        }
        (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    }
  }

  public isAtExitGate(x: number, z: number): boolean {
    return Math.abs(x) < 2.25 && Math.abs(z - this.exitGateZ) < 1.35;
  }

  /**
   * Windmill Cottage stone porch step center in world space (`cottage = (5.4, -14.2), rotY = -0.18, localStep = (0, 3.25)`).
   */
  public isAtFarmhouseDoor(x: number, z: number): boolean {
    return Math.hypot(x - 4.82, z - -11.0) < 1.32;
  }

  public isNearFarmhouseDoor(x: number, z: number): boolean {
    return Math.hypot(x - 4.82, z - -11.0) < 3.4;
  }

  public getFarmhouseExitSpawn(): { x: number; y: number; z: number; yaw: number } {
    return { x: 4.55, y: 0, z: -9.45, yaw: 0 }; // Standing cleanly outside the stone porch step facing South!
  }

  public getEntrySpawn(): { x: number; y: number; z: number; yaw: number } {
    return { x: 0, y: 0, z: 16.5, yaw: Math.PI }; // Facing North (-Z) right down the central animal sanctuary lane!
  }

  public resolveMovement(
    x: number,
    z: number,
    radius = 0.42
  ): { x: number; z: number; height: number; surface: 'grass' | 'sand' | 'wood' } {
    let rx = THREE.MathUtils.clamp(x, -this.halfExtent, this.halfExtent);
    let rz = THREE.MathUtils.clamp(z, -this.halfExtent, this.exitGateZ + 1.2);

    for (let iter = 0; iter < 2; iter++) {
      for (const b of this.boxColliders) {
        const dx = rx - b.cx;
        const dz = rz - b.cz;
        const ox = b.hx + radius - Math.abs(dx);
        const oz = b.hz + radius - Math.abs(dz);
        if (ox > 0 && oz > 0) {
          if (ox < oz) rx += dx >= 0 ? ox : -ox;
          else rz += dz >= 0 ? oz : -oz;
        }
      }
      for (const c of this.circleColliders) {
        const dx = rx - c.x;
        const dz = rz - c.z;
        const d = Math.hypot(dx, dz);
        const minD = c.r + radius;
        if (d < minD) {
          const nx = d > 0.0001 ? dx / d : 1;
          const nz = d > 0.0001 ? dz / d : 0;
          rx = c.x + nx * minD;
          rz = c.z + nz * minD;
        }
      }
      if (this.livestock) {
        const resolved = this.livestock.resolvePenCollisions(rx, rz, radius);
        rx = resolved.x;
        rz = resolved.z;
        for (const a of this.livestock.getAnimalColliders()) {
          const dx = rx - a.x;
          const dz = rz - a.z;
          const d = Math.hypot(dx, dz);
          const minD = a.r + radius;
          if (d < minD) {
            const nx = d > 0.0001 ? dx / d : 1;
            const nz = d > 0.0001 ? dz / d : 0;
            rx = a.x + nx * minD;
            rz = a.z + nz * minD;
          }
        }
      }
    }

    const onPorchStep = Math.hypot(rx - 4.82, rz - -11.0) < 1.45;
    const onRoad = Math.abs(rx) <= 2.3 && rz >= 11.5;
    return {
      x: rx,
      z: rz,
      height: onPorchStep ? 0.22 : 0,
      surface: onPorchStep ? 'wood' : onRoad ? 'sand' : 'grass'
    };
  }

  private buildLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xe4f5ff, 0x457938, 1.12);
    this.group.add(this.hemiLight);

    // Warm natural sunlight casting crisp soft shadows across the entire farm valley
    this.sunLight = new THREE.DirectionalLight(0xfff3d4, 1.78);
    this.sunLight.position.set(-28, 42, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 128;
    this.sunLight.shadow.camera.left = -44;
    this.sunLight.shadow.camera.right = 44;
    this.sunLight.shadow.camera.top = 44;
    this.sunLight.shadow.camera.bottom = -44;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.group.add(this.sunLight);

    // Soft cool sky bounce fill light so shadowed bark, barn planks & foliage look lush and dimensional
    this.fillLight = new THREE.DirectionalLight(0xc8e4ff, 0.36);
    this.fillLight.position.set(26, 20, -24);
    this.group.add(this.fillLight);
  }

  private addCountryLanternPost(x: number, z: number, rotY = 0, withPointLight = false): void {
    const woodTex = createWoodPlankTexture();
    const postMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x704a2b, roughness: 0.85 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.45, metalness: 0.65 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xffb347,
      emissiveIntensity: 0.4,
      roughness: 0.3
    });
    this.lanternGlowMats.push(glowMat);

    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const baseStone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.23, 0.24, 8),
      new THREE.MeshStandardMaterial({ map: createPainterlyRockTexture(), color: 0xbcb8ae, roughness: 0.9 })
    );
    baseStone.position.y = 0.12;
    baseStone.castShadow = true;

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.75, 0.16), postMat);
    post.position.y = 1.48;
    post.castShadow = true;

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.68), postMat);
    arm.position.set(0, 2.74, 0.26);
    arm.castShadow = true;

    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.08), postMat);
    brace.position.set(0, 2.52, 0.20);
    brace.rotation.x = 0.78;

    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 6), ironMat);
    chain.position.set(0, 2.58, 0.52);

    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.14, 6), ironMat);
    lanternCap.position.set(0, 2.46, 0.52);
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.24, 6), glowMat);
    lanternGlass.position.set(0, 2.30, 0.52);
    const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 0.06, 6), ironMat);
    lanternBase.position.set(0, 2.16, 0.52);

    g.add(baseStone, post, arm, brace, chain, lanternCap, lanternGlass, lanternBase);
    if (withPointLight) {
      const pt = new THREE.PointLight(0xffb554, 0.0, 12.0, 1.8);
      pt.position.set(0, 2.25, 0.52);
      g.add(pt);
      this.lanternLights.push(pt);
    }
    this.group.add(g);
    this.circleColliders.push({ x, z, r: 0.26 });
  }

  private buildGroundAndValley(): void {
    // 1. Sculpted 240x240m rolling countryside valley terrain (100% flat inside farm fence, rolling green hills outside!)
    const segs = 96;
    const terrainGeo = new THREE.PlaneGeometry(240, 240, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cFlat = new THREE.Color(0xffffff);
    const cSlope = new THREE.Color(0xdfecc8);
    const cCrest = new THREE.Color(0xf4f8d6);
    const cHollow = new THREE.Color(0xb8d8a8);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const h = this.sampleHillHeight(vx, vz);
      pos.setY(i, h);

      if (h <= 0.05) {
        tmp.copy(cFlat);
      } else {
        const crestT = THREE.MathUtils.clamp(h / 13.0, 0, 1);
        const noiseTint = fbm3D(vx * 0.04, 0.2, vz * 0.04, 2);
        tmp.copy(cHollow).lerp(cSlope, THREE.MathUtils.clamp(crestT * 1.4, 0, 1));
        tmp.lerp(cCrest, THREE.MathUtils.clamp((crestT - 0.35) * 1.2 + noiseTint * 0.25, 0, 1));
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const grassMat = new THREE.MeshStandardMaterial({
      map: createFarmGrassTexture(),
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0
    });
    const ground = new THREE.Mesh(terrainGeo, grassMat);
    ground.receiveShadow = true;
    this.group.add(ground);

    // 2. Detailed country gravel entrance road from Exit Gate (z=26.5) up to the animal sanctuary stepping stones (z=13.4)
    const pathTex = createFarmPathTexture();
    pathTex.repeat.set(1.2, 3.6);
    const nsPathMat = new THREE.MeshStandardMaterial({ map: pathTex, roughness: 0.92 });
    const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.06, 13.6), nsPathMat);
    nsRoad.position.set(0, -0.015, 20.0);
    nsRoad.receiveShadow = true;
    this.group.add(nsRoad);

    // Soft packed-earth aprons around the Red Barn, Silo & Farmyard
    const dirtDiscMat = new THREE.MeshStandardMaterial({
      map: createFarmPathTexture(),
      color: 0xc29e76,
      roughness: 0.95,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    const barnApron = new THREE.Mesh(new THREE.CircleGeometry(6.8, 20), dirtDiscMat);
    barnApron.rotation.x = -Math.PI / 2;
    barnApron.position.set(-24.2, 0.012, -14.2);
    barnApron.receiveShadow = true;
    this.group.add(barnApron);

    // Individual textured cobblestone borders edging both sides of the entrance lane
    const rockTex = createPainterlyRockTexture();
    const cobbleMat = new THREE.MeshStandardMaterial({ map: rockTex, color: 0xc8c2b4, roughness: 0.88 });
    const cobbleGeo = new THREE.DodecahedronGeometry(0.24, 1);
    cobbleGeo.scale(1.15, 0.42, 1.35);
    const cobblePositions: [number, number, number][] = [];
    for (let z = 13.6; z <= 25.4; z += 0.62) {
      if (Math.abs(z - this.exitGateZ) < 0.75) continue;
      cobblePositions.push([-2.12 + Math.sin(z * 2.3) * 0.05, 0.03, z]);
      cobblePositions.push([2.12 + Math.cos(z * 2.7) * 0.05, 0.03, z]);
    }
    const cobbleInst = new THREE.InstancedMesh(cobbleGeo, cobbleMat, cobblePositions.length);
    cobbleInst.receiveShadow = true;
    cobbleInst.castShadow = true;
    const dummy = new THREE.Object3D();
    cobblePositions.forEach(([cx, cy, cz], i) => {
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(0, (i * 1.17) % (Math.PI * 2), 0);
      const s = 0.82 + ((i * 37) % 10) * 0.038;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      cobbleInst.setMatrixAt(i, dummy.matrix);
    });
    this.group.add(cobbleInst);

    // Warm countryside wooden lantern posts lining the entrance & central crossroads (clear of pen signboards!)
    this.addCountryLanternPost(-2.65, 21.8, Math.PI * 0.5, true);
    this.addCountryLanternPost(2.65, 21.8, -Math.PI * 0.5, false);
    this.addCountryLanternPost(-2.65, 15.2, Math.PI * 0.5, false);
    this.addCountryLanternPost(2.65, 15.2, -Math.PI * 0.5, true);
    this.addCountryLanternPost(-3.25, 3.0, Math.PI * 0.5, true);
    this.addCountryLanternPost(3.25, 3.0, -Math.PI * 0.5, false);
  }

  private buildExitGate(): void {
    const woodTex = createWoodPlankTexture();
    const shingleTex = createRoofShingleTexture();
    const rockTex = createPainterlyRockTexture();

    const woodPostMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x7d4f2c, roughness: 0.82 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x54341c, roughness: 0.86 });
    const stoneBaseMat = new THREE.MeshStandardMaterial({ map: rockTex, color: 0xbdb8ac, roughness: 0.90 });
    const roofMat = new THREE.MeshStandardMaterial({ map: shingleTex, color: 0x624536, roughness: 0.78 });
    const gateZ = this.exitGateZ;

    // Sturdy stone-footed timber pillars with diagonal braces & shingled gable archway roof
    for (const px of [-2.65, 2.65]) {
      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.76), stoneBaseMat);
      pedestal.position.set(px, 0.36, gateZ);
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 4.1, 10), woodPostMat);
      post.position.set(px, 2.45, gateZ);
      post.castShadow = true;

      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.05, 0.16), darkWoodMat);
      brace.position.set(px > 0 ? px - 0.38 : px + 0.38, 3.85, gateZ);
      brace.rotation.z = px > 0 ? -0.75 : 0.75;
      brace.castShadow = true;

      this.group.add(pedestal, post, brace);
      this.circleColliders.push({ x: px, z: gateZ, r: 0.48 });
    }

    const beam = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.42, 0.48), darkWoodMat);
    beam.position.set(0, 4.35, gateZ);
    beam.castShadow = true;
    this.group.add(beam);

    // Pitched rustic shingled roof canopy crowning the archway
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.16, 1.18), roofMat);
    roofL.position.set(0, 5.18, gateZ - 0.44);
    roofL.rotation.x = -0.46;
    roofL.castShadow = true;
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.16, 1.18), roofMat);
    roofR.position.set(0, 5.18, gateZ + 0.44);
    roofR.rotation.x = 0.46;
    roofR.castShadow = true;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.18, 0.24), darkWoodMat);
    ridge.position.set(0, 5.45, gateZ);
    this.group.add(roofL, roofR, ridge);

    // Warm hanging lanterns under the archway eaves
    const lanternGlow = new THREE.MeshStandardMaterial({
      color: 0xfff5cc,
      emissive: 0xffb347,
      emissiveIntensity: 0.5,
      roughness: 0.3
    });
    this.lanternGlowMats.push(lanternGlow);
    for (const lx of [-2.05, 2.05]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 0.28, 6), lanternGlow);
      lamp.position.set(lx, 3.85, gateZ);
      this.group.add(lamp);
    }

    const signTex = createSignboardTexture('🎣 QUAY LẠI HỒ CÂU', 'SANCTUARY COVE LAKE', '#0f4c5c', '#fde047');
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signInner = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.18), signMat);
    signInner.position.set(0, 4.35, gateZ - 0.27);
    signInner.rotation.y = Math.PI;
    const signOuter = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.18), signMat);
    signOuter.position.set(0, 4.35, gateZ + 0.27);
    this.group.add(signInner, signOuter);

    this.exitPortalRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.25, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.exitPortalRing.rotation.x = -Math.PI / 2;
    this.exitPortalRing.position.set(0, 0.05, gateZ);
    this.group.add(this.exitPortalRing);

    // Flowering rose & hydrangea planters flanking the archway pillars
    for (const side of [-1, 1]) {
      const rose = createFoliageMassAsset('shrub-wildrose', side < 0 ? 0 : 1, 1.25, false);
      rose.position.set(side * 3.65, 0, gateZ - 0.25);
      this.group.add(rose);

      const hyd = createFoliageMassAsset('hydrangea-bush', side < 0 ? 1 : 0, 0.88, false);
      hyd.position.set(side * 4.55, 0, gateZ + 0.35);
      this.group.add(hyd);
    }
  }

  private buildBarnAndSilo(): void {
    const barnTex = createBarnPlankTexture();
    const woodTex = createWoodPlankTexture();
    const shingleTex = createRoofShingleTexture();
    shingleTex.repeat.set(4, 3);
    const rockTex = createPainterlyRockTexture();
    const strawTex = createWovenStrawTexture();
    const metalTex = createCorrugatedMetalTexture();

    const barnRedMat = new THREE.MeshStandardMaterial({ map: barnTex, roughness: 0.78 });
    const whiteTrimMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xf6f3ea, roughness: 0.65 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x5c3c22, roughness: 0.85 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: rockTex, color: 0xa8a397, roughness: 0.90 });
    const roofDarkMat = new THREE.MeshStandardMaterial({ map: shingleTex, color: 0x454e59, roughness: 0.74 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x242930, roughness: 0.42, metalness: 0.72 });
    const hayMat = new THREE.MeshStandardMaterial({ map: strawTex, color: 0xe6be5c, roughness: 0.88 });
    const winGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfff4cf,
      emissive: 0xffb85c,
      emissiveIntensity: 0.55,
      roughness: 0.25
    });
    this.lanternGlowMats.push(winGlowMat);

    // 1. Authentic Countryside Red Gambrel Barn at (-24.5, -18.0)
    const barn = new THREE.Group();
    barn.position.set(-24.5, 0, -18.0);
    barn.rotation.y = 0.28;

    // Stone masonry foundation plinth
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.62, 8.2), stoneMat);
    foundation.position.y = 0.31;
    foundation.castShadow = true;
    foundation.receiveShadow = true;
    barn.add(foundation);

    // Main timber barn walls
    const body = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.6, 7.8), barnRedMat);
    body.position.y = 2.92;
    body.castShadow = true;
    body.receiveShadow = true;
    barn.add(body);

    // Authentic Double-Slope Gambrel Roof (extruded cross-section!)
    const gambrelShape = new THREE.Shape();
    gambrelShape.moveTo(-4.85, 0);
    gambrelShape.lineTo(-3.45, 2.35);
    gambrelShape.lineTo(0, 3.45);
    gambrelShape.lineTo(3.45, 2.35);
    gambrelShape.lineTo(4.85, 0);
    gambrelShape.closePath();

    // Red gable end-walls filling the gambrel attic
    const gableGeo = new THREE.ExtrudeGeometry(gambrelShape, {
      depth: 7.72,
      bevelEnabled: false
    });
    gableGeo.translate(0, 0, -3.86);
    const gableMesh = new THREE.Mesh(gableGeo, barnRedMat);
    gableMesh.position.y = 5.18;
    gableMesh.castShadow = true;
    gableMesh.receiveShadow = true;
    barn.add(gableMesh);

    // Shingled Gambrel roof panels overhanging front & back eaves
    const roofLen = 8.75;
    const roofSlopeSpecs: [number, number, number, number][] = [
      [-4.22, 6.32, 2.85, 1.03],  // Lower West steep slope
      [4.22, 6.32, 2.85, -1.03],  // Lower East steep slope
      [-1.78, 8.10, 3.72, 0.31],  // Upper West gentle slope
      [1.78, 8.10, 3.72, -0.31]   // Upper East gentle slope
    ];
    for (const [rx, ry, width, rotZ] of roofSlopeSpecs) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(width, 0.20, roofLen), roofDarkMat);
      panel.position.set(rx, ry, 0);
      panel.rotation.z = rotZ;
      panel.castShadow = true;
      panel.receiveShadow = true;
      barn.add(panel);
    }

    // Crisp white corner posts & gambrel front/back eaves fascia
    for (const cx of [-4.62, 4.62]) {
      for (const cz of [-3.92, 3.92]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.65, 0.24), whiteTrimMat);
        corner.position.set(cx, 2.92, cz);
        barn.add(corner);
      }
    }

    // Rooftop Ventilator Cupola with miniature shingled pyramid cap
    const cupolaBase = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.15, 1.45), whiteTrimMat);
    cupolaBase.position.y = 9.05;
    cupolaBase.castShadow = true;
    const cupolaRoof = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.85, 4), roofDarkMat);
    cupolaRoof.rotation.y = Math.PI * 0.25;
    cupolaRoof.position.y = 10.02;
    cupolaRoof.castShadow = true;
    const vaneRod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), ironMat);
    vaneRod.position.y = 10.72;
    const vaneArrow = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.04), ironMat);
    vaneArrow.position.y = 10.95;
    barn.add(cupolaBase, cupolaRoof, vaneRod, vaneArrow);

    // Double Sliding Barn Doors + Black Iron Sliding Track + White X-Bracing
    const doorTrack = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 0.14), ironMat);
    doorTrack.position.set(0, 3.86, 3.96);
    barn.add(doorTrack);
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.82, 3.25, 0.14), barnRedMat);
      leaf.position.set(side * 0.94, 2.22, 3.92);
      const borderT = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 0.18), whiteTrimMat);
      borderT.position.set(side * 0.94, 3.78, 3.93);
      const borderB = borderT.clone();
      borderB.position.y = 0.66;
      const borderL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.25, 0.18), whiteTrimMat);
      borderL.position.set(side * 0.94 - 0.85, 2.22, 3.93);
      const borderR = borderL.clone();
      borderR.position.x = side * 0.94 + 0.85;
      const diagA = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.42, 0.19), whiteTrimMat);
      diagA.position.set(side * 0.94, 2.22, 3.94);
      diagA.rotation.z = 0.50;
      const diagB = diagA.clone();
      diagB.rotation.z = -0.50;
      barn.add(leaf, borderT, borderB, borderL, borderR, diagA, diagB);
    }

    // Upper Hayloft Window + Projecting Timber Hay-Hoist Beam & Pulley + Glowing Sconce
    const loftFrame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.85, 0.18), whiteTrimMat);
    loftFrame.position.set(0, 6.15, 3.92);
    const loftGlass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.52, 0.20), winGlowMat);
    loftGlass.position.set(0, 6.15, 3.93);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.58, 0.24), whiteTrimMat);
    mullionV.position.set(0, 6.15, 3.95);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.10, 0.24), whiteTrimMat);
    mullionH.position.set(0, 6.15, 3.95);
    const hoistBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 1.55), darkWoodMat);
    hoistBeam.position.set(0, 7.65, 4.35);
    hoistBeam.castShadow = true;
    const pulley = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 6, 12), ironMat);
    pulley.rotation.y = Math.PI * 0.5;
    pulley.position.set(0, 7.36, 4.88);
    const porchLamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), winGlowMat);
    porchLamp.position.set(0, 4.38, 4.18);
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.16, 10), ironMat);
    lampShade.position.set(0, 4.54, 4.18);
    barn.add(loftFrame, loftGlass, mullionV, mullionH, hoistBeam, pulley, porchLamp, lampShade);

    // Side Barn Windows with crisp white frames
    for (const side of [-1, 1]) {
      for (const wz of [-1.8, 1.6]) {
        const wf = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 1.25), whiteTrimMat);
        wf.position.set(side * 4.64, 3.1, wz);
        const wg = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.96, 0.96), winGlowMat);
        wg.position.set(side * 4.65, 3.1, wz);
        barn.add(wf, wg);
      }
    }

    this.group.add(barn);
    this.boxColliders.push({ cx: -24.5, cz: -18.0, hx: 5.1, hz: 4.3 });

    // 2. Corrugated Galvanized Metal Grain Silo next to Barn (-30.4, -19.6)
    const siloGroup = new THREE.Group();
    siloGroup.position.set(-30.4, 0, -19.6);
    const siloBase = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.45, 0.72, 20), stoneMat);
    siloBase.position.y = 0.36;
    const siloBody = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.2, 8.9, 20),
      new THREE.MeshStandardMaterial({ map: metalTex, roughness: 0.42, metalness: 0.48 })
    );
    siloBody.position.y = 4.85;
    siloBody.castShadow = true;
    siloBody.receiveShadow = true;
    const siloDome = new THREE.Mesh(
      new THREE.SphereGeometry(2.24, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      barnRedMat
    );
    siloDome.position.y = 9.3;
    siloDome.castShadow = true;
    siloGroup.add(siloBase, siloBody, siloDome);

    // Steel structural hoop rings around Silo
    for (let h = 1.6; h <= 8.8; h += 1.8) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(2.23, 0.055, 6, 24), ironMat);
      band.rotation.x = Math.PI * 0.5;
      band.position.y = h;
      siloGroup.add(band);
    }
    // Iron Grain Chute connecting Silo to Barn roof
    const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 4.6, 8), ironMat);
    chute.position.set(2.4, 7.6, 0.5);
    chute.rotation.z = -1.12;
    chute.castShadow = true;
    siloGroup.add(chute);

    this.group.add(siloGroup);
    this.circleColliders.push({ x: -30.4, z: -19.6, r: 2.45 });

    // 3. Detailed Twine-Bound Golden Hay Bales, Water Barrel & Stacked Firewood beside Barn
    const twineMat = new THREE.MeshStandardMaterial({ color: 0x7c5328, roughness: 0.9 });
    for (const [hx, hz, hy, rotY] of [
      [-18.6, -14.2, 0.56, 0.12],
      [-17.0, -14.1, 0.56, -0.08],
      [-17.8, -14.2, 1.54, 0.05]
    ]) {
      const baleGroup = new THREE.Group();
      baleGroup.position.set(hx, hy, hz);
      baleGroup.rotation.y = rotY;
      const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.38, 16), hayMat);
      bale.rotation.x = Math.PI / 2;
      bale.castShadow = true;
      bale.receiveShadow = true;
      baleGroup.add(bale);
      for (const tz of [-0.36, 0.36]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.565, 0.025, 6, 16), twineMat);
        band.position.z = tz;
        baleGroup.add(band);
      }
      this.group.add(baleGroup);
    }

    // Rustic wooden water barrel + firewood rack by the barn corner
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.92, 12), darkWoodMat);
    barrel.position.set(-20.2, 0.46, -13.1);
    barrel.castShadow = true;
    for (const by of [0.22, 0.70]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.024, 6, 16), ironMat);
      hoop.rotation.x = Math.PI * 0.5;
      hoop.position.set(-20.2, by, -13.1);
      this.group.add(hoop);
    }
    this.group.add(barrel);
  }

  /**
   * Tranquil Stone-Ringed Farm Pond & Wooden Drawing-Water Jetty nestled right under
   * the hero Weeping Willow in the open North-West meadow (`(-22.2, -1.8)`).
   */
  private buildFarmPond(): void {
    const px = -22.2;
    const pz = -1.8;
    const pond = new THREE.Group();
    pond.position.set(px, 0, pz);

    const rockTex = createPainterlyRockTexture();
    const woodTex = createWoodPlankTexture();
    this.pondWaterTex = createPondWaterTexture();
    const lilyTex = createWatercolorLilyPadTexture(0);

    // Soft mossy earthen basin rim
    const basinMat = new THREE.MeshStandardMaterial({ color: 0x5c4a32, roughness: 0.95 });
    const basin = new THREE.Mesh(new THREE.CircleGeometry(3.95, 28), basinMat);
    basin.rotation.x = -Math.PI * 0.5;
    basin.scale.set(1.0, 0.78, 1.0);
    basin.position.y = 0.015;
    basin.receiveShadow = true;
    pond.add(basin);

    // Shimmering animated water mirror
    const waterMat = new THREE.MeshStandardMaterial({
      map: this.pondWaterTex,
      roughness: 0.14,
      metalness: 0.18,
      color: 0xbff5ff
    });
    const water = new THREE.Mesh(new THREE.CircleGeometry(3.45, 28), waterMat);
    water.rotation.x = -Math.PI * 0.5;
    water.scale.set(1.0, 0.76, 1.0);
    water.position.y = 0.045;
    water.receiveShadow = true;
    pond.add(water);

    // Sculpted mossy shoreline stones ringing the pond (leaving East side clear for wooden jetty!)
    const stoneMat = new THREE.MeshStandardMaterial({ map: rockTex, color: 0xc2beb2, roughness: 0.88 });
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      if (Math.abs(ang) < 0.36 || Math.abs(ang - Math.PI * 2) < 0.36) continue; // gap for jetty on East (+X)
      const rx = Math.cos(ang) * (3.55 + Math.sin(i * 2.3) * 0.22);
      const rz = Math.sin(ang) * (2.68 + Math.cos(i * 1.9) * 0.20);
      const geo = new THREE.DodecahedronGeometry(0.42 + (i % 3) * 0.14, 1);
      const rock = new THREE.Mesh(geo, stoneMat);
      rock.scale.set(1.25, 0.62, 1.05);
      rock.position.set(rx, 0.18, rz);
      rock.rotation.set((i % 3) * 0.2, i * 1.1, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      pond.add(rock);
    }

    // Floating watercolor lily pads & soft pink waterlilies
    const padMat = new THREE.MeshStandardMaterial({
      map: lilyTex,
      transparent: true,
      alphaTest: 0.3,
      roughness: 0.72,
      side: THREE.DoubleSide
    });
    const bloomMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.5 });
    const bloomCenterMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.6 });
    const padSpecs: [number, number, number, boolean][] = [
      [-1.35, -0.55, 0.72, true],
      [-0.75, -1.05, 0.54, false],
      [0.85, 0.95, 0.68, true],
      [1.45, 0.45, 0.48, false],
      [-1.75, 0.65, 0.62, true],
      [0.25, -0.85, 0.56, false]
    ];
    for (let i = 0; i < padSpecs.length; i++) {
      const [lx, lz, sc, hasFlower] = padSpecs[i];
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc), padMat);
      pad.rotation.x = -Math.PI * 0.5;
      pad.rotation.z = i * 1.4;
      pad.position.set(lx, 0.068, lz);
      pond.add(pad);

      if (hasFlower) {
        const fl = new THREE.Group();
        fl.position.set(lx, 0.11, lz);
        for (let p = 0; p < 6; p++) {
          const a = (p / 6) * Math.PI * 2;
          const pet = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), bloomMat);
          pet.scale.set(0.7, 0.55, 1.45);
          pet.position.set(Math.cos(a) * 0.08, 0.02, Math.sin(a) * 0.08);
          pet.rotation.y = -a;
          fl.add(pet);
        }
        const ctr = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), bloomCenterMat);
        ctr.position.y = 0.04;
        fl.add(ctr);
        pond.add(fl);
      }
    }

    // Clusters of lakeside reeds & brown cattails around the North-West & South-West pond edge
    const reedMat = new THREE.MeshStandardMaterial({ color: 0x3b7a34, roughness: 0.8 });
    const cattailMat = new THREE.MeshStandardMaterial({ color: 0x6b3f22, roughness: 0.9 });
    for (const [rx, rz] of [
      [-3.15, -1.35], [-2.55, -2.05], [-3.35, 0.65], [-1.65, 2.35], [1.45, -2.25]
    ]) {
      for (let s = 0; s < 5; s++) {
        const h = 0.85 + (s % 3) * 0.28;
        const ox = Math.cos(s * 1.3) * 0.24;
        const oz = Math.sin(s * 1.3) * 0.24;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, h, 5), reedMat);
        stalk.position.set(rx + ox, h * 0.5, rz + oz);
        stalk.rotation.z = (s - 2) * 0.08;
        pond.add(stalk);
        if (s % 2 === 0) {
          const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.16, 4, 6), cattailMat);
          head.position.set(rx + ox - (s - 2) * 0.05, h - 0.14, rz + oz);
          pond.add(head);
        }
      }
    }

    // Small weathered wooden farm jetty on the East edge (`+X`)
    const plankMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x9b6e44, roughness: 0.86 });
    const jetty = new THREE.Group();
    jetty.position.set(3.25, 0, 0);
    for (let k = 0; k < 6; k++) {
      const pl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.07, 1.52), plankMat);
      pl.position.set(-0.78 + k * 0.33, 0.22, 0);
      pl.castShadow = true;
      pl.receiveShadow = true;
      jetty.add(pl);
    }
    for (const [jx, jz] of [[-0.85, -0.68], [-0.85, 0.68], [0.85, -0.68], [0.85, 0.68]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.56, 8), plankMat);
      post.position.set(jx, 0.22, jz);
      post.castShadow = true;
      jetty.add(post);
    }
    pond.add(jetty);

    // Ferns & hydrangeas softening the pond banks
    for (const [fx, fz, v] of [
      [-3.6, -1.9, 'fern-clump'],
      [-2.1, 2.75, 'hydrangea-bush'],
      [1.8, -2.6, 'fern-clump'],
      [2.1, 2.35, 'cosmos-bush']
    ] as [number, number, CoveFoliageVariant][]) {
      const flora = createFoliageMassAsset(v, 0, v === 'fern-clump' ? 1.05 : 0.85, false);
      flora.position.set(fx, 0, fz);
      pond.add(flora);
    }

    this.group.add(pond);
    this.circleColliders.push({ x: px - 0.2, z: pz, r: 3.25 });
  }

  private initCropMaterials(): void {
    const woodTex = createWoodPlankTexture();
    const soilTex = createFurrowedSoilTexture();
    this.cropWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x855632, roughness: 0.85 });
    this.cropPostMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x623c20, roughness: 0.88 });
    this.cropSoilDryMat = new THREE.MeshStandardMaterial({ map: soilTex, roughness: 0.96 });
    this.cropSoilWetMat = new THREE.MeshStandardMaterial({
      map: soilTex,
      color: 0x6e5544,
      roughness: 0.58,
      metalness: 0.06
    });
    this.cropSeedMat = new THREE.MeshStandardMaterial({ color: 0x3b2718, roughness: 0.96 });
    this.cropSproutMat = new THREE.MeshStandardMaterial({ color: 0x65d44c, roughness: 0.65 });
    this.cropPumpkinMat = new THREE.MeshStandardMaterial({ color: 0xea6212, roughness: 0.52 });
    this.cropPumpkinAltMat = new THREE.MeshStandardMaterial({ color: 0xd95314, roughness: 0.55 });
    this.cropPumpkinGreenMat = new THREE.MeshStandardMaterial({ color: 0x4d8c3a, roughness: 0.64 });
    this.cropCabbageOuterMat = new THREE.MeshStandardMaterial({ color: 0x2f8a48, roughness: 0.72 });
    this.cropCabbageInnerMat = new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.66 });
    this.cropCarrotMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
    this.cropWheatStalkMat = new THREE.MeshStandardMaterial({ color: 0xd9a834, roughness: 0.80 });
    this.cropWheatGreenMat = new THREE.MeshStandardMaterial({ color: 0x6ca83b, roughness: 0.78 });
    this.cropWheatHeadMat = new THREE.MeshStandardMaterial({ color: 0xf5cb4c, roughness: 0.72 });
    this.cropSunPetalMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    this.cropSunCenterMat = new THREE.MeshStandardMaterial({ color: 0x5c3210, roughness: 0.88 });
    this.cropBerryMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.40 });
    this.cropBlossomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    this.cropLeafDarkMat = new THREE.MeshStandardMaterial({ color: 0x2d6e30, roughness: 0.78 });
    this.cropLeafBrightMat = new THREE.MeshStandardMaterial({ color: 0x4ca642, roughness: 0.76 });
    this.ripeBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.92
    });
  }

  private buildGardenProps(): void {
    const woodTex = createWoodPlankTexture();
    // Cute Countryside Wooden Scarecrow guarding the West Crop Garden (-24.4, 19.6)
    const sc = new THREE.Group();
    sc.position.set(-24.4, 0, 19.6);
    sc.rotation.y = 0.55;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 2.35, 8), this.cropPostMat);
    pole.position.y = 1.18;
    pole.castShadow = true;
    const crossArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.85, 8), this.cropPostMat);
    crossArm.rotation.z = Math.PI * 0.5;
    crossArm.position.y = 1.56;
    crossArm.castShadow = true;
    const shirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.84, 0.38),
      new THREE.MeshStandardMaterial({ color: 0xc84b31, roughness: 0.85 })
    );
    shirt.position.y = 1.38;
    shirt.castShadow = true;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xe6c794, roughness: 0.88 })
    );
    head.position.y = 1.98;
    head.castShadow = true;
    const hatMat = new THREE.MeshStandardMaterial({ map: createWovenStrawTexture(), color: 0xe5be62, roughness: 0.9 });
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.05, 12), hatMat);
    hatBrim.position.y = 2.16;
    hatBrim.rotation.z = 0.10;
    const hatCrown = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.38, 10), hatMat);
    hatCrown.position.set(-0.02, 2.36, 0);
    hatCrown.rotation.z = 0.10;
    sc.add(pole, crossArm, shirt, head, hatBrim, hatCrown);
    this.group.add(sc);
    this.circleColliders.push({ x: -24.4, z: 19.6, r: 0.45 });

    // Wooden harvest crates filled with freshly picked apples & pumpkins beside the gardens
    const crateMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xa47448, roughness: 0.84 });
    const appleMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
    for (const [hx, hz, ry] of [[-7.2, 19.6, 0.25], [7.2, 19.6, -0.32]]) {
      const crate = new THREE.Group();
      crate.position.set(hx, 0, hz);
      crate.rotation.y = ry;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.52, 0.72), crateMat);
      box.position.y = 0.26;
      box.castShadow = true;
      box.receiveShadow = true;
      crate.add(box);
      for (let a = 0; a < 6; a++) {
        const fruit = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 8, 6),
          a % 2 === 0 ? appleMat : this.cropPumpkinMat
        );
        fruit.position.set(-0.26 + (a % 3) * 0.26, 0.56, a < 3 ? -0.14 : 0.14);
        crate.add(fruit);
      }
      this.group.add(crate);
      this.boxColliders.push({ cx: hx, cz: hz, hx: 0.55, hz: 0.45 });
    }
  }

  /**
   * Rebuilds all placed raised organic crop plots (`!rec.stored`) with authentic 5-stage 3D growth
   * (`empty` -> `seed` -> `sprout` -> `growing` -> `mature`), wet soil sheen, & harvest beacons!
   */
  public rebuildCropPlots(): void {
    while (this.cropsRoot.children.length > 0) {
      this.cropsRoot.remove(this.cropsRoot.children[0]);
    }
    this.ripeBeacons.length = 0;

    const nowMs = Date.now();
    const plots = this.placements.filter((r) => r.item_type === 'crop_plot' && !r.stored);

    plots.forEach((rec, idx) => {
      const growth = computeCropGrowth(rec, this.catalog, nowMs);
      const stage: FarmCropStage = growth.stage;
      if (rec.crop_stage !== stage && stage === 'mature') {
        rec.crop_stage = 'mature';
      }

      const w = Math.max(2.4, rec.width || 3.85);
      const d = Math.max(2.0, rec.depth || 3.05);
      const bed = new THREE.Group();
      bed.position.set(rec.x, 0, rec.z);
      bed.rotation.y = rec.rotation_y;
      bed.userData.farmPlacementId = rec.id;

      // Timber plank raised frame with 4 corner posts
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.36, d), this.cropWoodMat);
      frame.position.y = 0.18;
      frame.castShadow = true;
      frame.receiveShadow = true;
      const soil = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.33, 0.38, d - 0.33),
        rec.watered ? this.cropSoilWetMat : this.cropSoilDryMat
      );
      soil.position.y = 0.19;
      soil.receiveShadow = true;
      bed.add(frame, soil);

      const hw = w * 0.5 - 0.05;
      const hd = d * 0.5 - 0.05;
      for (const [px, pz] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]]) {
        const cornerPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, 0.18), this.cropPostMat);
        cornerPost.position.set(px, 0.23, pz);
        cornerPost.castShadow = true;
        bed.add(cornerPost);
      }

      const kind = (rec.species_id || 'pumpkin') as FarmCropType;
      const stepX = (w - 0.9) / 2.8;
      const stepZ = (d - 0.9) / 3.2;

      if (stage !== 'empty') {
        for (let gx = -1; gx <= 1; gx++) {
          for (let gz = -1; gz <= 1; gz += 2) {
            const px = gx * stepX;
            const pz = gz * stepZ;

            if (stage === 'seed') {
              // Stage 1: Freshly planted little compost seed mounds!
              const mound = new THREE.Mesh(new THREE.SphereGeometry(0.15, 7, 5), this.cropSeedMat);
              mound.scale.set(1.2, 0.45, 1.2);
              mound.position.set(px, 0.39, pz);
              bed.add(mound);
            } else if (stage === 'sprout') {
              // Stage 2: Cute twin-leaf bright green baby sprouts popping out of the furrow!
              const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.16, 5), this.cropSproutMat);
              stem.position.set(px, 0.46, pz);
              const leafL = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), this.cropSproutMat);
              leafL.scale.set(1.3, 0.28, 0.75);
              leafL.position.set(px - 0.07, 0.54, pz);
              leafL.rotation.z = 0.45;
              const leafR = leafL.clone();
              leafR.position.x = px + 0.07;
              leafR.rotation.z = -0.45;
              bed.add(stem, leafL, leafR);
            } else if (stage === 'growing') {
              // Stage 3: Mid-growth leafy plants (young green gourds, half-height wheat, budding cabbages/berries)
              if (kind === 'pumpkin') {
                const bud = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), this.cropPumpkinGreenMat);
                bud.scale.set(1.05, 0.82, 1.05);
                bud.position.set(px, 0.48, pz);
                bud.castShadow = true;
                bed.add(bud);
                for (let lf = 0; lf < 3; lf++) {
                  const la = (lf / 3) * Math.PI * 2;
                  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 5), this.cropLeafDarkMat);
                  leaf.scale.set(1.2, 0.18, 0.9);
                  leaf.position.set(px + Math.cos(la) * 0.24, 0.41, pz + Math.sin(la) * 0.24);
                  bed.add(leaf);
                }
              } else if (kind === 'wheat') {
                for (let s = 0; s < 5; s++) {
                  const a = (s / 5) * Math.PI * 2 + gx;
                  const h = 0.42 + (s % 2) * 0.12;
                  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, h, 5), this.cropWheatGreenMat);
                  stalk.position.set(px + Math.cos(a) * 0.18, 0.38 + h * 0.5, pz + Math.sin(a) * 0.16);
                  stalk.rotation.z = (s - 2) * 0.07;
                  bed.add(stalk);
                }
              } else if (kind === 'cabbage') {
                const young = new THREE.Mesh(new THREE.DodecahedronGeometry(0.19, 1), this.cropCabbageOuterMat);
                young.scale.set(1.1, 0.65, 1.1);
                young.position.set(px, 0.47, pz);
                bed.add(young);
              } else {
                const youngBush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.20, 1), this.cropLeafBrightMat);
                youngBush.position.set(px, 0.49, pz);
                const fl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), this.cropBlossomMat);
                fl.position.set(px + 0.12, 0.60, pz + 0.08);
                bed.add(youngBush, fl);
              }
            } else {
              // Stage 4: FULL MATURE HARVESTABLE PRODUCE!
              if (kind === 'pumpkin') {
                const pk = new THREE.Group();
                pk.position.set(px, 0.42, pz);
                pk.rotation.y = (gx + gz + idx) * 0.9;
                for (let lobe = 0; lobe < 4; lobe++) {
                  const l = new THREE.Mesh(
                    new THREE.SphereGeometry(0.26, 10, 8),
                    lobe % 2 === 0 ? this.cropPumpkinMat : this.cropPumpkinAltMat
                  );
                  l.scale.set(0.82, 0.78, 1.24);
                  l.rotation.y = (lobe / 4) * Math.PI;
                  l.position.y = 0.12;
                  l.castShadow = true;
                  pk.add(l);
                }
                const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.048, 0.18, 6), this.cropLeafDarkMat);
                st.position.set(0.02, 0.34, 0);
                st.rotation.z = -0.22;
                pk.add(st);
                for (let lf = 0; lf < 3; lf++) {
                  const la = (lf / 3) * Math.PI * 2 + 0.4;
                  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.20, 7, 5), this.cropLeafDarkMat);
                  leaf.scale.set(1.25, 0.16, 0.95);
                  leaf.position.set(Math.cos(la) * 0.34, 0.02, Math.sin(la) * 0.34);
                  pk.add(leaf);
                }
                bed.add(pk);
              } else if (kind === 'cabbage') {
                if ((gx + gz + idx) % 2 === 0) {
                  const cb = new THREE.Group();
                  cb.position.set(px, 0.40, pz);
                  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), this.cropCabbageInnerMat);
                  heart.position.y = 0.14;
                  heart.castShadow = true;
                  cb.add(heart);
                  for (let l = 0; l < 6; l++) {
                    const a = (l / 6) * Math.PI * 2;
                    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 5), this.cropCabbageOuterMat);
                    petal.scale.set(1.2, 0.32, 0.95);
                    petal.position.set(Math.cos(a) * 0.22, 0.09, Math.sin(a) * 0.22);
                    petal.rotation.z = -Math.cos(a) * 0.42;
                    petal.rotation.x = Math.sin(a) * 0.42;
                    cb.add(petal);
                  }
                  bed.add(cb);
                } else {
                  for (let c = 0; c < 3; c++) {
                    const ox = Math.cos(c * 2.1) * 0.22;
                    const oz = Math.sin(c * 2.1) * 0.20;
                    const root = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.20, 7), this.cropCarrotMat);
                    root.rotation.x = Math.PI;
                    root.position.set(px + ox, 0.40, pz + oz);
                    const tops = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 6), this.cropLeafBrightMat);
                    tops.position.set(px + ox, 0.62, pz + oz);
                    bed.add(root, tops);
                  }
                }
              } else if (kind === 'wheat') {
                for (let s = 0; s < 6; s++) {
                  const a = (s / 6) * Math.PI * 2 + gx;
                  const ox = Math.cos(a) * 0.24;
                  const oz = Math.sin(a) * 0.20;
                  const h = 0.68 + (s % 3) * 0.14;
                  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, h, 5), this.cropWheatStalkMat);
                  stalk.position.set(px + ox, 0.38 + h * 0.5, pz + oz);
                  stalk.rotation.z = (s - 2.5) * 0.06;
                  const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.18, 4, 6), this.cropWheatHeadMat);
                  head.position.set(px + ox, 0.38 + h + 0.06, pz + oz);
                  head.rotation.z = 0.18;
                  head.castShadow = true;
                  bed.add(stalk, head);
                }
                if (gx === 0 && gz === -1) {
                  const sfStem = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 1.38, 6), this.cropLeafDarkMat);
                  sfStem.position.set(px, 1.06, pz);
                  const sfHead = new THREE.Group();
                  sfHead.position.set(px, 1.74, pz);
                  sfHead.rotation.x = 0.25;
                  for (let p = 0; p < 10; p++) {
                    const pa = (p / 10) * Math.PI * 2;
                    const pet = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), this.cropSunPetalMat);
                    pet.scale.set(0.65, 1.75, 0.32);
                    pet.position.set(Math.cos(pa) * 0.20, Math.sin(pa) * 0.20, 0);
                    pet.rotation.z = pa - Math.PI * 0.5;
                    sfHead.add(pet);
                  }
                  const disc = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), this.cropSunCenterMat);
                  disc.scale.set(1, 1, 0.4);
                  sfHead.add(disc);
                  bed.add(sfStem, sfHead);
                }
              } else {
                const bush = new THREE.Group();
                bush.position.set(px, 0.42, pz);
                for (let b = 0; b < 4; b++) {
                  const ba = (b / 4) * Math.PI * 2 + idx;
                  const puff = new THREE.Mesh(
                    new THREE.DodecahedronGeometry(0.22, 1),
                    b % 2 === 0 ? this.cropLeafDarkMat : this.cropLeafBrightMat
                  );
                  puff.position.set(Math.cos(ba) * 0.14, 0.14 + (b % 2) * 0.08, Math.sin(ba) * 0.14);
                  puff.castShadow = true;
                  bush.add(puff);
                }
                for (let f = 0; f < 5; f++) {
                  const fa = (f / 5) * Math.PI * 2;
                  const berry = new THREE.Mesh(
                    new THREE.SphereGeometry(0.055, 6, 5),
                    f === 4 ? this.cropBlossomMat : this.cropBerryMat
                  );
                  berry.position.set(Math.cos(fa) * 0.24, 0.16 + (f % 2) * 0.12, Math.sin(fa) * 0.24);
                  bush.add(berry);
                }
                bed.add(bush);
              }
            }
          }
        }

        // Gentle floating golden harvest diamond beacon above RIPE crop beds!
        if (stage === 'mature') {
          const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), this.ripeBeaconMat);
          beacon.position.set(0, 1.48, 0);
          bed.add(beacon);
          this.ripeBeacons.push({ mesh: beacon, baseY: 1.48, phase: idx * 1.1 });
        }
      }

      bed.traverse((obj) => {
        obj.userData.farmPlacementId = rec.id;
      });
      this.cropsRoot.add(bed);
    });
  }

  private buildEditorOverlays(): void {
    // 1. Selected item pulsing outline frame
    this.selectionGroup = new THREE.Group();
    this.selectionGroup.visible = false;
    this.group.add(this.selectionGroup);

    // 2. Holographic Build/Move Ghost Preview
    this.ghostGroup = new THREE.Group();
    this.ghostGroup.visible = false;
    this.ghostBoxMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    this.ghostEdgeMat = new THREE.LineBasicMaterial({ color: 0x4ade80 });
    this.group.add(this.ghostGroup);
  }

  private rebuildSelectionOutline(): void {
    while (this.selectionGroup.children.length > 0) {
      this.selectionGroup.remove(this.selectionGroup.children[0]);
    }
    if (!this.buildMode || !this.selectedPlacementId) {
      this.selectionGroup.visible = false;
      return;
    }
    const rec = this.placements.find((r) => r.id === this.selectedPlacementId && !r.stored);
    if (!rec) {
      this.selectionGroup.visible = false;
      return;
    }
    const w = rec.width + 0.55;
    const d = rec.depth + 0.55;
    const h = rec.item_type === 'pen' ? 1.35 : 0.65;
    const boxGeo = new THREE.BoxGeometry(w, h, d);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo),
      new THREE.LineBasicMaterial({ color: 0xfde047 })
    );
    edges.position.y = h * 0.5 + 0.04;
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    pad.rotation.x = -Math.PI * 0.5;
    pad.position.y = 0.06;

    // Front gate direction chevron (+X in local pen space)
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.95, 4),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    arrow.rotation.z = -Math.PI * 0.5;
    arrow.position.set(w * 0.5 + 0.55, 0.35, 0);

    this.selectionGroup.position.set(rec.x, 0, rec.z);
    this.selectionGroup.rotation.y = rec.rotation_y;
    this.selectionGroup.add(edges, pad, arrow);
    this.selectionGroup.visible = true;
  }

  private rebuildGhostPreview(): void {
    while (this.ghostGroup.children.length > 0) {
      this.ghostGroup.remove(this.ghostGroup.children[0]);
    }
    if (!this.ghostSession) {
      this.ghostGroup.visible = false;
      return;
    }
    const rec = this.ghostSession.record;
    const h = rec.item_type === 'pen' ? 1.15 : 0.45;
    const boxGeo = new THREE.BoxGeometry(rec.width, h, rec.depth);
    const fill = new THREE.Mesh(boxGeo, this.ghostBoxMat);
    fill.position.y = h * 0.5 + 0.04;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), this.ghostEdgeMat);
    edges.position.y = h * 0.5 + 0.04;

    // Bright front-gate direction arrow on local `+X` so player clearly sees gate orientation when rotating!
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.48, 1.15, 4),
      new THREE.MeshBasicMaterial({ color: this.ghostSession.valid ? 0x4ade80 : 0xf87171 })
    );
    arrow.rotation.z = -Math.PI * 0.5;
    arrow.position.set(rec.width * 0.5 + 0.72, 0.42, 0);

    this.ghostGroup.add(fill, edges, arrow);
    this.syncGhostTransform();
    this.ghostGroup.visible = true;
  }

  private syncGhostTransform(): void {
    if (!this.ghostSession) return;
    const s = this.ghostSession;
    this.ghostGroup.position.set(s.cursorX, 0, s.cursorZ);
    this.ghostGroup.rotation.y = s.record.rotation_y;
    this.ghostBoxMat.color.setHex(s.valid ? 0x22c55e : 0xef4444);
    this.ghostEdgeMat.color.setHex(s.valid ? 0x86efac : 0xfca5a5);
    const arrow = this.ghostGroup.children[2] as THREE.Mesh | undefined;
    if (arrow && arrow.material instanceof THREE.MeshBasicMaterial) {
      arrow.material.color.setHex(s.valid ? 0x4ade80 : 0xf87171);
    }
  }

  private spawnBurstParticles(x: number, y: number, z: number, colorHex: number, count: number, upward = 4.2): void {
    const geo = new THREE.SphereGeometry(0.09, 6, 5);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.0 + Math.random() * 2.1;
      m.position.set(x + (Math.random() - 0.5) * 1.6, y + Math.random() * 0.4, z + (Math.random() - 0.5) * 1.4);
      this.particleRoot.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: upward * (0.65 + Math.random() * 0.55),
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.45
      });
    }
  }

  private updateCropLifecycleAndVfx(dt: number, elapsed: number): void {
    // Animate golden harvest beacons bobbing gently over ripe crop plots
    for (const b of this.ripeBeacons) {
      b.mesh.position.y = b.baseY + Math.sin(elapsed * 3.2 + b.phase) * 0.14;
      b.mesh.rotation.y = elapsed * 2.2 + b.phase;
    }

    // Animate watering droplets & harvest burst particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particleRoot.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const s = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, s));
    }

    // Periodic live crop growth stage check (~every 0.6s)
    this.cropGrowthCheckTimer += dt;
    if (this.cropGrowthCheckTimer >= 0.6) {
      this.cropGrowthCheckTimer = 0;
      const nowMs = Date.now();
      let anyChanged = false;
      for (const rec of this.placements) {
        if (rec.item_type !== 'crop_plot' || rec.stored || rec.crop_stage === 'empty' || rec.crop_stage === 'mature') {
          continue;
        }
        const g = computeCropGrowth(rec, this.catalog, nowMs);
        if (g.stage !== rec.crop_stage) {
          rec.crop_stage = g.stage;
          anyChanged = true;
          if (g.stage === 'mature') {
            this.spawnBurstParticles(rec.x, 0.7, rec.z, 0xfde047, 10, 3.4);
            this.onPlacementSaved?.(rec);
          }
        }
      }
      if (anyChanged) {
        this.rebuildCropPlots();
        this.onFarmUiStateChanged?.();
      }
    }
  }

  // ============================================================================
  // PUBLIC FARM MANAGEMENT, BUILD MODE & REAL FARMING API
  // ============================================================================

  public setFarmData(catalog: FarmCatalogItem[], placements?: FarmPlacementRecord[]): void {
    if (catalog && catalog.length > 0) {
      this.catalog = catalog;
    }
    if (placements && placements.length > 0) {
      this.placements = placements.map((p) => ({ ...p }));
    }
    this.livestock.rebuildPens(this.placements);
    this.rebuildCropPlots();
    this.rebuildSelectionOutline();
    this.onFarmUiStateChanged?.();
  }

  public setBuildMode(enabled: boolean): void {
    this.buildMode = enabled;
    if (!enabled) {
      this.selectedPlacementId = null;
      this.cancelGhostPlacement();
    }
    this.rebuildSelectionOutline();
    this.onFarmUiStateChanged?.();
  }

  public setSelectedPlacement(id: string | null): void {
    this.selectedPlacementId = id;
    this.rebuildSelectionOutline();
    this.onFarmUiStateChanged?.();
  }

  public getPlacementById(id: string): FarmPlacementRecord | undefined {
    return this.placements.find((r) => r.id === id);
  }

  public getStoredPlacements(): FarmPlacementRecord[] {
    return this.placements.filter((r) => r.stored);
  }

  public raycastFarmGround(raycaster: THREE.Raycaster): { x: number; z: number } | null {
    const hit = raycaster.ray.intersectPlane(this.groundPlane, this.tmpHit);
    if (!hit) return null;
    return { x: hit.x, z: hit.z };
  }

  public raycastFarmPlacement(raycaster: THREE.Raycaster): FarmPlacementRecord | null {
    const targets: THREE.Object3D[] = [this.cropsRoot, this.livestock.pensRoot];
    const hits = raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      let cur: THREE.Object3D | null = h.object;
      while (cur) {
        const pid = cur.userData?.farmPlacementId as string | undefined;
        if (pid) {
          const rec = this.placements.find((r) => r.id === pid && !r.stored);
          if (rec) return rec;
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  public findNearestCropPlot(px: number, pz: number, maxDist = 3.2): FarmPlacementRecord | null {
    let best: FarmPlacementRecord | null = null;
    let bestD = maxDist;
    for (const rec of this.placements) {
      if (rec.item_type !== 'crop_plot' || rec.stored) continue;
      const d = Math.hypot(rec.x - px, rec.z - pz);
      if (d < bestD) {
        bestD = d;
        best = rec;
      }
    }
    return best;
  }

  /**
   * Computes axis-aligned world half-extents of a rotated rectangle so placement validation
   * prevents overlapping the Barn, Silo, Pond, Windmill Cottage, Entry Road, or other pens/crops!
   */
  public canPlaceAt(
    x: number,
    z: number,
    width: number,
    depth: number,
    rotY: number,
    ignoreId?: string
  ): boolean {
    const c = Math.abs(Math.cos(rotY));
    const s = Math.abs(Math.sin(rotY));
    const hx = (width * c + depth * s) * 0.5;
    const hz = (width * s + depth * c) * 0.5;

    // 1. Inside playable ranch fence with breathing margin
    if (x - hx < -33.2 || x + hx > 33.2 || z - hz < -29.2 || z + hz > 23.8) return false;

    const overlapsBox = (bx: number, bz: number, bhx: number, bhz: number) =>
      Math.abs(x - bx) < hx + bhx && Math.abs(z - bz) < hz + bhz;

    // 2. Keep static farm landmarks & entrance avenue unobstructed
    if (overlapsBox(0, 19.6, 2.35, 6.2)) return false;       // Entrance gravel road & Exit Archway
    if (overlapsBox(-24.5, -18.0, 5.5, 4.7)) return false;   // Red Barn
    if (overlapsBox(-30.4, -19.6, 2.8, 2.8)) return false;   // Grain Silo
    if (overlapsBox(5.4, -14.2, 4.8, 3.8)) return false;     // Windmill Cottage
    if (overlapsBox(-2.4, -13.2, 2.2, 1.3)) return false;    // Market Stall
    if (overlapsBox(-22.2, -1.8, 4.1, 3.2)) return false;    // Tranquil Willow Pond

    // 3. Avoid overlapping any other placed Pen or Crop Plot
    for (const other of this.placements) {
      if (other.stored || other.id === ignoreId) continue;
      const oc = Math.abs(Math.cos(other.rotation_y));
      const os = Math.abs(Math.sin(other.rotation_y));
      const ohx = (other.width * oc + other.depth * os) * 0.5 + 0.35;
      const ohz = (other.width * os + other.depth * oc) * 0.5 + 0.35;
      if (overlapsBox(other.x, other.z, ohx, ohz)) return false;
    }

    return true;
  }

  public beginMovePlacement(id: string): boolean {
    const rec = this.placements.find((r) => r.id === id);
    if (!rec) return false;
    this.selectedPlacementId = id;
    this.ghostSession = {
      mode: rec.stored ? 'deploy' : 'move',
      record: { ...rec, stored: false },
      cursorX: rec.stored ? 0 : rec.x,
      cursorZ: rec.stored ? 11.0 : rec.z,
      valid: true
    };
    this.ghostSession.valid = this.canPlaceAt(
      this.ghostSession.cursorX,
      this.ghostSession.cursorZ,
      rec.width,
      rec.depth,
      rec.rotation_y,
      rec.id
    );
    this.rebuildGhostPreview();
    this.onFarmUiStateChanged?.();
    return true;
  }

  public beginNewPlacement(itemType: 'pen' | 'crop_plot', speciesId: string): void {
    const id = `${itemType === 'pen' ? 'pen' : 'crop'}_${speciesId || 'plot'}_${Date.now().toString(36).slice(-5)}`;
    let record: FarmPlacementRecord;
    if (itemType === 'pen') {
      const meta = getPenMeta(speciesId, this.catalog);
      record = {
        id,
        item_type: 'pen',
        species_id: meta.species_id,
        label: `${meta.icon} ${meta.ten.toUpperCase()}`,
        accent_color: meta.mau_nhan,
        x: 0,
        z: 10,
        rotation_y: 0,
        width: meta.chieu_rong || 10.5,
        depth: meta.chieu_sau || 9.0,
        animal_count: Math.max(1, meta.so_vat_nuoi_mac_dinh || 2),
        crop_stage: 'empty',
        planted_at: null,
        watered: false,
        stored: false
      };
    } else {
      const plotNum = this.placements.filter((r) => r.item_type === 'crop_plot').length + 1;
      const meta = speciesId ? getCropMeta(speciesId, this.catalog) : null;
      record = {
        id,
        item_type: 'crop_plot',
        species_id: speciesId || '',
        label: `Luống #${plotNum}`,
        accent_color: meta?.mau_nhan ?? '#16a34a',
        x: 0,
        z: 16,
        rotation_y: 0,
        width: meta?.chieu_rong || 3.85,
        depth: meta?.chieu_sau || 3.05,
        animal_count: 0,
        crop_stage: speciesId ? 'seed' : 'empty',
        planted_at: speciesId ? Date.now() : null,
        watered: false,
        stored: false
      };
    }
    this.selectedPlacementId = null;
    this.ghostSession = {
      mode: 'new',
      record,
      cursorX: record.x,
      cursorZ: record.z,
      valid: this.canPlaceAt(record.x, record.z, record.width, record.depth, record.rotation_y)
    };
    this.rebuildSelectionOutline();
    this.rebuildGhostPreview();
    this.onFarmUiStateChanged?.();
  }

  public updateGhostCursor(worldX: number, worldZ: number): void {
    if (!this.ghostSession) return;
    // Snap cleanly to 0.5m farm grid
    const sx = Math.round(worldX * 2) * 0.5;
    const sz = Math.round(worldZ * 2) * 0.5;
    this.ghostSession.cursorX = THREE.MathUtils.clamp(sx, -32.0, 32.0);
    this.ghostSession.cursorZ = THREE.MathUtils.clamp(sz, -28.0, 23.0);
    const rec = this.ghostSession.record;
    this.ghostSession.valid = this.canPlaceAt(
      this.ghostSession.cursorX,
      this.ghostSession.cursorZ,
      rec.width,
      rec.depth,
      rec.rotation_y,
      this.ghostSession.mode === 'new' ? undefined : rec.id
    );
    this.syncGhostTransform();
  }

  public rotateActiveSelectionOrGhost(deltaRad = Math.PI * 0.5): string | null {
    if (this.ghostSession) {
      const rec = this.ghostSession.record;
      rec.rotation_y = (rec.rotation_y + deltaRad) % (Math.PI * 2);
      this.ghostSession.valid = this.canPlaceAt(
        this.ghostSession.cursorX,
        this.ghostSession.cursorZ,
        rec.width,
        rec.depth,
        rec.rotation_y,
        this.ghostSession.mode === 'new' ? undefined : rec.id
      );
      this.syncGhostTransform();
      this.onFarmUiStateChanged?.();
      return `🔄 Đã xoay hướng ${rec.label}`;
    }
    if (this.selectedPlacementId) {
      const rec = this.placements.find((r) => r.id === this.selectedPlacementId && !r.stored);
      if (!rec) return null;
      const nextRot = (rec.rotation_y + deltaRad) % (Math.PI * 2);
      if (!this.canPlaceAt(rec.x, rec.z, rec.width, rec.depth, nextRot, rec.id)) {
        return '⚠️ Chỗ này hơi chật để xoay — hãy bấm "Di chuyển" sang khoảng trống rộng hơn!';
      }
      rec.rotation_y = nextRot;
      if (rec.item_type === 'pen') this.livestock.rebuildPens(this.placements);
      else this.rebuildCropPlots();
      this.rebuildSelectionOutline();
      this.spawnBurstParticles(rec.x, 0.5, rec.z, 0xfde047, 8, 2.8);
      this.onPlacementSaved?.(rec);
      this.onFarmUiStateChanged?.();
      return `🔄 Đã xoay ${rec.label} 90°!`;
    }
    return null;
  }

  public confirmGhostPlacement(): { ok: boolean; message: string } {
    if (!this.ghostSession) return { ok: false, message: '' };
    const s = this.ghostSession;
    if (!s.valid) {
      return { ok: false, message: '⚠️ Vị trí đang bị vướng công trình hoặc chuồng khác! Hãy di chuyển sang vùng xanh.' };
    }
    const updated: FarmPlacementRecord = {
      ...s.record,
      x: s.cursorX,
      z: s.cursorZ,
      stored: false
    };
    const existingIdx = this.placements.findIndex((r) => r.id === updated.id);
    if (existingIdx >= 0) {
      this.placements[existingIdx] = updated;
    } else {
      this.placements.push(updated);
    }

    this.ghostSession = null;
    this.ghostGroup.visible = false;
    this.selectedPlacementId = updated.id;

    if (updated.item_type === 'pen') this.livestock.rebuildPens(this.placements);
    else this.rebuildCropPlots();

    this.rebuildSelectionOutline();
    this.spawnBurstParticles(updated.x, 0.45, updated.z, 0x86efac, 14, 3.6);
    this.onPlacementSaved?.(updated);
    this.onFarmUiStateChanged?.();
    return { ok: true, message: `✅ Đã đặt ${updated.label} tại (${updated.x.toFixed(1)}, ${updated.z.toFixed(1)})!` };
  }

  public cancelGhostPlacement(): void {
    this.ghostSession = null;
    this.ghostGroup.visible = false;
    this.onFarmUiStateChanged?.();
  }

  public recallPlacement(id: string): string | null {
    const rec = this.placements.find((r) => r.id === id);
    if (!rec || rec.stored) return null;
    rec.stored = true;
    if (this.selectedPlacementId === id) this.selectedPlacementId = null;
    if (this.ghostSession?.record.id === id) this.cancelGhostPlacement();

    this.spawnBurstParticles(rec.x, 0.55, rec.z, 0x93c5fd, 12, 3.5);
    if (rec.item_type === 'pen') this.livestock.rebuildPens(this.placements);
    else this.rebuildCropPlots();
    this.rebuildSelectionOutline();
    this.onPlacementSaved?.(rec);
    this.onFarmUiStateChanged?.();
    return `📦 Đã thu hồi ${rec.label} vào Kho Nông Trại!`;
  }

  public adjustPenAnimals(id: string, delta: 1 | -1): string | null {
    const rec = this.placements.find((r) => r.id === id && r.item_type === 'pen');
    if (!rec) return null;
    const next = THREE.MathUtils.clamp(rec.animal_count + delta, 0, 8);
    if (next === rec.animal_count) {
      return delta > 0 ? '🐾 Chuồng đã đạt tối đa 8 con vật!' : '🐾 Chuồng hiện đang trống (0 con).';
    }
    rec.animal_count = next;
    if (!rec.stored) {
      this.livestock.rebuildPens(this.placements);
      this.spawnBurstParticles(rec.x, 0.7, rec.z, 0xfef08a, 10, 3.2);
    }
    this.onPlacementSaved?.(rec);
    this.onFarmUiStateChanged?.();
    return `🐾 ${rec.label}: hiện có ${rec.animal_count} con vật!`;
  }

  // ---- REAL FARMING ACTIONS (Plant -> Water -> Grow -> Harvest) ----

  public plantCrop(plotId: string, cropType: FarmCropType): string | null {
    const rec = this.placements.find((r) => r.id === plotId && r.item_type === 'crop_plot' && !r.stored);
    if (!rec) return null;
    const meta = getCropMeta(cropType, this.catalog);
    rec.species_id = cropType;
    rec.accent_color = meta.mau_nhan;
    rec.crop_stage = 'seed';
    rec.planted_at = Date.now();
    rec.watered = false;
    this.rebuildCropPlots();
    this.spawnBurstParticles(rec.x, 0.45, rec.z, 0x86efac, 10, 2.8);
    this.onPlacementSaved?.(rec);
    this.onFarmUiStateChanged?.();
    return `🌱 Đã gieo hạt ${meta.icon} ${meta.ten} vào ${rec.label}! Hãy tưới nước để lớn nhanh ×2!`;
  }

  public waterCrop(plotId: string): string | null {
    const rec = this.placements.find((r) => r.id === plotId && r.item_type === 'crop_plot' && !r.stored);
    if (!rec || rec.crop_stage === 'empty' || rec.crop_stage === 'mature') return null;
    if (rec.watered) return '💧 Luống cây này đã được tưới đẫm nước rồi!';
    // Keep existing elapsed progress smooth while doubling remaining speed!
    const gBefore = computeCropGrowth(rec, this.catalog, Date.now());
    const meta = getCropMeta(rec.species_id, this.catalog);
    const halfDurMs = Math.max(8, meta.thoi_gian_lon_giay || 35) * 500;
    rec.watered = true;
    rec.planted_at = Date.now() - Math.round(gBefore.progress * halfDurMs);
    this.rebuildCropPlots();
    this.spawnBurstParticles(rec.x, 0.65, rec.z, 0x38bdf8, 16, 3.8);
    this.onPlacementSaved?.(rec);
    this.onFarmUiStateChanged?.();
    return `💧 Đã tưới nước cho ${rec.label}! Tốc độ phát triển tăng ×2!`;
  }

  public harvestCrop(plotId: string): {
    ok: boolean;
    message: string;
    coins?: number;
    qty?: number;
  } {
    const rec = this.placements.find((r) => r.id === plotId && r.item_type === 'crop_plot' && !r.stored);
    if (!rec) return { ok: false, message: '' };
    const g = computeCropGrowth(rec, this.catalog, Date.now());
    if (g.stage !== 'mature') {
      return { ok: false, message: `⏳ Cây chưa chín (còn khoảng ${g.remainingSec} giây)!` };
    }
    const cropKey = (rec.species_id || 'pumpkin') as FarmCropType;
    const meta = getCropMeta(cropKey, this.catalog);
    const coins = meta.thu_hoach_xu || 35;
    const qty = meta.thu_hoach_san_luong || 6;

    this.harvestBag.coins += coins;
    this.harvestBag.totalHarvested += qty;
    this.harvestBag.byCrop[cropKey] = (this.harvestBag.byCrop[cropKey] ?? 0) + qty;

    // Reset plot cleanly to empty tilled soil ready for next planting!
    rec.species_id = '';
    rec.crop_stage = 'empty';
    rec.planted_at = null;
    rec.watered = false;

    this.rebuildCropPlots();
    this.spawnBurstParticles(rec.x, 0.72, rec.z, 0xfde047, 18, 4.8);
    this.onPlacementSaved?.(rec);
    this.onFarmUiStateChanged?.();
    return {
      ok: true,
      coins,
      qty,
      message: `🧺 Thu hoạch +${qty} ${meta.icon} ${meta.ten}! (+${coins} Xu Nông Trại)`
    };
  }

  /**
   * Replaces sparse cartoon perimeter trees with:
   *  - 18 rich GPU-wind-animated inside-farm orchard & shade trees (with apples/oranges!)
   *  - 64 lush multi-species trees across 360° surrounding rolling hillsides
   *  - 54+ flowering hydrangeas, wildrose hedges, cosmos bushes, ferns & wildflowers
   *  - Upgraded weathered wood-plank timber ranch fence with vertical posts & corner braces
   */
  private buildOrchardAndSurroundingForest(): void {
    const woodTex = createWoodPlankTexture();
    const fenceMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x8b5e34, roughness: 0.85 });
    const fenceCapMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x6e4724, roughness: 0.88 });
    const appleMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 });

    // 1. Inside-Farm Realistic Fruit Orchard & Perimeter Shade Trees (19 trees, clear of Barn, Silo, Archway & all pens!)
    const innerTrees: [number, number, CoveFoliageVariant, number, number, 'apple' | 'orange' | null][] = [
      // North Orchard & Forest Border
      [-32.5, -31.0, 'conifer-dense', 9.2, 0, null],
      [-21.5, -31.8, 'painterly-oak', 7.6, 0, 'apple'],
      [-13.5, -31.2, 'meadow-birch', 7.6, 0, null],
      [-4.8, -30.8, 'sakura-bonsai', 6.8, 1, null],
      [6.5, -31.2, 'ghibli-cloud-oak', 8.2, 1, null],
      [17.5, -31.0, 'painterly-oak', 7.6, 1, 'orange'],
      [26.5, -30.5, 'maple-autumn', 8.0, 1, null],
      [32.2, -26.5, 'conifer-dense', 9.0, 1, null],
      // East & West Inside-Fence Shade Groves
      [-33.6, -11.0, 'conifer-dense', 8.4, 0, null],
      [-32.2, 12.2, 'painterly-oak', 7.2, 0, 'apple'],
      [-31.6, 20.5, 'maple-autumn', 7.4, 0, null],
      [32.4, -16.5, 'meadow-birch', 8.2, 1, null],
      [32.4, -1.8, 'painterly-oak', 7.4, 0, 'orange'],
      [32.2, 13.5, 'sakura-bonsai', 6.8, 0, null],
      [31.6, 21.0, 'bamboo-grove', 7.6, 0, null],
      // South Orchard Border flanking the Crop Gardens & Entrance (clear of Entry Archway sightline!)
      [-27.5, 24.4, 'painterly-oak', 7.0, 1, 'apple'],
      [-8.8, 25.4, 'sakura-bonsai', 5.6, 0, null],
      [8.8, 25.4, 'meadow-birch', 6.0, 0, null],
      [27.5, 24.4, 'painterly-oak', 7.2, 0, 'orange']
    ];

    innerTrees.forEach(([tx, tz, variant, height, vIdx, fruitKind], idx) => {
      const tr = createFoliageMassAsset(variant, vIdx, height, false);
      tr.position.set(tx, 0, tz);
      tr.rotation.y = (idx * 1.63) % (Math.PI * 2);

      // Hang ripe glossy fruit clusters inside orchard tree crowns!
      if (fruitKind) {
        const fMat = fruitKind === 'apple' ? appleMat : orangeMat;
        for (let a = 0; a < 7; a++) {
          const ang = (a / 7) * Math.PI * 2 + idx * 0.5;
          const r = 1.15 + (a % 3) * 0.35;
          const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 6), fMat);
          fruit.position.set(
            Math.cos(ang) * r,
            height * (0.48 + (a % 3) * 0.08),
            Math.sin(ang) * r
          );
          tr.add(fruit);
        }
      }

      this.group.add(tr);
      this.circleColliders.push({ x: tx, z: tz, r: variant === 'bamboo-grove' ? 0.95 : 0.72 });
    });

    // 2. Dense 360° Surrounding Countryside Hillside Forest (66 trees rooted cleanly on rolling hills!)
    const forestSpecies: CoveFoliageVariant[] = [
      'painterly-oak',
      'conifer-tall',
      'conifer-dense',
      'meadow-birch',
      'ghibli-cloud-oak',
      'maple-autumn',
      'feathery-poplar',
      'sakura-bonsai',
      'conifer-dense',
      'painterly-oak',
      'bamboo-grove'
    ];

    const addHillsideTree = (x: number, z: number, idx: number, scaleBoost: number, castShad: boolean) => {
      // Keep the South approach corridor right in front of the Lake Exit Gate clear and welcoming
      if (z > 24 && Math.abs(x) < 7.5) return;
      const y = this.sampleHillHeight(x, z);
      const variant = forestSpecies[idx % forestSpecies.length];
      const baseH =
        variant === 'conifer-tall' || variant === 'feathery-poplar'
          ? 10.5
          : variant === 'conifer-dense'
            ? 8.8
            : variant === 'sakura-bonsai'
              ? 6.8
              : 8.2;
      const targetH = baseH * scaleBoost * (0.86 + ((idx * 37) % 10) * 0.032);
      const tree = createFoliageMassAsset(variant, idx % 2, targetH, false);
      tree.position.set(x, y - 0.25, z); // sink root flare 25cm into slope so trunks NEVER float on steep hills!
      tree.rotation.y = (idx * 2.17) % (Math.PI * 2);
      if (!castShad) {
        tree.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            (o as THREE.Mesh).castShadow = false;
          }
        });
      }
      this.group.add(tree);
    };

    // Ring A — Lush Inner Forest Collar just outside the wooden ranch fence (30 trees, shadows ON!)
    const ringACount = 30;
    for (let i = 0; i < ringACount; i++) {
      const ang = (i / ringACount) * Math.PI * 2 + 0.09;
      const rx = 40.5 + ((i * 29) % 7) * 1.4;
      const rz = (Math.sin(ang) > 0 ? 33.0 : 41.5) + ((i * 19) % 6) * 1.3;
      const x = Math.cos(ang) * rx;
      const z = Math.sin(ang) * rz;
      addHillsideTree(x, z, i, 1.0, true);
    }

    // Ring B — Deep Hillside Woodland Belt (36 taller forest trees framing the valley ridges, shadows OFF for 60 FPS!)
    const ringBCount = 36;
    for (let i = 0; i < ringBCount; i++) {
      const ang = (i / ringBCount) * Math.PI * 2 + 0.04;
      const rx = 56.0 + ((i * 41) % 11) * 2.1;
      const rz = (Math.sin(ang) > 0 ? 48.0 : 57.0) + ((i * 31) % 10) * 2.2;
      const x = Math.cos(ang) * rx;
      const z = Math.sin(ang) * rz;
      addHillsideTree(x, z, i + 17, 1.28, false);
    }

    // 3. Rich Botanical Undergrowth: Wildrose Hedges, Hydrangeas, Cosmos, Ferns & Flowerbeds (54 clumps!)
    const shrubSpots: [number, number, CoveFoliageVariant, number][] = [
      // Flanking entrance road & south fence
      [-5.2, 23.8, 'flowerbed-gold', 0.68],
      [5.2, 23.8, 'flowerbed-gold', 0.68],
      [-9.2, 24.4, 'shrub-wildrose', 1.15],
      [9.2, 24.4, 'shrub-wildrose', 1.15],
      [-17.8, 24.5, 'hydrangea-bush', 0.92],
      [17.8, 24.5, 'hydrangea-bush', 0.92],
      [-23.5, 24.5, 'cosmos-bush', 0.95],
      [23.5, 24.5, 'cosmos-bush', 0.95],
      [-31.5, 23.8, 'fern-clump', 1.15],
      [31.5, 23.8, 'fern-clump', 1.15],
      // Along East & West ranch fence borders
      [-33.6, 15.5, 'shrub-wildrose', 1.22],
      [-33.6, 8.2, 'hydrangea-bush', 0.92],
      [-33.6, 0.5, 'fern-clump', 1.12],
      [-33.6, -7.8, 'cosmos-bush', 0.96],
      [-33.6, -15.5, 'fern-clump', 1.18],
      [-33.4, -24.5, 'shrub-wildrose', 1.24],
      [33.6, 16.5, 'hydrangea-bush', 0.94],
      [33.6, 8.5, 'shrub-wildrose', 1.20],
      [33.6, 1.2, 'cosmos-bush', 0.95],
      [33.6, -5.5, 'fern-clump', 1.15],
      [33.6, -12.5, 'hydrangea-bush', 0.92],
      [33.4, -21.5, 'shrub-wildrose', 1.24],
      // North orchard & behind Windmill Cottage / Barn
      [-26.5, -28.5, 'fern-clump', 1.22],
      [-18.5, -28.8, 'shrub-wildrose', 1.25],
      [-9.5, -28.5, 'hydrangea-bush', 0.98],
      [1.2, -28.2, 'cosmos-bush', 1.02],
      [11.5, -28.5, 'shrub-wildrose', 1.20],
      [21.5, -28.2, 'hydrangea-bush', 0.96],
      [29.5, -27.5, 'fern-clump', 1.20],
      // Tucked softly beside Windmill Cottage, Barn & outer pen corners (100% clear of gates/walkways!)
      [10.2, -14.8, 'hydrangea-bush', 0.88],
      [10.6, -12.6, 'flowerbed-gold', 0.65],
      [0.4, -14.8, 'cosmos-bush', 0.84],
      [-18.8, -19.2, 'shrub-wildrose', 1.18],
      [-28.2, -13.6, 'fern-clump', 1.08],
      [-16.2, 14.4, 'violet-groundcover', 0.45],
      [16.2, 14.4, 'violet-groundcover', 0.45],
      [-28.6, 14.2, 'flowerbed-gold', 0.65],
      [28.6, 14.2, 'flowerbed-gold', 0.65],
      [-15.8, -8.4, 'hydrangea-bush', 0.82],
      [15.8, -8.4, 'hydrangea-bush', 0.82],
      [-28.8, 3.2, 'cosmos-bush', 0.86],
      [28.8, 3.2, 'cosmos-bush', 0.86]
    ];

    // Plus 14 bright wildflower & wildrose clusters spilling up onto the surrounding green hillsides!
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + 0.25;
      const sx = Math.cos(ang) * 38.5;
      const sz = Math.sin(ang) * (Math.sin(ang) > 0 ? 31.0 : 39.0);
      if (sz > 24 && Math.abs(sx) < 6.5) continue;
      const v: CoveFoliageVariant =
        i % 3 === 0 ? 'shrub-wildrose' : i % 3 === 1 ? 'hydrangea-bush' : 'cosmos-bush';
      shrubSpots.push([sx, sz, v, v === 'shrub-wildrose' ? 1.32 : 1.05]);
    }

    shrubSpots.forEach(([sx, sz, variant, height], idx) => {
      const flora = createFoliageMassAsset(variant, idx % 2, height, false);
      const y = this.sampleHillHeight(sx, sz);
      flora.position.set(sx, y - 0.05, sz);
      flora.rotation.y = (idx * 1.91) % (Math.PI * 2);
      this.group.add(flora);
    });

    // 4. Upgraded Detailed Timber Ranch Fence around the Farm Perimeter (`border = 35.2m`)
    const border = 35.2;
    const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);

      const rail1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, len), fenceMat);
      rail1.position.set((x1 + x2) * 0.5, 0.48, (z1 + z2) * 0.5);
      rail1.rotation.y = yaw;
      rail1.castShadow = true;
      rail1.receiveShadow = true;
      const rail2 = rail1.clone();
      rail2.position.y = 0.96;
      this.group.add(rail1, rail2);

      // Sturdy beveled wooden posts spaced cleanly every ~3.8m
      const steps = Math.max(2, Math.round(len / 3.8));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x1 + dx * t;
        const pz = z1 + dz * t;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.20, 1.28, 0.20), fenceMat);
        post.position.set(px, 0.64, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.24), fenceCapMat);
        cap.position.set(px, 1.30, pz);
        this.group.add(post, cap);
      }
    };

    addFenceSpan(-border, -border, border, -border);
    addFenceSpan(-border, -border, -border, this.exitGateZ);
    addFenceSpan(border, -border, border, this.exitGateZ);
    addFenceSpan(-border, this.exitGateZ, -2.9, this.exitGateZ);
    addFenceSpan(2.9, this.exitGateZ, border, this.exitGateZ);
  }

  /**
   * 1,600+ GPU-wind-swaying 3D meadow grass blade tufts across the countryside meadow,
   * tree bases, fence lines & surrounding green hillsides (strictly excluding paths,
   * buildings, crop beds & pond water!).
   */
  private buildMeadowGrassTufts(): void {
    // Build a crossed 3-blade tapered 3D grass tuft geometry
    const verts: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];
    let vBase = 0;
    for (let b = 0; b < 3; b++) {
      const ang = (b / 3) * Math.PI + 0.25;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const w = 0.072;
      const h = 0.25 + (b % 2) * 0.07;
      const lean = 0.065;
      // 4 vertices per blade (base L/R, mid L/R, tip)
      verts.push(
        -ca * w, 0, -sa * w,
        ca * w, 0, sa * w,
        -ca * w * 0.55 + sa * lean * 0.4, h * 0.55, -sa * w * 0.55 - ca * lean * 0.4,
        ca * w * 0.55 + sa * lean * 0.4, h * 0.55, sa * w * 0.55 - ca * lean * 0.4,
        sa * lean, h, -ca * lean
      );
      for (let k = 0; k < 5; k++) {
        normals.push(0, 1, 0);
      }
      indices.push(
        vBase, vBase + 1, vBase + 2,
        vBase + 1, vBase + 3, vBase + 2,
        vBase + 2, vBase + 3, vBase + 4
      );
      vBase += 5;
    }
    const tuftGeo = new THREE.BufferGeometry();
    tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    tuftGeo.setIndex(indices);

    const tuftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      side: THREE.DoubleSide
    });
    tuftMat.customProgramCacheKey = () => 'farm-meadow-grass-wind-v1';
    tuftMat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrassTime = this.grassWindUniforms.uGrassTime;
      shader.uniforms.uGrassStrength = this.grassWindUniforms.uGrassStrength;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uGrassTime;
        uniform float uGrassStrength;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float tipMask = smoothstep(0.02, 0.38, position.y);
        vec4 wInst = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uGrassTime * 2.1 + wInst.x * 0.35 + wInst.z * 0.28) * uGrassStrength * tipMask;
        transformed.x += sway;
        transformed.z += sway * 0.55;`
      );
    };

    const isClearForGrass = (x: number, z: number): boolean => {
      // Keep central entrance lane & stepping-stone avenue clean
      if (Math.abs(x) < 2.85 && z > -10.5 && z < 26.8) return false;
      // Keep Barn, Silo & Windmill Cottage footprints clean
      if (x > -33.2 && x < -16.5 && z > -23.0 && z < -12.5) return false;
      if (x > -4.8 && x < 10.2 && z > -18.0 && z < -9.5) return false;
      // Keep Pond water clean
      if (Math.hypot(x - -22.2, z - -1.8) < 4.2) return false;
      // Keep 12 Crop Beds clean
      if (z > 15.6 && z < 23.6 && Math.abs(x) > 8.1 && Math.abs(x) < 22.9) return false;
      // Keep inside the 7 fenced animal pens velvety smooth (grass grows lushly around outer borders & hills!)
      if (z > -7.4 && z < 13.4 && Math.abs(x) > 2.9 && Math.abs(x) < 14.4) return false;
      if (z > 4.6 && z < 13.4 && Math.abs(x) > 17.6 && Math.abs(x) < 27.4) return false;
      if (z > -7.4 && z < 1.4 && x > 17.6 && x < 27.4) return false;
      return true;
    };

    const pts: [number, number, number][] = [];
    // Deterministic lush meadow + hillside grass placement
    for (let i = 0; i < 2800; i++) {
      const h1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 78.233 + 1.618) * 29481.2317;
      const r2 = h2 - Math.floor(h2);
      const x = (r1 - 0.5) * 112;
      const z = (r2 - 0.5) * 110 - 4;
      if (!isClearForGrass(x, z)) continue;
      const y = this.sampleHillHeight(x, z);
      pts.push([x, y, z]);
      if (pts.length >= 1900) break;
    }

    const grassInst = new THREE.InstancedMesh(tuftGeo, tuftMat, pts.length);
    grassInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const palette = [0x76c44e, 0x67b546, 0x89d159, 0x5ea840, 0x97da64];

    pts.forEach(([gx, gy, gz], i) => {
      dummy.position.set(gx, gy - 0.02, gz);
      dummy.rotation.set(0, (i * 2.399) % (Math.PI * 2), 0);
      const s = 0.78 + ((i * 19) % 10) * 0.068;
      dummy.scale.set(s, s * (0.85 + ((i * 7) % 5) * 0.1), s);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
      col.setHex(palette[i % palette.length]);
      grassInst.setColorAt(i, col);
    });
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    this.group.add(grassInst);
  }

  private buildCloudsAndButterflies(): void {
    // 1. Soft sunlit drifting 3D cumulus clouds across the countryside sky
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
      emissive: 0xdbeeff,
      emissiveIntensity: 0.18
    });
    for (let i = 0; i < 14; i++) {
      const cg = new THREE.Group();
      const x = -105 + i * 16 + ((i * 23) % 11);
      const y = 31 + (i % 4) * 3.2;
      const z = -78 + ((i * 37) % 135);
      cg.position.set(x, y, z);

      const puffSpecs: [number, number, number, number][] = [
        [0, 0.3, 0, 3.6],
        [-3.1, -0.3, 0.5, 2.6],
        [3.2, -0.2, -0.4, 2.8],
        [-1.4, 1.3, -0.6, 2.4],
        [1.5, 1.1, 0.6, 2.3]
      ];
      for (const [px, py, pz, r] of puffSpecs) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
        puff.scale.set(1.25, 0.68, 1.0);
        puff.position.set(px, py, pz);
        cg.add(puff);
      }
      const sc = 0.85 + (i % 4) * 0.28;
      cg.scale.setScalar(sc);
      this.group.add(cg);
      this.clouds.push({
        group: cg,
        speed: 0.45 + (i % 4) * 0.22,
        baseY: y,
        phase: i * 1.1
      });
    }

    // 2. Cheerful fluttering daytime butterflies over the crop gardens, pond & central flower lane
    const bfColors = [0xfef08a, 0x7dd3fc, 0xfdba74, 0xfbcfe8, 0xffffff];
    const wingGeo = new THREE.PlaneGeometry(0.16, 0.22);
    const bfAnchors: [number, number][] = [
      [-15.5, 19.6], [-10.5, 18.2], [-20.5, 20.8],
      [15.5, 19.6], [10.5, 18.2], [20.5, 20.8],
      [-22.2, -1.8], [-20.5, -3.5], [-6.8, -9.8],
      [0.0, 14.5], [0.0, 3.5], [0.0, -5.5],
      [-4.2, 23.0], [4.2, 23.0], [-14.0, 2.8],
      [14.0, 2.8], [6.5, -10.5], [-12.0, -11.0]
    ];
    bfAnchors.forEach(([bx, bz], i) => {
      const bfMat = new THREE.MeshBasicMaterial({
        color: bfColors[i % bfColors.length],
        side: THREE.DoubleSide
      });
      const g = new THREE.Group();
      g.position.set(bx, 1.3, bz);
      const wingL = new THREE.Mesh(wingGeo, bfMat);
      wingL.position.x = -0.075;
      const wingR = new THREE.Mesh(wingGeo, bfMat);
      wingR.position.x = 0.075;
      g.add(wingL, wingR);
      this.group.add(g);
      this.butterflies.push({
        group: g,
        wingL,
        wingR,
        cx: bx,
        cz: bz,
        radius: 1.6 + (i % 3) * 0.75,
        baseY: 1.15 + (i % 4) * 0.32,
        speed: 0.65 + (i % 4) * 0.18,
        phase: i * 1.7
      });
    });
  }
}
