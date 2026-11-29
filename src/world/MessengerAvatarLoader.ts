import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

export interface DecodedMessengerAvatar {
  group: THREE.Group;
  baseMesh: THREE.Mesh;
  hairMeshes: THREE.Mesh[];
  topMeshes: THREE.Mesh[];
  bottomMeshes: THREE.Mesh[];
  shoesMeshes: THREE.Mesh[];
  setOutfit: (hairIdx: number, topIdx: number, bottomIdx: number, shoesIdx: number) => void;
}

let cachedDracoLoader: DRACOLoader | null = null;
function getDracoLoader(): DRACOLoader {
  if (!cachedDracoLoader) {
    cachedDracoLoader = new DRACOLoader();
    cachedDracoLoader.setDecoderPath('/draco/');
  }
  return cachedDracoLoader;
}

export async function loadMessengerAvatar(scene?: THREE.Scene): Promise<DecodedMessengerAvatar> {
  const loader = getDracoLoader();
  const texLoader = new THREE.TextureLoader();

  // 1. Load exact 16x16 palette atlas from messenger.abeto.co
  const atlasTex = await texLoader.loadAsync('/assets/avatar/atlas.png');
  atlasTex.magFilter = THREE.NearestFilter;
  atlasTex.minFilter = THREE.NearestFilter;
  atlasTex.generateMipmaps = false;
  atlasTex.colorSpace = THREE.SRGBColorSpace;

  // Cel-shading palette material with crisp anime lighting
  const messengerMat = new THREE.MeshToonMaterial({
    map: atlasTex,
    side: THREE.DoubleSide
  });

  const avatarGroup = new THREE.Group();
  avatarGroup.name = 'MessengerOriginalAvatar';

  // 2. Load Base Body Geometry
  const baseGeo = await loader.loadAsync('/assets/avatar/accessories/base.drc');
  baseGeo.computeVertexNormals();
  const baseMesh = new THREE.Mesh(baseGeo, messengerMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  avatarGroup.add(baseMesh);

  // 3. Load Accessories (Hairs, Tops, Bottoms, Shoes)
  const hairMeshes: THREE.Mesh[] = [];
  for (let i = 1; i <= 7; i++) {
    try {
      const geo = await loader.loadAsync(`/assets/avatar/accessories/hair${i}.drc`);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, messengerMat);
      m.castShadow = true;
      m.visible = i === 1;
      avatarGroup.add(m);
      hairMeshes.push(m);
    } catch (e) {
      console.warn(`Failed loading hair${i}.drc`, e);
    }
  }

  const topMeshes: THREE.Mesh[] = [];
  for (let i = 1; i <= 9; i++) {
    try {
      const geo = await loader.loadAsync(`/assets/avatar/accessories/top${i}.drc`);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, messengerMat);
      m.castShadow = true;
      m.visible = i === 1;
      avatarGroup.add(m);
      topMeshes.push(m);
    } catch (e) {
      console.warn(`Failed loading top${i}.drc`, e);
    }
  }

  const bottomMeshes: THREE.Mesh[] = [];
  for (let i = 1; i <= 7; i++) {
    try {
      const geo = await loader.loadAsync(`/assets/avatar/accessories/bottom${i}.drc`);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, messengerMat);
      m.castShadow = true;
      m.visible = i === 1;
      avatarGroup.add(m);
      bottomMeshes.push(m);
    } catch (e) {
      console.warn(`Failed loading bottom${i}.drc`, e);
    }
  }

  const shoesMeshes: THREE.Mesh[] = [];
  for (let i = 1; i <= 7; i++) {
    try {
      const geo = await loader.loadAsync(`/assets/avatar/accessories/shoes${i}.drc`);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, messengerMat);
      m.castShadow = true;
      m.visible = i === 1;
      avatarGroup.add(m);
      shoesMeshes.push(m);
    } catch (e) {
      console.warn(`Failed loading shoes${i}.drc`, e);
    }
  }

  const setOutfit = (hairIdx: number, topIdx: number, bottomIdx: number, shoesIdx: number): void => {
    hairMeshes.forEach((m, idx) => { m.visible = idx === (hairIdx % hairMeshes.length); });
    topMeshes.forEach((m, idx) => { m.visible = idx === (topIdx % topMeshes.length); });
    bottomMeshes.forEach((m, idx) => { m.visible = idx === (bottomIdx % bottomMeshes.length); });
    shoesMeshes.forEach((m, idx) => { m.visible = idx === (shoesIdx % shoesMeshes.length); });
  };

  if (scene) {
    scene.add(avatarGroup);
  }

  return {
    group: avatarGroup,
    baseMesh,
    hairMeshes,
    topMeshes,
    bottomMeshes,
    shoesMeshes,
    setOutfit
  };
}
