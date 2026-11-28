import * as THREE from 'three';
import { LURE_CATALOG, SPECIES_CATALOG } from '../data/catalog';
import { CoveZone, LureId, SpeciesDef, TimeOfDay, WeatherMode } from '../types';
import { CoveEnvironment } from './CoveEnvironment';
import { applyUnderwaterCaustics } from './ProceduralArt';

export interface LiveFish {
  species: SpeciesDef;
  root: THREE.Group;
  spineSegments: THREE.Group[];
  leftFin: THREE.Mesh;
  rightFin: THREE.Mesh;
  glowSprite: THREE.Sprite | null;
  homePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  velocity: THREE.Vector3;
  swimPhase: number;
  speed: number;
  depthOffset: number;
  state: 'cruise' | 'approaching' | 'hooked';
}

export class WildlifeAndFish {
  public readonly group = new THREE.Group();
  public readonly fishes: LiveFish[] = [];

  private env: CoveEnvironment;
  private glowTexture: THREE.CanvasTexture;
  private speciesTextures = new Map<string, THREE.CanvasTexture>();

  // River Otter
  private otterGroup = new THREE.Group();
  private otterTail = new THREE.Mesh();
  private otterAngle = 0.4;
  private otterRippleTimer = 0;

  // Spotted Eagle Stingray
  private rayGroup = new THREE.Group();
  private rayLeftWing = new THREE.Group();
  private rayRightWing = new THREE.Group();
  private rayAngle = 2.4;

  // Hovering Dragonflies
  private dragonflies: {
    group: THREE.Group;
    wings: THREE.Mesh[];
    home: THREE.Vector3;
    target: THREE.Vector3;
    timer: number;
  }[] = [];

  // Schooling Boid Minnows
  private minnowSchools: {
    center: THREE.Vector3;
    angle: number;
    radius: number;
    speed: number;
    meshes: THREE.Mesh[];
    offsets: THREE.Vector3[];
  }[] = [];

  constructor(scene: THREE.Scene, env: CoveEnvironment) {
    this.env = env;
    scene.add(this.group);
    this.glowTexture = this.createSoftGlowTexture();

    this.spawnAllFish();
    this.buildRiverOtter();
    this.buildSpottedStingray();
    this.buildDragonflies();
    this.buildMinnowSchools();
  }

  private createSoftGlowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 228, 142, 0.9)');
    g.addColorStop(0.45, 'rgba(255, 205, 102, 0.38)');
    g.addColorStop(1, 'rgba(255, 190, 80, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  private getSpeciesBodyTexture(sp: SpeciesDef): THREE.CanvasTexture {
    const cached = this.speciesTextures.get(sp.id);
    if (cached) return cached;

    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;

    // Note: On Three.js SphereGeometry, UV v=1 is TOP (+Y dorsal back) and v=0 is BOTTOM (-Y belly)!
    // In Canvas2D, y=0 maps to v=1 (dorsal back) and y=128 maps to v=0 (belly) when flipY=true!
    const topCol = '#' + sp.bodyColor.toString(16).padStart(6, '0');
    const botCol = '#' + sp.bellyColor.toString(16).padStart(6, '0');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, topCol);
    grad.addColorStop(0.76, topCol); // Keep rich species dorsal color across top & flanks!
    grad.addColorStop(1, botCol);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    if (sp.stripeColor !== undefined) {
      ctx.fillStyle = '#' + sp.stripeColor.toString(16).padStart(6, '0');
      ctx.globalAlpha = 0.65;
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(16 + i * 18, 0, 8, 96);
      }
      ctx.globalAlpha = 1.0;
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      for (let i = 0; i < 12; i++) {
        ctx.beginPath();
        ctx.arc(18 + ((i * 23) % 92), 16 + ((i * 19) % 58), 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.speciesTextures.set(sp.id, tex);
    return tex;
  }

  private getZoneAnchor(zone: CoveZone): THREE.Vector3 {
    switch (zone) {
      case 'Shallows & Reeds': {
        const spots = [
          new THREE.Vector3(-7.2, -0.45, -2.2),
          new THREE.Vector3(-8.8, -0.48, 4.8),
          new THREE.Vector3(5.6, -0.5, 1.4),
          new THREE.Vector3(-4.0, -0.45, -4.4)
        ];
        return spots[Math.floor(Math.random() * spots.length)].clone();
      }
      case 'Waterfall & Stones':
        return new THREE.Vector3(8.5 + (Math.random() - 0.5) * 4.5, -0.55, -5.8 + (Math.random() - 0.5) * 3.8);
      case 'Deep Channel':
        return new THREE.Vector3(-1.2 + (Math.random() - 0.5) * 9.5, -0.68, 2.2 + (Math.random() - 0.5) * 7.0);
      case 'Sanctuary Depths':
        return new THREE.Vector3(2.0 + (Math.random() - 0.5) * 6.0, -0.82, 8.2 + (Math.random() - 0.5) * 4.8);
    }
  }

  private spawnAllFish(): void {
    // Curated, natural cove population (sleek swimmers, not overcrowded!)
    const spawnPlan: SpeciesDef[] = [];
    SPECIES_CATALOG.forEach((sp) => {
      const copies = sp.rarity === 'common' ? 3 : sp.rarity === 'uncommon' ? 2 : 1;
      for (let i = 0; i < copies; i++) {
        spawnPlan.push(sp);
      }
    });

    spawnPlan.forEach((sp, idx) => {
      const fish = this.createFishInstance(sp, idx);
      this.fishes.push(fish);
      this.group.add(fish.root);
    });
  }

  /**
   * Sleek, streamlined fusiform 3D fish silhouettes with delicate tucked pectoral fins
   * (matching final_step_137.png & step_105_shot_3!)
   */
  private createFishInstance(sp: SpeciesDef, seed: number): LiveFish {
    const root = new THREE.Group();
    const isGlowing = sp.glowStrength > 0.25;

    const bodyMat = new THREE.MeshStandardMaterial({
      map: this.getSpeciesBodyTexture(sp),
      emissive: sp.bodyColor,
      emissiveIntensity: isGlowing ? 0.3 + sp.glowStrength * 0.55 : 0.04,
      roughness: 0.4
    });
    if (!isGlowing) {
      applyUnderwaterCaustics(bodyMat, this.env.underwaterUniforms);
    }

    const finMat = new THREE.MeshStandardMaterial({
      color: sp.finColor,
      emissive: sp.finColor,
      emissiveIntensity: isGlowing ? 0.25 + sp.glowStrength * 0.45 : 0.05,
      roughness: 0.45,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    });

    const [sx, sy, sz] = sp.bodyScale;
    const baseScale = 0.66;

    const headSeg = new THREE.Group();
    root.add(headSeg);

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), bodyMat);
    headMesh.scale.set(sz * 0.56, sy * 0.75, sx * 1.35);
    headMesh.position.z = 0.18 * sx;
    headSeg.add(headMesh);

    [-1, 1].forEach((s) => {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.028, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x161e1c })
      );
      eye.position.set(s * 0.095 * sz, 0.045 * sy, 0.34 * sx);
      headSeg.add(eye);
    });

    // Delicate, tucked natural pectoral fins (subtle & sleek, NOT giant wings!)
    const pecFactor = isGlowing ? 1.25 : 0.75;
    const pecShape = new THREE.Shape();
    pecShape.moveTo(0, 0);
    pecShape.quadraticCurveTo(0.14 * sx * pecFactor, 0.02 * sx, 0.17 * sx * pecFactor, -0.1 * sx);
    pecShape.quadraticCurveTo(0.08 * sx * pecFactor, -0.15 * sx, 0, -0.07 * sx);
    pecShape.closePath();
    const pecGeo = new THREE.ShapeGeometry(pecShape);
    pecGeo.rotateX(-Math.PI / 2);

    const leftFin = new THREE.Mesh(pecGeo, finMat);
    leftFin.scale.x = -1;
    leftFin.position.set(-0.09 * sz, -0.02, 0.14 * sx);
    headSeg.add(leftFin);

    const rightFin = new THREE.Mesh(pecGeo, finMat);
    rightFin.position.set(0.09 * sz, -0.02, 0.14 * sx);
    headSeg.add(rightFin);

    const midSeg = new THREE.Group();
    midSeg.position.z = -0.06 * sx;
    headSeg.add(midSeg);

    const midMesh = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), bodyMat);
    midMesh.scale.set(sz * 0.66, sy * 0.78, sx * 1.1);
    midMesh.position.z = -0.12 * sx;
    midSeg.add(midMesh);

    // Flowing dorsal sail fin
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.15 * sx, 0.32 * sy, 4), finMat);
    dorsal.scale.set(0.18, 1, 1.65);
    dorsal.position.set(0, 0.22 * sy, -0.12 * sx);
    dorsal.rotation.x = -0.42;
    midSeg.add(dorsal);

    const tailBaseSeg = new THREE.Group();
    tailBaseSeg.position.z = -0.28 * sx;
    midSeg.add(tailBaseSeg);

    const peduncleMesh = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), bodyMat);
    peduncleMesh.scale.set(sz * 0.52, sy * 0.62, sx * 1.1);
    peduncleMesh.position.z = -0.1 * sx;
    tailBaseSeg.add(peduncleMesh);

    const tailFinSeg = new THREE.Group();
    tailFinSeg.position.z = -0.22 * sx;
    tailBaseSeg.add(tailFinSeg);

    // Forked ribbon tail fin (looks like watercolor brush-stroke in water!)
    const tailLen = (sp.rarity === 'rare' || sp.rarity === 'mythic' ? 0.52 : 0.38) * sx;
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.quadraticCurveTo(0.18 * sx, -tailLen * 0.45, 0.24 * sx, -tailLen);
    tailShape.quadraticCurveTo(0, -tailLen * 0.62, -0.24 * sx, -tailLen);
    tailShape.quadraticCurveTo(-0.18 * sx, -tailLen * 0.45, 0, 0);
    const tailGeo = new THREE.ShapeGeometry(tailShape);
    tailGeo.rotateX(-Math.PI / 2);
    const tailMesh = new THREE.Mesh(tailGeo, finMat);
    // Slight vertical & horizontal twin tail planes so it's lush from every camera angle
    const tailVert = tailMesh.clone();
    tailVert.rotation.z = Math.PI / 2;
    tailFinSeg.add(tailMesh, tailVert);

    let glowSprite: THREE.Sprite | null = null;
    if (sp.glowStrength > 0.2) {
      const sMat = new THREE.SpriteMaterial({
        map: this.glowTexture,
        color: sp.id === 'spun-glass-veilfin' ? 0x99f0ff : 0xffd272,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      glowSprite = new THREE.Sprite(sMat);
      glowSprite.scale.set(2.4, 2.4, 1);
      root.add(glowSprite);
    }

    root.scale.setScalar(baseScale);

    const home = this.getZoneAnchor(sp.zone);
    const startX = home.x + (Math.random() - 0.5) * 4.5;
    const startZ = home.z + (Math.random() - 0.5) * 4.5;
    const depthOffset = home.y - (seed % 3) * 0.12;
    root.position.set(startX, depthOffset, startZ);

    const target = home.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6));

    return {
      species: sp,
      root,
      spineSegments: [headSeg, midSeg, tailBaseSeg, tailFinSeg],
      leftFin,
      rightFin,
      glowSprite,
      homePos: home,
      targetPos: target,
      velocity: new THREE.Vector3(0, 0, 1),
      swimPhase: seed * 1.3,
      speed: 0.72 + (seed % 5) * 0.11,
      depthOffset,
      state: 'cruise'
    };
  }

  public pickFishForCast(
    castX: number,
    castZ: number,
    tod: TimeOfDay,
    weather: WeatherMode,
    lureId: LureId
  ): LiveFish {
    const zone = this.env.getZoneAt(castX, castZ);
    const lure = LURE_CATALOG.find((l) => l.id === lureId) ?? LURE_CATALOG[0];

    let totalWeight = 0;
    const scored: { fish: LiveFish; weight: number }[] = [];

    for (const f of this.fishes) {
      const sp = f.species;
      if (sp.requiresLure && sp.requiresLure !== lureId) continue;

      let w = 1.0;
      const dist = Math.hypot(f.root.position.x - castX, f.root.position.z - castZ);
      w *= 1 / (1 + dist * 0.14);

      if (sp.zone === zone) w *= 4.2;
      else w *= 0.45;

      if (sp.times.includes(tod)) w *= 2.8;
      else w *= 0.35;

      if (sp.prefersRain) {
        w *= weather === 'rain' ? 2.4 : 0.65;
      }

      if (sp.rarity === 'rare' || sp.rarity === 'mythic') {
        w *= lure.rareWeightBonus;
      }
      if (sp.rarity === 'common') w *= 1.35;

      totalWeight += w;
      scored.push({ fish: f, weight: w });
    }

    let roll = Math.random() * totalWeight;
    for (const item of scored) {
      roll -= item.weight;
      if (roll <= 0) return item.fish;
    }
    return this.fishes[0];
  }

  private buildRiverOtter(): void {
    const furMat = new THREE.MeshStandardMaterial({ color: 0x6b4937, roughness: 0.48 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xb39078, roughness: 0.65 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x241914, roughness: 0.35 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.66, 8, 12), furMat);
    body.rotation.x = Math.PI / 2;
    this.otterGroup.add(body);

    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.54, 8, 10), bellyMat);
    belly.rotation.x = Math.PI / 2;
    belly.position.y = 0.055;
    this.otterGroup.add(belly);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 12), furMat);
    head.position.set(0, 0.11, 0.46);
    this.otterGroup.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), bellyMat);
    muzzle.position.set(0, 0.09, 0.62);
    this.otterGroup.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), noseMat);
    nose.position.set(0, 0.13, 0.71);
    this.otterGroup.add(nose);

    [-0.16, 0.16].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), furMat);
      ear.position.set(ex, 0.25, 0.42);
      this.otterGroup.add(ear);
    });

    [-0.22, 0.22].forEach((px) => {
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), furMat);
      paw.scale.set(0.8, 0.5, 1.3);
      paw.position.set(px, -0.08, 0.22);
      this.otterGroup.add(paw);
    });

    const whiskerMat = new THREE.LineBasicMaterial({ color: 0xf7f5ef });
    [-1, 1].forEach((s) => {
      [-0.02, 0.02].forEach((wy) => {
        const pts = [
          new THREE.Vector3(s * 0.06, 0.1 + wy, 0.63),
          new THREE.Vector3(s * 0.3, 0.08 + wy * 1.4, 0.58)
        ];
        const wg = new THREE.BufferGeometry().setFromPoints(pts);
        this.otterGroup.add(new THREE.Line(wg, whiskerMat));
      });
    });

    this.otterTail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 10), furMat);
    this.otterTail.rotation.x = -Math.PI / 2;
    this.otterTail.position.set(0, -0.02, -0.66);
    this.otterGroup.add(this.otterTail);

    this.otterGroup.position.set(-3.8, 0.01, -1.0);
    this.group.add(this.otterGroup);
  }

  private buildSpottedStingray(): void {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, '#448bad');
    g.addColorStop(1, '#2d6887');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(218, 245, 255, 0.85)';
    for (let i = 0; i < 32; i++) {
      const x = 14 + ((i * 37) % 100);
      const y = 14 + ((i * 53) % 100);
      ctx.beginPath();
      ctx.arc(x, y, 3.0 + (i % 2) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const rayTex = new THREE.CanvasTexture(c);
    rayTex.colorSpace = THREE.SRGBColorSpace;

    const rayMat = new THREE.MeshStandardMaterial({
      map: rayTex,
      roughness: 0.55,
      side: THREE.DoubleSide
    });
    applyUnderwaterCaustics(rayMat, this.env.underwaterUniforms);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), rayMat);
    core.scale.set(1.0, 0.26, 1.38);
    this.rayGroup.add(core);

    const makeWing = (side: -1 | 1, wingPivot: THREE.Group) => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.58);
      shape.quadraticCurveTo(side * 1.22, 0.12, side * 1.35, -0.1);
      shape.quadraticCurveTo(side * 0.68, -0.58, 0, -0.54);
      shape.closePath();
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, rayMat);
      mesh.castShadow = true; // Casts graceful gliding shadow onto pond floor!
      wingPivot.add(mesh);
      this.rayGroup.add(wingPivot);
    };
    makeWing(-1, this.rayLeftWing);
    makeWing(1, this.rayRightWing);

    const tail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.048, 2.0, 6),
      new THREE.MeshStandardMaterial({ color: 0x2b5d75 })
    );
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, -0.02, -1.42);
    this.rayGroup.add(tail);

    this.rayGroup.position.set(3.2, -0.92, -1.8);
    this.group.add(this.rayGroup);
  }

  private buildDragonflies(): void {
    const bodyMat = new THREE.MeshBasicMaterial({ color: 0x88ebe0 });
    const wingMat = new THREE.MeshBasicMaterial({
      color: 0xf4fdff,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    });

    const homes = [
      new THREE.Vector3(-5.8, 0.65, -2.4),
      new THREE.Vector3(4.8, 0.72, -5.8),
      new THREE.Vector3(7.6, 0.68, 2.0),
      new THREE.Vector3(-8.2, 0.66, 5.2)
    ];

    homes.forEach((h) => {
      const df = new THREE.Group();
      const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.012, 0.44, 6), bodyMat);
      abdomen.rotation.x = Math.PI / 2;
      df.add(abdomen);

      const wings: THREE.Mesh[] = [];
      [-1, 1].forEach((side) => {
        [-0.05, 0.06].forEach((zOff) => {
          const w = new THREE.Mesh(new THREE.CircleGeometry(0.17, 8), wingMat);
          w.rotation.x = -Math.PI / 2;
          w.scale.set(1.0, 0.36, 1.0);
          w.position.set(side * 0.17, 0.02, zOff);
          df.add(w);
          wings.push(w);
        });
      });

      df.position.copy(h);
      this.group.add(df);
      this.dragonflies.push({
        group: df,
        wings,
        home: h.clone(),
        target: h.clone(),
        timer: Math.random() * 2
      });
    });
  }

  private buildMinnowSchools(): void {
    const orangeMat = new THREE.MeshBasicMaterial({ color: 0xeb944b });
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x62bfd9 });
    const minnowGeo = new THREE.ConeGeometry(0.034, 0.22, 5);
    minnowGeo.rotateX(Math.PI / 2);

    // 4 lively shoals of tiny darting orange & teal minnows across the cove (matching final_step_137.png!)
    const configs = [
      { cx: -6.2, cz: 2.2, r: 3.8, speed: 0.42, count: 28, spread: 2.8, mat: orangeMat },
      { cx: 1.8, cz: -0.5, r: 4.2, speed: -0.35, count: 24, spread: 2.6, mat: orangeMat },
      { cx: 3.4, cz: -4.8, r: 4.0, speed: 0.38, count: 24, spread: 2.5, mat: cyanMat },
      { cx: 6.5, cz: 5.5, r: 3.4, speed: -0.4, count: 22, spread: 2.4, mat: cyanMat }
    ];

    configs.forEach((cfg) => {
      const meshes: THREE.Mesh[] = [];
      const offsets: THREE.Vector3[] = [];
      for (let i = 0; i < cfg.count; i++) {
        const m = new THREE.Mesh(minnowGeo, cfg.mat);
        this.group.add(m);
        meshes.push(m);
        offsets.push(
          new THREE.Vector3(
            (Math.random() - 0.5) * cfg.spread,
            -0.22 - Math.random() * 0.25,
            (Math.random() - 0.5) * cfg.spread
          )
        );
      }
      this.minnowSchools.push({
        center: new THREE.Vector3(cfg.cx, 0, cfg.cz),
        angle: Math.random() * Math.PI * 2,
        radius: cfg.r,
        speed: cfg.speed,
        meshes,
        offsets
      });
    });
  }

  public update(dt: number, elapsed: number, tod: TimeOfDay): void {
    const nightGlowFactor =
      tod === 'starlight' ? 1.0 : tod === 'golden' ? 0.75 : tod === 'dawn' ? 0.42 : 0.14;

    // 1. S-curve spine swimming for all 3D fish
    for (const f of this.fishes) {
      f.swimPhase += dt * (f.state === 'hooked' ? 15.0 : f.state === 'approaching' ? 7.8 : 4.4);
      const amp = f.state === 'hooked' ? 0.42 : 0.2;

      f.spineSegments[0].rotation.y = Math.sin(f.swimPhase) * amp * 0.25;
      f.spineSegments[1].rotation.y = Math.sin(f.swimPhase - 0.9) * amp * 0.65;
      f.spineSegments[2].rotation.y = Math.sin(f.swimPhase - 1.8) * amp * 0.95;
      f.spineSegments[3].rotation.y = Math.sin(f.swimPhase - 2.6) * amp * 1.35;

      f.leftFin.rotation.z = Math.sin(f.swimPhase * 0.8) * 0.18;
      f.rightFin.rotation.z = -Math.sin(f.swimPhase * 0.8) * 0.18;

      if (f.glowSprite) {
        (f.glowSprite.material as THREE.SpriteMaterial).opacity =
          f.species.glowStrength * nightGlowFactor * 0.68;
      }

      if (f.state === 'cruise') {
        const toTarget = f.targetPos.clone().sub(f.root.position);
        toTarget.y = 0;
        if (toTarget.length() < 0.85) {
          f.targetPos
            .copy(f.homePos)
            .add(new THREE.Vector3((Math.random() - 0.5) * 7.2, 0, (Math.random() - 0.5) * 7.2));
          if (!this.env.isNavigableWater(f.targetPos.x, f.targetPos.z, 0.6)) {
            f.targetPos.copy(f.homePos);
          }
        } else {
          toTarget.normalize();
          f.velocity.lerp(toTarget, Math.min(1, dt * 1.8)).normalize();
          f.root.position.x += f.velocity.x * f.speed * dt;
          f.root.position.z += f.velocity.z * f.speed * dt;
          f.root.position.y = f.depthOffset + Math.sin(elapsed * 1.4 + f.swimPhase * 0.2) * 0.035;
          f.root.rotation.y = Math.atan2(f.velocity.x, f.velocity.z);
        }
      }
    }

    // 2. River Otter
    this.otterAngle += dt * 0.24;
    const nextOx = -1.2 + Math.sin(this.otterAngle) * 5.2;
    const nextOz = -0.6 + Math.sin(this.otterAngle * 2) * 3.1;
    const dx = nextOx - this.otterGroup.position.x;
    const dz = nextOz - this.otterGroup.position.z;
    this.otterGroup.position.set(nextOx, 0.01 + Math.sin(elapsed * 3.2) * 0.022, nextOz);
    if (Math.hypot(dx, dz) > 0.0001) {
      this.otterGroup.rotation.y = Math.atan2(dx, dz);
    }
    const backRollCycle = Math.sin(elapsed * 0.45);
    this.otterGroup.rotation.z = backRollCycle > 0.8 ? Math.PI : 0;
    this.otterTail.rotation.y = Math.sin(elapsed * 5.5) * 0.28;

    this.otterRippleTimer -= dt;
    if (this.otterRippleTimer <= 0) {
      this.otterRippleTimer = 0.36;
      this.env.spawnRipple(nextOx, nextOz, 0.52, 1.45);
    }

    // 3. Spotted Eagle Stingray
    this.rayAngle += dt * 0.16;
    const rx = 2.0 + Math.cos(this.rayAngle) * 6.0;
    const rz = 0.8 + Math.sin(this.rayAngle * 0.85) * 5.0;
    const rdx = rx - this.rayGroup.position.x;
    const rdz = rz - this.rayGroup.position.z;
    this.rayGroup.position.set(rx, -0.92 + Math.sin(elapsed * 1.2) * 0.05, rz);
    if (Math.hypot(rdx, rdz) > 0.0001) {
      this.rayGroup.rotation.y = Math.atan2(rdx, rdz);
    }
    const flap = Math.sin(elapsed * 3.1) * 0.28;
    this.rayLeftWing.rotation.z = flap;
    this.rayRightWing.rotation.z = -flap;

    // 4. Hovering Dragonflies
    for (const df of this.dragonflies) {
      df.timer -= dt;
      if (df.timer <= 0) {
        df.timer = 1.2 + Math.random() * 2.0;
        df.target
          .copy(df.home)
          .add(new THREE.Vector3((Math.random() - 0.5) * 3.4, (Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 3.4));
      }
      const delta = df.target.clone().sub(df.group.position);
      if (delta.length() > 0.08) {
        df.group.position.addScaledVector(delta, Math.min(1, dt * 3.2));
        df.group.rotation.y = Math.atan2(delta.x, delta.z);
      }
      const buzz = Math.sin(elapsed * 42) * 0.35;
      df.wings.forEach((w, idx) => {
        w.rotation.z = (idx < 2 ? 1 : -1) * buzz;
      });
    }

    // 5. Schooling Minnows
    for (const school of this.minnowSchools) {
      school.angle += school.speed * dt;
      const sx = school.center.x + Math.cos(school.angle) * school.radius;
      const sz = school.center.z + Math.sin(school.angle) * school.radius;
      const tangentX = -Math.sin(school.angle) * Math.sign(school.speed);
      const tangentZ = Math.cos(school.angle) * Math.sign(school.speed);
      const heading = Math.atan2(tangentX, tangentZ);

      for (let i = 0; i < school.meshes.length; i++) {
        const m = school.meshes[i];
        const off = school.offsets[i];
        m.position.set(
          sx + off.x + Math.sin(elapsed * 2.5 + i) * 0.14,
          off.y,
          sz + off.z + Math.cos(elapsed * 2.3 + i) * 0.14
        );
        m.rotation.y = heading + Math.sin(elapsed * 6 + i) * 0.12;
      }
    }
  }
}
