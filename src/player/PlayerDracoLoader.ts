import * as THREE from 'three';

let sharedWorker: Worker | null = null;
let nextReqId = 0;
const sharedPending = new Map<number, (res: any) => void>();
const sharedGeoCache = new Map<string, Promise<THREE.BufferGeometry | null>>();

function getSharedWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new Worker('/draco/draco_worker.js');
    sharedWorker.onmessage = (e) => {
      const { id, geometry, error, message } = e.data;
      const resolver = sharedPending.get(id);
      if (resolver) {
        sharedPending.delete(id);
        if (error) {
          console.error('Draco decode error:', message);
          resolver(null);
        } else {
          resolver(geometry);
        }
      }
    };
  }
  return sharedWorker;
}

/**
 * Shared, cached WebWorker-backed Draco geometry decoder client for character avatars & animations.
 * Decodes each `.drc` asset once globally and returns a fast `.clone()` for every player/remote avatar
 * so spawning remote multiplayer characters uses 0 extra WebWorkers and 0 extra network requests!
 */
export class CustomDracoClient {
  async load(url: string): Promise<THREE.BufferGeometry | null> {
    let promise = sharedGeoCache.get(url);
    if (!promise) {
      promise = (async () => {
        const res = await fetch(url);
        const buf = await res.arrayBuffer();
        const id = ++nextReqId;
        const worker = getSharedWorker();
        const rawGeom: any = await new Promise((resolve) => {
          sharedPending.set(id, resolve);
          worker.postMessage({ id, buffer: buf, url }, [buf]);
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
      })();
      sharedGeoCache.set(url, promise);
    }

    const baseGeo = await promise;
    if (!baseGeo) return null;
    const cloned = baseGeo.clone();
    cloned.userData = baseGeo.userData;
    return cloned;
  }
}

/**
 * Converts a decoded Draco keyframe animation buffer into a Three.js `AnimationClip`.
 */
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
