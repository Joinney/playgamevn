import * as THREE from 'three';
import { SKIFF_COLORWAYS } from '../data/catalog';
import { FishingPhase, LocomotionMode, LureId, SkiffColorwayId, SpeciesDef, WardrobeSelection } from '../types';
import { DetailedFishRig, animateDetailedFishRig, createDetailedFishRig } from './FishArt3D';
import { DetailedAnglerRig, createDetailedAnglerRig } from './AnglerArt3D';
import { createWoodPlankTexture } from './ProceduralArt';
import { MessengerSkinnedPlayer } from './MessengerSkinnedPlayer';

export class SkiffAndAngler {
  public readonly boatGroup = new THREE.Group();
  public readonly onFootGroup = new THREE.Group();
  public readonly worldGroup = new THREE.Group();
  public readonly bowLanternLight: THREE.PointLight;
  public readonly messengerPlayer = new MessengerSkinnedPlayer();

  private hullMats: THREE.MeshStandardMaterial[] = [];
  private trimMats: THREE.MeshStandardMaterial[] = [];
  private interiorMats: THREE.MeshStandardMaterial[] = [];
  private ribbonMat: THREE.MeshStandardMaterial;
  private oarTipMat: THREE.MeshStandardMaterial;
  private lanternGlassMat!: THREE.MeshBasicMaterial;
  private lanternFlameMesh!: THREE.Mesh;
  private bowHaloSprite!: THREE.Sprite;

  private leftOarPivot = new THREE.Group();
  private rightOarPivot = new THREE.Group();
  private oarLocksGroup = new THREE.Group();
  private leftGripNode = new THREE.Object3D();
  private rightGripNode = new THREE.Object3D();
  private restingRodMesh = new THREE.Group();

  // Dedicated rowboat hull group (hidden when using the Last Cast fiberglass motorboat!)
  private rowboatHullGroup = new THREE.Group();

  // 3D Outboard Motorboat assembly (shown when colorway === 'outboard-motorboat')
  public isMotorboat = false;
  public boatSeat: 'driver' | 'passenger' = 'driver';
  public hullOnlyHidden = false;
  public externalBoatTransformLocked = false;
  public motorThrottle = 0;
  public motorSteer = 0;
  public motorSpeedNorm = 0;
  public motorReverse = false;
  private motorBankRoll = 0;
  private motorPlanePitch = 0;
  private outboardMotorGroup = new THREE.Group();
  private outboardPivot = new THREE.Group();
  private propellerGroup = new THREE.Group();
  private propWashMesh!: THREE.Mesh;
  private sideWakeLeft!: THREE.Mesh;
  private sideWakeRight!: THREE.Mesh;
  private tillerGripNode = new THREE.Object3D();
  private motorGripRightNode = new THREE.Object3D();
  private motorPassengerLeftNode = new THREE.Object3D();
  private motorPassengerRightNode = new THREE.Object3D();
  private rowPassengerLeftNode = new THREE.Object3D();
  private rowPassengerRightNode = new THREE.Object3D();

  private anglerRig!: DetailedAnglerRig;
  private anglerPivot = new THREE.Group();
  private blinkTimer = 3.1;
  private blinkProgress = 0;

  private rodGroup = new THREE.Group();
  private rodSegments: THREE.Mesh[] = [];
  private rodTipWorld = new THREE.Vector3();
  private dynamicRodLeftGripWorld = new THREE.Vector3();
  private dynamicRodRightGripWorld = new THREE.Vector3();
  private currentTorsoYaw = 0;
  private currentTorsoPitch = 0;

  private fishingLineMesh: THREE.Line;
  private bobberGroup = new THREE.Group();
  private corkMesh = new THREE.Group();
  private spinnerMesh = new THREE.Group();
  private lanternFlyMesh = new THREE.Group();
  private flyLight: THREE.PointLight;

  private gaugeGroup = new THREE.Group();
  private biteOuterRing: THREE.Mesh;
  private biteChevrons: THREE.Group;
  private progressArcMesh: THREE.Mesh;
  private progressArcMat: THREE.MeshBasicMaterial;
  private lastArcAngle = -1;
  private churnFoamMesh: THREE.Mesh;
  private churnUniforms = { uTime: { value: 0 }, uIntensity: { value: 0 } };

  // Detailed 4-Bone Sculpted 3D Catch Fish Rigs (species-accurate scales, fins, eyes & barbels!)
  private catchFishWorld = new THREE.Group();
  private catchFishRigs = new Map<string, DetailedFishRig>();
  private activeCatchRig: DetailedFishRig | null = null;
  private heldFishBodyMat: THREE.MeshStandardMaterial;
  private heldFishFinMat: THREE.MeshStandardMaterial;

  // Biomechanical & Hull Spring Physics States
  public oarPhase = 0;
  public oarActivity = 0;
  public leftOarEffort = 1.0;
  public rightOarEffort = 1.0;
  public rowTorsoTwist = 0;

  // Spring-damper hull heave, pitch & roll (reacts to oar heave, fish surges & catch landing!)
  public hullHeaveY = 0;
  public hullHeaveVel = 0;
  public surgePitch = 0;
  public surgePitchVel = 0;
  public turnRoll = 0;
  public turnRollVel = 0;

  // Fishing exertion states
  public castWhipProgress = 1.0;
  public reelPumpPhase = 0;
  public reelCrankAngle = 0;
  public fishSurgeIntensity = 0;
  public catchImpactRecoil = 0; // Triggers body cushion + hoist on landing catch!

  // On-foot walking, shallow wading & open-water swimming states
  public locomotionMode: LocomotionMode = 'boating';
  public readonly playerWorldPos = new THREE.Vector3(-1.4, 0, 0.8);
  public playerYaw = 0;
  public locoPhase = 0;
  public locoSpeed = 0;
  public waterDepth = 0;

  // On-foot jump & extended idle physics / animations (`messenger.abeto.co`)
  public isJumping = false;
  public isClimbing = false;
  public climbPhase = 0;
  public mantleProgress = 0;
  public fallTime = 0;
  public landRecoveryProgress = 0;
  public sitBlend = 0;
  private fishingCrouchBlend = 0;
  public jumpHeight = 0;
  public jumpRatio = 0;
  public jumpLandRecoil = 0;
  public idleDuration = 0;

  private jumpBlend = 0;
  private gaitBlend = 0;
  private swimProneBlend = 0;
  private groundShadowMesh!: THREE.Mesh;
  private swimFoamCollarMesh!: THREE.Mesh;
  private swimFoamUniforms = {
    uTime: { value: 0 },
    uSpeed: { value: 0 },
    uOpacity: { value: 0 }
  };

  private tuckBlend = 0;
  private rodTipOscillation = 0;
  private rodTipOscVel = 0;
  private prevRodBend = 0;
  private bowLanternWorldPos = new THREE.Vector3();

  constructor(parent: THREE.Object3D, isRemote = false) {
    parent.add(this.worldGroup);
    this.worldGroup.add(this.boatGroup);
    this.worldGroup.add(this.onFootGroup);
    this.onFootGroup.visible = false;
    this.boatGroup.position.set(-1.4, 0.04, 0.8);
    // CRITICAL: 'YXZ' Euler order ensures local pitch (rotation.x = bow-up / stern-down)
    // and local bank roll (rotation.z) ALWAYS follow the boat's heading (rotation.y) across all 360 degrees!
    this.boatGroup.rotation.order = 'YXZ';
    this.boatGroup.rotation.y = 0.68;

    const defaultCw = SKIFF_COLORWAYS[0];
    this.ribbonMat = new THREE.MeshStandardMaterial({ color: defaultCw.ribbonColor, roughness: 0.7 });
    this.oarTipMat = new THREE.MeshStandardMaterial({ color: defaultCw.oarTipColor, roughness: 0.58 });
    // Realistic warm oil-lantern point light with physical inverse-square falloff (disabled on remote players to save GPU!)
    this.bowLanternLight = new THREE.PointLight(0xffa84c, 0, 8.2, 2.0);
    if (isRemote) {
      this.bowLanternLight.visible = false;
    }

    this.heldFishBodyMat = new THREE.MeshStandardMaterial({ color: 0x4f7d4c, roughness: 0.38 });
    this.heldFishFinMat = new THREE.MeshStandardMaterial({
      color: 0xd4764c,
      roughness: 0.45,
      side: THREE.DoubleSide
    });

    this.buildSkiffHull(defaultCw.hullColor, defaultCw.trimColor, defaultCw.interiorColor);
    this.buildOars();
    this.buildAngler();
    this.buildSegmentedRod();
    this.worldGroup.add(this.rodGroup);
    this.rodGroup.visible = false;

    this.buildCatchFishModel();
    this.worldGroup.add(this.catchFishWorld);

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(32 * 3), 3));
    this.fishingLineMesh = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })
    );
    this.fishingLineMesh.frustumCulled = false;
    this.fishingLineMesh.visible = false;
    this.fishingLineMesh.renderOrder = 8;
    this.worldGroup.add(this.fishingLineMesh);

    this.flyLight = new THREE.PointLight(0xffda75, 0, 7.5, 1.5);
    if (isRemote) {
      this.flyLight.visible = false;
    }
    this.buildLures();
    this.bobberGroup.visible = false;
    this.worldGroup.add(this.bobberGroup);

    this.progressArcMat = new THREE.MeshBasicMaterial({
      color: 0xe6fcff,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const { biteRing, chevrons, arcMesh, churnFoam } = this.buildWorldGauge();
    this.biteOuterRing = biteRing;
    this.biteChevrons = chevrons;
    this.progressArcMesh = arcMesh;
    this.churnFoamMesh = churnFoam;
    this.gaugeGroup.visible = false;
    this.worldGroup.add(this.gaugeGroup);

    this.buildOnFootEffects();
  }

  private buildOnFootEffects(): void {
    // 1. Crisp soft contact shadow beneath feet on docks, stairs, beaches & grass
    const sc = document.createElement('canvas');
    sc.width = 64;
    sc.height = 64;
    const sctx = sc.getContext('2d')!;
    const sg = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    sg.addColorStop(0, 'rgba(14, 22, 26, 0.42)');
    sg.addColorStop(0.58, 'rgba(14, 22, 26, 0.18)');
    sg.addColorStop(1, 'rgba(14, 22, 26, 0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 64, 64);

    const shadowGeo = new THREE.CircleGeometry(0.30, 24);
    shadowGeo.rotateX(-Math.PI / 2);
    this.groundShadowMesh = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(sc),
        transparent: true,
        depthWrite: false
      })
    );
    this.groundShadowMesh.position.y = 0.016;
    this.groundShadowMesh.renderOrder = 6;
    this.onFootGroup.add(this.groundShadowMesh);

    // 2. Animated lacy waterline foam collar + V-wake froth when wading or swimming
    const foamGeo = new THREE.PlaneGeometry(1.55, 1.85);
    foamGeo.rotateX(-Math.PI / 2);
    const foamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.swimFoamUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uSpeed;
        uniform float uOpacity;
        void main() {
          // Local plane: +Z forward corresponds to vUv.y < 0.5 after rotateX(-PI/2), shift center slightly forward
          vec2 p = vec2((vUv.x - 0.5) * 2.0, (vUv.y - 0.46) * 2.0);
          p.y *= mix(1.0, 0.78, clamp(uSpeed, 0.0, 1.0));
          float r = length(p);
          float a = atan(p.y, p.x);
          float lace = 0.045 * sin(a * 5.0 + uTime * 4.2) + 0.03 * cos(a * 9.0 - uTime * 5.6);
          float innerCollar = exp(-pow((r - 0.34 - lace) * 9.5, 2.0));
          float outerRipple = exp(-pow((r - 0.64 + lace * 0.8) * 7.0, 2.0)) * (0.45 + 0.35 * sin(uTime * 3.8 + a * 3.0));
          // Subtle trailing wake froth behind swimmer (p.y > 0)
          float wakeMask = smoothstep(-0.05, 0.65, p.y) * exp(-abs(p.x) * 3.4) * smoothstep(1.05, 0.25, r);
          float froth = wakeMask * clamp(uSpeed, 0.0, 1.2) * (0.38 + 0.25 * sin(p.y * 14.0 - uTime * 7.5));
          float alpha = (innerCollar * 0.78 + outerRipple * 0.45 + froth * 0.55) * uOpacity * smoothstep(1.0, 0.78, r);
          gl_FragColor = vec4(0.95, 0.99, 1.0, clamp(alpha, 0.0, 0.82));
        }
      `
    });
    this.swimFoamCollarMesh = new THREE.Mesh(foamGeo, foamMat);
    this.swimFoamCollarMesh.position.y = 0.028;
    this.swimFoamCollarMesh.renderOrder = 8;
    this.swimFoamCollarMesh.visible = false;
    this.worldGroup.add(this.swimFoamCollarMesh);
  }

  public setLocomotionMode(
    mode: LocomotionMode,
    x?: number,
    y?: number,
    z?: number,
    yaw?: number
  ): void {
    this.locomotionMode = mode;
    if (x !== undefined && y !== undefined && z !== undefined) {
      this.playerWorldPos.set(x, y, z);
    }
    if (yaw !== undefined) {
      this.playerYaw = yaw;
    }

    const rig = this.anglerRig;
    rig.root.visible = false;
    if (mode === 'boating') {
      if (rig.root.parent !== this.boatGroup) {
        this.boatGroup.add(rig.root);
      }
      if (this.messengerPlayer.root.parent !== this.boatGroup) {
        this.boatGroup.add(this.messengerPlayer.root);
      }
      this.onFootGroup.visible = false;
      this.swimFoamCollarMesh.visible = false;
      this.locoSpeed = 0;
      this.gaitBlend = 0;
      this.swimProneBlend = 0;

      rig.root.rotation.set(0, 0, 0);
      rig.root.position.set(0, 0.44, -0.03);
      rig.pelvisGroup.rotation.set(0, 0, 0);
      rig.lumbarSpine.rotation.set(0, 0, 0);
      rig.chestGroup.rotation.set(0, 0, 0);
      rig.leftHip.rotation.set(-0.10, -0.11, 0);
      rig.rightHip.rotation.set(-0.10, 0.11, 0);
      rig.leftKnee.rotation.set(1.24, 0, 0);
      rig.rightKnee.rotation.set(1.24, 0, 0);
      rig.leftAnkle.rotation.set(-1.14, 0, 0);
      rig.rightAnkle.rotation.set(-1.14, 0, 0);
      rig.satchelGroup.position.y = -0.145;
      rig.satchelGroup.rotation.z = 0.08;
    } else {
      if (rig.root.parent !== this.onFootGroup) {
        this.onFootGroup.add(rig.root);
        rig.pelvisGroup.rotation.set(0, 0, 0);
        rig.lumbarSpine.rotation.set(0, 0, 0);
        rig.chestGroup.rotation.set(0, 0, 0);
      }
      if (this.messengerPlayer.root.parent !== this.onFootGroup) {
        this.onFootGroup.add(this.messengerPlayer.root);
      }
      this.onFootGroup.visible = true;
      this.onFootGroup.position.copy(this.playerWorldPos);
      this.onFootGroup.rotation.set(0, this.playerYaw, 0);
      this.oarActivity = 0;
    }
  }

  public getActiveFocusWorldPos(): THREE.Vector3 {
    return this.locomotionMode === 'boating' ? this.boatGroup.position : this.playerWorldPos;
  }

  public addHullImpulse(heaveVelDelta: number, pitchVelDelta: number, rollVelDelta: number): void {
    this.hullHeaveVel += heaveVelDelta;
    this.surgePitchVel += pitchVelDelta;
    this.turnRollVel += rollVelDelta;
  }

  private createHaloTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 236, 175, 0.95)');
    g.addColorStop(0.4, 'rgba(255, 200, 110, 0.45)');
    g.addColorStop(1, 'rgba(255, 180, 80, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  private buildSegmentedRod(): void {
    const rodWoodMat = new THREE.MeshStandardMaterial({ color: 0x996a3c, roughness: 0.65 });
    const corkGripMat = new THREE.MeshStandardMaterial({ color: 0xd4aa78, roughness: 0.85 });
    const reelMetalMat = new THREE.MeshStandardMaterial({
      color: 0xc8b078,
      metalness: 0.65,
      roughness: 0.35
    });
    const segCount = 10;
    for (let i = 0; i < segCount; i++) {
      const r1 = i === 0 ? 0.042 : 0.032 * (1 - i / (segCount + 2.5));
      const r2 = 0.032 * (1 - (i + 1) / (segCount + 2.5));
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(r2, r1, 0.32, 8),
        i === 0 ? corkGripMat : rodWoodMat
      );
      seg.castShadow = true;
      if (i === 1) {
        // Spinning reel drum mounted under foregrip!
        const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.065, 10), reelMetalMat);
        reel.rotation.z = Math.PI / 2;
        reel.position.set(0.03, -0.05, -0.05);
        seg.add(reel);
      }
      this.rodGroup.add(seg);
      this.rodSegments.push(seg);
    }
  }

  private buildCatchFishModel(): void {
    this.catchFishWorld.visible = false;
  }

  private buildSkiffHull(hullHex: number, trimHex: number, interiorHex: number): void {
    this.boatGroup.add(this.rowboatHullGroup);

    const plankTex = createWoodPlankTexture();
    plankTex.repeat.set(1.2, 2.2);

    const hullMat = new THREE.MeshStandardMaterial({
      color: hullHex,
      roughness: 0.58,
      side: THREE.DoubleSide
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.52 });
    const interiorMat = new THREE.MeshStandardMaterial({
      map: plankTex,
      color: interiorHex,
      roughness: 0.78
    });
    this.hullMats.push(hullMat);
    this.trimMats.push(trimMat);
    this.interiorMats.push(interiorMat);

    const zSteps = 24;
    const length = 3.6;
    const halfBeam = 0.9;
    const hullHeight = 0.56;

    const vertices: number[] = [];
    const indices: number[] = [];

    const profileWidth = (t: number): number => {
      if (t < 0.35) {
        return halfBeam * (0.76 + (t / 0.35) * 0.24);
      }
      return halfBeam * Math.pow(Math.cos(((t - 0.35) / 0.65) * (Math.PI * 0.5)), 0.76);
    };

    const sheerLift = (t: number): number => {
      return Math.pow(Math.abs(t - 0.45) * 1.4, 2.0) * 0.14 + (t > 0.7 ? (t - 0.7) * 0.24 : 0);
    };

    for (let i = 0; i <= zSteps; i++) {
      const t = i / zSteps;
      const z = (t - 0.48) * length;
      const w = Math.max(0.025, profileWidth(t));
      const lift = sheerLift(t);
      const bottomY = 0.04 + (t > 0.75 ? (t - 0.75) * 0.28 : 0);
      const topY = hullHeight + lift;
      const midY = (topY + bottomY) * 0.48;

      vertices.push(
        -w, topY, z,
        -w * 0.94, midY, z,
        -w * 0.72, bottomY + 0.05, z,
        0, bottomY, z,
        w * 0.72, bottomY + 0.05, z,
        w * 0.94, midY, z,
        w, topY, z
      );
    }

    for (let i = 0; i < zSteps; i++) {
      const rowA = i * 7;
      const rowB = (i + 1) * 7;
      for (let j = 0; j < 6; j++) {
        indices.push(rowA + j, rowB + j, rowA + j + 1);
        indices.push(rowA + j + 1, rowB + j, rowB + j + 1);
      }
    }

    const hullGeo = new THREE.BufferGeometry();
    hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    hullGeo.setIndex(indices);
    hullGeo.computeVertexNormals();

    const hullMesh = new THREE.Mesh(hullGeo, hullMat);
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    this.rowboatHullGroup.add(hullMesh);

    const sternW = profileWidth(0) * 1.92;
    const transom = new THREE.Mesh(new THREE.BoxGeometry(sternW, 0.54, 0.09), hullMat);
    transom.position.set(0, 0.34, -0.48 * length);
    transom.castShadow = true;
    this.rowboatHullGroup.add(transom);

    const floorShape = new THREE.Shape();
    for (let i = 0; i <= zSteps; i++) {
      const t = i / zSteps;
      const z = (t - 0.48) * (length - 0.22);
      const w = Math.max(0.02, profileWidth(t) * 0.76);
      if (i === 0) floorShape.moveTo(-w, z);
      else floorShape.lineTo(-w, z);
    }
    for (let i = zSteps; i >= 0; i--) {
      const t = i / zSteps;
      const z = (t - 0.48) * (length - 0.22);
      const w = Math.max(0.02, profileWidth(t) * 0.76);
      floorShape.lineTo(w, z);
    }
    const floorGeo = new THREE.ShapeGeometry(floorShape);
    floorGeo.rotateX(Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeo, interiorMat);
    floorMesh.position.y = 0.16;
    floorMesh.receiveShadow = true;
    this.rowboatHullGroup.add(floorMesh);

    const ribMat = new THREE.MeshStandardMaterial({ color: 0x8f5b34, roughness: 0.85 });
    [-1.1, -0.6, 0.45, 0.92].forEach((rz) => {
      const t = rz / length + 0.48;
      const w = profileWidth(t) * 1.52;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, 0.055), ribMat);
      rib.position.set(0, 0.185, rz);
      this.rowboatHullGroup.add(rib);
    });

    const leftRailPts: THREE.Vector3[] = [];
    const rightRailPts: THREE.Vector3[] = [];
    const leftWaterlinePts: THREE.Vector3[] = [];
    const rightWaterlinePts: THREE.Vector3[] = [];
    for (let i = 0; i <= zSteps; i++) {
      const t = i / zSteps;
      const z = (t - 0.48) * length;
      const w = Math.max(0.025, profileWidth(t));
      const y = hullHeight + sheerLift(t);
      leftRailPts.push(new THREE.Vector3(-w, y, z));
      rightRailPts.push(new THREE.Vector3(w, y, z));
      leftWaterlinePts.push(new THREE.Vector3(-w * 0.84, 0.12 + (t > 0.75 ? (t - 0.75) * 0.2 : 0), z));
      rightWaterlinePts.push(new THREE.Vector3(w * 0.84, 0.12 + (t > 0.75 ? (t - 0.75) * 0.2 : 0), z));
    }
    this.rowboatHullGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftRailPts), 28, 0.056, 8, false), trimMat),
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightRailPts), 28, 0.056, 8, false), trimMat),
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftWaterlinePts), 24, 0.026, 6, false), trimMat),
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightWaterlinePts), 24, 0.026, 6, false), trimMat)
    );

    const sternTrim = new THREE.Mesh(new THREE.BoxGeometry(sternW + 0.08, 0.09, 0.11), trimMat);
    sternTrim.position.set(0, hullHeight + sheerLift(0), -0.48 * length);
    this.rowboatHullGroup.add(sternTrim);

    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc8a258, metalness: 0.6, roughness: 0.4 });
    [-0.84, 0.84].forEach((ox) => {
      const lock = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 6, 12, Math.PI), brassMat);
      lock.rotation.z = Math.PI;
      lock.position.set(ox, 0.63, 0.08);
      this.oarLocksGroup.add(lock);
    });
    this.rowboatHullGroup.add(this.oarLocksGroup);

    const centerSeat = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.075, 0.4), interiorMat);
    centerSeat.position.set(0, 0.42, -0.08);
    centerSeat.castShadow = true;
    this.rowboatHullGroup.add(centerSeat);

    const bowDeck = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.76, 3), interiorMat);
    bowDeck.rotation.x = Math.PI / 2;
    bowDeck.scale.set(1.0, 1.0, 0.14);
    bowDeck.position.set(0, 0.57, 1.3);
    this.rowboatHullGroup.add(bowDeck);

    const sternSeat = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.075, 0.44), interiorMat);
    sternSeat.position.set(0, 0.42, -1.25);
    this.rowboatHullGroup.add(sternSeat);

    const creelGroup = new THREE.Group();
    creelGroup.position.set(-0.36, 0.34, -0.98);
    const creelMat = new THREE.MeshStandardMaterial({ color: 0xc29258, roughness: 0.86 });
    const creelBody = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.18, 0.32, 12), creelMat);
    creelBody.castShadow = true;
    const creelRim = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.018, 6, 14), ribMat);
    creelRim.rotation.x = Math.PI / 2;
    creelRim.position.y = 0.14;
    creelGroup.add(creelBody, creelRim);
    this.rowboatHullGroup.add(creelGroup);

    const stowedShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.028, 2.35, 6),
      new THREE.MeshStandardMaterial({ color: 0x996a3c, roughness: 0.7 })
    );
    stowedShaft.rotation.x = Math.PI / 2 - 0.12;
    stowedShaft.rotation.z = -0.14;
    stowedShaft.position.set(0.38, 0.55, 0.15);
    this.restingRodMesh.add(stowedShaft);
    this.boatGroup.add(this.restingRodMesh);

    const duckGroup = new THREE.Group();
    duckGroup.position.set(0.18, 0.64, 1.18);
    duckGroup.rotation.y = 0.25;
    const duckYellow = new THREE.MeshStandardMaterial({ color: 0xf7d348, roughness: 0.38 });
    const duckBeakMat = new THREE.MeshStandardMaterial({ color: 0xe87b2e, roughness: 0.45 });
    const duckBody = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), duckYellow);
    duckBody.scale.set(0.95, 0.78, 1.2);
    duckGroup.add(duckBody);
    const duckHead = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 12), duckYellow);
    duckHead.position.set(0, 0.075, 0.055);
    duckGroup.add(duckHead);
    const duckBeak = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.055, 8), duckBeakMat);
    duckBeak.rotation.x = Math.PI / 2;
    duckBeak.position.set(0, 0.07, 0.12);
    duckGroup.add(duckBeak);
    this.rowboatHullGroup.add(duckGroup);

    const postMat = new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.6, metalness: 0.4 });
    const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.46, 8), postMat);
    lanternPost.position.set(-0.08, 0.83, 1.48);
    lanternPost.rotation.x = 0.22;
    this.rowboatHullGroup.add(lanternPost);

    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.08, 8), postMat);
    lanternCap.position.set(-0.08, 1.05, 1.62);
    this.rowboatHullGroup.add(lanternCap);

    const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.032, 8), postMat);
    lanternBase.position.set(-0.08, 0.87, 1.62);
    this.rowboatHullGroup.add(lanternBase);

    this.lanternGlassMat = new THREE.MeshBasicMaterial({
      color: 0xc9b89e,
      transparent: true,
      opacity: 0.52
    });
    const lanternBulb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.056, 0.14, 10),
      this.lanternGlassMat
    );
    lanternBulb.position.set(-0.08, 0.955, 1.62);
    this.rowboatHullGroup.add(lanternBulb);

    this.lanternFlameMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.022, 0.058, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd27d })
    );
    this.lanternFlameMesh.position.set(-0.08, 0.94, 1.62);
    this.lanternFlameMesh.visible = false;
    this.rowboatHullGroup.add(this.lanternFlameMesh);

    this.bowHaloSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.createHaloTexture(),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.bowHaloSprite.scale.set(0.92, 0.92, 1);
    this.bowHaloSprite.position.set(-0.08, 0.955, 1.62);
    this.rowboatHullGroup.add(this.bowHaloSprite);

    this.bowLanternLight.position.set(-0.08, 1.02, 1.66);
    this.boatGroup.add(this.bowLanternLight);

    this.buildOutboardMotor();
  }

  private buildOutboardMotor(): void {
    this.outboardMotorGroup.visible = false;
    this.boatGroup.add(this.outboardMotorGroup);

    // 1:1 Materials matching Last Cast close-up screenshots
    const fiberglassMat = new THREE.MeshStandardMaterial({
      color: 0xe8ecef,
      roughness: 0.34,
      metalness: 0.06,
      side: THREE.DoubleSide
    });
    const hullBottomRedMat = new THREE.MeshStandardMaterial({
      color: 0xd45b3b,
      roughness: 0.45,
      metalness: 0.06,
      side: THREE.DoubleSide
    });
    const deckFloorMat = new THREE.MeshStandardMaterial({
      color: 0xd5dde1,
      roughness: 0.62,
      metalness: 0.04
    });
    const floorRibMat = new THREE.MeshStandardMaterial({
      color: 0xc2ccd2,
      roughness: 0.68
    });
    const rubRailMat = new THREE.MeshStandardMaterial({
      color: 0x262e35,
      roughness: 0.56,
      metalness: 0.16
    });
    const teakBenchMat = new THREE.MeshStandardMaterial({
      color: 0xc49562,
      roughness: 0.68,
      metalness: 0.04
    });
    const bracketTealMat = new THREE.MeshStandardMaterial({
      color: 0x27424a,
      roughness: 0.55,
      metalness: 0.35
    });
    const cowlCoralMat = new THREE.MeshStandardMaterial({ color: 0xe36234, roughness: 0.34, metalness: 0.12 });
    const cowlCreamMat = new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.38, metalness: 0.06 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x242a30, roughness: 0.45, metalness: 0.55 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x16191d, roughness: 0.85, metalness: 0.08 });
    const fuelRedMat = new THREE.MeshStandardMaterial({ color: 0xd12c2c, roughness: 0.40, metalness: 0.10 });
    const ropeTanMat = new THREE.MeshStandardMaterial({ color: 0xd1b36b, roughness: 0.88 });
    const oarWoodMat = new THREE.MeshStandardMaterial({ color: 0xc89a64, roughness: 0.65 });
    const rodDarkMat = new THREE.MeshStandardMaterial({ color: 0x2c333a, roughness: 0.45, metalness: 0.35 });

    // =========================================================================
    // 1. SLEEK V-BOW FIBERGLASS HULL (4.15m long, clean curved sides, red bottom stripe)
    // =========================================================================
    const zSteps = 28;
    const length = 4.15;
    const halfBeam = 0.84;
    const hullHeight = 0.54;
    const zOffset = 0.47; // stern at -1.95m, bow tip at +2.20m

    const profileWidth = (t: number): number => {
      if (t < 0.38) {
        return halfBeam * (0.82 + (t / 0.38) * 0.18);
      }
      return halfBeam * Math.pow(Math.cos(((t - 0.38) / 0.62) * (Math.PI * 0.5)), 0.74);
    };

    const sheerLift = (t: number): number => {
      return (t > 0.55 ? Math.pow((t - 0.55) / 0.45, 1.8) * 0.15 : 0) + (t < 0.15 ? 0.02 : 0);
    };

    // Upper white fiberglass hull shell + lower coral-red antifouling bottom shell
    const upperVerts: number[] = [];
    const upperIdx: number[] = [];
    const lowerVerts: number[] = [];
    const lowerIdx: number[] = [];

    for (let i = 0; i <= zSteps; i++) {
      const t = i / zSteps;
      const z = (t - zOffset) * length;
      const w = Math.max(0.02, profileWidth(t));
      const lift = sheerLift(t);
      const bottomY = 0.03 + (t > 0.72 ? (t - 0.72) * 0.28 : 0);
      const topY = hullHeight + lift;
      const waterlineY = bottomY + 0.15;

      // Upper white wall (gunwale -> waterline)
      upperVerts.push(
        -w, topY, z,
        -w * 0.94, (topY + waterlineY) * 0.5, z,
        -w * 0.82, waterlineY, z,
        w * 0.82, waterlineY, z,
        w * 0.94, (topY + waterlineY) * 0.5, z,
        w, topY, z
      );

      // Lower coral-red hull bottom (waterline -> keel)
      lowerVerts.push(
        -w * 0.82, waterlineY, z,
        -w * 0.56, bottomY + 0.04, z,
        0, bottomY, z,
        w * 0.56, bottomY + 0.04, z,
        w * 0.82, waterlineY, z
      );
    }

    for (let i = 0; i < zSteps; i++) {
      // Port upper wall (0->1->2) and Starboard upper wall (3->4->5)
      const uA = i * 6;
      const uB = (i + 1) * 6;
      for (const j of [0, 1, 3, 4]) {
        upperIdx.push(uA + j, uB + j, uA + j + 1);
        upperIdx.push(uA + j + 1, uB + j, uB + j + 1);
      }
      // Bottom red shell (0..4)
      const lA = i * 5;
      const lB = (i + 1) * 5;
      for (let j = 0; j < 4; j++) {
        lowerIdx.push(lA + j, lB + j, lA + j + 1);
        lowerIdx.push(lA + j + 1, lB + j, lB + j + 1);
      }
    }

    const upperGeo = new THREE.BufferGeometry();
    upperGeo.setAttribute('position', new THREE.Float32BufferAttribute(upperVerts, 3));
    upperGeo.setIndex(upperIdx);
    upperGeo.computeVertexNormals();
    const upperHullMesh = new THREE.Mesh(upperGeo, fiberglassMat);
    upperHullMesh.castShadow = true;
    upperHullMesh.receiveShadow = true;
    this.outboardMotorGroup.add(upperHullMesh);

    const lowerGeo = new THREE.BufferGeometry();
    lowerGeo.setAttribute('position', new THREE.Float32BufferAttribute(lowerVerts, 3));
    lowerGeo.setIndex(lowerIdx);
    lowerGeo.computeVertexNormals();
    const lowerHullMesh = new THREE.Mesh(lowerGeo, hullBottomRedMat);
    lowerHullMesh.receiveShadow = true;
    this.outboardMotorGroup.add(lowerHullMesh);

    // Tapered fiberglass stern transom (fits strictly inside stern profile — ZERO sticking out!)
    const sternZ = -zOffset * length;
    const sternHalfW = profileWidth(0);
    const transomShape = new THREE.Shape();
    transomShape.moveTo(-sternHalfW, hullHeight + 0.02);
    transomShape.lineTo(-sternHalfW * 0.82, 0.18);
    transomShape.lineTo(0, 0.04);
    transomShape.lineTo(sternHalfW * 0.82, 0.18);
    transomShape.lineTo(sternHalfW, hullHeight + 0.02);
    transomShape.closePath();
    const transomGeo = new THREE.ExtrudeGeometry(transomShape, { depth: 0.08, bevelEnabled: false });
    const transomMesh = new THREE.Mesh(transomGeo, fiberglassMat);
    transomMesh.position.set(0, 0, sternZ - 0.02);
    transomMesh.castShadow = true;
    this.outboardMotorGroup.add(transomMesh);

    // Subtle red bottom accent on transom lower edge
    const transomRed = new THREE.Mesh(new THREE.BoxGeometry(sternHalfW * 1.56, 0.12, 0.095), hullBottomRedMat);
    transomRed.position.set(0, 0.11, sternZ + 0.01);
    this.outboardMotorGroup.add(transomRed);

    // Cool-gray recessed fiberglass cockpit floor
    const floorShape = new THREE.Shape();
    for (let i = 0; i <= zSteps; i++) {
      const t = i / zSteps;
      const z = (t - zOffset) * (length - 0.22);
      const w = Math.max(0.02, profileWidth(t) * 0.78);
      if (i === 0) floorShape.moveTo(-w, z);
      else floorShape.lineTo(-w, z);
    }
    for (let i = zSteps; i >= 0; i--) {
      const t = i / zSteps;
      const z = (t - zOffset) * (length - 0.22);
      const w = Math.max(0.02, profileWidth(t) * 0.78);
      floorShape.lineTo(w, z);
    }
    const floorGeo = new THREE.ShapeGeometry(floorShape);
    floorGeo.rotateX(Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeo, deckFloorMat);
    floorMesh.position.y = 0.16;
    floorMesh.receiveShadow = true;
    this.outboardMotorGroup.add(floorMesh);

    // Longitudinal cockpit floorboards ribs (fits cleanly inside floor)
    [-0.34, -0.17, 0, 0.17, 0.34].forEach((rx) => {
      const strake = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 2.55), floorRibMat);
      strake.position.set(rx, 0.168, -0.45);
      this.outboardMotorGroup.add(strake);
    });

    // Dark charcoal rubber rub-rail + crisp white inner gunwale rim
    const leftRailPts: THREE.Vector3[] = [];
    const rightRailPts: THREE.Vector3[] = [];
    const leftInnerPts: THREE.Vector3[] = [];
    const rightInnerPts: THREE.Vector3[] = [];
    for (let i = 0; i <= zSteps; i++) {
      const t = i / zSteps;
      const z = (t - zOffset) * length;
      const w = Math.max(0.02, profileWidth(t));
      const y = hullHeight + sheerLift(t);
      leftRailPts.push(new THREE.Vector3(-w - 0.012, y, z));
      rightRailPts.push(new THREE.Vector3(w + 0.012, y, z));
      leftInnerPts.push(new THREE.Vector3(-w * 0.92, y + 0.008, z));
      rightInnerPts.push(new THREE.Vector3(w * 0.92, y + 0.008, z));
    }
    this.outboardMotorGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftRailPts), 32, 0.040, 8, false), rubRailMat),
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightRailPts), 32, 0.040, 8, false), rubRailMat),
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftInnerPts), 32, 0.044, 8, false), fiberglassMat),
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightInnerPts), 32, 0.044, 8, false), fiberglassMat)
    );

    const sternRubRail = new THREE.Mesh(new THREE.BoxGeometry(sternHalfW * 2.04, 0.068, 0.095), rubRailMat);
    sternRubRail.position.set(0, hullHeight + 0.02, sternZ + 0.01);
    this.outboardMotorGroup.add(sternRubRail);

    // =========================================================================
    // 2. RAISED TRIANGULAR WHITE BOW DECK + COILED TAN ROPE + DARK BOW CLEAT
    // =========================================================================
    const bowShape = new THREE.Shape();
    const bowStartIdx = Math.floor(zSteps * 0.72);
    for (let i = bowStartIdx; i <= zSteps; i++) {
      const t = i / zSteps;
      const z = (t - zOffset) * length;
      const w = Math.max(0.01, profileWidth(t) * 0.92);
      if (i === bowStartIdx) bowShape.moveTo(-w, z);
      else bowShape.lineTo(-w, z);
    }
    for (let i = zSteps; i >= bowStartIdx; i--) {
      const t = i / zSteps;
      const z = (t - zOffset) * length;
      const w = Math.max(0.01, profileWidth(t) * 0.92);
      bowShape.lineTo(w, z);
    }
    const bowDeckGeo = new THREE.ExtrudeGeometry(bowShape, { depth: 0.045, bevelEnabled: false });
    bowDeckGeo.rotateX(Math.PI / 2);
    const bowDeckMesh = new THREE.Mesh(bowDeckGeo, fiberglassMat);
    bowDeckMesh.position.y = 0.59;
    bowDeckMesh.receiveShadow = true;
    this.outboardMotorGroup.add(bowDeckMesh);

    // Coiled tan mooring rope on bow deck (exact match to Last Cast images 1 & 2)
    const ropeCoilOuter = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.024, 7, 18), ropeTanMat);
    ropeCoilOuter.rotation.x = Math.PI / 2;
    ropeCoilOuter.position.set(0.0, 0.608, 1.56);
    const ropeCoilMid = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.022, 7, 16), ropeTanMat);
    ropeCoilMid.rotation.x = Math.PI / 2;
    ropeCoilMid.position.set(0.0, 0.616, 1.56);
    const ropeCoilInner = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.019, 6, 14), ropeTanMat);
    ropeCoilInner.rotation.x = Math.PI / 2;
    ropeCoilInner.position.set(0.0, 0.622, 1.56);
    this.outboardMotorGroup.add(ropeCoilOuter, ropeCoilMid, ropeCoilInner);

    // Dark bow cleat near tip (exact match to Last Cast images 1 & 2)
    const cleatBase = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.12), darkMetalMat);
    cleatBase.position.set(-0.04, 0.618, 1.96);
    const cleatBar = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.022, 0.20), darkMetalMat);
    cleatBar.position.set(-0.04, 0.642, 1.96);
    this.outboardMotorGroup.add(cleatBase, cleatBar);

    // =========================================================================
    // 3. THREE WARM-WOOD TRANSVERSE BENCHES WITH TEAL BRACKETS (EXACTLY LIKE LAST CAST!)
    //    - Front narrow bench right behind bow deck (z = +0.96)
    //    - Middle bench (z = +0.20)
    //    - REAR DRIVER BENCH (z = -1.06, y = 0.42) — where the player sits & steers the motor!
    // =========================================================================
    const addMotorboatBench = (zPos: number, yPos: number, depth: number) => {
      const t = THREE.MathUtils.clamp(zPos / length + zOffset, 0.02, 0.96);
      const innerSpan = profileWidth(t) * 1.76; // Strictly inside hull — zero poking out!
      const plank = new THREE.Mesh(new THREE.BoxGeometry(innerSpan, 0.064, depth), teakBenchMat);
      plank.position.set(0, yPos, zPos);
      plank.castShadow = true;
      plank.receiveShadow = true;
      this.outboardMotorGroup.add(plank);

      // Dark-teal end mounting brackets visible on top of each bench end (images 1 & 2!)
      [-innerSpan * 0.45, innerSpan * 0.45].forEach((bx) => {
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.074, 0.09), bracketTealMat);
        bracket.position.set(bx, yPos + 0.004, zPos);
        this.outboardMotorGroup.add(bracket);
      });
    };

    addMotorboatBench(0.96, 0.48, 0.22);   // Front bow-edge wooden thwart
    addMotorboatBench(0.20, 0.43, 0.34);   // Middle wooden bench
    addMotorboatBench(-1.06, 0.42, 0.36);  // Rear DRIVER bench (player sits right here!)

    // =========================================================================
    // 4. EXACT LAST CAST COCKPIT PROPS:
    //    - WHITE COOLER WITH CORAL-ORANGE LID (port/left floor between mid & rear bench!)
    //    - RED FUEL CAN WITH WHITE CAP (starboard/right stern floor behind rear bench!)
    //    - STOWED FISHING ROD + SPARE WOODEN OAR neatly along starboard/right gunwale!
    // =========================================================================
    const cooler = new THREE.Group();
    cooler.position.set(-0.36, 0.31, -0.44);
    const coolerBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.50), fiberglassMat);
    coolerBody.castShadow = true;
    const coolerLid = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.065, 0.53), cowlCoralMat);
    coolerLid.position.y = 0.168;
    coolerLid.castShadow = true;
    const coolerHandleSlot = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.16), darkMetalMat);
    coolerHandleSlot.position.set(0, 0.204, 0);
    cooler.add(coolerBody, coolerLid, coolerHandleSlot);
    this.outboardMotorGroup.add(cooler);

    // Red Marine Fuel Tank with white cap on starboard stern floor (behind rear driver bench)
    const fuelCan = new THREE.Group();
    fuelCan.position.set(0.32, 0.28, -1.52);
    const fuelBody = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.24, 0.34), fuelRedMat);
    fuelBody.castShadow = true;
    const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.036, 12), cowlCreamMat);
    fuelCap.position.set(0, 0.132, 0.05);
    const fuelHandle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.14), fuelRedMat);
    fuelHandle.position.set(0, 0.132, -0.07);
    fuelCan.add(fuelBody, fuelCap, fuelHandle);
    this.outboardMotorGroup.add(fuelCan);

    // Spare wooden paddle resting neatly along the starboard (right) gunwale (images 1 & 2!)
    const spareOarGroup = new THREE.Group();
    spareOarGroup.position.set(0.56, 0.54, 0.18);
    spareOarGroup.rotation.y = -0.09;
    const spareShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 2.35, 8), oarWoodMat);
    spareShaft.rotation.x = Math.PI / 2;
    const spareBlade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.52), oarWoodMat);
    spareBlade.position.set(0, 0, 1.24);
    spareOarGroup.add(spareShaft, spareBlade);
    this.outboardMotorGroup.add(spareOarGroup);

    // Stowed sleek black fishing rod along the starboard side (zero overlap with driver!)
    const stowedMotorRod = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.020, 2.65, 6), rodDarkMat);
    stowedMotorRod.rotation.x = Math.PI / 2;
    stowedMotorRod.position.set(0.38, 0.50, 0.42);
    this.outboardMotorGroup.add(stowedMotorRod);

    // =========================================================================
    // 5. ICONIC CORAL-ORANGE & CREAM-TOP OUTBOARD MOTOR + TILLER HANDLE IN DRIVER'S HAND!
    //    (Lowered so the propeller & gearcase sit cleanly submerged in the water!)
    // =========================================================================
    const clampBracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.14), darkMetalMat);
    clampBracket.position.set(0, 0.46, sternZ - 0.02);
    clampBracket.castShadow = true;
    this.outboardMotorGroup.add(clampBracket);

    this.outboardPivot.position.set(0, 0.42, sternZ - 0.10);
    this.outboardMotorGroup.add(this.outboardPivot);

    // Bold Coral-Orange engine cowling body
    const cowlBody = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.30, 0.46), cowlCoralMat);
    cowlBody.position.set(0, 0.28, -0.09);
    cowlBody.castShadow = true;
    this.outboardPivot.add(cowlBody);

    // Bright cream/white top cap framed cleanly by the coral-orange sides (EXACT Last Cast look!)
    const cowlTopCap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.06, 0.38), cowlCreamMat);
    cowlTopCap.position.set(0, 0.45, -0.09);
    cowlTopCap.castShadow = true;
    this.outboardPivot.add(cowlTopCap);

    // Two small angled side tilt/carry handles at rear corners (visible in image 2!)
    [-0.18, 0.18].forEach((sx) => {
      const sideHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 6), oarWoodMat);
      sideHandle.rotation.z = sx < 0 ? 1.15 : -1.15;
      sideHandle.rotation.y = sx < 0 ? 0.35 : -0.35;
      sideHandle.position.set(sx * 1.18, 0.35, -0.14);
      this.outboardPivot.add(sideHandle);
    });

    // Mid-section leg, anti-cavitation plate, lower gearcase & skeg (submerged cleanly into water!)
    const legShaft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.64, 0.16), darkMetalMat);
    legShaft.position.set(0, -0.20, -0.07);
    legShaft.castShadow = true;
    this.outboardPivot.add(legShaft);

    const cavPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.026, 0.26), darkMetalMat);
    cavPlate.position.set(0, -0.42, -0.09);
    this.outboardPivot.add(cavPlate);

    const torpedo = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.28, 10), darkMetalMat);
    torpedo.rotation.x = Math.PI / 2;
    torpedo.position.set(0, -0.52, -0.08);
    this.outboardPivot.add(torpedo);

    const skeg = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.15, 0.14), darkMetalMat);
    skeg.position.set(0, -0.62, -0.07);
    this.outboardPivot.add(skeg);

    // Spinning 3-blade propeller (submerged cleanly below waterline!)
    this.propellerGroup.position.set(0, -0.52, -0.23);
    const propHub = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.09, 10), darkMetalMat);
    propHub.rotation.x = Math.PI / 2;
    this.propellerGroup.add(propHub);
    for (let b = 0; b < 3; b++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (b / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.14, 0.014), cowlCreamMat);
      blade.position.y = 0.085;
      blade.rotation.y = 0.42;
      bladeWrap.add(blade);
      this.propellerGroup.add(bladeWrap);
    }
    this.outboardPivot.add(this.propellerGroup);

    // Black tiller steering handle reaching forward from the outboard directly into the DRIVER'S LEFT HAND!
    const tillerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.023, 0.68, 8), darkMetalMat);
    tillerArm.rotation.x = Math.PI / 2 - 0.18;
    tillerArm.rotation.z = 0.22;
    tillerArm.position.set(-0.14, 0.30, 0.36);
    this.outboardPivot.add(tillerArm);

    const tillerGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 8), rubberMat);
    tillerGrip.rotation.x = Math.PI / 2 - 0.18;
    tillerGrip.rotation.z = 0.22;
    tillerGrip.position.set(-0.22, 0.36, 0.68);
    this.outboardPivot.add(tillerGrip);

    // Exact hand IK anchor on the black tiller throttle grip (moves WITH the swiveling outboard!)
    this.tillerGripNode.position.set(-0.23, 0.37, 0.72);
    this.outboardPivot.add(this.tillerGripNode);

    // =========================================================================
    // 6. VIVID FROTHY WHITE PROP-WASH PLUME & BOW-WAVE FOAM STREAKS
    // =========================================================================
    const washGeo = new THREE.ConeGeometry(0.42, 1.85, 14, 1, true);
    washGeo.rotateX(-Math.PI / 2);
    washGeo.scale(1.0, 0.06, 1.0);
    const washMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.propWashMesh = new THREE.Mesh(washGeo, washMat);
    this.propWashMesh.position.set(0, 0.05, sternZ - 1.02);
    this.outboardMotorGroup.add(this.propWashMesh);

    const sideWakeGeo = new THREE.PlaneGeometry(0.24, 3.1);
    sideWakeGeo.rotateX(-Math.PI / 2);
    const sideWakeMat = new THREE.MeshBasicMaterial({
      color: 0xf4fbff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    this.sideWakeLeft = new THREE.Mesh(sideWakeGeo, sideWakeMat);
    this.sideWakeLeft.position.set(-0.90, 0.045, -0.32);
    this.sideWakeLeft.rotation.y = 0.14;
    this.sideWakeRight = new THREE.Mesh(sideWakeGeo, sideWakeMat.clone());
    this.sideWakeRight.position.set(0.90, 0.045, -0.32);
    this.sideWakeRight.rotation.y = -0.14;
    this.outboardMotorGroup.add(this.sideWakeLeft, this.sideWakeRight);

    // Driver's right hand resting naturally forward on the bench/knee at the rear driver seat (z = -1.06)
    this.motorGripRightNode.position.set(0.26, 0.56, -0.82);
    // Front/middle passenger bench hand rests (z = +0.20) for motorboat
    this.motorPassengerLeftNode.position.set(-0.24, 0.56, 0.44);
    this.motorPassengerRightNode.position.set(0.24, 0.56, 0.44);
    this.outboardMotorGroup.add(this.motorGripRightNode, this.motorPassengerLeftNode, this.motorPassengerRightNode);

    // Rear stern passenger bench hand rests (z = -1.25) for wooden rowboat
    this.rowPassengerLeftNode.position.set(-0.24, 0.56, -0.98);
    this.rowPassengerRightNode.position.set(0.24, 0.56, -0.98);
    this.boatGroup.add(this.rowPassengerLeftNode, this.rowPassengerRightNode);
  }

  private buildOars(): void {
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xc2834b, roughness: 0.72 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x8f5b34, roughness: 0.8 });

    const buildSingleOar = (side: -1 | 1, pivot: THREE.Group, gripNode: THREE.Object3D) => {
      pivot.position.set(side * 0.84, 0.62, 0.08);
      this.boatGroup.add(pivot);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.85, 10), shaftMat);
      shaft.rotation.z = side * (Math.PI / 2);
      shaft.position.x = side * 0.82;
      shaft.castShadow = true;
      pivot.add(shaft);

      const handleGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.030, 0.28, 8), gripMat);
      handleGrip.rotation.z = side * (Math.PI / 2);
      handleGrip.position.x = -side * 0.55;
      pivot.add(handleGrip);

      gripNode.position.set(-side * 0.55, 0, 0);
      pivot.add(gripNode);

      const bladeWood = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.032, 0.17), shaftMat);
      bladeWood.position.x = side * 2.15;
      bladeWood.castShadow = true;
      pivot.add(bladeWood);

      const whiteBand = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.035, 0.175),
        new THREE.MeshStandardMaterial({ color: 0xf6f2e6, roughness: 0.55 })
      );
      whiteBand.position.x = side * 2.27;
      pivot.add(whiteBand);

      const redTip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.037, 0.18), this.oarTipMat);
      redTip.position.x = side * 2.42;
      pivot.add(redTip);
    };

    buildSingleOar(-1, this.leftOarPivot, this.leftGripNode);
    buildSingleOar(1, this.rightOarPivot, this.rightGripNode);
  }

  private buildAngler(): void {
    this.anglerRig = createDetailedAnglerRig(this.ribbonMat);
    this.anglerPivot = this.anglerRig.chestGroup;
    this.boatGroup.add(this.anglerRig.root);
    this.anglerRig.root.visible = false;

    this.messengerPlayer.load().then(() => {
      if (this.locomotionMode === 'boating') {
        this.boatGroup.add(this.messengerPlayer.root);
      } else {
        this.onFootGroup.add(this.messengerPlayer.root);
      }
    });
  }

  public setWardrobe(selection: WardrobeSelection): void {
    this.anglerRig.setWardrobe(selection);
    this.messengerPlayer.setWardrobe(selection);
  }

  private solveArmIK(
    shoulder: THREE.Group,
    forearm: THREE.Group,
    targetInChestSpace: THREE.Vector3,
    elbowOutSide: number,
    elbowHintDir?: THREE.Vector3
  ): void {
    const L1 = this.anglerRig.upperArmLen;
    const L2 = this.anglerRig.forearmLen + 0.014; // Palm/finger grip center offset
    const delta = targetInChestSpace.clone().sub(shoulder.position);
    const dist = THREE.MathUtils.clamp(delta.length(), 0.12, L1 + L2 - 0.004);

    // CRITICAL: In `Matrix4.lookAt(target, shoulder, up)`, `shoulder.rotateX(+shoulderBend)`
    // displaces the elbow in the `-up` direction! Passing `up = -elbowDir` guarantees the elbow
    // ALWAYS bends naturally downward & backward (`+elbowDir`), NEVER sideways or into the torso!
    const desiredElbowDir =
      elbowHintDir ?? new THREE.Vector3(elbowOutSide * 0.42, -0.84, -0.34);
    const poleUp = desiredElbowDir.clone().negate().normalize();

    const m = new THREE.Matrix4().lookAt(targetInChestSpace, shoulder.position, poleUp);
    shoulder.quaternion.setFromRotationMatrix(m);

    const cosShoulder = THREE.MathUtils.clamp(
      (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist),
      -1,
      1
    );
    const cosElbow = THREE.MathUtils.clamp(
      (L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2),
      -1,
      1
    );
    const shoulderBend = Math.acos(cosShoulder);
    const elbowBend = Math.PI - Math.acos(cosElbow);

    shoulder.rotateX(shoulderBend);
    forearm.rotation.set(-elbowBend, 0, 0);
  }

  private buildLures(): void {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xe35836, roughness: 0.36 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf7f0de, roughness: 0.42 });
    const topHalf = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      redMat
    );
    const botHalf = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      creamMat
    );
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: 0x5c3c24 })
    );
    stem.position.y = 0.09;
    this.corkMesh.add(topHalf, botHalf, stem);
    this.bobberGroup.add(this.corkMesh);

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xf2c868,
      roughness: 0.2,
      metalness: 0.8
    });
    const spoon = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), brassMat);
    spoon.scale.set(0.65, 1.15, 0.3);
    const bead = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.3 })
    );
    bead.position.y = 0.17;
    this.spinnerMesh.add(spoon, bead);
    this.spinnerMesh.visible = false;
    this.bobberGroup.add(this.spinnerMesh);

    const glowFlyMat = new THREE.MeshBasicMaterial({ color: 0xffec9e });
    const wingMat = new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });
    const flyCore = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), glowFlyMat);
    const w1 = new THREE.Mesh(new THREE.CircleGeometry(0.13, 10), wingMat);
    w1.position.set(-0.08, 0.11, 0);
    w1.rotation.y = 0.5;
    const w2 = new THREE.Mesh(new THREE.CircleGeometry(0.13, 10), wingMat);
    w2.position.set(0.08, 0.11, 0);
    w2.rotation.y = -0.5;
    this.lanternFlyMesh.add(flyCore, w1, w2);
    this.lanternFlyMesh.visible = false;
    this.bobberGroup.add(this.lanternFlyMesh);

    this.flyLight.position.set(0, 0.35, 0);
    this.bobberGroup.add(this.flyLight);
  }

  private buildWorldGauge(): {
    biteRing: THREE.Mesh;
    chevrons: THREE.Group;
    arcMesh: THREE.Mesh;
    churnFoam: THREE.Mesh;
  } {
    const churnGeo = new THREE.CircleGeometry(2.5, 48);
    churnGeo.rotateX(-Math.PI / 2);
    const churnMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.churnUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uIntensity;
        void main() {
          vec2 c = (vUv - 0.5) * 2.0;
          float r = length(c);
          float a = atan(c.y, c.x);
          float w = 0.05 * sin(a * 3.0 + uTime * 4.0) + 0.03 * cos(a * 7.0 - uTime * 5.0);
          float mist = smoothstep(0.92, 0.12, r + w) * (0.45 + 0.35 * sin(r * 10.0 - uTime * 5.0));
          float outerArc = exp(-pow((r - 0.82 - w) * 8.0, 2.0)) * (0.5 + 0.5 * sin(a * 4.0 - uTime * 3.5));
          float alpha = (mist * 0.48 + outerArc * 0.65) * uIntensity * smoothstep(1.0, 0.82, r);
          gl_FragColor = vec4(0.96, 0.99, 1.0, clamp(alpha, 0.0, 0.78));
        }
      `
    });
    const churnFoam = new THREE.Mesh(churnGeo, churnMat);
    churnFoam.position.y = 0.018;
    churnFoam.renderOrder = 8;
    this.gaugeGroup.add(churnFoam);

    const biteRing = new THREE.Mesh(
      new THREE.RingGeometry(1.02, 1.12, 56),
      new THREE.MeshBasicMaterial({
        color: 0xd8f8ff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    biteRing.rotation.x = -Math.PI / 2;
    biteRing.position.y = 0.025;
    biteRing.renderOrder = 9;
    this.gaugeGroup.add(biteRing);

    const chevrons = new THREE.Group();
    const chevMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pts = [
        new THREE.Vector3(-0.1, 0.03, -0.06),
        new THREE.Vector3(0.0, 0.03, 0.06),
        new THREE.Vector3(0.1, 0.03, -0.06)
      ];
      const cg = new THREE.BufferGeometry().setFromPoints(pts);
      const cl = new THREE.Line(cg, chevMat);
      cl.position.set(Math.sin(a) * 1.34, 0, Math.cos(a) * 1.34);
      cl.rotation.y = a;
      chevrons.add(cl);
    }
    this.gaugeGroup.add(chevrons);

    const trackRing = new THREE.Mesh(
      new THREE.RingGeometry(1.04, 1.11, 56),
      new THREE.MeshBasicMaterial({
        color: 0xdcf6ff,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    trackRing.rotation.x = -Math.PI / 2;
    trackRing.position.y = 0.024;
    trackRing.renderOrder = 9;
    this.gaugeGroup.add(trackRing);

    const arcMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.02, 1.14, 64, 1, 0, 0.01),
      this.progressArcMat
    );
    arcMesh.rotation.x = -Math.PI / 2;
    arcMesh.position.y = 0.035;
    arcMesh.renderOrder = 10;
    this.gaugeGroup.add(arcMesh);

    return { biteRing, chevrons, arcMesh, churnFoam };
  }

  public setHullOnlyHidden(hidden: boolean): void {
    this.hullOnlyHidden = hidden;
    this.rowboatHullGroup.visible = !hidden && !this.isMotorboat;
    this.outboardMotorGroup.visible = !hidden && this.isMotorboat;
    this.leftOarPivot.visible = !hidden && !this.isMotorboat;
    this.rightOarPivot.visible = !hidden && !this.isMotorboat;
    this.oarLocksGroup.visible = !hidden && !this.isMotorboat;
  }

  public setBoatSeat(seat: 'driver' | 'passenger'): void {
    this.boatSeat = seat;
    if (this.isMotorboat) {
      this.messengerPlayer.boatSeatZOffset = seat === 'passenger' ? 0.28 : -0.98;
    } else {
      // Wooden rowboat: driver rows at center bench (0), passenger sits on rear stern bench (-1.16)!
      this.messengerPlayer.boatSeatZOffset = seat === 'passenger' ? -1.16 : 0;
    }
  }

  public setColorway(id: SkiffColorwayId): void {
    const cw = SKIFF_COLORWAYS.find((c) => c.id === id) ?? SKIFF_COLORWAYS[0];
    this.hullMats.forEach((m) => m.color.setHex(cw.hullColor));
    this.trimMats.forEach((m) => m.color.setHex(cw.trimColor));
    this.interiorMats.forEach((m) => m.color.setHex(cw.interiorColor));
    this.ribbonMat.color.setHex(cw.ribbonColor);
    this.oarTipMat.color.setHex(cw.oarTipColor);

    this.isMotorboat = id === 'outboard-motorboat';
    this.setHullOnlyHidden(this.hullOnlyHidden);
    this.setBoatSeat(this.boatSeat);
  }

  public setLure(id: LureId): void {
    this.corkMesh.visible = id === 'cork-bobber';
    this.spinnerMesh.visible = id === 'willow-spinner';
    this.lanternFlyMesh.visible = id === 'lantern-fly';
    this.flyLight.intensity = id === 'lantern-fly' ? 1.65 : 0;
  }

  public configureCatchFishAppearance(species: SpeciesDef | null): void {
    if (!species) {
      this.catchFishWorld.visible = false;
      this.activeCatchRig = null;
      return;
    }

    for (const [id, r] of this.catchFishRigs) {
      r.root.visible = id === species.id;
    }

    let rig = this.catchFishRigs.get(species.id);
    if (!rig) {
      rig = createDetailedFishRig(species);
      // Orient +Z snout along +X across the angler's hands!
      rig.root.rotation.y = Math.PI / 2;
      this.catchFishWorld.add(rig.root);
      this.catchFishRigs.set(species.id, rig);
    }
    rig.root.visible = true;
    this.activeCatchRig = rig;

    const s = 0.56 + ((species.minCm + species.maxCm) * 0.5) / 210;
    this.catchFishWorld.scale.setScalar(s);
    this.catchFishWorld.visible = true;
  }

  private shortestAngleDiff(from: number, to: number): number {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  public getChestHoldWorldPos(): THREE.Vector3 {
    return this.anglerPivot.localToWorld(new THREE.Vector3(0, 0.28, 0.44));
  }

  public getBowLanternWorldPos(): THREE.Vector3 {
    this.bowLanternLight.getWorldPosition(this.bowLanternWorldPos);
    return this.bowLanternWorldPos;
  }

  public getSternWorldPos(): THREE.Vector3 {
    return this.boatGroup.localToWorld(new THREE.Vector3(0, 0.04, this.isMotorboat ? -2.22 : -1.75));
  }

  public setFirstPersonHidden(hidden: boolean): void {
    this.messengerPlayer.setFirstPersonHeadHidden(hidden);
  }

  public getFirstPersonEyeWorldPos(): THREE.Vector3 {
    const headPivot = this.messengerPlayer.getHeadPivotWorldPos();
    if (headPivot) {
      if (this.locomotionMode === 'boating') {
        this.boatGroup.updateMatrixWorld(true);
        const boatQuat = this.boatGroup.getWorldQuaternion(new THREE.Quaternion());
        const boatUp = new THREE.Vector3(0, 1, 0).applyQuaternion(boatQuat);
        const charQuat = this.messengerPlayer.root.getWorldQuaternion(new THREE.Quaternion());
        const charFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(charQuat);
        return headPivot.clone().addScaledVector(boatUp, 0.11).addScaledVector(charFwd, 0.155);
      }
      const fwdX = Math.sin(this.playerYaw);
      const fwdZ = Math.cos(this.playerYaw);
      const eyeUp = this.locomotionMode === 'swimming' ? 0.10 : 0.11;
      const eyeFwd = this.locomotionMode === 'swimming' ? 0.16 : 0.155;
      return new THREE.Vector3(
        headPivot.x + fwdX * eyeFwd,
        headPivot.y + eyeUp,
        headPivot.z + fwdZ * eyeFwd
      );
    }

    if (this.locomotionMode === 'boating') {
      this.boatGroup.updateMatrixWorld(true);
      const localEye = this.isMotorboat
        ? this.boatSeat === 'passenger'
          ? new THREE.Vector3(0, 1.44, 0.72)
          : new THREE.Vector3(0, 1.48, -0.78)
        : this.boatSeat === 'passenger'
          ? new THREE.Vector3(0, 1.42, -0.82)
          : new THREE.Vector3(0, 1.44, 0.14);
      return this.boatGroup.localToWorld(localEye);
    }
    const baseEyeY =
      this.locomotionMode === 'swimming'
        ? 0.58
        : THREE.MathUtils.lerp(1.50, 1.08, this.sitBlend);
    const walkBob =
      this.locomotionMode === 'onFoot' && this.locoSpeed > 0.1
        ? Math.sin(this.locoPhase * 2) * 0.024 * Math.min(1, this.locoSpeed)
        : 0;
    return new THREE.Vector3(
      this.playerWorldPos.x + Math.sin(this.playerYaw) * 0.14,
      this.playerWorldPos.y + baseEyeY + walkBob,
      this.playerWorldPos.z + Math.cos(this.playerYaw) * 0.14
    );
  }

  public getOarBladeWorldPos(side: 'left' | 'right'): THREE.Vector3 {
    const pivot = side === 'left' ? this.leftOarPivot : this.rightOarPivot;
    const localTip = new THREE.Vector3(side === 'left' ? -2.38 : 2.38, 0, 0);
    return pivot.localToWorld(localTip);
  }

  public updateVisuals(
    dt: number,
    elapsed: number,
    lanternStrength: number,
    fishingState: FishingPhase,
    bobberWorldPos: THREE.Vector3,
    reelProgress: number,
    rodBend: number,
    leapWorldPos?: THREE.Vector3,
    leapProgress = 0
  ): void {
    this.churnUniforms.uTime.value = elapsed;

    // 1. Physical Spring-Damper Hull Buoyancy, Heave, Pitch & Roll!
    // Every oar heave, fish yank, and catch landing rocks the wooden skiff with real mass!
    const kHeave = 28.0;
    const dHeave = 5.4;
    this.hullHeaveVel += (-kHeave * this.hullHeaveY - dHeave * this.hullHeaveVel) * dt;
    this.hullHeaveY += this.hullHeaveVel * dt;

    const kRot = 24.0;
    const dRot = 4.8;
    this.surgePitchVel += (-kRot * this.surgePitch - dRot * this.surgePitchVel) * dt;
    this.surgePitch += this.surgePitchVel * dt;

    this.turnRollVel += (-kRot * this.turnRoll - dRot * this.turnRollVel) * dt;
    this.turnRoll += this.turnRollVel * dt;

    if (!this.externalBoatTransformLocked) {
      if (this.isMotorboat) {
        // Realistic outboard speedboat hydrodynamics (in local YXZ boat frame!):
        // - Parked/idle: subtle stern-heavy trim (-0.025 rad) + gentle calm swell
        // - Running forward: unmistakable BOW-UP planing & STERN-DOWN squat into the water (up to ~13.5 deg!)
        //   + crisp wave-chopping bounce & deep carving bank roll across ALL 360-degree headings!
        const spd = THREE.MathUtils.clamp(this.motorSpeedNorm, 0, 1);
        const runFactor = Math.max(spd, this.motorThrottle * 0.88);
        const fwdRun = this.motorReverse ? 0 : runFactor;
        const fwdThrottle = this.motorReverse ? 0 : this.motorThrottle;

        const targetPlanePitch = this.motorReverse
          ? 0.03 * runFactor
          : -0.025 - 0.145 * fwdRun - 0.065 * fwdThrottle;
        this.motorPlanePitch += (targetPlanePitch - this.motorPlanePitch) * Math.min(1, dt * 4.8);

        const targetBankRoll = -this.motorSteer * (0.09 + runFactor * 0.20);
        this.motorBankRoll += (targetBankRoll - this.motorBankRoll) * Math.min(1, dt * 5.2);

        // Calm idle swell vs energetic running wave chop (keeps bow proudly lifted above waves!)
        const idleHeave = Math.sin(elapsed * 2.05) * 0.020 + Math.cos(elapsed * 1.32) * 0.010;
        const chopHeave = (Math.sin(elapsed * 7.2) * 0.055 + Math.cos(elapsed * 4.5) * 0.028) * runFactor;

        const idlePitch = Math.cos(elapsed * 1.72) * 0.018 + Math.sin(elapsed * 1.15) * 0.009;
        const chopPitch = (Math.sin(elapsed * 6.8 + 0.5) * 0.042 + Math.cos(elapsed * 4.2) * 0.020) * runFactor;

        const idleRoll = Math.sin(elapsed * 1.55) * 0.024 + Math.cos(elapsed * 1.05) * 0.012;
        const chopRoll = (Math.sin(elapsed * 5.6 + 1.1) * 0.062 + Math.cos(elapsed * 3.7) * 0.028) * runFactor;

        // Midship pivot stays just slightly above waterline while negative pitch lifts bow (+2.2m) high
        // and squats stern (-1.95m) low into the water without flooding the transom!
        this.boatGroup.position.y = 0.045 + idleHeave + chopHeave + fwdRun * 0.022 + this.hullHeaveY;
        this.boatGroup.rotation.z = idleRoll + chopRoll + this.motorBankRoll + this.turnRoll;
        this.boatGroup.rotation.x = idlePitch + chopPitch + this.motorPlanePitch + this.surgePitch;
      } else {
        this.boatGroup.position.y = 0.03 + Math.sin(elapsed * 1.9) * 0.02 + this.hullHeaveY;
        this.boatGroup.rotation.z = Math.sin(elapsed * 1.35) * 0.018 + this.turnRoll;
        this.boatGroup.rotation.x = Math.cos(elapsed * 1.55) * 0.014 + this.surgePitch;
      }
    }

    const wickFlicker = 0.92 + Math.sin(elapsed * 9.5) * 0.05 + Math.cos(elapsed * 15.2) * 0.03;
    this.bowLanternLight.intensity = lanternStrength * 0.78 * wickFlicker;
    const isLit = lanternStrength > 0.04;
    if (this.lanternFlameMesh) {
      this.lanternFlameMesh.visible = isLit;
      this.lanternFlameMesh.scale.y = wickFlicker;
    }
    if (this.lanternGlassMat) {
      this.lanternGlassMat.color.setHex(isLit ? 0xe8ab5a : 0xc9b89e);
      this.lanternGlassMat.opacity = isLit ? 0.76 : 0.45;
    }
    if (this.bowHaloSprite) {
      (this.bowHaloSprite.material as THREE.SpriteMaterial).opacity =
        Math.min(0.24, lanternStrength * 0.22) * wickFlicker;
    }

    // Rod tip spring oscillation (whips & recoils realistically after casting & biting!)
    const bendVel = (rodBend - this.prevRodBend) / Math.max(dt, 0.001);
    this.prevRodBend = rodBend;
    this.rodTipOscVel += (-55.0 * this.rodTipOscillation - 5.8 * this.rodTipOscVel - bendVel * 0.35) * dt;
    this.rodTipOscillation += this.rodTipOscVel * dt;

    // 2. Oar Kinematics & Gunwale Tuck
    const isOffBoat = this.locomotionMode !== 'boating';
    const shouldTuck = fishingState !== 'idle' || isOffBoat;
    const targetTuck = shouldTuck ? 1.0 : 0.0;
    this.tuckBlend += (targetTuck - this.tuckBlend) * Math.min(1, dt * 8.5);
    this.restingRodMesh.visible = fishingState === 'idle' && !isOffBoat && !this.isMotorboat;

    // Asymmetric Biomechanical Oar Stroke:
    // strokeSin > 0 = forward reach (blades high out of water), strokeSin < 0 = aft pull finish
    // strokeCos < 0 = underwater power heave!
    const strokeSin = Math.sin(this.oarPhase);
    const strokeCos = Math.cos(this.oarPhase);
    // Sharpen catch bite & finish release so oars visibly dig deep into water during pull!
    const bladeDig = strokeCos < 0 ? -Math.pow(-strokeCos, 0.72) : Math.pow(strokeCos, 0.85);

    // Realistic Rowing Stroke Amplitudes:
    // Baseline 0.265 rad dips blades right onto the water surface at rest (y ~ 0.02m);
    // during power drive (bladeDig < 0) blades plunge 0.22m deep underwater, lifting cleanly on recovery!
    const rowSweepL = strokeSin * 0.38 * this.oarActivity * this.leftOarEffort;
    const rowSweepR = -strokeSin * 0.38 * this.oarActivity * this.rightOarEffort;
    const rowDipL = 0.265 - bladeDig * 0.11 * this.oarActivity * this.leftOarEffort;
    const rowDipR = -0.265 + bladeDig * 0.11 * this.oarActivity * this.rightOarEffort;

    const tuckSweepL = -1.32;
    const tuckSweepR = 1.32;
    const tuckDipL = 0.05;
    const tuckDipR = -0.05;

    this.leftOarPivot.rotation.y = THREE.MathUtils.lerp(rowSweepL, tuckSweepL, this.tuckBlend);
    this.leftOarPivot.rotation.z = THREE.MathUtils.lerp(rowDipL, tuckDipL, this.tuckBlend);
    this.rightOarPivot.rotation.y = THREE.MathUtils.lerp(rowSweepR, tuckSweepR, this.tuckBlend);
    this.rightOarPivot.rotation.z = THREE.MathUtils.lerp(rowDipR, tuckDipR, this.tuckBlend);

    // 2b. Outboard Motorboat Kinematics (spinning propeller, swiveling outboard, prop-wash foam!)
    if (this.isMotorboat) {
      const motorActive = !isOffBoat;
      const effThrottle = motorActive ? this.motorThrottle : 0;
      const propSpeed = motorActive ? 7.0 + effThrottle * 44.0 : 0;
      this.propellerGroup.rotation.z += dt * propSpeed;

      const targetOutboardYaw = motorActive ? THREE.MathUtils.clamp(-this.motorSteer * 0.44, -0.46, 0.46) : 0;
      this.outboardPivot.rotation.y += (targetOutboardYaw - this.outboardPivot.rotation.y) * Math.min(1, dt * 10);
      this.outboardPivot.position.y =
        0.42 + (motorActive ? Math.sin(elapsed * 52.0) * (0.0018 + effThrottle * 0.0032) : 0);

      const washMat = this.propWashMesh.material as THREE.MeshBasicMaterial;
      const sideWakeLMat = this.sideWakeLeft.material as THREE.MeshBasicMaterial;
      const sideWakeRMat = this.sideWakeRight.material as THREE.MeshBasicMaterial;
      const showWash = motorActive && effThrottle > 0.05;
      this.propWashMesh.visible = showWash;
      this.sideWakeLeft.visible = showWash;
      this.sideWakeRight.visible = showWash;
      if (showWash) {
        const pulse = 0.88 + Math.sin(elapsed * 24.0) * 0.12;
        this.propWashMesh.scale.set(0.82 + effThrottle * 0.60, 1.0, (0.65 + effThrottle * 1.15) * pulse);
        washMat.opacity = Math.min(0.82, effThrottle * 0.78 * pulse);
        const sideAlpha = Math.min(0.55, effThrottle * 0.52 * (0.9 + Math.cos(elapsed * 18.0) * 0.1));
        sideWakeLMat.opacity = sideAlpha;
        sideWakeRMat.opacity = sideAlpha;
      } else {
        washMat.opacity = 0;
        sideWakeLMat.opacity = 0;
        sideWakeRMat.opacity = 0;
      }
    }

    this.boatGroup.updateMatrixWorld(true);

    // Natural Human Eye Blinks & Facial Expressions!
    const rig = this.anglerRig;
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkProgress += dt * 11.0;
      if (this.blinkProgress >= Math.PI) {
        this.blinkProgress = 0;
        this.blinkTimer = 2.6 + Math.random() * 2.8;
      }
    }
    const isCelebrating = fishingState === 'caught';
    const isAlertBite = fishingState === 'bite';
    const blinkAmt = this.blinkProgress > 0 ? Math.sin(this.blinkProgress) : 0;
    const happySquint = isCelebrating ? 0.35 : 0;
    const closeAmt = Math.max(blinkAmt, happySquint);
    const showLid = closeAmt > 0.05;
    rig.leftEyelid.visible = showLid;
    rig.rightEyelid.visible = showLid;
    if (showLid) {
      const lidRot = THREE.MathUtils.lerp(-1.18, 0.08, closeAmt);
      rig.leftEyelid.rotation.x = lidRot;
      rig.rightEyelid.rotation.x = lidRot;
    }

    rig.leftBrow.position.y = isAlertBite ? 0.042 : isCelebrating ? 0.040 : 0.036;
    rig.rightBrow.position.y = rig.leftBrow.position.y;
    rig.leftBrow.rotation.z = fishingState === 'reeling' ? -0.12 : 0;
    rig.rightBrow.rotation.z = fishingState === 'reeling' ? 0.12 : 0;
    rig.smileOpenMesh.visible = isCelebrating;
    rig.mouthGroup.scale.set(isCelebrating ? 1.18 : 1.0, isCelebrating ? 1.25 : 1.0, 1.0);

    if (this.locomotionMode !== 'boating') {
      this.updateOnFootAndSwimVisuals(
        dt,
        elapsed,
        fishingState,
        bobberWorldPos,
        reelProgress,
        rodBend,
        leapWorldPos,
        leapProgress
      );
      return;
    }

    this.swimFoamCollarMesh.visible = false;

    const setMultiSpinePose = (
      desiredTotalYaw: number,
      totalPitch: number,
      lerpSpeed: number,
      allowFullBenchSwivel = true
    ): number => {
      const rate = Math.min(1, dt * lerpSpeed);
      const curTotalYaw =
        rig.pelvisGroup.rotation.y + rig.lumbarSpine.rotation.y + rig.chestGroup.rotation.y;
      const nextTotalYaw =
        curTotalYaw + this.shortestAngleDiff(curTotalYaw, desiredTotalYaw) * rate;

      // Realistic Human Spine Kinematics:
      // Human spine only twists ~12-20 deg! For sideways or rear casts (up to 180 deg astern),
      // the angler swivels his pelvis, thighs, knees & boots all the way around on the bench!
      const prevPelvisYaw = rig.pelvisGroup.rotation.y;
      let targetPelvisYaw: number;
      if (!allowFullBenchSwivel) {
        targetPelvisYaw = THREE.MathUtils.clamp(nextTotalYaw * 0.35, -0.35, 0.35);
      } else {
        const naturalStanceTwist = Math.sin(nextTotalYaw) * 0.20;
        targetPelvisYaw = nextTotalYaw - naturalStanceTwist;
      }

      let newPelvisYaw =
        prevPelvisYaw + this.shortestAngleDiff(prevPelvisYaw, targetPelvisYaw) * Math.min(1, dt * (lerpSpeed * 0.92));

      // Hard anatomical safety limit: spine twist NEVER exceeds +-22 deg (0.38 rad) even mid-turn!
      if (allowFullBenchSwivel) {
        const twistErr = this.shortestAngleDiff(newPelvisYaw, nextTotalYaw);
        if (Math.abs(twistErr) > 0.38) {
          newPelvisYaw += twistErr - Math.sign(twistErr) * 0.38;
        }
      }

      rig.pelvisGroup.rotation.y = newPelvisYaw;
      const spineTwist = this.shortestAngleDiff(newPelvisYaw, nextTotalYaw);
      rig.lumbarSpine.rotation.y = spineTwist * 0.52;
      rig.chestGroup.rotation.y = spineTwist * 0.48;

      // Scoot seat naturally across the wooden bench (motorboat: stern driver / front passenger; rowboat: center driver / stern passenger!)
      const seatZOffset = this.isMotorboat
        ? this.boatSeat === 'passenger'
          ? 0.28
          : -0.98
        : this.boatSeat === 'passenger'
          ? -1.16
          : 0;
      rig.root.position.z = -0.085 + seatZOffset + Math.cos(newPelvisYaw) * 0.055;

      const breath = Math.sin(elapsed * 2.15) * 0.014;
      rig.lumbarSpine.rotation.x += (totalPitch * 0.56 - rig.lumbarSpine.rotation.x) * rate;
      rig.chestGroup.rotation.x += (totalPitch * 0.44 + breath - rig.chestGroup.rotation.x) * rate;

      const pelvisSpeed = Math.abs(this.shortestAngleDiff(prevPelvisYaw, newPelvisYaw)) / Math.max(dt, 0.001);
      return THREE.MathUtils.clamp(pelvisSpeed / 3.0, 0, 1);
    };

    const applySeatedLegKinematics = (swingActivity: number, braceOrDrive: number) => {
      rig.pelvisGroup.rotation.x = 0;
      rig.pelvisGroup.rotation.z = 0;
      // Straddle splay peaks near +-90 deg so one leg sits forward of the bench and one sits aft!
      const straddle = Math.pow(Math.sin(rig.pelvisGroup.rotation.y), 2.0);
      const splayAngle = 0.11 + straddle * 0.37;
      rig.leftHip.rotation.y = -splayAngle;
      rig.rightHip.rotation.y = splayAngle;
      rig.leftHip.rotation.z = 0;
      rig.rightHip.rotation.z = 0;

      // Lively alternating knee lift & foot step as the angler swings his legs around on the bench!
      const stepWave = Math.sin(rig.pelvisGroup.rotation.y * 3.5);
      const liftL = swingActivity * (0.22 + Math.max(0, stepWave) * 0.16);
      const liftR = swingActivity * (0.22 + Math.max(0, -stepWave) * 0.16);

      rig.leftHip.rotation.x = -0.10 - liftL + braceOrDrive * 0.4;
      rig.rightHip.rotation.x = -0.10 - liftR + braceOrDrive * 0.4;
      rig.leftKnee.rotation.x = 1.24 + liftL * 1.15 - braceOrDrive;
      rig.rightKnee.rotation.x = 1.24 + liftR * 1.15 - braceOrDrive;
      rig.leftAnkle.rotation.set(-(rig.leftHip.rotation.x + rig.leftKnee.rotation.x), 0, 0);
      rig.rightAnkle.rotation.set(-(rig.rightHip.rotation.x + rig.rightKnee.rotation.x), 0, 0);
    };

    // 3. Mighty Overhead Catch Yank & Mid-Air Wriggling Fish (`leaping`)!
    if (fishingState === 'leaping' && leapWorldPos) {
      this.fishingLineMesh.visible = leapProgress < 0.45;
      this.bobberGroup.visible = false;
      this.gaugeGroup.visible = false;

      if (leapProgress < 0.45) {
        this.rodGroup.visible = true;
        const yankT = leapProgress / 0.45;
        const yankLean = -0.44 * Math.sin(yankT * Math.PI * 0.85);
        const curYaw = rig.pelvisGroup.rotation.y + rig.lumbarSpine.rotation.y + rig.chestGroup.rotation.y;
        const swingAct = setMultiSpinePose(curYaw, yankLean, 18, true);
        applySeatedLegKinematics(swingAct, 0.08);
        rig.neckGroup.rotation.x = -0.10;
        rig.headGroup.rotation.x = -0.14;
        rig.headGroup.rotation.y = 0;

        const highGripL = new THREE.Vector3(-0.08, 0.36, 0.18);
        const highGripR = new THREE.Vector3(0.08, 0.42, 0.24);
        this.solveArmIK(rig.leftShoulder, rig.leftForearm, highGripL, -1);
        this.solveArmIK(rig.rightShoulder, rig.rightForearm, highGripR, 1);
        rig.leftWrist.rotation.set(0, 0, -1.0);
        rig.rightWrist.rotation.set(0, 0, 1.0);

        this.updateRodMeshSegments(0.55 * (1 - yankT), 0.72 * Math.sin(yankT * Math.PI * 0.8), 0);
        if (this.fishingLineMesh.visible) {
          this.updateFishingLinePoints(leapWorldPos, 0.02, 0);
        }
      } else {
        this.rodGroup.visible = false;
        const curYaw = rig.pelvisGroup.rotation.y + rig.lumbarSpine.rotation.y + rig.chestGroup.rotation.y;
        const swingAct = setMultiSpinePose(curYaw, 0.12, 12, true);
        applySeatedLegKinematics(swingAct, 0);
        rig.neckGroup.rotation.x = -0.05;
        rig.headGroup.rotation.x = -0.08;
        rig.headGroup.rotation.y = 0;

        this.solveArmIK(rig.leftShoulder, rig.leftForearm, new THREE.Vector3(-0.19, 0.31, 0.42), -1);
        this.solveArmIK(rig.rightShoulder, rig.rightForearm, new THREE.Vector3(0.19, 0.31, 0.42), 1);
        rig.leftWrist.rotation.set(-0.2, 0, -1.2);
        rig.rightWrist.rotation.set(-0.2, 0, 1.2);
      }

      this.catchFishWorld.visible = true;
      this.catchFishWorld.position.copy(leapWorldPos);
      if (this.activeCatchRig) {
        animateDetailedFishRig(this.activeCatchRig, elapsed * 26.0, 0.55);
      }
      this.catchFishWorld.rotation.set(
        Math.sin(leapProgress * Math.PI) * 0.45,
        this.boatGroup.rotation.y + rig.pelvisGroup.rotation.y + (1 - leapProgress) * 1.8,
        (1 - leapProgress) * 1.1
      );

      this.anglerPivot.updateMatrixWorld(true);
      const curL = leapProgress < 0.45 ? new THREE.Vector3(-0.08, 0.36, 0.18) : new THREE.Vector3(-0.19, 0.31, 0.42);
      const curR = leapProgress < 0.45 ? new THREE.Vector3(0.08, 0.42, 0.24) : new THREE.Vector3(0.19, 0.31, 0.42);
      this.dynamicRodLeftGripWorld.copy(this.anglerPivot.localToWorld(curL.clone()));
      this.dynamicRodRightGripWorld.copy(this.anglerPivot.localToWorld(curR.clone()));
      const spineTwistYaw = rig.lumbarSpine.rotation.y + rig.chestGroup.rotation.y;
      this.currentTorsoYaw = spineTwistYaw;
      this.currentTorsoPitch = leapProgress < 0.45 ? -0.44 * Math.sin((leapProgress / 0.45) * Math.PI * 0.85) : 0.12;

      this.messengerPlayer.update(
        dt,
        this.locomotionMode,
        this.locoSpeed,
        this.isJumping,
        this.oarPhase,
        this.oarActivity,
        this.dynamicRodRightGripWorld,
        this.dynamicRodLeftGripWorld,
        true,
        this.currentTorsoYaw,
        this.currentTorsoPitch,
        rig.pelvisGroup.rotation.y,
        'happy'
      );
      return;
    }

    // 4. Heavy Catch Impact Cushion -> Proud Two-Handed Hoist (`caught`)!
    if (fishingState === 'caught') {
      this.rodGroup.visible = false;
      this.fishingLineMesh.visible = false;
      this.bobberGroup.visible = false;
      this.gaugeGroup.visible = false;

      this.catchImpactRecoil *= Math.exp(-dt * 5.5);
      const targetPitch = this.catchImpactRecoil * 0.34 - 0.14 * (1 - this.catchImpactRecoil);
      // Keep facing the comfortable catch direction (whole body stays aligned!)
      const curYaw = rig.pelvisGroup.rotation.y + rig.lumbarSpine.rotation.y + rig.chestGroup.rotation.y;
      const swingAct = setMultiSpinePose(curYaw, targetPitch, 12, true);
      applySeatedLegKinematics(swingAct, -this.catchImpactRecoil * 0.12);
      rig.neckGroup.rotation.set(-0.04, 0, 0);
      rig.headGroup.rotation.set(-0.06, Math.sin(elapsed * 2.4) * 0.06, 0);

      const hoistLift = (1 - this.catchImpactRecoil) * 0.12 - this.catchImpactRecoil * 0.09;
      const bob = Math.sin(elapsed * 5.0) * 0.022;
      const handY = 0.17 + hoistLift + bob;

      this.solveArmIK(rig.leftShoulder, rig.leftForearm, new THREE.Vector3(-0.21, handY - 0.02, 0.39), -1);
      this.solveArmIK(rig.rightShoulder, rig.rightForearm, new THREE.Vector3(0.21, handY - 0.02, 0.39), 1);
      rig.leftWrist.rotation.set(-0.25, 0, -1.25);
      rig.rightWrist.rotation.set(-0.25, 0, 1.25);

      const holdPos = this.anglerPivot.localToWorld(new THREE.Vector3(0, handY + 0.05, 0.46));
      this.catchFishWorld.visible = true;
      this.catchFishWorld.position.copy(holdPos);
      if (this.activeCatchRig) {
        animateDetailedFishRig(this.activeCatchRig, elapsed * 14.0, 0.28);
      }
      const worldFacingYaw =
        this.boatGroup.rotation.y +
        rig.pelvisGroup.rotation.y +
        rig.lumbarSpine.rotation.y +
        rig.chestGroup.rotation.y;
      this.catchFishWorld.rotation.set(
        0,
        worldFacingYaw + Math.sin(elapsed * 3.2) * 0.12,
        Math.sin(elapsed * 5.0) * 0.06
      );

      this.anglerPivot.updateMatrixWorld(true);
      const holdL = new THREE.Vector3(-0.21, handY - 0.02, 0.39);
      const holdR = new THREE.Vector3(0.21, handY - 0.02, 0.39);
      this.dynamicRodLeftGripWorld.copy(this.anglerPivot.localToWorld(holdL));
      this.dynamicRodRightGripWorld.copy(this.anglerPivot.localToWorld(holdR));
      this.currentTorsoYaw = rig.lumbarSpine.rotation.y + rig.chestGroup.rotation.y;
      this.currentTorsoPitch = targetPitch;

      this.messengerPlayer.update(
        dt,
        this.locomotionMode,
        this.locoSpeed,
        this.isJumping,
        this.oarPhase,
        this.oarActivity,
        this.dynamicRodRightGripWorld,
        this.dynamicRodLeftGripWorld,
        true,
        this.currentTorsoYaw,
        this.currentTorsoPitch,
        rig.pelvisGroup.rotation.y,
        'happy'
      );
      return;
    }

    this.catchFishWorld.visible = false;

    // 5. Biomechanical Forward-Facing Fisherman Rowing (`idle`):
    // Synchronized Multi-Joint Spine + Leg-Drive Knee Flexion + 5-Finger Hand IK Locked to Oars!
    // (If returning from a rear cast, smoothly swivels legs & hips back around to the bow!)
    if (fishingState === 'idle') {
      this.rodGroup.visible = false;
      this.fishingLineMesh.visible = false;
      this.bobberGroup.visible = false;
      this.gaugeGroup.visible = false;

      const handleForwardFactor = -strokeSin;
      const rowLean =
        handleForwardFactor > 0
          ? Math.pow(handleForwardFactor, 0.85) * 0.32
          : -Math.pow(-handleForwardFactor, 0.82) * 0.22;
      const isMotorDriver = this.isMotorboat && this.boatSeat === 'driver';
      const isMotorPassenger = this.isMotorboat && this.boatSeat === 'passenger';
      const isRowPassenger = !this.isMotorboat && this.boatSeat === 'passenger';
      const isAnyPassenger = isMotorPassenger || isRowPassenger;

      const targetTorsoPitch = this.isMotorboat
        ? 0.06 - this.motorThrottle * 0.06
        : isRowPassenger
          ? 0.04
          : 0.05 + rowLean * this.oarActivity;
      const targetTorsoYaw = isMotorDriver
        ? 0.22 - this.motorSteer * 0.16
        : isAnyPassenger
          ? -this.motorSteer * 0.10
          : -this.rowTorsoTwist * strokeSin * 0.22 * this.oarActivity;

      const stillSwivelingBack = Math.abs(this.shortestAngleDiff(0, rig.pelvisGroup.rotation.y)) > 0.28;
      const swingAct = setMultiSpinePose(targetTorsoYaw, targetTorsoPitch, 9.5, stillSwivelingBack);

      const legDrive = this.isMotorboat || isRowPassenger ? 0 : handleForwardFactor * 0.11 * this.oarActivity;
      applySeatedLegKinematics(swingAct, legDrive);
      rig.root.position.y =
        this.isMotorboat || isRowPassenger ? 0.44 : 0.44 + Math.max(0, -strokeCos) * 0.022 * this.oarActivity;

      const activeTotalPitch = rig.lumbarSpine.rotation.x + rig.chestGroup.rotation.x;
      const idleLookYaw = isMotorDriver
        ? -0.18 - this.motorSteer * 0.20 + (1 - this.motorThrottle) * Math.sin(elapsed * 0.65) * 0.08
        : isAnyPassenger
          ? Math.sin(elapsed * 0.72) * 0.14 - this.motorSteer * 0.15
          : (1 - this.oarActivity) * Math.sin(elapsed * 0.65) * 0.14 - this.rowTorsoTwist * 0.16 * this.oarActivity;
      rig.neckGroup.rotation.set(-activeTotalPitch * 0.22, idleLookYaw * 0.4, 0);
      rig.headGroup.rotation.set(-activeTotalPitch * 0.26, idleLookYaw * 0.6, Math.sin(elapsed * 0.9) * 0.025 * (1 - this.oarActivity));

      this.boatGroup.updateMatrixWorld(true);
      const leftGripWorld = (
        isMotorDriver
          ? this.tillerGripNode
          : isMotorPassenger
            ? this.motorPassengerLeftNode
            : isRowPassenger
              ? this.rowPassengerLeftNode
              : this.leftGripNode
      ).getWorldPosition(new THREE.Vector3());
      const rightGripWorld = (
        isMotorDriver
          ? this.motorGripRightNode
          : isMotorPassenger
            ? this.motorPassengerRightNode
            : isRowPassenger
              ? this.rowPassengerRightNode
              : this.rightGripNode
      ).getWorldPosition(new THREE.Vector3());
      const leftGripLocal = rig.chestGroup.worldToLocal(leftGripWorld.clone());
      const rightGripLocal = rig.chestGroup.worldToLocal(rightGripWorld.clone());

      this.solveArmIK(rig.leftShoulder, rig.leftForearm, leftGripLocal, -1);
      this.solveArmIK(rig.rightShoulder, rig.rightForearm, rightGripLocal, 1);
      rig.leftWrist.rotation.set(0.22, 0, -0.18);
      rig.rightWrist.rotation.set(0.22, 0, 0.18);

      const spd = THREE.MathUtils.clamp(this.motorSpeedNorm, 0, 1);
      const runFactor = Math.max(spd, this.motorThrottle * 0.85);
      if (this.isMotorboat) {
        // Gentle sway when parked -> energetic wave-riding sway & bounce when running!
        const waveSwayRoll =
          Math.sin(elapsed * 1.6 - 0.5) * 0.032 +
          Math.sin(elapsed * 5.6 - 0.45) * 0.072 * runFactor -
          this.motorSteer * (0.08 + runFactor * 0.12);
        const waveSwayPitch =
          Math.cos(elapsed * 1.7 - 0.4) * 0.024 +
          Math.sin(elapsed * 6.8 - 0.5) * 0.088 * runFactor -
          this.motorThrottle * 0.06;
        const headLook =
          this.motorSteer * 0.24 + (1 - this.motorThrottle) * Math.sin(elapsed * 0.72) * 0.09;
        this.messengerPlayer.boatBodySwayRoll += (waveSwayRoll - this.messengerPlayer.boatBodySwayRoll) * Math.min(1, dt * 8.0);
        this.messengerPlayer.boatBodySwayPitch += (waveSwayPitch - this.messengerPlayer.boatBodySwayPitch) * Math.min(1, dt * 8.0);
        this.messengerPlayer.boatHeadLookYaw += (headLook - this.messengerPlayer.boatHeadLookYaw) * Math.min(1, dt * 6.5);
      } else {
        this.messengerPlayer.boatBodySwayRoll += (Math.sin(elapsed * 1.5) * 0.018 - this.messengerPlayer.boatBodySwayRoll) * Math.min(1, dt * 6.0);
        this.messengerPlayer.boatBodySwayPitch += (0 - this.messengerPlayer.boatBodySwayPitch) * Math.min(1, dt * 6.0);
        this.messengerPlayer.boatHeadLookYaw += (0 - this.messengerPlayer.boatHeadLookYaw) * Math.min(1, dt * 6.0);
      }

      this.messengerPlayer.update(
        dt,
        this.locomotionMode,
        this.locoSpeed,
        this.isJumping,
        this.isMotorboat || isRowPassenger ? 0 : this.oarPhase,
        this.isMotorboat || isRowPassenger ? 0 : this.oarActivity,
        rightGripWorld,
        leftGripWorld,
        false,
        rig.lumbarSpine.rotation.y + rig.chestGroup.rotation.y,
        0,
        rig.pelvisGroup.rotation.y
      );
      return;
    }

    rig.root.position.y = 0.44;

    // 6. Active Fishing (`casting`, `waiting`, `bite`, `reeling`):
    // Full 360-Degree Bench Swivel (Pelvis + Legs + Spine) + Pump-and-Crank Fight!
    const localTarget = this.boatGroup.worldToLocal(bobberWorldPos.clone());
    const targetYaw = Math.atan2(localTarget.x, localTarget.z);
    let castTwist = 0;
    let castSweepPitch = 0;
    let castBodyPitch = 0;

    if (fishingState === 'casting') {
      if (this.castWhipProgress < 0.3) {
        const w = this.castWhipProgress / 0.3;
        const ease = Math.sin(w * Math.PI * 0.5);
        castSweepPitch = -ease * 0.85;
        castBodyPitch = -ease * 0.28;
        castTwist = -ease * 0.24;
      } else {
        const f = (this.castWhipProgress - 0.3) / 0.7;
        castSweepPitch = -0.85 * Math.pow(1 - f, 2.2) + Math.sin(f * Math.PI) * 0.36;
        castBodyPitch = -0.28 * (1 - f) + Math.sin(f * Math.PI) * 0.26;
        castTwist = -0.24 * (1 - f) + Math.sin(f * Math.PI * 0.5) * 0.10;
      }
    }

    let pumpHeave = 0;
    if (fishingState === 'reeling') {
      pumpHeave = Math.sin(this.reelPumpPhase) * 0.5 + 0.5;
    }

    const desiredYaw = targetYaw + castTwist;
    let targetBodyPitch = 0.05;
    if (fishingState === 'casting') {
      targetBodyPitch = castBodyPitch;
    } else if (fishingState === 'bite') {
      targetBodyPitch = 0.15;
    } else if (fishingState === 'reeling') {
      targetBodyPitch = -(0.16 + pumpHeave * 0.26) * Math.max(0.5, rodBend) + this.fishSurgeIntensity * 0.18;
    }

    const swingAct = setMultiSpinePose(desiredYaw, targetBodyPitch, 11.5, true);

    // Brace legs dynamically against the boat floorboards (forward or aft!) when fighting a hooked fish!
    const reelBrace = fishingState === 'reeling' ? pumpHeave * 0.10 : 0;
    applySeatedLegKinematics(swingAct, reelBrace);

    const activeSpinPitch = rig.lumbarSpine.rotation.x + rig.chestGroup.rotation.x;
    const curFacingYaw =
      rig.pelvisGroup.rotation.y + rig.lumbarSpine.rotation.y + rig.chestGroup.rotation.y;
    const residualHeadYaw = THREE.MathUtils.clamp(
      this.shortestAngleDiff(curFacingYaw, targetYaw) * 0.65,
      -0.38,
      0.38
    );
    rig.neckGroup.rotation.set(-activeSpinPitch * 0.20 + 0.03, residualHeadYaw * 0.45, 0);
    rig.headGroup.rotation.set(-activeSpinPitch * 0.22 + 0.04, residualHeadYaw * 0.55, 0);

    // Hands in `chestGroup` space: Left hand braces foregrip; Right hand cranks spinning reel!
    const pumpLiftY = fishingState === 'reeling' ? pumpHeave * 0.13 - this.fishSurgeIntensity * 0.07 : 0;
    const pumpPullZ = fishingState === 'reeling' ? -pumpHeave * 0.07 + this.fishSurgeIntensity * 0.06 : 0;

    const leftForeGrip = new THREE.Vector3(
      -0.02,
      0.20 + pumpLiftY - castSweepPitch * 0.13,
      0.37 + pumpPullZ
    );

    let rightHandTarget: THREE.Vector3;
    if (fishingState === 'reeling') {
      const crankR = 0.062;
      rightHandTarget = new THREE.Vector3(
        0.09,
        0.15 + pumpLiftY * 0.8 + Math.sin(this.reelCrankAngle) * crankR,
        0.30 + pumpPullZ + Math.cos(this.reelCrankAngle) * crankR
      );
    } else {
      rightHandTarget = new THREE.Vector3(
        0.04,
        0.14 - castSweepPitch * 0.08,
        0.27
      );
    }

    this.solveArmIK(rig.leftShoulder, rig.leftForearm, leftForeGrip, -1);
    this.solveArmIK(rig.rightShoulder, rig.rightForearm, rightHandTarget, 1);
    rig.leftWrist.rotation.set(0, 0, -1.05);
    rig.rightWrist.rotation.set(0, 0, 1.05);

    // Render dynamically flexed, pumping & vibrating wooden rod
    this.rodGroup.visible = true;
    const quiver =
      fishingState === 'reeling'
        ? (Math.sin(elapsed * 42.0) * 0.028 + Math.cos(elapsed * 27.0) * 0.02) * rodBend
        : 0;
    const effectiveBend = rodBend + this.fishSurgeIntensity * 0.24 + this.rodTipOscillation;
    const rodLiftPitch = -castSweepPitch + pumpLiftY * 2.1;

    this.updateRodMeshSegments(effectiveBend, rodLiftPitch, quiver);

    this.anglerPivot.updateMatrixWorld(true);
    this.dynamicRodLeftGripWorld.copy(this.anglerPivot.localToWorld(leftForeGrip.clone()));
    this.dynamicRodRightGripWorld.copy(this.anglerPivot.localToWorld(rightHandTarget.clone()));
    this.currentTorsoYaw = rig.lumbarSpine.rotation.y + rig.chestGroup.rotation.y;
    this.currentTorsoPitch = activeSpinPitch;

    const fishExpr =
      fishingState === 'bite' ? 'surprised' : fishingState === 'reeling' ? 'focused' : 'idle';
    this.messengerPlayer.update(
      dt,
      this.locomotionMode,
      this.locoSpeed,
      this.isJumping,
      this.oarPhase,
      this.oarActivity,
      this.dynamicRodRightGripWorld,
      this.dynamicRodLeftGripWorld,
      true,
      this.currentTorsoYaw,
      this.currentTorsoPitch,
      rig.pelvisGroup.rotation.y,
      fishExpr
    );

    // Bobber
    this.bobberGroup.visible = true;
    this.bobberGroup.position.copy(bobberWorldPos);
    if (this.spinnerMesh.visible) {
      this.spinnerMesh.rotation.y = elapsed * 5.0;
    }

    // Fishing line
    const isTaut = fishingState === 'bite' || fishingState === 'reeling';
    const sag = isTaut ? 0.012 : fishingState === 'casting' ? 0.2 : 0.44;
    const castWhipWave = fishingState === 'casting' ? (1 - this.castWhipProgress) * 0.42 : 0;
    this.fishingLineMesh.visible = true;
    this.updateFishingLinePoints(bobberWorldPos, sag, castWhipWave);

    // World-space Bite Ring & Color-Shifting Radial Progress Gauge
    if (fishingState === 'bite' || fishingState === 'reeling') {
      this.gaugeGroup.visible = true;
      this.gaugeGroup.position.set(bobberWorldPos.x, 0.02, bobberWorldPos.z);
      this.biteChevrons.rotation.y = elapsed * 0.45;

      if (fishingState === 'bite') {
        this.churnFoamMesh.visible = false;
        this.biteOuterRing.visible = true;
        this.biteChevrons.visible = true;
        const pulse = 0.96 + Math.sin(elapsed * 8.0) * 0.06;
        this.biteOuterRing.scale.setScalar(pulse);
        (this.biteOuterRing.material as THREE.MeshBasicMaterial).opacity = 0.88;
        this.progressArcMesh.visible = false;
      } else {
        this.churnFoamMesh.visible = true;
        this.churnUniforms.uIntensity.value = 0.85;
        this.biteOuterRing.visible = false;
        this.biteChevrons.visible = true;
        this.progressArcMesh.visible = true;

        const clamped = Math.max(0.02, Math.min(1.0, reelProgress));
        const colCool = new THREE.Color(0xd8fbff);
        const colGold = new THREE.Color(0xffd76e);
        this.progressArcMat.color.copy(colCool).lerp(colGold, Math.min(1, clamped * 1.25));

        const targetAngle = (Math.round(clamped * 80) / 80) * Math.PI * 2;
        if (Math.abs(targetAngle - this.lastArcAngle) > 0.008) {
          this.lastArcAngle = targetAngle;
          this.progressArcMesh.geometry.dispose();
          this.progressArcMesh.geometry = new THREE.RingGeometry(
            1.02,
            1.15,
            64,
            1,
            Math.PI / 2,
            targetAngle
          );
        }
      }
    } else {
      this.gaugeGroup.visible = false;
    }
  }

  private updateRodMeshSegments(bend: number, liftPitch: number, quiver: number): void {
    const p0 = new THREE.Vector3(0.02, 0.15 + Math.max(0, liftPitch) * 0.08, 0.27);
    const p1 = new THREE.Vector3(
      0.02,
      1.16 - bend * 0.22 + liftPitch * 0.45,
      1.08 - liftPitch * 0.35
    );
    const p2 = new THREE.Vector3(
      0.02 + quiver,
      1.92 - bend * 1.18 + quiver + liftPitch * 0.92,
      2.38 + bend * 0.38 - liftPitch * 0.65
    );

    const upVec = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < this.rodSegments.length; i++) {
      const tA = i / this.rodSegments.length;
      const tB = (i + 1) / this.rodSegments.length;
      const sampleBezier = (t: number) => {
        const omt = 1 - t;
        return new THREE.Vector3(
          omt * omt * p0.x + 2 * omt * t * p1.x + t * t * p2.x,
          omt * omt * p0.y + 2 * omt * t * p1.y + t * t * p2.y,
          omt * omt * p0.z + 2 * omt * t * p1.z + t * t * p2.z
        );
      };
      const a = sampleBezier(tA);
      const b = sampleBezier(tB);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const dir = b.clone().sub(a);
      const len = dir.length();
      const seg = this.rodSegments[i];
      seg.position.copy(mid);
      seg.scale.set(1, len / 0.32, 1);
      seg.quaternion.setFromUnitVectors(upVec, dir.normalize());
    }

    this.anglerPivot.updateMatrixWorld(true);
    this.anglerPivot.matrixWorld.decompose(
      this.rodGroup.position,
      this.rodGroup.quaternion,
      this.rodGroup.scale
    );
    this.rodTipWorld.copy(p2);
    this.anglerPivot.localToWorld(this.rodTipWorld);
  }

  private updateFishingLinePoints(targetWorld: THREE.Vector3, sag: number, whipWave: number): void {
    const lineAttr = this.fishingLineMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 32; i++) {
      const t = i / 31;
      let lx = THREE.MathUtils.lerp(this.rodTipWorld.x, targetWorld.x, t);
      let lz = THREE.MathUtils.lerp(this.rodTipWorld.z, targetWorld.z, t);
      let ly =
        THREE.MathUtils.lerp(this.rodTipWorld.y, targetWorld.y + 0.14, t) -
        Math.sin(t * Math.PI) * sag;

      if (whipWave > 0.001) {
        const sWave =
          Math.sin(t * Math.PI * 2.0 - this.castWhipProgress * 8.0) *
          whipWave *
          Math.sin(t * Math.PI);
        ly += sWave;
        lx += sWave * 0.35;
      }
      lineAttr.setXYZ(i, lx, ly, lz);
    }
    lineAttr.needsUpdate = true;
  }

  /**
   * Full Biomechanical On-Foot Walking, Jogging, Shallow-Water Wading,
   * Deep-Water Buoyant Treading + Streamlined Breaststroke Swimming,
   * and Upright Shore / Dock Fishing!
   */
  private updateOnFootAndSwimVisuals(
    dt: number,
    elapsed: number,
    fishingState: FishingPhase,
    bobberWorldPos: THREE.Vector3,
    reelProgress: number,
    rodBend: number,
    leapWorldPos?: THREE.Vector3,
    leapProgress = 0
  ): void {
    const rig = this.anglerRig;
    this.onFootGroup.visible = true;

    this.swimFoamUniforms.uTime.value = elapsed;

    // =========================================================================
    // A. DEEP-WATER BUOYANT TREADING + STREAMLINED HEAD-UP BREASTSTROKE SWIMMING
    // =========================================================================
    if (this.locomotionMode === 'swimming') {
      this.rodGroup.visible = false;
      this.fishingLineMesh.visible = false;
      this.bobberGroup.visible = false;
      this.gaugeGroup.visible = false;
      this.catchFishWorld.visible = false;
      this.groundShadowMesh.visible = false;

      const waveBob =
        Math.sin(elapsed * 2.15 + this.playerWorldPos.x * 0.65) * 0.022 +
        Math.cos(elapsed * 1.65 + this.playerWorldPos.z * 0.55) * 0.015;
      this.onFootGroup.position.set(this.playerWorldPos.x, waveBob, this.playerWorldPos.z);
      this.onFootGroup.rotation.set(0, this.playerYaw, 0);

      // Smooth transition between upright treading water (0) and streamlined prone breaststroke (1)
      const targetProne = THREE.MathUtils.clamp(this.locoSpeed * 1.25, 0, 1);
      this.swimProneBlend += (targetProne - this.swimProneBlend) * Math.min(1, dt * 6.5);
      const prone = this.swimProneBlend;
      const sprintBoost = THREE.MathUtils.clamp((this.locoSpeed - 1.0) / 0.55, 0, 1);

      // Lacy waterline foam collar + trailing froth wake
      this.swimFoamCollarMesh.visible = true;
      this.swimFoamCollarMesh.position.set(this.playerWorldPos.x, 0.030, this.playerWorldPos.z);
      this.swimFoamCollarMesh.rotation.y = this.playerYaw;
      const collarScale = 0.86 + prone * 0.22 + Math.sin(elapsed * 3.4) * 0.03;
      this.swimFoamCollarMesh.scale.set(collarScale, 1, collarScale * (1.0 + prone * 0.25));
      this.swimFoamUniforms.uSpeed.value = prone * (0.75 + sprintBoost * 0.45);
      this.swimFoamUniforms.uOpacity.value = 0.72 + prone * 0.22;

      // Normalized stroke cycle 0..1
      const cyc = (((this.locoPhase / (Math.PI * 2)) % 1) + 1) % 1;
      // Power sweep peaks around cyc = 0.45, lifting chest & chin cleanly above the wave crest!
      const strokeSurge = Math.sin(cyc * Math.PI * 2 - 0.55);

      const treadRootY = -0.395 + Math.sin(elapsed * 2.25) * 0.024;
      const proneRootY = -0.155 + strokeSurge * (0.034 + sprintBoost * 0.014);
      rig.root.position.set(0, THREE.MathUtils.lerp(treadRootY, proneRootY, prone), 0);

      // Torso tilts from slight upright tread (+0.20 rad) to streamlined horizontal-angled prone (+1.15 rad ~ 66 deg)
      const treadPitch = 0.20 + Math.sin(elapsed * 1.8) * 0.03;
      const pronePitch = 1.15 - strokeSurge * 0.11;
      const rootPitch = THREE.MathUtils.lerp(treadPitch, pronePitch, prone);
      const swimRoll = Math.sin(this.locoPhase * 0.5) * 0.045 * prone;
      rig.root.rotation.set(rootPitch, 0, swimRoll);

      rig.pelvisGroup.rotation.set(0, Math.sin(this.locoPhase) * 0.04 * prone, 0);
      rig.lumbarSpine.rotation.set(-0.08 * prone, 0, 0);
      rig.chestGroup.rotation.set(-0.10 * prone + Math.sin(elapsed * 2.4) * 0.016, 0, 0);

      // Keep neck & head arched naturally upward so face, eyes & twin buns stay DRY above water!
      const totalBodyPitch =
        rig.root.rotation.x + rig.lumbarSpine.rotation.x + rig.chestGroup.rotation.x;
      const lookYaw = (1 - prone) * Math.sin(elapsed * 0.85) * 0.16;
      rig.neckGroup.rotation.set(-totalBodyPitch * 0.46, lookYaw * 0.45, 0);
      rig.headGroup.rotation.set(-totalBodyPitch * 0.50, lookYaw * 0.55, 0);

      // Arms: blend upright figure-8 water sculling with wide breaststroke reach -> catch -> sweep -> recovery!
      const scullT = elapsed * 3.2;
      ([-1, 1] as const).forEach((side) => {
        const scullTarget = new THREE.Vector3(
          side * (0.23 + Math.sin(scullT + (side > 0 ? 0.6 : 0)) * 0.075),
          0.11 + Math.cos(scullT * 2.0) * 0.025,
          0.24 + Math.cos(scullT) * 0.055
        );

        // Breaststroke keyframe path in chestGroup local space (+Y = forward along water, +Z = down into water)
        let bx = side * 0.085;
        let by = 0.38;
        let bz = 0.16;
        if (cyc < 0.30) {
          // 1. Streamlined forward glide & reach
          const u = cyc / 0.30;
          const e = Math.sin(u * Math.PI * 0.5);
          bx = side * THREE.MathUtils.lerp(0.09, 0.075, e);
          by = THREE.MathUtils.lerp(0.18, 0.41, e);
          bz = THREE.MathUtils.lerp(0.24, 0.15, e);
        } else if (cyc < 0.68) {
          // 2. Wide outward catch & powerful backward sweep
          const u = (cyc - 0.30) / 0.38;
          const wide = Math.sin(u * Math.PI);
          bx = side * (0.075 + wide * 0.30 + u * 0.12);
          by = THREE.MathUtils.lerp(0.41, 0.06, u);
          bz = 0.15 + wide * 0.10 + u * 0.06;
        } else {
          // 3. Smooth under-chest recovery
          const u = (cyc - 0.68) / 0.32;
          const e = u * u * (3 - 2 * u);
          bx = side * THREE.MathUtils.lerp(0.195, 0.09, e);
          by = THREE.MathUtils.lerp(0.06, 0.18, e);
          bz = THREE.MathUtils.lerp(0.21, 0.24, e);
        }
        const strokeTarget = new THREE.Vector3(bx, by, bz);
        const handTarget = scullTarget.lerp(strokeTarget, prone);

        const shoulder = side < 0 ? rig.leftShoulder : rig.rightShoulder;
        const forearm = side < 0 ? rig.leftForearm : rig.rightForearm;
        const wrist = side < 0 ? rig.leftWrist : rig.rightWrist;
        this.solveArmIK(shoulder, forearm, handTarget, side);
        wrist.rotation.set(-0.18, 0, side * 0.45);
      });

      // Legs: blend upright alternating bicycle/flutter tread with synchronized whip/frog kick + flutter!
      // Frog-kick chambering occurs during arm recovery (cyc 0.54..0.82), snapping straight during glide!
      let frogChamber = 0;
      if (cyc > 0.52 && cyc < 0.84) {
        frogChamber = Math.sin(((cyc - 0.52) / 0.32) * Math.PI);
      }
      ([-1, 1] as const).forEach((side) => {
        const treadWave = Math.sin(elapsed * 4.1 + (side < 0 ? 0 : Math.PI));
        const treadHipX = Math.PI / 2 - 0.24 - treadWave * 0.24;
        const treadKneeX = 0.52 + Math.max(0, -treadWave) * 0.34;
        const treadAnkleX = -0.42 + treadWave * 0.22;

        const flutter = Math.sin(this.locoPhase * 2.0 + (side < 0 ? 0 : Math.PI)) * 0.14 * sprintBoost;
        const swimHipX = Math.PI / 2 - frogChamber * 0.42 + (1 - frogChamber) * 0.06 + flutter;
        const swimKneeX = 0.10 + frogChamber * 0.88 + Math.max(0, -flutter) * 0.25;
        const swimSplayZ = side * frogChamber * 0.26;
        const swimAnkleX = THREE.MathUtils.lerp(-0.22, -0.98, frogChamber);

        const hip = side < 0 ? rig.leftHip : rig.rightHip;
        const knee = side < 0 ? rig.leftKnee : rig.rightKnee;
        const ankle = side < 0 ? rig.leftAnkle : rig.rightAnkle;

        hip.rotation.set(
          THREE.MathUtils.lerp(treadHipX, swimHipX, prone),
          side * (0.08 + frogChamber * 0.14 * prone),
          swimSplayZ * prone
        );
        knee.rotation.set(THREE.MathUtils.lerp(treadKneeX, swimKneeX, prone), 0, 0);
        ankle.rotation.set(THREE.MathUtils.lerp(treadAnkleX, swimAnkleX, prone), 0, 0);
      });

      this.onFootGroup.updateMatrixWorld(true);
      this.messengerPlayer.update(
        dt,
        this.locomotionMode,
        this.locoSpeed,
        this.isJumping,
        this.locoPhase,
        this.swimProneBlend,
        undefined,
        undefined,
        false,
        0,
        0,
        0
      );
      return;
    }

    // =========================================================================
    // B. ON-FOOT (DOCKS, STAIRS, BEACHES, HILLS) & SHALLOW-WATER WADING
    // =========================================================================
    this.onFootGroup.position.copy(this.playerWorldPos);
    this.groundShadowMesh.visible = this.waterDepth <= 0.09;

    if (this.locomotionMode === 'wading' && this.waterDepth > 0.05) {
      this.swimFoamCollarMesh.visible = true;
      this.swimFoamCollarMesh.position.set(this.playerWorldPos.x, 0.025, this.playerWorldPos.z);
      this.swimFoamCollarMesh.rotation.y = this.playerYaw;
      const wScale = 0.62 + Math.min(0.45, this.waterDepth * 0.65);
      this.swimFoamCollarMesh.scale.set(wScale, 1, wScale);
      this.swimFoamUniforms.uSpeed.value = THREE.MathUtils.clamp(this.locoSpeed * 0.65, 0, 1);
      this.swimFoamUniforms.uOpacity.value = THREE.MathUtils.clamp(this.waterDepth * 1.6, 0.25, 0.68);
    } else {
      this.swimFoamCollarMesh.visible = false;
    }

    // --- B1. Upright Athletic Shore / Dock Fishing (`casting`, `waiting`, `bite`, `reeling`, `leaping`, `caught`) ---
    if (fishingState !== 'idle') {
      this.gaitBlend = 0;
      if (
        fishingState === 'casting' ||
        fishingState === 'waiting' ||
        fishingState === 'bite' ||
        fishingState === 'reeling'
      ) {
        const dx = bobberWorldPos.x - this.playerWorldPos.x;
        const dz = bobberWorldPos.z - this.playerWorldPos.z;
        if (dx * dx + dz * dz > 0.04) {
          const desiredWorldYaw = Math.atan2(dx, dz);
          this.playerYaw +=
            this.shortestAngleDiff(this.playerYaw, desiredWorldYaw) * Math.min(1, dt * 10.5);
        }
      }
      this.onFootGroup.rotation.set(0, this.playerYaw, 0);

      // Planted shoulder-width standing fishing stance with responsive knee cushion
      const pumpWave = fishingState === 'reeling' ? Math.sin(this.reelPumpPhase) * 0.5 + 0.5 : 0;
      const stanceFlex =
        fishingState === 'reeling'
          ? 0.14 + pumpWave * 0.10
          : fishingState === 'caught'
            ? 0.08 + this.catchImpactRecoil * 0.18
            : fishingState === 'leaping'
              ? 0.16
              : 0.06;

      rig.root.rotation.set(0, 0, 0);
      // Automatically crouch/kneel down (`ngồi khụy gối`) while waiting for a bite,
      // then spring up quickly into a braced stance (`đứng khom lên`) when a fish bites & while reeling!
      const targetCrouch = fishingState === 'waiting' ? 1 : 0;
      const crouchRate = targetCrouch > 0.5 ? 3.8 : 9.0;
      this.fishingCrouchBlend += (targetCrouch - this.fishingCrouchBlend) * Math.min(1, dt * crouchRate);
      if (Math.abs(targetCrouch - this.fishingCrouchBlend) < 0.005) {
        this.fishingCrouchBlend = targetCrouch;
      }
      const crouchS = this.fishingCrouchBlend * this.fishingCrouchBlend * (3 - 2 * this.fishingCrouchBlend);
      rig.root.position.set(0, 0.86 - stanceFlex * 0.075 * (1 - crouchS) - crouchS * 0.34, crouchS * 0.03);
      rig.pelvisGroup.rotation.set(0, -0.08, 0);

      rig.leftHip.rotation.set(Math.PI / 2 - stanceFlex * 0.52 - 0.05, -0.08, -0.03);
      rig.rightHip.rotation.set(Math.PI / 2 - stanceFlex * 0.42 + 0.06, 0.09, 0.03);
      rig.leftKnee.rotation.set(stanceFlex * 1.06, 0, 0);
      rig.rightKnee.rotation.set(stanceFlex * 0.86, 0, 0);
      rig.leftAnkle.rotation.set(-(rig.leftHip.rotation.x + rig.leftKnee.rotation.x), 0, 0);
      rig.rightAnkle.rotation.set(-(rig.rightHip.rotation.x + rig.rightKnee.rotation.x), 0, 0);

      const breath = Math.sin(elapsed * 2.15) * 0.014;
      const spineRate = Math.min(1, dt * 12.0);

      if (fishingState === 'leaping' && leapWorldPos) {
        this.fishingLineMesh.visible = leapProgress < 0.45;
        this.bobberGroup.visible = false;
        this.gaugeGroup.visible = false;

        if (leapProgress < 0.45) {
          this.rodGroup.visible = true;
          const yankT = leapProgress / 0.45;
          const yankLean = -0.38 * Math.sin(yankT * Math.PI * 0.85);
          rig.lumbarSpine.rotation.set(yankLean * 0.55, 0.04, 0);
          rig.chestGroup.rotation.set(yankLean * 0.45 + breath, 0.04, 0);
          rig.neckGroup.rotation.set(-0.08, 0, 0);
          rig.headGroup.rotation.set(-0.12, 0, 0);

          this.solveArmIK(rig.leftShoulder, rig.leftForearm, new THREE.Vector3(-0.08, 0.36, 0.18), -1);
          this.solveArmIK(rig.rightShoulder, rig.rightForearm, new THREE.Vector3(0.08, 0.42, 0.24), 1);
          rig.leftWrist.rotation.set(0, 0, -1.0);
          rig.rightWrist.rotation.set(0, 0, 1.0);

          this.updateRodMeshSegments(0.55 * (1 - yankT), 0.72 * Math.sin(yankT * Math.PI * 0.8), 0);
          if (this.fishingLineMesh.visible) {
            this.updateFishingLinePoints(leapWorldPos, 0.02, 0);
          }
        } else {
          this.rodGroup.visible = false;
          rig.lumbarSpine.rotation.set(0.06, 0.04, 0);
          rig.chestGroup.rotation.set(0.06 + breath, 0.04, 0);
          rig.neckGroup.rotation.set(-0.04, 0, 0);
          rig.headGroup.rotation.set(-0.06, 0, 0);

          this.solveArmIK(rig.leftShoulder, rig.leftForearm, new THREE.Vector3(-0.19, 0.31, 0.42), -1);
          this.solveArmIK(rig.rightShoulder, rig.rightForearm, new THREE.Vector3(0.19, 0.31, 0.42), 1);
          rig.leftWrist.rotation.set(-0.2, 0, -1.2);
          rig.rightWrist.rotation.set(-0.2, 0, 1.2);
        }

        this.catchFishWorld.visible = true;
        this.catchFishWorld.position.copy(leapWorldPos);
        if (this.activeCatchRig) {
          animateDetailedFishRig(this.activeCatchRig, elapsed * 26.0, 0.55);
        }
        this.catchFishWorld.rotation.set(
          Math.sin(leapProgress * Math.PI) * 0.45,
          this.playerYaw + (1 - leapProgress) * 1.8,
          (1 - leapProgress) * 1.1
        );

        this.anglerPivot.updateMatrixWorld(true);
        const curL = leapProgress < 0.45 ? new THREE.Vector3(-0.08, 0.36, 0.18) : new THREE.Vector3(-0.19, 0.31, 0.42);
        const curR = leapProgress < 0.45 ? new THREE.Vector3(0.08, 0.42, 0.24) : new THREE.Vector3(0.19, 0.31, 0.42);
        this.dynamicRodLeftGripWorld.copy(this.anglerPivot.localToWorld(curL));
        this.dynamicRodRightGripWorld.copy(this.anglerPivot.localToWorld(curR));
        this.currentTorsoYaw = 0.04;
        this.currentTorsoPitch = leapProgress < 0.45 ? -0.38 * Math.sin((leapProgress / 0.45) * Math.PI * 0.85) : 0.06;

        this.messengerPlayer.update(
          dt,
          this.locomotionMode,
          this.locoSpeed,
          this.isJumping,
          0,
          0,
          this.dynamicRodRightGripWorld,
          this.dynamicRodLeftGripWorld,
          true,
          this.currentTorsoYaw,
          this.currentTorsoPitch,
          0,
          'surprised',
          false,
          0,
          0,
          0,
          0,
          this.sitBlend
        );
        return;
      }

      if (fishingState === 'caught') {
        this.rodGroup.visible = false;
        this.fishingLineMesh.visible = false;
        this.bobberGroup.visible = false;
        this.gaugeGroup.visible = false;

        this.catchImpactRecoil *= Math.exp(-dt * 5.5);
        const targetPitch = this.catchImpactRecoil * 0.28 - 0.12 * (1 - this.catchImpactRecoil);
        rig.lumbarSpine.rotation.x += (targetPitch * 0.55 - rig.lumbarSpine.rotation.x) * spineRate;
        rig.chestGroup.rotation.x += (targetPitch * 0.45 + breath - rig.chestGroup.rotation.x) * spineRate;
        rig.lumbarSpine.rotation.y = 0.04;
        rig.chestGroup.rotation.y = 0.04;
        rig.neckGroup.rotation.set(-0.04, 0, 0);
        rig.headGroup.rotation.set(-0.06, Math.sin(elapsed * 2.4) * 0.06, 0);

        const hoistLift = (1 - this.catchImpactRecoil) * 0.12 - this.catchImpactRecoil * 0.09;
        const bob = Math.sin(elapsed * 5.0) * 0.022;
        const handY = 0.17 + hoistLift + bob;

        this.solveArmIK(rig.leftShoulder, rig.leftForearm, new THREE.Vector3(-0.21, handY - 0.02, 0.39), -1);
        this.solveArmIK(rig.rightShoulder, rig.rightForearm, new THREE.Vector3(0.21, handY - 0.02, 0.39), 1);
        rig.leftWrist.rotation.set(-0.25, 0, -1.25);
        rig.rightWrist.rotation.set(-0.25, 0, 1.25);

        const holdPos = this.anglerPivot.localToWorld(new THREE.Vector3(0, handY + 0.05, 0.46));
        this.catchFishWorld.visible = true;
        this.catchFishWorld.position.copy(holdPos);
        if (this.activeCatchRig) {
          animateDetailedFishRig(this.activeCatchRig, elapsed * 14.0, 0.28);
        }
        this.catchFishWorld.rotation.set(
          0,
          this.playerYaw + Math.sin(elapsed * 3.2) * 0.12,
          Math.sin(elapsed * 5.0) * 0.06
        );

        this.anglerPivot.updateMatrixWorld(true);
        const holdL = new THREE.Vector3(-0.21, handY - 0.02, 0.39);
        const holdR = new THREE.Vector3(0.21, handY - 0.02, 0.39);
        this.dynamicRodLeftGripWorld.copy(this.anglerPivot.localToWorld(holdL));
        this.dynamicRodRightGripWorld.copy(this.anglerPivot.localToWorld(holdR));
        this.currentTorsoYaw = 0.04;
        this.currentTorsoPitch = targetPitch;

        this.messengerPlayer.update(
          dt,
          this.locomotionMode,
          this.locoSpeed,
          this.isJumping,
          0,
          0,
          this.dynamicRodRightGripWorld,
          this.dynamicRodLeftGripWorld,
          true,
          this.currentTorsoYaw,
          this.currentTorsoPitch,
          0,
          'surprised',
          false,
          0,
          0,
          0,
          0,
          this.sitBlend
        );
        return;
      }

      this.catchFishWorld.visible = false;

      let castTwist = 0;
      let castSweepPitch = 0;
      let castBodyPitch = 0;
      let castHandLiftY = 0;
      let castHandBackZ = 0;
      if (fishingState === 'casting') {
        if (this.castWhipProgress < 0.34) {
          // Dramatic overhead wind-up behind right shoulder
          const w = this.castWhipProgress / 0.34;
          const ease = Math.sin(w * Math.PI * 0.5);
          castSweepPitch = -ease * 1.05;
          castBodyPitch = -ease * 0.32;
          castTwist = -ease * 0.36;
          castHandLiftY = ease * 0.32;
          castHandBackZ = -ease * 0.16;
        } else {
          // Crisp forward whip & follow-through toward the lake
          const f = (this.castWhipProgress - 0.34) / 0.66;
          const decay = Math.pow(1 - f, 2.0);
          const follow = Math.sin(f * Math.PI);
          castSweepPitch = -1.05 * decay + follow * 0.44;
          castBodyPitch = -0.32 * decay + follow * 0.26;
          castTwist = -0.36 * decay + Math.sin(f * Math.PI * 0.5) * 0.16;
          castHandLiftY = 0.32 * decay - follow * 0.04;
          castHandBackZ = -0.16 * decay + follow * 0.12;
        }
      }

      let targetBodyPitch = 0.04;
      let targetBodyYaw = castTwist;
      if (fishingState === 'casting') {
        targetBodyPitch = castBodyPitch;
      } else if (fishingState === 'waiting') {
        targetBodyPitch = 0.05 + Math.sin(elapsed * 2.1) * 0.025;
      } else if (fishingState === 'bite') {
        targetBodyPitch = 0.18 + Math.sin(elapsed * 14.0) * 0.03;
      } else if (fishingState === 'reeling') {
        targetBodyPitch =
          -(0.18 + pumpWave * 0.24) * Math.max(0.55, rodBend) + this.fishSurgeIntensity * 0.18;
        targetBodyYaw = Math.sin(elapsed * 3.6) * 0.14 * Math.max(0.4, rodBend);
      }

      rig.lumbarSpine.rotation.x += (targetBodyPitch * 0.55 - rig.lumbarSpine.rotation.x) * spineRate;
      rig.chestGroup.rotation.x +=
        (targetBodyPitch * 0.45 + breath - rig.chestGroup.rotation.x) * spineRate;
      rig.lumbarSpine.rotation.y = 0.04 + targetBodyYaw * 0.5;
      rig.chestGroup.rotation.y = 0.04 + targetBodyYaw * 0.5;

      const activeSpinPitch = rig.lumbarSpine.rotation.x + rig.chestGroup.rotation.x;
      rig.neckGroup.rotation.set(-activeSpinPitch * 0.22 + 0.02, 0, 0);
      rig.headGroup.rotation.set(-activeSpinPitch * 0.25 + 0.03, 0, 0);

      const waitSwayY = fishingState === 'waiting' ? Math.sin(elapsed * 2.1) * 0.018 : 0;
      const pumpLiftY =
        fishingState === 'reeling' ? pumpWave * 0.15 - this.fishSurgeIntensity * 0.08 : 0;
      const pumpPullZ =
        fishingState === 'reeling' ? -pumpWave * 0.09 + this.fishSurgeIntensity * 0.07 : 0;

      const leftForeGrip = new THREE.Vector3(
        -0.02,
        0.20 + waitSwayY + pumpLiftY + castHandLiftY - castSweepPitch * 0.06,
        0.37 + pumpPullZ + castHandBackZ
      );
      let rightHandTarget: THREE.Vector3;
      if (fishingState === 'reeling') {
        const crankR = 0.082;
        rightHandTarget = new THREE.Vector3(
          0.11,
          0.16 + pumpLiftY * 0.85 + Math.sin(this.reelCrankAngle) * crankR,
          0.31 + pumpPullZ + Math.cos(this.reelCrankAngle) * crankR
        );
      } else {
        rightHandTarget = new THREE.Vector3(
          0.05,
          0.15 + waitSwayY + castHandLiftY * 0.9 - castSweepPitch * 0.04,
          0.27 + castHandBackZ
        );
      }

      this.solveArmIK(rig.leftShoulder, rig.leftForearm, leftForeGrip, -1);
      this.solveArmIK(rig.rightShoulder, rig.rightForearm, rightHandTarget, 1);
      rig.leftWrist.rotation.set(0, 0, -1.05);
      rig.rightWrist.rotation.set(0, 0, 1.05);

      this.rodGroup.visible = true;
      const quiver =
        fishingState === 'reeling'
          ? (Math.sin(elapsed * 42.0) * 0.028 + Math.cos(elapsed * 27.0) * 0.02) * rodBend
          : 0;
      const effectiveBend = rodBend + this.fishSurgeIntensity * 0.24 + this.rodTipOscillation;
      const rodLiftPitch = -castSweepPitch + pumpLiftY * 2.1;
      this.updateRodMeshSegments(effectiveBend, rodLiftPitch, quiver);

      this.anglerPivot.updateMatrixWorld(true);
      this.dynamicRodLeftGripWorld.copy(this.anglerPivot.localToWorld(leftForeGrip.clone()));
      this.dynamicRodRightGripWorld.copy(this.anglerPivot.localToWorld(rightHandTarget.clone()));
      this.currentTorsoYaw += (targetBodyYaw - this.currentTorsoYaw) * Math.min(1, dt * 10);
      this.currentTorsoPitch += (targetBodyPitch - this.currentTorsoPitch) * Math.min(1, dt * 10);

      const fishExpr: 'idle' | 'happy' | 'focused' | 'surprised' =
        fishingState === 'bite'
          ? 'surprised'
          : fishingState === 'reeling' || fishingState === 'casting'
            ? 'focused'
            : 'idle';

      this.messengerPlayer.update(
        dt,
        this.locomotionMode,
        this.locoSpeed,
        this.isJumping,
        0,
        0,
        this.dynamicRodRightGripWorld,
        this.dynamicRodLeftGripWorld,
        true,
        this.currentTorsoYaw,
        this.currentTorsoPitch,
        0,
        fishExpr,
        false,
        0,
        0,
        0,
        0,
        this.fishingCrouchBlend
      );

      this.bobberGroup.visible = true;
      this.bobberGroup.position.copy(bobberWorldPos);
      if (this.spinnerMesh.visible) {
        this.spinnerMesh.rotation.y = elapsed * 5.0;
      }

      const isTaut = fishingState === 'bite' || fishingState === 'reeling';
      const sag = isTaut ? 0.012 : fishingState === 'casting' ? 0.2 : 0.44;
      const castWhipWave = fishingState === 'casting' ? (1 - this.castWhipProgress) * 0.42 : 0;
      this.fishingLineMesh.visible = true;
      this.updateFishingLinePoints(bobberWorldPos, sag, castWhipWave);

      if (fishingState === 'bite' || fishingState === 'reeling') {
        this.gaugeGroup.visible = true;
        this.gaugeGroup.position.set(bobberWorldPos.x, 0.02, bobberWorldPos.z);
        this.biteChevrons.rotation.y = elapsed * 0.45;

        if (fishingState === 'bite') {
          this.churnFoamMesh.visible = false;
          this.biteOuterRing.visible = true;
          this.biteChevrons.visible = true;
          const pulse = 0.96 + Math.sin(elapsed * 8.0) * 0.06;
          this.biteOuterRing.scale.setScalar(pulse);
          (this.biteOuterRing.material as THREE.MeshBasicMaterial).opacity = 0.88;
          this.progressArcMesh.visible = false;
        } else {
          this.churnFoamMesh.visible = true;
          this.churnUniforms.uIntensity.value = 0.85;
          this.biteOuterRing.visible = false;
          this.biteChevrons.visible = true;
          this.progressArcMesh.visible = true;

          const clamped = Math.max(0.02, Math.min(1.0, reelProgress));
          const colCool = new THREE.Color(0xd8fbff);
          const colGold = new THREE.Color(0xffd76e);
          this.progressArcMat.color.copy(colCool).lerp(colGold, Math.min(1, clamped * 1.25));

          const targetAngle = (Math.round(clamped * 80) / 80) * Math.PI * 2;
          if (Math.abs(targetAngle - this.lastArcAngle) > 0.008) {
            this.lastArcAngle = targetAngle;
            this.progressArcMesh.geometry.dispose();
            this.progressArcMesh.geometry = new THREE.RingGeometry(
              1.02,
              1.15,
              64,
              1,
              Math.PI / 2,
              targetAngle
            );
          }
        }
      } else {
        this.gaugeGroup.visible = false;
      }
      return;
    }

    // --- B2. Authentic `https://messenger.abeto.co/` Idle Fidget, Jump, Brisk Walk, Indie-Anime Run (`Shift`) & Wading ---
    this.fishingCrouchBlend = 0;
    this.rodGroup.visible = false;
    this.fishingLineMesh.visible = false;
    this.bobberGroup.visible = false;
    this.gaugeGroup.visible = false;
    this.catchFishWorld.visible = false;

    this.onFootGroup.rotation.set(0, this.playerYaw, 0);

    this.gaitBlend += (this.locoSpeed - this.gaitBlend) * Math.min(1, dt * 12.0);
    this.jumpBlend += ((this.isJumping ? 1.0 : 0.0) - this.jumpBlend) * Math.min(1, dt * 16.0);
    this.jumpLandRecoil += (0 - this.jumpLandRecoil) * Math.min(1, dt * 8.5);

    const moveAmt = THREE.MathUtils.clamp(this.gaitBlend, 0, 1.0);
    const jogAmt = THREE.MathUtils.clamp((this.gaitBlend - 1.0) / 0.55, 0, 1.0);
    const idleAmt = (1.0 - moveAmt) * (1.0 - this.jumpBlend);
    const jBlend = this.jumpBlend;
    const landSquash = this.jumpLandRecoil;
    const wadeRatio =
      this.locomotionMode === 'wading'
        ? THREE.MathUtils.clamp(this.waterDepth / 0.52, 0.15, 1.0)
        : 0;

    // Contact ground shadow: stays planted on ground while player jumps above it (`messenger.abeto.co`)
    if (this.groundShadowMesh) {
      const jumpFade = Math.max(0.18, 1.0 - this.jumpHeight * 1.05);
      this.groundShadowMesh.position.y = -this.jumpHeight + 0.016;
      this.groundShadowMesh.scale.set(jumpFade, 1, jumpFade);
      const sMat = this.groundShadowMesh.material as THREE.MeshBasicMaterial;
      if (sMat) {
        sMat.opacity = jumpFade * 0.72;
      }
    }

    const ph = this.locoPhase;
    const sinP = Math.sin(ph);
    const cosP = Math.cos(ph);

    // Lively double-frequency stride bounce (`step_156_shot_8` contact cushion -> `step_156_shot_10` push-off!)
    const strideBounce = -Math.cos(ph * 2.0) * (0.022 + jogAmt * 0.032) * moveAmt;
    const stanceSink = (0.012 + jogAmt * 0.022 + wadeRatio * 0.014) * moveAmt + landSquash * 0.038;
    const breath = Math.sin(elapsed * 2.0) * 0.012;
    const idleBobY = Math.sin(elapsed * 2.0) * 0.004 * idleAmt;

    rig.root.rotation.set(0, 0, 0);
    rig.root.position.set(0, 0.518 - stanceSink + strideBounce + idleBobY, 0);

    // Subtle yellow hip-pouch secondary bounce & swing (`step_156_shot_10.png` & `step_239.png`)
    rig.satchelGroup.position.y =
      -0.145 +
      Math.sin(ph * 2.0 - 0.55) * (0.008 + jogAmt * 0.014) * moveAmt +
      jBlend * 0.018 -
      landSquash * 0.018;
    rig.satchelGroup.rotation.z =
      0.08 +
      Math.max(0, -Math.cos(ph * 2.0 - 0.4)) * (0.08 + jogAmt * 0.15) * moveAmt +
      jBlend * 0.06;

    // Weight shift & subtle organic sway on idle (`messenger.abeto.co` 3-5s cycle)
    const swayT = elapsed * 1.45;
    const swaySin = Math.sin(swayT);
    const swayCos = Math.cos(swayT);
    const weightShiftRoll = swaySin * 0.024 * idleAmt;
    const weightShiftYaw = swayCos * 0.018 * idleAmt;

    // Extended idle fidgets when standing still > 3.0s (`messenger.abeto.co`)
    let fidgetLookYaw = 0;
    let fidgetLookPitch = 0;
    let fidgetShoulderY = 0;
    let fidgetSpineTwist = 0;
    if (this.idleDuration > 3.0 && moveAmt < 0.1 && jBlend < 0.1) {
      const fTime = (this.idleDuration - 3.0) % 13.0;
      if (fTime < 4.2) {
        // Look left towards lake
        const u = Math.sin((fTime / 4.2) * Math.PI);
        fidgetLookYaw = u * 0.22;
        fidgetLookPitch = u * 0.06;
        fidgetSpineTwist = u * 0.04;
      } else if (fTime > 6.5 && fTime < 10.8) {
        // Look right & gentle shoulder breathe
        const u = Math.sin(((fTime - 6.5) / 4.3) * Math.PI);
        fidgetLookYaw = -u * 0.20;
        fidgetLookPitch = u * 0.05;
        fidgetShoulderY = u * 0.005;
        fidgetSpineTwist = -u * 0.035;
      }
    }

    // Pelvic counter-yaw & subtle hip sway
    const pelvisYaw = (-sinP * (0.11 + jogAmt * 0.06) * moveAmt + weightShiftYaw) * (1 - jBlend);
    const pelvisRoll = (cosP * (0.032 + wadeRatio * 0.022) * moveAmt + weightShiftRoll) * (1 - jBlend);
    rig.pelvisGroup.rotation.set(0, pelvisYaw, pelvisRoll);

    // Forward lean (~6 deg walk -> ~15 deg run -> ~8 deg mid-air leap)
    const forwardLean =
      (0.095 + jogAmt * 0.155 + wadeRatio * 0.065) * moveAmt +
      jBlend * 0.14 -
      landSquash * 0.05;
    const spineCounterYaw = sinP * (0.165 + jogAmt * 0.085) * moveAmt + fidgetSpineTwist;
    rig.lumbarSpine.rotation.set(forwardLean * 0.54, spineCounterYaw * 0.44, -pelvisRoll * 0.45);
    rig.chestGroup.rotation.set(
      forwardLean * 0.46 + breath * (0.65 + 0.35 * idleAmt),
      spineCounterYaw * 0.56,
      -pelvisRoll * 0.35
    );
    rig.chestGroup.position.y = fidgetShoulderY;

    // Steady forward gaze with idle look around & jump anticipation
    const headBouncePitch = Math.sin(ph * 2.0 - 0.45) * (0.022 + jogAmt * 0.035) * moveAmt;
    const idleLookYaw = Math.sin(elapsed * 0.65) * 0.06 * idleAmt + fidgetLookYaw;
    const idleLookPitch = -fidgetLookPitch;

    rig.neckGroup.rotation.set(
      -forwardLean * 0.40 + idleLookPitch * 0.45,
      -spineCounterYaw * 0.38 + idleLookYaw * 0.45,
      0
    );
    rig.headGroup.rotation.set(
      -forwardLean * 0.44 + headBouncePitch + idleLookPitch * 0.55,
      -spineCounterYaw * 0.48 + idleLookYaw * 0.55,
      0
    );

    // Authentic `messenger.abeto.co` Arm A-Pose, Arm Swing & Running-Leap Flared Mid-Air Pose:
    ([-1, 1] as const).forEach((side) => {
      // Left leg is +sinP, so Left arm swings with -sinP and Right arm swings with +sinP!
      const sArm = (side < 0 ? -sinP : sinP) * moveAmt;
      const foreSwing = Math.max(0, sArm);
      const backSwing = Math.max(0, -sArm);
      const wadeOut = wadeRatio * 0.055 * moveAmt;

      // Idle target (`moveAmt == 0`): relaxed ~15 deg A-pose (`step_40.png` & `step_70_shot_2.png`) passing cleanly behind the front-left hip pouch!
      const idleHx = side * (0.222 + Math.sin(elapsed * 1.5 + side * 0.4) * 0.005);
      const idleHy = -0.286 + breath * 0.20;
      const idleHz = 0.036 + Math.cos(elapsed * 1.5) * 0.008;

      // Walk (`jogAmt == 0`): relaxed low pendulum swing (`step_185_shot_3.png` & `step_185_shot_6.png`)
      const walkHx = side * (0.226 + wadeOut - foreSwing * 0.018 + backSwing * 0.008);
      const walkHy = -0.272 + wadeRatio * 0.065 + foreSwing * 0.085 + backSwing * 0.042;
      const walkHz = 0.038 + foreSwing * 0.180 - backSwing * 0.185;

      // Run (`jogAmt == 1`): crisp ~90 deg bent-elbow pump forward to chest & straight back (`step_239.png`!)
      const runHx = side * (0.214 + wadeOut - foreSwing * 0.018 + backSwing * 0.014);
      const runHy = -0.095 + foreSwing * 0.088 - backSwing * 0.068;
      const runHz = 0.055 + foreSwing * 0.198 - backSwing * 0.192;

      const activeHx = THREE.MathUtils.lerp(walkHx, runHx, jogAmt);
      const activeHy = THREE.MathUtils.lerp(walkHy, runHy, jogAmt);
      const activeHz = THREE.MathUtils.lerp(walkHz, runHz, jogAmt);

      const hx = THREE.MathUtils.lerp(idleHx, activeHx, moveAmt);
      const hy = THREE.MathUtils.lerp(idleHy, activeHy, moveAmt);
      const hz = THREE.MathUtils.lerp(idleHz, activeHz, moveAmt);

      // Airborne jump pose (`step_142_shot_4_front_3_apex.png` from `messenger.abeto.co`):
      // Both elbows bend ~45-90 deg & flare outward ~35 deg for balance; lead arm forward, trailing arm back!
      const jumpHx = side * 0.264;
      const jumpHy = side < 0 ? -0.11 : -0.16;
      const jumpHz = side < 0 ? 0.15 : -0.11;

      const finalHx = THREE.MathUtils.lerp(hx, jumpHx, jBlend);
      const finalHy = THREE.MathUtils.lerp(hy, jumpHy, jBlend) - landSquash * 0.024;
      const finalHz = THREE.MathUtils.lerp(hz, jumpHz, jBlend);

      // Elbow hint: points BACKWARD (-Z) with outward cant during walk/idle, flaring out during jump
      const elbowHint = new THREE.Vector3(
        side * (0.24 + wadeRatio * 0.10 + jBlend * 0.14),
        -0.12 - foreSwing * (0.14 + jogAmt * 0.14) + jBlend * 0.06,
        -0.96 + jBlend * 0.28
      );

      const shoulder = side < 0 ? rig.leftShoulder : rig.rightShoulder;
      const forearm = side < 0 ? rig.leftForearm : rig.rightForearm;
      const wrist = side < 0 ? rig.leftWrist : rig.rightWrist;
      this.solveArmIK(shoulder, forearm, new THREE.Vector3(finalHx, finalHy, finalHz), side, elbowHint);
      // Orient palm inward toward body & thumb cleanly on top/forward (`step_172_shot_1` & `step_239`)!
      wrist.rotation.set(0, 0, -side * 1.45);
    });

    // Authentic `messenger.abeto.co` Leg Stride, Rear Kick-Up & Airborne Running-Leap Pose:
    ([-1, 1] as const).forEach((side) => {
      const pLeg = side < 0 ? ph : ph + Math.PI;
      const s = Math.sin(pLeg); // +1 = front heel-strike, -1 = rear push-off
      const c = Math.cos(pLeg); // >0 = forward swing, <0 = planted stance

      const strideAmp = (0.50 + jogAmt * 0.24 - wadeRatio * 0.06) * moveAmt;
      const wadeSwingLift =
        Math.pow(Math.max(0, Math.cos(pLeg - 0.32)), 1.4) * wadeRatio * 0.36 * moveAmt;
      const idleKnee = 0.04 * idleAmt;

      const hipX = Math.PI / 2 - s * strideAmp - wadeSwingLift - idleKnee * 0.5;

      // Pronounced rear heel/sneaker kick-up right after push-off (`pLeg ~ -0.42`) flashing the teal outsole!
      const rearKickWave = Math.pow(Math.max(0, Math.cos(pLeg + 0.42)), 1.45);
      const swingKnee =
        rearKickWave * (0.76 + jogAmt * 0.72 + wadeRatio * 0.38) * moveAmt;
      const stanceKnee = Math.pow(Math.max(0, -c), 1.6) * (0.11 + jogAmt * 0.15) * moveAmt;
      const kneeX = idleKnee + swingKnee + stanceKnee;

      // Flat sneaker stance, crisp heel-strike dorsiflexion (-), and strong push-off / kick-up plantarflexion (+)
      const heelStrikeDorsi = Math.max(0, s - 0.32) * -0.22 * moveAmt;
      const toeOffPlantar =
        (Math.max(0, -s - 0.20) * 0.32 + rearKickWave * (0.18 + jogAmt * 0.24)) * moveAmt;
      const ankleX = -(hipX + kneeX) + heelStrikeDorsi + toeOffPlantar;

      // Airborne running-leap pose (`step_142_shot_4_front_3_apex.png` from `messenger.abeto.co`):
      // - Trailing leg (character's left leg, `side < 0`): sharp 90 deg knee bend tucking sneaker behind shorts!
      // - Leading leg (character's right leg, `side > 0`): extended forward/down with ~25 deg knee bend!
      const jumpHipX = side < 0 ? Math.PI / 2 + 0.34 : Math.PI / 2 - 0.42;
      const jumpKneeX = side < 0 ? 1.50 : 0.44;
      const jumpAnkleX = side < 0 ? -0.32 : -0.10;

      const finalHipX = THREE.MathUtils.lerp(hipX, jumpHipX, jBlend);
      const finalKneeX = THREE.MathUtils.lerp(kneeX, jumpKneeX, jBlend) + landSquash * 0.22;
      const finalAnkleX = THREE.MathUtils.lerp(ankleX, jumpAnkleX, jBlend) - landSquash * 0.12;

      const hip = side < 0 ? rig.leftHip : rig.rightHip;
      const knee = side < 0 ? rig.leftKnee : rig.rightKnee;
      const ankle = side < 0 ? rig.leftAnkle : rig.rightAnkle;

      // Hip-width stance (`side * 0.062`) + subtle ~9 deg outward sneaker toe turnout (`-side * 0.15` in idle)!
      const outwardToeRoll = -side * (0.15 * idleAmt + 0.06 * moveAmt);
      hip.rotation.set(finalHipX, side * 0.062, outwardToeRoll);
      knee.rotation.set(finalKneeX, 0, 0);
      ankle.rotation.set(finalAnkleX, 0, 0);
    });

    this.messengerPlayer.update(
      dt,
      this.locomotionMode,
      this.locoSpeed,
      this.isJumping,
      0,
      0,
      undefined,
      undefined,
      false,
      0,
      0,
      0,
      this.fallTime > 0.24
        ? 'surprised'
        : this.isClimbing || this.mantleProgress > 0 || this.landRecoveryProgress > 0
          ? 'focused'
          : 'idle',
      this.isClimbing,
      this.climbPhase,
      this.mantleProgress,
      this.fallTime,
      this.landRecoveryProgress,
      this.sitBlend
    );
  }
}
