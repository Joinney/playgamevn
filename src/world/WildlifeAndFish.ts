import * as THREE from 'three';
import { LURE_CATALOG, SPECIES_CATALOG } from '../data/catalog';
import { CoveZone, LureId, SpeciesDef, TimeOfDay, WeatherMode } from '../types';
import { CoveEnvironment } from './CoveEnvironment';
import { DetailedFishRig, animateDetailedFishRig, createDetailedFishRig } from './FishArt3D';
import { applyUnderwaterCaustics } from './ProceduralArt';

export interface LiveFish {
  species: SpeciesDef;
  root: THREE.Group;
  rig: DetailedFishRig;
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

  // Articulated Sculpted 3D River Otter
  private otterGroup = new THREE.Group();
  private otterBodyRollGroup = new THREE.Group();
  private otterHeadPivot = new THREE.Group();
  private otterHindPivot = new THREE.Group();
  private otterTailBase = new THREE.Group();
  private otterTailTip = new THREE.Group();
  private otterFrontPaws: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  private otterHindPaws: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  private otterClamProp = new THREE.Group();
  private otterAngle = 0.4;
  private otterRollBlend = 0;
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

  // Schooling Boid Minnows (2 GPU InstancedMeshes instead of 200 separate draw calls!)
  private orangeMinnowInst!: THREE.InstancedMesh;
  private cyanMinnowInst!: THREE.InstancedMesh;
  private minnowSchools: {
    center: THREE.Vector3;
    angle: number;
    radius: number;
    speed: number;
    isOrange: boolean;
    startIdx: number;
    offsets: THREE.Vector3[];
  }[] = [];
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly yAxis = new THREE.Vector3(0, 1, 0);
  private readonly tmpTargetDelta = new THREE.Vector3();

  // Swimming Mallard Duck Family (Mother + 3 Ducklings in single-file trail)
  private duckFamily: {
    group: THREE.Group;
    head: THREE.Object3D;
    lagAngle: number;
  }[] = [];
  private duckLeadAngle = 1.1;
  private duckRippleTimer = 0;

  // Gliding White Lake Birds (Egrets / Swallows)
  private lakeBirds: {
    group: THREE.Group;
    leftWing: THREE.Group;
    rightWing: THREE.Group;
    center: THREE.Vector3;
    radiusX: number;
    radiusZ: number;
    height: number;
    angle: number;
    speed: number;
    flapPhase: number;
  }[] = [];

  // Basking Painted Pond Turtles
  private baskingTurtles: {
    head: THREE.Mesh;
    phase: number;
  }[] = [];

  private surfaceRiseTimer = 3.2;

  constructor(scene: THREE.Scene, env: CoveEnvironment) {
    this.env = env;
    scene.add(this.group);
    this.glowTexture = this.createSoftGlowTexture();

    this.spawnAllFish();
    this.buildRiverOtter();
    this.buildSpottedStingray();
    this.buildDragonflies();
    this.buildMinnowSchools();
    this.buildDuckFamily();
    this.buildLakeBirds();
    this.buildBaskingTurtles();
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

  private getZoneAnchor(zone: CoveZone): THREE.Vector3 {
    switch (zone) {
      case 'Shallows & Reeds': {
        const spots = [
          new THREE.Vector3(-8.2, -0.45, -2.5),
          new THREE.Vector3(-12.5, -0.48, 6.4),
          new THREE.Vector3(-18.2, -0.46, 10.5),
          new THREE.Vector3(-20.5, -0.48, 1.2),
          new THREE.Vector3(10.2, -0.5, 2.2),
          new THREE.Vector3(18.5, -0.5, 8.8),
          new THREE.Vector3(-4.5, -0.48, -13.8)
        ];
        return spots[Math.floor(Math.random() * spots.length)].clone();
      }
      case 'Waterfall & Stones':
        return new THREE.Vector3(
          23.5 + (Math.random() - 0.5) * 8.0,
          -0.58,
          -17.5 + (Math.random() - 0.5) * 7.0
        );
      case 'Deep Channel':
        return new THREE.Vector3(
          -1.5 + (Math.random() - 0.5) * 16.0,
          -0.72,
          2.5 + (Math.random() - 0.5) * 14.0
        );
      case 'Sanctuary Depths':
        return new THREE.Vector3(
          7.2 + (Math.random() - 0.5) * 13.0,
          -0.88,
          16.2 + (Math.random() - 0.5) * 9.5
        );
    }
  }

  private spawnAllFish(): void {
    // Balanced, lively multi-bay fish population (fast 4-mesh cached rigs across all 4 habitats)
    const spawnPlan: SpeciesDef[] = [];
    SPECIES_CATALOG.forEach((sp) => {
      const copies = sp.rarity === 'common' ? 3 : sp.rarity === 'uncommon' ? 2 : sp.rarity === 'rare' ? 2 : 1;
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
   * Anatomically Sculpted 4-Bone Skinned 3D Fish with Iridescent Scales, Species Markings & Rayed Fins!
   */
  private createFishInstance(sp: SpeciesDef, seed: number): LiveFish {
    const rig = createDetailedFishRig(sp, this.env.underwaterUniforms);
    const root = rig.root;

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

    root.scale.setScalar(0.76);

    const home = this.getZoneAnchor(sp.zone);
    const startX = home.x + (Math.random() - 0.5) * 4.5;
    const startZ = home.z + (Math.random() - 0.5) * 4.5;
    const depthOffset = home.y - (seed % 3) * 0.12;
    root.position.set(startX, depthOffset, startZ);

    const target = home.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6));

    return {
      species: sp,
      root,
      rig,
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

  private createOtterFurTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    // Rich glossy wet chocolate-chestnut dorsal coat transitioning to warm cream-buff throat & belly
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#3e271a');
    grad.addColorStop(0.45, '#5e3d2b');
    grad.addColorStop(0.72, '#967158');
    grad.addColorStop(1.0, '#e3ceb2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Fine directional wet-fur guard hair streaks
    for (let i = 0; i < 420; i++) {
      const x = (i * 53) % 256;
      const y = (i * 37) % 256;
      const isLight = i % 3 === 0;
      ctx.strokeStyle = isLight ? 'rgba(235, 212, 185, 0.16)' : 'rgba(28, 16, 10, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 9, y + (Math.sin(i) * 2.5));
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Sculpted, Expressive, Multi-Jointed 3D River Otter:
   * - Wet-sheen chocolate fur texture + cream-buff throat, cheeks & belly
   * - Broad flattened otter head, heart-shaped wet nose, chubby whisker pads, curved 3D whiskers,
   *   glossy amber-ringed dark eyes with white catchlights & rounded ears with pale inner tufts
   * - Supple 3-segment spine + 2-segment rudder tail + 4 webbed paws + playful clam shell when back-floating!
   */
  private buildRiverOtter(): void {
    const furTex = this.createOtterFurTexture();
    const furMat = new THREE.MeshStandardMaterial({
      map: furTex,
      roughness: 0.34, // Sleek wet river fur sheen!
      metalness: 0.05
    });
    const darkFurMat = new THREE.MeshStandardMaterial({ color: 0x452c1e, roughness: 0.38 });
    const creamBibMat = new THREE.MeshStandardMaterial({ color: 0xe6d3b8, roughness: 0.58 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xefe0c9, roughness: 0.62 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x1c1310, roughness: 0.2, metalness: 0.12 });
    const pawMat = new THREE.MeshStandardMaterial({ color: 0x382419, roughness: 0.48 });
    const eyeIrisMat = new THREE.MeshBasicMaterial({ color: 0x6b4423 });
    const eyePupilMat = new THREE.MeshBasicMaterial({ color: 0x0d0f10 });
    const eyeGlintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    this.otterGroup.add(this.otterBodyRollGroup);

    // 1. Streamlined Muscular Chest & Fore-Torso
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), furMat);
    chest.scale.set(0.96, 0.82, 1.55);
    chest.position.set(0, 0.02, 0.14);
    chest.castShadow = true;
    this.otterBodyRollGroup.add(chest);

    // Soft cream-buff throat & chest bib on underside (-Y)
    const chestBib = new THREE.Mesh(new THREE.SphereGeometry(0.205, 14, 12), creamBibMat);
    chestBib.scale.set(0.84, 0.68, 1.42);
    chestBib.position.set(0, -0.055, 0.17);
    this.otterBodyRollGroup.add(chestBib);

    // 2. Arched Neck & Expressive Sculpted Otter Head
    this.otterHeadPivot.position.set(0, 0.08, 0.42);
    this.otterBodyRollGroup.add(this.otterHeadPivot);

    const neck = new THREE.Mesh(new THREE.SphereGeometry(0.185, 12, 10), furMat);
    neck.scale.set(0.92, 0.88, 1.18);
    neck.position.set(0, 0.02, 0.02);
    this.otterHeadPivot.add(neck);

    const neckThroat = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 10), creamBibMat);
    neckThroat.scale.set(0.82, 0.75, 1.1);
    neckThroat.position.set(0, -0.035, 0.05);
    this.otterHeadPivot.add(neckThroat);

    // Characteristic broad, slightly flattened river-otter cranium
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.215, 16, 14), darkFurMat);
    cranium.scale.set(1.06, 0.84, 1.12);
    cranium.position.set(0, 0.08, 0.16);
    cranium.castShadow = true;
    this.otterHeadPivot.add(cranium);

    // Chubby雙-lobed cream whisker-pad cheeks & chin!
    [-0.068, 0.068].forEach((cx) => {
      const peanutCheek = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), cheekMat);
      peanutCheek.scale.set(1.05, 0.82, 1.12);
      peanutCheek.position.set(cx, 0.038, 0.31);
      this.otterHeadPivot.add(peanutCheek);
    });
    const lowerChin = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), creamBibMat);
    lowerChin.scale.set(1.05, 0.55, 1.1);
    lowerChin.position.set(0, -0.015, 0.28);
    this.otterHeadPivot.add(lowerChin);

    // Glossy dark diamond/heart-shaped otter nose pad
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), noseMat);
    nose.scale.set(1.18, 0.82, 0.92);
    nose.position.set(0, 0.092, 0.395);
    this.otterHeadPivot.add(nose);

    // Expressive Glossy Dark Eyes with Warm Amber Rim + Specular Catchlights!
    [-1, 1].forEach((side) => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.125, 0.125, 0.285);
      eyeGroup.rotation.y = side * 0.38;

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), eyeIrisMat);
      iris.scale.set(0.65, 1, 1);
      eyeGroup.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.031, 10, 10), eyePupilMat);
      pupil.scale.set(0.68, 1, 1);
      pupil.position.set(side * 0.006, 0, 0.008);
      eyeGroup.add(pupil);

      const glintMain = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), eyeGlintMat);
      glintMain.position.set(side * 0.015, 0.012, 0.022);
      eyeGroup.add(glintMain);

      const glintSub = new THREE.Mesh(new THREE.SphereGeometry(0.006, 5, 5), eyeGlintMat);
      glintSub.position.set(side * 0.014, -0.01, 0.02);
      eyeGroup.add(glintSub);

      this.otterHeadPivot.add(eyeGroup);
    });

    // Cute low-set rounded river-otter ears with pale inner fur cups
    [-1, 1].forEach((side) => {
      const earOuter = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), darkFurMat);
      earOuter.scale.set(0.75, 0.92, 0.55);
      earOuter.position.set(side * 0.185, 0.165, 0.11);
      earOuter.rotation.y = side * 0.35;
      this.otterHeadPivot.add(earOuter);

      const earInner = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), creamBibMat);
      earInner.scale.set(0.7, 0.85, 0.45);
      earInner.position.set(side * 0.188, 0.165, 0.128);
      earInner.rotation.y = side * 0.35;
      this.otterHeadPivot.add(earInner);
    });

    // Curved 3D Ivory Vibrissae Whiskers fanning out from chubby cheeks
    const whiskerMat = new THREE.MeshBasicMaterial({ color: 0xfbf8f0 });
    [-1, 1].forEach((side) => {
      [-1, 0, 1].forEach((row) => {
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(side * 0.095, 0.052 + row * 0.018, 0.34),
          new THREE.Vector3(side * 0.22, 0.048 + row * 0.022, 0.32),
          new THREE.Vector3(side * 0.31, 0.015 + row * 0.024, 0.26)
        );
        const wGeo = new THREE.TubeGeometry(curve, 5, 0.0045, 4, false);
        this.otterHeadPivot.add(new THREE.Mesh(wGeo, whiskerMat));
      });
    });

    // 3. Supple Articulated Hind Torso + 2-Segment Muscular Tapered Otter Tail
    this.otterHindPivot.position.set(0, 0.01, -0.14);
    this.otterBodyRollGroup.add(this.otterHindPivot);

    const hindBody = new THREE.Mesh(new THREE.SphereGeometry(0.225, 14, 12), furMat);
    hindBody.scale.set(0.94, 0.8, 1.48);
    hindBody.position.set(0, 0, -0.14);
    hindBody.castShadow = true;
    this.otterHindPivot.add(hindBody);

    const hindBelly = new THREE.Mesh(new THREE.SphereGeometry(0.185, 12, 10), creamBibMat);
    hindBelly.scale.set(0.8, 0.65, 1.32);
    hindBelly.position.set(0, -0.05, -0.12);
    this.otterHindPivot.add(hindBelly);

    this.otterTailBase.position.set(0, -0.01, -0.38);
    this.otterHindPivot.add(this.otterTailBase);

    const tailSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.28, 6, 10), darkFurMat);
    tailSeg1.rotation.x = Math.PI / 2;
    tailSeg1.scale.set(1.0, 1.0, 0.78);
    tailSeg1.position.set(0, 0, -0.16);
    this.otterTailBase.add(tailSeg1);

    this.otterTailTip.position.set(0, 0, -0.32);
    this.otterTailBase.add(this.otterTailTip);

    const tailSeg2 = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.44, 10), darkFurMat);
    tailSeg2.rotation.x = -Math.PI / 2;
    tailSeg2.scale.set(1.0, 1.0, 0.72);
    tailSeg2.position.set(0, 0, -0.2);
    this.otterTailTip.add(tailSeg2);

    // 4. Webbed Front & Hind Paws with Toes + Playful Scallop Clam Shell Prop!
    const buildWebbedPaw = (isHind: boolean): THREE.Group => {
      const pGroup = new THREE.Group();
      const limb = new THREE.Mesh(
        new THREE.CapsuleGeometry(isHind ? 0.055 : 0.046, isHind ? 0.14 : 0.11, 5, 8),
        darkFurMat
      );
      limb.position.set(0, -0.05, 0);
      pGroup.add(limb);

      const footPad = new THREE.Mesh(new THREE.SphereGeometry(isHind ? 0.078 : 0.062, 8, 8), pawMat);
      footPad.scale.set(1.15, 0.38, 1.45);
      footPad.position.set(0, -0.11, 0.04);
      pGroup.add(footPad);

      for (let t = -1.5; t <= 1.5; t += 1) {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), pawMat);
        toe.scale.set(0.8, 0.6, 1.5);
        toe.position.set(t * 0.022, -0.11, 0.11);
        pGroup.add(toe);
      }
      return pGroup;
    };

    [-1, 1].forEach((side, idx) => {
      const fp = buildWebbedPaw(false);
      fp.position.set(side * 0.17, -0.06, 0.24);
      this.otterBodyRollGroup.add(fp);
      this.otterFrontPaws[idx] = fp;

      const hp = buildWebbedPaw(true);
      hp.position.set(side * 0.18, -0.06, -0.26);
      this.otterHindPivot.add(hp);
      this.otterHindPaws[idx] = hp;
    });

    // Cute pale scallop shell held on chest when playful back-floating!
    const shellMat = new THREE.MeshStandardMaterial({ color: 0xf4e6cf, roughness: 0.45 });
    const shellTop = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), shellMat);
    shellTop.scale.set(1.15, 0.42, 1.0);
    this.otterClamProp.add(shellTop);
    this.otterClamProp.position.set(0, -0.16, 0.22);
    this.otterClamProp.visible = false;
    this.otterBodyRollGroup.add(this.otterClamProp);

    this.otterGroup.position.set(-3.8, 0.02, -1.0);
    this.otterGroup.scale.setScalar(1.12);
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
      new THREE.Vector3(-6.4, 0.65, -2.4),
      new THREE.Vector3(6.2, 0.72, -6.8),
      new THREE.Vector3(11.6, 0.68, 2.8),
      new THREE.Vector3(-10.2, 0.66, 6.2),
      new THREE.Vector3(-17.8, 0.68, 10.2),
      new THREE.Vector3(-21.2, 0.64, 1.8),
      new THREE.Vector3(18.2, 0.7, 8.5),
      new THREE.Vector3(13.8, 0.72, -8.8),
      new THREE.Vector3(2.8, 0.66, 19.2)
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

    const configs = [
      { cx: -6.8, cz: 2.2, r: 4.5, speed: 0.38, count: 28, spread: 2.9, isOrange: true },
      { cx: 2.2, cz: -0.8, r: 5.2, speed: -0.32, count: 26, spread: 2.8, isOrange: true },
      { cx: 5.8, cz: -7.2, r: 4.8, speed: 0.35, count: 26, spread: 2.7, isOrange: false },
      { cx: 8.5, cz: 8.8, r: 4.4, speed: -0.36, count: 24, spread: 2.6, isOrange: false },
      { cx: -16.5, cz: 7.5, r: 4.6, speed: 0.34, count: 26, spread: 2.8, isOrange: true },
      { cx: 14.5, cz: -6.2, r: 4.2, speed: -0.38, count: 24, spread: 2.6, isOrange: false },
      { cx: -4.2, cz: 15.8, r: 4.8, speed: 0.31, count: 24, spread: 2.7, isOrange: false },
      { cx: 18.8, cz: 12.2, r: 4.2, speed: -0.34, count: 22, spread: 2.5, isOrange: true }
    ];

    let orangeTotal = 0;
    let cyanTotal = 0;
    configs.forEach((c) => {
      if (c.isOrange) orangeTotal += c.count;
      else cyanTotal += c.count;
    });

    this.orangeMinnowInst = new THREE.InstancedMesh(minnowGeo, orangeMat, orangeTotal);
    this.orangeMinnowInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.orangeMinnowInst.frustumCulled = false;
    this.cyanMinnowInst = new THREE.InstancedMesh(minnowGeo, cyanMat, cyanTotal);
    this.cyanMinnowInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cyanMinnowInst.frustumCulled = false;
    this.group.add(this.orangeMinnowInst, this.cyanMinnowInst);

    let oCursor = 0;
    let cCursor = 0;
    configs.forEach((cfg) => {
      const startIdx = cfg.isOrange ? oCursor : cCursor;
      if (cfg.isOrange) oCursor += cfg.count;
      else cCursor += cfg.count;

      const offsets: THREE.Vector3[] = [];
      for (let i = 0; i < cfg.count; i++) {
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
        isOrange: cfg.isOrange,
        startIdx,
        offsets
      });
    });
  }

  /**
   * Realistic Mother Mallard Duck + 3 Fluffy Ducklings paddling calmly across the lake
   */
  private buildDuckFamily(): void {
    const bodyBrownMat = new THREE.MeshStandardMaterial({ color: 0x8a6d56, roughness: 0.72 });
    const breastMat = new THREE.MeshStandardMaterial({ color: 0x6b4432, roughness: 0.75 });
    const mallardHeadMat = new THREE.MeshStandardMaterial({ color: 0x1d6b4f, roughness: 0.45, metalness: 0.15 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xf5f7f5, roughness: 0.7 });
    const billMat = new THREE.MeshStandardMaterial({ color: 0xe6b43c, roughness: 0.5 });
    const ducklingMat = new THREE.MeshStandardMaterial({ color: 0xe3c359, roughness: 0.8 });
    const ducklingBackMat = new THREE.MeshStandardMaterial({ color: 0x7c633b, roughness: 0.82 });

    for (let i = 0; i < 4; i++) {
      const isMother = i === 0;
      const scale = isMother ? 1.0 : 0.54 - i * 0.03;
      const duck = new THREE.Group();

      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 12, 10),
        isMother ? bodyBrownMat : ducklingMat
      );
      body.scale.set(0.88, 0.72, 1.38);
      body.position.y = 0.06;
      body.castShadow = true;
      duck.add(body);

      if (isMother) {
        const breast = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), breastMat);
        breast.position.set(0, 0.08, 0.16);
        duck.add(breast);
      } else {
        const backPatch = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), ducklingBackMat);
        backPatch.scale.set(0.85, 0.55, 1.2);
        backPatch.position.set(0, 0.14, -0.02);
        duck.add(backPatch);
      }

      const tail = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.24, 6),
        isMother ? bodyBrownMat : ducklingBackMat
      );
      tail.rotation.x = -Math.PI / 2 + 0.35;
      tail.position.set(0, 0.12, -0.32);
      duck.add(tail);

      const headPivot = new THREE.Group();
      headPivot.position.set(0, 0.22, 0.22);
      duck.add(headPivot);

      if (isMother) {
        const neckRing = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.09, 0.05, 10), collarMat);
        neckRing.position.y = 0.02;
        headPivot.add(neckRing);
      }

      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.125, 10, 10),
        isMother ? mallardHeadMat : ducklingMat
      );
      head.position.set(0, 0.11, 0.04);
      headPivot.add(head);

      const bill = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.15), billMat);
      bill.position.set(0, 0.09, 0.17);
      headPivot.add(bill);

      duck.scale.setScalar(scale);
      this.group.add(duck);
      this.duckFamily.push({
        group: duck,
        head: headPivot,
        lagAngle: i * 0.095
      });
    }
  }

  /**
   * Graceful White Lake Birds (Egrets / Swallows) wheeling gently above the open bays
   */
  private buildLakeBirds(): void {
    const featherMat = new THREE.MeshStandardMaterial({
      color: 0xf7fafc,
      roughness: 0.65,
      side: THREE.DoubleSide
    });
    const wingTipMat = new THREE.MeshStandardMaterial({
      color: 0x364954,
      roughness: 0.7,
      side: THREE.DoubleSide
    });

    const configs = [
      { cx: -6.0, cz: 4.0, rx: 14.5, rz: 10.5, h: 7.2, spd: 0.28 },
      { cx: 10.0, cz: -2.0, rx: 13.0, rz: 11.5, h: 8.4, spd: -0.24 },
      { cx: 4.0, cz: 14.0, rx: 15.0, rz: 9.5, h: 7.8, spd: 0.26 },
      { cx: -14.0, cz: -4.0, rx: 11.5, rz: 9.0, h: 6.8, spd: -0.3 }
    ];

    configs.forEach((cfg, idx) => {
      const bird = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.56, 6), featherMat);
      torso.rotation.x = Math.PI / 2;
      bird.add(torso);

      const makeWing = (side: -1 | 1): THREE.Group => {
        const pivot = new THREE.Group();
        const inner = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.2), featherMat);
        inner.rotation.x = -Math.PI / 2;
        inner.position.set(side * 0.23, 0, 0.02);
        pivot.add(inner);

        const outer = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.14), wingTipMat);
        outer.rotation.x = -Math.PI / 2;
        outer.position.set(side * 0.56, 0.01, -0.03);
        outer.rotation.z = side * -0.15;
        pivot.add(outer);
        return pivot;
      };

      const leftWing = makeWing(-1);
      const rightWing = makeWing(1);
      bird.add(leftWing, rightWing);
      this.group.add(bird);

      this.lakeBirds.push({
        group: bird,
        leftWing,
        rightWing,
        center: new THREE.Vector3(cfg.cx, cfg.h, cfg.cz),
        radiusX: cfg.rx,
        radiusZ: cfg.rz,
        height: cfg.h,
        angle: idx * 1.6,
        speed: cfg.spd,
        flapPhase: idx * 2.1
      });
    });
  }

  /**
   * Basking Painted Pond Turtles resting on emergent sunny stones near lily bays
   */
  private buildBaskingTurtles(): void {
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x3b593f, roughness: 0.52 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xc97b42, roughness: 0.65 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x4b6e48, roughness: 0.7 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6e878b, roughness: 0.78, flatShading: true });

    const spots: [number, number, number][] = [
      [-15.2, 8.6, 0.6],
      [11.4, -7.2, -0.8],
      [-7.8, -12.4, 1.2]
    ];

    spots.forEach(([tx, tz, yaw], idx) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 1), stoneMat);
      rock.scale.set(1.25, 0.42, 1.05);
      rock.position.set(tx, -0.05, tz);
      rock.receiveShadow = true;
      this.group.add(rock);

      const turtle = new THREE.Group();
      turtle.position.set(tx, 0.17, tz);
      turtle.rotation.y = yaw;

      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), shellMat);
      shell.scale.set(0.95, 0.52, 1.22);
      shell.castShadow = true;
      turtle.add(shell);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 6, 14), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.scale.set(0.95, 1.22, 1);
      turtle.add(rim);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), skinMat);
      head.scale.set(0.85, 0.85, 1.35);
      head.position.set(0, 0.05, 0.26);
      turtle.add(head);

      this.group.add(turtle);
      this.baskingTurtles.push({ head, phase: idx * 1.9 });
    });
  }

  public update(dt: number, elapsed: number, tod: TimeOfDay): void {
    const nightGlowFactor =
      tod === 'starlight' ? 1.0 : tod === 'golden' ? 0.75 : tod === 'dawn' ? 0.42 : 0.14;

    // 1. Smooth 4-bone skinned S-curve swimming for all 3D fish
    for (const f of this.fishes) {
      f.swimPhase += dt * (f.state === 'hooked' ? 15.0 : f.state === 'approaching' ? 7.8 : 4.4);
      const amp = f.state === 'hooked' ? 0.52 : 0.26;
      animateDetailedFishRig(f.rig, f.swimPhase, amp);

      if (f.glowSprite) {
        (f.glowSprite.material as THREE.SpriteMaterial).opacity =
          f.species.glowStrength * nightGlowFactor * 0.68;
      }

      if (f.state === 'cruise') {
        this.tmpTargetDelta.copy(f.targetPos).sub(f.root.position);
        this.tmpTargetDelta.y = 0;
        if (this.tmpTargetDelta.length() < 0.85) {
          f.targetPos.set(
            f.homePos.x + (Math.random() - 0.5) * 11.5,
            f.homePos.y,
            f.homePos.z + (Math.random() - 0.5) * 11.5
          );
          if (!this.env.isNavigableWater(f.targetPos.x, f.targetPos.z, 0.6)) {
            f.targetPos.copy(f.homePos);
          }
        } else {
          this.tmpTargetDelta.normalize();
          f.velocity.lerp(this.tmpTargetDelta, Math.min(1, dt * 1.8)).normalize();
          f.root.position.x += f.velocity.x * f.speed * dt;
          f.root.position.z += f.velocity.z * f.speed * dt;
          f.root.position.y = f.depthOffset + Math.sin(elapsed * 1.4 + f.swimPhase * 0.2) * 0.035;
          f.root.rotation.y = Math.atan2(f.velocity.x, f.velocity.z);
        }
      }
    }

    // 2. Articulated 3D River Otter (sleek sinuous swimming + smooth playful back-float with clam shell!)
    const wantBackFloat = Math.sin(elapsed * 0.38) > 0.72 ? 1.0 : 0.0;
    this.otterRollBlend += (wantBackFloat - this.otterRollBlend) * Math.min(1, dt * 3.6);

    const swimSpeedMul = 1.0 - this.otterRollBlend * 0.55;
    this.otterAngle += dt * 0.2 * swimSpeedMul;
    const nextOx = -3.5 + Math.sin(this.otterAngle) * 7.8;
    const nextOz = -1.2 + Math.sin(this.otterAngle * 2) * 4.5;
    const dx = nextOx - this.otterGroup.position.x;
    const dz = nextOz - this.otterGroup.position.z;

    const bobY = 0.03 + Math.sin(elapsed * 3.4) * 0.022;
    this.otterGroup.position.set(nextOx, bobY, nextOz);
    if (Math.hypot(dx, dz) > 0.0001) {
      const targetYaw = Math.atan2(dx, dz);
      let yawDiff = targetYaw - this.otterGroup.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.otterGroup.rotation.y += yawDiff * Math.min(1, dt * 6.5);
    }

    // Smooth barrel roll onto back (0 -> PI) — never snaps!
    this.otterBodyRollGroup.rotation.z = this.otterRollBlend * Math.PI;

    const swimWave = elapsed * 5.6;
    const undulateAmp = 1.0 - this.otterRollBlend * 0.5;
    // Curious head periscope look-around while swimming; lifted chin looking at clam while back-floating!
    this.otterHeadPivot.rotation.x = THREE.MathUtils.lerp(
      -0.16 + Math.sin(swimWave) * 0.06,
      -0.36,
      this.otterRollBlend
    );
    this.otterHeadPivot.rotation.y = Math.sin(elapsed * 1.7) * 0.22 * (1 - this.otterRollBlend * 0.6);

    this.otterHindPivot.rotation.y = Math.sin(swimWave - 0.8) * 0.18 * undulateAmp;
    this.otterHindPivot.rotation.x = Math.cos(swimWave - 0.6) * 0.08 * undulateAmp;
    this.otterTailBase.rotation.y = Math.sin(swimWave - 1.5) * 0.28 * undulateAmp;
    this.otterTailBase.rotation.x = Math.cos(swimWave - 1.3) * 0.12;
    this.otterTailTip.rotation.y = Math.sin(swimWave - 2.2) * 0.36 * undulateAmp;

    // Webbed paw paddling & playful clam-tapping on chest
    this.otterClamProp.visible = this.otterRollBlend > 0.55;
    const tap = Math.sin(elapsed * 9.0) * 0.12 * this.otterRollBlend;
    this.otterFrontPaws[0].rotation.x = THREE.MathUtils.lerp(0.65, -0.75 + tap, this.otterRollBlend);
    this.otterFrontPaws[1].rotation.x = THREE.MathUtils.lerp(0.65, -0.75 - tap, this.otterRollBlend);
    this.otterFrontPaws[0].rotation.z = THREE.MathUtils.lerp(0.15, -0.45, this.otterRollBlend);
    this.otterFrontPaws[1].rotation.z = THREE.MathUtils.lerp(-0.15, 0.45, this.otterRollBlend);

    this.otterHindPaws[0].rotation.x = 0.45 + Math.sin(swimWave) * 0.48;
    this.otterHindPaws[1].rotation.x = 0.45 - Math.sin(swimWave) * 0.48;

    this.otterRippleTimer -= dt;
    if (this.otterRippleTimer <= 0) {
      this.otterRippleTimer = 0.38;
      this.env.spawnRipple(nextOx, nextOz, 0.5, 1.45);
    }

    // 3. Spotted Eagle Stingray (gliding across the Deep Channel & Sanctuary Trench)
    this.rayAngle += dt * 0.13;
    const rx = 2.5 + Math.cos(this.rayAngle) * 9.8;
    const rz = 4.2 + Math.sin(this.rayAngle * 0.85) * 8.5;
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

    // 5. Schooling Minnows (2 InstancedMesh batches!)
    for (const school of this.minnowSchools) {
      school.angle += school.speed * dt;
      const sx = school.center.x + Math.cos(school.angle) * school.radius;
      const sz = school.center.z + Math.sin(school.angle) * school.radius;
      const tangentX = -Math.sin(school.angle) * Math.sign(school.speed);
      const tangentZ = Math.cos(school.angle) * Math.sign(school.speed);
      const heading = Math.atan2(tangentX, tangentZ);
      const inst = school.isOrange ? this.orangeMinnowInst : this.cyanMinnowInst;

      for (let i = 0; i < school.offsets.length; i++) {
        const off = school.offsets[i];
        this.tmpPos.set(
          sx + off.x + Math.sin(elapsed * 2.5 + i) * 0.14,
          off.y,
          sz + off.z + Math.cos(elapsed * 2.3 + i) * 0.14
        );
        this.tmpQuat.setFromAxisAngle(this.yAxis, heading + Math.sin(elapsed * 6 + i) * 0.12);
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        inst.setMatrixAt(school.startIdx + i, this.tmpMat4);
      }
    }
    this.orangeMinnowInst.instanceMatrix.needsUpdate = true;
    this.cyanMinnowInst.instanceMatrix.needsUpdate = true;

    // 6. Swimming Mallard Duck Family in single-file trail across West & South Reed Bays
    this.duckLeadAngle += dt * 0.11;
    for (let i = 0; i < this.duckFamily.length; i++) {
      const d = this.duckFamily[i];
      const a = this.duckLeadAngle - d.lagAngle;
      const dxPos = -11.5 + Math.cos(a) * 8.4;
      const dzPos = 6.8 + Math.sin(a * 1.3) * 6.2;
      const prevA = a - 0.02;
      const tx = dxPos - (-11.5 + Math.cos(prevA) * 8.4);
      const tz = dzPos - (6.8 + Math.sin(prevA * 1.3) * 6.2);
      d.group.position.set(dxPos, 0.02 + Math.sin(elapsed * 2.8 + i) * 0.012, dzPos);
      d.group.rotation.y = Math.atan2(tx, tz);
      d.group.rotation.z = Math.sin(elapsed * 3.4 + i * 0.9) * 0.045;
      d.head.rotation.x = Math.sin(elapsed * 4.2 + i) * 0.08;
    }
    this.duckRippleTimer -= dt;
    if (this.duckRippleTimer <= 0 && this.duckFamily.length > 0) {
      this.duckRippleTimer = 0.52;
      const leadPos = this.duckFamily[0].group.position;
      this.env.spawnRipple(leadPos.x, leadPos.z, 0.36, 1.35);
    }

    // 7. Gliding & Flapping White Lake Birds
    for (const b of this.lakeBirds) {
      b.angle += b.speed * dt;
      const bx = b.center.x + Math.cos(b.angle) * b.radiusX;
      const bz = b.center.z + Math.sin(b.angle) * b.radiusZ;
      const by = b.height + Math.sin(elapsed * 0.9 + b.flapPhase) * 0.55;
      const vx = -Math.sin(b.angle) * b.radiusX * b.speed;
      const vz = Math.cos(b.angle) * b.radiusZ * b.speed;
      b.group.position.set(bx, by, bz);
      b.group.rotation.y = Math.atan2(vx, vz);
      b.group.rotation.z = -Math.sign(b.speed) * 0.18;

      // Alternate between brisk wingbeats and serene thermal gliding
      const glideBurst = Math.sin(elapsed * 0.8 + b.flapPhase) > -0.25 ? 1.0 : 0.12;
      const wingFlap = Math.sin(elapsed * 9.5 + b.flapPhase) * 0.48 * glideBurst;
      b.leftWing.rotation.z = wingFlap;
      b.rightWing.rotation.z = -wingFlap;
    }

    // 8. Basking Turtles subtle curious head bob
    for (const t of this.baskingTurtles) {
      t.head.position.y = 0.05 + Math.sin(elapsed * 1.1 + t.phase) * 0.015;
      t.head.rotation.y = Math.sin(elapsed * 0.7 + t.phase) * 0.18;
    }

    // 9. Realistic Ambient Wild Fish Surface Rises (distant trout/panfish sipping midges!)
    this.surfaceRiseTimer -= dt;
    if (this.surfaceRiseTimer <= 0) {
      this.surfaceRiseTimer = 3.2 + Math.random() * 3.4;
      const cand = this.fishes[Math.floor(Math.random() * this.fishes.length)];
      if (cand && cand.state === 'cruise') {
        this.env.spawnRipple(cand.root.position.x, cand.root.position.z, 0.72, 1.85);
      }
    }
  }
}
