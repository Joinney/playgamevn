import * as THREE from 'three';
import { LocomotionMode, WardrobeSelection } from '../types';

export class CustomDracoClient {
  private worker: Worker;
  private id = 0;
  private pending = new Map<number, (res: any) => void>();

  constructor() {
    this.worker = new Worker('/draco/draco_worker.js');
    this.worker.onmessage = (e) => {
      const { id, geometry, error, message } = e.data;
      const resolver = this.pending.get(id);
      if (resolver) {
        this.pending.delete(id);
        if (error) {
          console.error('Draco decode error:', message);
          resolver(null);
        } else {
          resolver(geometry);
        }
      }
    };
  }

  async load(url: string): Promise<THREE.BufferGeometry | null> {
    const res = await fetch(url);
    const buf = await res.arrayBuffer();
    const id = ++this.id;
    const rawGeom: any = await new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.worker.postMessage({ id, buffer: buf, url }, [buf]);
    });

    if (!rawGeom) return null;

    const geo = new THREE.BufferGeometry();
    if (rawGeom.userData) geo.userData = rawGeom.userData;
    if (rawGeom.index) {
      geo.setIndex(new THREE.BufferAttribute(rawGeom.index.array, 1));
    }
    for (const attr of rawGeom.attributes) {
      geo.setAttribute(attr.name, new THREE.BufferAttribute(attr.array, attr.itemSize));
    }
    return geo;
  }
}

export function createSkinAnimation(name: string, animGeo: THREE.BufferGeometry): THREE.AnimationClip {
  const fps = animGeo.userData.fps || 24;
  const frames = animGeo.userData.frames;
  const boneCount = animGeo.attributes.position.count / frames;
  const duration = frames / fps;
  const frameTime = duration / (frames - 1);
  const times = new Float32Array(frames);
  for (let i = 0; i < frames; i++) times[i] = i * frameTime;

  const tracks: THREE.KeyframeTrack[] = [];
  const props = ['position', 'quaternion', 'scale'] as const;
  for (const prop of props) {
    const attr = animGeo.attributes[prop];
    if (!attr) continue;
    const itemSize = attr.itemSize;
    for (let b = 0; b < boneCount; b++) {
      const values = new Float32Array(frames * itemSize);
      for (let f = 0; f < frames; f++) {
        for (let k = 0; k < itemSize; k++) {
          values[f * itemSize + k] = (attr.array as Float32Array)[f * boneCount * itemSize + b * itemSize + k];
        }
      }
      const trackName = `bone_${b}.${prop}`;
      if (itemSize === 4) {
        tracks.push(new THREE.QuaternionKeyframeTrack(trackName, times as any, values as any));
      } else {
        tracks.push(new THREE.VectorKeyframeTrack(trackName, times as any, values as any));
      }
    }
  }
  return new THREE.AnimationClip(name, duration, tracks);
}

export class MessengerSkinnedPlayer {
  public readonly root = new THREE.Group();
  public skeleton!: THREE.Skeleton;
  public bones: THREE.Bone[] = [];
  public restPositions: THREE.Vector3[] = [];
  public restQuaternions: THREE.Quaternion[] = [];
  public mixer!: THREE.AnimationMixer;
  public actions: Record<string, THREE.AnimationAction> = {};
  public isReady = false;

  private client = new CustomDracoClient();
  private material!: THREE.Material;
  private skinMaterial!: THREE.Material;

  public baseMesh!: THREE.SkinnedMesh;
  public hairMeshes: THREE.SkinnedMesh[] = [];
  public topMeshes: THREE.SkinnedMesh[] = [];
  public bottomMeshes: THREE.SkinnedMesh[] = [];
  public shoesMeshes: THREE.SkinnedMesh[] = [];

  // Expressive 3D Anime Face attached directly to bone_5 (head)
  private faceGroup: THREE.Group | null = null;
  private leftEyeOpen: THREE.Group | null = null;
  private rightEyeOpen: THREE.Group | null = null;
  private leftEyeHappy: THREE.Mesh | null = null;
  private rightEyeHappy: THREE.Mesh | null = null;
  private leftBrow: THREE.Mesh | null = null;
  private rightBrow: THREE.Mesh | null = null;
  private mouthSmile: THREE.Mesh | null = null;
  private mouthOpen: THREE.Mesh | null = null;
  private mouthSurprised: THREE.Mesh | null = null;
  private leftBlush: THREE.Mesh | null = null;
  private rightBlush: THREE.Mesh | null = null;
  private blinkTimer = 2.4;
  private blinkProgress = 0;

  private currentAction: THREE.AnimationAction | null = null;
  private currentActionName = '';
  private afkTimer = 0;
  private currentAfkIndex = 1;

  // Water-entry plunge & swimming animation state
  private prevMode: LocomotionMode = 'boating';
  private prevWasAirborne = false;
  private waterPlungeTimer = 0;
  private waterPlungeDuration = 0.75;
  private waterPlungeIntensity = 0;
  private swimElapsed = 0;

  constructor() {
    this.root.name = 'MessengerSkinnedPlayer';
    // Full heroic scale (~1.68m) so character, outfits, and facial expressions stand out clearly
    this.root.scale.set(1.05, 1.05, 1.05);
  }

  async load(): Promise<void> {
    const texLoader = new THREE.TextureLoader();

    // 1. Palette texture from messenger.abeto.co
    const atlasTex = await texLoader.loadAsync('/assets/avatar/atlas.png');
    atlasTex.magFilter = THREE.NearestFilter;
    atlasTex.minFilter = THREE.NearestFilter;
    atlasTex.generateMipmaps = false;
    atlasTex.colorSpace = THREE.SRGBColorSpace;

    // Soft bright 3-step anime toon gradient so shadows stay luminous and never turn muddy gray
    const makeToonGradient = (steps: number[]): THREE.DataTexture => {
      const data = new Uint8Array(steps.length * 4);
      steps.forEach((v, idx) => {
        data[idx * 4 + 0] = v;
        data[idx * 4 + 1] = v;
        data[idx * 4 + 2] = v;
        data[idx * 4 + 3] = 255;
      });
      const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.needsUpdate = true;
      return tex;
    };

    const outfitGrad = makeToonGradient([182, 224, 255]);
    const skinGrad = makeToonGradient([206, 236, 255]);

    this.material = new THREE.MeshToonMaterial({
      map: atlasTex,
      gradientMap: outfitGrad,
      emissive: new THREE.Color(0x16161a),
      emissiveIntensity: 0.16,
      side: THREE.DoubleSide
    });

    // Bright, warm, luminous anime skin material for base body (head, face, hands, legs)
    this.skinMaterial = new THREE.MeshToonMaterial({
      map: atlasTex,
      gradientMap: skinGrad,
      color: new THREE.Color(1.12, 1.05, 1.00),
      emissive: new THREE.Color(0x523426),
      emissiveIntensity: 0.24,
      side: THREE.DoubleSide
    });

    // 2. Load 22-Bone Skeleton from avatar-bones.drc
    const bonesGeo = await this.client.load('/assets/avatar/avatar-bones.drc');
    if (!bonesGeo) {
      console.error('Failed to load avatar-bones.drc');
      return;
    }

    const boneCount = bonesGeo.attributes.position.count;
    this.bones = [];
    for (let i = 0; i < boneCount; i++) {
      const b = new THREE.Bone();
      b.name = `bone_${i}`;
      b.position.fromArray(bonesGeo.attributes.position.array as Float32Array, i * 3);
      b.quaternion.fromArray(bonesGeo.attributes.quaternion.array as Float32Array, i * 4).normalize();
      b.scale.fromArray(bonesGeo.attributes.scale.array as Float32Array, i * 3);
      this.bones.push(b);
    }

    const roots: number[] = [];
    for (let i = 0; i < boneCount; i++) {
      const parentIdx = (bonesGeo.attributes.hierarchy.array as Int32Array)[i] - 1;
      if (parentIdx === -1) {
        roots.push(i);
      } else {
        this.bones[parentIdx].add(this.bones[i]);
      }
    }

    this.skeleton = new THREE.Skeleton(this.bones);
    this.restPositions = this.bones.map((b) => b.position.clone());
    this.restQuaternions = this.bones.map((b) => b.quaternion.clone());

    // 3. Helper to create and bind a SkinnedMesh sharing this exact skeleton
    const bindAccessory = (
      geo: THREE.BufferGeometry,
      visible = true,
      mat: THREE.Material = this.material
    ): THREE.SkinnedMesh => {
      geo.computeVertexNormals();
      const sm = new THREE.SkinnedMesh(geo, mat);
      sm.frustumCulled = false;
      sm.castShadow = true;
      sm.receiveShadow = true;
      sm.visible = visible;
      roots.forEach((r) => sm.add(this.skeleton.bones[r]));
      sm.bind(this.skeleton);
      sm.normalizeSkinWeights();
      this.root.add(sm);
      return sm;
    };

    // 4. Load Base Body (head, hands, calves) with luminous warm skin material
    const baseGeo = await this.client.load('/assets/avatar/accessories/base.drc');
    if (baseGeo) {
      this.baseMesh = bindAccessory(baseGeo, true, this.skinMaterial);
    }

    // 4b. Attach expressive animated 3D anime face directly to this.root (synced to bone_5 every frame
    // so it NEVER inherits hidden accessory visibility!)
    if (this.bones[5]) {
      this.buildExpressiveFace();
    }

    // 5. Load Hairs (1..7)
    for (let i = 1; i <= 7; i++) {
      try {
        const geo = await this.client.load(`/assets/avatar/accessories/hair${i}.drc`);
        if (geo) {
          this.hairMeshes.push(bindAccessory(geo, i === 1));
        }
      } catch (e) {
        console.warn(`Failed hair${i}.drc`, e);
      }
    }

    // 6. Load Tops (1..9)
    for (let i = 1; i <= 9; i++) {
      try {
        const geo = await this.client.load(`/assets/avatar/accessories/top${i}.drc`);
        if (geo) {
          this.topMeshes.push(bindAccessory(geo, i === 1));
        }
      } catch (e) {
        console.warn(`Failed top${i}.drc`, e);
      }
    }

    // 7. Load Bottoms (1..7)
    for (let i = 1; i <= 7; i++) {
      try {
        const geo = await this.client.load(`/assets/avatar/accessories/bottom${i}.drc`);
        if (geo) {
          this.bottomMeshes.push(bindAccessory(geo, i === 1));
        }
      } catch (e) {
        console.warn(`Failed bottom${i}.drc`, e);
      }
    }

    // 8. Load Shoes (1..7)
    for (let i = 1; i <= 7; i++) {
      try {
        const geo = await this.client.load(`/assets/avatar/accessories/shoes${i}.drc`);
        if (geo) {
          this.shoesMeshes.push(bindAccessory(geo, i === 1));
        }
      } catch (e) {
        console.warn(`Failed shoes${i}.drc`, e);
      }
    }

    // 9. Animations (applied via mixer to baseMesh, which drives the shared skeleton)
    const animRoot = this.baseMesh || this.topMeshes[0];
    if (animRoot) {
      this.mixer = new THREE.AnimationMixer(animRoot);

      const animNames = ['avatar-idle', 'avatar-run', 'avatar-sprint', 'avatar-air', 'avatar-afk1', 'avatar-afk2', 'avatar-afk3'];
      const animGeos = await Promise.all(animNames.map((name) => this.client.load(`/assets/avatar/${name}.drc`)));

      const nameMap: Record<string, string> = {
        'avatar-idle': 'idle',
        'avatar-run': 'run',
        'avatar-sprint': 'sprint',
        'avatar-air': 'air',
        'avatar-afk1': 'afk1',
        'avatar-afk2': 'afk2',
        'avatar-afk3': 'afk3'
      };

      animGeos.forEach((geo, i) => {
        if (geo && geo.userData?.frames) {
          const shortName = nameMap[animNames[i]];
          const clip = createSkinAnimation(shortName, geo);
          const action = this.mixer.clipAction(clip);
          if (shortName.startsWith('afk')) {
            action.setLoop(THREE.LoopOnce, 1);
            action.clampWhenFinished = true;
          } else {
            action.setLoop(THREE.LoopRepeat, Infinity);
          }
          this.actions[shortName] = action;
        }
      });

      if (this.actions['idle']) {
        this.currentAction = this.actions['idle'];
        this.currentActionName = 'idle';
        this.currentAction.play();
      }
    }

    this.isReady = true;
  }

  public setWardrobe(selection: WardrobeSelection): void {
    if (!this.isReady) return;

    const hairIdx = ((selection.hairIndex % this.hairMeshes.length) + this.hairMeshes.length) % this.hairMeshes.length;
    this.hairMeshes.forEach((m, i) => { m.visible = i === hairIdx; });

    const topIdx = ((selection.topIndex % this.topMeshes.length) + this.topMeshes.length) % this.topMeshes.length;
    this.topMeshes.forEach((m, i) => { m.visible = i === topIdx; });

    const bottomIdx = ((selection.bottomIndex % this.bottomMeshes.length) + this.bottomMeshes.length) % this.bottomMeshes.length;
    this.bottomMeshes.forEach((m, i) => { m.visible = i === bottomIdx; });

    const shoesIdx = ((selection.shoesIndex % this.shoesMeshes.length) + this.shoesMeshes.length) % this.shoesMeshes.length;
    this.shoesMeshes.forEach((m, i) => { m.visible = i === shoesIdx; });
  }

  public fadeToAction(name: string, duration = 0.22): void {
    if (!this.isReady || !this.mixer) return;
    const nextAction = this.actions[name];
    if (!nextAction || nextAction === this.currentAction) return;

    if (this.currentAction) {
      this.currentAction.fadeOut(duration);
    }
    nextAction.reset().fadeIn(duration).play();
    this.currentAction = nextAction;
    this.currentActionName = name;
  }

  /**
   * Two-Bone Analytic Inverse Kinematics (IK)
   * Solves upper arm and forearm rotations so that the wrist/hand target locks
   * with sub-millimeter precision to the target world coordinates (e.g. oar grips).
   */
  /**
   * World-transform-invariant Analytic Two-Bone IK for Messenger Skinned Arm.
   * Uses poleDirInRoot (a direction vector in character-root local space) so the
   * elbow always bends naturally outward/downward regardless of boat world position or yaw.
   */
  public solveTwoBoneIK(
    shoulder: THREE.Bone,
    elbow: THREE.Bone,
    wrist: THREE.Bone,
    targetWorld: THREE.Vector3,
    poleDirInRoot: THREE.Vector3,
    palmOffset = 0.042
  ): void {
    const L1 = elbow.position.length();
    const L2 = wrist.position.length() + palmOffset;

    const clavicle = shoulder.parent;
    if (!clavicle) return;
    clavicle.updateMatrixWorld(true);

    const S = shoulder.position.clone();
    const T = clavicle.worldToLocal(targetWorld.clone());

    const toT = T.clone().sub(S);
    const maxReach = (L1 + L2) * 0.998;
    const dist = THREE.MathUtils.clamp(toT.length(), 0.05, maxReach);
    const u = toT.clone().normalize();

    // Convert pole direction from character-root local space into clavicle local space via pure rotation
    const qRootWorld = this.root.getWorldQuaternion(new THREE.Quaternion());
    const qClavWorld = clavicle.getWorldQuaternion(new THREE.Quaternion());
    const poleDir = poleDirInRoot
      .clone()
      .normalize()
      .applyQuaternion(qRootWorld)
      .applyQuaternion(qClavWorld.invert())
      .normalize();

    let N = new THREE.Vector3().crossVectors(u, poleDir).normalize();
    if (N.lengthSq() < 0.001) N = new THREE.Vector3(0, 0, 1);

    const v = new THREE.Vector3().crossVectors(N, u).normalize();

    const cosS = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
    const sinS = Math.sqrt(Math.max(0, 1 - cosS * cosS));

    const E = S.clone().add(u.clone().multiplyScalar(L1 * cosS)).add(v.clone().multiplyScalar(L1 * sinS));
    const upperArmDir = E.clone().sub(S).normalize();

    // Rotate shoulder local +Y bone axis to upperArmDir
    shoulder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), upperArmDir);
    shoulder.updateMatrixWorld(true);
    elbow.updateMatrixWorld(true);

    // Rotate elbow local +Y bone axis to point directly from actual elbowWorld to targetWorld
    const elbowWorld = elbow.getWorldPosition(new THREE.Vector3());
    const forearmDirWorld = targetWorld.clone().sub(elbowWorld).normalize();
    const qShoulderWorld = shoulder.getWorldQuaternion(new THREE.Quaternion());
    const forearmDirInShoulder = forearmDirWorld.clone().applyQuaternion(qShoulderWorld.invert()).normalize();

    elbow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forearmDirInShoulder);
    elbow.updateMatrixWorld(true);
    wrist.updateMatrixWorld(true);
  }

  /**
   * Builds a charming, expressive 3D anime face (sparkling blinking eyes, happy ^ ^ eye arcs,
   * expressive eyebrows, soft rosy blush cheeks, and dynamic smile / surprised / open mouth)
   * attached directly to this.root and synced to bone_5 (head) every frame so it always renders!
   */
  private buildExpressiveFace(): void {
    const face = new THREE.Group();
    face.name = 'MessengerExpressiveFace';
    this.root.add(face);
    this.faceGroup = face;

    const scleraMat = new THREE.MeshBasicMaterial({ color: 0xfffdfd });
    const irisMat = new THREE.MeshBasicMaterial({ color: 0x1d1421 });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const browMat = new THREE.MeshBasicMaterial({ color: 0x261a1e });
    const mouthLineMat = new THREE.MeshBasicMaterial({ color: 0x7c2a32 });
    const mouthInsideMat = new THREE.MeshBasicMaterial({ color: 0xe85368 });
    const blushMat = new THREE.MeshBasicMaterial({
      color: 0xff7b96,
      transparent: true,
      opacity: 0.54,
      depthWrite: false
    });

    // Coordinates calibrated directly to the exposed face of base.drc BELOW hair1.drc bangs!
    // (In bone_5 local space: bangs end around y=+0.073; exposed face spans y=-0.035..+0.072, z_surface~0.115..0.123)
    const buildEye = (side: -1 | 1): { open: THREE.Group; happy: THREE.Mesh } => {
      const open = new THREE.Group();
      open.position.set(side * 0.044, 0.042, 0.124);
      open.rotation.y = side * 0.24;

      // Crisp white sclera so eyes pop clearly at any camera distance
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.0225, 12, 10), scleraMat);
      sclera.scale.set(0.95, 1.15, 0.28);
      open.add(sclera);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 12, 10), irisMat);
      pupil.position.set(0, 0, 0.0045);
      pupil.scale.set(0.88, 1.15, 0.30);
      open.add(pupil);

      const glintTop = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 8, 6), catchlightMat);
      glintTop.position.set(side * 0.0048, 0.0065, 0.0085);
      glintTop.scale.set(1, 1, 0.35);
      open.add(glintTop);

      const glintBot = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 6, 6), catchlightMat);
      glintBot.position.set(-side * 0.0045, -0.0062, 0.0082);
      glintBot.scale.set(1, 1, 0.35);
      open.add(glintBot);

      face.add(open);

      // Happy ^ ^ curved smiling eye arc
      const happyGeo = new THREE.TorusGeometry(0.020, 0.0048, 6, 12, Math.PI * 0.85);
      const happy = new THREE.Mesh(happyGeo, irisMat);
      happy.position.set(side * 0.044, 0.037, 0.126);
      happy.rotation.set(0, side * 0.24, Math.PI * 0.075);
      happy.visible = false;
      face.add(happy);

      return { open, happy };
    };

    const rightEye = buildEye(1);
    const leftEye = buildEye(-1);
    this.rightEyeOpen = rightEye.open;
    this.rightEyeHappy = rightEye.happy;
    this.leftEyeOpen = leftEye.open;
    this.leftEyeHappy = leftEye.happy;

    // Eyebrows (right below bangs edge so always visible!)
    const browGeo = new THREE.CapsuleGeometry(0.0042, 0.026, 4, 6);
    browGeo.rotateZ(Math.PI / 2);
    this.rightBrow = new THREE.Mesh(browGeo, browMat);
    this.rightBrow.position.set(0.044, 0.071, 0.123);
    this.rightBrow.rotation.y = 0.24;
    this.leftBrow = new THREE.Mesh(browGeo, browMat);
    this.leftBrow.position.set(-0.044, 0.071, 0.123);
    this.leftBrow.rotation.y = -0.24;
    face.add(this.rightBrow, this.leftBrow);

    // Rosy translucent anime blush cheeks right under the eyes
    const blushGeo = new THREE.CircleGeometry(0.023, 14);
    this.rightBlush = new THREE.Mesh(blushGeo, blushMat);
    this.rightBlush.position.set(0.068, 0.015, 0.118);
    this.rightBlush.scale.set(1.28, 0.72, 1);
    this.rightBlush.rotation.y = 0.46;

    this.leftBlush = new THREE.Mesh(blushGeo, blushMat);
    this.leftBlush.position.set(-0.068, 0.015, 0.118);
    this.leftBlush.scale.set(1.28, 0.72, 1);
    this.leftBlush.rotation.y = -0.46;
    face.add(this.rightBlush, this.leftBlush);

    // Mouth variants on lower face (y = -0.005, z = 0.129 cleanly outside nose/chin maxZ!)
    // 1. Gentle warm smile arc
    const smileGeo = new THREE.TorusGeometry(0.020, 0.0042, 6, 12, Math.PI * 0.76);
    this.mouthSmile = new THREE.Mesh(smileGeo, mouthLineMat);
    this.mouthSmile.position.set(0, 0.002, 0.130);
    this.mouthSmile.rotation.z = Math.PI + Math.PI * 0.12;
    face.add(this.mouthSmile);

    // 2. Joyful open laugh mouth (when catching a fish!)
    const openGeo = new THREE.CircleGeometry(0.022, 14, Math.PI, Math.PI);
    this.mouthOpen = new THREE.Mesh(openGeo, mouthInsideMat);
    this.mouthOpen.position.set(0, 0.001, 0.131);
    this.mouthOpen.visible = false;
    face.add(this.mouthOpen);

    // 3. Cute surprised 'O' mouth (fish bite or water plunge!)
    const surpGeo = new THREE.SphereGeometry(0.014, 10, 8);
    this.mouthSurprised = new THREE.Mesh(surpGeo, mouthInsideMat);
    this.mouthSurprised.position.set(0, -0.006, 0.130);
    this.mouthSurprised.scale.set(0.88, 1.15, 0.35);
    this.mouthSurprised.visible = false;
    face.add(this.mouthSurprised);
  }

  private updateFaceExpression(
    dt: number,
    expression: 'idle' | 'happy' | 'focused' | 'surprised'
  ): void {
    if (!this.faceGroup) return;

    // Natural periodic eye blinking every 2.5 - 4.5s
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkProgress += dt * 13.0;
      if (this.blinkProgress >= Math.PI) {
        this.blinkProgress = 0;
        this.blinkTimer = 2.4 + Math.random() * 2.4;
      }
    }
    const blinkSquash = Math.max(0.08, 1 - Math.sin(this.blinkProgress) * 0.94);

    const isHappy = expression === 'happy';
    const isSurprised = expression === 'surprised';
    const isFocused = expression === 'focused';

    if (this.leftEyeOpen && this.rightEyeOpen && this.leftEyeHappy && this.rightEyeHappy) {
      this.leftEyeOpen.visible = !isHappy;
      this.rightEyeOpen.visible = !isHappy;
      this.leftEyeHappy.visible = isHappy;
      this.rightEyeHappy.visible = isHappy;

      const eyeScaleY = isSurprised ? 1.18 : isFocused ? 0.88 * blinkSquash : blinkSquash;
      this.leftEyeOpen.scale.set(1, eyeScaleY, 1);
      this.rightEyeOpen.scale.set(1, eyeScaleY, 1);
    }

    if (this.leftBrow && this.rightBrow) {
      const browY = isSurprised ? 0.079 : isHappy ? 0.076 : isFocused ? 0.067 : 0.071;
      this.leftBrow.position.y = browY;
      this.rightBrow.position.y = browY;
      this.leftBrow.rotation.z = isFocused ? -0.20 : isHappy ? 0.14 : isSurprised ? 0.18 : 0.04;
      this.rightBrow.rotation.z = isFocused ? 0.20 : isHappy ? -0.14 : isSurprised ? -0.18 : -0.04;
    }

    if (this.mouthSmile && this.mouthOpen && this.mouthSurprised) {
      this.mouthSmile.visible = !isHappy && !isSurprised;
      this.mouthOpen.visible = isHappy;
      this.mouthSurprised.visible = isSurprised;
      if (isFocused) {
        this.mouthSmile.scale.set(0.85, 0.72, 1);
      } else {
        this.mouthSmile.scale.set(1.05, 1.0, 1);
      }
    }

    if (this.leftBlush && this.rightBlush) {
      const mat = this.leftBlush.material as THREE.MeshBasicMaterial;
      mat.opacity = isHappy ? 0.62 : isSurprised ? 0.52 : 0.42;
    }
  }

  public update(
    dt: number,
    mode: LocomotionMode,
    locoSpeed: number,
    isJumping: boolean,
    oarPhase: number,
    oarActivity: number,
    rightHandTargetWorld?: THREE.Vector3,
    leftHandTargetWorld?: THREE.Vector3,
    isFishing = false,
    torsoYaw = 0,
    torsoPitch = 0,
    pelvisYaw = 0,
    expression: 'idle' | 'happy' | 'focused' | 'surprised' = 'idle'
  ): void {
    if (!this.isReady || this.bones.length < 22) return;

    // Detect water-entry plunge (jumping off boat, falling off dock/land, or wading into deep water)
    if (mode === 'swimming' && this.prevMode !== 'swimming') {
      const bigDrop = this.prevMode === 'boating' || this.prevMode === 'onFoot' || this.prevWasAirborne;
      this.waterPlungeDuration = bigDrop ? 0.78 : 0.42;
      this.waterPlungeTimer = this.waterPlungeDuration;
      this.waterPlungeIntensity = bigDrop ? 1.0 : 0.35;
    }
    this.prevMode = mode;
    this.prevWasAirborne = isJumping;

    // Override facial expression with surprised/focused when plunging into water or swimming fast
    const activeExpr: 'idle' | 'happy' | 'focused' | 'surprised' =
      this.waterPlungeTimer > 0.15
        ? 'surprised'
        : mode === 'swimming' && locoSpeed > 0.6
          ? 'focused'
          : expression;
    this.updateFaceExpression(dt, activeExpr);

    if (mode === 'boating') {
      // -------------------------------------------------------------
      // BOATING: Seated firmly on bench with authentic rowing / fishing IK
      // -------------------------------------------------------------
      if (this.mixer) {
        this.mixer.stopAllAction();
      }

      // Biomechanical rowing stroke:
      // strokeSin < 0: handles push forward towards bow -> torso & hips reach forward (+pitch, +z)
      // strokeSin > 0: handles pull backward towards stern -> torso & hips lean backward (-pitch, -z)
      const strokeSin = Math.sin(oarPhase);
      const rowPitch = -strokeSin * 0.32 * oarActivity;
      const surgeZ = -strokeSin * 0.045 * oarActivity;

      // Full 360-degree bench swivel: rotate root (pelvis + thighs + knees + shoes) by pelvisYaw
      // and scoot seat smoothly across the bench so legs clear the front edge at 0 deg and drop
      // cleanly into the aft footwell when facing 180 deg astern!
      const benchSeatZ = -0.070 + Math.cos(pelvisYaw) * 0.055;
      const activeZ = isFishing || Math.abs(pelvisYaw) > 0.02 ? benchSeatZ : -0.015 + surgeZ;
      this.root.position.set(0, -0.37, activeZ);
      this.root.rotation.set(0, pelvisYaw, 0);

      // 1. Pelvis (bone_0): Pitch slightly backward (-0.12 rad) so skirt sits on bench thwart
      if (this.restPositions[0]) {
        this.bones[0].position.copy(this.restPositions[0]);
      }
      if (this.restQuaternions[0]) {
        const qPelvis = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.12);
        this.bones[0].quaternion.copy(this.restQuaternions[0]).multiply(qPelvis);
      }

      // Torso & head (only natural anatomical spine twist, never 180-deg owl twist!)
      const safeSpineYaw = THREE.MathUtils.clamp(torsoYaw, -0.42, 0.42);
      if (isFishing) {
        this.bones[1].rotation.set(torsoPitch * 0.45, safeSpineYaw * 0.40, 0);
        this.bones[2].rotation.set(torsoPitch * 0.35, safeSpineYaw * 0.35, 0);
        this.bones[3].rotation.set(torsoPitch * 0.20, safeSpineYaw * 0.25, 0);
        this.bones[4].rotation.set(-torsoPitch * 0.20, 0, 0);
        this.bones[5].rotation.set(-torsoPitch * 0.20, 0, 0);
      } else {
        this.bones[1].rotation.set(rowPitch * 0.55, safeSpineYaw * 0.40, 0);
        this.bones[2].rotation.set(rowPitch * 0.25, safeSpineYaw * 0.35, 0);
        this.bones[3].rotation.set(rowPitch * 0.20, safeSpineYaw * 0.25, 0);
        this.bones[4].rotation.set(-rowPitch * 0.35, 0, 0);
        this.bones[5].rotation.set(-rowPitch * 0.35, 0, 0);
      }

      // Reset clavicles to exact rest quaternions so shoulder IK has a clean, reliable frame
      if (this.restQuaternions[6]) this.bones[6].quaternion.copy(this.restQuaternions[6]);
      if (this.restQuaternions[10]) this.bones[10].quaternion.copy(this.restQuaternions[10]);

      // 2. Thighs (bone_14 = Right Hip, bone_18 = Left Hip):
      // Rotate -1.50 rad (~86 deg) around X to project thighs forward horizontally on the bench,
      // with subtle natural leg straddle when swiveling sideways across the bench (+-90 deg)!
      if (this.restQuaternions[14] && this.restQuaternions[18]) {
        const straddleSplay = Math.pow(Math.sin(pelvisYaw), 2.0) * 0.28;
        const qHipR = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.50, 0, -straddleSplay, 'XYZ'));
        const qHipL = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.50, 0, straddleSplay, 'XYZ'));
        this.bones[14].quaternion.copy(this.restQuaternions[14]).multiply(qHipR);
        this.bones[18].quaternion.copy(this.restQuaternions[18]).multiply(qHipL);
      }

      // 3. Calves / Knees (bone_15 = Right Knee, bone_19 = Left Knee):
      // Rotate +1.55 rad (~89 deg) around X to drop calves straight down (-Y) toward the floorboards!
      if (this.restQuaternions[15] && this.restQuaternions[19]) {
        const qKnee = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.55);
        this.bones[15].quaternion.copy(this.restQuaternions[15]).multiply(qKnee);
        this.bones[19].quaternion.copy(this.restQuaternions[19]).multiply(qKnee);
      }

      // 4. Feet / Ankles (bone_16 = Right Ankle, bone_20 = Left Ankle):
      // Rest flat on the boat floorboards
      if (this.restQuaternions[16] && this.restQuaternions[20]) {
        const qAnkle = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.15);
        this.bones[16].quaternion.copy(this.restQuaternions[16]).multiply(qAnkle);
        this.bones[20].quaternion.copy(this.restQuaternions[20]).multiply(qAnkle);
      }
      if (this.restQuaternions[17] && this.restQuaternions[21]) {
        this.bones[17].quaternion.copy(this.restQuaternions[17]);
        this.bones[21].quaternion.copy(this.restQuaternions[21]);
      }

      // Two-Bone Analytic IK locking both palms onto oar handles / rod grips
      this.root.updateMatrixWorld(true);
      if (rightHandTargetWorld && leftHandTargetWorld) {
        const rightPole = isFishing
          ? new THREE.Vector3(0.45, -0.80, -0.15)
          : new THREE.Vector3(0.55, -0.70, -0.20);
        const leftPole = isFishing
          ? new THREE.Vector3(-0.45, -0.80, -0.15)
          : new THREE.Vector3(-0.55, -0.70, -0.20);

        this.solveTwoBoneIK(this.bones[7], this.bones[8], this.bones[9], rightHandTargetWorld, rightPole);
        this.solveTwoBoneIK(this.bones[11], this.bones[12], this.bones[13], leftHandTargetWorld, leftPole);

        if (isFishing) {
          this.bones[9].rotation.set(0.12, 0.0, 0.45);
          this.bones[13].rotation.set(0.12, 0.0, -0.45);
        } else {
          // Wrists angled naturally wrapping around cylindrical wooden handles
          this.bones[9].rotation.set(0.22, 0.0, 0.18);
          this.bones[13].rotation.set(0.22, 0.0, -0.18);
        }
      }
    } else if (mode === 'swimming') {
      // -------------------------------------------------------------
      // SWIMMING: Water-entry plunge splash + buoyant treading + breaststroke!
      // (`oarPhase` carries swim stroke phase, `oarActivity` carries swimProneBlend 0..1)
      // -------------------------------------------------------------
      if (this.mixer) {
        this.mixer.stopAllAction();
      }

      this.swimElapsed += dt;
      const swimPhase = oarPhase;
      const prone = THREE.MathUtils.clamp(oarActivity, 0, 1);
      const sprintBoost = THREE.MathUtils.clamp((locoSpeed - 1.0) / 0.55, 0, 1);
      const cyc = (((swimPhase / (Math.PI * 2)) % 1) + 1) % 1;
      const strokeSurge = Math.sin(cyc * Math.PI * 2 - 0.55);

      // 1. Water-entry plunge dip & buoyant rebound when falling/jumping into water
      let plungeDipY = 0;
      let plungePitch = 0;
      let plungeBlend = 0;
      let plungeProgress = 1;
      if (this.waterPlungeTimer > 0) {
        this.waterPlungeTimer = Math.max(0, this.waterPlungeTimer - dt);
        plungeProgress = 1 - this.waterPlungeTimer / Math.max(0.01, this.waterPlungeDuration);
        const envelope = Math.sin(plungeProgress * Math.PI);
        plungeBlend = envelope * this.waterPlungeIntensity;
        // Plunge underwater on impact, then buoyantly pop back up to the waterline
        plungeDipY = -envelope * 0.44 * (1 - plungeProgress * 0.35) * this.waterPlungeIntensity;
        plungePitch = Math.sin(plungeProgress * Math.PI * 1.15) * 0.36 * this.waterPlungeIntensity;
      }

      // 2. Root waterline height & prone tilt (calibrated for scale = 1.05 so face & hair stay dry!)
      const treadY = -1.27 + Math.sin(this.swimElapsed * 2.3) * 0.032;
      const proneY = -0.47 + strokeSurge * (0.052 + sprintBoost * 0.018);
      const rootY = THREE.MathUtils.lerp(treadY, proneY, prone) + plungeDipY;
      const rootZ = -0.54 * prone;

      const treadPitch = 0.18 + Math.sin(this.swimElapsed * 1.8) * 0.03;
      const pronePitch = 1.14 - strokeSurge * 0.11;
      const rootPitch = THREE.MathUtils.lerp(treadPitch, pronePitch, prone) + plungePitch;
      const swimRoll = Math.sin(swimPhase * 0.5) * 0.055 * prone;

      this.root.position.set(0, rootY, rootZ);
      this.root.rotation.set(rootPitch, 0, swimRoll);

      // 3. Pelvis & Spine + Head counter-pitch so face looks forward above the waves
      if (this.restPositions[0]) {
        this.bones[0].position.copy(this.restPositions[0]);
      }
      if (this.restQuaternions[0]) {
        const qPelvis = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          Math.sin(swimPhase) * 0.05 * prone
        );
        this.bones[0].quaternion.copy(this.restQuaternions[0]).multiply(qPelvis);
      }

      const spineArch = -0.10 * prone;
      this.bones[1].rotation.set(spineArch * 0.45, 0, 0);
      this.bones[2].rotation.set(spineArch * 0.35, 0, 0);
      this.bones[3].rotation.set(spineArch * 0.20 + Math.sin(this.swimElapsed * 2.4) * 0.015, 0, 0);

      // Counter-pitch neck & head upward so chin and eyes stay cleanly above the water surface
      const headCounterPitch = -(rootPitch + spineArch) * 0.46;
      const idleLookYaw = (1 - prone) * Math.sin(this.swimElapsed * 0.85) * 0.16;
      this.bones[4].rotation.set(headCounterPitch * 0.48, idleLookYaw * 0.45, 0);
      this.bones[5].rotation.set(headCounterPitch * 0.52, idleLookYaw * 0.55, 0);

      // Reset clavicles to rest pose for clean shoulder IK
      if (this.restQuaternions[6]) this.bones[6].quaternion.copy(this.restQuaternions[6]);
      if (this.restQuaternions[10]) this.bones[10].quaternion.copy(this.restQuaternions[10]);

      // 4. Legs: Treading water alternating kick <-> Breaststroke frog kick + plunge splash kick
      let frogChamber = 0;
      if (cyc > 0.52 && cyc < 0.84) {
        frogChamber = Math.sin(((cyc - 0.52) / 0.32) * Math.PI);
      }

      ([1, -1] as const).forEach((side) => {
        // side = +1 -> Right leg (bone_14/15/16/17), side = -1 -> Left leg (bone_18/19/20/21)
        const hipIdx = side > 0 ? 14 : 18;
        const kneeIdx = side > 0 ? 15 : 19;
        const ankleIdx = side > 0 ? 16 : 20;
        const toeIdx = side > 0 ? 17 : 21;

        const treadWave = Math.sin(this.swimElapsed * 4.2 + (side > 0 ? 0 : Math.PI));
        const treadHipX = -0.30 - treadWave * 0.28;
        const treadKneeX = 0.55 + Math.max(0, -treadWave) * 0.38;
        const treadAnkleX = 0.22 + treadWave * 0.18;

        const flutter = Math.sin(swimPhase * 2.0 + (side > 0 ? 0 : Math.PI)) * 0.16 * (0.35 + sprintBoost);
        const swimHipX = -frogChamber * 0.58 + (1 - frogChamber) * 0.08 + flutter;
        const swimKneeX = 0.14 + frogChamber * 1.15 + Math.max(0, -flutter) * 0.28;
        const swimSplayZ = -side * frogChamber * 0.34;
        const swimAnkleX = THREE.MathUtils.lerp(0.32, -0.35, frogChamber);

        const plungeKick =
          plungeBlend * Math.sin(plungeProgress * Math.PI * 4.0 + (side > 0 ? 0 : Math.PI)) * 0.45;

        const finalHipX = THREE.MathUtils.lerp(treadHipX, swimHipX, prone) + plungeKick;
        const finalKneeX = THREE.MathUtils.lerp(treadKneeX, swimKneeX, prone) + Math.abs(plungeKick) * 0.6;
        const finalAnkleX = THREE.MathUtils.lerp(treadAnkleX, swimAnkleX, prone);

        if (this.restQuaternions[hipIdx]) {
          const qHip = new THREE.Quaternion().setFromEuler(
            new THREE.Euler(finalHipX, 0, swimSplayZ * prone, 'XYZ')
          );
          this.bones[hipIdx].quaternion.copy(this.restQuaternions[hipIdx]).multiply(qHip);
        }
        if (this.restQuaternions[kneeIdx]) {
          const qKnee = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), finalKneeX);
          this.bones[kneeIdx].quaternion.copy(this.restQuaternions[kneeIdx]).multiply(qKnee);
        }
        if (this.restQuaternions[ankleIdx]) {
          const qAnkle = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), finalAnkleX);
          this.bones[ankleIdx].quaternion.copy(this.restQuaternions[ankleIdx]).multiply(qAnkle);
        }
        if (this.restQuaternions[toeIdx]) {
          this.bones[toeIdx].quaternion.copy(this.restQuaternions[toeIdx]);
        }
      });

      // 5. Arms: Two-Bone IK blending upright sculling <-> 3-phase breaststroke <-> plunge reaction!
      this.root.updateMatrixWorld(true);
      const scullT = this.swimElapsed * 3.3;

      ([1, -1] as const).forEach((side) => {
        const shoulder = side > 0 ? this.bones[7] : this.bones[11];
        const elbow = side > 0 ? this.bones[8] : this.bones[12];
        const wrist = side > 0 ? this.bones[9] : this.bones[13];

        // Upright treading figure-8 sculling in unscaled character-root space
        const scullLocal = new THREE.Vector3(
          side * (0.28 + Math.sin(scullT + (side > 0 ? 0.55 : 0)) * 0.13),
          1.04 + Math.cos(scullT * 2.0) * 0.05,
          0.26 + Math.cos(scullT) * 0.09
        );

        // Breaststroke 3-phase keyframe path in unscaled character-root space (+Y forward, +Z down)
        let bx = side * 0.10;
        let by = 1.65;
        let bz = 0.12;
        if (cyc < 0.30) {
          const u = cyc / 0.30;
          const e = Math.sin(u * Math.PI * 0.5);
          bx = side * THREE.MathUtils.lerp(0.12, 0.09, e);
          by = THREE.MathUtils.lerp(1.30, 1.72, e);
          bz = THREE.MathUtils.lerp(0.24, 0.10, e);
        } else if (cyc < 0.68) {
          const u = (cyc - 0.30) / 0.38;
          const wide = Math.sin(u * Math.PI);
          bx = side * (0.09 + wide * 0.42 + u * 0.16);
          by = THREE.MathUtils.lerp(1.72, 1.05, u);
          bz = 0.10 + wide * 0.14 + u * 0.12;
        } else {
          const u = (cyc - 0.68) / 0.32;
          const e = u * u * (3 - 2 * u);
          bx = side * THREE.MathUtils.lerp(0.25, 0.12, e);
          by = THREE.MathUtils.lerp(1.05, 1.30, e);
          bz = THREE.MathUtils.lerp(0.22, 0.24, e);
        }
        const strokeLocal = new THREE.Vector3(bx, by, bz);
        const handLocal = scullLocal.lerp(strokeLocal, prone);

        // Blend splash-entry plunge arm reaction (throw arms up/wide on impact, then press down to resurface)
        if (plungeBlend > 0.01) {
          const plungeHand =
            plungeProgress < 0.45
              ? new THREE.Vector3(side * 0.46, 1.48, 0.12)
              : new THREE.Vector3(side * 0.42, 1.02, 0.18);
          handLocal.lerp(plungeHand, plungeBlend);
        }

        const handTargetWorld = this.root.localToWorld(handLocal);
        const swimPole = new THREE.Vector3(side * 0.65, -0.35, -0.45);
        this.solveTwoBoneIK(shoulder, elbow, wrist, handTargetWorld, swimPole, 0.03);
        wrist.rotation.set(-0.18, 0, side * 0.38);
      });
    } else {
      // -------------------------------------------------------------
      // ON FOOT: Running, sprinting, jumping in air, idle & AFK fidgets OR Fishing
      // -------------------------------------------------------------
      this.root.position.set(0, 0, 0);
      this.root.rotation.set(0, 0, 0);

      if (isFishing) {
        if (this.mixer) {
          this.mixer.stopAllAction();
        }

        if (this.restPositions[0]) this.bones[0].position.copy(this.restPositions[0]);
        if (this.restQuaternions[0]) this.bones[0].quaternion.copy(this.restQuaternions[0]);

        this.bones[1].rotation.set(torsoPitch * 0.45, torsoYaw * 0.40, 0);
        this.bones[2].rotation.set(torsoPitch * 0.35, torsoYaw * 0.35, 0);
        this.bones[3].rotation.set(torsoPitch * 0.20, torsoYaw * 0.25, 0);
        this.bones[4].rotation.set(-torsoPitch * 0.20, 0, 0);
        this.bones[5].rotation.set(-torsoPitch * 0.20, 0, 0);

        // Athletic standing stance for fishing:
        if (this.restQuaternions[14] && this.restQuaternions[18]) {
          const qHipR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.15);
          const qHipL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.05);
          this.bones[14].quaternion.copy(this.restQuaternions[14]).multiply(qHipR);
          this.bones[18].quaternion.copy(this.restQuaternions[18]).multiply(qHipL);
        }
        if (this.restQuaternions[15] && this.restQuaternions[19]) {
          const qKneeR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.25);
          const qKneeL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.05);
          this.bones[15].quaternion.copy(this.restQuaternions[15]).multiply(qKneeR);
          this.bones[19].quaternion.copy(this.restQuaternions[19]).multiply(qKneeL);
        }
        if (this.restQuaternions[16] && this.restQuaternions[20]) {
          this.bones[16].quaternion.copy(this.restQuaternions[16]);
          this.bones[20].quaternion.copy(this.restQuaternions[20]);
        }
        if (this.restQuaternions[17] && this.restQuaternions[21]) {
          this.bones[17].quaternion.copy(this.restQuaternions[17]);
          this.bones[21].quaternion.copy(this.restQuaternions[21]);
        }

        if (this.restQuaternions[6]) this.bones[6].quaternion.copy(this.restQuaternions[6]);
        if (this.restQuaternions[10]) this.bones[10].quaternion.copy(this.restQuaternions[10]);

        this.root.updateMatrixWorld(true);
        if (rightHandTargetWorld && leftHandTargetWorld) {
          this.solveTwoBoneIK(
            this.bones[7],
            this.bones[8],
            this.bones[9],
            rightHandTargetWorld,
            new THREE.Vector3(0.45, -0.80, -0.15)
          );
          this.solveTwoBoneIK(
            this.bones[11],
            this.bones[12],
            this.bones[13],
            leftHandTargetWorld,
            new THREE.Vector3(-0.45, -0.80, -0.15)
          );
          this.bones[9].rotation.set(0.12, 0.0, 0.45);
          this.bones[13].rotation.set(0.12, 0.0, -0.45);
        }
      } else if (isJumping) {
        this.fadeToAction('air', 0.12);
        this.afkTimer = 0;
      } else if (locoSpeed > 0.08) {
        this.afkTimer = 0;
        if (locoSpeed > 0.72 && this.actions['sprint']) {
          this.fadeToAction('sprint', 0.18);
          this.actions['sprint'].timeScale = Math.max(0.8, locoSpeed * 1.15);
        } else if (this.actions['run']) {
          this.fadeToAction('run', 0.18);
          this.actions['run'].timeScale = Math.max(0.6, locoSpeed * 1.25);
        }
      } else {
        // Standing still: Idle breathing + standing long AFK fidgets
        this.afkTimer += dt;
        if (this.afkTimer > 8.0) {
          const afkKey = `afk${this.currentAfkIndex}`;
          if (this.actions[afkKey]) {
            this.fadeToAction(afkKey, 0.3);
            if (this.actions[afkKey].getClip().duration - this.actions[afkKey].time < 0.15) {
              this.afkTimer = 0;
              this.currentAfkIndex = (this.currentAfkIndex % 3) + 1;
              this.fadeToAction('idle', 0.3);
            }
          } else {
            this.fadeToAction('idle', 0.25);
          }
        } else {
          this.fadeToAction('idle', 0.25);
        }
      }

      if (!isFishing && this.mixer) {
        this.mixer.update(dt);
      }
    }

    // Sync expressive 3D face (child of always-visible this.root) to bone_5 (head bone) every frame!
    if (this.faceGroup && this.bones[5]) {
      this.root.updateMatrixWorld(true);
      const invRoot = this.root.matrixWorld.clone().invert();
      const headLocalMat = invRoot.multiply(this.bones[5].matrixWorld);
      headLocalMat.decompose(this.faceGroup.position, this.faceGroup.quaternion, this.faceGroup.scale);
    }
  }
}
