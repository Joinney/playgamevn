import * as THREE from 'three';

type EmoteKind = 'note' | 'moon' | 'carrot' | 'heart';

export interface DetailedAnimal {
  group: THREE.Group;
  kind: 'cow' | 'sheep' | 'pig' | 'hen' | 'capy' | 'bunny' | 'alpaca';
  radius: number;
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
  bell?: THREE.Object3D;
  wings?: THREE.Object3D[];
  legs: THREE.Object3D[];
  bubble: THREE.Sprite;
  bubbleBaseY: number;
  bubbleTimer: number;
  bubbleVisible: boolean;
}

// ============================================================================
// HIGH-RESOLUTION PROCEDURAL TEXTURES FOR SOFT PLUSH SHADING & MARKINGS
// ============================================================================

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  grad.addColorStop(0, 'rgba(20, 42, 22, 0.42)');
  grad.addColorStop(0.55, 'rgba(20, 42, 22, 0.20)');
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
    emissiveIntensity: 0.08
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
        // Crisp iconic asymmetric Holstein forehead/eye patch + opposite ear-base patch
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
        // 5 crisp organic 3D Holstein patches on plump pillow cow body (ZERO UV stretch!)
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
  mat.customProgramCacheKey = () => (isHead ? 'cow_head_spots_v3' : 'cow_body_spots_v3');
  return mat;
}

export function createEmoteBubbleTexture(kind: EmoteKind): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Soft warm white rounded speech bubble + pointer tail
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

// ============================================================================
// SCULPTED CHIBI ANIMAL FACTORY (1:1 DETAILS MATCHING BOTH REFERENCE VIDEOS)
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
    const safeDt = Math.min(dt, 0.05);

    for (const a of animals) {
      // Smooth bouncy emote speech bubble cycle
      a.bubbleTimer -= safeDt;
      if (a.bubbleTimer <= 0) {
        a.bubbleVisible = !a.bubbleVisible;
        if (a.bubbleVisible) {
          a.bubble.material = this.emoteMaterials[Math.floor(Math.random() * this.emoteMaterials.length)];
          a.bubbleTimer = 3.6 + Math.random() * 2.8;
        } else {
          a.bubbleTimer = 2.6 + Math.random() * 4.2;
        }
      }
      const targetScale = a.bubbleVisible ? 0.96 : 0.001;
      const nextScale = a.bubble.scale.x + (targetScale - a.bubble.scale.x) * Math.min(1, safeDt * 8.5);
      a.bubble.scale.set(nextScale, nextScale, 1);
      a.bubble.visible = nextScale > 0.03;
      a.bubble.position.y = a.bubbleBaseY + Math.sin(elapsed * 3.1 + a.phase) * 0.09;

      if (a.pauseTimer > 0) {
        a.pauseTimer -= safeDt;
        const breath = 1 + Math.sin(elapsed * 2.4 + a.phase) * 0.026;
        a.group.scale.set(1 / Math.sqrt(breath), breath, 1 / Math.sqrt(breath));
        if (a.head) {
          if (a.kind === 'hen') {
            a.head.rotation.x = 0.12 + Math.max(0, Math.sin(elapsed * 6.8 + a.phase)) * 0.34;
          } else {
            a.head.rotation.x = 0.20 + Math.sin(elapsed * 1.9 + a.phase) * 0.12;
          }
        }
        if (a.tail) a.tail.rotation.z = Math.sin(elapsed * 4.5 + a.phase) * 0.28;
        if (a.bell) a.bell.rotation.z = Math.sin(elapsed * 2.4 + a.phase) * 0.08;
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
      if (dist < 0.26) {
        a.pauseTimer = 2.2 + Math.random() * 3.4;
        continue;
      }

      const desiredYaw = Math.atan2(dx, dz);
      let diff = desiredYaw - a.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.group.rotation.y += diff * Math.min(1, safeDt * 4.8);

      const step = Math.min(dist, a.speed * safeDt);
      a.group.position.x += (dx / dist) * step;
      a.group.position.z += (dz / dist) * step;

      const strideFreq = a.kind === 'hen' ? 11.5 : a.kind === 'bunny' ? 8.2 : a.kind === 'pig' ? 8.8 : 6.2;
      const swing = Math.sin(elapsed * strideFreq + a.phase);

      if (a.kind === 'bunny') {
        // Cute arched bunny hop!
        const hop = Math.max(0, Math.sin(elapsed * strideFreq + a.phase));
        a.group.position.y = hop * 0.24;
        if (a.legs.length >= 4) {
          a.legs[0].rotation.x = -hop * 0.45;
          a.legs[1].rotation.x = -hop * 0.45;
          a.legs[2].rotation.x = hop * 0.55;
          a.legs[3].rotation.x = hop * 0.55;
        }
      } else {
        if (a.legs.length >= 4) {
          a.legs[0].rotation.x = swing * 0.34;
          a.legs[1].rotation.x = -swing * 0.34;
          a.legs[2].rotation.x = -swing * 0.34;
          a.legs[3].rotation.x = swing * 0.34;
        } else if (a.legs.length === 2) {
          a.legs[0].rotation.x = swing * 0.48;
          a.legs[1].rotation.x = -swing * 0.48;
        }
        a.group.position.y = Math.abs(swing) * (a.kind === 'hen' || a.kind === 'sheep' ? 0.08 : 0.04);
        a.group.rotation.z = swing * (a.kind === 'hen' ? 0.11 : 0.045);
      }

      if (a.wings && a.wings.length === 2) {
        const flap = Math.abs(swing) * 0.28;
        a.wings[0].rotation.z = 0.15 + flap;
        a.wings[1].rotation.z = -0.15 - flap;
      }
      if (a.head) a.head.rotation.x = Math.sin(elapsed * strideFreq * 0.5 + a.phase) * 0.07;
      if (a.tail) a.tail.rotation.z = Math.sin(elapsed * 5.6 + a.phase) * 0.34;
      if (a.bell) a.bell.rotation.z = swing * 0.36;
    }

    // 2-pass animal-to-animal collision separation so NO two animals ever clip into each other!
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < animals.length; i++) {
        for (let j = i + 1; j < animals.length; j++) {
          const a = animals[i];
          const b = animals[j];
          const dx = b.group.position.x - a.group.position.x;
          const dz = b.group.position.z - a.group.position.z;
          const dist = Math.hypot(dx, dz);
          const minDist = a.radius + b.radius + 0.55;
          if (dist < minDist) {
            const nx = dist > 0.001 ? dx / dist : Math.cos(i + j);
            const nz = dist > 0.001 ? dz / dist : Math.sin(i + j);
            const push = (minDist - dist) * 0.55;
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
    r = 0.046,
    sleepy = false
  ): void {
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e1614 });
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xff9eb0, transparent: true, opacity: 0.72 });

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), eyeMat);
      eye.scale.set(sleepy ? 1.25 : 0.92, sleepy ? 0.52 : 1.15, 0.55);
      eye.position.set(side * eyeX, eyeY, eyeZ);

      const shine1 = new THREE.Mesh(new THREE.SphereGeometry(r * 0.36, 6, 6), shineMat);
      shine1.position.set(side * eyeX - r * 0.22, eyeY + r * 0.30, eyeZ + r * 0.52);

      const shine2 = new THREE.Mesh(new THREE.SphereGeometry(r * 0.18, 6, 6), shineMat);
      shine2.position.set(side * eyeX + r * 0.24, eyeY - r * 0.24, eyeZ + r * 0.50);

      const blush = new THREE.Mesh(new THREE.SphereGeometry(r * 1.48, 8, 6), blushMat);
      blush.scale.set(1.38, 0.62, 0.30);
      blush.position.set(side * (eyeX + r * 1.45), blushY, eyeZ - 0.015);

      head.add(eye, shine1, shine2, blush);
    }
  }

  private makeSmoothBarrelGeometry(length: number, radiusFront: number, radiusMid: number, radiusBack: number): THREE.LatheGeometry {
    const pts: THREE.Vector2[] = [];
    const segs = 16;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs; // 0 = back, 1 = front
      const y = (t - 0.5) * length;
      const dome = Math.sin(t * Math.PI);
      const rLerp = t < 0.5
        ? THREE.MathUtils.lerp(radiusBack, radiusMid, t * 2)
        : THREE.MathUtils.lerp(radiusMid, radiusFront, (t - 0.5) * 2);
      const r = Math.max(0.001, rLerp * Math.pow(dome, 0.42));
      pts.push(new THREE.Vector2(r, y));
    }
    const geo = new THREE.LatheGeometry(pts, 24);
    geo.rotateX(Math.PI * 0.5);
    return geo;
  }

  // ==========================================================================
  // 1. 🐄 DAIRY COW (奶牛) — Sculpted rounded-pillow body & chubby boxy-round
  //    head with crisp 3D-space Holstein patches (ZERO UV stretch!), wide
  //    pastel peach-pink muzzle, curved golden horns, red collar & golden bell!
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
      emissiveIntensity: 0.08
    });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x261e1c, roughness: 0.86 });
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
      emissiveIntensity: 0.08
    });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.62 });
    const bellMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.45 });
    const udderMat = new THREE.MeshStandardMaterial({ color: 0xffb5c5, roughness: 0.80 });

    // 1. Plump pillow-loaf body (flat-ish cozy back, plump rounded corners, ZERO pointy ends!)
    const body = new THREE.Mesh(makeRoundedLoafGeometry(0.68, 0.56, 0.88, 0.72, 30, 22), bodyMat);
    body.position.set(0, 0.76, -0.08);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Cute soft pink udder + 4 tiny teats nestled underneath rear belly
    const udder = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), udderMat);
    udder.scale.set(1.05, 0.72, 1.1);
    udder.position.set(0, 0.26, -0.36);
    g.add(udder);

    // Bright red collar + shiny golden brass cowbell visibly framing the neck right under chin!
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.068, 10, 24), collarMat);
    collar.position.set(0, 0.78, 0.62);
    collar.rotation.x = 0.42;
    collar.castShadow = true;
    g.add(collar);

    const bell = new THREE.Group();
    bell.position.set(0, 0.44, 0.84);
    const bellCup = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.125, 0.17, 12), bellMat);
    bellCup.position.y = -0.06;
    const bellClapper = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), bellMat);
    bellClapper.position.y = -0.15;
    bell.add(bellCup, bellClapper);
    g.add(bell);

    // 2. Iconic HUGE chubby boxy-rounded cow head tilted slightly forward & clearly readable from above!
    const head = new THREE.Group();
    head.position.set(0, 1.00, 0.82);

    const skull = new THREE.Mesh(makeRoundedLoafGeometry(0.50, 0.44, 0.45, 0.72, 26, 20, 0.14), headMat);
    skull.castShadow = true;

    // HUGE wide pillowy peach-pink cow muzzle (almost as wide as the lower face, exact match to video!)
    const snout = new THREE.Mesh(makeRoundedLoafGeometry(0.44, 0.23, 0.24, 0.68, 22, 16), muzzleMat);
    snout.position.set(0, -0.16, 0.36);
    snout.castShadow = true;

    // Cute subtle smiling curve on the muzzle
    const smileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.10, -0.25, 0.56),
      new THREE.Vector3(0.0, -0.28, 0.58),
      new THREE.Vector3(0.10, -0.25, 0.56)
    ]);
    const smile = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 8, 0.014, 6, false), blackMat);
    head.add(smile);

    for (const side of [-1, 1]) {
      // Cute dark angled oval nostrils clearly visible on the big peach muzzle
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), blackMat);
      nostril.scale.set(0.72, 1.32, 0.55);
      nostril.rotation.z = side * 0.40;
      nostril.position.set(side * 0.17, -0.11, 0.585);

      // Cute large horizontal cow ears (left ear white, right ear dark matching eye-patch, both with pink inner scoop!)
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

      // Chunky bright golden-cream curved cow horns on top corners of forehead!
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

    // Big shiny kawaii cow eyes positioned cleanly right above the peach muzzle!
    this.addKawaiiEyes(head, 0.23, 0.11, 0.44, -0.02, 0.056);
    head.add(skull, snout);
    g.add(head);

    // 3. Cute curved white tail with fluffy black teardrop tassel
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

    // 4. 4 chubby stubby white legs with neat dark cloven hooves at the 4 corners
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

    const bubble = this.createBubble(2.14);
    g.add(bubble);
    parent.add(g);

    return {
      group: g, kind: 'cow', radius: 1.08, minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.56,
      pauseTimer: Math.random() * 2.6, phase: Math.random() * Math.PI * 2,
      head, tail, bell, legs, bubble, bubbleBaseY: 2.14,
      bubbleTimer: 0.6 + Math.random() * 3.0, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 2. 🐑 FLUFFY SHEEP (绵羊) — Rich caramel-brown face & droopy ears,
  //    multi-layered cream cloud wool coat, fluffy head tuft, brown legs!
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
    this.addGroundShadow(g, 0.78, 0.92);

    const woolTopMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#ffffff', '#fffcf3', '#f4ead8'),
      roughness: 0.96,
      emissive: 0xfffaf0,
      emissiveIntensity: 0.14
    });
    const woolLowerMat = new THREE.MeshStandardMaterial({
      color: 0xfbf4e8,
      roughness: 0.96,
      emissive: 0xfff8ec,
      emissiveIntensity: 0.10
    });
    // Exact rich caramel-brown sheep face from Video 2 (00:00 & 00:05)!
    const faceMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#996444', '#865236', '#72442c'),
      roughness: 0.86
    });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xc99472, roughness: 0.86 });
    const darkBrownMat = new THREE.MeshStandardMaterial({ color: 0x4b2c1d, roughness: 0.86 });

    // Richly sculpted cloud-puffy wool fleece (16 overlapping puffs for scalloped cloud contour!)
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 14), woolTopMat);
    core.scale.set(1.06, 0.92, 1.18);
    core.position.set(0, 0.66, -0.02);
    core.castShadow = true;
    g.add(core);

    const puffs: [number, number, number, number, boolean][] = [
      // Top & side cloud bumps
      [0.0, 1.00, -0.06, 0.40, true],
      [-0.36, 0.82, 0.16, 0.34, true],
      [0.36, 0.82, 0.16, 0.34, true],
      [-0.38, 0.78, -0.26, 0.35, true],
      [0.38, 0.78, -0.26, 0.35, true],
      [0.0, 0.88, 0.34, 0.34, true],
      [0.0, 0.82, -0.48, 0.36, true],
      // Soft lower skirt puffs (slightly warmer cream so cloud shadow reads!)
      [-0.38, 0.50, 0.18, 0.30, false],
      [0.38, 0.50, 0.18, 0.30, false],
      [-0.36, 0.48, -0.26, 0.30, false],
      [0.36, 0.48, -0.26, 0.30, false],
      [0.0, 0.48, -0.54, 0.30, false],
      [-0.22, 0.58, 0.46, 0.26, false],
      [0.22, 0.58, 0.46, 0.26, false]
    ];
    for (const [px, py, pz, r, isTop] of puffs) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), isTop ? woolTopMat : woolLowerMat);
      p.position.set(px, py, pz);
      p.castShadow = true;
      g.add(p);
    }

    // Caramel-brown sheep face + fluffy white pom-pom hair tuft + big droopy ears (clearly visible from overhead!)
    const head = new THREE.Group();
    head.position.set(0, 0.78, 0.68);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 12), faceMat);
    skull.scale.set(0.98, 0.96, 1.04);
    skull.castShadow = true;

    // Fluffy cloud hair tuft on forehead
    for (const [hx, hy, hz, hr] of [
      [0, 0.27, -0.02, 0.22],
      [-0.15, 0.23, -0.05, 0.16],
      [0.15, 0.23, -0.05, 0.16]
    ]) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(hr, 10, 8), woolTopMat);
      tuft.position.set(hx, hy, hz);
      head.add(tuft);
    }

    // Big adorable droopy caramel-brown ears (matching 00:05!)
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.32, 0.06, -0.01);
      ear.rotation.z = side * -0.62;
      ear.rotation.x = 0.15;
      const outer = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), faceMat);
      outer.scale.set(1.55, 0.65, 0.50);
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), earInnerMat);
      inner.scale.set(1.3, 0.45, 0.35);
      inner.position.set(0, -0.01, 0.045);
      ear.add(outer, inner);
      head.add(ear);
    }

    // Tiny cute sheep nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), darkBrownMat);
    nose.scale.set(1.2, 0.75, 0.65);
    nose.position.set(0, -0.08, 0.27);

    this.addKawaiiEyes(head, 0.125, 0.03, 0.245, -0.04, 0.038);
    head.add(skull, nose);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), woolTopMat);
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

    const bubble = this.createBubble(1.82);
    g.add(bubble);
    parent.add(g);

    return {
      group: g, kind: 'sheep', radius: 0.90, minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.64,
      pauseTimer: Math.random() * 2.5, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.82,
      bubbleTimer: 1.0 + Math.random() * 3.8, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 3. 🐷 CHUBBY PIGGY (小猪) — Smooth peach-pink mochi barrel, folded ears,
  //    distinct oval snout, real corkscrew tail, tiny trotters!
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
    this.addGroundShadow(g, 0.72, 0.88);

    const pinkMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#ffdfe7', '#ffd0dc', '#f7b6c7'),
      roughness: 0.86,
      emissive: 0xffd0dc,
      emissiveIntensity: 0.09
    });
    const earOuterMat = new THREE.MeshStandardMaterial({
      color: 0xffb8c9,
      roughness: 0.85,
      emissive: 0xffb8c9,
      emissiveIntensity: 0.08
    });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xf48ba6, roughness: 0.84 });
    const snoutMat = new THREE.MeshStandardMaterial({
      color: 0xfa9db3,
      roughness: 0.80,
      emissive: 0xfa9db3,
      emissiveIntensity: 0.08
    });
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0xc2778b, roughness: 0.85 });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x3a2426 });

    // Shorter, ultra-chubby mochi-round piggy body (matching the round silhouette in Video 2!)
    const body = new THREE.Mesh(this.makeSmoothBarrelGeometry(1.14, 0.52, 0.56, 0.54), pinkMat);
    body.scale.set(1.06, 0.94, 1.0);
    body.position.set(0, 0.54, -0.08);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Big adorable round head perched slightly higher with prominent floppy triangular ears!
    const head = new THREE.Group();
    head.position.set(0, 0.68, 0.42);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.47, 18, 14), pinkMat);
    skull.scale.set(1.10, 0.98, 0.94);
    skull.castShadow = true;

    // Prominent oval flat-faced rosy piggy snout
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.175, 0.14, 16), snoutMat);
    snout.rotation.x = Math.PI * 0.5;
    snout.scale.set(1.28, 1.0, 0.84);
    snout.position.set(0, -0.05, 0.41);

    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.030, 8, 6), darkMat);
      nostril.scale.set(0.75, 1.35, 0.6);
      nostril.position.set(side * 0.072, -0.05, 0.482);

      // BIG adorable perky-floppy piggy ears clearly visible from overhead!
      const ear = new THREE.Group();
      ear.position.set(side * 0.34, 0.34, 0.02);
      ear.rotation.z = side * -0.48;
      const earBase = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.32, 10), earOuterMat);
      earBase.scale.set(1.05, 1.0, 0.48);
      earBase.rotation.x = 0.45;
      earBase.castShadow = true;
      const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.22, 8), earInnerMat);
      earInner.scale.set(1.0, 1.0, 0.35);
      earInner.position.set(0, -0.02, 0.055);
      earInner.rotation.x = 0.45;
      ear.add(earBase, earInner);
      head.add(nostril, ear);
    }

    this.addKawaiiEyes(head, 0.19, 0.07, 0.40, -0.04, 0.044);
    head.add(skull, snout);
    g.add(head);

    // Real spiral curly corkscrew piggy tail!
    const tail = new THREE.Group();
    tail.position.set(0, 0.58, -0.70);
    const curlPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const ang = t * Math.PI * 2.6;
      curlPts.push(new THREE.Vector3(Math.cos(ang) * 0.065, Math.sin(ang) * 0.065, -t * 0.14));
    }
    const curlMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curlPts), 16, 0.026, 6, false),
      snoutMat
    );
    tail.add(curlMesh);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.24, 0.24], [0.24, 0.24], [-0.24, -0.28], [0.24, -0.28]]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.22, lz);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.078, 0.18, 10), pinkMat);
      upper.position.y = -0.07;
      upper.castShadow = true;
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.085, 0.07, 10), hoofMat);
      hoof.position.y = -0.18;
      leg.add(upper, hoof);
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.56);
    g.add(bubble);
    parent.add(g);

    return {
      group: g, kind: 'pig', radius: 0.82, minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.80,
      pauseTimer: Math.random() * 2.2, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.56,
      bubbleTimer: 0.7 + Math.random() * 3.0, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 4. 🐔 CHUBBY WHITE HEN (母鸡) — Exact match to 00:05 bottom-right card!
  //    Plump snow-white ball body, 3-lobed crimson comb, red wattles, golden
  //    curved beak, scalloped wings, 5-feather fanned tail & 3-toed orange feet!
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
    this.addGroundShadow(g, 0.44, 0.52);

    const whiteMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#ffffff', '#fffef9', '#eef2f6'),
      roughness: 0.84,
      emissive: 0xffffff,
      emissiveIntensity: 0.12
    });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.86 });
    const combMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.58 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 });

    // Super plump snow-white egg-ball hen body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), whiteMat);
    body.scale.set(0.98, 0.90, 1.24);
    body.position.set(0, 0.42, -0.02);
    body.castShadow = true;
    g.add(body);

    // Sculpted folded scalloped wings (flapping subtly on hop!)
    const wings: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.31, 0.46, -0.02);
      const wMain = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), wingMat);
      wMain.scale.set(0.38, 0.78, 1.28);
      wMain.position.set(side * 0.04, -0.05, -0.04);
      wing.add(wMain);
      g.add(wing);
      wings.push(wing);
    }

    // 5 fanned upturned snowy-white tail feathers (signature hen silhouette!)
    const tail = new THREE.Group();
    tail.position.set(0, 0.54, -0.40);
    for (let i = -2; i <= 2; i++) {
      const feather = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), whiteMat);
      feather.scale.set(0.52, 1.55, 0.42);
      feather.position.set(i * 0.06, 0.14 - Math.abs(i) * 0.025, -0.06);
      feather.rotation.x = -0.58;
      feather.rotation.z = -i * 0.24;
      feather.castShadow = true;
      tail.add(feather);
    }
    g.add(tail);

    // Smoothly merged plump white head + bright red 3-lobed comb + red wattles + golden beak!
    const head = new THREE.Group();
    head.position.set(0, 0.72, 0.24);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), whiteMat);
    skull.scale.set(0.98, 0.98, 1.02);
    skull.castShadow = true;

    // 3-lobed crimson hen comb right on top of crown
    for (const [cy, cz, cr] of [
      [0.24, 0.07, 0.085],
      [0.27, -0.02, 0.095],
      [0.22, -0.11, 0.078]
    ]) {
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(cr, 10, 8), combMat);
      lobe.scale.set(0.55, 1.22, 1.0);
      lobe.position.set(0, cy, cz);
      head.add(lobe);
    }

    // Cute curved golden beak (upper + lower)
    const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.18, 8), beakMat);
    upperBeak.rotation.x = Math.PI * 0.52;
    upperBeak.position.set(0, -0.01, 0.29);
    const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.13, 8), beakMat);
    lowerBeak.rotation.x = Math.PI * 0.58;
    lowerBeak.position.set(0, -0.055, 0.25);

    // Pair of cute crimson teardrop wattles hanging right below beak
    for (const side of [-1, 1]) {
      const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), combMat);
      wattle.scale.set(0.85, 1.28, 0.85);
      wattle.position.set(side * 0.045, -0.13, 0.22);
      head.add(wattle);
    }

    this.addKawaiiEyes(head, 0.135, 0.04, 0.20, -0.04, 0.035);
    head.add(skull, upperBeak, lowerBeak);
    g.add(head);

    // Two golden-orange legs with 3-toed chicken feet
    const legs: THREE.Object3D[] = [];
    for (const lx of [-0.11, 0.11]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.18, 0.02);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.16, 8), beakMat);
      shin.position.y = -0.08;
      leg.add(shin);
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

    const bubble = this.createBubble(1.48);
    g.add(bubble);
    parent.add(g);

    return {
      group: g, kind: 'hen', radius: 0.56, minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.96,
      pauseTimer: Math.random() * 1.8, phase: Math.random() * Math.PI * 2,
      head, tail, wings, legs, bubble, bubbleBaseY: 1.48,
      bubbleTimer: 0.9 + Math.random() * 3.5, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 5. 🦫 CHIBI CAPYBARA (水豚) — Exact match to the warm sienna-brown loaf
  //    friend next to the sheep in Videos 1 & 2!
  // ==========================================================================
  public createCapybara(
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
    this.addGroundShadow(g, 0.62, 0.86);

    const furMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#c76b3e', '#b45a31', '#964723'),
      roughness: 0.90
    });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x5c2e19, roughness: 0.86 });
    const earMat = new THREE.MeshStandardMaterial({ color: 0x7c3e22, roughness: 0.88 });

    // Low-slung plump pear-loaf capybara body
    const body = new THREE.Mesh(this.makeSmoothBarrelGeometry(1.22, 0.44, 0.48, 0.48), furMat);
    body.scale.set(0.98, 0.88, 1.0);
    body.position.set(0, 0.46, -0.05);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Signature boxy-rounded flat-topped capybara head!
    const head = new THREE.Group();
    head.position.set(0, 0.62, 0.46);
    const cranium = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.26, 10, 16), furMat);
    cranium.rotation.x = Math.PI * 0.5;
    cranium.scale.set(1.04, 1.0, 0.94);
    cranium.castShadow = true;

    const muzzleTip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), noseMat);
    muzzleTip.scale.set(1.05, 0.86, 0.52);
    muzzleTip.position.set(0, -0.02, 0.30);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 6), earMat);
      ear.scale.set(0.75, 1.05, 0.55);
      ear.position.set(side * 0.21, 0.22, -0.10);
      head.add(ear);
    }

    // Classic calm zen capybara eyes!
    this.addKawaiiEyes(head, 0.16, 0.08, 0.19, -0.02, 0.036, true);
    head.add(cranium, muzzleTip);
    g.add(head);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.20, 0.26], [0.20, 0.26], [-0.20, -0.30], [0.20, -0.30]]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.10, 6, 8), earMat);
      leg.position.set(lx, 0.12, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.46);
    g.add(bubble);
    parent.add(g);

    return {
      group: g, kind: 'capy', radius: 0.78, minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.78,
      pauseTimer: Math.random() * 2.2, phase: Math.random() * Math.PI * 2,
      head, legs, bubble, bubbleBaseY: 1.46,
      bubbleTimer: 0.8 + Math.random() * 3.5, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 6. 🐰 WHITE BUNNY (兔子) — From Video 2 (00:05) shop card!
  //    Plump snowy body, tall sakura-pink lined upright ears, cotton tail!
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
    this.addGroundShadow(g, 0.42, 0.50);

    const whiteMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#ffffff', '#fffdf9', '#f2edf0'),
      roughness: 0.88
    });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xffb3c7, roughness: 0.82 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), whiteMat);
    body.scale.set(0.95, 0.92, 1.24);
    body.position.set(0, 0.34, -0.02);
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.58, 0.24);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), whiteMat);
    skull.scale.set(1.06, 0.96, 1.0);
    skull.castShadow = true;

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), pinkMat);
    nose.scale.set(1.2, 0.8, 0.7);
    nose.position.set(0, -0.03, 0.26);

    // Tall expressive upright rabbit ears with sakura-pink inner lining
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.11, 0.22, -0.02);
      ear.rotation.z = side * (side > 0 ? -0.22 : 0.12);
      ear.rotation.x = -0.10;
      const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.32, 8, 10), whiteMat);
      outer.scale.set(0.95, 1.0, 0.52);
      outer.position.y = 0.18;
      outer.castShadow = true;
      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.24, 6, 8), pinkMat);
      inner.scale.set(0.9, 1.0, 0.35);
      inner.position.set(0, 0.17, 0.026);
      ear.add(outer, inner);
      head.add(ear);
    }

    this.addKawaiiEyes(head, 0.125, 0.03, 0.23, -0.04, 0.036);
    head.add(skull, nose);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), whiteMat);
    tail.position.set(0, 0.34, -0.40);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.14, 0.18], [0.14, 0.18], [-0.16, -0.18], [0.16, -0.18]]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.08, 6, 8), whiteMat);
      leg.position.set(lx, 0.09, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.56);
    g.add(bubble);
    parent.add(g);

    return {
      group: g, kind: 'bunny', radius: 0.55, minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 1.05,
      pauseTimer: Math.random() * 2.0, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.56,
      bubbleTimer: 1.1 + Math.random() * 3.5, bubbleVisible: true
    };
  }

  // ==========================================================================
  // 7. 🦙 FLUFFY CREAM ALPACA (羊驼) — From Video 2 (00:05) top-right card!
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
    this.addGroundShadow(g, 0.62, 0.80);

    const woolMat = new THREE.MeshStandardMaterial({
      map: createSoftGradientTexture('#fffbf0', '#f7ecd6', '#eadac0'),
      roughness: 0.95,
      emissive: 0xfff8ea,
      emissiveIntensity: 0.12
    });
    const faceMat = new THREE.MeshStandardMaterial({ color: 0xf7ecd6, roughness: 0.88 });
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0x8d6e53, roughness: 0.86 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0xd9928c, roughness: 0.82 });

    // Fluffy cream barrel body + wool puffs
    const body = new THREE.Mesh(this.makeSmoothBarrelGeometry(1.18, 0.44, 0.48, 0.46), woolMat);
    body.position.set(0, 0.72, -0.05);
    body.castShadow = true;
    g.add(body);
    for (const [px, py, pz, r] of [
      [-0.24, 0.82, 0.08, 0.28],
      [0.24, 0.82, 0.08, 0.28],
      [0, 0.94, -0.15, 0.30],
      [-0.22, 0.78, -0.28, 0.26],
      [0.22, 0.78, -0.28, 0.26]
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), woolMat);
      puff.position.set(px, py, pz);
      g.add(puff);
    }

    // Long fluffy alpaca neck + head!
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.20, 0.48, 8, 12), woolMat);
    neck.position.set(0, 1.18, 0.34);
    neck.rotation.x = 0.10;
    neck.castShadow = true;
    g.add(neck);

    const head = new THREE.Group();
    head.position.set(0, 1.56, 0.42);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), faceMat);
    skull.scale.set(0.95, 0.94, 1.12);
    skull.castShadow = true;
    const crownPuff = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), woolMat);
    crownPuff.position.set(0, 0.20, -0.04);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), noseMat);
    nose.position.set(0, -0.04, 0.28);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.16, 6, 8), faceMat);
      ear.position.set(side * 0.14, 0.28, -0.04);
      ear.rotation.z = side * -0.22;
      head.add(ear);
    }
    this.addKawaiiEyes(head, 0.125, 0.03, 0.24, -0.04, 0.036);
    head.add(skull, crownPuff, nose);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), woolMat);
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

    const bubble = this.createBubble(2.38);
    g.add(bubble);
    parent.add(g);

    return {
      group: g, kind: 'alpaca', radius: 0.78, minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.65,
      pauseTimer: Math.random() * 2.5, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 2.38,
      bubbleTimer: 1.2 + Math.random() * 3.8, bubbleVisible: true
    };
  }
}
