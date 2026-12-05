import * as THREE from 'three';
import { TimeOfDay } from '../types';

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

type EmoteKind = 'note' | 'moon' | 'carrot' | 'heart';

interface CuteAnimal {
  group: THREE.Group;
  kind: 'cow' | 'pig' | 'duck' | 'sheep' | 'capy';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  targetX: number;
  targetZ: number;
  speed: number;
  pauseTimer: number;
  phase: number;
  head?: THREE.Object3D;
  tail?: THREE.Object3D;
  legs: THREE.Object3D[];
  bubble: THREE.Sprite;
  bubbleBaseY: number;
  bubbleTimer: number;
  bubbleVisible: boolean;
}

function createEmoteBubbleTexture(kind: EmoteKind): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Soft white speech bubble circle + tiny pointer tail
  ctx.save();
  ctx.shadowColor = 'rgba(30, 41, 59, 0.25)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#fffef9';
  ctx.beginPath();
  ctx.arc(64, 56, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(46, 88);
  ctx.lineTo(36, 110);
  ctx.lineTo(64, 94);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  if (kind === 'note') {
    ctx.fillStyle = '#65d16e';
    ctx.strokeStyle = '#43b84d';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(54, 70, 10, 8, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(62, 68);
    ctx.lineTo(62, 36);
    ctx.lineTo(80, 42);
    ctx.lineTo(80, 52);
    ctx.lineTo(62, 46);
    ctx.stroke();
    ctx.fill();
  } else if (kind === 'moon') {
    ctx.fillStyle = '#8b83d6';
    ctx.beginPath();
    ctx.arc(66, 56, 19, 0.35 * Math.PI, 1.75 * Math.PI, false);
    ctx.arc(74, 51, 15, 1.68 * Math.PI, 0.42 * Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(79, 44, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'carrot') {
    ctx.save();
    ctx.translate(64, 58);
    ctx.rotate(0.45);
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(-11, -12);
    ctx.quadraticCurveTo(0, -18, 11, -12);
    ctx.lineTo(2, 22);
    ctx.quadraticCurveTo(0, 26, -2, 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(-6, -18, 4, 9, -0.4, 0, Math.PI * 2);
    ctx.ellipse(0, -20, 4, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(6, -18, 4, 9, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.moveTo(64, 76);
    ctx.bezierCurveTo(38, 60, 38, 36, 53, 36);
    ctx.bezierCurveTo(60, 36, 64, 43, 64, 46);
    ctx.bezierCurveTo(64, 43, 68, 36, 75, 36);
    ctx.bezierCurveTo(90, 36, 90, 60, 64, 76);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCowSpotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Warm creamy-white plush base
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, 512, 256);

  // Smooth organic chocolate-charcoal cow patches (painted flat, zero bumpy spheres!)
  ctx.fillStyle = '#332824';
  const blobs: [number, number, number, number, number][] = [
    [95, 95, 68, 46, 0.25],
    [145, 130, 48, 36, -0.2],
    [290, 82, 74, 48, -0.3],
    [340, 128, 52, 38, 0.2],
    [445, 110, 58, 44, 0.15],
    [40, 160, 42, 30, -0.15],
    [220, 175, 45, 32, 0.1]
  ];
  for (const [x, y, rx, ry, rot] of blobs) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createCowHeadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, 256, 256);
  // Cute forehead patch on one side (just like the cow in the video!)
  ctx.fillStyle = '#332824';
  ctx.beginPath();
  ctx.ellipse(90, 92, 56, 46, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(195, 85, 36, 28, 0.3, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Storybook Cozy Animal Pasture (`FarmLivestockManager`):
 * One spacious, lush sunlit green meadow right in the heart of `/nongtrai`:
 * - Low cream-ivory wooden ranch fence with warm corner lanterns
 * - Storybook Windmill Cottage (terracotta roof, glowing arched windows, spinning wooden sails)
 *   + striped-awning stand + wooden flower cart brimming with sunflowers & daisies
 * - Wooden hay-rack feeder (left), pale-stone sky-blue water troughs (right), straw mats & wildflowers
 * - All ultra-chibi plush animals living together: chubby dairy cows, pastel-pink piggies,
 *   fluffy cloud sheep, snow-white ducks & cinnamon-brown capybara/calves with floating emote bubbles!
 */
export class FarmLivestockManager {
  private readonly animals: CuteAnimal[] = [];
  private readonly glowMats: THREE.MeshStandardMaterial[] = [];
  private readonly emoteMaterials: THREE.SpriteMaterial[] = [];
  private cottageWindmillHub!: THREE.Group;
  private cottageLight!: THREE.PointLight;
  private fireflies!: THREE.Points;

  constructor(
    private readonly parent: THREE.Group,
    private readonly boxColliders: FarmPenBoxCollider[],
    private readonly circleColliders: FarmPenCircleCollider[]
  ) {
    const kinds: EmoteKind[] = ['note', 'moon', 'carrot', 'heart'];
    for (const k of kinds) {
      this.emoteMaterials.push(
        new THREE.SpriteMaterial({
          map: createEmoteBubbleTexture(k),
          transparent: true,
          depthWrite: false
        })
      );
    }

    this.buildStorybookPasture();
    this.buildWindmillCottage();
    this.buildPasturePropsAndTrees();
    this.buildFireflies();
    this.spawnAllCuteAnimals();
  }

  public update(dt: number, elapsed: number, tod: TimeOfDay, isRain: boolean): void {
    const safeDt = Math.min(dt, 0.05);

    if (this.cottageWindmillHub) {
      this.cottageWindmillHub.rotation.z -= safeDt * (isRain ? 1.05 : 0.55);
    }

    const isNight = tod === 'starlight';
    const isWarm = tod === 'golden' || tod === 'dawn';
    const targetGlow = isNight ? 2.1 : isWarm ? 1.35 : 0.45;
    for (const mat of this.glowMats) {
      mat.emissiveIntensity += (targetGlow - mat.emissiveIntensity) * Math.min(1, safeDt * 4);
    }
    if (this.cottageLight) {
      const targetLight = isNight ? 3.2 : isWarm ? 1.6 : 0.3;
      this.cottageLight.intensity += (targetLight - this.cottageLight.intensity) * Math.min(1, safeDt * 4);
    }
    if (this.fireflies) {
      this.fireflies.visible = isNight || isWarm;
      if (this.fireflies.visible) {
        this.fireflies.position.y = Math.sin(elapsed * 1.4) * 0.18;
        this.fireflies.rotation.y = elapsed * 0.04;
      }
    }

    for (const a of this.animals) {
      // Floating emote bubble cycle
      a.bubbleTimer -= safeDt;
      if (a.bubbleTimer <= 0) {
        a.bubbleVisible = !a.bubbleVisible;
        if (a.bubbleVisible) {
          a.bubble.material = this.emoteMaterials[Math.floor(Math.random() * this.emoteMaterials.length)];
          a.bubbleTimer = 3.4 + Math.random() * 2.8;
        } else {
          a.bubbleTimer = 2.8 + Math.random() * 4.5;
        }
      }
      const targetScale = a.bubbleVisible ? 0.92 : 0.001;
      const nextScale = a.bubble.scale.x + (targetScale - a.bubble.scale.x) * Math.min(1, safeDt * 8.5);
      a.bubble.scale.set(nextScale, nextScale, 1);
      a.bubble.visible = nextScale > 0.03;
      a.bubble.position.y = a.bubbleBaseY + Math.sin(elapsed * 3.0 + a.phase) * 0.09;

      if (a.pauseTimer > 0) {
        a.pauseTimer -= safeDt;
        const breath = 1 + Math.sin(elapsed * 2.5 + a.phase) * 0.03;
        a.group.scale.set(1 / Math.sqrt(breath), breath, 1 / Math.sqrt(breath));
        if (a.head) {
          if (a.kind === 'duck') {
            a.head.rotation.x = 0.15 + Math.max(0, Math.sin(elapsed * 6.0 + a.phase)) * 0.32;
          } else {
            a.head.rotation.x = 0.22 + Math.sin(elapsed * 1.8 + a.phase) * 0.11;
          }
        }
        if (a.tail) a.tail.rotation.z = Math.sin(elapsed * 4.2 + a.phase) * 0.26;
        for (const leg of a.legs) leg.rotation.x *= 0.84;
        a.group.position.y = 0;
        a.group.rotation.z *= 0.85;
        if (a.pauseTimer <= 0) {
          a.targetX = a.minX + Math.random() * (a.maxX - a.minX);
          a.targetZ = a.minZ + Math.random() * (a.maxZ - a.minZ);
        }
        continue;
      }

      a.group.scale.set(1, 1, 1);
      const dx = a.targetX - a.group.position.x;
      const dz = a.targetZ - a.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.28) {
        a.pauseTimer = 2.2 + Math.random() * 3.5;
        continue;
      }

      const desiredYaw = Math.atan2(dx, dz);
      let diff = desiredYaw - a.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.group.rotation.y += diff * Math.min(1, safeDt * 4.5);

      const step = Math.min(dist, a.speed * safeDt);
      a.group.position.x += (dx / dist) * step;
      a.group.position.z += (dz / dist) * step;

      const strideFreq = a.kind === 'duck' ? 11.0 : a.kind === 'pig' ? 8.6 : 6.2;
      const swing = Math.sin(elapsed * strideFreq + a.phase);
      if (a.legs.length >= 4) {
        a.legs[0].rotation.x = swing * 0.35;
        a.legs[1].rotation.x = -swing * 0.35;
        a.legs[2].rotation.x = -swing * 0.35;
        a.legs[3].rotation.x = swing * 0.35;
      } else if (a.legs.length === 2) {
        a.legs[0].rotation.x = swing * 0.45;
        a.legs[1].rotation.x = -swing * 0.45;
      }
      if (a.head) a.head.rotation.x = Math.sin(elapsed * strideFreq * 0.5 + a.phase) * 0.07;
      if (a.tail) a.tail.rotation.z = Math.sin(elapsed * 5.2 + a.phase) * 0.32;
      // Super cute plushie waddle & bounce
      a.group.position.y = Math.abs(swing) * (a.kind === 'duck' || a.kind === 'sheep' ? 0.08 : 0.045);
      a.group.rotation.z = swing * (a.kind === 'duck' ? 0.11 : 0.05);
    }
  }

  private buildStorybookPasture(): void {
    // Low cream-white painted wooden fence framing the big central meadow:
    // x in [-13.5, 13.5], z in [-7.5, 11.5], wide open South entrance at x in [-2.6, 2.6], z = 11.5
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf6efdc, roughness: 0.78 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xeee4ca, roughness: 0.8 });

    // Soft bright sunlit meadow grass inside the pasture
    const meadow = new THREE.Mesh(
      new THREE.PlaneGeometry(26.8, 18.8),
      new THREE.MeshStandardMaterial({ color: 0x86cc52, roughness: 0.96 })
    );
    meadow.rotation.x = -Math.PI / 2;
    meadow.position.set(0, 0.015, 2.0);
    meadow.receiveShadow = true;
    this.parent.add(meadow);

    const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) return;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const yaw = Math.atan2(dx, dz);

      for (const ry of [0.34, 0.70]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.11, len), railMat);
        rail.position.set(mx, ry, mz);
        rail.rotation.y = yaw;
        rail.castShadow = true;
        this.parent.add(rail);
      }

      const posts = Math.max(2, Math.round(len / 2.2) + 1);
      for (let i = 0; i < posts; i++) {
        const t = i / (posts - 1);
        const px = x1 + dx * t;
        const pz = z1 + dz * t;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.96, 0.18), postMat);
        post.position.set(px, 0.48, pz);
        post.castShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.22), postMat);
        cap.position.set(px, 0.98, pz);
        this.parent.add(post, cap);
      }

      if (Math.abs(dx) >= Math.abs(dz)) {
        this.boxColliders.push({ cx: mx, cz: mz, hx: len * 0.5 + 0.08, hz: 0.18 });
      } else {
        this.boxColliders.push({ cx: mx, cz: mz, hx: 0.18, hz: len * 0.5 + 0.08 });
      }
    };

    // North back fence
    addFenceSpan(-13.5, -7.5, 13.5, -7.5);
    // West & East fences
    addFenceSpan(-13.5, -7.5, -13.5, 11.5);
    addFenceSpan(13.5, -7.5, 13.5, 11.5);
    // South fence with wide open central entrance (x: -2.6 to 2.6)
    addFenceSpan(-13.5, 11.5, -2.6, 11.5);
    addFenceSpan(2.6, 11.5, 13.5, 11.5);

    // Warm glowing lanterns on the entrance gate posts & back fence corners
    const addPostLantern = (x: number, y: number, z: number) => {
      const capMat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.75 });
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0xfff5cc,
        emissive: 0xffb347,
        emissiveIntensity: 0.7,
        roughness: 0.25
      });
      this.glowMats.push(glowMat);
      const lg = new THREE.Group();
      lg.position.set(x, y, z);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 0.24, 8), glowMat);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.13, 8), capMat);
      roof.position.y = 0.17;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 8), capMat);
      base.position.y = -0.13;
      lg.add(glass, roof, base);
      this.parent.add(lg);
    };

    addPostLantern(-2.6, 1.18, 11.5);
    addPostLantern(2.6, 1.18, 11.5);
    addPostLantern(-13.5, 1.18, -7.5);
    addPostLantern(13.5, 1.18, -7.5);
    addPostLantern(0.0, 1.18, -7.5);
  }

  private buildWindmillCottage(): void {
    // Storybook Cream Cottage + Terracotta Roof + Warm Glowing Windows + Spinning Windmill right behind pasture!
    const stuccoMat = new THREE.MeshStandardMaterial({ color: 0xfbf5e6, roughness: 0.82 });
    const trimWoodMat = new THREE.MeshStandardMaterial({ color: 0xa66f42, roughness: 0.8 });
    const roofTileMat = new THREE.MeshStandardMaterial({ color: 0xdd6b42, roughness: 0.68 });
    const roofTrimMat = new THREE.MeshStandardMaterial({ color: 0xf6eedb, roughness: 0.75 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cb, roughness: 0.88 });
    const winGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffefad,
      emissive: 0xffa73b,
      emissiveIntensity: 0.85,
      roughness: 0.25
    });
    this.glowMats.push(winGlowMat);

    const cottage = new THREE.Group();
    cottage.position.set(5.2, 0, -13.2);
    cottage.rotation.y = -0.22;

    // Main cozy house body
    const baseStone = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.7, 5.6), stoneMat);
    baseStone.position.y = 0.35;
    baseStone.castShadow = true;
    const walls = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.6, 5.2), stuccoMat);
    walls.position.y = 2.4;
    walls.castShadow = true;
    walls.receiveShadow = true;
    cottage.add(baseStone, walls);

    // Pitched terracotta-orange gable roof (2 slanted slabs + gable triangle)
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.28, 6.1), roofTileMat);
    roofL.position.set(-1.8, 5.25, 0);
    roofL.rotation.z = 0.58;
    roofL.castShadow = true;
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.28, 6.1), roofTileMat);
    roofR.position.set(1.8, 5.25, 0);
    roofR.rotation.z = -0.58;
    roofR.castShadow = true;
    const gable = new THREE.Mesh(new THREE.ConeGeometry(4.55, 2.35, 4), stuccoMat);
    gable.rotation.y = Math.PI * 0.25;
    gable.scale.set(1.0, 1.0, 0.82);
    gable.position.y = 5.3;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 6.2), roofTrimMat);
    ridge.position.set(0, 6.38, 0);
    cottage.add(roofL, roofR, gable, ridge);

    // Warm glowing arched doorway + porch overhang
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.35, 0.22), trimWoodMat);
    doorFrame.position.set(0, 1.55, 2.64);
    const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(1.28, 2.02, 0.26), winGlowMat);
    doorGlow.position.set(0, 1.55, 2.66);
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, 1.15), roofTileMat);
    porchRoof.position.set(0, 2.86, 3.02);
    porchRoof.rotation.x = 0.28;
    cottage.add(doorFrame, doorGlow, porchRoof);

    // Glowing side windows + round attic window
    for (const wx of [-2.05, 2.05]) {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.18), trimWoodMat);
      wf.position.set(wx, 2.25, 2.62);
      const wg = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.22), winGlowMat);
      wg.position.set(wx, 2.25, 2.64);
      cottage.add(wf, wg);
    }
    const atticFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.18, 14), trimWoodMat);
    atticFrame.rotation.x = Math.PI * 0.5;
    atticFrame.position.set(0, 4.75, 2.58);
    const atticGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.22, 14), winGlowMat);
    atticGlow.rotation.x = Math.PI * 0.5;
    atticGlow.position.set(0, 4.75, 2.60);
    cottage.add(atticFrame, atticGlow);

    // Windmill tower rising behind the cottage with spinning wooden sails!
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.95, 8.2, 10), stuccoMat);
    tower.position.set(-1.35, 4.1, -2.6);
    tower.castShadow = true;
    const towerCap = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.7, 10), roofTileMat);
    towerCap.position.set(-1.35, 9.0, -2.6);
    towerCap.castShadow = true;
    cottage.add(tower, towerCap);

    this.cottageWindmillHub = new THREE.Group();
    this.cottageWindmillHub.position.set(-1.35, 7.6, -1.15);
    const hubCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.45, 10), trimWoodMat);
    hubCyl.rotation.x = Math.PI * 0.5;
    this.cottageWindmillHub.add(hubCyl);
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xf4dca0, roughness: 0.82 });
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i / 4) * Math.PI * 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.2, 0.12), trimWoodMat);
      spar.position.y = 2.1;
      const sail = new THREE.Mesh(new THREE.BoxGeometry(1.15, 3.2, 0.06), sailMat);
      sail.position.set(0.45, 2.35, 0.05);
      arm.add(spar, sail);
      this.cottageWindmillHub.add(arm);
    }
    cottage.add(this.cottageWindmillHub);

    // Warm golden ambient glow light from the cottage porch
    this.cottageLight = new THREE.PointLight(0xffb85c, 0.6, 22, 1.6);
    this.cottageLight.position.set(0, 3.0, 4.0);
    cottage.add(this.cottageLight);

    this.parent.add(cottage);
    this.boxColliders.push({ cx: 5.2, cz: -13.2, hx: 3.8, hz: 3.4 });

    // Cute Striped-Awning Stand right next to the cottage (left of cottage, just like the video!)
    const stand = new THREE.Group();
    stand.position.set(-1.2, 0, -11.2);
    stand.rotation.y = 0.12;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 1.3), trimWoodMat);
    counter.position.y = 0.48;
    counter.castShadow = true;
    stand.add(counter);
    for (const px of [-1.45, 1.45]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.55, 8), trimWoodMat);
      p.position.set(px, 1.28, -0.45);
      stand.add(p);
    }
    // Striped cream & terracotta awning
    for (let s = 0; s < 6; s++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.12, 1.9),
        s % 2 === 0 ? roofTrimMat : roofTileMat
      );
      stripe.position.set(-1.45 + s * 0.58, 2.58, 0.1);
      stripe.rotation.x = 0.22;
      stripe.castShadow = true;
      stand.add(stripe);
    }
    this.parent.add(stand);
    this.boxColliders.push({ cx: -1.2, cz: -11.2, hx: 1.75, hz: 0.9 });
  }

  private buildPasturePropsAndTrees(): void {
    const warmWoodMat = new THREE.MeshStandardMaterial({ color: 0xb67d4b, roughness: 0.82 });
    const creamWoodMat = new THREE.MeshStandardMaterial({ color: 0xeee4ca, roughness: 0.8 });
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xf0cc74, roughness: 0.92 });
    const stoneRimMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ec, roughness: 0.78 });
    const skyWaterMat = new THREE.MeshStandardMaterial({
      color: 0x67d8f5,
      emissive: 0x1e6b8a,
      emissiveIntensity: 0.22,
      roughness: 0.2
    });

    // 1. Long raised wooden hay feeder trough on the LEFT side of the pasture (just like video!)
    const feeder = new THREE.Group();
    feeder.position.set(-9.2, 0, 0.2);
    feeder.rotation.y = Math.PI * 0.5;
    const tray = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.42, 1.05), creamWoodMat);
    tray.position.y = 0.52;
    tray.castShadow = true;
    const hayFill = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.24, 0.82), strawMat);
    hayFill.position.y = 0.70;
    for (const lx of [-1.45, 1.45]) {
      for (const lz of [-0.38, 0.38]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), warmWoodMat);
        leg.position.set(lx, 0.26, lz);
        feeder.add(leg);
      }
    }
    feeder.add(tray, hayFill);
    this.parent.add(feeder);
    this.boxColliders.push({ cx: -9.2, cz: 0.2, hx: 0.65, hz: 1.85 });

    // 2. Rectangular pale-stone sparkling blue water trough on the RIGHT side of the pasture (just like video!)
    const addWaterTrough = (x: number, z: number, w: number, d: number) => {
      const tg = new THREE.Group();
      tg.position.set(x, 0, z);
      const basin = new THREE.Mesh(new THREE.BoxGeometry(w, 0.44, d), stoneRimMat);
      basin.position.y = 0.22;
      basin.castShadow = true;
      basin.receiveShadow = true;
      const water = new THREE.Mesh(new THREE.BoxGeometry(w - 0.34, 0.12, d - 0.34), skyWaterMat);
      water.position.y = 0.41;
      tg.add(basin, water);
      this.parent.add(tg);
      this.boxColliders.push({ cx: x, cz: z, hx: w * 0.5 + 0.1, hz: d * 0.5 + 0.1 });
    };
    addWaterTrough(9.8, 3.8, 1.65, 3.1);
    addWaterTrough(5.8, 7.6, 1.25, 1.25);

    // 3. Cute Wooden Flower Cart brimming with yellow sunflowers & white daisies along back fence!
    const cart = new THREE.Group();
    cart.position.set(-5.6, 0, -6.2);
    cart.rotation.y = 0.16;
    const cartBed = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.58, 1.25), warmWoodMat);
    cartBed.position.y = 0.68;
    cartBed.castShadow = true;
    cart.add(cartBed);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x7c4d28, roughness: 0.85 });
    for (const [wx, wz] of [[-0.72, 0.66], [0.72, 0.66], [-0.72, -0.66], [0.72, -0.66]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.10, 12), wheelMat);
      w.rotation.x = Math.PI * 0.5;
      w.position.set(wx, 0.32, wz);
      w.castShadow = true;
      cart.add(w);
    }
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4ca64c, roughness: 0.8 });
    const sunMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    const centerMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.8 });
    const daisyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    for (let i = 0; i < 10; i++) {
      const fx = -0.85 + (i % 5) * 0.42;
      const fz = i < 5 ? -0.26 : 0.26;
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), leafMat);
      bush.position.set(fx, 1.06, fz);
      const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), i % 2 === 0 ? sunMat : daisyMat);
      blossom.position.set(fx, 1.26, fz);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), centerMat);
      dot.position.set(fx, 1.38, fz);
      cart.add(bush, blossom, dot);
    }
    this.parent.add(cart);
    this.boxColliders.push({ cx: -5.6, cz: -6.2, hx: 1.25, hz: 0.75 });

    // 4. Flat golden straw mats & tiny white/yellow wildflowers scattered in the lush pasture
    for (const [hx, hz, ry] of [
      [-8.5, 6.2, 0.18],
      [-4.2, 8.2, -0.22],
      [3.8, -2.6, 0.12],
      [-1.5, -3.5, -0.15]
    ]) {
      const mat = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 0.95), strawMat);
      mat.position.set(hx, 0.04, hz);
      mat.rotation.y = ry;
      mat.receiveShadow = true;
      this.parent.add(mat);
    }

    const flowerColors = [0xffffff, 0xfef08a, 0xfbcfe8];
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4ca64c, roughness: 0.85 });
    for (let i = 0; i < 36; i++) {
      const fx = ((Math.sin(i * 19.3) * 0.5) * 23.0);
      const fz = 2.0 + ((Math.cos(i * 27.1) * 0.5) * 16.0);
      const petalMat = new THREE.MeshBasicMaterial({ color: flowerColors[i % flowerColors.length] });
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), petalMat);
      f.scale.set(1.25, 0.45, 1.25);
      f.position.set(fx, 0.10, fz);
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.09, 4), stemMat);
      s.position.set(fx, 0.045, fz);
      this.parent.add(f, s);
    }

    // 5. Big Lush Storybook Trees & Smooth Pale Boulders framing the pasture (just like video!)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.9 });
    const canopyLightMat = new THREE.MeshStandardMaterial({ color: 0x67b84c, roughness: 0.84 });
    const canopyDeepMat = new THREE.MeshStandardMaterial({ color: 0x4b933b, roughness: 0.86 });
    const treePositions: [number, number, number][] = [
      [-17.2, -10.5, 1.25],
      [-11.5, -13.5, 1.35],
      [15.8, -10.2, 1.30],
      [17.8, 2.5, 1.15],
      [-17.6, 4.0, 1.20]
    ];
    for (const [tx, tz, sc] of treePositions) {
      const tr = new THREE.Group();
      tr.position.set(tx, 0, tz);
      tr.scale.setScalar(sc);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95, 3.8, 10), trunkMat);
      trunk.position.y = 1.9;
      trunk.castShadow = true;
      tr.add(trunk);
      for (const [cx, cy, cz, r, deep] of [
        [0, 4.8, 0, 2.3, false],
        [-1.4, 4.2, 0.7, 1.65, true],
        [1.4, 4.3, -0.6, 1.7, false],
        [0.2, 5.8, -0.4, 1.65, false],
        [-0.7, 4.4, -1.2, 1.5, true]
      ] as [number, number, number, number, boolean][]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), deep ? canopyDeepMat : canopyLightMat);
        puff.position.set(cx, cy, cz);
        puff.castShadow = true;
        tr.add(puff);
      }
      this.parent.add(tr);
      this.circleColliders.push({ x: tx, z: tz, r: 1.05 * sc });
    }

    // Smooth pale storybook boulders near the back fence
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0xdedbd2, roughness: 0.88 });
    for (const [bx, bz, sx, sy, sz] of [
      [-9.5, -10.0, 1.6, 0.95, 1.2],
      [11.2, -10.2, 1.8, 1.05, 1.4]
    ]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), boulderMat);
      rock.scale.set(sx, sy, sz);
      rock.position.set(bx, sy * 0.45, bz);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.parent.add(rock);
      this.circleColliders.push({ x: bx, z: bz, r: Math.max(sx, sz) * 0.85 });
    }
  }

  private buildFireflies(): void {
    const count = 48;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 26;
      pos[i * 3 + 1] = 0.6 + Math.random() * 2.6;
      pos[i * 3 + 2] = 2.0 + (Math.random() - 0.5) * 18;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe588,
      size: 0.22,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    this.fireflies = new THREE.Points(geo, mat);
    this.fireflies.visible = false;
    this.parent.add(this.fireflies);
  }

  private spawnAllCuteAnimals(): void {
    // Roaming bounds comfortably inside the big central pasture (avoiding feeder/troughs)
    const minX = -7.6;
    const maxX = 7.6;
    const minZ = -5.2;
    const maxZ = 9.2;

    // 2× Big Ultra-Chubby Dairy Cows (right in the sunny middle-right like the video!)
    this.spawnCow(3.2, 2.2, minX, maxX, minZ, maxZ);
    this.spawnCow(-2.4, -2.2, minX, maxX, minZ, maxZ);

    // 2× Super-Chubby Pastel-Pink Piggies
    this.spawnPig(-0.6, 3.8, minX, maxX, minZ, maxZ);
    this.spawnPig(4.8, -1.6, minX, maxX, minZ, maxZ);

    // 3× Fluffy Snow-White Cloud Sheep (near the hay feeder on the left like the video!)
    this.spawnSheep(-6.2, 0.4, minX, maxX, minZ, maxZ);
    this.spawnSheep(-5.0, -3.2, minX, maxX, minZ, maxZ);
    this.spawnSheep(1.4, -3.8, minX, maxX, minZ, maxZ);

    // 3× Cute Snow-White Ducks / Chicks
    this.spawnDuck(-2.2, 0.8, minX, maxX, minZ, maxZ);
    this.spawnDuck(1.8, 5.4, minX, maxX, minZ, maxZ);
    this.spawnDuck(-3.8, 5.2, minX, maxX, minZ, maxZ);

    // 2× Chubby Warm-Brown Capybaras / Calves (just like the brown friend in the video!)
    this.spawnBrownCapy(-4.2, 3.2, minX, maxX, minZ, maxZ);
    this.spawnBrownCapy(5.6, 1.2, minX, maxX, minZ, maxZ);
  }

  private createBubble(y: number): THREE.Sprite {
    const mat = this.emoteMaterials[Math.floor(Math.random() * this.emoteMaterials.length)];
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(0, y, 0);
    sprite.scale.set(0.001, 0.001, 1);
    sprite.visible = false;
    return sprite;
  }

  private addCuteEyesAndBlush(
    head: THREE.Group,
    eyeX: number,
    eyeY: number,
    eyeZ: number,
    blushY: number,
    eyeRadius = 0.042
  ): void {
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x261f1e });
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xffa8b8, transparent: true, opacity: 0.65 });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius, 10, 8), eyeMat);
      eye.scale.set(1.0, 1.12, 0.65);
      eye.position.set(side * eyeX, eyeY, eyeZ);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius * 0.36, 6, 6), shineMat);
      shine.position.set(side * eyeX + eyeRadius * 0.28, eyeY + eyeRadius * 0.32, eyeZ + eyeRadius * 0.55);
      const blush = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius * 1.45, 8, 6), blushMat);
      blush.scale.set(1.35, 0.62, 0.35);
      blush.position.set(side * (eyeX + eyeRadius * 1.55), blushY, eyeZ - 0.01);
      head.add(eye, shine, blush);
    }
  }

  private spawnCow(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    // Seamless, super-chubby low-slung marshmallow loaf cow with FLAT painted cow patches!
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const bodyTex = createCowSpotTexture();
    const headTex = createCowHeadTexture();
    const cowBodyMat = new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 0.92, metalness: 0.0 });
    const cowHeadMat = new THREE.MeshStandardMaterial({ map: headTex, roughness: 0.92, metalness: 0.0 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfffdf7, roughness: 0.92 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x332824, roughness: 0.9 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xffd5c8, roughness: 0.86 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xfbe5a2, roughness: 0.78 });

    // Smooth plump capsule-loaf body sitting super low to the grass
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.64, 0.62, 12, 22), cowBodyMat);
    body.rotation.x = Math.PI * 0.5;
    body.scale.set(1.06, 1.0, 0.90);
    body.position.set(0, 0.66, -0.05);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Big adorable marshmallow-rounded head blended snugly into the front of the body
    const head = new THREE.Group();
    head.position.set(0, 0.78, 0.68);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.49, 18, 14), cowHeadMat);
    skull.scale.set(1.12, 0.96, 0.94);
    skull.castShadow = true;

    // Wide soft pastel-peach pill muzzle (just like the cow in the video!)
    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.30, 8, 14), snoutMat);
    snout.rotation.z = Math.PI * 0.5;
    snout.scale.set(1.0, 1.0, 0.78);
    snout.position.set(0, -0.17, 0.34);

    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), darkMat);
      nostril.scale.set(0.85, 1.25, 0.6);
      nostril.position.set(side * 0.14, -0.15, 0.51);

      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), darkMat);
      ear.scale.set(1.55, 0.58, 0.68);
      ear.position.set(side * 0.52, 0.16, -0.04);
      ear.rotation.z = side * -0.18;

      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 8), hornMat);
      horn.position.set(side * 0.24, 0.44, -0.04);
      horn.rotation.z = side * -0.28;
      head.add(nostril, ear, horn);
    }
    this.addCuteEyesAndBlush(head, 0.22, 0.08, 0.44, -0.02, 0.044);
    head.add(skull, snout);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.34, 8), darkMat);
    tail.position.set(0, 0.58, -0.94);
    tail.rotation.x = 0.45;
    g.add(tail);

    // Tiny stubby rounded plushie legs tucked low under the belly
    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.36, 0.34], [0.36, 0.34], [-0.36, -0.42], [0.36, -0.42]]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.12, 6, 10), whiteMat);
      leg.position.set(lx, 0.14, lz);
      leg.castShadow = true;
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.07, 10), darkMat);
      hoof.position.y = -0.10;
      leg.add(hoof);
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.92);
    g.add(bubble);
    this.parent.add(g);
    this.animals.push({
      group: g, kind: 'cow', minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.58,
      pauseTimer: Math.random() * 2.5, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.92,
      bubbleTimer: 0.6 + Math.random() * 3, bubbleVisible: true
    });
  }

  private spawnPig(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    // Seamless squishy baby-pink mochi piggy (body & head smoothly blended into one chubby bean!)
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xffd4df, roughness: 0.88 });
    const earMat = new THREE.MeshStandardMaterial({ color: 0xffb3c6, roughness: 0.86 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xff9eb8, roughness: 0.82 });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x3b2a2a });

    // One smooth plump marshmallow-bean body
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.42, 12, 20), pinkMat);
    body.rotation.x = Math.PI * 0.5;
    body.scale.set(1.06, 1.0, 0.94);
    body.position.set(0, 0.48, -0.02);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Rounded face merged right into the front of the body (no skinny neck!)
    const head = new THREE.Group();
    head.position.set(0, 0.52, 0.34);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), pinkMat);
    skull.scale.set(1.08, 0.96, 0.92);
    skull.castShadow = true;

    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.08, 6, 12), snoutMat);
    snout.rotation.z = Math.PI * 0.5;
    snout.scale.set(1.0, 1.0, 0.72);
    snout.position.set(0, -0.06, 0.37);

    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), darkMat);
      nostril.position.set(side * 0.048, -0.06, 0.435);

      // Cute perky-rounded piggy ears on top
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.22, 10), earMat);
      ear.scale.set(1.0, 1.0, 0.55);
      ear.position.set(side * 0.24, 0.34, 0.04);
      ear.rotation.z = side * -0.35;
      ear.rotation.x = 0.22;
      head.add(nostril, ear);
    }
    this.addCuteEyesAndBlush(head, 0.16, 0.04, 0.36, -0.04, 0.036);
    head.add(skull, snout);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.028, 6, 10), snoutMat);
    tail.position.set(0, 0.50, -0.66);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.22, 0.20], [0.22, 0.20], [-0.22, -0.24], [0.22, -0.24]]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.08, 6, 8), earMat);
      leg.position.set(lx, 0.10, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.48);
    g.add(bubble);
    this.parent.add(g);
    this.animals.push({
      group: g, kind: 'pig', minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.82,
      pauseTimer: Math.random() * 2.0, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.48,
      bubbleTimer: 0.8 + Math.random() * 3.0, bubbleVisible: true
    });
  }

  private spawnDuck(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    // Classic adorable chibi snow-white duck/goose with smooth curved neck & upturned tail (like the video!)
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.85 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xff9f43, roughness: 0.65 });

    // Plump snow-white oval duck body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), whiteMat);
    body.scale.set(0.92, 0.82, 1.32);
    body.position.set(0, 0.30, -0.02);
    body.castShadow = true;

    const wingL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), wingMat);
    wingL.scale.set(0.42, 0.72, 1.25);
    wingL.position.set(-0.26, 0.32, -0.04);
    const wingR = wingL.clone();
    wingR.position.x = 0.26;

    // Cute upturned duck tail
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 10), whiteMat);
    tail.rotation.x = -1.05;
    tail.position.set(0, 0.42, -0.42);

    // Smooth upright white neck connecting body to round head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.34, 12), whiteMat);
    neck.position.set(0, 0.54, 0.20);
    neck.rotation.x = 0.14;
    neck.castShadow = true;
    g.add(body, wingL, wingR, tail, neck);

    const head = new THREE.Group();
    head.position.set(0, 0.72, 0.24);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), whiteMat);
    skull.castShadow = true;
    // Cute flat-rounded orange duck bill
    const beak = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.08, 6, 10), beakMat);
    beak.rotation.x = Math.PI * 0.5;
    beak.scale.set(1.35, 1.0, 0.62);
    beak.position.set(0, -0.03, 0.22);
    this.addCuteEyesAndBlush(head, 0.11, 0.04, 0.17, -0.02, 0.028);
    head.add(skull, beak);
    g.add(head);

    const legs: THREE.Object3D[] = [];
    for (const lx of [-0.09, 0.09]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.12, 0.02);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.12, 6), beakMat);
      shin.position.y = -0.04;
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), beakMat);
      foot.scale.set(1.1, 0.35, 1.45);
      foot.position.set(0, -0.10, 0.04);
      leg.add(shin, foot);
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.38);
    g.add(bubble);
    this.parent.add(g);
    this.animals.push({
      group: g, kind: 'duck', minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.98,
      pauseTimer: Math.random() * 1.8, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.38,
      bubbleTimer: 1.0 + Math.random() * 3.5, bubbleVisible: true
    });
  }

  private spawnSheep(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    // Ultra-fluffy pure snow-white marshmallow cloud sheep with tiny soft-beige face tucked right inside!
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const woolMat = new THREE.MeshStandardMaterial({ color: 0xfffef9, roughness: 0.98 });
    const faceMat = new THREE.MeshStandardMaterial({ color: 0xe8c7a8, roughness: 0.88 });
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0x8c725c, roughness: 0.88 });

    // Big round cloud-ball body of overlapping smooth wool spheres
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 14), woolMat);
    core.scale.set(1.06, 0.96, 1.15);
    core.position.set(0, 0.62, 0);
    core.castShadow = true;
    g.add(core);
    for (const [px, py, pz, r] of [
      [-0.36, 0.72, 0.16, 0.38],
      [0.36, 0.72, 0.16, 0.38],
      [-0.34, 0.66, -0.28, 0.38],
      [0.34, 0.66, -0.28, 0.38],
      [0.0, 0.96, -0.04, 0.42],
      [0.0, 0.64, -0.52, 0.36],
      [0.0, 0.76, 0.42, 0.36]
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), woolMat);
      puff.position.set(px, py, pz);
      puff.castShadow = true;
      g.add(puff);
    }

    // Soft warm-beige tiny cute face tucked snugly into the wool cloud (NOT sticking out dark grey!)
    const head = new THREE.Group();
    head.position.set(0, 0.66, 0.58);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), faceMat);
    skull.scale.set(0.96, 0.90, 0.95);
    skull.castShadow = true;
    const crownWool = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), woolMat);
    crownWool.scale.set(1.25, 0.78, 1.0);
    crownWool.position.set(0, 0.20, -0.05);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), faceMat);
      ear.scale.set(1.35, 0.55, 0.65);
      ear.position.set(side * 0.27, 0.04, -0.04);
      ear.rotation.z = side * -0.45;
      head.add(ear);
    }
    this.addCuteEyesAndBlush(head, 0.10, 0.03, 0.21, -0.03, 0.028);
    head.add(skull, crownWool);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), woolMat);
    tail.position.set(0, 0.62, -0.78);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.22, 0.26], [0.22, 0.26], [-0.22, -0.26], [0.22, -0.26]]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.08, 6, 8), hoofMat);
      leg.position.set(lx, 0.10, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.72);
    g.add(bubble);
    this.parent.add(g);
    this.animals.push({
      group: g, kind: 'sheep', minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.68,
      pauseTimer: Math.random() * 2.5, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.72,
      bubbleTimer: 1.4 + Math.random() * 4.0, bubbleVisible: Math.random() > 0.5
    });
  }

  private spawnBrownCapy(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    // Seamless warm cinnamon-terracotta chubby capybara/loaf friend (just like the brown friend in the video!)
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const furMat = new THREE.MeshStandardMaterial({ color: 0xb85e35, roughness: 0.9 });
    const muzzleMat = new THREE.MeshStandardMaterial({ color: 0xd07c54, roughness: 0.88 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x4a291a, roughness: 0.9 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.50, 10, 18), furMat);
    body.rotation.x = Math.PI * 0.5;
    body.scale.set(0.96, 1.0, 0.90);
    body.position.set(0, 0.42, -0.04);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.54, 0.42);
    const skull = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.20, 8, 14), furMat);
    skull.rotation.x = Math.PI * 0.5;
    skull.scale.set(1.0, 1.0, 0.92);
    skull.castShadow = true;
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), muzzleMat);
    snout.scale.set(1.1, 0.85, 0.85);
    snout.position.set(0, -0.05, 0.24);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), furMat);
      ear.scale.set(0.9, 1.0, 0.6);
      ear.position.set(side * 0.20, 0.20, -0.06);
      head.add(ear);
    }
    this.addCuteEyesAndBlush(head, 0.14, 0.06, 0.22, -0.02, 0.032);
    head.add(skull, snout);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), darkMat);
    tail.position.set(0, 0.44, -0.62);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.20, 0.24], [0.20, 0.24], [-0.20, -0.26], [0.20, -0.26]]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.08, 6, 8), darkMat);
      leg.position.set(lx, 0.10, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.38);
    g.add(bubble);
    this.parent.add(g);
    this.animals.push({
      group: g, kind: 'capy', minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.84,
      pauseTimer: Math.random() * 2.2, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.38,
      bubbleTimer: 1.0 + Math.random() * 3.5, bubbleVisible: true
    });
  }
}
