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

  public update(
    dt: number,
    mode: LocomotionMode,
    locoSpeed: number,
    isJumping: boolean,
    oarPhase: number,
    oarActivity: number
  ): void {
    if (!this.isReady || this.bones.length < 22) return;

    if (mode === 'boating') {
      // -------------------------------------------------------------
      // BOATING: Seated on bench, natural rowing strokes
      // -------------------------------------------------------------
      if (this.mixer) {
        this.mixer.stopAllAction();
      }

      this.root.position.set(0, 0.44, -0.09);
      this.root.rotation.set(0, 0, 0);

      // Pelvis
      this.bones[0].position.set(0, 0, 0);
      this.bones[0].rotation.set(0, 0, 0);

      // Spine & chest lean with oars
      const rowLean = Math.sin(oarPhase) * oarActivity;
      this.bones[1].rotation.set(-rowLean * 0.32, 0, 0);
      this.bones[3].rotation.set(-rowLean * 0.24, 0, 0);

      // Thighs bend forward 90 degrees onto wooden bench
      this.bones[15].rotation.set(-1.46, -0.12, 0);
      this.bones[19].rotation.set(-1.46, 0.12, 0);

      // Calves bend down 90 degrees toward floor
      this.bones[16].rotation.set(1.42, 0, 0);
      this.bones[20].rotation.set(1.42, 0, 0);

      // Feet flat on bottom planks
      this.bones[17].rotation.set(-0.25, 0, 0);
      this.bones[21].rotation.set(-0.25, 0, 0);

      // Arms rowing: follow oar strokes
      const armRowPitch = Math.sin(oarPhase) * 0.45 * oarActivity;
      const armRowYaw = Math.cos(oarPhase) * 0.28 * oarActivity;

      this.bones[7].rotation.set(-0.85 + armRowPitch, -0.32 - armRowYaw, 0.24);
      this.bones[11].rotation.set(-0.85 + armRowPitch, 0.32 + armRowYaw, -0.24);

      this.bones[8].rotation.set(-0.55 - armRowPitch * 0.5, 0, 0);
      this.bones[12].rotation.set(-0.55 - armRowPitch * 0.5, 0, 0);

      this.bones[9].rotation.set(-0.20, 0, 0);
      this.bones[13].rotation.set(-0.20, 0, 0);
    } else {
      // -------------------------------------------------------------
      // ON FOOT: Running, sprinting, jumping in air, idle & AFK fidgets
      // -------------------------------------------------------------
      this.root.position.set(0, 0, 0);
      this.root.rotation.set(0, 0, 0);

      if (isJumping) {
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

      if (this.mixer) {
        this.mixer.update(dt);
      }
    }
  }
}
