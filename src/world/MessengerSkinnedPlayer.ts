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
  private eyeMaterial!: THREE.Material;

  public baseMesh!: THREE.SkinnedMesh;
  public hairMeshes: THREE.SkinnedMesh[] = [];
  private customBackwardCapHair: THREE.Group | null = null;
  private customCapBaseHairMesh: THREE.SkinnedMesh | null = null;
  public topMeshes: THREE.SkinnedMesh[] = [];
  private top1DecalMeshes: THREE.SkinnedMesh[] = [];
  public bottomMeshes: THREE.SkinnedMesh[] = [];
  public shoesMeshes: THREE.SkinnedMesh[] = [];

  // Native UV-mapped animated anime eye texture (renders directly on base.drc's exact eye triangles!)
  private eyeCanvas: HTMLCanvasElement | null = null;
  private eyeCtx: CanvasRenderingContext2D | null = null;
  private sitElapsed = 0;
  private smoothPelvisYaw = 0;
  private eyeTex: THREE.CanvasTexture | null = null;
  private lastEyeKey = '';
  private blinkTimer = 2.2;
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

    // 1. Palette textures from messenger.abeto.co:
    //    - `atlasTex` (outfits, hair, shoes): boosted saturation & contrast for rich, vibrant colors
    //    - `skinAtlasTex` (baseMesh only): warm Vietnamese golden-honey skin + natural dark brown/black eyes!
    const rawAtlas = await texLoader.loadAsync('/assets/avatar/atlas.png');
    let atlasTex: THREE.Texture = rawAtlas;
    let skinAtlasTex: THREE.Texture = rawAtlas;
    try {
      const img = rawAtlas.image as HTMLImageElement;
      if (img && img.width > 0 && img.height > 0) {
        // A. Rich saturated palette for outfits, hair & shoes
        const cOutfit = document.createElement('canvas');
        cOutfit.width = img.width;
        cOutfit.height = img.height;
        const ctxO = cOutfit.getContext('2d');
        if (ctxO) {
          ctxO.drawImage(img, 0, 0);
          const imgData = ctxO.getImageData(0, 0, cOutfit.width, cOutfit.height);
          const d = imgData.data;
          const satBoost = 1.42;
          const gamma = 1.16;
          for (let i = 0; i < d.length; i += 4) {
            let r = Math.pow(d[i] / 255, gamma);
            let g = Math.pow(d[i + 1] / 255, gamma);
            let b = Math.pow(d[i + 2] / 255, gamma);
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            r = THREE.MathUtils.clamp(lum + (r - lum) * satBoost, 0, 1);
            g = THREE.MathUtils.clamp(lum + (g - lum) * satBoost, 0, 1);
            b = THREE.MathUtils.clamp(lum + (b - lum) * satBoost, 0, 1);
            d[i] = Math.round(r * 255);
            d[i + 1] = Math.round(g * 255);
            d[i + 2] = Math.round(b * 255);
          }
          ctxO.putImageData(imgData, 0, 0);
          atlasTex = new THREE.CanvasTexture(cOutfit);
        }

        // B. Dedicated Vietnamese skin & dark-brown eye palette for baseMesh
        const cSkin = document.createElement('canvas');
        cSkin.width = img.width;
        cSkin.height = img.height;
        const ctxS = cSkin.getContext('2d');
        if (ctxS) {
          ctxS.drawImage(img, 0, 0);
          const imgData = ctxS.getImageData(0, 0, cSkin.width, cSkin.height);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i] / 255;
            const g = d[i + 1] / 255;
            const b = d[i + 2] / 255;
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const chroma = maxC - minC;

            if (lum < 0.22) {
              // Eyebrows / mouth / lashes -> rich dark espresso
              d[i] = 36;
              d[i + 1] = 22;
              d[i + 2] = 18;
            } else if (lum > 0.88 && chroma < 0.10) {
              // Eye sclera -> crisp clean white
              d[i] = 252;
              d[i + 1] = 250;
              d[i + 2] = 248;
            } else if (g > r * 1.04 || b > r * 1.05) {
              // Original teal/green iris pixels -> natural Vietnamese deep dark brown-black eyes!
              d[i] = 44;
              d[i + 1] = 26;
              d[i + 2] = 18;
            } else {
              // Skin pixels -> bright, warm, natural Vietnamese golden-peach skin tone!
              const baseLum = THREE.MathUtils.clamp(lum, 0.58, 0.96);
              const sr = THREE.MathUtils.clamp(baseLum * 1.05, 0, 1);
              const sg = THREE.MathUtils.clamp(baseLum * 0.87, 0, 1);
              const sb = THREE.MathUtils.clamp(baseLum * 0.70, 0, 1);
              d[i] = Math.round(sr * 255);
              d[i + 1] = Math.round(sg * 255);
              d[i + 2] = Math.round(sb * 255);
            }
          }
          ctxS.putImageData(imgData, 0, 0);
          skinAtlasTex = new THREE.CanvasTexture(cSkin);
        }
      }
    } catch (_) {}

    [atlasTex, skinAtlasTex].forEach((t) => {
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.colorSpace = THREE.SRGBColorSpace;
    });

    // Rich 3-step anime toon gradient with bright warm shadow floor for skin (never dark olive!)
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

    const outfitGrad = makeToonGradient([138, 200, 255]);
    const skinGrad = makeToonGradient([196, 228, 255]);

    this.material = new THREE.MeshToonMaterial({
      map: atlasTex,
      gradientMap: outfitGrad,
      color: new THREE.Color(0.92, 0.92, 0.94),
      side: THREE.DoubleSide
    });

    // Bright, warm, healthy Vietnamese skin with subtle warm subsurface bounce so shadows stay luminous
    this.skinMaterial = new THREE.MeshToonMaterial({
      map: skinAtlasTex,
      gradientMap: skinGrad,
      color: new THREE.Color(1.0, 0.96, 0.92),
      emissive: new THREE.Color(0x4a2a18),
      emissiveIntensity: 0.16,
      side: THREE.DoubleSide
    });

    // Native animated eye canvas material (shares exact skinGrad & subsurface lighting for seamless blinks!)
    this.initNativeEyeTexture();
    this.eyeMaterial = new THREE.MeshToonMaterial({
      map: this.eyeTex,
      gradientMap: skinGrad,
      color: new THREE.Color(1.0, 0.98, 0.96),
      emissive: new THREE.Color(0x3a2418),
      emissiveIntensity: 0.16,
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

    // 3. Helper to create and bind a SkinnedMesh sharing this exact skeleton & consistent bindMatrix
    let sharedBindMatrix: THREE.Matrix4 | null = null;
    const bindAccessory = (
      geo: THREE.BufferGeometry,
      visible = true,
      mat: THREE.Material | THREE.Material[] = this.material,
      attachSkeleton = false
    ): THREE.SkinnedMesh => {
      geo.computeVertexNormals();
      const sm = new THREE.SkinnedMesh(geo, mat);
      sm.frustumCulled = false;
      sm.castShadow = true;
      sm.receiveShadow = true;
      sm.visible = visible;
      this.root.add(sm);
      if (attachSkeleton) {
        roots.forEach((r) => sm.add(this.skeleton.bones[r]));
        this.root.updateMatrixWorld(true);
        sm.bind(this.skeleton);
        sharedBindMatrix = sm.bindMatrix.clone();
      } else {
        this.root.updateMatrixWorld(true);
        sm.bind(this.skeleton, sharedBindMatrix ?? undefined);
      }
      sm.normalizeSkinWeights();
      return sm;
    };

    // 4. Load Base Body (head, hands, calves) & split eye triangles (uv.y > 1.05) into native eye material group!
    const baseGeo = await this.client.load('/assets/avatar/accessories/base.drc');
    if (baseGeo) {
      const uvAttr = baseGeo.attributes.uv;
      const idxAttr = baseGeo.index;
      if (uvAttr && idxAttr) {
        const bodyIndices: number[] = [];
        const eyeIndices: number[] = [];
        const arr = idxAttr.array;
        for (let t = 0; t < arr.length; t += 3) {
          const i0 = arr[t], i1 = arr[t + 1], i2 = arr[t + 2];
          const isEye = uvAttr.getY(i0) > 1.05 || uvAttr.getY(i1) > 1.05 || uvAttr.getY(i2) > 1.05;
          if (isEye) {
            eyeIndices.push(i0, i1, i2);
          } else {
            bodyIndices.push(i0, i1, i2);
          }
        }
        // Shift eye UVs from [1..2] down to [0..1] for clean 1:1 mapping on eyeCanvasTex!
        for (let v = 0; v < uvAttr.count; v++) {
          const y = uvAttr.getY(v);
          if (y > 1.05) {
            uvAttr.setY(v, y - 1.0);
          }
        }
        uvAttr.needsUpdate = true;

        const mergedIndices = new Uint32Array(bodyIndices.length + eyeIndices.length);
        mergedIndices.set(bodyIndices, 0);
        mergedIndices.set(eyeIndices, bodyIndices.length);
        baseGeo.setIndex(new THREE.BufferAttribute(mergedIndices, 1));
        baseGeo.clearGroups();
        baseGeo.addGroup(0, bodyIndices.length, 0);
        baseGeo.addGroup(bodyIndices.length, eyeIndices.length, 1);

        this.baseMesh = bindAccessory(baseGeo, true, [this.skinMaterial, this.eyeMaterial], true);
      } else {
        this.baseMesh = bindAccessory(baseGeo, true, this.skinMaterial, true);
      }
    }

    // 5. Load Hairs (1..6) + build Custom Hair #7: Sideburn-trimmed short black boy hair + Backward Red Cap!
    let hair1RawGeo: THREE.BufferGeometry | null = null;
    for (let i = 1; i <= 6; i++) {
      try {
        const geo = await this.client.load(`/assets/avatar/accessories/hair${i}.drc`);
        if (geo) {
          if (i === 1) hair1RawGeo = geo;
          this.hairMeshes.push(bindAccessory(geo, false));
        }
      } catch (e) {
        console.warn(`Failed hair${i}.drc`, e);
      }
    }
    if (hair1RawGeo) {
      const trimmedGeo = hair1RawGeo.clone();
      const posAttr = trimmedGeo.attributes.position as THREE.BufferAttribute;
      if (posAttr) {
        // Measure head center Y from baseGeo so sideburn trim lands right at mid-ear level!
        let headMidY = 1.50;
        if (baseGeo && baseGeo.attributes.position) {
          const bp = baseGeo.attributes.position;
          let minHy = Infinity, maxHy = -Infinity;
          for (let k = 0; k < bp.count; k++) {
            const vy = bp.getY(k);
            if (vy > 1.34) {
              if (vy < minHy) minHy = vy;
              if (vy > maxHy) maxHy = vy;
            }
          }
          if (minHy < maxHy) headMidY = (minHy + maxHy) * 0.5;
        }
        const sideCutY = headMidY - 0.015;
        const capRimY = headMidY + 0.024;
        const frontCapRimY = headMidY + 0.064;
        for (let k = 0; k < posAttr.count; k++) {
          let vx = posAttr.getX(k);
          let vy = posAttr.getY(k);
          let vz = posAttr.getZ(k);
          // 1a. Compress back/side crown hair (`vz < 0.03`) inside the red cap
          if (vy > capRimY && vz < 0.03) {
            const blend = THREE.MathUtils.clamp((vy - capRimY) / 0.04, 0, 1);
            const shrink = 1 - blend * 0.22;
            vx *= shrink;
            vz *= shrink;
          } else if (vy > frontCapRimY) {
            // 1b. Gently tuck ONLY the high tips above the front cap rim (`vy > frontCapRimY`) inside the cap
            //     so forehead bangs stay 100% full & fluffy with ZERO spikes poking through the red dome!
            const blend = THREE.MathUtils.clamp((vy - frontCapRimY) / 0.03, 0, 1);
            const shrink = 1 - blend * 0.16;
            vx *= shrink;
            vz *= shrink;
          }
          // 2. Smoothly shorten long sideburn locks (`hai bên mai`) above jaw level while keeping neat bangs & nape!
          if (Math.abs(vx) > 0.072 && vz > -0.055 && vy < sideCutY) {
            const excess = sideCutY - vy;
            vy = sideCutY - excess * 0.12;
            const pullIn = Math.min(0.14, excess * 0.65);
            vx *= 1 - pullIn;
            vz *= 1 - pullIn * 0.5;
          }
          posAttr.setXYZ(k, vx, vy, vz);
        }
        posAttr.needsUpdate = true;
        trimmedGeo.computeVertexNormals();
      }
      this.customCapBaseHairMesh = bindAccessory(trimmedGeo, true);
    }
    this.buildBackwardRedCapAndHair(baseGeo, outfitGrad);

    // 6. Load Tops (1..9) — for top1, replace the chest & red-bag emblems with the crisp VDT logo!
    for (let i = 1; i <= 9; i++) {
      try {
        const geo = await this.client.load(`/assets/avatar/accessories/top${i}.drc`);
        if (geo) {
          if (i === 1) {
            const { cleanedGeo, chestDecalGeo, bagDecalGeo } = this.replaceTop1EmblemsWithVdt(geo);
            this.topMeshes.push(bindAccessory(cleanedGeo, true));
            if (chestDecalGeo) {
              const chestMat = new THREE.MeshToonMaterial({
                map: this.createVdtLogoTexture('#a81624'),
                gradientMap: outfitGrad,
                color: new THREE.Color(0.95, 0.95, 0.96),
                transparent: true,
                alphaTest: 0.15,
                depthWrite: false,
                polygonOffset: true,
                polygonOffsetFactor: -3,
                side: THREE.DoubleSide
              });
              const cm = bindAccessory(chestDecalGeo, true, chestMat);
              cm.castShadow = false;
              this.top1DecalMeshes.push(cm);
            }
            if (bagDecalGeo) {
              const bagMat = new THREE.MeshToonMaterial({
                map: this.createVdtLogoTexture('#f6f6f6'),
                gradientMap: outfitGrad,
                color: new THREE.Color(0.95, 0.95, 0.96),
                transparent: true,
                alphaTest: 0.15,
                depthWrite: false,
                polygonOffset: true,
                polygonOffsetFactor: -3,
                side: THREE.DoubleSide
              });
              const bm = bindAccessory(bagDecalGeo, true, bagMat);
              bm.castShadow = false;
              this.top1DecalMeshes.push(bm);
            }
          } else {
            this.topMeshes.push(bindAccessory(geo, false));
          }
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

    const totalHairs = this.hairMeshes.length + (this.customBackwardCapHair ? 1 : 0);
    const hairIdx = ((selection.hairIndex % totalHairs) + totalHairs) % totalHairs;
    const isCustomCap = this.customBackwardCapHair !== null && hairIdx === this.hairMeshes.length;
    // When wearing our custom Backward Red Cap, show the sideburn-trimmed short boy hair underneath!
    this.hairMeshes.forEach((m, i) => {
      m.visible = !isCustomCap && i === hairIdx;
    });
    if (this.customCapBaseHairMesh) {
      this.customCapBaseHairMesh.visible = isCustomCap;
    }
    if (this.customBackwardCapHair) {
      this.customBackwardCapHair.visible = isCustomCap;
    }

    const topIdx = ((selection.topIndex % this.topMeshes.length) + this.topMeshes.length) % this.topMeshes.length;
    this.topMeshes.forEach((m, i) => { m.visible = i === topIdx; });
    this.top1DecalMeshes.forEach((m) => { m.visible = topIdx === 0; });

    const bottomIdx = ((selection.bottomIndex % this.bottomMeshes.length) + this.bottomMeshes.length) % this.bottomMeshes.length;
    this.bottomMeshes.forEach((m, i) => { m.visible = i === bottomIdx; });

    const shoesIdx = ((selection.shoesIndex % this.shoesMeshes.length) + this.shoesMeshes.length) % this.shoesMeshes.length;
    this.shoesMeshes.forEach((m, i) => { m.visible = i === shoesIdx; });
  }

  /**
   * Paints a crisp 512x256 6-panel red snapback cap texture with clean stitching seams
   * and the iconic centered front keyhole cutout + adjustable snapback strap!
   */
  private createBackwardCapTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    // Rich vibrant crimson-red cotton twill base
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#e33b2b');
    grad.addColorStop(0.75, '#d43022');
    grad.addColorStop(1, '#ba261a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // 6 clean vertical panel seam lines converging to the crown button
    ctx.strokeStyle = 'rgba(110, 16, 12, 0.42)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const x = (i / 6) * 512 + 42;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }

    // Crisp bottom sweatband/rim trim line
    ctx.fillStyle = '#9e1c13';
    ctx.fillRect(0, 240, 512, 16);

    // Iconic FRONT snapback keyhole arch + adjustable strap centered at u = 0.25 (+Z front of SphereGeometry!)
    const cx = 128; // SphereGeometry u=0.25 faces +Z!
    // Dark charcoal keyhole arch cutout
    ctx.fillStyle = '#23242a';
    ctx.beginPath();
    ctx.arc(cx, 224, 34, Math.PI, 0, false);
    ctx.lineTo(cx + 34, 256);
    ctx.lineTo(cx - 34, 256);
    ctx.closePath();
    ctx.fill();

    // Clean dark border around keyhole arch
    ctx.strokeStyle = '#18181c';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Horizontal red snapback strap crossing the lower keyhole
    ctx.fillStyle = '#e03929';
    ctx.fillRect(cx - 38, 222, 76, 22);
    ctx.strokeStyle = '#18181c';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(cx - 38, 222, 76, 22);

    // Subtle snapback adjustment dots
    ctx.fillStyle = '#991b12';
    for (let d = -2; d <= 2; d++) {
      ctx.beginPath();
      ctx.arc(cx + d * 11, 233, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /**
   * Builds a sleek, studio-grade 3D Backward Red Snapback Cap fitted snugly over
   * the artist-sculpted messy black anime hair (`hair2.drc`) and mounted to `bones[5]`!
   */
  private buildBackwardRedCapAndHair(
    baseGeo: THREE.BufferGeometry | null,
    outfitGrad: THREE.DataTexture
  ): void {
    const headBone = this.bones[5];
    if (!headBone) return;

    // Measure exact head sphere center & radius from baseGeo vertices (`y > 1.34`)
    this.root.updateMatrixWorld(true);
    let headCenterWorld = new THREE.Vector3(0, 1.54, 0.01);
    let headR = 0.145;
    if (baseGeo && baseGeo.attributes.position) {
      const p = baseGeo.attributes.position;
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        if (v.y > 1.34) {
          box.expandByPoint(v);
        }
      }
      if (!box.isEmpty()) {
        const c = box.getCenter(new THREE.Vector3());
        const sz = box.getSize(new THREE.Vector3());
        headCenterWorld.copy(c);
        headR = Math.max(0.125, Math.min(0.165, (sz.x + sz.z) * 0.25));
      }
    }

    const headCenterInBone = headBone.worldToLocal(this.root.localToWorld(headCenterWorld.clone()));

    const g = new THREE.Group();
    g.position.copy(headCenterInBone);

    const capTex = this.createBackwardCapTexture();
    const capCrownMat = new THREE.MeshToonMaterial({
      map: capTex,
      gradientMap: outfitGrad,
      side: THREE.DoubleSide
    });
    const capRedMat = new THREE.MeshToonMaterial({
      color: 0xd93326,
      gradientMap: outfitGrad,
      side: THREE.DoubleSide
    });
    const capRedDarkMat = new THREE.MeshToonMaterial({
      color: 0xa61f16,
      gradientMap: outfitGrad,
      side: THREE.DoubleSide
    });

    const r = headR;

    // Tight, head-hugging Backward Red Snapback Cap (zero forehead overhang gap!)
    const capGroup = new THREE.Group();
    capGroup.position.set(0, -r * 0.015, -r * 0.095);
    capGroup.rotation.x = -0.14;

    // Fitted 6-panel domed crown hugging the exact head width & forehead cleanly
    const crownGeo = new THREE.SphereGeometry(r * 0.94, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54);
    crownGeo.scale(0.98, 0.86, 0.96);
    const crown = new THREE.Mesh(crownGeo, capCrownMat);
    crown.castShadow = true;
    crown.receiveShadow = true;
    capGroup.add(crown);

    // Cute subtle crown button on top (`nút chóp mũ`)
    const topBtn = new THREE.Mesh(new THREE.SphereGeometry(r * 0.07, 12, 8), capRedDarkMat);
    topBtn.scale.set(1, 0.48, 1);
    topBtn.position.set(0, r * 0.81, 0);
    capGroup.add(topBtn);

    // Sleek curved backward red visor / brim extending cleanly over the back of the neck (`-Z`)
    const brimShape = new THREE.Shape();
    const bw = r * 0.78;
    const bl = r * 0.96;
    brimShape.moveTo(-bw, 0);
    brimShape.quadraticCurveTo(-bw * 0.90, -bl * 0.86, 0, -bl);
    brimShape.quadraticCurveTo(bw * 0.90, -bl * 0.86, bw, 0);
    brimShape.quadraticCurveTo(0, r * 0.16, -bw, 0);

    const brimGeo = new THREE.ExtrudeGeometry(brimShape, {
      depth: r * 0.034,
      bevelEnabled: true,
      bevelThickness: r * 0.011,
      bevelSize: r * 0.011,
      bevelSegments: 2
    });
    brimGeo.rotateX(Math.PI / 2);
    const bp = brimGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const bx = bp.getX(i);
      const by = bp.getY(i);
      const bz = bp.getZ(i);
      // Keep the brim root 100% LEVEL with the crown rim; only curve gently toward the outer back tip!
      const tipFactor = THREE.MathUtils.clamp(-bz / bl, 0, 1);
      const sideArch = -(bx * bx) / (bw * bw) * r * 0.05 * tipFactor;
      const tipDip = -tipFactor * tipFactor * r * 0.045;
      bp.setY(i, by + sideArch + tipDip);
    }
    brimGeo.computeVertexNormals();

    const brim = new THREE.Mesh(brimGeo, capRedMat);
    // Exact bottom rim of crownGeo is at y = -0.101r; brim thickness is 0.034r downward -> y = -0.064r is 100% flush!
    brim.position.set(0, -r * 0.064, -r * 0.45);
    brim.rotation.x = 0.0;
    brim.castShadow = true;
    brim.receiveShadow = true;
    capGroup.add(brim);

    g.add(capGroup);
    g.visible = true;
    headBone.add(g);
    this.customBackwardCapHair = g;
  }

  /**
   * Loads `/assets/vdt-logo.png`, keys out the red leather background cleanly, and tints
   * the crisp VDT + swoosh graphic either white (for the red bag) or crimson red (for the white hoodie).
   */
  private createVdtLogoTexture(tintHex: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    const ctx = c.getContext('2d')!;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const tint = new THREE.Color(tintHex);
    const tr = Math.round(tint.r * 255);
    const tg = Math.round(tint.g * 255);
    const tb = Math.round(tint.b * 255);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, c.width, c.height);
      // Crop out the outer 4% border of the source photo so stray edge pixels never appear!
      const cropL = Math.round(img.width * 0.03);
      const cropR = Math.round(img.width * 0.05);
      const cropT = Math.round(img.height * 0.03);
      const cropB = Math.round(img.height * 0.03);
      ctx.drawImage(
        img,
        cropL,
        cropT,
        img.width - cropL - cropR,
        img.height - cropT - cropB,
        0,
        0,
        c.width,
        c.height
      );
      const id = ctx.getImageData(0, 0, c.width, c.height);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const g = d[i + 1];
        const b = d[i + 2];
        // The VDT letters & swooshes are bright neutral white (high g & b); background is deep red (low g & b)!
        const gbMin = Math.min(g, b);
        const alpha = THREE.MathUtils.clamp((gbMin - 108) / 88, 0, 1);
        d[i] = tr;
        d[i + 1] = tg;
        d[i + 2] = tb;
        d[i + 3] = Math.round(alpha * 255);
      }
      ctx.putImageData(id, 0, 0);
      tex.needsUpdate = true;
    };
    img.src = '/assets/vdt-logo.png';
    return tex;
  }

  /**
   * Surgically removes the two flat emblem polygon islands on `top1.drc` (chest emblem + red bag emblem)
   * and builds skinned 3D decal quads in their exact 3D planes & bone weights for the crisp VDT logo!
   */
  private replaceTop1EmblemsWithVdt(geo: THREE.BufferGeometry): {
    cleanedGeo: THREE.BufferGeometry;
    chestDecalGeo?: THREE.BufferGeometry;
    bagDecalGeo?: THREE.BufferGeometry;
  } {
    const pos = geo.attributes.position;
    const idx = geo.index;
    const skinIdxAttr = geo.attributes.skinIndex;
    const skinWgtAttr = geo.attributes.skinWeight;
    if (!pos || !idx || !skinIdxAttr || !skinWgtAttr) {
      return { cleanedGeo: geo };
    }

    const triCount = Math.floor(idx.count / 3);
    const arr = idx.array;

    // 1. Spatial vertex weld so connected triangles of each emblem piece form one island
    const keyToVerts = new Map<string, number[]>();
    const vertToKey: string[] = new Array(pos.count);
    for (let v = 0; v < pos.count; v++) {
      const k = `${Math.round(pos.getX(v) * 1500)}_${Math.round(pos.getY(v) * 1500)}_${Math.round(pos.getZ(v) * 1500)}`;
      vertToKey[v] = k;
      let list = keyToVerts.get(k);
      if (!list) {
        list = [];
        keyToVerts.set(k, list);
      }
      list.push(v);
    }

    const keyToTris = new Map<string, number[]>();
    for (let t = 0; t < triCount; t++) {
      for (let c = 0; c < 3; c++) {
        const k = vertToKey[arr[t * 3 + c]];
        let list = keyToTris.get(k);
        if (!list) {
          list = [];
          keyToTris.set(k, list);
        }
        list.push(t);
      }
    }

    // 2. Flood-fill connected triangle islands
    const visited = new Uint8Array(triCount);
    const chestTris: number[] = [];
    const bagTris: number[] = [];
    const removeSet = new Set<number>();

    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const nTmp = new THREE.Vector3();

    for (let t = 0; t < triCount; t++) {
      if (visited[t]) continue;
      const comp: number[] = [];
      const stack = [t];
      visited[t] = 1;
      while (stack.length > 0) {
        const cur = stack.pop()!;
        comp.push(cur);
        for (let c = 0; c < 3; c++) {
          const k = vertToKey[arr[cur * 3 + c]];
          const nbrs = keyToTris.get(k);
          if (nbrs) {
            for (const nt of nbrs) {
              if (!visited[nt]) {
                visited[nt] = 1;
                stack.push(nt);
              }
            }
          }
        }
      }

      // Only inspect small flat floating decal islands (each stroke of the emblem is 2..28 tris)
      if (comp.length > 36) continue;

      const box = new THREE.Box3();
      const avgN = new THREE.Vector3();
      const verts: THREE.Vector3[] = [];
      for (const ct of comp) {
        const i0 = arr[ct * 3];
        const i1 = arr[ct * 3 + 1];
        const i2 = arr[ct * 3 + 2];
        p0.fromBufferAttribute(pos, i0);
        p1.fromBufferAttribute(pos, i1);
        p2.fromBufferAttribute(pos, i2);
        box.expandByPoint(p0);
        box.expandByPoint(p1);
        box.expandByPoint(p2);
        verts.push(p0.clone(), p1.clone(), p2.clone());
        e1.subVectors(p1, p0);
        e2.subVectors(p2, p0);
        nTmp.crossVectors(e1, e2);
        avgN.add(nTmp);
      }

      const diag = box.min.distanceTo(box.max);
      if (diag > 0.17 || avgN.lengthSq() < 1e-10) continue;
      avgN.normalize();

      // Check flatness along mean normal
      const center = box.getCenter(new THREE.Vector3());
      let minProj = Infinity;
      let maxProj = -Infinity;
      for (const v of verts) {
        const proj = v.clone().sub(center).dot(avgN);
        if (proj < minProj) minProj = proj;
        if (proj > maxProj) maxProj = proj;
      }
      const thickness = maxProj - minProj;
      if (thickness > 0.025) continue;

      // Classify: Front-left chest emblem (Hình 1) vs Back red-bag emblem (Hình 2)
      if (center.z > 0.05 && center.y > 1.05 && center.y < 1.38 && avgN.z > 0.45) {
        for (const ct of comp) {
          chestTris.push(ct);
          removeSet.add(ct);
        }
      } else if (center.z < -0.05 && center.y > 0.72 && center.y < 1.32 && avgN.z < -0.35) {
        for (const ct of comp) {
          bagTris.push(ct);
          removeSet.add(ct);
        }
      }
    }

    // 3. Rebuild cleaned index buffer FIRST (without the old emblem triangles)
    //    so we can ray-project our curved 6x4 VDT decal mesh directly onto the real hoodie & bag triangles!
    const kept: number[] = [];
    for (let t = 0; t < triCount; t++) {
      if (!removeSet.has(t)) {
        kept.push(arr[t * 3], arr[t * 3 + 1], arr[t * 3 + 2]);
      }
    }
    if (removeSet.size > 0) {
      geo.setIndex(new THREE.BufferAttribute(new Uint32Array(kept), 1));
    }

    // Helper: Build a curved 6x4 surface-conformal skinned decal mesh snapped directly onto the underlying garment!
    const buildConformalDecal = (
      tris: number[],
      targetW: number,
      shiftU: number,
      shiftV: number,
      tiltRad: number
    ): THREE.BufferGeometry | undefined => {
      if (tris.length === 0) return undefined;

      const avgN = new THREE.Vector3();
      const center = new THREE.Vector3();
      const pts: THREE.Vector3[] = [];
      const refVertIdx = arr[tris[0] * 3];

      for (const ct of tris) {
        const i0 = arr[ct * 3];
        const i1 = arr[ct * 3 + 1];
        const i2 = arr[ct * 3 + 2];
        p0.fromBufferAttribute(pos, i0);
        p1.fromBufferAttribute(pos, i1);
        p2.fromBufferAttribute(pos, i2);
        pts.push(p0.clone(), p1.clone(), p2.clone());
        e1.subVectors(p1, p0);
        e2.subVectors(p2, p0);
        nTmp.crossVectors(e1, e2);
        avgN.add(nTmp);
      }
      for (const p of pts) center.add(p);
      center.divideScalar(pts.length);
      avgN.normalize();

      // Right-handed tangent frame with optional diagonal tilt to align with bag flap / chest pocket!
      const worldUp = new THREE.Vector3(0, 1, 0);
      const baseU = new THREE.Vector3().crossVectors(worldUp, avgN).normalize();
      const baseV = new THREE.Vector3().crossVectors(avgN, baseU).normalize();
      const cosT = Math.cos(tiltRad);
      const sinT = Math.sin(tiltRad);
      const U = baseU.clone().multiplyScalar(cosT).addScaledVector(baseV, sinT).normalize();
      const V = baseV.clone().multiplyScalar(cosT).addScaledVector(baseU, -sinT).normalize();

      let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
      for (const p of pts) {
        const rel = p.clone().sub(center);
        const du = rel.dot(U);
        const dv = rel.dot(V);
        if (du < minU) minU = du;
        if (du > maxU) maxU = du;
        if (dv < minV) minV = dv;
        if (dv > maxV) maxV = dv;
      }

      const midU = (minU + maxU) * 0.5 + shiftU;
      const midV = (minV + maxV) * 0.5 + shiftV;
      center.addScaledVector(U, midU).addScaledVector(V, midV);

      const targetH = targetW / 1.62;
      const hw = targetW * 0.5;
      const hh = targetH * 0.5;

      // Pre-filter underlying cloth/bag triangles near this decal for fast exact ray-triangle snapping
      const nearbyTris: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; n: THREE.Vector3; vIdx: number }[] = [];
      const searchR = targetW * 1.45;
      for (let k = 0; k < kept.length; k += 3) {
        const ia = kept[k], ib = kept[k + 1], ic = kept[k + 2];
        const va = new THREE.Vector3().fromBufferAttribute(pos, ia);
        if (va.distanceTo(center) > searchR) continue;
        const vb = new THREE.Vector3().fromBufferAttribute(pos, ib);
        const vc = new THREE.Vector3().fromBufferAttribute(pos, ic);
        const tn = new THREE.Vector3().subVectors(vb, va).cross(new THREE.Vector3().subVectors(vc, va));
        if (tn.lengthSq() < 1e-12) continue;
        tn.normalize();
        if (tn.dot(avgN) > 0.20) {
          nearbyTris.push({ a: va, b: vb, c: vc, n: tn, vIdx: ia });
        }
      }

      const segU = 6;
      const segV = 4;
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const skinIndices: number[] = [];
      const skinWeights: number[] = [];
      const indices: number[] = [];

      const ray = new THREE.Ray();
      const rayDir = avgN.clone().negate();
      const hitPt = new THREE.Vector3();

      for (let iv = 0; iv <= segV; iv++) {
        const fv = iv / segV;
        for (let iu = 0; iu <= segU; iu++) {
          const fu = iu / segU;
          const basePt = center
            .clone()
            .addScaledVector(U, (fu - 0.5) * 2 * hw)
            .addScaledVector(V, (fv - 0.5) * 2 * hh);

          // Cast ray from slightly outside inward along -avgN onto the exact curved hoodie/bag mesh!
          ray.origin.copy(basePt).addScaledVector(avgN, 0.06);
          ray.direction.copy(rayDir);

          let bestDist = Infinity;
          let snappedPt = basePt.clone().addScaledVector(avgN, 0.0032);
          let snappedN = avgN.clone();

          for (const tri of nearbyTris) {
            if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, hitPt)) {
              const d = hitPt.distanceTo(ray.origin);
              if (d < bestDist && d < 0.14) {
                bestDist = d;
                snappedPt.copy(hitPt).addScaledVector(tri.n, 0.0032);
                snappedN.copy(tri.n);
              }
            }
          }

          positions.push(snappedPt.x, snappedPt.y, snappedPt.z);
          normals.push(snappedN.x, snappedN.y, snappedN.z);
          uvs.push(fu, fv);
          // ALWAYS use the original emblem's uniform chest/bag skinning so arm/sleeve bones NEVER stretch a corner!
          skinIndices.push(
            skinIdxAttr.getX(refVertIdx),
            skinIdxAttr.getY(refVertIdx),
            skinIdxAttr.getZ(refVertIdx),
            skinIdxAttr.getW(refVertIdx)
          );
          skinWeights.push(
            skinWgtAttr.getX(refVertIdx),
            skinWgtAttr.getY(refVertIdx),
            skinWgtAttr.getZ(refVertIdx),
            skinWgtAttr.getW(refVertIdx)
          );
        }
      }

      for (let iv = 0; iv < segV; iv++) {
        for (let iu = 0; iu < segU; iu++) {
          const a = iv * (segU + 1) + iu;
          const b = a + 1;
          const c = a + (segU + 1);
          const d = c + 1;
          indices.push(a, b, d, a, d, c);
        }
      }

      const dGeo = new THREE.BufferGeometry();
      dGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      dGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      dGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      dGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      dGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
      dGeo.setIndex(indices);
      return dGeo;
    };

    // Chest VDT: compact 0.088m wide, nudged cleanly right of the teal zipper & strap onto white fabric!
    const chestDecalGeo = buildConformalDecal(chestTris, 0.088, 0.016, 0.004, 0.04);
    // Red Bag VDT: compact 0.145m wide, tilted cleanly along the red messenger bag flap & centered inside!
    const bagDecalGeo = buildConformalDecal(bagTris, 0.145, -0.014, 0.022, 0.34);

    return { cleanedGeo: geo, chestDecalGeo, bagDecalGeo };
  }

  public fadeToAction(name: string, duration = 0.22): void {
    if (!this.isReady || !this.mixer) return;
    const nextAction = this.actions[name];
    if (!nextAction || (nextAction === this.currentAction && nextAction.isRunning())) return;

    if (this.currentAction && this.currentAction.isRunning()) {
      this.currentAction.fadeOut(duration);
      nextAction.reset().setEffectiveWeight(1).fadeIn(duration).play();
    } else {
      // Returning from procedural mode (climbing, swimming, boating, fishing): snap cleanly back to animation!
      nextAction.reset().setEffectiveWeight(1).play();
    }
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
   * Initializes the native 128x128 CanvasTexture mapped directly onto base.drc's exact eye UVs!
   * Zero floating/protruding geometry — 100% flush with exact lighting, shadows & huge anime eye shape!
   */
  private initNativeEyeTexture(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    this.eyeCanvas = canvas;
    this.eyeCtx = ctx;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    this.eyeTex = tex;

    this.redrawEyeCanvas('idle', 0);
  }

  private redrawEyeCanvas(
    expression: 'idle' | 'happy' | 'focused' | 'surprised',
    blinkStep: number
  ): void {
    const ctx = this.eyeCtx;
    const canvas = this.eyeCanvas;
    if (!ctx || !canvas || !this.eyeTex) return;

    const w = canvas.width;
    const h = canvas.height;

    // Warm Vietnamese skin tone matching skinAtlasTex seamlessly
    const skinTone = '#e8bd96';
    const lashInk = '#20130e';

    // 1. Crisp white sclera background
    ctx.fillStyle = '#fdfbfa';
    ctx.fillRect(0, 0, w, h);

    // Subtle upper sclera shadow for anime depth
    const scleraGrad = ctx.createLinearGradient(0, 14, 0, 52);
    scleraGrad.addColorStop(0, 'rgba(140, 130, 145, 0.28)');
    scleraGrad.addColorStop(1, 'rgba(140, 130, 145, 0)');
    ctx.fillStyle = scleraGrad;
    ctx.fillRect(0, 0, w, 52);

    if (expression === 'happy') {
      // Joyful ^ ^ smiling eyes: full skin fill + bold dark curved happy eye arc!
      ctx.fillStyle = skinTone;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = lashInk;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(w * 0.50, h * 0.62, 34, Math.PI * 1.16, Math.PI * 1.84);
      ctx.stroke();
    } else {
      // 2. Big, rich Vietnamese dark-brown/black anime iris (centered at u~0.44, y~0.48)
      const ix = w * 0.44;
      const iy = h * 0.48;
      const rx = expression === 'surprised' ? 23 : 27;
      const ry = expression === 'surprised' ? 27 : 31;

      // Deep espresso outer iris
      const irisGrad = ctx.createLinearGradient(ix, iy - ry, ix, iy + ry);
      irisGrad.addColorStop(0, '#1c100b');
      irisGrad.addColorStop(0.55, '#331c12');
      irisGrad.addColorStop(1, '#613824');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(ix, iy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dark pupil core
      ctx.fillStyle = '#120a07';
      ctx.beginPath();
      ctx.ellipse(ix, iy, rx * 0.50, ry * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glossy anime catchlights (makes eyes look alive & sparkling!)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ix - 8, iy - 11, 7.5, 9, -0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ix + 10, iy + 12, 4.2, 0, Math.PI * 2);
      ctx.fill();

      if (expression === 'surprised') {
        // Extra bright sparkle on fish bite / water splash
        ctx.beginPath();
        ctx.arc(ix + 9, iy - 12, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Upper eyelid (blink sweep OR focused slightly lowered lid!)
      const lidRatio =
        blinkStep > 0
          ? blinkStep / 4
          : expression === 'focused'
            ? 0.28
            : 0;

      if (lidRatio > 0.01) {
        const lidBottomY = 16 + lidRatio * 88;
        ctx.fillStyle = skinTone;
        ctx.fillRect(0, 0, w, lidBottomY);

        // Crisp dark anime eyelash curve along the eyelid edge
        ctx.strokeStyle = lashInk;
        ctx.lineWidth = 8.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(8, lidBottomY - 3);
        ctx.quadraticCurveTo(w * 0.50, lidBottomY + (blinkStep >= 4 ? 10 : -4), w - 8, lidBottomY - 2);
        ctx.stroke();
      }
    }

    this.eyeTex.needsUpdate = true;
  }

  private updateFaceExpression(
    dt: number,
    expression: 'idle' | 'happy' | 'focused' | 'surprised'
  ): void {
    if (!this.eyeTex) return;

    // Natural periodic eye blinking every 2.2 - 4.4s
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkProgress += dt * 16.0;
      if (this.blinkProgress >= Math.PI) {
        this.blinkProgress = 0;
        this.blinkTimer = 2.2 + Math.random() * 2.2;
      }
    }

    const blinkStep =
      expression === 'happy' || expression === 'surprised'
        ? 0
        : Math.round(Math.sin(this.blinkProgress) * 4);

    const key = `${expression}_${blinkStep}`;
    if (key !== this.lastEyeKey) {
      this.lastEyeKey = key;
      this.redrawEyeCanvas(expression, blinkStep);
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
    expression: 'idle' | 'happy' | 'focused' | 'surprised' = 'idle',
    isClimbing = false,
    climbPhase = 0,
    mantleProgress = 0,
    fallTime = 0,
    landRecoveryProgress = 0,
    sitBlend = 0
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
        this.currentAction = null;
        this.currentActionName = '';
      }

      // Biomechanical rowing stroke:
      // strokeSin < 0: handles push forward towards bow -> torso & hips reach forward (+pitch, +z)
      // strokeSin > 0: handles pull backward towards stern -> torso & hips lean backward (-pitch, -z)
      const strokeSin = Math.sin(oarPhase);
      const rowPitch = -strokeSin * 0.32 * oarActivity;
      const surgeZ = -strokeSin * 0.045 * oarActivity;

      // Smoothly damp pelvisYaw so boat wave pitch / bobber micro-jitter NEVER causes seated legs to shake!
      const yawDiff = Math.atan2(Math.sin(pelvisYaw - this.smoothPelvisYaw), Math.cos(pelvisYaw - this.smoothPelvisYaw));
      if (Math.abs(yawDiff) > 0.008) {
        this.smoothPelvisYaw += yawDiff * Math.min(1, dt * 8.5);
      }
      const stablePelvisYaw = Math.abs(this.smoothPelvisYaw) < 0.01 ? 0 : this.smoothPelvisYaw;

      // Smooth continuous bench scoot (zero discontinuous threshold snapping!)
      const activeZ = -0.070 + Math.cos(stablePelvisYaw) * 0.055 + (isFishing ? 0 : surgeZ);
      this.root.position.set(0, -0.37, activeZ);
      this.root.rotation.set(0, stablePelvisYaw, 0);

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
        const straddleSplay = Math.pow(Math.sin(stablePelvisYaw), 2.0) * 0.28;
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
        this.currentAction = null;
        this.currentActionName = '';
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
      // ON FOOT: Mantling, Climbing, Running, sprinting, jumping in air, idle & AFK fidgets OR Fishing
      // -------------------------------------------------------------
      this.root.position.set(0, 0, 0);
      this.root.rotation.set(0, 0, 0);
      const isMantling = mantleProgress > 0;
      const isHighFalling = isJumping && fallTime > 0.12;
      const isLandRecovering = !isJumping && landRecoveryProgress > 0;
      const isSitting = !isJumping && sitBlend > 0.01;

      if (isMantling) {
        // REALISTIC 3-PHASE CLIFF / BOULDER MANTLE (`vượt mép đá`):
        //   Phase 1 (0.00..0.35): Rim hook & chest pull-up (both hands grip lip, elbows drop, legs push wall)
        //   Phase 2 (0.35..0.70): Palm press & high-foot mantle (torso leans forward over center of gravity, right knee hooks onto ledge)
        //   Phase 3 (0.70..1.00): Step-up, outward arm counterbalance & stand tall smoothly into idle!
        if (this.mixer) {
          this.mixer.stopAllAction();
          this.currentAction = null;
          this.currentActionName = '';
        }

        const m = THREE.MathUtils.clamp(mantleProgress, 0, 1);
        let pitch = 0;
        let roll = 0;
        let rootX = 0;
        let rootY = 0;
        let rootZ = 0;
        let headPitch = 0;
        let rHipX = 0;
        let rKneeX = 0;
        let rSplay = 0;
        let lHipX = 0;
        let lKneeX = 0;
        let lSplay = 0;
        let handX = 0.21;
        let handY = 0.78;
        let handZ = 0.04;
        let wristPitch = 0;

        if (m < 0.35) {
          // Phase 1: Hook both hands on top rim & pull chest up toward the edge
          const u = m / 0.35;
          const e = u * u * (3 - 2 * u);
          pitch = THREE.MathUtils.lerp(0.14, 0.36, e);
          roll = THREE.MathUtils.lerp(0.0, -0.04, e);
          rootX = THREE.MathUtils.lerp(0.0, -0.02, e);
          rootY = THREE.MathUtils.lerp(0.02, -0.05, e);
          rootZ = THREE.MathUtils.lerp(0.05, 0.08, e);
          headPitch = THREE.MathUtils.lerp(-0.22, -0.06, e);

          rHipX = THREE.MathUtils.lerp(-0.48, -0.82, e);
          rKneeX = THREE.MathUtils.lerp(0.70, 1.02, e);
          rSplay = THREE.MathUtils.lerp(-0.26, -0.34, e);
          lHipX = THREE.MathUtils.lerp(-0.36, -0.48, e);
          lKneeX = THREE.MathUtils.lerp(0.62, 0.76, e);
          lSplay = THREE.MathUtils.lerp(0.24, 0.22, e);

          handX = THREE.MathUtils.lerp(0.22, 0.27, e);
          handY = THREE.MathUtils.lerp(1.50, 1.12, e);
          handZ = THREE.MathUtils.lerp(0.28, 0.26, e);
          wristPitch = THREE.MathUtils.lerp(-0.35, -0.68, e);
        } else if (m < 0.70) {
          // Phase 2: Press palms down onto rock top, shift center of gravity forward & hook right foot onto ledge
          const u = (m - 0.35) / 0.35;
          const e = u * u * (3 - 2 * u);
          pitch = THREE.MathUtils.lerp(0.36, 0.64, e);
          roll = THREE.MathUtils.lerp(-0.04, -0.10, e);
          rootX = THREE.MathUtils.lerp(-0.02, -0.05, e);
          rootY = THREE.MathUtils.lerp(-0.05, -0.12, e);
          rootZ = THREE.MathUtils.lerp(0.08, 0.05, e);
          headPitch = THREE.MathUtils.lerp(-0.06, 0.24, e);

          // High-heel mantle: right knee swings wide & high onto rock top; left leg trails for balance
          rHipX = THREE.MathUtils.lerp(-0.82, -1.48, e);
          rKneeX = THREE.MathUtils.lerp(1.02, 1.62, e);
          rSplay = THREE.MathUtils.lerp(-0.34, -0.36, e);
          lHipX = THREE.MathUtils.lerp(-0.48, 0.28, e);
          lKneeX = THREE.MathUtils.lerp(0.76, 0.56, e);
          lSplay = THREE.MathUtils.lerp(0.22, 0.14, e);

          handX = THREE.MathUtils.lerp(0.27, 0.29, e);
          handY = THREE.MathUtils.lerp(1.12, 0.84, e);
          handZ = THREE.MathUtils.lerp(0.26, 0.22, e);
          wristPitch = THREE.MathUtils.lerp(-0.68, -0.92, e);
        } else {
          // Phase 3: Drive up through planted right leg, bring left foot up, flare arms briefly for balance & stand tall!
          const u = (m - 0.70) / 0.30;
          const e = u * u * (3 - 2 * u);
          const balanceArc = Math.sin(u * Math.PI);
          pitch = THREE.MathUtils.lerp(0.64, 0.0, e);
          roll = THREE.MathUtils.lerp(-0.10, 0.0, e);
          rootX = THREE.MathUtils.lerp(-0.05, 0.0, e);
          rootY = THREE.MathUtils.lerp(-0.12, 0.0, e);
          rootZ = THREE.MathUtils.lerp(0.05, 0.0, e);
          headPitch = THREE.MathUtils.lerp(0.24, 0.0, e);

          rHipX = THREE.MathUtils.lerp(-1.48, 0.0, e);
          rKneeX = THREE.MathUtils.lerp(1.62, 0.0, e);
          rSplay = THREE.MathUtils.lerp(-0.36, 0.0, e);
          lHipX = THREE.MathUtils.lerp(0.28, 0.0, e);
          lKneeX = THREE.MathUtils.lerp(0.56, 0.0, e);
          lSplay = THREE.MathUtils.lerp(0.14, 0.0, e);

          // Outward counterbalance arm sweep while rising from crouch
          handX = THREE.MathUtils.lerp(0.29, 0.21, e) + balanceArc * 0.11;
          handY = THREE.MathUtils.lerp(0.84, 0.78, e) + balanceArc * 0.08;
          handZ = THREE.MathUtils.lerp(0.22, 0.04, e);
          wristPitch = THREE.MathUtils.lerp(-0.92, 0.0, e);
        }

        this.root.position.set(rootX, rootY, rootZ);
        this.root.rotation.set(pitch, 0, roll);

        if (this.restPositions[0]) this.bones[0].position.copy(this.restPositions[0]);
        if (this.restQuaternions[0]) {
          const qPelv = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll * 1.4);
          this.bones[0].quaternion.copy(this.restQuaternions[0]).multiply(qPelv);
        }

        const spineCurl = pitch * 0.28;
        this.bones[1].rotation.set(spineCurl, -roll * 0.5, -roll * 0.35);
        this.bones[2].rotation.set(spineCurl * 0.8, -roll * 0.3, 0);
        this.bones[3].rotation.set(spineCurl * 0.5, 0, 0);
        this.bones[4].rotation.set(headPitch * 0.45, 0, 0);
        this.bones[5].rotation.set(headPitch, 0, 0);

        if (this.restQuaternions[6]) this.bones[6].quaternion.copy(this.restQuaternions[6]);
        if (this.restQuaternions[10]) this.bones[10].quaternion.copy(this.restQuaternions[10]);

        ([1, -1] as const).forEach((side) => {
          const hipIdx = side > 0 ? 14 : 18;
          const kneeIdx = side > 0 ? 15 : 19;
          const ankleIdx = side > 0 ? 16 : 20;
          const toeIdx = side > 0 ? 17 : 21;
          const hipFlex = side > 0 ? rHipX : lHipX;
          const kneeFlex = side > 0 ? rKneeX : lKneeX;
          const hipSplay = side > 0 ? rSplay : lSplay;

          if (this.restQuaternions[hipIdx]) {
            const qHip = new THREE.Quaternion().setFromEuler(
              new THREE.Euler(hipFlex, 0, hipSplay, 'XYZ')
            );
            this.bones[hipIdx].quaternion.copy(this.restQuaternions[hipIdx]).multiply(qHip);
          }
          if (this.restQuaternions[kneeIdx]) {
            const qKnee = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), kneeFlex);
            this.bones[kneeIdx].quaternion.copy(this.restQuaternions[kneeIdx]).multiply(qKnee);
          }
          if (this.restQuaternions[ankleIdx]) {
            const qAnkle = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -kneeFlex * 0.24);
            this.bones[ankleIdx].quaternion.copy(this.restQuaternions[ankleIdx]).multiply(qAnkle);
          }
          if (this.restQuaternions[toeIdx]) {
            this.bones[toeIdx].quaternion.copy(this.restQuaternions[toeIdx]);
          }
        });

        this.root.updateMatrixWorld(true);
        ([1, -1] as const).forEach((side) => {
          const shoulder = side > 0 ? this.bones[7] : this.bones[11];
          const elbow = side > 0 ? this.bones[8] : this.bones[12];
          const wrist = side > 0 ? this.bones[9] : this.bones[13];
          const handLocal = new THREE.Vector3(side * handX, handY, handZ);
          const handWorld = this.root.localToWorld(handLocal);
          const mantlePole = new THREE.Vector3(side * 0.72, -0.25, -0.58);
          this.solveTwoBoneIK(shoulder, elbow, wrist, handWorld, mantlePole, 0.03);
          wrist.rotation.set(wristPitch, 0, side * 0.12 * (1 - m));
        });
      } else if (isClimbing) {
        // REALISTIC 3-POINT-OF-CONTACT ROCK & CLIFF CLIMBING (`leo núi / vách đá`):
        // Shaped reach-grip-pull cycle, lateral weight shift over supporting foot, frog-stance splayed knees & hip-in wall balance!
        if (this.mixer) {
          this.mixer.stopAllAction();
          this.currentAction = null;
          this.currentActionName = '';
        }

        const cSin = Math.sin(climbPhase);
        const cCos = Math.cos(climbPhase);
        // Subtle vertical body heave during each pull-up stroke
        const heave = Math.abs(cSin) * 0.045;
        // Weight shifts laterally toward the supporting leg (opposite the reaching hand)
        const weightShiftX = -cSin * 0.055;
        this.root.position.set(weightShiftX, 0.02 + heave, 0.05);
        this.root.rotation.set(0.13, 0, -cSin * 0.075);

        // Hip-in twist: opens the reaching shoulder upward toward the next handhold
        if (this.restPositions[0]) this.bones[0].position.copy(this.restPositions[0]);
        if (this.restQuaternions[0]) {
          const qPelv = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -cSin * 0.22);
          this.bones[0].quaternion.copy(this.restQuaternions[0]).multiply(qPelv);
        }

        // Torso hugs wall, head tilts up & glances toward whichever hand is reaching!
        this.bones[1].rotation.set(0.08, cSin * 0.11, cSin * 0.04);
        this.bones[2].rotation.set(0.05, cSin * 0.08, 0);
        this.bones[3].rotation.set(0.03, cSin * 0.05, 0);
        this.bones[4].rotation.set(-0.20, -cSin * 0.12, 0);
        this.bones[5].rotation.set(-0.26, -cSin * 0.18, 0);

        if (this.restQuaternions[6]) this.bones[6].quaternion.copy(this.restQuaternions[6]);
        if (this.restQuaternions[10]) this.bones[10].quaternion.copy(this.restQuaternions[10]);

        // Authentic frog-stance climbing legs: knees splay outward so hips stay tucked close to cliff face!
        ([1, -1] as const).forEach((side) => {
          const hipIdx = side > 0 ? 14 : 18;
          const kneeIdx = side > 0 ? 15 : 19;
          const ankleIdx = side > 0 ? 16 : 20;
          const toeIdx = side > 0 ? 17 : 21;

          // Shaped step-up (foot lifts cleanly onto next foothold, then plants & pushes steadily)
          const rawLift = side > 0 ? -cSin : cSin;
          const lift = Math.pow(Math.max(0, rawLift), 1.35);
          const hipFlex = -0.44 - lift * 0.88;
          const kneeFlex = 0.68 + lift * 0.96;
          // Outward knee turnout ("frog" climbing posture) keeps center of mass close to the rock!
          const hipSplay = -side * (0.28 + lift * 0.24);

          if (this.restQuaternions[hipIdx]) {
            const qHip = new THREE.Quaternion().setFromEuler(new THREE.Euler(hipFlex, 0, hipSplay, 'XYZ'));
            this.bones[hipIdx].quaternion.copy(this.restQuaternions[hipIdx]).multiply(qHip);
          }
          if (this.restQuaternions[kneeIdx]) {
            const qKnee = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), kneeFlex);
            this.bones[kneeIdx].quaternion.copy(this.restQuaternions[kneeIdx]).multiply(qKnee);
          }
          if (this.restQuaternions[ankleIdx]) {
            // Stand firmly on toes/inside shoe edge against the rock face
            const qAnkle = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.32 - lift * 0.22);
            this.bones[ankleIdx].quaternion.copy(this.restQuaternions[ankleIdx]).multiply(qAnkle);
          }
          if (this.restQuaternions[toeIdx]) {
            this.bones[toeIdx].quaternion.copy(this.restQuaternions[toeIdx]);
          }
        });

        // Shaped reach-grip-pull Two-Bone IK: one hand stays firmly planted on the rock while the other reaches!
        this.root.updateMatrixWorld(true);
        ([1, -1] as const).forEach((side) => {
          const shoulder = side > 0 ? this.bones[7] : this.bones[11];
          const elbow = side > 0 ? this.bones[8] : this.bones[12];
          const wrist = side > 0 ? this.bones[9] : this.bones[13];

          const phaseSide = side > 0 ? climbPhase : climbPhase + Math.PI;
          const s = Math.sin(phaseSide);
          const c = Math.cos(phaseSide);
          // When c > 0, hand is actively releasing & arcing slightly away from wall to reach higher hold;
          // when c <= 0, hand is firmly gripped & pulling downward along the rock face!
          const reachArc = Math.max(0, c);
          const gripHeight = 1.34 + Math.tanh(s * 1.45) * 0.30;
          const handLocal = new THREE.Vector3(
            side * (0.21 + reachArc * 0.07),
            gripHeight,
            0.27 - reachArc * 0.04
          );
          const handWorld = this.root.localToWorld(handLocal);
          const climbPole = new THREE.Vector3(side * 0.78, -0.42, -0.38);
          this.solveTwoBoneIK(shoulder, elbow, wrist, handWorld, climbPole, 0.03);
          wrist.rotation.set(-0.42 + reachArc * 0.18, 0, side * 0.14);
        });
      } else if (isFishing) {
        if (this.mixer) {
          this.mixer.stopAllAction();
        this.currentAction = null;
        this.currentActionName = '';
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
      } else if (isHighFalling) {
        // HIGH-ALTITUDE FREE-FALL POSE (`rơi từ trên cao xuống`):
        // Arms raised & windmilling for mid-air balance, staggered legs bracing for landing, head looking down!
        if (this.mixer) {
          this.mixer.stopAllAction();
          this.currentAction = null;
          this.currentActionName = '';
        }

        const ft = Math.max(0, fallTime - 0.12);
        const blend = Math.min(1, ft / 0.12);
        const e = blend * blend * (3 - 2 * blend);
        const windWave = Math.sin(ft * 6.2);
        const windCos = Math.cos(ft * 6.2);

        this.root.position.set(0, 0.04 * e, 0);
        this.root.rotation.set(
          (-0.08 + windWave * 0.06) * e,
          0,
          Math.sin(ft * 4.4) * 0.09 * e
        );

        if (this.restPositions[0]) this.bones[0].position.copy(this.restPositions[0]);
        if (this.restQuaternions[0]) {
          const qPelv = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), windWave * 0.10 * e);
          this.bones[0].quaternion.copy(this.restQuaternions[0]).multiply(qPelv);
        }

        // Chest arched slightly, head looking down toward the landing spot
        this.bones[1].rotation.set(-0.06 * e, windWave * 0.08 * e, 0);
        this.bones[2].rotation.set(-0.05 * e, 0, 0);
        this.bones[3].rotation.set(0.04 * e, 0, 0);
        this.bones[4].rotation.set(0.14 * e, 0, 0);
        this.bones[5].rotation.set(0.24 * e, 0, 0);

        if (this.restQuaternions[6]) this.bones[6].quaternion.copy(this.restQuaternions[6]);
        if (this.restQuaternions[10]) this.bones[10].quaternion.copy(this.restQuaternions[10]);

        // Staggered mid-air legs: one knee tucked higher, other leg reaching down to meet ground
        ([1, -1] as const).forEach((side) => {
          const hipIdx = side > 0 ? 14 : 18;
          const kneeIdx = side > 0 ? 15 : 19;
          const ankleIdx = side > 0 ? 16 : 20;
          const toeIdx = side > 0 ? 17 : 21;

          const legPedal = side > 0 ? windWave : -windWave;
          const hipFlex = (-0.52 + legPedal * 0.26 - (side > 0 ? 0.18 : -0.10)) * e;
          const kneeFlex = (0.86 + legPedal * 0.28 + (side > 0 ? 0.22 : -0.14)) * e;
          const hipSplay = -side * 0.14 * e;

          if (this.restQuaternions[hipIdx]) {
            const qHip = new THREE.Quaternion().setFromEuler(new THREE.Euler(hipFlex, 0, hipSplay, 'XYZ'));
            this.bones[hipIdx].quaternion.copy(this.restQuaternions[hipIdx]).multiply(qHip);
          }
          if (this.restQuaternions[kneeIdx]) {
            const qKnee = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), kneeFlex);
            this.bones[kneeIdx].quaternion.copy(this.restQuaternions[kneeIdx]).multiply(qKnee);
          }
          if (this.restQuaternions[ankleIdx]) {
            const qAnkle = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.22 * e);
            this.bones[ankleIdx].quaternion.copy(this.restQuaternions[ankleIdx]).multiply(qAnkle);
          }
          if (this.restQuaternions[toeIdx]) {
            this.bones[toeIdx].quaternion.copy(this.restQuaternions[toeIdx]);
          }
        });

        // Arms raised outward & windmilling smoothly in the air for realistic balance!
        this.root.updateMatrixWorld(true);
        ([1, -1] as const).forEach((side) => {
          const shoulder = side > 0 ? this.bones[7] : this.bones[11];
          const elbow = side > 0 ? this.bones[8] : this.bones[12];
          const wrist = side > 0 ? this.bones[9] : this.bones[13];

          const armCycle = side > 0 ? windCos : -windCos;
          const handLocal = new THREE.Vector3(
            side * (0.46 + windWave * 0.06 * side),
            1.42 + armCycle * 0.14,
            0.14 + Math.sin(ft * 6.2 + (side > 0 ? 0.8 : -0.8)) * 0.10
          );
          const handWorld = this.root.localToWorld(handLocal);
          const fallPole = new THREE.Vector3(side * 0.65, -0.35, -0.55);
          this.solveTwoBoneIK(shoulder, elbow, wrist, handWorld, fallPole, 0.03);
          wrist.rotation.set(0.22, 0, side * 0.28);
        });
      } else if (isLandRecovering) {
        // HIGH-DROP LANDING IMPACT CROUCH & STAND-UP RECOVERY (`tiếp đất nhún gối`):
        // Phase 1 (0..0.38): Deep impact absorption crouch (knees bend, torso leans forward, arms steady)
        // Phase 2 (0.38..1.0): Smooth elastic stand-up back to upright idle!
        if (this.mixer) {
          this.mixer.stopAllAction();
          this.currentAction = null;
          this.currentActionName = '';
        }

        const lr = THREE.MathUtils.clamp(landRecoveryProgress, 0, 1);
        let c = 0;
        if (lr < 0.36) {
          c = Math.sin((lr / 0.36) * Math.PI * 0.5);
        } else {
          const u = (lr - 0.36) / 0.64;
          c = 1 - u * u * (3 - 2 * u);
        }

        this.root.position.set(0, -0.24 * c, 0.03 * c);
        this.root.rotation.set(0.46 * c, 0, 0);

        if (this.restPositions[0]) this.bones[0].position.copy(this.restPositions[0]);
        if (this.restQuaternions[0]) this.bones[0].quaternion.copy(this.restQuaternions[0]);

        this.bones[1].rotation.set(0.14 * c, 0, 0);
        this.bones[2].rotation.set(0.10 * c, 0, 0);
        this.bones[3].rotation.set(0.06 * c, 0, 0);
        this.bones[4].rotation.set(-0.14 * c, 0, 0);
        this.bones[5].rotation.set(-0.18 * c, 0, 0);

        if (this.restQuaternions[6]) this.bones[6].quaternion.copy(this.restQuaternions[6]);
        if (this.restQuaternions[10]) this.bones[10].quaternion.copy(this.restQuaternions[10]);

        ([1, -1] as const).forEach((side) => {
          const hipIdx = side > 0 ? 14 : 18;
          const kneeIdx = side > 0 ? 15 : 19;
          const ankleIdx = side > 0 ? 16 : 20;
          const toeIdx = side > 0 ? 17 : 21;

          const hipFlex = -1.16 * c;
          const kneeFlex = 1.48 * c;
          const hipSplay = -side * 0.16 * c;

          if (this.restQuaternions[hipIdx]) {
            const qHip = new THREE.Quaternion().setFromEuler(new THREE.Euler(hipFlex, 0, hipSplay, 'XYZ'));
            this.bones[hipIdx].quaternion.copy(this.restQuaternions[hipIdx]).multiply(qHip);
          }
          if (this.restQuaternions[kneeIdx]) {
            const qKnee = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), kneeFlex);
            this.bones[kneeIdx].quaternion.copy(this.restQuaternions[kneeIdx]).multiply(qKnee);
          }
          if (this.restQuaternions[ankleIdx]) {
            const qAnkle = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.34 * c);
            this.bones[ankleIdx].quaternion.copy(this.restQuaternions[ankleIdx]).multiply(qAnkle);
          }
          if (this.restQuaternions[toeIdx]) {
            this.bones[toeIdx].quaternion.copy(this.restQuaternions[toeIdx]);
          }
        });

        this.root.updateMatrixWorld(true);
        ([1, -1] as const).forEach((side) => {
          const shoulder = side > 0 ? this.bones[7] : this.bones[11];
          const elbow = side > 0 ? this.bones[8] : this.bones[12];
          const wrist = side > 0 ? this.bones[9] : this.bones[13];

          const handLocal = new THREE.Vector3(
            side * THREE.MathUtils.lerp(0.21, 0.34, c),
            THREE.MathUtils.lerp(0.78, 0.58, c),
            THREE.MathUtils.lerp(0.04, 0.24, c)
          );
          const handWorld = this.root.localToWorld(handLocal);
          const landPole = new THREE.Vector3(side * 0.65, -0.25, -0.55);
          this.solveTwoBoneIK(shoulder, elbow, wrist, handWorld, landPole, 0.03);
          wrist.rotation.set(-0.20 * c, 0, side * 0.15 * c);
        });
      } else if (isSitting) {
        // RELAXED LAKESIDE LEGS-FORWARD SIT (`phím F — ngồi duỗi chân chống tay ngắm hồ`):
        // - Keeps hip flexion safely at -1.44 rad (~82 deg) so skirts & shorts drape 100% smoothly with ZERO mesh tearing!
        // - Pelvis sits flush on the ground/rock (`y = -0.74`), legs extend comfortably forward,
        //   and both hands plant cleanly on the surface beside/behind the hips while leaning back slightly!
        if (this.mixer) {
          this.mixer.stopAllAction();
          this.currentAction = null;
          this.currentActionName = '';
        }

        this.sitElapsed += dt;
        const s = sitBlend * sitBlend * (3 - 2 * sitBlend);
        const breath = Math.sin(this.sitElapsed * 1.8);
        const gazeYaw = Math.sin(this.sitElapsed * 0.65) * 0.18 * s;

        // Dynamically drop pelvis right down onto the ground (`0.12m` seat thickness above y=0)
        const pelvisRestY = this.restPositions[0]?.y ?? 0.92;
        const sitDropY = -(pelvisRestY - 0.12) * this.root.scale.y;
        this.root.position.set(0, sitDropY * s, 0.04 * s);
        this.root.rotation.set((-0.14 + breath * 0.012) * s, 0, 0);

        if (this.restPositions[0]) this.bones[0].position.copy(this.restPositions[0]);
        if (this.restQuaternions[0]) {
          const qPelv = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.06 * s);
          this.bones[0].quaternion.copy(this.restQuaternions[0]).multiply(qPelv);
        }

        // Relaxed slight lean-back with gentle breathing & calm lakeside head look-around
        this.bones[1].rotation.set((0.04 + breath * 0.012) * s, 0, 0);
        this.bones[2].rotation.set((0.04 + breath * 0.010) * s, gazeYaw * 0.25, 0);
        this.bones[3].rotation.set(0.03 * s, gazeYaw * 0.25, 0);
        this.bones[4].rotation.set(0.06 * s, gazeYaw * 0.45, 0);
        this.bones[5].rotation.set((0.08 - breath * 0.01) * s, gazeYaw * 0.55, 0);

        if (this.restQuaternions[6]) this.bones[6].quaternion.copy(this.restQuaternions[6]);
        if (this.restQuaternions[10]) this.bones[10].quaternion.copy(this.restQuaternions[10]);

        // Legs sit comfortably on the ground with knees gently bent up (sweet spot: zero skirt distortion!)
        ([1, -1] as const).forEach((side) => {
          const hipIdx = side > 0 ? 14 : 18;
          const kneeIdx = side > 0 ? 15 : 19;
          const ankleIdx = side > 0 ? 16 : 20;
          const toeIdx = side > 0 ? 17 : 21;

          const hipFlex = (side > 0 ? -1.72 : -1.66) * s;
          const hipSplay = -side * 0.17 * s;
          const kneeFlex = (side > 0 ? 0.72 : 0.56) * s;
          const ankleFlex = (side > 0 ? -0.18 : -0.12) * s;

          if (this.restQuaternions[hipIdx]) {
            const qHip = new THREE.Quaternion().setFromEuler(new THREE.Euler(hipFlex, 0, hipSplay, 'XYZ'));
            this.bones[hipIdx].quaternion.copy(this.restQuaternions[hipIdx]).multiply(qHip);
          }
          if (this.restQuaternions[kneeIdx]) {
            const qKnee = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), kneeFlex);
            this.bones[kneeIdx].quaternion.copy(this.restQuaternions[kneeIdx]).multiply(qKnee);
          }
          if (this.restQuaternions[ankleIdx]) {
            const qAnkle = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ankleFlex);
            this.bones[ankleIdx].quaternion.copy(this.restQuaternions[ankleIdx]).multiply(qAnkle);
          }
          if (this.restQuaternions[toeIdx]) {
            this.bones[toeIdx].quaternion.copy(this.restQuaternions[toeIdx]);
          }
        });

        // Both palms plant directly onto the ground surface (`world y = 0.03m`) beside/behind the hips!
        this.root.updateMatrixWorld(true);
        const groundPalmLocalY = (-sitDropY + 0.03) / Math.max(0.01, this.root.scale.y);
        ([1, -1] as const).forEach((side) => {
          const shoulder = side > 0 ? this.bones[7] : this.bones[11];
          const elbow = side > 0 ? this.bones[8] : this.bones[12];
          const wrist = side > 0 ? this.bones[9] : this.bones[13];

          const handLocal = new THREE.Vector3(
            THREE.MathUtils.lerp(side * 0.21, side * 0.30, s),
            THREE.MathUtils.lerp(0.78, groundPalmLocalY, s),
            THREE.MathUtils.lerp(0.04, -0.14, s)
          );
          const handWorld = this.root.localToWorld(handLocal);
          const sitPole = new THREE.Vector3(side * 0.55, -0.25, -0.75);
          this.solveTwoBoneIK(shoulder, elbow, wrist, handWorld, sitPole, 0.03);
          wrist.rotation.set(-0.78 * s, 0, side * 0.14 * s);
        });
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

      if (!isFishing && !isClimbing && !isMantling && !isHighFalling && !isLandRecovering && !isSitting && this.mixer) {
        this.mixer.update(dt);
      }
    }
  }
}
