import * as THREE from 'three';
import { LocomotionMode, WardrobeSelection } from '../types';
import { CustomDracoClient, createSkinAnimation } from '../player/PlayerDracoLoader';
import { PlayerEyeController, PlayerExpression } from '../player/PlayerExpressions';
import {
  CustomOutfitSpec,
  customOutfitRegistry,
  getCustomOutfitMaterial
} from '../player/CustomOutfitSystem';
import {
  buildBunFreeHair5BaseGeometry,
  buildHighWavyPonytailGeometry,
  buildTrimmedCapHairGeometry,
  createAnimatedWavyHairMaterial,
  createAnglerBucketHatGroup,
  createBackwardRedCapGroup,
  createCustomBackpackGroup,
  createLongWavyChestnutHairGroup,
  createVdtLogoTexture,
  HairPhysicsUniforms,
  replaceTop1EmblemsWithVdt,
  replaceTop2BackpackEmblemWithVdt,
  splitHairAccessoryGeometry,
  splitTopAndBagGeometry,
  tintBackwardCapGroup
} from '../player/PlayerAccessories';

export { CustomDracoClient, createSkinAnimation };

interface SharedAvatarPalettes {
  atlasTex: THREE.Texture;
  skinAtlasTex: THREE.Texture;
  outfitGrad: THREE.DataTexture;
  skinGrad: THREE.DataTexture;
}

let sharedPalettePromise: Promise<SharedAvatarPalettes> | null = null;

function getSharedAvatarPalettes(): Promise<SharedAvatarPalettes> {
  if (sharedPalettePromise) return sharedPalettePromise;
  sharedPalettePromise = (async () => {
    const texLoader = new THREE.TextureLoader();
    const rawAtlas = await texLoader.loadAsync('/assets/avatar/atlas.png');
    let atlasTex: THREE.Texture = rawAtlas;
    let skinAtlasTex: THREE.Texture = rawAtlas;
    try {
      const img = rawAtlas.image as HTMLImageElement;
      if (img && img.width > 0 && img.height > 0) {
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
              d[i] = 36;
              d[i + 1] = 22;
              d[i + 2] = 18;
            } else if (lum > 0.88 && chroma < 0.10) {
              d[i] = 252;
              d[i + 1] = 250;
              d[i + 2] = 248;
            } else if (g > r * 1.04 || b > r * 1.05) {
              d[i] = 44;
              d[i + 1] = 26;
              d[i + 2] = 18;
            } else {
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

    return {
      atlasTex,
      skinAtlasTex,
      outfitGrad: makeToonGradient([138, 200, 255]),
      skinGrad: makeToonGradient([196, 228, 255])
    };
  })();
  return sharedPalettePromise;
}

/**
 * Strict 3D Garment Layering Order (innermost -> outermost) so overlapping clothes, straps,
 * hair, and hats ALWAYS resolve in exact physical wearing order with ZERO z-fighting or bleed-through!
 * (True 3D depthTest remains ON so rear items stay occluded behind the body when viewed from front.)
 */
const enum GarmentLayer {
  Body = 0,     // Skin, limbs, eyes (innermost)
  Bottom = 1,   // Pants, skirts, shoes (over skin)
  Top = 2,      // Shirts, jerseys, jackets (over pants waist & torso skin)
  TopDecal = 3, // Shirt emblems/logos (over shirt)
  Bag = 4,      // Crossbody bags, straps, backpacks & bag logos (over shirts)
  Hair = 5,     // Hairstyles (drapes cleanly over shoulders, shirts & straps)
  Hat = 6       // Caps & hats (outermost over hair)
}

const LAYER_OFFSET_FACTOR: Record<GarmentLayer, number> = {
  [GarmentLayer.Body]: 0,
  [GarmentLayer.Bottom]: -0.25,
  [GarmentLayer.Top]: -0.55,
  [GarmentLayer.TopDecal]: -2.2,
  [GarmentLayer.Bag]: -0.85,
  [GarmentLayer.Hair]: -1.1,
  [GarmentLayer.Hat]: -1.35
};

const LAYER_OFFSET_UNITS: Record<GarmentLayer, number> = {
  [GarmentLayer.Body]: 0,
  [GarmentLayer.Bottom]: -0.5,
  [GarmentLayer.Top]: -1.0,
  [GarmentLayer.TopDecal]: -2.0,
  [GarmentLayer.Bag]: -1.5,
  [GarmentLayer.Hair]: -2.0,
  [GarmentLayer.Hat]: -2.5
};

function applyGarmentLayerToObject(obj: THREE.Object3D, layer: GarmentLayer): void {
  const factor = LAYER_OFFSET_FACTOR[layer];
  const units = LAYER_OFFSET_UNITS[layer];
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.renderOrder = 10 + layer;
      mesh.userData.__garmentLayer = layer;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m && layer > GarmentLayer.Body) {
          m.polygonOffset = true;
          m.polygonOffsetFactor = factor;
          m.polygonOffsetUnits = units;
        }
      }
    }
  });
}

export class MessengerSkinnedPlayer {
  public readonly root = new THREE.Group();
  public skeleton!: THREE.Skeleton;
  public bones: THREE.Bone[] = [];
  public restPositions: THREE.Vector3[] = [];
  public restQuaternions: THREE.Quaternion[] = [];
  public restScales: THREE.Vector3[] = [];
  private staticIdleQuats: THREE.Quaternion[] = [];
  private firstPersonHeadHidden = false;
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
  private customBucketHat: THREE.Group | null = null;
  private customLongWavyHair: THREE.Group | null = null;
  private longWavyBaseMesh: THREE.SkinnedMesh | null = null;
  private highPonytailMesh: THREE.SkinnedMesh | null = null;
  private dracoHeadphonesMesh: THREE.SkinnedMesh | null = null;
  private dracoMaskMesh: THREE.SkinnedMesh | null = null;
  private hairPhysicsUniforms: HairPhysicsUniforms | null = null;
  private hairHatFitUniform = { value: 0 };
  private hairPhysicsSpeed = 0;
  private hairPhysicsAir = 0;
  private customBackpack: { group: THREE.Group; setStyle: (bagIndex: number) => void } | null = null;
  private customCapBaseHairMesh: THREE.SkinnedMesh[] | THREE.SkinnedMesh | null = null;
  private pendingWardrobe: WardrobeSelection | null = null;
  public topMeshes: THREE.SkinnedMesh[] = [];
  private dracoBagMeshes: (THREE.SkinnedMesh | null)[] = [];
  private top1ChestDecal: THREE.SkinnedMesh | null = null;
  private top1BagDecal: THREE.SkinnedMesh | null = null;
  private top2BagDecal: THREE.SkinnedMesh | null = null;
  public bottomMeshes: THREE.SkinnedMesh[] = [];
  public shoesMeshes: THREE.SkinnedMesh[] = [];

  // Dedicated anime eye expression & blinking controller (`src/player/PlayerExpressions.ts`)
  private eyeController = new PlayerEyeController();
  private sitElapsed = 0;
  private smoothPelvisYaw = 0;
  public boatSeatZOffset = 0;
  public boatBodySwayRoll = 0;
  public boatBodySwayPitch = 0;
  public boatHeadLookYaw = 0;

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
    // 1. Reuse globally cached palette & toon-gradient textures (0ms join stutter for remote players!)
    const { atlasTex, skinAtlasTex, outfitGrad, skinGrad } = await getSharedAvatarPalettes();

    this.material = new THREE.MeshToonMaterial({
      map: atlasTex,
      gradientMap: outfitGrad,
      color: new THREE.Color(0.92, 0.92, 0.94),
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1.8,
      polygonOffsetUnits: -1.8
    });
    // Subtle 2.6mm outward shell offset so built-in shirts/pants/shoes NEVER clip with body skin during movement!
    this.material.customProgramCacheKey = () => 'builtin-outfit-shell-offset-v1';
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\ntransformed += objectNormal * 0.0026;`
      );
    };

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
    this.eyeMaterial = new THREE.MeshToonMaterial({
      map: this.eyeController.texture,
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

    // Compute rest boneInverses in pure root-scaled local space (1.05 scale, origin 0,0,0)
    // so both local & moving remote avatars have identical cap/hair fit and ZERO boat-motion stretching!
    const restScaleRoot = new THREE.Group();
    restScaleRoot.scale.copy(this.root.scale);
    roots.forEach((r) => restScaleRoot.add(this.bones[r]));
    restScaleRoot.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);
    roots.forEach((r) => restScaleRoot.remove(this.bones[r]));
    this.restPositions = this.bones.map((b) => b.position.clone());
    this.restQuaternions = this.bones.map((b) => b.quaternion.clone());
    this.restScales = this.bones.map((b) => b.scale.clone());

    // Dedicated lightweight material clones per GarmentLayer (sharing the exact same atlas texture!)
    // so each clothing tier has its own hardware polygonOffset depth bias without affecting lower layers.
    const makeLayerMat = (layer: GarmentLayer): THREE.Material => {
      const m = this.material.clone();
      if (layer > GarmentLayer.Body) {
        m.polygonOffset = true;
        m.polygonOffsetFactor = LAYER_OFFSET_FACTOR[layer];
        m.polygonOffsetUnits = LAYER_OFFSET_UNITS[layer];
      }
      return m;
    };
    const bottomLayerMat = makeLayerMat(GarmentLayer.Bottom);
    const topLayerMat = makeLayerMat(GarmentLayer.Top);
    const bagLayerMat = makeLayerMat(GarmentLayer.Bag);
    const hatLayerMat = makeLayerMat(GarmentLayer.Hat);
    const hairLayerMat = makeLayerMat(GarmentLayer.Hair);
    hairLayerMat.customProgramCacheKey = () => 'hair-layer-hat-fit';
    hairLayerMat.onBeforeCompile = (shader) => {
      shader.uniforms.uHairHatFit = this.hairHatFitUniform;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uHairHatFit;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed += objectNormal * 0.0026;
        if (uHairHatFit > 0.5) {
          vec3 hatC = vec3(0.0, 1.538, -0.012);
          vec3 relH = transformed - hatC;
          float frontT = smoothstep(-0.08, 0.10, relH.z);
          float rimY = mix(-0.018, 0.056, frontT);
          float aboveRim = smoothstep(rimY - 0.025, rimY + 0.028, relH.y);
          if (aboveRim > 0.001) {
            float radXZ = length(relH.xz);
            float maxXZ = mix(0.128, 0.138, frontT);
            if (radXZ > maxXZ && radXZ > 0.0001) {
              float targetXZ = mix(radXZ, maxXZ, aboveRim);
              transformed.xz = hatC.xz + relH.xz * (targetXZ / radXZ);
            }
            if (relH.y > 0.098) {
              transformed.y = mix(transformed.y, hatC.y + 0.098, aboveRim);
            }
          }
          if (uHairHatFit < 1.5 && relH.z < -0.04) {
            float brimBand = smoothstep(-0.082, -0.022, relH.y) * (1.0 - smoothstep(0.022, 0.068, relH.y));
            if (brimBand > 0.001 && transformed.z < -0.124) {
              transformed.z = mix(transformed.z, -0.124, brimBand);
            }
          }
        }`
      );
    };

    // 3. Helper to create and bind a SkinnedMesh sharing this exact skeleton.
    //    CRITICAL: Always pass identity `new THREE.Matrix4()` as bindMatrix so Three.js NEVER
    //    recomputes `skeleton.calculateInverses()` using a moving boat's world transform mid-load!
    const bindAccessory = (
      geo: THREE.BufferGeometry,
      visible = true,
      mat: THREE.Material | THREE.Material[] = this.material,
      attachSkeleton = false,
      layer: GarmentLayer = GarmentLayer.Body
    ): THREE.SkinnedMesh => {
      geo.computeVertexNormals();
      const sm = new THREE.SkinnedMesh(geo, mat);
      sm.frustumCulled = false;
      sm.castShadow = true;
      sm.receiveShadow = true;
      sm.visible = visible;
      if (attachSkeleton) {
        roots.forEach((r) => sm.add(this.skeleton.bones[r]));
      }
      sm.bind(this.skeleton, new THREE.Matrix4());
      sm.normalizeSkinWeights();
      applyGarmentLayerToObject(sm, layer);
      this.root.add(sm);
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
    let hair5RawGeo: THREE.BufferGeometry | null = null;
    for (let i = 1; i <= 6; i++) {
      try {
        const geo = await this.client.load(`/assets/avatar/accessories/hair${i}.drc`);
        if (geo) {
          if (i === 1) hair1RawGeo = geo;
          if (i === 5) hair5RawGeo = geo;
          // Surgically extract over-ear headphones & face mask into independent head/face accessories!
          const { hairGeo, headphonesGeo, maskGeo } = splitHairAccessoryGeometry(geo, baseGeo);
          this.hairMeshes.push(bindAccessory(hairGeo, false, hairLayerMat, false, GarmentLayer.Hair));
          if (headphonesGeo && !this.dracoHeadphonesMesh) {
            this.dracoHeadphonesMesh = bindAccessory(headphonesGeo, false, hatLayerMat, false, GarmentLayer.Hat);
          }
          if (maskGeo && !this.dracoMaskMesh) {
            this.dracoMaskMesh = bindAccessory(maskGeo, false, hatLayerMat, false, GarmentLayer.Hat);
          }
        }
      } catch (e) {
        console.warn(`Failed hair${i}.drc`, e);
      }
    }
    if (hair1RawGeo) {
      const trimmedGeo = buildTrimmedCapHairGeometry(hair1RawGeo, baseGeo);
      this.customCapBaseHairMesh = bindAccessory(trimmedGeo, true, hairLayerMat, false, GarmentLayer.Hair);
    }
    const { material: chestnutHairMat, uniforms: hairUniforms } = createAnimatedWavyHairMaterial(outfitGrad);
    this.hairPhysicsUniforms = hairUniforms;
    if (hair5RawGeo) {
      // TOC_07: Long Wavy Chestnut-Brown Female Hair (single seamless SkinnedMesh)
      const bunFreeHair5 = buildBunFreeHair5BaseGeometry(hair5RawGeo, baseGeo);
      this.longWavyBaseMesh = bindAccessory(bunFreeHair5, false, chestnutHairMat, false, GarmentLayer.Hair);

      // TOC_08: High Wavy Chestnut-Brown Ponytail (single multi-material SkinnedMesh: hair + burgundy hair tie)
      const highPonytailGeo = buildHighWavyPonytailGeometry(hair5RawGeo, baseGeo);
      const hairTieMat = new THREE.MeshToonMaterial({
        color: 0x8e3338,
        gradientMap: outfitGrad,
        side: THREE.DoubleSide
      });
      this.highPonytailMesh = bindAccessory(
        highPonytailGeo,
        false,
        [chestnutHairMat, hairTieMat],
        false,
        GarmentLayer.Hair
      );
    }
    if (this.bones[5]) {
      const capGroup = createBackwardRedCapGroup(this.root, this.bones[5], baseGeo, outfitGrad);
      capGroup.visible = true;
      applyGarmentLayerToObject(capGroup, GarmentLayer.Hat);
      this.bones[5].add(capGroup);
      this.customBackwardCapHair = capGroup;

      const bucketHat = createAnglerBucketHatGroup(this.root, this.bones[5], baseGeo, outfitGrad);
      bucketHat.visible = false;
      applyGarmentLayerToObject(bucketHat, GarmentLayer.Hat);
      this.bones[5].add(bucketHat);
      this.customBucketHat = bucketHat;

      const longWavyHair = createLongWavyChestnutHairGroup(
        this.root,
        this.bones[5],
        baseGeo,
        outfitGrad,
        chestnutHairMat
      );
      longWavyHair.visible = false;
      applyGarmentLayerToObject(longWavyHair, GarmentLayer.Hair);
      this.bones[5].add(longWavyHair);
      this.customLongWavyHair = longWavyHair;
    }
    if (this.bones[2]) {
      const pack = createCustomBackpackGroup(outfitGrad);
      pack.group.visible = false;
      applyGarmentLayerToObject(pack.group, GarmentLayer.Bag);
      this.bones[2].add(pack.group);
      this.customBackpack = pack;
    }

    // 6. Load Tops (1..9) & cleanly split every shirt (`shirtGeo`) from its sculpted Draco bag (`bagGeo`)!
    for (let i = 1; i <= 9; i++) {
      try {
        const geo = await this.client.load(`/assets/avatar/accessories/top${i}.drc`);
        if (geo) {
          if (i === 1) {
            const { cleanedGeo, chestDecalGeo, bagDecalGeo } = replaceTop1EmblemsWithVdt(geo);
            const { shirtGeo, bagGeo } = splitTopAndBagGeometry(cleanedGeo);
            this.topMeshes.push(bindAccessory(shirtGeo, true, topLayerMat, false, GarmentLayer.Top));
            this.dracoBagMeshes.push(bagGeo ? bindAccessory(bagGeo, true, bagLayerMat, false, GarmentLayer.Bag) : null);

            if (chestDecalGeo) {
              const chestMat = new THREE.MeshToonMaterial({
                map: createVdtLogoTexture('#a81624'),
                gradientMap: outfitGrad,
                color: new THREE.Color(0.95, 0.95, 0.96),
                transparent: true,
                alphaTest: 0.15,
                depthWrite: false,
                polygonOffset: true,
                polygonOffsetFactor: -3.3,
                side: THREE.DoubleSide
              });
              const cm = bindAccessory(chestDecalGeo, true, chestMat, false, GarmentLayer.TopDecal);
              cm.castShadow = false;
              this.top1ChestDecal = cm;
            }
            if (bagDecalGeo) {
              const bagMat = new THREE.MeshToonMaterial({
                map: createVdtLogoTexture('#f6f6f6'),
                gradientMap: outfitGrad,
                color: new THREE.Color(0.95, 0.95, 0.96),
                transparent: true,
                alphaTest: 0.15,
                depthWrite: false,
                polygonOffset: true,
                polygonOffsetFactor: -4.8,
                side: THREE.DoubleSide
              });
              const bm = bindAccessory(bagDecalGeo, true, bagMat, false, GarmentLayer.Bag);
              bm.castShadow = false;
              this.top1BagDecal = bm;
            }
          } else if (i === 2) {
            const { shirtGeo, bagGeo } = splitTopAndBagGeometry(geo);
            this.topMeshes.push(bindAccessory(shirtGeo, false, topLayerMat, false, GarmentLayer.Top));
            if (bagGeo) {
              const { cleanedBagGeo, bagDecalGeo } = replaceTop2BackpackEmblemWithVdt(bagGeo);
              this.dracoBagMeshes.push(bindAccessory(cleanedBagGeo, false, bagLayerMat, false, GarmentLayer.Bag));
              if (bagDecalGeo) {
                const bagMat = new THREE.MeshToonMaterial({
                  map: createVdtLogoTexture('#f6f6f6'),
                  gradientMap: outfitGrad,
                  color: new THREE.Color(0.95, 0.95, 0.96),
                  transparent: true,
                  alphaTest: 0.15,
                  depthWrite: false,
                  polygonOffset: true,
                  polygonOffsetFactor: -4.8,
                  side: THREE.DoubleSide
                });
                const bm = bindAccessory(bagDecalGeo, false, bagMat, false, GarmentLayer.Bag);
                bm.castShadow = false;
                this.top2BagDecal = bm;
              }
            } else {
              this.dracoBagMeshes.push(null);
            }
          } else {
            const { shirtGeo, bagGeo } = splitTopAndBagGeometry(geo);
            this.topMeshes.push(bindAccessory(shirtGeo, false, topLayerMat, false, GarmentLayer.Top));
            this.dracoBagMeshes.push(bagGeo ? bindAccessory(bagGeo, false, bagLayerMat, false, GarmentLayer.Bag) : null);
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
          this.bottomMeshes.push(bindAccessory(geo, i === 1, bottomLayerMat, false, GarmentLayer.Bottom));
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
          this.shoesMeshes.push(bindAccessory(geo, i === 1, bottomLayerMat, false, GarmentLayer.Bottom));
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
        this.mixer.update(0.001);
        this.staticIdleQuats = this.bones.map((b) => b.quaternion.clone());
      }
    }

    this.isReady = true;
    if (this.pendingWardrobe) {
      this.setWardrobe(this.pendingWardrobe);
    }
    if (this.firstPersonHeadHidden) {
      this.applyFirstPersonHeadState();
    }
    customOutfitRegistry.onChange(() => {
      if (this.isReady && this.pendingWardrobe) {
        this.setWardrobe(this.pendingWardrobe);
      }
    });
  }

  private applyMeshSpec(mesh: THREE.Mesh, spec: CustomOutfitSpec | null): void {
    if (!mesh.userData.__origMat) {
      mesh.userData.__origMat = mesh.material;
    }
    mesh.material = spec ? getCustomOutfitMaterial(spec) : (mesh.userData.__origMat as THREE.Material);
    const layer = (mesh.userData.__garmentLayer as GarmentLayer | undefined) ?? GarmentLayer.Body;
    applyGarmentLayerToObject(mesh, layer);
  }

  public setWardrobe(selection: WardrobeSelection): void {
    this.pendingWardrobe = { ...selection };
    if (!this.isReady) return;

    const hatIdx = selection.hatIndex ?? 0;
    const bagIdx = selection.bagIndex ?? 0;
    const eyeIdx = selection.eyeIndex ?? 0;
    const headAccIdx = selection.headAccessoryIndex ?? 0;
    const faceAccIdx = selection.faceAccessoryIndex ?? 0;

    const customTop = customOutfitRegistry.get('top', selection.topIndex);
    const customBottom = customOutfitRegistry.get('bottom', selection.bottomIndex);
    const customShoes = customOutfitRegistry.get('shoes', selection.shoesIndex);
    const customHair = customOutfitRegistry.get('hair', selection.hairIndex);
    const customHat = customOutfitRegistry.get('hat', hatIdx);
    const customBag = customOutfitRegistry.get('bag', bagIdx);
    const customEye = customOutfitRegistry.get('eye', eyeIdx);
    const customHeadAcc = customOutfitRegistry.get('head_accessory', headAccIdx);
    const customFaceAcc = customOutfitRegistry.get('face_accessory', faceAccIdx);

    // 1. Eyes (Mắt)
    this.eyeController.setEyeStyle(customEye ? customEye.baseIndex : eyeIdx);

    // 2. Hats (Mũ) — supports built-in hats AND custom JSON hats!
    const effHatIdx = customHat ? customHat.baseIndex : hatIdx;
    const wearingBackwardCap = effHatIdx === 0 || effHatIdx === 2 || effHatIdx === 3;
    const wearingBucketHat = effHatIdx === 4;
    const wearingAnyHat = wearingBackwardCap || wearingBucketHat;
    if (this.customBackwardCapHair) {
      this.customBackwardCapHair.visible = wearingBackwardCap;
      if (wearingBackwardCap) {
        if (customHat) {
          const mat = getCustomOutfitMaterial(customHat);
          this.customBackwardCapHair.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              if (!mesh.userData.__origMat) mesh.userData.__origMat = mesh.material;
              mesh.material = mat;
            }
          });
        } else {
          this.customBackwardCapHair.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh && obj.userData.__origMat) {
              (obj as THREE.Mesh).material = obj.userData.__origMat as THREE.Material;
            }
          });
          tintBackwardCapGroup(this.customBackwardCapHair, effHatIdx);
        }
      }
    }
    if (this.customBucketHat) {
      this.customBucketHat.visible = wearingBucketHat;
      if (wearingBucketHat) {
        const mat = customHat ? getCustomOutfitMaterial(customHat) : null;
        this.customBucketHat.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            this.applyMeshSpec(obj as THREE.Mesh, customHat);
            if (mat) (obj as THREE.Mesh).material = mat;
          }
        });
      }
    }

    // 3. Hair (Tóc) — supports built-in hair (0..5), trimmed boy hair (6), long wavy chestnut hair (7), AND custom JSON hair!
    const hatFitMode = wearingBackwardCap ? 1 : wearingBucketHat ? 2 : 0;
    this.hairHatFitUniform.value = hatFitMode;
    if (this.hairPhysicsUniforms) {
      this.hairPhysicsUniforms.uHairHatFit.value = hatFitMode;
    }
    const totalHairs =
      this.hairMeshes.length +
      (this.customCapBaseHairMesh ? 1 : 0) +
      (this.customLongWavyHair ? 1 : 0) +
      (this.highPonytailMesh ? 1 : 0);
    const rawHairIdx = customHair ? customHair.baseIndex : selection.hairIndex;
    const hairIdx = ((rawHairIdx % totalHairs) + totalHairs) % totalHairs;
    const isTrimmedBoyHair = hairIdx === this.hairMeshes.length;
    const isLongWavyHair = hairIdx === this.hairMeshes.length + 1;
    const isHighPonytailHair = hairIdx === this.hairMeshes.length + 2;
    this.hairMeshes.forEach((m, i) => {
      if (isLongWavyHair || isHighPonytailHair) {
        m.visible = false;
      } else if (isTrimmedBoyHair) {
        m.visible = !wearingAnyHat && i === 0;
      } else {
        m.visible = i === hairIdx;
      }
      if (m.visible) this.applyMeshSpec(m, customHair);
    });
    if (this.customCapBaseHairMesh && !Array.isArray(this.customCapBaseHairMesh)) {
      this.customCapBaseHairMesh.visible = isTrimmedBoyHair && wearingAnyHat;
      if (this.customCapBaseHairMesh.visible) {
        this.applyMeshSpec(this.customCapBaseHairMesh, customHair);
      }
    }
    if (this.longWavyBaseMesh) {
      this.longWavyBaseMesh.visible = isLongWavyHair;
      if (isLongWavyHair) {
        this.applyMeshSpec(this.longWavyBaseMesh, customHair);
      }
    }
    if (this.highPonytailMesh) {
      this.highPonytailMesh.visible = isHighPonytailHair;
      if (isHighPonytailHair) {
        this.applyMeshSpec(this.highPonytailMesh, customHair);
      }
    }
    // 3.5. Head Accessories (Phụ kiện đầu: Tai nghe — independent of hair & face!)
    const effHeadAccIdx = customHeadAcc ? customHeadAcc.baseIndex : headAccIdx;
    const wearHeadphones = effHeadAccIdx === 1;
    if (this.dracoHeadphonesMesh) {
      this.dracoHeadphonesMesh.visible = wearHeadphones;
      if (wearHeadphones) {
        this.applyMeshSpec(this.dracoHeadphonesMesh, customHeadAcc);
      }
    }
    // 3.6. Face Accessories (Phụ kiện mặt: Khẩu trang — independent of hair & head!)
    const effFaceAccIdx = customFaceAcc ? customFaceAcc.baseIndex : faceAccIdx;
    const wearMask = effFaceAccIdx === 1;
    if (this.dracoMaskMesh) {
      this.dracoMaskMesh.visible = wearMask;
      if (wearMask) {
        this.applyMeshSpec(this.dracoMaskMesh, customFaceAcc);
      }
    }
    if (this.customLongWavyHair) {
      // TOC_07 (including both cheek-hugging face-framing side-locks) is now 100% ONE unified seamless SkinnedMesh (`longWavyBaseMesh`)!
      this.customLongWavyHair.visible = false;
    }

    // 4. Tops (Áo) — supports built-in shirts AND custom JSON designed shirts!
    const rawTopIdx = customTop ? customTop.baseIndex : selection.topIndex;
    const topIdx = ((rawTopIdx % this.topMeshes.length) + this.topMeshes.length) % this.topMeshes.length;
    this.topMeshes.forEach((m, i) => {
      m.visible = i === topIdx;
      if (m.visible) this.applyMeshSpec(m, customTop);
    });
    if (this.top1ChestDecal) {
      this.top1ChestDecal.visible = !customTop && topIdx === 0;
    }

    // 5. Bags (Túi xách) — supports built-in bags AND custom JSON bags!
    const effBagIdx = customBag ? customBag.baseIndex : bagIdx;
    const activeDracoBagSlot = effBagIdx === 0 ? 0 : effBagIdx >= 2 && effBagIdx <= 6 ? effBagIdx - 1 : -1;
    this.dracoBagMeshes.forEach((bm, i) => {
      if (bm) {
        bm.visible = i === activeDracoBagSlot;
        if (bm.visible) this.applyMeshSpec(bm, customBag);
      }
    });
    if (this.top1BagDecal) {
      this.top1BagDecal.visible = !customBag && activeDracoBagSlot === 0;
    }
    if (this.top2BagDecal) {
      this.top2BagDecal.visible = !customBag && activeDracoBagSlot === 1;
    }
    if (this.customBackpack) {
      const show3DPack = effBagIdx >= 7;
      this.customBackpack.group.visible = show3DPack;
      if (show3DPack) {
        this.customBackpack.setStyle(Math.min(4, Math.max(2, effBagIdx - 5)));
        if (customBag) {
          const mat = getCustomOutfitMaterial(customBag);
          this.customBackpack.group.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              if (!mesh.userData.__origMat) mesh.userData.__origMat = mesh.material;
              mesh.material = mat;
            }
          });
        } else {
          this.customBackpack.group.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh && obj.userData.__origMat) {
              (obj as THREE.Mesh).material = obj.userData.__origMat as THREE.Material;
            }
          });
        }
      }
    }

    // 6. Bottoms (Quần) & Shoes (Giày) — supports built-in AND custom JSON designs!
    const rawBottomIdx = customBottom ? customBottom.baseIndex : selection.bottomIndex;
    const bottomIdx = ((rawBottomIdx % this.bottomMeshes.length) + this.bottomMeshes.length) % this.bottomMeshes.length;
    this.bottomMeshes.forEach((m, i) => {
      m.visible = i === bottomIdx;
      if (m.visible) this.applyMeshSpec(m, customBottom);
    });

    const rawShoesIdx = customShoes ? customShoes.baseIndex : selection.shoesIndex;
    const shoesIdx = ((rawShoesIdx % this.shoesMeshes.length) + this.shoesMeshes.length) % this.shoesMeshes.length;
    this.shoesMeshes.forEach((m, i) => {
      m.visible = i === shoesIdx;
      if (m.visible) this.applyMeshSpec(m, customShoes);
    });

    if (this.firstPersonHeadHidden) {
      this.applyFirstPersonHeadState();
    }
  }

  private applyFirstPersonHeadState(): void {
    const hidden = this.firstPersonHeadHidden;
    if (this.eyeMaterial) {
      this.eyeMaterial.visible = !hidden;
    }
    if (this.bones[5]) {
      if (hidden) {
        this.bones[5].scale.setScalar(0.0001);
      } else if (this.restScales[5]) {
        this.bones[5].scale.copy(this.restScales[5]);
      } else {
        this.bones[5].scale.set(1, 1, 1);
      }
    }
    if (hidden) {
      this.hairMeshes.forEach((m) => {
        m.visible = false;
      });
      if (this.customCapBaseHairMesh && !Array.isArray(this.customCapBaseHairMesh)) {
        this.customCapBaseHairMesh.visible = false;
      }
      if (this.longWavyBaseMesh) this.longWavyBaseMesh.visible = false;
      if (this.highPonytailMesh) this.highPonytailMesh.visible = false;
      if (this.dracoHeadphonesMesh) this.dracoHeadphonesMesh.visible = false;
      if (this.dracoMaskMesh) this.dracoMaskMesh.visible = false;
      if (this.customBackwardCapHair) this.customBackwardCapHair.visible = false;
      if (this.customBucketHat) this.customBucketHat.visible = false;
      if (this.customLongWavyHair) this.customLongWavyHair.visible = false;
    }
  }

  /**
   * True Full-Body First-Person Mode:
   * Keeps torso, arms, hands, legs, shoes, backpack & clothes 100% VISIBLE while collapsing ONLY
   * the head bone (`bones[5]`) and hiding head-worn hair/hats/eyes/accessories so the player can
   * see their own hands, legs, and feet when looking down or boating/fishing — with ZERO skull clipping!
   */
  public setFirstPersonHeadHidden(hidden: boolean): void {
    if (this.firstPersonHeadHidden === hidden) {
      if (hidden && this.bones[5]) {
        this.bones[5].scale.setScalar(0.0001);
      }
      return;
    }
    this.firstPersonHeadHidden = hidden;
    this.root.visible = true;
    if (!hidden && this.isReady && this.pendingWardrobe) {
      this.setWardrobe(this.pendingWardrobe);
    }
    this.applyFirstPersonHeadState();
  }

  public getHeadPivotWorldPos(target = new THREE.Vector3()): THREE.Vector3 | null {
    if (!this.isReady || !this.bones[5]) return null;
    this.root.updateMatrixWorld(true);
    return this.bones[5].getWorldPosition(target);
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

    // Realtime GPU hair physics: lakeside breeze sway + dynamic running trail & bounce + jump float!
    if (this.hairPhysicsUniforms) {
      this.hairPhysicsUniforms.uHairTime.value += dt;
      const targetSpeed = mode === 'boating' ? 0.16 : Math.min(1.35, locoSpeed * 1.15);
      const targetAir = isJumping ? 1.0 : 0.0;
      this.hairPhysicsSpeed += (targetSpeed - this.hairPhysicsSpeed) * Math.min(1, dt * 8.0);
      this.hairPhysicsAir += (targetAir - this.hairPhysicsAir) * Math.min(1, dt * 9.0);
      this.hairPhysicsUniforms.uHairSpeed.value = this.hairPhysicsSpeed;
      this.hairPhysicsUniforms.uHairAir.value = this.hairPhysicsAir;
    }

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
    const activeExpr: PlayerExpression =
      this.waterPlungeTimer > 0.15
        ? 'surprised'
        : mode === 'swimming' && locoSpeed > 0.6
          ? 'focused'
          : expression;
    this.eyeController.update(dt, activeExpr);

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
      const activeZ = -0.070 + this.boatSeatZOffset + Math.cos(stablePelvisYaw) * 0.055 + (isFishing ? 0 : surgeZ);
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
      const swayRoll = this.boatBodySwayRoll;
      const swayPitch = this.boatBodySwayPitch;
      const headLook = this.boatHeadLookYaw;
      if (isFishing) {
        this.bones[1].rotation.set(torsoPitch * 0.45, safeSpineYaw * 0.40, swayRoll * 0.22);
        this.bones[2].rotation.set(torsoPitch * 0.35, safeSpineYaw * 0.35, swayRoll * 0.18);
        this.bones[3].rotation.set(torsoPitch * 0.20, safeSpineYaw * 0.25, swayRoll * 0.12);
        this.bones[4].rotation.set(-torsoPitch * 0.20, 0, -swayRoll * 0.14);
        this.bones[5].rotation.set(-torsoPitch * 0.20, 0, -swayRoll * 0.14);
      } else {
        const effPitch = rowPitch + swayPitch;
        this.bones[1].rotation.set(effPitch * 0.55, safeSpineYaw * 0.40, swayRoll * 0.42);
        this.bones[2].rotation.set(effPitch * 0.25, safeSpineYaw * 0.35, swayRoll * 0.34);
        this.bones[3].rotation.set(effPitch * 0.20, safeSpineYaw * 0.25, swayRoll * 0.24);
        this.bones[4].rotation.set(-effPitch * 0.32, headLook * 0.45, -swayRoll * 0.28);
        this.bones[5].rotation.set(-effPitch * 0.30, headLook * 0.55, -swayRoll * 0.28);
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
        plungeDipY = -envelope * 0.28 * (1 - plungeProgress * 0.35) * this.waterPlungeIntensity;
        plungePitch = Math.sin(plungeProgress * Math.PI * 1.15) * 0.30 * this.waterPlungeIntensity;
      }

      // 2. Root waterline height & prone tilt (calibrated so head, shoulders & breaststroke arms stay clearly visible!)
      const treadY = -1.14 + Math.sin(this.swimElapsed * 2.3) * 0.032;
      const proneY = -0.36 + strokeSurge * (0.055 + sprintBoost * 0.018);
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
        this.afkTimer = 0;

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
        this.afkTimer = 0;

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

        // Smoothly transitions between:
        // - `crouchS -> 1` (waiting for bite): deep athletic riverside crouch / kneel (`ngồi khụy gối xuống`)
        // - `crouchS -> 0` (bite / reeling / casting): springs up into braced khom/pulling stance (`đứng khom lên kéo cá`)!
        const crouchS = sitBlend * sitBlend * (3 - 2 * sitBlend);
        const bracePull = THREE.MathUtils.clamp(-torsoPitch * 2.2, 0, 1) * (1 - crouchS);
        const rootY = THREE.MathUtils.lerp(-0.055 * bracePull, -0.34, crouchS);
        const rootZ = THREE.MathUtils.lerp(-0.03 * bracePull, 0.04, crouchS);
        this.root.position.set(0, rootY, rootZ);
        this.root.rotation.set(0.08 * crouchS, 0, 0);

        if (this.restPositions[0]) this.bones[0].position.copy(this.restPositions[0]);
        if (this.restQuaternions[0]) {
          const qPelv = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.10 * crouchS);
          this.bones[0].quaternion.copy(this.restQuaternions[0]).multiply(qPelv);
        }

        const crouchLean = 0.14 * crouchS;
        this.bones[1].rotation.set(torsoPitch * 0.45 + crouchLean * 0.45, torsoYaw * 0.40, 0);
        this.bones[2].rotation.set(torsoPitch * 0.35 + crouchLean * 0.35, torsoYaw * 0.35, 0);
        this.bones[3].rotation.set(torsoPitch * 0.20 + crouchLean * 0.20, torsoYaw * 0.25, 0);
        this.bones[4].rotation.set(-(torsoPitch + crouchLean) * 0.32, -torsoYaw * 0.15, 0);
        this.bones[5].rotation.set(-(torsoPitch + crouchLean) * 0.32, -torsoYaw * 0.15, 0);

        // Legs blend between braced standing-khom pull (crouchS=0) and deep riverside crouch/kneel (crouchS=1)!
        ([1, -1] as const).forEach((side) => {
          const hipIdx = side > 0 ? 14 : 18;
          const kneeIdx = side > 0 ? 15 : 19;
          const ankleIdx = side > 0 ? 16 : 20;
          const toeIdx = side > 0 ? 17 : 21;

          // Braced standing-khom stance when pulling fish (`đứng khom lên kéo cá`)
          const standHipX = side > 0 ? -0.22 - bracePull * 0.28 : 0.04 - bracePull * 0.18;
          const standKneeX = side > 0 ? 0.32 + bracePull * 0.36 : 0.12 + bracePull * 0.28;
          const standAnkleX = -(standHipX + standKneeX) * 0.45;

          // Deep riverside crouch / kneel (`ngồi khụy gối xuống chờ cá`)
          const crouchHipX = side > 0 ? -1.32 : -1.12;
          const crouchHipSplay = -side * 0.14;
          const crouchKneeX = side > 0 ? 1.56 : 1.48;
          const crouchAnkleX = side > 0 ? -0.28 : -0.34;

          const hipX = THREE.MathUtils.lerp(standHipX, crouchHipX, crouchS);
          const hipZ = THREE.MathUtils.lerp(0, crouchHipSplay, crouchS);
          const kneeX = THREE.MathUtils.lerp(standKneeX, crouchKneeX, crouchS);
          const ankleX = THREE.MathUtils.lerp(standAnkleX, crouchAnkleX, crouchS);

          if (this.restQuaternions[hipIdx]) {
            const qHip = new THREE.Quaternion().setFromEuler(new THREE.Euler(hipX, 0, hipZ, 'XYZ'));
            this.bones[hipIdx].quaternion.copy(this.restQuaternions[hipIdx]).multiply(qHip);
          }
          if (this.restQuaternions[kneeIdx]) {
            const qKnee = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), kneeX);
            this.bones[kneeIdx].quaternion.copy(this.restQuaternions[kneeIdx]).multiply(qKnee);
          }
          if (this.restQuaternions[ankleIdx]) {
            const qAnkle = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ankleX);
            this.bones[ankleIdx].quaternion.copy(this.restQuaternions[ankleIdx]).multiply(qAnkle);
          }
          if (this.restQuaternions[toeIdx]) {
            this.bones[toeIdx].quaternion.copy(this.restQuaternions[toeIdx]);
          }
        });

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
        this.afkTimer = 0;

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
        this.afkTimer = 0;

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
        // REALISTIC RELAXED LAKESIDE SIT-DOWN & STAND-UP:
        //   1. Advance live `idle` animation so we always start from the exact natural standing pose.
        //   2. Legs extend comfortably forward with gentle knee bend (`0.42` / `0.30`) so BOTH shoes rest
        //      cleanly ON TOP of the ground (`y >= 0.04m`, NEVER buried in the floor!).
        //   3. Arms & wrists rotate cleanly from live `idle` around character-root X/Z axes so there is
        //      ZERO `solveTwoBoneIK` 180° singularity and ZERO twisted wrists!
        this.afkTimer = 0;
        this.fadeToAction('idle', 0.18);
        if (this.mixer) {
          this.mixer.update(dt);
        }

        this.sitElapsed += dt;
        const s = sitBlend * sitBlend * sitBlend * (sitBlend * (sitBlend * 6 - 15) + 10);
        const breath = Math.sin(this.sitElapsed * 1.8);
        const gazeYaw = Math.sin(this.sitElapsed * 0.65) * 0.15 * s;

        const pelvisRestY = this.restPositions[0]?.y ?? 0.92;
        const sitDropY = -(pelvisRestY - 0.13) * this.root.scale.y;

        // Snapshot live `idle` bone quaternions & pelvis position
        const idleQuats = this.bones.map((b) => b.quaternion.clone());
        const idlePelvisPos = this.bones[0] ? this.bones[0].position.clone() : new THREE.Vector3();

        // Helper: shortest-path SLERP from live `idle` -> target quaternion
        const slerpFromIdle = (idx: number, targetQ: THREE.Quaternion) => {
          const b = this.bones[idx];
          const idleQ = idleQuats[idx];
          if (!b || !idleQ) return;
          if (idleQ.dot(targetQ) < 0) {
            targetQ.set(-targetQ.x, -targetQ.y, -targetQ.z, -targetQ.w);
          }
          b.quaternion.copy(idleQ).slerp(targetQ, s);
        };

        const targetFromRest = (idx: number, rx: number, ry: number, rz: number) => {
          const rq = this.restQuaternions[idx];
          if (!rq) return new THREE.Quaternion();
          return rq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')));
        };

        // 1. Torso & head: calm upright-relaxed posture (keep gazeYaw ONLY on neck/head so chest & shoulders stay steady!)
        slerpFromIdle(0, targetFromRest(0, -0.04, 0, 0));
        slerpFromIdle(1, targetFromRest(1, 0.04 + breath * 0.012, 0, 0));
        slerpFromIdle(2, targetFromRest(2, 0.04 + breath * 0.010, 0, 0));
        slerpFromIdle(3, targetFromRest(3, 0.03, 0, 0));
        slerpFromIdle(4, targetFromRest(4, 0.05, gazeYaw * 0.55, 0));
        slerpFromIdle(5, targetFromRest(5, 0.06 - breath * 0.01, gazeYaw * 0.75, 0));

        // 2. Legs: relaxed legs-forward sit with gentle asymmetric knee bend -> shoes rest cleanly ON ground!
        ([1, -1] as const).forEach((side) => {
          const hipIdx = side > 0 ? 14 : 18;
          const kneeIdx = side > 0 ? 15 : 19;
          const ankleIdx = side > 0 ? 16 : 20;
          slerpFromIdle(hipIdx, targetFromRest(hipIdx, side > 0 ? -1.64 : -1.56, 0, -side * 0.15));
          slerpFromIdle(kneeIdx, targetFromRest(kneeIdx, side > 0 ? 0.34 : 0.24, 0, 0));
          slerpFromIdle(ankleIdx, targetFromRest(ankleIdx, -0.14, 0, 0));
        });

        // 3. Arms & wrists: compute rock-steady seated arm target from staticIdleQuats (ZERO idle/AFK waving!)
        //    and SLERP smoothly from live `idle` -> static seated pose!
        this.root.position.set(0, sitDropY * s, 0.03 * s);
        this.root.rotation.set(-0.08 * s, 0, 0);
        this.root.updateMatrixWorld(true);

        // Dynamic foot ground-clearance clamp: guarantee shoes NEVER sink below y = 0!
        if (s > 0.01 && this.root.parent) {
          const footBones = [this.bones[16], this.bones[17], this.bones[20], this.bones[21]].filter(Boolean);
          let minFootLocalY = Infinity;
          const tmpV = new THREE.Vector3();
          for (const fb of footBones) {
            fb.getWorldPosition(tmpV);
            this.root.parent.worldToLocal(tmpV);
            if (tmpV.y < minFootLocalY) minFootLocalY = tmpV.y;
          }
          const minAllowedY = 0.055 * s;
          if (minFootLocalY < minAllowedY) {
            this.root.position.y += minAllowedY - minFootLocalY;
            this.root.updateMatrixWorld(true);
          }
        }

        const qRootInv = this.root.getWorldQuaternion(new THREE.Quaternion()).invert();
        const refArmQuats = this.staticIdleQuats.length >= 14 ? this.staticIdleQuats : idleQuats;

        ([1, -1] as const).forEach((side) => {
          const shoulderIdx = side > 0 ? 7 : 11;
          const elbowIdx = side > 0 ? 8 : 12;
          const wristIdx = side > 0 ? 9 : 13;

          const shoulder = this.bones[shoulderIdx];
          const elbow = this.bones[elbowIdx];
          const wrist = this.bones[wristIdx];
          if (!shoulder || !elbow || !wrist) return;

          const targetShoulderQ = refArmQuats[shoulderIdx].clone();
          const clavParent = shoulder.parent;
          if (clavParent) {
            clavParent.updateMatrixWorld(true);
            const qParentInRoot = clavParent.getWorldQuaternion(new THREE.Quaternion()).premultiply(qRootInv);
            const qParentInv = qParentInRoot.clone().invert();
            const rootX = new THREE.Vector3(1, 0, 0).applyQuaternion(qParentInv).normalize();
            const rootZ = new THREE.Vector3(0, 0, 1).applyQuaternion(qParentInv).normalize();
            const qFwd = new THREE.Quaternion().setFromAxisAngle(rootX, -0.38);
            const qOut = new THREE.Quaternion().setFromAxisAngle(rootZ, -side * 0.20);
            targetShoulderQ.premultiply(qOut).premultiply(qFwd);
          }
          slerpFromIdle(shoulderIdx, targetShoulderQ);

          shoulder.updateMatrixWorld(true);
          const qShoulderInRoot = shoulder.getWorldQuaternion(new THREE.Quaternion()).premultiply(qRootInv);
          const rootXInShoulder = new THREE.Vector3(1, 0, 0).applyQuaternion(qShoulderInRoot.invert()).normalize();
          const qElbowBend = new THREE.Quaternion().setFromAxisAngle(rootXInShoulder, -0.74);
          const targetElbowQ = refArmQuats[elbowIdx].clone().premultiply(qElbowBend);
          slerpFromIdle(elbowIdx, targetElbowQ);

          const targetWristQ = refArmQuats[wristIdx].clone();
          if (this.restQuaternions[wristIdx]) {
            const qRelax = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -side * 0.08);
            targetWristQ.multiply(qRelax);
          }
          slerpFromIdle(wristIdx, targetWristQ);
        });

        if (this.bones[0] && this.restPositions[0]) {
          this.bones[0].position.copy(idlePelvisPos).lerp(this.restPositions[0], s);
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

      if (!isFishing && !isClimbing && !isMantling && !isHighFalling && !isLandRecovering && !isSitting && this.mixer) {
        this.mixer.update(dt);
      }
    }

    // Re-apply 1st-person head collapse AFTER AnimationMixer & procedural bone updates
    if (this.firstPersonHeadHidden && this.bones[5]) {
      this.bones[5].scale.setScalar(0.0001);
    }
  }
}
