import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { DetailedAnglerRig } from './AnglerArt3D';
import { WardrobeSelection } from '../types';

export interface MessengerAssets {
  material: THREE.MeshToonMaterial;
  headGeo: THREE.BufferGeometry;
  leftHandGeo: THREE.BufferGeometry;
  rightHandGeo: THREE.BufferGeometry;
  leftCalfGeo: THREE.BufferGeometry;
  rightCalfGeo: THREE.BufferGeometry;
  hairGeos: THREE.BufferGeometry[];
  topGeos: THREE.BufferGeometry[];
  bottomGeos: THREE.BufferGeometry[];
  shoesLeftGeos: THREE.BufferGeometry[];
  shoesRightGeos: THREE.BufferGeometry[];
}

let cachedDracoLoader: DRACOLoader | null = null;
function getDracoLoader(): DRACOLoader {
  if (!cachedDracoLoader) {
    cachedDracoLoader = new DRACOLoader();
    cachedDracoLoader.setDecoderPath('/draco/');
  }
  return cachedDracoLoader;
}

function filterGeometryByVertices(
  sourceGeo: THREE.BufferGeometry,
  predicate: (x: number, y: number, z: number) => boolean
): THREE.BufferGeometry {
  const posAttr = sourceGeo.attributes.position;
  const normAttr = sourceGeo.attributes.normal;
  const uvAttr = sourceGeo.attributes.uv;
  const index = sourceGeo.index;

  const newPos: number[] = [];
  const newNorm: number[] = [];
  const newUv: number[] = [];
  const newIndices: number[] = [];
  const vertMap = new Map<number, number>();

  const getOrAddVert = (oldIdx: number): number => {
    if (vertMap.has(oldIdx)) return vertMap.get(oldIdx)!;
    const newIdx = newPos.length / 3;
    newPos.push(posAttr.getX(oldIdx), posAttr.getY(oldIdx), posAttr.getZ(oldIdx));
    if (normAttr) newNorm.push(normAttr.getX(oldIdx), normAttr.getY(oldIdx), normAttr.getZ(oldIdx));
    if (uvAttr) newUv.push(uvAttr.getX(oldIdx), uvAttr.getY(oldIdx));
    vertMap.set(oldIdx, newIdx);
    return newIdx;
  };

  const triCount = index ? index.count / 3 : posAttr.count / 3;
  for (let i = 0; i < triCount; i++) {
    const i0 = index ? index.getX(i * 3) : i * 3;
    const i1 = index ? index.getX(i * 3 + 1) : i * 3 + 1;
    const i2 = index ? index.getX(i * 3 + 2) : i * 3 + 2;

    const ok0 = predicate(posAttr.getX(i0), posAttr.getY(i0), posAttr.getZ(i0));
    const ok1 = predicate(posAttr.getX(i1), posAttr.getY(i1), posAttr.getZ(i1));
    const ok2 = predicate(posAttr.getX(i2), posAttr.getY(i2), posAttr.getZ(i2));

    if (ok0 || ok1 || ok2) {
      newIndices.push(getOrAddVert(i0), getOrAddVert(i1), getOrAddVert(i2));
    }
  }

  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
  if (normAttr) result.setAttribute('normal', new THREE.Float32BufferAttribute(newNorm, 3));
  if (uvAttr) result.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
  result.setIndex(newIndices);
  result.computeVertexNormals();
  return result;
}

let cachedAssetsPromise: Promise<MessengerAssets> | null = null;

export function loadMessengerAssets(): Promise<MessengerAssets> {
  if (cachedAssetsPromise) return cachedAssetsPromise;

  cachedAssetsPromise = (async () => {
    const loader = getDracoLoader();
    const texLoader = new THREE.TextureLoader();

    const atlasTex = await texLoader.loadAsync('/assets/avatar/atlas.png');
    atlasTex.magFilter = THREE.NearestFilter;
    atlasTex.minFilter = THREE.NearestFilter;
    atlasTex.generateMipmaps = false;
    atlasTex.colorSpace = THREE.SRGBColorSpace;

    const material = new THREE.MeshToonMaterial({
      map: atlasTex,
      side: THREE.DoubleSide
    });

    // 1. Base mesh partitioned into body parts
    const baseGeo = await loader.loadAsync('/assets/avatar/accessories/base.drc');
    baseGeo.computeVertexNormals();

    const headGeo = filterGeometryByVertices(baseGeo, (_x, y) => y > 1.25);
    const leftHandGeo = filterGeometryByVertices(baseGeo, (x, y) => y < 1.0 && y > 0.65 && x < -0.25);
    const rightHandGeo = filterGeometryByVertices(baseGeo, (x, y) => y < 1.0 && y > 0.65 && x > 0.25);
    const leftCalfGeo = filterGeometryByVertices(baseGeo, (x, y) => y < 0.48 && y > 0.15 && x < 0);
    const rightCalfGeo = filterGeometryByVertices(baseGeo, (x, y) => y < 0.48 && y > 0.15 && x > 0);

    // 2. Hair meshes (1 to 7)
    const hairGeos: THREE.BufferGeometry[] = [];
    for (let i = 1; i <= 7; i++) {
      try {
        const geo = await loader.loadAsync(`/assets/avatar/accessories/hair${i}.drc`);
        geo.computeVertexNormals();
        hairGeos.push(geo);
      } catch (e) {
        console.warn(`Failed loading hair${i}.drc`, e);
      }
    }

    // 3. Top meshes (1 to 9)
    const topGeos: THREE.BufferGeometry[] = [];
    for (let i = 1; i <= 9; i++) {
      try {
        const geo = await loader.loadAsync(`/assets/avatar/accessories/top${i}.drc`);
        geo.computeVertexNormals();
        topGeos.push(geo);
      } catch (e) {
        console.warn(`Failed loading top${i}.drc`, e);
      }
    }

    // 4. Bottom meshes (1 to 7)
    const bottomGeos: THREE.BufferGeometry[] = [];
    for (let i = 1; i <= 7; i++) {
      try {
        const geo = await loader.loadAsync(`/assets/avatar/accessories/bottom${i}.drc`);
        geo.computeVertexNormals();
        bottomGeos.push(geo);
      } catch (e) {
        console.warn(`Failed loading bottom${i}.drc`, e);
      }
    }

    // 5. Shoes meshes (1 to 7) split into Left and Right
    const shoesLeftGeos: THREE.BufferGeometry[] = [];
    const shoesRightGeos: THREE.BufferGeometry[] = [];
    for (let i = 1; i <= 7; i++) {
      try {
        const geo = await loader.loadAsync(`/assets/avatar/accessories/shoes${i}.drc`);
        geo.computeVertexNormals();
        shoesLeftGeos.push(filterGeometryByVertices(geo, (x) => x < 0));
        shoesRightGeos.push(filterGeometryByVertices(geo, (x) => x > 0));
      } catch (e) {
        console.warn(`Failed loading shoes${i}.drc`, e);
      }
    }

    return {
      material,
      headGeo,
      leftHandGeo,
      rightHandGeo,
      leftCalfGeo,
      rightCalfGeo,
      hairGeos,
      topGeos,
      bottomGeos,
      shoesLeftGeos,
      shoesRightGeos
    };
  })();

  return cachedAssetsPromise;
}

const SCALE = 0.67;

export async function attachMessengerAvatarToRig(rig: DetailedAnglerRig): Promise<void> {
  rig.hideProceduralMeshes?.();

  const assets = await loadMessengerAssets();
  const mat = assets.material;

  // --- 1. HEAD & HAIR ---
  const headMesh = new THREE.Mesh(assets.headGeo, mat);
  headMesh.scale.set(SCALE, SCALE, SCALE);
  headMesh.position.set(0, -1.48 * SCALE, 0.01 * SCALE);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  rig.headGroup.add(headMesh);

  const hairMeshes: THREE.Mesh[] = [];
  assets.hairGeos.forEach((geo, idx) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(SCALE, SCALE, SCALE);
    m.position.set(0, -1.48 * SCALE, 0.01 * SCALE);
    m.castShadow = true;
    m.visible = idx === 0;
    rig.headGroup.add(m);
    hairMeshes.push(m);
  });

  // --- 2. HANDS ---
  const leftHandMesh = new THREE.Mesh(assets.leftHandGeo, mat);
  leftHandMesh.scale.set(SCALE, SCALE, SCALE);
  leftHandMesh.position.set(0.43 * SCALE, -0.78 * SCALE, 0);
  leftHandMesh.castShadow = true;
  rig.leftWrist.add(leftHandMesh);

  const rightHandMesh = new THREE.Mesh(assets.rightHandGeo, mat);
  rightHandMesh.scale.set(SCALE, SCALE, SCALE);
  rightHandMesh.position.set(-0.43 * SCALE, -0.78 * SCALE, 0);
  rightHandMesh.castShadow = true;
  rig.rightWrist.add(rightHandMesh);

  // --- 3. CALVES / SHINS ---
  const leftCalfMesh = new THREE.Mesh(assets.leftCalfGeo, mat);
  leftCalfMesh.scale.set(SCALE, SCALE, SCALE);
  leftCalfMesh.position.set(0.075 * SCALE, -0.32 * SCALE, 0);
  leftCalfMesh.castShadow = true;
  rig.leftKnee.add(leftCalfMesh);

  const rightCalfMesh = new THREE.Mesh(assets.rightCalfGeo, mat);
  rightCalfMesh.scale.set(SCALE, SCALE, SCALE);
  rightCalfMesh.position.set(-0.075 * SCALE, -0.32 * SCALE, 0);
  rightCalfMesh.castShadow = true;
  rig.rightKnee.add(rightCalfMesh);

  // --- 4. TOPS / JACKETS / BAG ---
  const topMeshes: THREE.Mesh[] = [];
  assets.topGeos.forEach((geo, idx) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(SCALE, SCALE, SCALE);
    m.position.set(0, -1.08 * SCALE, 0.034 * SCALE);
    m.castShadow = true;
    m.receiveShadow = true;
    m.visible = idx === 0;
    rig.chestGroup.add(m);
    topMeshes.push(m);
  });

  // --- 5. BOTTOMS / SKIRTS / PANTS ---
  const bottomMeshes: THREE.Mesh[] = [];
  assets.bottomGeos.forEach((geo, idx) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(SCALE, SCALE, SCALE);
    m.position.set(0, -0.677 * SCALE, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    m.visible = idx === 0;
    rig.pelvisGroup.add(m);
    bottomMeshes.push(m);
  });

  // --- 6. SHOES ---
  const shoesLeftMeshes: THREE.Mesh[] = [];
  const shoesRightMeshes: THREE.Mesh[] = [];
  assets.shoesLeftGeos.forEach((geo, idx) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(SCALE, SCALE, SCALE);
    m.position.set(0.075 * SCALE, -0.096 * SCALE, -0.031 * SCALE);
    m.castShadow = true;
    m.visible = idx === 0;
    rig.leftAnkle.add(m);
    shoesLeftMeshes.push(m);
  });
  assets.shoesRightGeos.forEach((geo, idx) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(SCALE, SCALE, SCALE);
    m.position.set(-0.075 * SCALE, -0.096 * SCALE, -0.031 * SCALE);
    m.castShadow = true;
    m.visible = idx === 0;
    rig.rightAnkle.add(m);
    shoesRightMeshes.push(m);
  });

  // Override setWardrobe on the rig to control the authentic Messenger Draco meshes!
  const prevSetWardrobe = rig.setWardrobe;
  rig.setWardrobe = (selection: WardrobeSelection): void => {
    prevSetWardrobe(selection);

    const hairIdx = ((selection.hairIndex % assets.hairGeos.length) + assets.hairGeos.length) % assets.hairGeos.length;
    hairMeshes.forEach((m, idx) => {
      m.visible = idx === hairIdx;
    });

    const topIdx = ((selection.topIndex % assets.topGeos.length) + assets.topGeos.length) % assets.topGeos.length;
    topMeshes.forEach((m, idx) => {
      m.visible = idx === topIdx;
    });

    const bottomIdx = ((selection.bottomIndex % assets.bottomGeos.length) + assets.bottomGeos.length) % assets.bottomGeos.length;
    bottomMeshes.forEach((m, idx) => {
      m.visible = idx === bottomIdx;
    });

    const shoesIdx = ((selection.shoesIndex % assets.shoesLeftGeos.length) + assets.shoesLeftGeos.length) % assets.shoesLeftGeos.length;
    shoesLeftMeshes.forEach((m, idx) => {
      m.visible = idx === shoesIdx;
    });
    shoesRightMeshes.forEach((m, idx) => {
      m.visible = idx === shoesIdx;
    });
  };
}

// Keep backwards-compatibility for loadMessengerAvatar
export async function loadMessengerAvatar(scene?: THREE.Scene) {
  const assets = await loadMessengerAssets();
  const avatarGroup = new THREE.Group();
  avatarGroup.name = 'MessengerOriginalAvatar';
  if (scene) scene.add(avatarGroup);
  return {
    group: avatarGroup,
    baseMesh: new THREE.Mesh(assets.headGeo, assets.material),
    hairMeshes: [],
    topMeshes: [],
    bottomMeshes: [],
    shoesMeshes: [],
    setOutfit: () => {}
  };
}
