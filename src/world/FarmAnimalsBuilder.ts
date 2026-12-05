import * as THREE from 'three';

type EmoteKind = 'note' | 'moon' | 'carrot' | 'heart';

export interface DetailedAnimal {
  group: THREE.Group;
  kind: 'cow' | 'sheep' | 'pig' | 'hen' | 'chick' | 'capy' | 'bunny' | 'alpaca';
  radius: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  targetX: number;
  targetZ: number;
  speed: number;
  pauseTimer: number;
  moveTimer: number;
  phase: number;
  head?: THREE.Object3D;
  tail?: THREE.Object3D;
  bell?: THREE.Object3D;
  wings?: THREE.Object3D[];
  ears?: THREE.Object3D[];
  legs: THREE.Object3D[];
  bubble: THREE.Sprite;
  bubbleBaseY: number;
  bubbleTimer: number;
  bubbleVisible: boolean;
}

// ============================================================================
// PROCEDURAL TEXTURES & SUPERELLIPSOID LOAF GEOMETRY FOR PLUSHIE CUTENESS
// ============================================================================

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  grad.addColorStop(0, 'rgba(20, 42, 22, 0.40)');
  grad.addColorStop(0.55, 'rgba(20, 42, 22, 0.18)');
  grad.addColorStop(1, 'rgba(20, 42, 22, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createSoftGradientTexture(topHex: string, midHex: string, bottomHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, topHex);
  g.addColorStop(0.55, midHex);
  g.addColorStop(1, bottomHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeRoundedLoafGeometry(
  rx: number,
  ry: number,
  rz: number,
  power = 0.72,
  widthSegs = 28,
  heightSegs = 22,
  cheekBulge = 0
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, widthSegs, heightSegs);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    let x = Math.sign(ux) * Math.pow(Math.abs(ux), power) * rx;
    const y = Math.sign(uy) * Math.pow(Math.abs(uy), power) * ry;
    const z = Math.sign(uz) * Math.pow(Math.abs(uz), power) * rz;
    if (cheekBulge !== 0 && uy < 0) {
      x *= 1 + Math.abs(uy) * cheekBulge;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCowSpottedMaterial(isHead: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    emissive: 0xfff8ee,
    emissiveIntensity: 0.09
  });

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCowLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCowLocalPos = position;`
      );

    const spotLogic = isHead
      ? `
        float d1 = length((vCowLocalPos - vec3(-0.26, 0.16, 0.22)) / vec3(0.24, 0.21, 0.26));
        float d2 = length((vCowLocalPos - vec3(-0.34, 0.22, -0.05)) / vec3(0.24, 0.22, 0.26));
        float d3 = length((vCowLocalPos - vec3(0.36, 0.26, -0.08)) / vec3(0.18, 0.16, 0.20));
        float spotField = min(min(d1, d2), d3);
        float cowSpotMask = 1.0 - smoothstep(0.95, 1.03, spotField);
        vec3 baseFur = mix(vec3(0.97, 0.95, 0.92), vec3(1.0, 0.995, 0.98), smoothstep(-0.38, 0.22, vCowLocalPos.y));
        vec3 cowCol = mix(baseFur, vec3(0.05, 0.038, 0.034), cowSpotMask);
        diffuseColor.rgb *= cowCol;
      `
      : `
        float s1a = length((vCowLocalPos - vec3(-0.36, 0.34, 0.04)) / vec3(0.40, 0.34, 0.38));
        float s1b = length((vCowLocalPos - vec3(-0.52, 0.08, 0.22)) / vec3(0.28, 0.26, 0.30));
        float s2a = length((vCowLocalPos - vec3(0.36, 0.28, -0.40)) / vec3(0.42, 0.36, 0.40));
        float s2b = length((vCowLocalPos - vec3(0.10, 0.42, -0.58)) / vec3(0.32, 0.28, 0.32));
        float s3  = length((vCowLocalPos - vec3(0.50, 0.12, 0.32)) / vec3(0.28, 0.24, 0.28));
        float s4  = length((vCowLocalPos - vec3(-0.42, -0.04, -0.50)) / vec3(0.28, 0.24, 0.28));
        float spotField = min(min(min(s1a, s1b), min(s2a, s2b)), min(s3, s4));
        float cowSpotMask = 1.0 - smoothstep(0.95, 1.03, spotField);
        vec3 baseFur = mix(vec3(0.95, 0.93, 0.89), vec3(1.0, 0.995, 0.985), smoothstep(-0.50, 0.30, vCowLocalPos.y));
        vec3 cowCol = mix(baseFur, vec3(0.05, 0.038, 0.034), cowSpotMask);
        diffuseColor.rgb *= cowCol;
      `;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCowLocalPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${spotLogic}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance *= (1.0 - cowSpotMask);`
      );
  };
  mat.customProgramCacheKey = () => (isHead ? 'cow_head_spots_v4' : 'cow_body_spots_v4');
  return mat;
}

export function createEmoteBubbleTexture(kind: EmoteKind): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  ctx.save();
  ctx.shadowColor = 'rgba(26, 36, 28, 0.24)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#fffef9';
  ctx.beginPath();
  ctx.arc(64, 55, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(46, 86);
  ctx.lineTo(35, 110);
  ctx.lineTo(64, 93);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  if (kind === 'note') {
    ctx.fillStyle = '#58cf66';
    ctx.strokeStyle = '#3bb54a';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(54, 69, 10, 8, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(62, 67);
    ctx.lineTo(62, 35);
    ctx.lineTo(80, 41);
    ctx.lineTo(80, 51);
    ctx.lineTo(62, 45);
    ctx.stroke();
    ctx.fill();
  } else if (kind === 'moon') {
    ctx.fillStyle = '#8b82d6';
    ctx.beginPath();
    ctx.arc(66, 55, 19, 0.35 * Math.PI, 1.75 * Math.PI, false);
    ctx.arc(74, 50, 15, 1.68 * Math.PI, 0.42 * Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(79, 43, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'carrot') {
    ctx.save();
    ctx.translate(64, 57);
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
    ctx.fillStyle = '#f4656e';
    ctx.beginPath();
    ctx.moveTo(64, 75);
    ctx.bezierCurveTo(37, 59, 37, 35, 53, 35);
    ctx.bezierCurveTo(60, 35, 64, 42, 64, 45);
    ctx.bezierCurveTo(64, 42, 68, 35, 75, 35);
    ctx.bezierCurveTo(91, 35, 91, 59, 64, 75);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function pickNextTarget(a: { group: THREE.Group; minX: number; maxX: number; minZ: number; maxZ: number }): { x: number; z: number } {
  // Always pick a lively destination meaningfully far from the current spot inside the pen!
  const cx = a.group.position.x;
  const cz = a.group.position.z;
  let bestX = a.minX + Math.random() * (a.maxX - a.minX);
  let bestZ = a.minZ + Math.random() * (a.maxZ - a.minZ);
  let bestDist = Math.hypot(bestX - cx, bestZ - cz);
  for (let tries = 0; tries < 5; tries++) {
    const tx = a.minX + Math.random() * (a.maxX - a.minX);
    const tz = a.minZ + Math.random() * (a.maxZ - a.minZ);
    const d = Math.hypot(tx - cx, tz - cz);
    if (d > bestDist) {
      bestDist = d;
      bestX = tx;
      bestZ = tz;
    }
  }
  return { x: bestX, z: bestZ };
}

// ============================================================================
// ULTRA-DETAILED SCULPTED CHIBI ANIMAL FACTORY + LIVELY MOVEMENT AI
// ============================================================================

export class FarmAnimalsFactory {
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly emoteMaterials: THREE.SpriteMaterial[] = [];

  constructor() {
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false
    });
    for (const k of ['note', 'moon', 'carrot', 'heart'] as EmoteKind[]) {
      this.emoteMaterials.push(
        new THREE.SpriteMaterial({
          map: createEmoteBubbleTexture(k),
          transparent: true,
          depthWrite: false
        })
      );
    }
  }

  public updateAnimals(animals: DetailedAnimal[], dt: number, elapsed: number): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);

    for (const a of animals) {
      // Smooth bouncy emote speech bubble cycle
      a.bubbleTimer -= safeDt;
      if (a.bubbleTimer <= 0) {
        a.bubbleVisible = !a.bubbleVisible;
        if (a.bubbleVisible) {
          a.bubble.material = this.emoteMaterials[Math.floor(Math.random() * this.emoteMaterials.length)];
          a.bubbleTimer = 3.2 + Math.random() * 2.5;
        } else {
          a.bubbleTimer = 2.0 + Math.random() * 3.2;
        }
      }
      const targetScale = a.bubbleVisible ? 0.94 : 0.001;
      const nextScale = a.bubble.scale.x + (targetScale - a.bubble.scale.x) * Math.min(1, safeDt * 8.5);
      a.bubble.scale.set(nextScale, nextScale, 1);
      a.bubble.visible = nextScale > 0.03;
      a.bubble.position.y = a.bubbleBaseY + Math.sin(elapsed * 3.4 + a.phase) * 0.10;

      if (a.pauseTimer > 0) {
        a.pauseTimer -= safeDt;
        // Lively cozy idle grazing / pecking / head-looking / ear-wiggling!
        const breath = 1 + Math.sin(elapsed * 3.2 + a.phase) * 0.035;
        a.group.scale.set(1 / Math.sqrt(breath), breath, 1 / Math.sqrt(breath));
        if (a.head) {
          if (a.kind === 'hen' || a.kind === 'chick') {
            a.head.rotation.x = 0.18 + Math.max(0, Math.sin(elapsed * 8.5 + a.phase)) * 0.42;
            a.head.rotation.y = Math.sin(elapsed * 2.5 + a.phase) * 0.25;
          } else {
            a.head.rotation.x = 0.24 + Math.sin(elapsed * 2.6 + a.phase) * 0.16;
            a.head.rotation.y = Math.sin(elapsed * 1.6 + a.phase) * 0.22;
          }
        }
        if (a.tail) a.tail.rotation.z = Math.sin(elapsed * 6.0 + a.phase) * 0.34;
        if (a.bell) a.bell.rotation.z = Math.sin(elapsed * 3.2 + a.phase) * 0.14;
        if (a.ears) {
          const ew = Math.sin(elapsed * 3.5 + a.phase) * 0.12;
          a.ears.forEach((e, idx) => { e.rotation.x = 0.18 + (idx === 0 ? ew : -ew); });
        }
        for (const leg of a.legs) leg.rotation.x *= 0.82;
        a.group.position.y = 0;
        a.group.rotation.z *= 0.85;
        if (a.pauseTimer <= 0) {
          const next = pickNextTarget(a);
          a.targetX = next.x;
          a.targetZ = next.z;
          a.moveTimer = 4.2 + Math.random() * 2.0;
        }
        continue;
      }

      a.group.scale.set(1, 1, 1);
      a.moveTimer -= safeDt;
      const dx = a.targetX - a.group.position.x;
      const dz = a.targetZ - a.group.position.z;
      const dist = Math.hypot(dx, dz);

      // Reached target OR timed out (never gets permanently stuck!)
      if (dist < 0.32 || a.moveTimer <= 0) {
        if (Math.random() < 0.35) {
          // 35% chance to keep exploring immediately to another spot!
          const next = pickNextTarget(a);
          a.targetX = next.x;
          a.targetZ = next.z;
          a.moveTimer = 4.2 + Math.random() * 2.0;
        } else {
          // Short lively grazing pause (0.9s - 2.1s)
          a.pauseTimer = 0.9 + Math.random() * 1.2;
        }
        continue;
      }

      const desiredYaw = Math.atan2(dx, dz);
      let diff = desiredYaw - a.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.group.rotation.y += diff * Math.min(1, safeDt * 6.2);

      const step = Math.min(dist, a.speed * safeDt);
      a.group.position.x = THREE.MathUtils.clamp(a.group.position.x + (dx / dist) * step, a.minX, a.maxX);
      a.group.position.z = THREE.MathUtils.clamp(a.group.position.z + (dz / dist) * step, a.minZ, a.maxZ);

      const strideFreq =
        a.kind === 'chick' ? 14.5
        : a.kind === 'hen' ? 12.2
        : a.kind === 'bunny' ? 8.8
        : a.kind === 'pig' ? 10.5
        : 8.0;
      const swing = Math.sin(elapsed * strideFreq + a.phase);

      if (a.kind === 'bunny') {
        // Joyful bouncy rabbit hop arc!
        const hop = Math.max(0, Math.sin(elapsed * strideFreq + a.phase));
        a.group.position.y = hop * 0.30;
        a.group.rotation.x = -Math.cos(elapsed * strideFreq + a.phase) * 0.14;
        if (a.legs.length >= 4) {
          a.legs[0].rotation.x = -hop * 0.55;
          a.legs[1].rotation.x = -hop * 0.55;
          a.legs[2].rotation.x = hop * 0.65;
          a.legs[3].rotation.x = hop * 0.65;
        }
      } else {
        a.group.rotation.x = 0;
        if (a.legs.length >= 4) {
          a.legs[0].rotation.x = swing * 0.50;
          a.legs[1].rotation.x = -swing * 0.50;
          a.legs[2].rotation.x = -swing * 0.50;
          a.legs[3].rotation.x = swing * 0.50;
        } else if (a.legs.length === 2) {
          a.legs[0].rotation.x = swing * 0.62;
          a.legs[1].rotation.x = -swing * 0.62;
        }
        const hopAmp = a.kind === 'hen' || a.kind === 'chick' ? 0.11 : a.kind === 'sheep' || a.kind === 'pig' ? 0.085 : 0.06;
        a.group.position.y = Math.abs(swing) * hopAmp;
        a.group.rotation.z = swing * (a.kind === 'hen' || a.kind === 'chick' ? 0.14 : 0.065);
      }

      if (a.wings && a.wings.length === 2) {
        const flap = Math.abs(swing) * 0.38;
        a.wings[0].rotation.z = 0.16 + flap;
        a.wings[1].rotation.z = -0.16 - flap;
      }
      if (a.ears) {
        const eb = Math.abs(swing) * 0.22;
        a.ears.forEach((e) => { e.rotation.x = 0.22 + eb; });
      }
      if (a.head) {
        a.head.rotation.x = Math.sin(elapsed * strideFreq * 0.5 + a.phase) * 0.11;
        a.head.rotation.y *= 0.85;
      }
      if (a.tail) a.tail.rotation.z = Math.sin(elapsed * 7.2 + a.phase) * 0.42;
      if (a.bell) a.bell.rotation.z = swing * 0.48;
    }

    // Smooth 2-pass animal-to-animal separation (pushes roommates apart cleanly + steers around!)
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < animals.length; i++) {
        for (let j = i + 1; j < animals.length; j++) {
          const a = animals[i];
          const b = animals[j];
          const dx = b.group.position.x - a.group.position.x;
          const dz = b.group.position.z - a.group.position.z;
          const dist = Math.hypot(dx, dz);
          const minDist = a.radius + b.radius + 0.38;
          if (dist < minDist) {
            const nx = dist > 0.001 ? dx / dist : Math.cos(i + j);
            const nz = dist > 0.001 ? dz / dist : Math.sin(i + j);
            const push = (minDist - dist) * 0.52;
            a.group.position.x = THREE.MathUtils.clamp(a.group.position.x - nx * push, a.minX, a.maxX);
            a.group.position.z = THREE.MathUtils.clamp(a.group.position.z - nz * push, a.minZ, a.maxZ);
            b.group.position.x = THREE.MathUtils.clamp(b.group.position.x + nx * push, b.minX, b.maxX);
            b.group.position.z = THREE.MathUtils.clamp(b.group.position.z + nz * push, b.minZ, b.maxZ);
          }
        }
      }
    }
  }

  private addGroundShadow(g: THREE.Group, rx: number, rz: number): void {
    const sh = new THREE.Mesh(new THREE.CircleGeometry(1, 20), this.shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.scale.set(rx, rz, 1);
    sh.position.y = 0.025;
    g.add(sh);
  }

  private createBubble(y: number): THREE.Sprite {
    const mat = this.emoteMaterials[Math.floor(Math.random() * this.emoteMaterials.length)];
    const sp = new THREE.Sprite(mat);
    sp.position.set(0, y, 0);
    sp.scale.set(0.001, 0.001, 1);
    sp.visible = false;
    return sp;
  }

  private addKawaiiEyes(
    head: THREE.Group,
    eyeX: number,
    eyeY: number,
    eyeZ: number,
    blushY: number,
    r = 0.048,
    sleepy = false
  ): void {
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1c1412 });
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xff8ea6, transparent: true, opacity: 0.78 });

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), eyeMat);
      eye.scale.set(sleepy ? 1.32 : 0.92, sleepy ? 0.46 : 1.18, 0.55);
      eye.position.set(side * eyeX, eyeY, eyeZ);

      const shine1 = new THREE.Mesh(new THREE.SphereGeometry(r * 0.38, 6, 6), shineMat);
      shine1.position.set(side * eyeX - r * 0.22, eyeY + r * 0.32, eyeZ + r * 0.52);

      const shine2 = new THREE.Mesh(new THREE.SphereGeometry(r * 0.19, 6, 6), shineMat);
      shine2.position.set(side * eyeX + r * 0.26, eyeY - r * 0.24, eyeZ + r * 0.50);

      // Soft warm coral-pink oval blush right below each eye
      const blush = new THREE.Mesh(new THREE.SphereGeometry(r * 1.60, 8, 6), blushMat);
      blush.scale.set(1.42, 0.62, 0.30);
      blush.position.set(side * (eyeX + r * 1.48), blushY, eyeZ - 0.015);

      head.add(eye, shine1, shine2, blush);
    }
  }

  private addCuteWSmile(head: THREE.Group, y: number, z: number, scale = 1.0, colorHex = 0x3b2420): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, y + 0.01 * scale, z),
        new THREE.Vector3(side * 0.045 * scale, y - 0.022 * scale, z + 0.01 * scale),
        new THREE.Vector3(side * 0.095 * scale, y + 0.008 * scale, z - 0.005 * scale)
      ]);
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.012 * scale, 6, false), mat);
      head.add(mesh);
    }
  }

  private initMotion(
    g: THREE.Group,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): { targetX: number; targetZ: number; pauseTimer: number; moveTimer: number } {
    const t = pickNextTarget({ group: g, minX, maxX, minZ, maxZ });
    return {
      targetX: t.x,
      targetZ: t.z,
      pauseTimer: Math.random() < 0.7 ? 0 : Math.random() * 0.8, // 70% already walking right on arrival!
      moveTimer: 4.5 + Math.random() * 2.0
    };
  }

  // ==========================================================================
  // 1. 🐄 DAIRY COW (奶牛) — Pillow loaf body, crisp 3D dark Holstein spots,
  //    cute curly forelock hair tufts, wide peach muzzle + 'w' smile, curved
  //    golden horns, bright red collar + swinging gold cowbell, pink udder!
  // ==========================================================================
  public createCow(
    parent: THREE.Group,
    x: number,
    z: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): DetailedAnimal {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addGroundShadow(g, 0.92, 1.16);

    const bodyMat = createCowSpottedMaterial(false);
    const headMat = createCowSpottedMaterial(true);
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xfffef9,
      roughness: 0.88,
      emissive: 0xfff8ee,
      emissiveIntensity: 0.09
    });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x241d1b, roughness: 0.86 });
    const muzzleMat = new THREE.MeshStandardMaterial({
      color: 0xffc6b8,
      roughness: 0.82,
      emissive: 0xffb8a8,
      emissiveIntensity: 0.10
    });
    const innerEarMat = new THREE.MeshStandardMaterial({ color: 0xffb3c1, roughness: 0.82 });
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xffdf73,
      roughness: 0.48,
      emissive: 0xffd24c,
      emissiveIntensity: 0.10
    });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.58 });
    const bellMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.45 });
    const udderMat = new THREE.MeshStandardMaterial({ color: 0xffb5c5, roughness: 0.80 });

    const body = new THREE.Mesh(makeRoundedLoafGeometry(0.68, 0.56, 0.88, 0.72, 30, 22), bodyMat);
    body.position.set(0, 0.76, -0.08);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Pink udder + 4 tiny cute teats under rear belly
    const udder = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), udderMat);
    udder.scale.set(1.05, 0.72, 1.1);
    udder.position.set(0, 0.26, -0.36);
    g.add(udder);
    for (const [tx, tz] of [[-0.08, -0.30], [0.08, -0.30], [-0.08, -0.42], [0.08, -0.42]]) {
      const teat = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.04, 4, 6), udderMat);
      teat.position.set(tx, 0.12, tz);
      g.add(teat);
    }

    // Bright red collar + golden brass cowbell visibly framing neck
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.072, 10, 24), collarMat);
    collar.position.set(0, 0.78, 0.62);
    collar.rotation.x = 0.42;
    collar.castShadow = true;
    g.add(collar);

    const bell = new THREE.Group();
    bell.position.set(0, 0.44, 0.86);
    const bellRing = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.015, 6, 10), bellMat);
    const bellCup = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.13, 0.18, 12), bellMat);
    bellCup.position.y = -0.08;
    const bellClapper = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), bellMat);
    bellClapper.position.y = -0.17;
    bell.add(bellRing, bellCup, bellClapper);
    g.add(bell);

    // Chubby boxy-rounded cow head with curly forelock tufts, peach muzzle & curved horns!
    const head = new THREE.Group();
    head.position.set(0, 1.00, 0.82);

    const skull = new THREE.Mesh(makeRoundedLoafGeometry(0.50, 0.44, 0.45, 0.72, 26, 20, 0.14), headMat);
    skull.castShadow = true;

    // 3 adorable curly cream hair tufts right between the horns!
    for (const [fx, fy, fz, fr] of [
      [0.0, 0.45, 0.12, 0.12],
      [-0.10, 0.43, 0.16, 0.095],
      [0.09, 0.42, 0.15, 0.09]
    ]) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(fr, 10, 8), whiteMat);
      tuft.position.set(fx, fy, fz);
      head.add(tuft);
    }

    const snout = new THREE.Mesh(makeRoundedLoafGeometry(0.44, 0.23, 0.24, 0.68, 22, 16), muzzleMat);
    snout.position.set(0, -0.16, 0.36);
    snout.castShadow = true;
    this.addCuteWSmile(head, -0.25, 0.585, 1.15, 0x2a1f1c);

    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), blackMat);
      nostril.scale.set(0.72, 1.32, 0.55);
      nostril.rotation.z = side * 0.40;
      nostril.position.set(side * 0.17, -0.11, 0.585);

      const ear = new THREE.Group();
      ear.position.set(side * 0.52, 0.17, -0.02);
      ear.rotation.z = side * -0.14;
      ear.rotation.y = side * -0.15;
      const earOuter = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), side < 0 ? blackMat : whiteMat);
      earOuter.scale.set(1.55, 0.64, 0.48);
      earOuter.castShadow = true;
      const earInner = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), innerEarMat);
      earInner.scale.set(1.35, 0.46, 0.35);
      earInner.position.set(0, -0.01, 0.045);
      ear.add(earOuter, earInner);
      ears.push(ear);

      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.24, 0.36, 0.02),
        new THREE.Vector3(side * 0.38, 0.54, 0.08),
        new THREE.Vector3(side * 0.30, 0.67, 0.14)
      ]);
      const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 12, 0.075, 10, false), hornMat);
      horn.castShadow = true;
      const hornTip = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), hornMat);
      hornTip.position.set(side * 0.30, 0.67, 0.14);

      head.add(nostril, ear, horn, hornTip);
    }

    this.addKawaiiEyes(head, 0.23, 0.11, 0.44, -0.02, 0.056);
    head.add(skull, snout);
    g.add(head);

    const tail = new THREE.Group();
    tail.position.set(0, 0.72, -0.94);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.16, -0.14),
      new THREE.Vector3(0, -0.36, -0.10)
    ]);
    const tailStem = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 8, 0.036, 6, false), whiteMat);
    const tailTuft = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), blackMat);
    tailTuft.scale.set(0.85, 1.35, 0.85);
    tailTuft.position.set(0, -0.40, -0.10);
    tail.add(tailStem, tailTuft);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.40, 0.40], [0.40, 0.40], [-0.40, -0.48], [0.40, -0.48]]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.32, lz);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.115, 0.28, 12), whiteMat);
      upper.position.y = -0.11;
      upper.castShadow = true;
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.128, 0.11, 12), blackMat);
      hoof.position.y = -0.26;
      leg.add(upper, hoof);
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(2.16);
    g.add(bubble);
    parent.add(g);
    const m = this.initMotion(g, minX, maxX, minZ, maxZ);

    return {
      group: g, kind: 'cow', radius: 1.05, minX, maxX, minZ, maxZ,
      ...m, speed: 1.15, phase: Math.random() * Math.PI * 2,
      head, tail, bell, ears, legs, bubble, bubbleBaseY: 2.16,
      bubbleTimer: 0.6 + Math.random() * 2.5, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 2. 🐑 FLUFFY SHEEP (绵羊) — 20-puff cotton-candy wool coat, pastel sky-blue
  //    neck ribbon + tiny silver bell, caramel face + bouncy droopy ears + smile!
  // ==========================================================================
  public createSheep(
    parent: THREE.Group,
    x: number,
    z: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): DetailedAnimal {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addGroundShadow(g, 0.80, 0.94);

    const woolTopMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#ffffff', '#fffcf3', '#f4ead8'),
      roughness: 0.96,
      emissive: 0xfffaf0,
      emissiveIntensity: 0.15
    });
    const woolLowerMat = new THREE.MeshStandardMaterial({
      color: 0xfbf4e8,
      roughness: 0.96,
      emissive: 0xfff8ec,
      emissiveIntensity: 0.11
    });
    const faceMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#996444', '#865236', '#72442c'),
      roughness: 0.86
    });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xd4a07e, roughness: 0.85 });
    const darkBrownMat = new THREE.MeshStandardMaterial({ color: 0x4b2c1d, roughness: 0.86 });
    const ribbonMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.55 });
    const bellMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.25, metalness: 0.4 });

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 14), woolTopMat);
    core.scale.set(1.06, 0.92, 1.18);
    core.position.set(0, 0.66, -0.02);
    core.castShadow = true;
    g.add(core);

    const puffs: [number, number, number, number, boolean][] = [
      [0.0, 1.02, -0.06, 0.40, true],
      [-0.36, 0.84, 0.16, 0.35, true],
      [0.36, 0.84, 0.16, 0.35, true],
      [-0.38, 0.80, -0.26, 0.35, true],
      [0.38, 0.80, -0.26, 0.35, true],
      [0.0, 0.90, 0.36, 0.35, true],
      [0.0, 0.84, -0.48, 0.36, true],
      [-0.24, 0.94, 0.14, 0.30, true],
      [0.24, 0.94, 0.14, 0.30, true],
      [-0.24, 0.92, -0.28, 0.30, true],
      [0.24, 0.92, -0.28, 0.30, true],
      [-0.38, 0.50, 0.18, 0.30, false],
      [0.38, 0.50, 0.18, 0.30, false],
      [-0.36, 0.48, -0.26, 0.30, false],
      [0.36, 0.48, -0.26, 0.30, false],
      [0.0, 0.48, -0.54, 0.30, false],
      [-0.22, 0.58, 0.48, 0.28, false],
      [0.22, 0.58, 0.48, 0.28, false]
    ];
    for (const [px, py, pz, r, isTop] of puffs) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), isTop ? woolTopMat : woolLowerMat);
      p.position.set(px, py, pz);
      p.castShadow = true;
      g.add(p);
    }

    // Adorable pastel sky-blue neck ribbon + tiny jingle bell peeking under the wool!
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 18), ribbonMat);
    ribbon.position.set(0, 0.62, 0.52);
    ribbon.rotation.x = 0.45;
    g.add(ribbon);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), bellMat);
    bell.position.set(0, 0.44, 0.72);
    g.add(bell);

    const head = new THREE.Group();
    head.position.set(0, 0.78, 0.68);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 12), faceMat);
    skull.scale.set(0.98, 0.96, 1.04);
    skull.castShadow = true;

    // 5 lush curly white cloud bangs crowning the forehead!
    for (const [hx, hy, hz, hr] of [
      [0, 0.28, 0.02, 0.21],
      [-0.16, 0.24, -0.02, 0.16],
      [0.16, 0.24, -0.02, 0.16],
      [-0.08, 0.26, 0.14, 0.13],
      [0.08, 0.26, 0.14, 0.13]
    ]) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(hr, 10, 8), woolTopMat);
      tuft.position.set(hx, hy, hz);
      head.add(tuft);
    }

    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.32, 0.06, -0.01);
      ear.rotation.z = side * -0.60;
      ear.rotation.x = 0.18;
      const outer = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), faceMat);
      outer.scale.set(1.55, 0.65, 0.50);
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), earInnerMat);
      inner.scale.set(1.3, 0.45, 0.35);
      inner.position.set(0, -0.01, 0.045);
      ear.add(outer, inner);
      head.add(ear);
      ears.push(ear);
    }

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), darkBrownMat);
    nose.scale.set(1.25, 0.75, 0.65);
    nose.position.set(0, -0.08, 0.30);
    this.addCuteWSmile(head, -0.13, 0.295, 0.72, 0x3b2216);

    this.addKawaiiEyes(head, 0.135, 0.04, 0.275, -0.04, 0.042);
    head.add(skull, nose);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), woolTopMat);
    tail.position.set(0, 0.62, -0.82);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.24, 0.28], [0.24, 0.28], [-0.24, -0.28], [0.24, -0.28]]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.28, lz);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.072, 0.28, 10), faceMat);
      limb.position.y = -0.10;
      limb.castShadow = true;
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.08, 0.07, 10), darkBrownMat);
      hoof.position.y = -0.24;
      leg.add(limb, hoof);
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.86);
    g.add(bubble);
    parent.add(g);
    const m = this.initMotion(g, minX, maxX, minZ, maxZ);

    return {
      group: g, kind: 'sheep', radius: 0.88, minX, maxX, minZ, maxZ,
      ...m, speed: 1.25, phase: Math.random() * Math.PI * 2,
      head, tail, bell, ears, legs, bubble, bubbleBaseY: 1.86,
      bubbleTimer: 0.9 + Math.random() * 2.8, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 3. 🐷 CHUBBY PIGGY (小猪) — Squishy pastel-pink pillow body, big bouncy
  //    folded ears, glossy heart-oval snout + 'w' smile, curly corkscrew tail!
  // ==========================================================================
  public createPig(
    parent: THREE.Group,
    x: number,
    z: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): DetailedAnimal {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addGroundShadow(g, 0.72, 0.86);

    const pinkMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#ffe1e9', '#ffd1dd', '#f7b6c7'),
      roughness: 0.84,
      emissive: 0xffd0dc,
      emissiveIntensity: 0.10
    });
    const earOuterMat = new THREE.MeshStandardMaterial({
      color: 0xffb8c9,
      roughness: 0.84,
      emissive: 0xffb8c9,
      emissiveIntensity: 0.09
    });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xf482a0, roughness: 0.82 });
    const snoutMat = new THREE.MeshStandardMaterial({
      color: 0xfb9ab2,
      roughness: 0.74,
      emissive: 0xfa96ae,
      emissiveIntensity: 0.10
    });
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0xc27287, roughness: 0.84 });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x3a2426 });

    const body = new THREE.Mesh(makeRoundedLoafGeometry(0.56, 0.48, 0.62, 0.75, 26, 20), pinkMat);
    body.position.set(0, 0.54, -0.08);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.68, 0.42);
    const skull = new THREE.Mesh(makeRoundedLoafGeometry(0.47, 0.42, 0.42, 0.78, 24, 18, 0.12), pinkMat);
    skull.castShadow = true;

    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.14, 18), snoutMat);
    snout.rotation.x = Math.PI * 0.5;
    snout.scale.set(1.28, 1.0, 0.86);
    snout.position.set(0, -0.05, 0.41);
    this.addCuteWSmile(head, -0.19, 0.405, 0.88, 0x5c2b36);

    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), darkMat);
      nostril.scale.set(0.75, 1.38, 0.6);
      nostril.position.set(side * 0.074, -0.05, 0.484);

      const ear = new THREE.Group();
      ear.position.set(side * 0.34, 0.34, 0.02);
      ear.rotation.z = side * -0.46;
      const earBase = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.34, 12), earOuterMat);
      earBase.scale.set(1.05, 1.0, 0.46);
      earBase.rotation.x = 0.48;
      earBase.castShadow = true;
      const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 10), earInnerMat);
      earInner.scale.set(1.0, 1.0, 0.34);
      earInner.position.set(0, -0.02, 0.056);
      earInner.rotation.x = 0.48;
      ear.add(earBase, earInner);
      head.add(nostril, ear);
      ears.push(ear);
    }

    this.addKawaiiEyes(head, 0.195, 0.08, 0.39, -0.03, 0.046);
    head.add(skull, snout);
    g.add(head);

    const tail = new THREE.Group();
    tail.position.set(0, 0.58, -0.68);
    const curlPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const ang = t * Math.PI * 2.8;
      curlPts.push(new THREE.Vector3(Math.cos(ang) * 0.07, Math.sin(ang) * 0.07, -t * 0.15));
    }
    const curlMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curlPts), 16, 0.028, 6, false),
      snoutMat
    );
    tail.add(curlMesh);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.24, 0.22], [0.24, 0.22], [-0.24, -0.28], [0.24, -0.28]]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.24, lz);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.082, 0.19, 10), pinkMat);
      upper.position.y = -0.08;
      upper.castShadow = true;
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.09, 0.08, 10), hoofMat);
      hoof.position.y = -0.19;
      leg.add(upper, hoof);
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.58);
    g.add(bubble);
    parent.add(g);
    const m = this.initMotion(g, minX, maxX, minZ, maxZ);

    return {
      group: g, kind: 'pig', radius: 0.80, minX, maxX, minZ, maxZ,
      ...m, speed: 1.52, phase: Math.random() * Math.PI * 2,
      head, tail, ears, legs, bubble, bubbleBaseY: 1.58,
      bubbleTimer: 0.7 + Math.random() * 2.5, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 4. 🐔 CHUBBY WHITE HEN (母鸡) + 🐥 GOLDEN BABY CHICK!
  // ==========================================================================
  public createHen(
    parent: THREE.Group,
    x: number,
    z: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): DetailedAnimal {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addGroundShadow(g, 0.44, 0.54);

    const whiteMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#ffffff', '#fffef9', '#eef2f6'),
      roughness: 0.84,
      emissive: 0xffffff,
      emissiveIntensity: 0.14
    });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.86, emissive: 0xffffff, emissiveIntensity: 0.1 });
    const combMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.52, emissive: 0xdc2626, emissiveIntensity: 0.08 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.52 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), whiteMat);
    body.scale.set(0.98, 0.90, 1.24);
    body.position.set(0, 0.42, -0.02);
    body.castShadow = true;
    g.add(body);

    // Layered scalloped wings with feather tips!
    const wings: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.31, 0.46, -0.02);
      const wMain = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), wingMat);
      wMain.scale.set(0.38, 0.78, 1.28);
      wMain.position.set(side * 0.04, -0.05, -0.04);
      const tip1 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), whiteMat);
      tip1.scale.set(0.45, 0.65, 1.4);
      tip1.position.set(side * 0.06, -0.10, -0.22);
      wing.add(wMain, tip1);
      g.add(wing);
      wings.push(wing);
    }

    // 7 layered fanned snow-white tail feathers!
    const tail = new THREE.Group();
    tail.position.set(0, 0.54, -0.40);
    for (let i = -3; i <= 3; i++) {
      const feather = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), whiteMat);
      feather.scale.set(0.48, 1.65 - Math.abs(i) * 0.14, 0.40);
      feather.position.set(i * 0.052, 0.15 - Math.abs(i) * 0.025, -0.06);
      feather.rotation.x = -0.60;
      feather.rotation.z = -i * 0.22;
      feather.castShadow = true;
      tail.add(feather);
    }
    g.add(tail);

    const head = new THREE.Group();
    head.position.set(0, 0.72, 0.24);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), whiteMat);
    skull.castShadow = true;

    // 4-lobe bright crimson hen comb!
    for (const [cy, cz, cr] of [
      [0.24, 0.09, 0.082],
      [0.28, 0.01, 0.096],
      [0.26, -0.07, 0.088],
      [0.21, -0.14, 0.070]
    ]) {
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(cr, 10, 8), combMat);
      lobe.scale.set(0.52, 1.25, 1.0);
      lobe.position.set(0, cy, cz);
      head.add(lobe);
    }

    const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.18, 8), beakMat);
    upperBeak.rotation.x = Math.PI * 0.52;
    upperBeak.position.set(0, -0.01, 0.29);
    const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.13, 8), beakMat);
    lowerBeak.rotation.x = Math.PI * 0.58;
    lowerBeak.position.set(0, -0.055, 0.25);

    for (const side of [-1, 1]) {
      const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), combMat);
      wattle.scale.set(0.85, 1.32, 0.85);
      wattle.position.set(side * 0.048, -0.13, 0.22);
      head.add(wattle);
    }

    this.addKawaiiEyes(head, 0.14, 0.04, 0.20, -0.04, 0.038);
    head.add(skull, upperBeak, lowerBeak);
    g.add(head);

    const legs: THREE.Object3D[] = [];
    for (const lx of [-0.11, 0.11]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.18, 0.02);
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), whiteMat);
      puff.position.y = -0.01;
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.16, 8), beakMat);
      shin.position.y = -0.08;
      leg.add(puff, shin);
      for (const ang of [-0.45, 0, 0.45]) {
        const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.07, 4, 6), beakMat);
        toe.rotation.x = Math.PI * 0.5;
        toe.rotation.z = ang;
        toe.position.set(Math.sin(ang) * 0.04, -0.16, 0.045);
        leg.add(toe);
      }
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.50);
    g.add(bubble);
    parent.add(g);
    const m = this.initMotion(g, minX, maxX, minZ, maxZ);

    return {
      group: g, kind: 'hen', radius: 0.55, minX, maxX, minZ, maxZ,
      ...m, speed: 1.72, phase: Math.random() * Math.PI * 2,
      head, tail, wings, legs, bubble, bubbleBaseY: 1.50,
      bubbleTimer: 0.8 + Math.random() * 2.8, bubbleVisible: true
    };
  }

  public createBabyChick(
    parent: THREE.Group,
    x: number,
    z: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): DetailedAnimal {
    // Super adorable tiny sunny-yellow fluffy baby chick (🐥) hopping with the hens!
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addGroundShadow(g, 0.28, 0.30);

    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xffe066,
      roughness: 0.82,
      emissive: 0xffd43b,
      emissiveIntensity: 0.16
    });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), yellowMat);
    body.scale.set(1.0, 0.94, 1.12);
    body.position.set(0, 0.26, 0);
    body.castShadow = true;
    g.add(body);

    const wings: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.20, 0.28, 0);
      const wm = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), yellowMat);
      wm.scale.set(0.4, 0.72, 1.1);
      wing.add(wm);
      g.add(wing);
      wings.push(wing);
    }

    const head = new THREE.Group();
    head.position.set(0, 0.44, 0.10);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), yellowMat);
    skull.castShadow = true;
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 6), yellowMat);
    tuft.position.set(0, 0.21, 0);
    tuft.rotation.x = -0.25;
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.11, 6), beakMat);
    beak.rotation.x = Math.PI * 0.52;
    beak.position.set(0, -0.01, 0.19);
    this.addKawaiiEyes(head, 0.095, 0.03, 0.145, -0.025, 0.028);
    head.add(skull, tuft, beak);
    g.add(head);

    const legs: THREE.Object3D[] = [];
    for (const lx of [-0.07, 0.07]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.11, 6), beakMat);
      leg.position.set(lx, 0.055, 0.01);
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.05);
    g.add(bubble);
    parent.add(g);
    const m = this.initMotion(g, minX, maxX, minZ, maxZ);

    return {
      group: g, kind: 'chick', radius: 0.36, minX, maxX, minZ, maxZ,
      ...m, speed: 1.95, phase: Math.random() * Math.PI * 2,
      head, wings, legs, bubble, bubbleBaseY: 1.05,
      bubbleTimer: 1.0 + Math.random() * 2.8, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 5. 🦫 ZEN CAPYBARA (水豚) — Warm chestnut loaf, boxy flat-top snout, calm
  //    zen eyes, cute orange Yuzu / daisy balanced right on top of its head!
  // ==========================================================================
  public createCapybara(
    parent: THREE.Group,
    x: number,
    z: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    hasYuzu = true
  ): DetailedAnimal {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addGroundShadow(g, 0.64, 0.88);

    const furMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#cd6f40', '#b85c32', '#944522'),
      roughness: 0.90,
      emissive: 0x8f4320,
      emissiveIntensity: 0.06
    });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x5c2e19, roughness: 0.86 });
    const earMat = new THREE.MeshStandardMaterial({ color: 0x7c3e22, roughness: 0.88 });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xd99b76, roughness: 0.85 });

    const body = new THREE.Mesh(makeRoundedLoafGeometry(0.48, 0.42, 0.66, 0.74, 24, 18), furMat);
    body.position.set(0, 0.46, -0.05);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.64, 0.48);
    const cranium = new THREE.Mesh(makeRoundedLoafGeometry(0.28, 0.25, 0.34, 0.66, 20, 16), furMat);
    cranium.castShadow = true;

    const muzzleTip = new THREE.Mesh(makeRoundedLoafGeometry(0.22, 0.17, 0.10, 0.70, 14, 12), noseMat);
    muzzleTip.position.set(0, -0.02, 0.31);
    this.addCuteWSmile(head, -0.10, 0.365, 0.72, 0x2e150b);

    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.22, 0.23, -0.10);
      const outer = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), earMat);
      outer.scale.set(0.75, 1.08, 0.55);
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), earInnerMat);
      inner.position.set(0, 0, 0.03);
      ear.add(outer, inner);
      head.add(ear);
      ears.push(ear);
    }

    // Iconic tiny orange Yuzu / tangerine with green leaf perched right on the zen capybara's head!
    if (hasYuzu) {
      const yuzu = new THREE.Mesh(
        new THREE.SphereGeometry(0.135, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xff8c1a, roughness: 0.45, emissive: 0xff7700, emissiveIntensity: 0.12 })
      );
      yuzu.scale.set(1.08, 0.88, 1.08);
      yuzu.position.set(0, 0.34, 0.02);
      yuzu.castShadow = true;
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.6 })
      );
      leaf.scale.set(1.5, 0.35, 0.7);
      leaf.position.set(0.07, 0.45, 0.02);
      leaf.rotation.z = 0.38;
      head.add(yuzu, leaf);
    }

    this.addKawaiiEyes(head, 0.17, 0.08, 0.22, -0.02, 0.038, true);
    head.add(cranium, muzzleTip);
    g.add(head);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.20, 0.26], [0.20, 0.26], [-0.20, -0.30], [0.20, -0.30]]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.10, 6, 8), earMat);
      leg.position.set(lx, 0.12, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.56);
    g.add(bubble);
    parent.add(g);
    const m = this.initMotion(g, minX, maxX, minZ, maxZ);

    return {
      group: g, kind: 'capy', radius: 0.76, minX, maxX, minZ, maxZ,
      ...m, speed: 1.24, phase: Math.random() * Math.PI * 2,
      head, ears, legs, bubble, bubbleBaseY: 1.56,
      bubbleTimer: 0.8 + Math.random() * 2.8, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 6. 🐰 WHITE BUNNY (兔子) — Plush snow-white body, bouncing sakura-pink lined
  //    tall ears, pastel bow collar, pink heart-nose + 'w' smile, cotton tail!
  // ==========================================================================
  public createBunny(
    parent: THREE.Group,
    x: number,
    z: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): DetailedAnimal {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addGroundShadow(g, 0.44, 0.52);

    const whiteMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#ffffff', '#fffdf9', '#f2edf0'),
      roughness: 0.88,
      emissive: 0xffffff,
      emissiveIntensity: 0.14
    });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xffa8c2, roughness: 0.78 });
    const bowMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.55 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 12), whiteMat);
    body.scale.set(0.96, 0.92, 1.24);
    body.position.set(0, 0.34, -0.02);
    body.castShadow = true;
    g.add(body);

    // Cute pink neck bow!
    const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), bowMat);
    bowCenter.position.set(0, 0.42, 0.32);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), bowMat);
      wing.scale.set(1.3, 0.85, 0.45);
      wing.position.set(side * 0.08, 0.42, 0.31);
      g.add(wing);
    }
    g.add(bowCenter);

    const head = new THREE.Group();
    head.position.set(0, 0.58, 0.24);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), whiteMat);
    skull.scale.set(1.08, 0.96, 1.0);
    skull.castShadow = true;

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), pinkMat);
    nose.scale.set(1.25, 0.82, 0.7);
    nose.position.set(0, -0.02, 0.27);
    this.addCuteWSmile(head, -0.075, 0.265, 0.65, 0x6b3a48);

    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.12, 0.23, -0.02);
      ear.rotation.z = side * (side > 0 ? -0.24 : 0.12);
      ear.rotation.x = -0.08;
      const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.34, 8, 10), whiteMat);
      outer.scale.set(0.95, 1.0, 0.52);
      outer.position.y = 0.19;
      outer.castShadow = true;
      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.26, 6, 8), pinkMat);
      inner.scale.set(0.9, 1.0, 0.35);
      inner.position.set(0, 0.18, 0.028);
      ear.add(outer, inner);
      head.add(ear);
      ears.push(ear);
    }

    this.addKawaiiEyes(head, 0.13, 0.04, 0.24, -0.04, 0.040);
    head.add(skull, nose);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), whiteMat);
    tail.position.set(0, 0.34, -0.42);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.14, 0.18], [0.14, 0.18], [-0.16, -0.18], [0.16, -0.18]]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.08, 6, 8), whiteMat);
      leg.position.set(lx, 0.09, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.60);
    g.add(bubble);
    parent.add(g);
    const m = this.initMotion(g, minX, maxX, minZ, maxZ);

    return {
      group: g, kind: 'bunny', radius: 0.54, minX, maxX, minZ, maxZ,
      ...m, speed: 1.92, phase: Math.random() * Math.PI * 2,
      head, tail, ears, legs, bubble, bubbleBaseY: 1.60,
      bubbleTimer: 0.9 + Math.random() * 2.8, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 7. 🦙 FLUFFY CREAM ALPACA (羊驼) — Ultra-fluffy multi-puff wool coat & neck,
  //    cute coral scarf with colorful pom-poms, fluffy forehead bangs & smile!
  // ==========================================================================
  public createAlpaca(
    parent: THREE.Group,
    x: number,
    z: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): DetailedAnimal {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addGroundShadow(g, 0.64, 0.82);

    const woolMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#fffcf2', '#f8eed9', '#ebdcc3'),
      roughness: 0.95,
      emissive: 0xfff8ea,
      emissiveIntensity: 0.14
    });
    const faceMat = new THREE.MeshStandardMaterial({ color: 0xf8eed9, roughness: 0.88, emissive: 0xfff8ea, emissiveIntensity: 0.10 });
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0x8d6e53, roughness: 0.86 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0xe68a84, roughness: 0.80 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.68 });

    const body = new THREE.Mesh(makeRoundedLoafGeometry(0.46, 0.42, 0.62, 0.74, 22, 16), woolMat);
    body.position.set(0, 0.72, -0.05);
    body.castShadow = true;
    g.add(body);

    for (const [px, py, pz, r] of [
      [-0.28, 0.84, 0.12, 0.28],
      [0.28, 0.84, 0.12, 0.28],
      [0, 0.98, -0.12, 0.32],
      [-0.26, 0.80, -0.30, 0.28],
      [0.26, 0.80, -0.30, 0.28],
      [0, 0.86, 0.32, 0.26],
      [0, 1.12, 0.34, 0.24],
      [0, 1.34, 0.38, 0.22]
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), woolMat);
      puff.position.set(px, py, pz);
      puff.castShadow = true;
      g.add(puff);
    }

    // Charming coral-red scarf + tiny colorful pom-poms around its fluffy neck!
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 18), scarfMat);
    scarf.position.set(0, 1.08, 0.34);
    scarf.rotation.x = Math.PI * 0.45;
    g.add(scarf);
    const pomColors = [0xfacc15, 0x38bdf8, 0x4ade80, 0xf472b6];
    for (let i = 0; i < 4; i++) {
      const ang = -0.9 + i * 0.6;
      const pom = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 8, 6),
        new THREE.MeshStandardMaterial({ color: pomColors[i], roughness: 0.6 })
      );
      pom.position.set(Math.sin(ang) * 0.26, 1.00, 0.34 + Math.cos(ang) * 0.26);
      g.add(pom);
    }

    const head = new THREE.Group();
    head.position.set(0, 1.58, 0.42);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), faceMat);
    skull.scale.set(0.96, 0.94, 1.12);
    skull.castShadow = true;
    for (const [cx, cy, cz, cr] of [[0, 0.22, -0.02, 0.19], [-0.12, 0.20, 0.04, 0.13], [0.12, 0.20, 0.04, 0.13]]) {
      const crownPuff = new THREE.Mesh(new THREE.SphereGeometry(cr, 10, 8), woolMat);
      crownPuff.position.set(cx, cy, cz);
      head.add(crownPuff);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), noseMat);
    nose.position.set(0, -0.03, 0.29);
    this.addCuteWSmile(head, -0.085, 0.285, 0.72, 0x6b473a);

    const ears: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.15, 0.28, -0.04);
      ear.rotation.z = side * -0.22;
      const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.17, 6, 8), faceMat);
      outer.position.y = 0.08;
      ear.add(outer);
      head.add(ear);
      ears.push(ear);
    }
    this.addKawaiiEyes(head, 0.13, 0.04, 0.25, -0.04, 0.040);
    head.add(skull, nose);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), woolMat);
    tail.position.set(0, 0.78, -0.66);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.20, 0.26], [0.20, 0.26], [-0.20, -0.28], [0.20, -0.28]]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.44, lz);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.072, 0.36, 10), woolMat);
      upper.position.y = -0.14;
      upper.castShadow = true;
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.09, 10), hoofMat);
      hoof.position.y = -0.36;
      leg.add(upper, hoof);
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(2.40);
    g.add(bubble);
    parent.add(g);
    const m = this.initMotion(g, minX, maxX, minZ, maxZ);

    return {
      group: g, kind: 'alpaca', radius: 0.76, minX, maxX, minZ, maxZ,
      ...m, speed: 1.20, phase: Math.random() * Math.PI * 2,
      head, tail, ears, legs, bubble, bubbleBaseY: 2.40,
      bubbleTimer: 0.9 + Math.random() * 2.8, bubbleVisible: true
    };
  }
}
