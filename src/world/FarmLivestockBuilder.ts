import * as THREE from 'three';
import { TimeOfDay } from '../types';

export interface FarmPenBoxCollider {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
}

type EmoteKind = 'note' | 'moon' | 'carrot' | 'heart';

interface CuteAnimal {
  group: THREE.Group;
  kind: 'cow' | 'pig' | 'duck' | 'sheep' | 'calf';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  targetX: number;
  targetZ: number;
  speed: number;
  pauseTimer: number;
  phase: number;
  baseY: number;
  head?: THREE.Object3D;
  tail?: THREE.Object3D;
  legs: THREE.Object3D[];
  bubble: THREE.Sprite;
  bubbleBaseY: number;
  bubbleTimer: number;
  bubbleVisible: boolean;
}

function createSignboardTexture(title: string, subtitle: string, bgHex: string, borderHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 116, 22);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = borderHex;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 38px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 48);

  ctx.fillStyle = '#fef08a';
  ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createEmoteBubbleTexture(kind: EmoteKind): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Soft white speech bubble circle + tiny pointer tail
  ctx.save();
  ctx.shadowColor = 'rgba(30, 41, 59, 0.22)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#fffdf8';
  ctx.beginPath();
  ctx.arc(64, 56, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(46, 90);
  ctx.lineTo(36, 112);
  ctx.lineTo(64, 96);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Subtle cream rim
  ctx.strokeStyle = '#efe7d6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(64, 56, 40, 0, Math.PI * 2);
  ctx.stroke();

  if (kind === 'note') {
    // Cute spring-green music note
    ctx.fillStyle = '#4ade80';
    ctx.strokeStyle = '#22c55e';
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
    // Cute pastel lavender crescent moon
    ctx.fillStyle = '#a78bfa';
    ctx.beginPath();
    ctx.arc(66, 56, 20, 0.35 * Math.PI, 1.75 * Math.PI, false);
    ctx.arc(74, 51, 16, 1.68 * Math.PI, 0.42 * Math.PI, true);
    ctx.closePath();
    ctx.fill();
    // Little sparkle star
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(79, 44, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'carrot') {
    // Plump orange carrot with green leaves
    ctx.save();
    ctx.translate(64, 58);
    ctx.rotate(0.45);
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.moveTo(-11, -12);
    ctx.quadraticCurveTo(0, -18, 11, -12);
    ctx.lineTo(2, 22);
    ctx.quadraticCurveTo(0, 26, -2, 22);
    ctx.closePath();
    ctx.fill();
    // Green leaves
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(-6, -18, 4, 9, -0.4, 0, Math.PI * 2);
    ctx.ellipse(0, -20, 4, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(6, -18, 4, 9, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // Rosy heart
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

/**
 * Cozy storybook chibi-plush livestock pens & animated animals for `/nongtrai`:
 * - Cream-ivory wooden ranch fences with warm glowing corner lanterns
 * - Stone-rimmed sky-blue water troughs, wooden hay feeders, hay mats, wildflowers & flower cart
 * - Super rounded, plump chibi-plush cows, pigs, fluffy cloud sheep, white ducks/chicks & brown calf
 * - Floating cute emote speech bubbles (music note, crescent moon, carrot, heart)
 */
export class FarmLivestockManager {
  private readonly animals: CuteAnimal[] = [];
  private readonly lanternMats: THREE.MeshStandardMaterial[] = [];
  private readonly emoteMaterials: THREE.SpriteMaterial[] = [];

  constructor(
    private readonly parent: THREE.Group,
    private readonly boxColliders: FarmPenBoxCollider[]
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
    this.buildAllPens();
  }

  public update(dt: number, elapsed: number, tod: TimeOfDay): void {
    const safeDt = Math.min(dt, 0.05);
    const lanternGlow = tod === 'starlight' ? 1.8 : tod === 'golden' || tod === 'dawn' ? 1.15 : 0.35;
    for (const mat of this.lanternMats) {
      mat.emissiveIntensity += (lanternGlow - mat.emissiveIntensity) * Math.min(1, safeDt * 4);
    }

    for (const a of this.animals) {
      // Cute floating speech bubble cycle
      a.bubbleTimer -= safeDt;
      if (a.bubbleTimer <= 0) {
        a.bubbleVisible = !a.bubbleVisible;
        if (a.bubbleVisible) {
          const mat = this.emoteMaterials[Math.floor(Math.random() * this.emoteMaterials.length)];
          a.bubble.material = mat;
          a.bubbleTimer = 3.2 + Math.random() * 2.8;
        } else {
          a.bubbleTimer = 3.5 + Math.random() * 5.0;
        }
      }
      const targetScale = a.bubbleVisible ? 0.78 : 0.001;
      const curScale = a.bubble.scale.x;
      const nextScale = curScale + (targetScale - curScale) * Math.min(1, safeDt * 8.5);
      a.bubble.scale.set(nextScale, nextScale, 1);
      a.bubble.visible = nextScale > 0.03;
      a.bubble.position.y = a.bubbleBaseY + Math.sin(elapsed * 3.2 + a.phase) * 0.08;

      if (a.pauseTimer > 0) {
        a.pauseTimer -= safeDt;
        // Soft cozy breathing & grazing/napping bob
        const breath = 1 + Math.sin(elapsed * 2.6 + a.phase) * 0.025;
        a.group.scale.set(1 / Math.sqrt(breath), breath, 1 / Math.sqrt(breath));
        if (a.head) {
          if (a.kind === 'duck') {
            a.head.rotation.x = 0.16 + Math.max(0, Math.sin(elapsed * 6.2 + a.phase)) * 0.35;
          } else {
            a.head.rotation.x = 0.24 + Math.sin(elapsed * 1.9 + a.phase) * 0.12;
          }
        }
        if (a.tail) {
          a.tail.rotation.z = Math.sin(elapsed * 4.5 + a.phase) * 0.28;
        }
        for (const leg of a.legs) leg.rotation.x *= 0.84;
        a.group.position.y = a.baseY;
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
      if (dist < 0.22) {
        a.pauseTimer = 2.0 + Math.random() * 3.2;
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

      const strideFreq = a.kind === 'duck' ? 11.5 : a.kind === 'pig' ? 9.0 : 6.4;
      const swing = Math.sin(elapsed * strideFreq + a.phase);
      if (a.legs.length >= 4) {
        a.legs[0].rotation.x = swing * 0.38;
        a.legs[1].rotation.x = -swing * 0.38;
        a.legs[2].rotation.x = -swing * 0.38;
        a.legs[3].rotation.x = swing * 0.38;
      } else if (a.legs.length === 2) {
        a.legs[0].rotation.x = swing * 0.50;
        a.legs[1].rotation.x = -swing * 0.50;
      }
      if (a.head) {
        a.head.rotation.x = Math.sin(elapsed * strideFreq * 0.5 + a.phase) * 0.08;
      }
      if (a.tail) {
        a.tail.rotation.z = Math.sin(elapsed * 5.8 + a.phase) * 0.34;
      }
      // Cute bouncy waddle hop
      a.group.position.y = a.baseY + Math.abs(swing) * (a.kind === 'duck' || a.kind === 'sheep' ? 0.07 : 0.035);
      a.group.rotation.z = swing * (a.kind === 'duck' ? 0.09 : 0.035);
    }
  }

  private buildAllPens(): void {
    // Cozy cream-ivory ranch fence materials (storybook style!)
    const creamPostMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.78 });
    const creamRailMat = new THREE.MeshStandardMaterial({ color: 0xebe0c6, roughness: 0.8 });
    const warmWoodMat = new THREE.MeshStandardMaterial({ color: 0xb67d4b, roughness: 0.82 });
    const cottageRoofMat = new THREE.MeshStandardMaterial({ color: 0xd96b43, roughness: 0.68 });
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xf0cc74, roughness: 0.92 });
    const stoneRimMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.78 });
    const skyWaterMat = new THREE.MeshStandardMaterial({
      color: 0x67d3f5,
      emissive: 0x1e6b8a,
      emissiveIntensity: 0.18,
      roughness: 0.22
    });
    const meadowMat = new THREE.MeshStandardMaterial({ color: 0x7bc759, roughness: 0.94 });

    const addLantern = (x: number, y: number, z: number) => {
      const capMat = new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.75 });
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0xfff3c4,
        emissive: 0xffb347,
        emissiveIntensity: 0.6,
        roughness: 0.3
      });
      this.lanternMats.push(glowMat);
      const lg = new THREE.Group();
      lg.position.set(x, y, z);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.22, 8), glowMat);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 8), capMat);
      roof.position.y = 0.16;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 8), capMat);
      base.position.y = -0.12;
      lg.add(glass, roof, base);
      this.parent.add(lg);
    };

    const addStoneWaterTrough = (x: number, z: number, rotY: number) => {
      const tg = new THREE.Group();
      tg.position.set(x, 0, z);
      tg.rotation.y = rotY;
      const outer = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.44, 0.92), stoneRimMat);
      outer.position.y = 0.22;
      outer.castShadow = true;
      outer.receiveShadow = true;
      const water = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 0.66), skyWaterMat);
      water.position.y = 0.41;
      tg.add(outer, water);
      this.parent.add(tg);
    };

    const addWoodenHayFeeder = (x: number, z: number, rotY: number) => {
      const fg = new THREE.Group();
      fg.position.set(x, 0, z);
      fg.rotation.y = rotY;
      const tray = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.36, 0.78), creamRailMat);
      tray.position.y = 0.42;
      tray.castShadow = true;
      for (const lx of [-0.88, 0.88]) {
        for (const lz of [-0.28, 0.28]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.12), warmWoodMat);
          leg.position.set(lx, 0.21, lz);
          fg.add(leg);
        }
      }
      const hay = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.22, 0.58), strawMat);
      hay.position.y = 0.58;
      fg.add(tray, hay);
      this.parent.add(fg);
    };

    const addHayMat = (x: number, z: number, rotY = 0) => {
      const mat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.85), strawMat);
      mat.position.set(x, 0.04, z);
      mat.rotation.y = rotY;
      mat.receiveShadow = true;
      this.parent.add(mat);
    };

    const scatterWildflowers = (cx: number, cz: number, w: number, d: number, count: number) => {
      const flowerColors = [0xffffff, 0xfef08a, 0xfbcfe8];
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x4d9e3f, roughness: 0.85 });
      for (let i = 0; i < count; i++) {
        const fx = cx + ((Math.sin(i * 17.3 + cx) * 0.5) * (w - 1.6));
        const fz = cz + ((Math.cos(i * 23.7 + cz) * 0.5) * (d - 1.6));
        const petalMat = new THREE.MeshBasicMaterial({ color: flowerColors[i % flowerColors.length] });
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), petalMat);
        f.scale.set(1.2, 0.5, 1.2);
        f.position.set(fx, 0.10, fz);
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.09, 4), stemMat);
        s.position.set(fx, 0.045, fz);
        this.parent.add(f, s);
      }
    };

    const addCozyShelter = (x: number, z: number, w: number, d: number, h: number) => {
      const sh = new THREE.Group();
      sh.position.set(x, 0, z);
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), creamPostMat);
      backWall.position.set(0, h * 0.5, -d * 0.5 + 0.08);
      backWall.castShadow = true;
      sh.add(backWall);

      for (const sx of [-w * 0.5 + 0.14, w * 0.5 - 0.14]) {
        for (const sz of [-d * 0.5 + 0.14, d * 0.5 - 0.14]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, h, 8), warmWoodMat);
          p.position.set(sx, h * 0.5, sz);
          p.castShadow = true;
          sh.add(p);
        }
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.55, 0.18, d + 0.65), cottageRoofMat);
      roof.position.set(0, h + 0.12, 0.06);
      roof.rotation.x = 0.15;
      roof.castShadow = true;
      sh.add(roof);

      const bedding = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.07, d - 0.4), strawMat);
      bedding.position.set(0, 0.04, 0);
      sh.add(bedding);
      this.parent.add(sh);
      this.boxColliders.push({ cx: x, cz: z - d * 0.5 + 0.12, hx: w * 0.5, hz: 0.24 });
    };

    const addFlowerCart = (x: number, z: number, rotY: number) => {
      const cart = new THREE.Group();
      cart.position.set(x, 0, z);
      cart.rotation.y = rotY;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 1.05), warmWoodMat);
      bed.position.y = 0.62;
      bed.castShadow = true;
      cart.add(bed);
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x7c4d28, roughness: 0.85 });
      for (const [wx, wz] of [[-0.55, 0.56], [0.55, 0.56], [-0.55, -0.56], [0.55, -0.56]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.09, 12), wheelMat);
        w.rotation.x = Math.PI * 0.5;
        w.position.set(wx, 0.28, wz);
        w.castShadow = true;
        cart.add(w);
      }
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4ca64c, roughness: 0.8 });
      const sunMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
      const centerMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.8 });
      const daisyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
      for (let i = 0; i < 8; i++) {
        const fx = -0.62 + (i % 4) * 0.42;
        const fz = i < 4 ? -0.22 : 0.22;
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), leafMat);
        bush.position.set(fx, 0.96, fz);
        const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), i % 2 === 0 ? sunMat : daisyMat);
        blossom.position.set(fx, 1.14, fz);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), centerMat);
        dot.position.set(fx, 1.24, fz);
        cart.add(bush, blossom, dot);
      }
      this.parent.add(cart);
      this.boxColliders.push({ cx: x, cz: z, hx: 0.95, hz: 0.65 });
    };

    const buildPenShell = (opts: {
      cx: number;
      cz: number;
      w: number;
      d: number;
      gateSide: 'south' | 'north' | 'west';
      title: string;
      subtitle: string;
      signBg: string;
      signBorder: string;
    }) => {
      const { cx, cz, w, d, gateSide, title, subtitle, signBg, signBorder } = opts;
      const hx = w * 0.5;
      const hz = d * 0.5;
      const gateHalf = 1.4;

      // Soft sunlit clover-green meadow pad
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.04, d - 0.2), meadowMat);
      pad.position.set(cx, 0.008, cz);
      pad.receiveShadow = true;
      this.parent.add(pad);

      scatterWildflowers(cx, cz, w, d, 14);

      const addFenceSegment = (x1: number, z1: number, x2: number, z2: number) => {
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 0.2) return;
        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        const yaw = Math.atan2(dx, dz);

        for (const ry of [0.36, 0.74]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, len), creamRailMat);
          rail.position.set(mx, ry, mz);
          rail.rotation.y = yaw;
          rail.castShadow = true;
          this.parent.add(rail);
        }

        const posts = Math.max(2, Math.round(len / 2.1) + 1);
        for (let i = 0; i < posts; i++) {
          const t = i / (posts - 1);
          const px = x1 + dx * t;
          const pz = z1 + dz * t;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 1.02, 8), creamPostMat);
          post.position.set(px, 0.51, pz);
          post.castShadow = true;
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), creamPostMat);
          cap.position.set(px, 1.02, pz);
          this.parent.add(post, cap);
        }

        if (Math.abs(dx) >= Math.abs(dz)) {
          this.boxColliders.push({ cx: mx, cz: mz, hx: len * 0.5 + 0.08, hz: 0.18 });
        } else {
          this.boxColliders.push({ cx: mx, cz: mz, hx: 0.18, hz: len * 0.5 + 0.08 });
        }
      };

      // 4 walls with open gate on gateSide
      if (gateSide === 'north') {
        addFenceSegment(cx - hx, cz - hz, cx - gateHalf, cz - hz);
        addFenceSegment(cx + gateHalf, cz - hz, cx + hx, cz - hz);
      } else {
        addFenceSegment(cx - hx, cz - hz, cx + hx, cz - hz);
      }
      if (gateSide === 'south') {
        addFenceSegment(cx - hx, cz + hz, cx - gateHalf, cz + hz);
        addFenceSegment(cx + gateHalf, cz + hz, cx + hx, cz + hz);
      } else {
        addFenceSegment(cx - hx, cz + hz, cx + hx, cz + hz);
      }
      if (gateSide === 'west') {
        addFenceSegment(cx - hx, cz - hz, cx - hx, cz - gateHalf);
        addFenceSegment(cx - hx, cz + gateHalf, cx - hx, cz + hz);
      } else {
        addFenceSegment(cx - hx, cz - hz, cx - hx, cz + hz);
      }
      addFenceSegment(cx + hx, cz - hz, cx + hx, cz + hz);

      // Cozy cream gate arch + warm lanterns + cute signboard
      const arch = new THREE.Group();
      if (gateSide === 'south') {
        arch.position.set(cx, 0, cz + hz);
        addLantern(cx - gateHalf, 2.75, cz + hz);
        addLantern(cx + gateHalf, 2.75, cz + hz);
      } else if (gateSide === 'north') {
        arch.position.set(cx, 0, cz - hz);
        arch.rotation.y = Math.PI;
        addLantern(cx - gateHalf, 2.75, cz - hz);
        addLantern(cx + gateHalf, 2.75, cz - hz);
      } else {
        arch.position.set(cx - hx, 0, cz);
        arch.rotation.y = -Math.PI * 0.5;
        addLantern(cx - hx, 2.75, cz - gateHalf);
        addLantern(cx - hx, 2.75, cz + gateHalf);
      }

      for (const gx of [-gateHalf, gateHalf]) {
        const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.65, 10), creamPostMat);
        gp.position.set(gx, 1.32, 0);
        gp.castShadow = true;
        arch.add(gp);
      }
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(gateHalf * 2 + 0.55, 0.20, 0.22), creamPostMat);
      topBeam.position.set(0, 2.62, 0);
      topBeam.castShadow = true;
      arch.add(topBeam);

      const signTex = createSignboardTexture(title, subtitle, signBg, signBorder);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      const signFront = new THREE.Mesh(new THREE.PlaneGeometry(2.75, 0.70), signMat);
      signFront.position.set(0, 2.76, 0.13);
      const signBack = new THREE.Mesh(new THREE.PlaneGeometry(2.75, 0.70), signMat);
      signBack.position.set(0, 2.76, -0.13);
      signBack.rotation.y = Math.PI;
      arch.add(signFront, signBack);
      this.parent.add(arch);
    };

    // Cute flower cart right beside the West pasture entrance
    addFlowerCart(-18.2, -0.2, 0.28);

    // ---------------------------------------------------------
    // 1. 🐄 CHUỒNG BÒ SỮA (Cozy Dairy Cow & Calf Pasture)
    // ---------------------------------------------------------
    buildPenShell({
      cx: -24.0,
      cz: -5.0,
      w: 10.0,
      d: 9.0,
      gateSide: 'south',
      title: '🐄 CHUỒNG BÒ SỮA',
      subtitle: 'COZY DAIRY PASTURE',
      signBg: '#2b5075',
      signBorder: '#fef08a'
    });
    addCozyShelter(-24.0, -7.8, 5.0, 2.3, 2.15);
    addWoodenHayFeeder(-27.6, -5.2, Math.PI * 0.5);
    addStoneWaterTrough(-20.2, -5.2, Math.PI * 0.5);
    addHayMat(-25.8, -2.4, 0.2);
    addHayMat(-22.2, -3.0, -0.15);
    this.spawnCow(-25.5, -3.4, -27.4, -21.0, -6.0, -1.6);
    this.spawnCow(-22.4, -4.4, -27.4, -21.0, -6.0, -1.6);
    this.spawnBrownCalf(-24.0, -2.2, -27.4, -21.0, -6.0, -1.6);

    // ---------------------------------------------------------
    // 2. 🐥 CHUỒNG GÀ & VỊT (Cute White Duck & Chick Coop)
    // ---------------------------------------------------------
    buildPenShell({
      cx: 26.5,
      cz: -5.5,
      w: 8.4,
      d: 8.4,
      gateSide: 'south',
      title: '🐥 CHUỒNG GÀ & VỊT',
      subtitle: 'SUNNY DUCK & CHICK COOP',
      signBg: '#b45309',
      signBorder: '#fef08a'
    });
    // Cute storybook coop house
    const coopHouse = new THREE.Group();
    coopHouse.position.set(26.5, 0, -8.0);
    const coopBody = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.45, 1.9), creamPostMat);
    coopBody.position.y = 1.18;
    coopBody.castShadow = true;
    const coopRoof = new THREE.Mesh(new THREE.ConeGeometry(2.3, 1.15, 4), cottageRoofMat);
    coopRoof.rotation.y = Math.PI * 0.25;
    coopRoof.position.y = 2.48;
    coopRoof.castShadow = true;
    const coopDoor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.08), warmWoodMat);
    coopDoor.position.set(0, 0.84, 0.96);
    const coopRamp = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 1.3), creamRailMat);
    coopRamp.position.set(0, 0.34, 1.46);
    coopRamp.rotation.x = 0.42;
    for (const lx of [-1.3, 1.3]) {
      for (const lz of [-0.75, 0.75]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 8), warmWoodMat);
        leg.position.set(lx, 0.25, lz);
        coopHouse.add(leg);
      }
    }
    coopHouse.add(coopBody, coopRoof, coopDoor, coopRamp);
    this.parent.add(coopHouse);
    this.boxColliders.push({ cx: 26.5, cz: -8.0, hx: 1.65, hz: 1.1 });
    addStoneWaterTrough(29.3, -4.6, Math.PI * 0.5);
    addHayMat(24.0, -4.4, 0.1);
    for (let i = 0; i < 6; i++) {
      const cx = 23.8 + (i % 3) * 2.3;
      const cz = -5.6 + Math.floor(i / 3) * 2.1;
      this.spawnDuck(cx, cz, 23.4, 28.6, -6.2, -2.2, i >= 4);
    }

    // ---------------------------------------------------------
    // 3. 🐷 CHUỒNG HEO (Cute Chibi Pink Piggy Pen)
    // ---------------------------------------------------------
    buildPenShell({
      cx: 26.5,
      cz: 9.5,
      w: 8.4,
      d: 8.4,
      gateSide: 'north',
      title: '🐷 CHUỒNG HEO',
      subtitle: 'PINK PIGGY MEADOW',
      signBg: '#be185d',
      signBorder: '#fef08a'
    });
    addCozyShelter(26.5, 12.1, 4.4, 2.1, 1.85);
    addWoodenHayFeeder(23.6, 9.2, Math.PI * 0.5);
    addStoneWaterTrough(29.3, 9.2, Math.PI * 0.5);
    addHayMat(26.2, 8.6, -0.2);
    for (const [px, pz] of [[24.8, 8.0], [27.4, 8.2], [25.6, 10.0], [27.8, 9.8]]) {
      this.spawnPig(px, pz, 24.2, 28.5, 6.4, 10.5);
    }

    // ---------------------------------------------------------
    // 4. 🐑 CHUỒNG CỪU (Fluffy Cloud Sheep Meadow)
    // ---------------------------------------------------------
    buildPenShell({
      cx: 8.8,
      cz: -24.5,
      w: 10.0,
      d: 8.4,
      gateSide: 'west',
      title: '🐑 CHUỒNG CỪU',
      subtitle: 'FLUFFY CLOUD SHEEP',
      signBg: '#15803d',
      signBorder: '#fef08a'
    });
    addCozyShelter(11.6, -26.8, 3.8, 2.2, 1.95);
    addWoodenHayFeeder(6.6, -27.4, 0);
    addStoneWaterTrough(6.6, -21.6, 0);
    addHayMat(9.2, -23.6, 0.3);
    for (const [sx, sz] of [[6.4, -24.8], [8.8, -23.4], [10.4, -24.6], [7.6, -25.8]]) {
      this.spawnSheep(sx, sz, 5.2, 12.0, -26.5, -22.2);
    }
  }

  private createBubble(y: number): THREE.Sprite {
    const mat = this.emoteMaterials[Math.floor(Math.random() * this.emoteMaterials.length)];
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(0, y, 0);
    sprite.scale.set(0.001, 0.001, 1);
    sprite.visible = false;
    return sprite;
  }

  private addCuteEyesAndBlush(head: THREE.Group, eyeX: number, eyeY: number, eyeZ: number, blushY: number): void {
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0.72 });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), eyeMat);
      eye.position.set(side * eyeX, eyeY, eyeZ);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), shineMat);
      shine.position.set(side * eyeX + 0.014, eyeY + 0.016, eyeZ + 0.036);
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), blushMat);
      blush.scale.set(1.3, 0.65, 0.4);
      blush.position.set(side * (eyeX + 0.07), blushY, eyeZ - 0.01);
      head.add(eye, shine, blush);
    }
  }

  private spawnCow(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.78 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.82 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.72 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.65 });

    // Plump chibi-marshmallow body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 14), whiteMat);
    body.scale.set(1.02, 0.88, 1.32);
    body.position.set(0, 0.74, 0);
    body.castShadow = true;
    g.add(body);

    // Cute rounded cow spots
    const spot1 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), spotMat);
    spot1.scale.set(1.15, 0.85, 1.1);
    spot1.position.set(-0.34, 0.84, -0.18);
    const spot2 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), spotMat);
    spot2.scale.set(1.1, 0.85, 1.0);
    spot2.position.set(0.36, 0.78, 0.25);
    const spot3 = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 10), spotMat);
    spot3.position.set(0.08, 0.96, -0.42);
    g.add(spot1, spot2, spot3);

    // Oversized cute rounded head
    const head = new THREE.Group();
    head.position.set(0, 0.94, 0.72);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), whiteMat);
    skull.scale.set(1.08, 0.95, 1.0);
    skull.castShadow = true;
    const headSpot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), spotMat);
    headSpot.position.set(-0.22, 0.14, 0.08);
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 10), snoutMat);
    snout.scale.set(1.22, 0.74, 0.82);
    snout.position.set(0, -0.14, 0.28);
    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), spotMat);
      nostril.position.set(side * 0.11, -0.12, 0.51);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), spotMat);
      ear.scale.set(1.4, 0.65, 0.75);
      ear.position.set(side * 0.44, 0.12, -0.02);
      ear.rotation.z = side * -0.25;
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.20, 8), hornMat);
      horn.position.set(side * 0.22, 0.38, -0.02);
      horn.rotation.z = side * -0.32;
      head.add(nostril, ear, horn);
    }
    this.addCuteEyesAndBlush(head, 0.17, 0.05, 0.36, -0.04);
    head.add(skull, headSpot, snout);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 8), spotMat);
    tail.position.set(0, 0.68, -0.82);
    tail.rotation.x = 0.35;
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.28, 0.38], [0.28, 0.38], [-0.28, -0.38], [0.28, -0.38]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.10, 0.42, 10), whiteMat);
      leg.position.set(lx, 0.21, lz);
      leg.castShadow = true;
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.10, 10), spotMat);
      hoof.position.y = -0.17;
      leg.add(hoof);
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.88);
    g.add(bubble);
    this.parent.add(g);
    this.animals.push({
      group: g, kind: 'cow', minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.68, baseY: 0,
      pauseTimer: Math.random() * 2.5, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.88,
      bubbleTimer: 1.2 + Math.random() * 4, bubbleVisible: Math.random() > 0.5
    });
  }

  private spawnBrownCalf(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const furMat = new THREE.MeshStandardMaterial({ color: 0xb46238, roughness: 0.82 });
    const muzzleMat = new THREE.MeshStandardMaterial({ color: 0xd99b72, roughness: 0.78 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3b2414, roughness: 0.85 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 12), furMat);
    body.scale.set(0.95, 0.85, 1.32);
    body.position.set(0, 0.52, 0);
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.68, 0.52);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 10), furMat);
    skull.scale.set(1.0, 0.92, 1.15);
    skull.castShadow = true;
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), muzzleMat);
    snout.scale.set(1.15, 0.8, 0.9);
    snout.position.set(0, -0.07, 0.25);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), furMat);
      ear.scale.set(1.1, 0.7, 0.7);
      ear.position.set(side * 0.26, 0.16, -0.05);
      head.add(ear);
    }
    this.addCuteEyesAndBlush(head, 0.13, 0.04, 0.27, -0.03);
    head.add(skull, snout);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), darkMat);
    tail.position.set(0, 0.54, -0.58);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.20, 0.28], [0.20, 0.28], [-0.20, -0.28], [0.20, -0.28]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.08, 0.32, 8), darkMat);
      leg.position.set(lx, 0.16, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.42);
    g.add(bubble);
    this.parent.add(g);
    this.animals.push({
      group: g, kind: 'calf', minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.85, baseY: 0,
      pauseTimer: Math.random() * 2.2, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.42,
      bubbleTimer: 1.5 + Math.random() * 4, bubbleVisible: true
    });
  }

  private spawnPig(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xffc4d4, roughness: 0.74 });
    const earMat = new THREE.MeshStandardMaterial({ color: 0xf9a8be, roughness: 0.72 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xf48fb1, roughness: 0.68 });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x3b2f2f });

    // Super round marshmallow piggy body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 14), pinkMat);
    body.scale.set(1.08, 0.94, 1.22);
    body.position.set(0, 0.52, 0);
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.60, 0.46);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), pinkMat);
    skull.scale.set(1.06, 0.98, 0.96);
    skull.castShadow = true;
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.12, 12), snoutMat);
    snout.rotation.x = Math.PI * 0.5;
    snout.scale.set(1.25, 1.0, 0.85);
    snout.position.set(0, -0.05, 0.34);
    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), darkMat);
      nostril.position.set(side * 0.06, -0.05, 0.40);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), earMat);
      ear.scale.set(0.85, 1.15, 0.55);
      ear.position.set(side * 0.25, 0.28, 0.02);
      ear.rotation.z = side * -0.42;
      ear.rotation.x = 0.25;
      head.add(nostril, ear);
    }
    this.addCuteEyesAndBlush(head, 0.14, 0.06, 0.31, -0.03);
    head.add(skull, snout);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.03, 6, 10), snoutMat);
    tail.position.set(0, 0.56, -0.58);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.22, 0.24], [0.22, 0.24], [-0.22, -0.24], [0.22, -0.24]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.24, 8), earMat);
      leg.position.set(lx, 0.12, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.42);
    g.add(bubble);
    this.parent.add(g);
    this.animals.push({
      group: g, kind: 'pig', minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.90, baseY: 0,
      pauseTimer: Math.random() * 2.0, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.42,
      bubbleTimer: 1.0 + Math.random() * 3.5, bubbleVisible: Math.random() > 0.4
    });
  }

  private spawnDuck(
    x: number,
    z: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    isYellowChick: boolean
  ): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: isYellowChick ? 0xfef08a : 0xffffff,
      roughness: 0.72
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: isYellowChick ? 0xfde047 : 0xf1f5f9,
      roughness: 0.78
    });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.55 });

    // Plump snow-white (or sunny yellow) round duck/chick body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), bodyMat);
    body.scale.set(0.95, 0.88, 1.24);
    body.position.set(0, 0.30, 0);
    body.castShadow = true;
    const wingL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), wingMat);
    wingL.scale.set(0.45, 0.78, 1.15);
    wingL.position.set(-0.24, 0.32, -0.02);
    const wingR = wingL.clone();
    wingR.position.x = 0.24;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.20, 8), bodyMat);
    tail.rotation.x = -0.95;
    tail.position.set(0, 0.38, -0.32);
    g.add(body, wingL, wingR, tail);

    const head = new THREE.Group();
    head.position.set(0, 0.56, 0.16);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), bodyMat);
    skull.castShadow = true;
    const beak = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), beakMat);
    beak.scale.set(1.25, 0.55, 1.35);
    beak.position.set(0, -0.02, 0.21);
    this.addCuteEyesAndBlush(head, 0.10, 0.04, 0.17, -0.02);
    head.add(skull, beak);
    g.add(head);

    const legs: THREE.Object3D[] = [];
    for (const lx of [-0.08, 0.08]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 6), beakMat);
      leg.position.set(lx, 0.07, 0.02);
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.18);
    g.add(bubble);
    this.parent.add(g);
    this.animals.push({
      group: g, kind: 'duck', minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 1.05, baseY: 0,
      pauseTimer: Math.random() * 1.8, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.18,
      bubbleTimer: 1.2 + Math.random() * 4.0, bubbleVisible: Math.random() > 0.55
    });
  }

  private spawnSheep(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const woolMat = new THREE.MeshStandardMaterial({ color: 0xfffef9, roughness: 0.94 });
    const faceMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });

    // Super fluffy cloud-cluster wool body!
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), woolMat);
    core.scale.set(1.06, 0.94, 1.22);
    core.position.set(0, 0.62, 0);
    core.castShadow = true;
    g.add(core);
    for (const [px, py, pz, r] of [
      [-0.30, 0.72, 0.15, 0.30],
      [0.30, 0.72, 0.15, 0.30],
      [-0.28, 0.68, -0.28, 0.30],
      [0.28, 0.68, -0.28, 0.30],
      [0.0, 0.92, -0.05, 0.34],
      [0.0, 0.66, -0.48, 0.28]
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), woolMat);
      puff.position.set(px, py, pz);
      puff.castShadow = true;
      g.add(puff);
    }

    const head = new THREE.Group();
    head.position.set(0, 0.74, 0.58);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), faceMat);
    skull.scale.set(0.95, 0.92, 1.1);
    skull.castShadow = true;
    const crownWool = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), woolMat);
    crownWool.scale.set(1.15, 0.78, 0.95);
    crownWool.position.set(0, 0.20, -0.04);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), faceMat);
      ear.scale.set(1.4, 0.6, 0.7);
      ear.position.set(side * 0.28, 0.04, -0.04);
      ear.rotation.z = side * -0.45;
      head.add(ear);
    }
    this.addCuteEyesAndBlush(head, 0.11, 0.04, 0.23, -0.03);
    head.add(skull, crownWool);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), woolMat);
    tail.position.set(0, 0.64, -0.68);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.22, 0.28], [0.22, 0.28], [-0.22, -0.28], [0.22, -0.28]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.34, 8), faceMat);
      leg.position.set(lx, 0.17, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    const bubble = this.createBubble(1.62);
    g.add(bubble);
    this.parent.add(g);
    this.animals.push({
      group: g, kind: 'sheep', minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z, speed: 0.78, baseY: 0,
      pauseTimer: Math.random() * 2.5, phase: Math.random() * Math.PI * 2,
      head, tail, legs, bubble, bubbleBaseY: 1.62,
      bubbleTimer: 1.2 + Math.random() * 3.8, bubbleVisible: Math.random() > 0.45
    });
  }
}
