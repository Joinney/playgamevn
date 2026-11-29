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

  public baseMesh!: THREE.SkinnedMesh;
  public hairMeshes: THREE.SkinnedMesh[] = [];
  public topMeshes: THREE.SkinnedMesh[] = [];
  public bottomMeshes: THREE.SkinnedMesh[] = [];
  public shoesMeshes: THREE.SkinnedMesh[] = [];

  private currentAction: THREE.AnimationAction | null = null;
  private currentActionName = '';
  private afkTimer = 0;
  private currentAfkIndex = 1;

  constructor() {
    this.root.name = 'MessengerSkinnedPlayer';
    // Match the scale of our boat and environment (height ~1.08m)
    this.root.scale.set(0.67, 0.67, 0.67);
  }

  async load(): Promise<void> {
    const texLoader = new THREE.TextureLoader();

    // 1. Palette texture from messenger.abeto.co
    const atlasTex = await texLoader.loadAsync('/assets/avatar/atlas.png');
    atlasTex.magFilter = THREE.NearestFilter;
    atlasTex.minFilter = THREE.NearestFilter;
    atlasTex.generateMipmaps = false;
    atlasTex.colorSpace = THREE.SRGBColorSpace;

    // Use MeshToonMaterial with slight ambient emission for vibrant anime cel look
    this.material = new THREE.MeshToonMaterial({
      map: atlasTex,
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
    const bindAccessory = (geo: THREE.BufferGeometry, visible = true): THREE.SkinnedMesh => {
      geo.computeVertexNormals();
      const sm = new THREE.SkinnedMesh(geo, this.material);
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

    // 4. Load Base Body (head, hands, calves)
    const baseGeo = await this.client.load('/assets/avatar/accessories/base.drc');
    if (baseGeo) {
      this.baseMesh = bindAccessory(baseGeo, true);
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
    pelvisYaw = 0
  ): void {
    if (!this.isReady || this.bones.length < 22) return;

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
      this.root.position.set(0, -0.06, activeZ);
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
  }
}
