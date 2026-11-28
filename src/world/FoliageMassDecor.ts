/**
 * Sanctuary Cove — Procedural Stylized Trees, Bonsai, Bamboo & Botanical Flora
 * Powered by `koerye/foliage-mass-prototype` (Copyright (c) 2026 koerye, Non-Commercial Software License — see `src/foliage/LICENSE`).
 */
import * as THREE from 'three';
import { foliageWind, makePlaceholderLeafTexture } from '../foliage/broadleaf/leaf-material';
import { makeOakLeafAtlasTexture, makeOakLeafCardTexture } from '../foliage/texgraph/templates';
import { buildTree, type TreeTextures } from '../foliage/tree/assemble';
import { optimizeAt } from '../foliage/tree/optimize';
import { presetSpec, type PresetId, type TreeSpec } from '../foliage/tree/spec';
import {
  makeBambooLeafTexture,
  makeBushSprigTexture,
  makeCloudLeafTexture,
  makeDrapeTexture,
  makeFeatherySprayTexture,
  makeFernTexture,
  makeFlowerTexture,
  makeGrassTexture,
  makeLotusLeafTexture,
  makeLotusPetalTexture,
  makeMapleTexture,
  makeNeedleTexture,
  makeNeutralGrassTexture,
  makePaintedClusterTexture,
  makePalmTexture,
  makeSakuraTexture,
  makeSingleFlowerTexture,
  makeStemLeafTexture,
  makeWildRoseTexture,
  makeWillowTexture
} from '../foliage/tree/textures';

interface CachedPrototypePart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  castShadow: boolean;
  receiveShadow: boolean;
  name: string;
}

let sharedTextures: TreeTextures | null = null;
const prototypeCache = new Map<string, CachedPrototypePart[]>();

/**
 * Lazy shared `TreeTextures` registry backed by `koerye/foliage-mass-prototype` procedural & botanical textures.
 */
export function getFoliageMassTextures(): TreeTextures {
  if (sharedTextures) return sharedTextures;

  const cache: Record<string, THREE.Texture> = {};
  const lazy = (key: string, factory: () => THREE.Texture): THREE.Texture => {
    if (!cache[key]) {
      cache[key] = factory();
    }
    return cache[key];
  };

  sharedTextures = {
    get bark() {
      return undefined; // Uses GPU 3D procedural / sculpted bark shader (`bark-material.ts`)
    },
    get leaf() {
      return lazy('leaf', () => makePlaceholderLeafTexture(512));
    },
    get needle() {
      return lazy('needle', () => makeNeedleTexture(512, 512));
    },
    get drape() {
      return lazy('drape', () => makeDrapeTexture(512, 256));
    },
    get palm() {
      return lazy('palm', () => makePalmTexture(512, 512));
    },
    get bamboo() {
      return lazy('bamboo', () => makeBambooLeafTexture(512));
    },
    get lotusLeaf() {
      return lazy('lotusLeaf', () => makeLotusLeafTexture());
    },
    get lotusPetal() {
      return lazy('lotusPetal', () => makeLotusPetalTexture());
    },
    get grass() {
      return lazy('grass', () => makeGrassTexture());
    },
    get grassTint() {
      return lazy('grassTint', () => makeNeutralGrassTexture());
    },
    get fern() {
      return lazy('fern', () => makeFernTexture());
    },
    get flower() {
      return lazy('flower', () => makeFlowerTexture());
    },
    get blossom() {
      return lazy('blossom', () => makeSingleFlowerTexture());
    },
    get stemLeaf() {
      return lazy('stemLeaf', () => makeStemLeafTexture());
    },
    get painted() {
      return lazy('painted', () => makePaintedClusterTexture());
    },
    get feathery() {
      return lazy('feathery', () => makeFeatherySprayTexture());
    },
    get sakura() {
      return lazy('sakura', () => makeSakuraTexture());
    },
    get cloud() {
      return lazy('cloud', () => makeCloudLeafTexture());
    },
    get oak() {
      return lazy('oak', () => makeOakLeafCardTexture());
    },
    get oakAtlas() {
      return lazy('oakAtlas', () => makeOakLeafAtlasTexture());
    },
    get maple() {
      return lazy('maple', () => makeMapleTexture());
    },
    get willow() {
      return lazy('willow', () => makeWillowTexture());
    },
    get bush() {
      return lazy('bush', () => makeBushSprigTexture());
    },
    get wildrose() {
      return lazy('wildrose', () => makeWildRoseTexture());
    }
  };

  return sharedTextures;
}

/**
 * Builds and caches a `koerye/foliage-mass-prototype` tree/plant prototype once, then returns
 * a lightweight `THREE.Group` sharing its exact `BufferGeometry` and `Material` instances!
 */
function spawnCachedFoliagePrototype(
  cacheKey: string,
  buildSpec: () => TreeSpec,
  lodLevel = 0.28,
  castShadows = true
): THREE.Group {
  let parts = prototypeCache.get(cacheKey);
  if (!parts) {
    const rawSpec = buildSpec();
    const spec: TreeSpec = lodLevel > 0 ? { ...rawSpec, optimize: optimizeAt(lodLevel) } : rawSpec;
    const built = buildTree(spec, getFoliageMassTextures());
    built.group.updateMatrixWorld(true);

    parts = [];
    built.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        parts!.push({
          geometry: obj.geometry,
          material: obj.material,
          castShadow: obj.castShadow,
          receiveShadow: obj.receiveShadow,
          name: obj.name
        });
      }
    });
    prototypeCache.set(cacheKey, parts);
  }

  const inst = new THREE.Group();
  for (const p of parts) {
    const m = new THREE.Mesh(p.geometry, p.material);
    m.name = p.name;
    m.castShadow = castShadows && p.castShadow;
    m.receiveShadow = p.receiveShadow;
    inst.add(m);
  }
  return inst;
}

export type CoveFoliageVariant =
  | 'sakura-bonsai'
  | 'maple-autumn'
  | 'willow-hero'
  | 'bonsai-cloud-pine'
  | 'ghibli-cloud-oak'
  | 'painterly-oak'
  | 'meadow-birch'
  | 'feathery-poplar'
  | 'conifer-dense'
  | 'conifer-tall'
  | 'bamboo-grove'
  | 'shrub-wildrose'
  | 'hydrangea-bush'
  | 'cosmos-bush'
  | 'fern-clump'
  | 'flowerbed-gold'
  | 'violet-groundcover';

/**
 * Spawns a curated `koerye/foliage-mass-prototype` tree, bonsai, bamboo grove, or botanical shrub
 * scaled to `targetHeight` (if provided) with cached geometry/material sharing for 60 FPS!
 */
export function createFoliageMassAsset(
  variant: CoveFoliageVariant,
  variationIdx = 0,
  targetHeight?: number,
  isHero = false
): THREE.Group {
  const vSlot = Math.abs(Math.round(variationIdx)) % 2;
  const key = `${variant}_${vSlot}_${isHero ? 'hero' : 'std'}`;
  const lod = isHero ? 0.14 : 0.36;

  let baseHeight = 1.0;
  const makeSpec = (): TreeSpec => {
    switch (variant) {
      case 'sakura-bonsai': {
        const s = presetSpec('broadleaf-sakura', vSlot === 0 ? 16392 : 16841);
        s.trunk.barkMoss = 0.22;
        s.shading.petals = isHero ? 26 : 12;
        baseHeight = s.trunk.height;
        return s;
      }
      case 'maple-autumn': {
        const s = presetSpec('broadleaf-maple', vSlot === 0 ? 5411 : 5837);
        s.trunk.barkMoss = 0.26;
        s.shading.petals = isHero ? 20 : 10;
        baseHeight = s.trunk.height;
        return s;
      }
      case 'willow-hero': {
        const s = presetSpec('broadleaf-willow', 6329);
        s.trunk.height = 6.8;
        s.trunk.radius = 0.36;
        s.trunk.flare = 1.05;
        s.trunk.surfaceRoots = 6;
        s.trunk.barkMoss = 0.48;
        s.trunk.barkMossColor = '#5d9634';
        s.crown.width = 4.1;
        baseHeight = s.trunk.height;
        return s;
      }
      case 'bonsai-cloud-pine': {
        const s = presetSpec('broadleaf-bonsai-tier', vSlot === 0 ? 6494 : 6521);
        s.trunk.barkMoss = 0.42;
        baseHeight = s.trunk.height;
        return s;
      }
      case 'ghibli-cloud-oak': {
        const s = presetSpec('broadleaf-twisted-trunk', vSlot === 0 ? 9208 : 9417);
        s.trunk.barkMoss = 0.44;
        s.trunk.surfaceRoots = 4;
        baseHeight = s.trunk.height;
        return s;
      }
      case 'painterly-oak': {
        const s = presetSpec('broadleaf-open', vSlot === 0 ? 7123 : 7489);
        s.trunk.barkStyle = 'moss';
        s.trunk.barkMoss = 0.46;
        s.trunk.surfaceRoots = 4;
        s.leaves.atlasCols = 2;
        s.leaves.atlasRows = 2;
        s.leaves.tintInner = '#2f6e49';
        s.leaves.tintOuter = '#cbe86b';
        s.shading.leafStyle = 'oak';
        s.shading.translucency = 0.54;
        s.shading.topWarmth = 0.52;
        baseHeight = s.trunk.height;
        return s;
      }
      case 'meadow-birch': {
        const s = presetSpec('broadleaf-round', vSlot === 0 ? 4217 : 4691);
        s.trunk.height = 6.2;
        s.trunk.radius = 0.19;
        s.trunk.barkStyle = 'birch';
        s.trunk.treeForm = 'meadow-birch';
        s.leaves.tintInner = '#3d7838';
        s.leaves.tintOuter = '#c8e864';
        s.shading.leafStyle = 'cloud';
        s.shading.translucency = 0.52;
        baseHeight = s.trunk.height;
        return s;
      }
      case 'feathery-poplar': {
        const s = presetSpec('broadleaf-poplar', vSlot === 0 ? 6412 : 6733);
        baseHeight = s.trunk.height;
        return s;
      }
      case 'conifer-dense': {
        const s = presetSpec('conifer-dense', vSlot === 0 ? 2207 : 2543);
        s.trunk.barkMoss = 0.28;
        s.fronds.tintInner = '#144428';
        s.fronds.tintOuter = '#4f9c3d';
        baseHeight = s.trunk.height;
        return s;
      }
      case 'conifer-tall': {
        const s = presetSpec('conifer-tall', vSlot === 0 ? 3911 : 4129);
        s.trunk.barkMoss = 0.24;
        s.fronds.tintInner = '#16482b';
        s.fronds.tintOuter = '#56a342';
        baseHeight = s.trunk.height;
        return s;
      }
      case 'bamboo-grove': {
        const s = presetSpec('bamboo-realistic', vSlot === 0 ? 5201 : 5387);
        s.bamboo.culmCount = isHero ? 5 : 4;
        s.bamboo.culmSpread = 0.48;
        baseHeight = s.trunk.height;
        return s;
      }
      case 'shrub-wildrose': {
        const s = presetSpec('shrub-flower', vSlot === 0 ? 6402 : 6581);
        s.leaves.tintInner = '#255c2e';
        s.leaves.tintOuter = '#7cc246';
        s.flowers.style = 'wildrose';
        s.flowers.tintInner = '#f6c8d8';
        s.flowers.tintOuter = '#ffffff';
        baseHeight = s.trunk.height;
        return s;
      }
      case 'hydrangea-bush': {
        const s = presetSpec('botanical-hydrangea' as PresetId, vSlot === 0 ? 1017 : 1193);
        baseHeight = 0.65;
        return s;
      }
      case 'cosmos-bush': {
        const s = presetSpec('botanical-purple-shrub' as PresetId, vSlot === 0 ? 3115 : 3259);
        baseHeight = 0.72;
        return s;
      }
      case 'fern-clump': {
        const s = presetSpec((vSlot === 0 ? 'botanical-fern-a' : 'botanical-fern-b') as PresetId, 3011 + vSlot * 22);
        baseHeight = 0.85;
        return s;
      }
      case 'flowerbed-gold': {
        const s = presetSpec('flowerbed-stemmed', vSlot === 0 ? 8401 : 8519);
        baseHeight = 0.55;
        return s;
      }
      case 'violet-groundcover': {
        const s = presetSpec('botanical-flower-cover' as PresetId, vSlot === 0 ? 3126 : 3311);
        baseHeight = 0.30;
        return s;
      }
    }
  };

  // Ensure `baseHeight` is populated even on cache hit
  const defaultHeights: Record<CoveFoliageVariant, number> = {
    'sakura-bonsai': 5.55,
    'maple-autumn': 5.8,
    'willow-hero': 6.8,
    'bonsai-cloud-pine': 3.35,
    'ghibli-cloud-oak': 5.55,
    'painterly-oak': 6.6,
    'meadow-birch': 6.2,
    'feathery-poplar': 10.2,
    'conifer-dense': 7.4,
    'conifer-tall': 10.2,
    'bamboo-grove': 6.8,
    'shrub-wildrose': 1.15,
    'hydrangea-bush': 0.65,
    'cosmos-bush': 0.72,
    'fern-clump': 0.85,
    'flowerbed-gold': 0.55,
    'violet-groundcover': 0.30
  };
  baseHeight = defaultHeights[variant];

  const castShadow =
    isHero ||
    (variant !== 'violet-groundcover' &&
      variant !== 'flowerbed-gold' &&
      variant !== 'hydrangea-bush' &&
      variant !== 'cosmos-bush');
  const group = spawnCachedFoliagePrototype(key, makeSpec, lod, castShadow);

  if (targetHeight !== undefined && baseHeight > 0.05) {
    const s = targetHeight / baseHeight;
    group.scale.setScalar(s);
  }
  return group;
}

/**
 * Updates global GPU breeze uniforms (`foliageWind`) shared across all `foliage-mass-prototype` materials!
 */
export function updateFoliageMassWind(elapsed: number, isRaining: boolean): void {
  foliageWind.uWindTime.value = elapsed;
  const targetStrength = isRaining ? 0.078 : 0.042;
  foliageWind.uWindStrength.value += (targetStrength - foliageWind.uWindStrength.value) * 0.05;
}
