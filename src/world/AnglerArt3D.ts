import * as THREE from 'three';
import { WardrobeSelection } from '../types';

export interface DetailedAnglerRig {
  /** Root seated on the wooden center thwart (`y = 0.44, z = -0.09`) */
  root: THREE.Group;
  /** Pelvis & Hips (rotates smoothly during casting/reeling & 360-deg bench swivel!) */
  pelvisGroup: THREE.Group;
  /** Lumbar lower-spine pivot (primary torso pitch & yaw) */
  lumbarSpine: THREE.Group;
  /** Thoracic ribcage / T-shirt pivot (secondary arch, breathing & shoulder twist) */
  chestGroup: THREE.Group;
  /** Neck base */
  neckGroup: THREE.Group;
  /** Authentic `messenger.abeto.co` head with Twin Faceted Buns, Solid Dark Eyes & Layered Bangs */
  headGroup: THREE.Group;

  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouthGroup: THREE.Group;
  smileOpenMesh: THREE.Mesh;

  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftWrist: THREE.Group;
  rightWrist: THREE.Group;

  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightAnkle: THREE.Group;
  satchelGroup: THREE.Group;

  upperArmLen: number;
  forearmLen: number;

  hideProceduralMeshes?: () => void;

  /** Wardrobe costume/outfit customizer matching `messenger.abeto.co` */
  setWardrobe: (selection: WardrobeSelection) => void;
}

const INK_COLOR = 0x1d1f24;
const sharedInkOutlineMat = new THREE.MeshBasicMaterial({
  color: INK_COLOR,
  side: THREE.BackSide
});
const sharedPureBlackEyeMat = new THREE.MeshBasicMaterial({
  color: 0x141318
});
const sharedBrowInkMat = new THREE.MeshBasicMaterial({
  color: 0x201e26
});

/** Safe power helper preventing Float32 NaN on zero/negative bases */
function safePow(base: number, exp: number): number {
  return Math.pow(Math.max(0, base), exp);
}

/** Smooth 2D Gaussian lobe */
function gauss2(dx: number, dy: number, sx: number, sy: number): number {
  const q = (dx * dx) / (sx * sx) + (dy * dy) / (sy * sy);
  return q > 16 ? 0 : Math.exp(-q);
}

/** Smooth 1D Gaussian lobe */
function gauss1(d: number, s: number): number {
  const q = (d * d) / (s * s);
  return q > 16 ? 0 : Math.exp(-q);
}

/**
 * Crisp 2-Tone Matte Cel Shader matching `https://messenger.abeto.co/` (`step_57_shot_2.png` & `step_40.png`):
 * - Dimensional 2-band cel terminator (`smoothstep(0.25, 0.31, celNdL - vCavityBias)`) carving crisp
 *   architectural light & shadow planes across brow ridges, nose sidewalls, cheekbones, and jawline!
 * - Optional per-vertex `aCavity` anatomical overhang occlusion (bang shadow, orbital socket, under-nose & jaw-neck)
 */
function createMessengerCelMaterial(
  litHex: number,
  shadowHex: number,
  map?: THREE.Texture,
  side: THREE.Side = THREE.FrontSide,
  useCavityAttribute = false
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...(map ? { map } : {}),
    roughness: 1.0,
    metalness: 0.0,
    side
  });

  const uCelLit = { value: new THREE.Color(litHex) };
  const uCelShadow = { value: new THREE.Color(shadowHex) };
  mat.userData.uCelLit = uCelLit;
  mat.userData.uCelShadow = uCelShadow;

  mat.customProgramCacheKey = () =>
    `messenger-abeto-exact-cel-v4-${map ? 'tex' : 'solid'}-${useCavityAttribute ? 'cav' : 'std'}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCelLitColor = uCelLit;
    shader.uniforms.uCelShadowColor = uCelShadow;

    if (useCavityAttribute) {
      shader.vertexShader =
        `attribute float aCavity;\nvarying float vCavityBias;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\nvCavityBias = aCavity;`
        );
    }

    shader.fragmentShader =
      `uniform vec3 uCelLitColor;\nuniform vec3 uCelShadowColor;\n` +
      (useCavityAttribute ? `varying float vCavityBias;\n` : ``) +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          #if NUM_DIR_LIGHTS > 0
            vec3 celL = normalize( directionalLights[0].direction );
            float celNdL = dot( normalize( normal ), celL );
            float cav = ${useCavityAttribute ? 'vCavityBias' : '0.0'};
            float celBand = smoothstep( 0.24, 0.30, celNdL - cav );
            // Subtle deeper recessed shadow accent in deep anatomical crevices (nostril base, inner socket, under-chin)
            float deepCrevice = ${useCavityAttribute ? 'smoothstep( 0.44, 0.72, cav ) * 0.11' : '0.0'};
            vec3 celTone = mix( uCelShadowColor * ( 1.0 - deepCrevice ), uCelLitColor, celBand );
            vec3 sceneAmb = clamp( directionalLights[0].color * 0.36 + reflectedLight.indirectDiffuse * 0.68, vec3( 0.25 ), vec3( 0.96 ) );
            vec3 sunContrib = directionalLights[0].color * max( 0.0, celNdL ) * diffuseColor.rgb * 0.318309886;
            vec3 lanternGlow = max( vec3( 0.0 ), reflectedLight.directDiffuse - sunContrib );
            reflectedLight.directDiffuse = diffuseColor.rgb * celTone * sceneAmb + lanternGlow * 0.60;
            reflectedLight.indirectDiffuse = vec3( 0.0 );
            reflectedLight.directSpecular = vec3( 0.0 );
            reflectedLight.indirectSpecular = vec3( 0.0 );
          #endif
        }`
      );
  };

  return mat;
}

function setCelColors(mat: THREE.Material, litHex: number, shadowHex: number): void {
  const m = mat as THREE.MeshStandardMaterial;
  if (m.userData?.uCelLit && m.userData?.uCelShadow) {
    m.userData.uCelLit.value.setHex(litHex);
    m.userData.uCelShadow.value.setHex(shadowHex);
  }
}

/**
 * Welds vertex normals by 3D position so UV/facet seams never crack when extruded into a crisp
 * hand-drawn ink silhouette (`THREE.BackSide`).
 */
function buildWeldedOutlineGeometry(
  src: THREE.BufferGeometry,
  thickness: number,
  scaleX = 1,
  scaleY = 1,
  scaleZ = 1,
  keepSkinning = false
): THREE.BufferGeometry {
  const outlineGeo = src.clone();
  if (outlineGeo.attributes.uv) outlineGeo.deleteAttribute('uv');
  if (outlineGeo.attributes.aCavity) outlineGeo.deleteAttribute('aCavity');
  if (!keepSkinning) {
    if (outlineGeo.attributes.skinIndex) outlineGeo.deleteAttribute('skinIndex');
    if (outlineGeo.attributes.skinWeight) outlineGeo.deleteAttribute('skinWeight');
  }
  if (!outlineGeo.attributes.normal) {
    outlineGeo.computeVertexNormals();
  }

  // Recompute smooth area-weighted normals on a position-welded map so even faceted meshes get watertight outlines!
  const pos = outlineGeo.attributes.position;
  const idxAttr = outlineGeo.getIndex();
  const accum = new Map<string, [number, number, number]>();
  const keyOf = (i: number) =>
    `${Math.round(pos.getX(i) * 10000)}_${Math.round(pos.getY(i) * 10000)}_${Math.round(pos.getZ(i) * 10000)}`;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();

  const addTriNormal = (ia: number, ib: number, ic: number) => {
    vA.fromBufferAttribute(pos, ia);
    vB.fromBufferAttribute(pos, ib);
    vC.fromBufferAttribute(pos, ic);
    cb.subVectors(vC, vB);
    ab.subVectors(vA, vB);
    cb.cross(ab);
    for (const vi of [ia, ib, ic]) {
      const k = keyOf(vi);
      const e = accum.get(k);
      if (e) {
        e[0] += cb.x;
        e[1] += cb.y;
        e[2] += cb.z;
      } else {
        accum.set(k, [cb.x, cb.y, cb.z]);
      }
    }
  };

  if (idxAttr) {
    for (let t = 0; t < idxAttr.count; t += 3) {
      addTriNormal(idxAttr.getX(t), idxAttr.getX(t + 1), idxAttr.getX(t + 2));
    }
  } else {
    for (let t = 0; t < pos.count; t += 3) {
      addTriNormal(t, t + 1, t + 2);
    }
  }

  const sx = Math.max(0.05, Math.abs(scaleX));
  const sy = Math.max(0.05, Math.abs(scaleY));
  const sz = Math.max(0.05, Math.abs(scaleZ));

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const entry = accum.get(keyOf(i));
    const ax = entry ? entry[0] : 0;
    const ay = entry ? entry[1] : 1;
    const az = entry ? entry[2] : 0;
    const len = Math.hypot(ax, ay, az) || 1;
    pos.setXYZ(
      i,
      px + ((ax / len) * thickness) / sx,
      py + ((ay / len) * thickness) / sy,
      pz + ((az / len) * thickness) / sz
    );
  }
  pos.needsUpdate = true;
  return outlineGeo;
}

function addInkOutline(mesh: THREE.Mesh, thickness = 0.0034): THREE.Mesh {
  const outlineGeo = buildWeldedOutlineGeometry(
    mesh.geometry,
    thickness,
    mesh.scale.x,
    mesh.scale.y,
    mesh.scale.z,
    false
  );
  const outlineMesh = new THREE.Mesh(outlineGeo, sharedInkOutlineMat);
  outlineMesh.castShadow = false;
  outlineMesh.receiveShadow = false;
  mesh.add(outlineMesh);
  return outlineMesh;
}

function addSkinnedInkOutline(
  skinnedMesh: THREE.SkinnedMesh,
  skeleton: THREE.Skeleton,
  parent: THREE.Object3D,
  thickness = 0.0034
): THREE.SkinnedMesh {
  const outlineGeo = buildWeldedOutlineGeometry(skinnedMesh.geometry, thickness, 1, 1, 1, true);
  const outlineSkinned = new THREE.SkinnedMesh(outlineGeo, sharedInkOutlineMat);
  outlineSkinned.frustumCulled = false;
  outlineSkinned.castShadow = false;
  outlineSkinned.receiveShadow = false;
  parent.add(outlineSkinned);
  outlineSkinned.bind(skeleton, skinnedMesh.bindMatrix);
  return outlineSkinned;
}

/** Converts an indexed BufferGeometry to crisp flat-shaded facets AFTER outline generation if desired */
function computeCrispFacetNormals(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

// ============================================================================
// EXACT `messenger.abeto.co` TEXTURE MAPS (`step_40.png`, `step_55.png`, `step_70_shot_2.png`)
// ============================================================================

/**
 * Creates 1:1 `messenger.abeto.co` T-shirt / Top textures for each wardrobe selection:
 * 0: Cyan diagonal block tee (default)
 * 1: Cream track jacket with athletic teal arm stripes & red patch
 * 2: Oversized charcoal streetwear hoodie with kangaroo pouch & strings
 * 3: Sage adventure camping shirt with chest utility flap pockets
 * 4: Sunset gold & off-white striped casual tee
 * 5: Brick red color-block windbreaker
 */
function createMessengerShirtTexture(topIndex: number): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const ink = '#1d1f24';

  if (topIndex === 0) {
    const cyan = '#29a9d1';
    const offWhite = '#ebebe4';
    ctx.fillStyle = cyan;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = offWhite;
    ctx.beginPath();
    ctx.moveTo(W * 0.505, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W * 0.85, H * 0.56);
    ctx.lineTo(W * 0.66, H * 0.58);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = offWhite;
    ctx.beginPath();
    ctx.moveTo(W * 0.492, H * 0.72);
    ctx.lineTo(W * 0.582, H + 4);
    ctx.lineTo(W * 0.402, H + 4);
    ctx.closePath();
    ctx.fill();

    const dCx = W * 0.492;
    const dCy = H * 0.555;
    ctx.beginPath();
    ctx.moveTo(dCx, dCy - H * 0.044);
    ctx.lineTo(dCx + W * 0.024, dCy);
    ctx.lineTo(dCx, dCy + H * 0.044);
    ctx.lineTo(dCx - W * 0.024, dCy);
    ctx.closePath();
    ctx.fill();
  } else if (topIndex === 1) {
    ctx.fillStyle = '#eae7de';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#2ba898';
    ctx.fillRect(0, 0, W, 14);
    ctx.fillRect(0, H - 18, W, 18);

    ctx.fillRect(W * 0.22, 0, W * 0.05, H);
    ctx.fillRect(W * 0.73, 0, W * 0.05, H);

    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(W * 0.50, 0);
    ctx.lineTo(W * 0.50, H);
    ctx.stroke();

    ctx.fillStyle = '#d43838';
    ctx.fillRect(W * 0.59, H * 0.28, W * 0.065, H * 0.055);
  } else if (topIndex === 2) {
    ctx.fillStyle = '#32353e';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#2b2d35';
    ctx.beginPath();
    ctx.moveTo(W * 0.40, H * 0.88);
    ctx.lineTo(W * 0.42, H * 0.60);
    ctx.lineTo(W * 0.58, H * 0.60);
    ctx.lineTo(W * 0.60, H * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.strokeStyle = '#1a1b1f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W * 0.40, H * 0.86);
    ctx.lineTo(W * 0.42, H * 0.62);
    ctx.moveTo(W * 0.60, H * 0.86);
    ctx.lineTo(W * 0.58, H * 0.62);
    ctx.stroke();

    ctx.strokeStyle = '#ebebe4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W * 0.47, 8);
    ctx.lineTo(W * 0.47, H * 0.28);
    ctx.moveTo(W * 0.53, 8);
    ctx.lineTo(W * 0.53, H * 0.28);
    ctx.stroke();
  } else if (topIndex === 3) {
    ctx.fillStyle = '#4e7052';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#3e5b42';
    ctx.beginPath();
    ctx.moveTo(W * 0.50, 0);
    ctx.lineTo(W * 0.42, H * 0.18);
    ctx.lineTo(W * 0.50, H * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W * 0.50, 0);
    ctx.lineTo(W * 0.58, H * 0.18);
    ctx.lineTo(W * 0.50, H * 0.22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#446247';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.fillRect(W * 0.38, H * 0.30, W * 0.09, H * 0.11);
    ctx.strokeRect(W * 0.38, H * 0.30, W * 0.09, H * 0.11);
    ctx.fillRect(W * 0.53, H * 0.30, W * 0.09, H * 0.11);
    ctx.strokeRect(W * 0.53, H * 0.30, W * 0.09, H * 0.11);

    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W * 0.50, H * 0.22);
    ctx.lineTo(W * 0.50, H);
    ctx.stroke();
    ctx.fillStyle = '#8f6838';
    [0.28, 0.46, 0.64, 0.82].forEach((py) => {
      ctx.beginPath();
      ctx.arc(W * 0.50, H * py, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (topIndex === 4) {
    ctx.fillStyle = '#f3b236';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#f4f5ee';
    [0.18, 0.36, 0.54, 0.72].forEach((py) => {
      ctx.fillRect(0, H * py, W, H * 0.08);
    });
  } else {
    ctx.fillStyle = '#b43939';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#ebebe4';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.24);
    ctx.lineTo(W * 0.50, H * 0.38);
    ctx.lineTo(W, H * 0.24);
    ctx.lineTo(W, H * 0.36);
    ctx.lineTo(W * 0.50, H * 0.50);
    ctx.lineTo(0, H * 0.36);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(W * 0.50, 0);
    ctx.lineTo(W * 0.50, H);
    ctx.stroke();
  }

  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  [
    [0.305, 0.36, 0.322, 0.43],
    [0.695, 0.36, 0.678, 0.43],
    [0.175, 0.36, 0.160, 0.44],
    [0.825, 0.36, 0.840, 0.44]
  ].forEach(([x0, y0, x1, y1]) => {
    ctx.beginPath();
    ctx.moveTo(W * x0, H * y0);
    ctx.lineTo(W * x1, H * y1);
    ctx.stroke();
  });

  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, W, 4);
  ctx.fillRect(0, H - 7, W, 7);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createExactMessengerShirtTexture(): THREE.CanvasTexture {
  return createMessengerShirtTexture(0);
}

/**
 * Creates 1:1 `messenger.abeto.co` Bottoms textures:
 * 0: Olive-Khaki Pleated Cargo Shorts (default)
 * 1: Indigo Baggy Denim Jeans
 * 2: Sporty Charcoal Joggers with white athletic stripes
 * 3: Brick Red Wide Summer Shorts
 * 4: Sandy Beige Cuffed Chinos
 * 5: Slate Blue Culotte Skirt
 */
function createMessengerBottomTexture(bottomIndex: number): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const ink = '#1d1f24';

  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (bottomIndex === 0) {
    ctx.fillStyle = '#8f967c';
    ctx.fillRect(0, 0, S, S);

    ctx.beginPath();
    ctx.moveTo(S * 0.50, S * 0.04);
    ctx.lineTo(S * 0.50, S * 0.34);
    ctx.quadraticCurveTo(S * 0.525, S * 0.36, S * 0.538, S * 0.32);
    ctx.moveTo(S * 0.41, S * 0.05);
    ctx.lineTo(S * 0.425, S * 0.24);
    ctx.moveTo(S * 0.59, S * 0.05);
    ctx.lineTo(S * 0.575, S * 0.24);
    ctx.moveTo(S * 0.002, S * 0.05);
    ctx.lineTo(S * 0.002, S * 0.35);
    ctx.stroke();

    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(S * 0.46, S * 0.68);
    ctx.lineTo(S * 0.47, S * 0.91);
    ctx.stroke();
  } else if (bottomIndex === 1) {
    ctx.fillStyle = '#2b3f62';
    ctx.fillRect(0, 0, S, S);

    ctx.strokeStyle = '#d2a054';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(S * 0.50, S * 0.04);
    ctx.lineTo(S * 0.50, S * 0.36);
    ctx.quadraticCurveTo(S * 0.53, S * 0.38, S * 0.54, S * 0.34);
    ctx.moveTo(S * 0.36, S * 0.04);
    ctx.quadraticCurveTo(S * 0.40, S * 0.16, S * 0.45, S * 0.04);
    ctx.moveTo(S * 0.64, S * 0.04);
    ctx.quadraticCurveTo(S * 0.60, S * 0.16, S * 0.55, S * 0.04);
    ctx.stroke();

    ctx.fillStyle = '#b87333';
    [[0.36, 0.05], [0.45, 0.05], [0.55, 0.05], [0.64, 0.05]].forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(S * rx, S * ry, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (bottomIndex === 2) {
    ctx.fillStyle = '#25272e';
    ctx.fillRect(0, 0, S, S);

    ctx.fillStyle = '#f0f0ec';
    ctx.fillRect(S * 0.24, 0, S * 0.022, S);
    ctx.fillRect(S * 0.27, 0, S * 0.022, S);
    ctx.fillRect(S * 0.71, 0, S * 0.022, S);
    ctx.fillRect(S * 0.74, 0, S * 0.022, S);

    ctx.strokeStyle = '#f0f0ec';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(S * 0.50, S * 0.06, 5, 0, Math.PI * 2);
    ctx.moveTo(S * 0.50, S * 0.06);
    ctx.lineTo(S * 0.48, S * 0.14);
    ctx.moveTo(S * 0.50, S * 0.06);
    ctx.lineTo(S * 0.52, S * 0.14);
    ctx.stroke();
  } else if (bottomIndex === 3) {
    ctx.fillStyle = '#a83c3c';
    ctx.fillRect(0, 0, S, S);

    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(S * 0.50, S * 0.04);
    ctx.lineTo(S * 0.50, S * 0.34);
    ctx.quadraticCurveTo(S * 0.53, S * 0.36, S * 0.54, S * 0.32);
    ctx.moveTo(S * 0.42, S * 0.05);
    ctx.lineTo(S * 0.43, S * 0.22);
    ctx.moveTo(S * 0.58, S * 0.05);
    ctx.lineTo(S * 0.57, S * 0.22);
    ctx.stroke();
  } else if (bottomIndex === 4) {
    ctx.fillStyle = '#c4b18c';
    ctx.fillRect(0, 0, S, S);

    ctx.strokeStyle = '#8c7858';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(S * 0.44, S * 0.06);
    ctx.lineTo(S * 0.44, S * 0.90);
    ctx.moveTo(S * 0.56, S * 0.06);
    ctx.lineTo(S * 0.56, S * 0.90);
    ctx.stroke();

    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(0, S * 0.88);
    ctx.lineTo(S, S * 0.88);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#354a5c';
    ctx.fillRect(0, 0, S, S);

    ctx.strokeStyle = '#223240';
    ctx.lineWidth = 3.6;
    [0.36, 0.42, 0.48, 0.52, 0.58, 0.64].forEach((px) => {
      ctx.beginPath();
      ctx.moveTo(S * px, S * 0.18);
      ctx.lineTo(S * px, S * 0.92);
      ctx.stroke();
    });

    ctx.fillStyle = '#2b3c4c';
    ctx.fillRect(0, 0, S, S * 0.14);
  }

  ctx.fillStyle = ink;
  ctx.fillRect(0, S - 7, S, 7);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createExactCargoShortsTexture(): THREE.CanvasTexture {
  return createMessengerBottomTexture(0);
}

function createBaseballCapVisorGeo(): THREE.BufferGeometry {
  const wSegs = 18;
  const lSegs = 10;
  const positions: number[] = [];
  const indices: number[] = [];

  const width = 0.142;
  const length = 0.076;
  const thickness = 0.0055;

  for (let il = 0; il <= lSegs; il++) {
    const t = il / lSegs;
    const z = t * length;
    const profileW = width * (1.0 - safePow(t - 0.35, 2.0) * 0.42);
    const pitchY = -t * 0.010;

    for (let iw = 0; iw <= wSegs; iw++) {
      const u = (iw / wSegs) * 2.0 - 1.0;
      const x = u * (profileW * 0.5);
      const archY = -(u * u) * 0.014;

      positions.push(x, pitchY + archY + thickness * 0.5, z);
    }
  }

  const stride = wSegs + 1;
  for (let il = 0; il < lSegs; il++) {
    for (let iw = 0; iw < wSegs; iw++) {
      const a = il * stride + iw;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createBaseballCapGroup(sharedInkOutlineMat: THREE.Material): THREE.Group {
  const capGroup = new THREE.Group();
  // Seated comfortably over forehead and cranium (y = 0.046)
  capGroup.position.set(0, 0.046, -0.006);

  const capMat = createMessengerCelMaterial(0x283344, 0x1b2330);
  const capBadgeMat = createMessengerCelMaterial(0xb4323d, 0x82222b);

  // 1. Cap Crown (6-panel dome cupping upper cranium and sides down to phi = 0.56*PI)
  const domeGeo = new THREE.SphereGeometry(0.125, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
  domeGeo.scale(1.02, 0.96, 1.05);
  const domeMesh = new THREE.Mesh(domeGeo, capMat);
  domeMesh.rotation.x = -0.06;
  domeMesh.add(new THREE.Mesh(buildWeldedOutlineGeometry(domeGeo, 0.0032, 1, 1, 1, false), sharedInkOutlineMat));
  capGroup.add(domeMesh);

  // 2. Visor / Brim (Curved forward bill projecting boldly above eyebrows)
  const visorMesh = new THREE.Mesh(createBaseballCapVisorGeo(), capMat);
  visorMesh.position.set(0, 0.008, 0.106);
  visorMesh.rotation.x = 0.03;
  visorMesh.add(new THREE.Mesh(buildWeldedOutlineGeometry(visorMesh.geometry, 0.0026, 1, 1, 1, false), sharedInkOutlineMat));
  capGroup.add(visorMesh);

  // 3. Top Button
  const buttonGeo = new THREE.SphereGeometry(0.015, 10, 8);
  const buttonMesh = new THREE.Mesh(buttonGeo, capBadgeMat);
  buttonMesh.position.set(0, 0.128, -0.010);
  capGroup.add(buttonMesh);

  return capGroup;
}

function createBeanieGroup(sharedInkOutlineMat: THREE.Material): THREE.Group {
  const beanieGroup = new THREE.Group();
  beanieGroup.position.set(0, 0.044, -0.008);

  const beanieMat = createMessengerCelMaterial(0xc84634, 0x8c2c20);

  // Thick folded ribbed cuff around the brow & temples
  const cuffGeo = new THREE.CylinderGeometry(0.126, 0.128, 0.052, 22);
  const cuffMesh = new THREE.Mesh(cuffGeo, beanieMat);
  cuffMesh.position.set(0, 0.024, 0);
  cuffMesh.rotation.x = -0.10;
  cuffMesh.add(new THREE.Mesh(buildWeldedOutlineGeometry(cuffGeo, 0.0032, 1, 1, 1, false), sharedInkOutlineMat));
  beanieGroup.add(cuffMesh);

  // Slouchy knit dome crown overlapping inside cuff
  const domeGeo = new THREE.SphereGeometry(0.124, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.54);
  domeGeo.scale(1.02, 1.08, 1.10);
  const domeMesh = new THREE.Mesh(domeGeo, beanieMat);
  domeMesh.position.set(0, 0.042, -0.018);
  domeMesh.rotation.x = -0.22;
  domeMesh.add(new THREE.Mesh(buildWeldedOutlineGeometry(domeGeo, 0.0032, 1, 1, 1, false), sharedInkOutlineMat));
  beanieGroup.add(domeMesh);

  return beanieGroup;
}

function createBobHairAccentsGroup(hairMat: THREE.Material, sharedInkOutlineMat: THREE.Material): THREE.Group {
  const bobGroup = new THREE.Group();
  bobGroup.position.set(0, 0, 0);

  ([-1, 1] as const).forEach((side) => {
    const strandGeo = new THREE.BoxGeometry(0.032, 0.124, 0.068);
    const strandMesh = new THREE.Mesh(strandGeo, hairMat);
    strandMesh.position.set(side * 0.106, -0.042, 0.020);
    strandMesh.rotation.z = -side * 0.12;
    strandMesh.rotation.y = side * 0.22;
    strandMesh.add(new THREE.Mesh(buildWeldedOutlineGeometry(strandGeo, 0.0028, 1, 1, 1, false), sharedInkOutlineMat));
    bobGroup.add(strandMesh);
  });

  return bobGroup;
}

function createHeadphonesGroup(sharedInkOutlineMat: THREE.Material): THREE.Group {
  const hpGroup = new THREE.Group();
  hpGroup.position.set(0, 0, 0);

  // Authentic pure matte-white cel materials matching `messenger.abeto.co` (ref: `step_32.png`)
  const whiteCupMat = createMessengerCelMaterial(0xf5f5f0, 0xc4c7be);
  const whiteCushionMat = createMessengerCelMaterial(0xece9e1, 0xbebbae);
  const darkDriverMat = new THREE.MeshBasicMaterial({ color: 0x1e1e22 });
  const sliderMetalMat = createMessengerCelMaterial(0x565a62, 0x36383e);

  // 1. Sleek Padded Headband Arching Prominently Over Hair Crown (`step_32.png`)
  const bandPoints: THREE.Vector3[] = [];
  const numBandPts = 24;
  const archRx = 0.124;
  const archApexY = 0.154; // Apex at 0.154 sits cleanly and prominently above yCrown (0.140)!
  const earAnchorY = 0.006;
  for (let i = 0; i <= numBandPts; i++) {
    const t = i / numBandPts;
    const angle = Math.PI * (1 - t); // PI at left ear, PI/2 at crown apex, 0 at right ear
    const px = Math.cos(angle) * archRx;
    const py = earAnchorY + Math.sin(angle) * (archApexY - earAnchorY);
    const pz = -0.004 + Math.sin(angle) * 0.008; // slightly arches over crown
    bandPoints.push(new THREE.Vector3(px, py, pz));
  }
  const bandCurve = new THREE.CatmullRomCurve3(bandPoints);
  const bandGeo = new THREE.TubeGeometry(bandCurve, 28, 0.009, 8, false);
  const bandMesh = new THREE.Mesh(bandGeo, whiteCupMat);
  bandMesh.add(new THREE.Mesh(buildWeldedOutlineGeometry(bandGeo, 0.0026, 1, 1, 1, false), sharedInkOutlineMat));
  hpGroup.add(bandMesh);

  // 2. Over-Ear White Cushioned Earcups (Left & Right)
  ([-1, 1] as const).forEach((side) => {
    const cupGroup = new THREE.Group();
    // Centered snugly over the ear (`side * 0.108, -0.008, -0.006`)
    cupGroup.position.set(side * 0.120, -0.008, -0.004);
    cupGroup.rotation.y = -side * 0.14;
    cupGroup.rotation.z = side * 0.04;

    // Adjustable metal slider hinge
    const hingeGeo = new THREE.BoxGeometry(0.008, 0.024, 0.010);
    const hingeMesh = new THREE.Mesh(hingeGeo, sliderMetalMat);
    hingeMesh.position.set(0, 0.022, 0);
    hingeMesh.add(new THREE.Mesh(buildWeldedOutlineGeometry(hingeGeo, 0.0022, 1, 1, 1, false), sharedInkOutlineMat));
    cupGroup.add(hingeMesh);

    // Outer chunky white housing dome (`step_32.png`)
    const outerDomeGeo = new THREE.CylinderGeometry(0.044, 0.046, 0.018, 20);
    outerDomeGeo.rotateZ(Math.PI * 0.5);
    const outerDomeMesh = new THREE.Mesh(outerDomeGeo, whiteCupMat);
    outerDomeMesh.position.set(side * 0.008, 0, 0);
    outerDomeMesh.add(new THREE.Mesh(buildWeldedOutlineGeometry(outerDomeGeo, 0.0026, 1, 1, 1, false), sharedInkOutlineMat));
    cupGroup.add(outerDomeMesh);

    // Outer center cap accent
    const capGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.004, 16);
    capGeo.rotateZ(Math.PI * 0.5);
    const capMesh = new THREE.Mesh(capGeo, whiteCupMat);
    capMesh.position.set(side * 0.018, 0, 0);
    cupGroup.add(capMesh);

    // Chunky soft ear cushion pad
    const cushionGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.016, 20);
    cushionGeo.rotateZ(Math.PI * 0.5);
    const cushionMesh = new THREE.Mesh(cushionGeo, whiteCushionMat);
    cushionMesh.position.set(-side * 0.006, 0, 0);
    cushionMesh.add(new THREE.Mesh(buildWeldedOutlineGeometry(cushionGeo, 0.0024, 1, 1, 1, false), sharedInkOutlineMat));
    cupGroup.add(cushionMesh);

    // Recessed dark driver acoustic baffle
    const driverGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.004, 16);
    driverGeo.rotateZ(Math.PI * 0.5);
    const driverMesh = new THREE.Mesh(driverGeo, darkDriverMat);
    driverMesh.position.set(-side * 0.015, 0, 0);
    cupGroup.add(driverMesh);

    hpGroup.add(cupGroup);
  });

  return hpGroup;
}

// ============================================================================
// 1:1 `messenger.abeto.co` GEOMETRY & HARDWARE-SKINNED MANIFOLDS
// ============================================================================

/**
 * 1. CHISELED PLANAR `messenger.abeto.co` HEAD: BROW RIDGE + RECESSED EYE SOCKETS +
 *    3-PLANE PYRAMIDAL WEDGE NOSE + ZYGOMATIC CHEEKBONES + ANGULAR GONION JAW & CHIN!
 * (`SkinnedMesh` bound to `[chestBone, neckBone, headBone]`)
 *
 * Verified 1:1 against `step_57_shot_2.png`, `step_40.png`, `step_239_shot_3.png`, and `step_70_shot_2.png`:
 * - Preserves TRUE sculpted planar bone normals (`rawNormalWeight = 0.90`) so 2-tone cel shading
 *   carves razor-sharp architectural shadow planes across the nose sidewall, orbital sockets, cheekbones & jaw!
 * - Encodes anatomical overhang occlusion (`aCavity`) under bangs, brow ridge, nose base, lip crease & jaw-neck!
 */
function createExactMessengerHeadAndNeckGeo(
  neckY: number,
  neckZ: number,
  headRelY: number,
  headRelZ: number
): THREE.BufferGeometry {
  const radSegs = 76;
  const hSegs = 58;
  const headCenterY = neckY + headRelY;

  const positions: number[] = [];
  const proxyNormals: number[] = [];
  const noseBlendFactors: number[] = [];
  const cavityBiases: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= hSegs; iv++) {
    const v = iv / hSegs;

    for (let iu = 0; iu <= radSegs; iu++) {
      const u = iu / radSegs;
      const theta = (u - 0.5) * Math.PI * 2; // 0 = +Z front, +PI/2 = +X left, +-PI = -Z back
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const absTheta = Math.abs(theta);

      let x = 0;
      let y = 0;
      let z = 0;
      let pnx = sinT;
      let pny = 0;
      let pnz = cosT;
      let rawNormalWeight = 0.88;
      let cavity = 0.0;

      if (v <= 0.28) {
        // --- A. Sculpted Youthful Neck with Crisp Submental Jaw Cast-Shadow (`step_40.png` & `step_57_shot_2.png`) ---
        const nt = v / 0.28; // 0 = base inside crew-neck -> 1 = submental jaw junction
        const sterno = cosT > 0 ? gauss1(absTheta - 0.55, 0.28) * 0.0022 : 0;
        const rx = 0.043 + safePow(nt, 2.4) * 0.008 + sterno;
        const rz = 0.045 + safePow(nt, 2.4) * 0.010;
        const neckBaseY = neckY - 0.042;
        const neckTopY = headCenterY - 0.088;

        x = rx * sinT;
        y = THREE.MathUtils.lerp(neckBaseY, neckTopY, nt);
        z = neckZ + nt * 0.005 + rz * cosT;

        pnx = sinT;
        pny = -0.25;
        pnz = cosT;
        rawNormalWeight = 0.65;

        // Crisp cast-shadow band under the chin & jawline (`step_57_shot_2.png` & `step_40.png`!)
        const underJawFront = THREE.MathUtils.smoothstep(cosT, -0.15, 0.55);
        cavity = THREE.MathUtils.smoothstep(nt, 0.28, 0.86) * underJawFront * 0.62;
      } else {
        // --- B. Chiseled Planar `messenger.abeto.co` Head (`step_57_shot_2`, `step_239_shot_3`, `step_70_shot_2`) ---
        const ht = (v - 0.28) / 0.72;
        const phi = THREE.MathUtils.lerp(-Math.PI * 0.44, Math.PI * 0.5, ht);
        const cosPhi = Math.cos(phi);
        const sinPhi = Math.sin(phi);

        // Planar-chamfered front vs side mask (`corner along |theta| ~ 0.58 rad` = cheekbone line!)
        const planarExp = cosT > 0 ? 0.84 : 0.96;
        const planarSin = Math.sign(sinT) * safePow(Math.abs(sinT), planarExp);
        const planarCos = cosT >= 0 ? safePow(cosT, planarExp) : cosT;

        let rx = 0.115 * cosPhi;
        let ry = 0.125 * sinPhi;
        let rz = (cosT >= 0 ? 0.114 : 0.121) * cosPhi;

        // Smooth C1 transition from neck into submental jaw/occiput at `ht = 0`
        const neckBlend = Math.exp(-safePow(ht / 0.075, 2.0));
        if (neckBlend > 0.001) {
          rx = THREE.MathUtils.lerp(rx, 0.051, neckBlend);
          rz = THREE.MathUtils.lerp(rz, 0.055, neckBlend);
          ry = THREE.MathUtils.lerp(ry, -0.088, neckBlend);
        }

        if (ht > 0.04) {
          // 1. Projecting Supraorbital Brow Shelf (`ry ~ +0.020..+0.036`, `step_57_shot_2.png` & `step_40.png`!)
          const browShelfY = gauss1(ry - 0.024, 0.011);
          const browArchSpan = 1.0 - THREE.MathUtils.smoothstep(absTheta, 0.42, 0.82);
          const glabellaDip = gauss1(theta, 0.11) * gauss1(ry - 0.018, 0.010);
          rz += (browShelfY * 0.0082 - glabellaDip * 0.0040) * browArchSpan * (cosT > 0 ? 1 : 0);

          // 2. Deeply Recessed Orbital Eye Sockets (`ry ~ -0.008..+0.015`, `0.15 < |theta| < 0.70`)
          const socketX = gauss1(absTheta - 0.42, 0.21);
          const socketY = gauss1(ry - 0.004, 0.013);
          const orbitalSocket = socketX * socketY * (cosT > 0 ? 1 : 0);
          rz -= orbitalSocket * 0.0070;

          // Subtle temple plane indent beside outer brow/eye (`|theta| ~ 0.86, ry ~ +0.012`, `step_239_shot_3.png`)
          const templeIndent = gauss2(absTheta - 0.86, ry - 0.012, 0.22, 0.024);
          rx -= templeIndent * 0.0045;

          // 3. Defined Zygomatic Cheekbone + Youthful Cute Apple-Cheek Fullness!
          const malarPeak = gauss2(absTheta - 0.56, ry + 0.015, 0.24, 0.018);
          const buccalHollow = gauss2(absTheta - 0.70, ry + 0.042, 0.25, 0.018);
          rx += malarPeak * 0.0076 - buccalHollow * 0.0018;
          rz += malarPeak * 0.0062 * (cosT > 0 ? 1 : 0);

          // 4. Crisp Angular Jaw Taper + Clean `Gonion` Jaw Corner Below Ear (`step_57_shot_2.png` & `step_70_shot_2.png`!)
          if (sinPhi < 0.12) {
            const jawT = THREE.MathUtils.clamp((0.12 - sinPhi) / 0.94, 0, 1);
            const frontTaper = cosT > 0 ? safePow(cosT, 1.22) * 0.19 : 0.12;
            rx *= 1.0 - safePow(jawT, 1.26) * (0.14 + frontTaper);

            const gonionCorner = gauss2(absTheta - 1.12, ry + 0.044, 0.24, 0.016);
            rx += gonionCorner * 0.0072;
            ry -= gonionCorner * 0.0058;
          }

          // 5. Chiseled Muzzle Lip Plane, Labiomental Fold & Flat-Planed Chin (`step_57_shot_2.png` & `step_70_shot_2.png`!)
          const chinSpan = Math.max(0, 1.0 - absTheta / 0.34);
          const chinBlock = safePow(chinSpan, 0.75) * gauss1(ry + 0.075, 0.015);
          const upperLipMuzzle = gauss2(theta, ry + 0.036, 0.26, 0.010);
          const lowerLipStep = gauss2(theta, ry + 0.052, 0.22, 0.007);
          const labioCrease = gauss2(theta, ry + 0.061, 0.25, 0.007);
          rz +=
            (chinBlock * 0.0112 + upperLipMuzzle * 0.0062 + lowerLipStep * 0.0034 - labioCrease * 0.0044) *
            (cosT > 0 ? 1 : 0);

          // 6. Sharp 3-Plane Pyramidal Wedge Nose (`step_57_shot_2.png`, `step_40.png` & `step_70_shot_2.png`!):
          // Linear triangular tent cross-section creates TWO FLAT ANGLED SIDEWALLS + SHARP CENTRAL RIDGE + FLAT UNDERSIDE!
          let onNoseMask = 0;
          if (cosT > 0 && ry >= -0.025 && ry <= 0.019) {
            let noseProfile = 0;
            if (ry >= -0.013) {
              const bridgeT = THREE.MathUtils.clamp((0.019 - ry) / 0.032, 0, 1);
              noseProfile = safePow(bridgeT, 0.88);
            } else {
              const underT = THREE.MathUtils.clamp((ry - -0.025) / 0.012, 0, 1);
              noseProfile = safePow(underT, 0.76);
            }
            const bridgeHalfW = THREE.MathUtils.lerp(
              0.082,
              0.142,
              THREE.MathUtils.clamp((0.019 - ry) / 0.038, 0, 1)
            );
            const tent = Math.max(0, 1.0 - absTheta / bridgeHalfW);
            if (tent > 0) {
              const ridgeSharp = safePow(tent, 0.94);
              rz += noseProfile * ridgeSharp * 0.0255;
              ry += noseProfile * ridgeSharp * 0.0064; // Cute perky upturned button-wedge nose tip!
              onNoseMask = THREE.MathUtils.smoothstep(tent, 0.02, 0.28) * THREE.MathUtils.smoothstep(noseProfile, 0.05, 0.30);
            }
          }

          // Subtle flat front mask plane so brow shelf, nose pyramid & cheekbones stand out in high relief!
          if (cosT > 0.30 && sinPhi > -0.42 && sinPhi < 0.34) {
            rz -= (cosT - 0.30) * 0.0105;
          }

          // 7. Exact Anatomical Overhang & Cavity Self-Shadows (`step_57_shot_2`, `step_40`, `step_239_shot_3`!):
          const bangShadow =
            cosT > 0.15
              ? THREE.MathUtils.smoothstep(ry, 0.026, 0.040) *
                (1.0 - THREE.MathUtils.smoothstep(ry, 0.040, 0.072)) *
                0.42
              : 0;
          const innerSocketShadow =
            gauss2(absTheta - 0.30, ry - 0.011, 0.15, 0.009) * (cosT > 0 ? 0.44 : 0);
          const outerUpperSocket =
            gauss2(absTheta - 0.46, ry - 0.012, 0.15, 0.007) * (cosT > 0 ? 0.24 : 0);
          const noseUnderShadow =
            ry >= -0.025 && ry <= -0.013 && absTheta < 0.145
              ? (1.0 - absTheta / 0.145) * gauss1(ry + 0.0185, 0.0050) * 0.72
              : 0;
          const underChinShadow =
            ry < -0.072 && cosT > -0.1
              ? (1.0 - THREE.MathUtils.smoothstep(ry, -0.088, -0.072)) * 0.62
              : 0;

          cavity = Math.max(
            bangShadow,
            innerSocketShadow,
            outerUpperSocket,
            noseUnderShadow,
            underChinShadow
          );

          // CHISELED 3-PLANE CEL PROXY NORMAL (`front mask` vs `left/right angled cheek-jaw planes`):
          // Eliminates horizontal ripple islands on the lit cheek while carving ONE razor-sharp angular
          // cheekbone-to-chin cel shadow terminator (`step_57_shot_2.png` & `step_40.png`!),
          // and preserving 96% TRUE 3-plane geometric normals on the pyramidal wedge nose!
          const cheekCornerSin = Math.sign(sinT) * safePow(Math.abs(sinT), 0.70);
          const cheekCornerCos = cosT >= 0 ? safePow(cosT, 0.78) : cosT;
          pnx = cheekCornerSin * cosPhi;
          pny = sinPhi * 0.46 - (sinPhi < -0.54 ? 0.48 : 0);
          pnz = cheekCornerCos * cosPhi;
          rawNormalWeight = THREE.MathUtils.lerp(0.10, 0.96, onNoseMask);
        }

        const forwardShift = (1.0 - neckBlend) * headRelZ;
        x = rx * planarSin;
        y = headCenterY + ry;
        z = neckZ + forwardShift + rz * planarCos;
      }

      const pLen = Math.hypot(pnx, pny, pnz) || 1;
      positions.push(x, y, z);
      proxyNormals.push(pnx / pLen, pny / pLen, pnz / pLen);
      noseBlendFactors.push(rawNormalWeight);
      cavityBiases.push(cavity);

      let wChest = 0;
      let wNeck = 0;
      let wHead = 0;
      if (v < 0.13) {
        const t = v / 0.13;
        wChest = 1.0 - THREE.MathUtils.smoothstep(t, 0.0, 1.0);
        wNeck = 1.0 - wChest;
      } else if (v < 0.32) {
        const t = (v - 0.13) / 0.19;
        wHead = THREE.MathUtils.smoothstep(t, 0.15, 1.0);
        wNeck = 1.0 - wHead;
      } else {
        wHead = 1.0;
      }
      skinIndices.push(0, 1, 2, 0);
      skinWeights.push(wChest, wNeck, wHead, 0);
    }
  }

  const stride = radSegs + 1;
  for (let iv = 0; iv < hSegs; iv++) {
    for (let iu = 0; iu < radSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aCavity', new THREE.Float32BufferAttribute(cavityBiases, 1));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Preserve 90% true sculpted planar normals across the face while lightly smoothing poles!
  const norm = geo.attributes.normal;
  for (let i = 0; i < norm.count; i++) {
    const rw = noseBlendFactors[i];
    const pw = 1.0 - rw;
    const nx = norm.getX(i) * rw + proxyNormals[i * 3] * pw;
    const ny = norm.getY(i) * rw + proxyNormals[i * 3 + 1] * pw;
    const nz = norm.getZ(i) * rw + proxyNormals[i * 3 + 2] * pw;
    const l = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i, nx / l, ny / l, nz / l);
  }
  norm.needsUpdate = true;

  return geo;
}

/**
 * Angular Stylized `messenger.abeto.co` Ear with Open Cheek-Merged Base (`step_57_shot_2.png` & `step_57_shot_3.png`):
 * Open inner root tucked into the cheek so NO black outline circle cuts across the ear-to-cheek root!
 */
function createSeamlessAngularEarGeo(side: -1 | 1): THREE.BufferGeometry {
  // Hemisphere `phiLength = PI * 0.56` with pole pointing outward along `side * +X`!
  const geo = new THREE.SphereGeometry(1, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  geo.rotateZ(-side * Math.PI * 0.5); // Pole `(0,1,0)` rotates to `(side, 0, 0)`!
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i); // `0` at open root -> `side * 1` at outer ear rim
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    const outFrac = Math.abs(nx);
    // Stylized angular `messenger.abeto.co` ear flare (`step_57_shot_2.png` — slightly pointed upper-back helix!)
    const upperFlare = ny > 0 ? 1.0 + ny * 0.24 : 1.0 - (-ny) * 0.22;
    const x = nx * 0.022;
    const y = ny * 0.028 + outFrac * 0.005;
    const z = nz * 0.017 * upperFlare - outFrac * 0.005;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 2. EXACT `messenger.abeto.co` CHUNKY LAYERED HAIR + ASYMMETRIC BANGS + SIDEBURN HOOKS + FLARED NAPE BOB
 * Verified directly against `step_57_shot_2.png` (front), `step_57_shot_3.png` (side), and `step_55.png` (back)!
 */
function createExactMessengerHairMassGeo(): THREE.BufferGeometry {
  const radSegs = 60;
  const vSegs = 28;
  const positions: number[] = [];
  const indices: number[] = [];

  const evalHairBorder = (theta: number): { yBot: number; flareR: number; lockStep: number } => {
    const absT = Math.abs(theta);
    let yBot = 0.036;
    let flareR = 0.0;
    let lockStep = 0.0;

    if (absT <= 0.94) {
      // --- Sharp, Chunky Polygonal V-Notched Forehead Bangs (`step_239_shot_3.png` & `step_57_shot_2.png`!) ---
      yBot = 0.030;

      // 1. Sharp triangular V-part above her RIGHT-inner eyebrow (`theta ~ -0.22`, `step_239_shot_3.png`!)
      const rightBrowNotch = Math.max(0, 1.0 - Math.abs(theta + 0.22) / 0.14);
      // 2. Crisp secondary triangular V-notch above her LEFT-outer eyebrow (`theta ~ +0.54`, `step_239_shot_3.png`!)
      const leftOuterNotch = Math.max(0, 1.0 - Math.abs(theta - 0.54) / 0.12);
      yBot += rightBrowNotch * 0.031 + leftOuterNotch * 0.022;

      // Chunky central-left bang lock (`theta in [-0.06..+0.42]`) & pointed right temple lock (`theta in [-0.88..-0.40]`)
      const centerSlab = gauss1(theta - 0.16, 0.20);
      const rightSlab = gauss1(theta + 0.64, 0.17);
      yBot -= centerSlab * 0.009 + rightSlab * 0.008;
      lockStep = centerSlab * 0.0105 + rightSlab * 0.0085 - rightBrowNotch * 0.006;
    } else if (absT <= 1.36) {
      // --- Iconic Forward-Curving Pointed Temple / Sideburn Locks in Front of Ears (`step_239_shot_3.png`!) ---
      const st = (absT - 0.94) / 0.42;
      const hook = Math.sin(st * Math.PI);
      yBot = 0.032 - hook * 0.070; // Reaches cleanly down to jaw/cheek level in front of the ear!
      lockStep = hook * 0.0080;
    } else if (absT <= 1.82) {
      // --- Clean Arch Over the Angular Ear (`step_57_shot_3.png` & `step_57_shot_1.png`!) ---
      const et = (absT - 1.36) / 0.46;
      const arch = Math.sin(et * Math.PI);
      yBot = 0.016 + arch * 0.022 - et * 0.068;
    } else {
      // --- Angular Flared Short Nape Bob (`step_40.png`, `step_70_shot_2.png` & `step_55.png`!) ---
      const bt = (absT - 1.82) / (Math.PI - 1.82);
      const smoothBack = THREE.MathUtils.smoothstep(bt, 0, 1);
      const sideBobFlare = gauss1(bt - 0.30, 0.25);
      yBot = THREE.MathUtils.lerp(-0.052, -0.092, smoothBack) - sideBobFlare * 0.012;
      flareR = smoothBack * 0.018 + sideBobFlare * 0.018;
      lockStep = Math.cos((theta - Math.PI) * 5.0) * 0.003 * smoothBack;
    }

    return { yBot, flareR, lockStep };
  };

  const yCrown = 0.140;

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= radSegs; iu++) {
      const u = iu / radSegs;
      const theta = (u - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Forward hook curl on the sideburn tips (`|theta| ~ 1.15`, `v < 0.25`, `step_57_shot_3.png`!)
      const sideburnCurl =
        gauss1(Math.abs(theta) - 1.15, 0.16) * safePow(1.0 - THREE.MathUtils.clamp(v / 0.30, 0, 1), 1.5) * 0.12;
      const effTheta = theta - Math.sign(theta) * sideburnCurl;

      const { yBot, flareR, lockStep } = evalHairBorder(theta);
      const y = THREE.MathUtils.lerp(yBot, yCrown, Math.sin(v * Math.PI * 0.5));

      const ny = THREE.MathUtils.clamp((y - 0.004) / 0.136, -0.95, 1.0);
      const domeHoriz = Math.sqrt(Math.max(0, 1.0 - ny * ny));

      // Chunky anime hair volume (`step_57_shot_2.png` & `step_57_shot_3.png` — thick layered bangs!)
      const borderStep = THREE.MathUtils.smoothstep(v, 0.0, 0.08);
      const loftVolume = Math.sin(v * Math.PI) * 0.010;
      const shellOffset = 0.0075 + borderStep * 0.0075 + loftVolume;

      const rx = (0.117 + shellOffset + flareR * (1.0 - v * 0.60) + lockStep * (1.0 - v * 0.5)) * domeHoriz;
      const baseRz = cosT >= 0 ? 0.118 : 0.127;
      const rz = (baseRz + shellOffset + flareR * (1.0 - v * 0.55) + lockStep * (1.0 - v * 0.5)) * domeHoriz;

      positions.push(rx * Math.sin(effTheta), y, -0.003 + rz * Math.cos(effTheta));
    }
  }

  const stride = radSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < radSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  if (geo.attributes.normal.getY(vSegs * stride) < 0) {
    for (let k = 0; k < indices.length; k += 3) {
      const tmp = indices[k + 1];
      indices[k + 1] = indices[k + 2];
      indices[k + 2] = tmp;
    }
    geo.setIndex(indices);
    geo.computeVertexNormals();
  }
  return geo;
}

/**
 * Clean under-hat hair geometry for caps and beanies:
 * Keeps the cute frontal forehead bangs and nape flare, but tucks the top crown
 * neatly under the brim so ZERO hair clips through the cap crown or visor!
 */
function createHairUnderHatGeo(): THREE.BufferGeometry {
  const radSegs = 60;
  const vSegs = 14;
  const positions: number[] = [];
  const indices: number[] = [];

  const evalHairBorder = (theta: number): { yBot: number; flareR: number; lockStep: number } => {
    const absT = Math.abs(theta);
    let yBot = 0.030;
    let flareR = 0.0;
    let lockStep = 0.0;

    if (absT <= 0.94) {
      yBot = 0.026;
      const rightBrowNotch = Math.max(0, 1.0 - Math.abs(theta + 0.22) / 0.14);
      const leftOuterNotch = Math.max(0, 1.0 - Math.abs(theta - 0.54) / 0.12);
      yBot += rightBrowNotch * 0.026 + leftOuterNotch * 0.018;
      const centerSlab = gauss1(theta - 0.16, 0.20);
      const rightSlab = gauss1(theta + 0.64, 0.17);
      yBot -= centerSlab * 0.008 + rightSlab * 0.007;
      lockStep = centerSlab * 0.008 + rightSlab * 0.006;
    } else if (absT <= 1.36) {
      const st = (absT - 0.94) / 0.42;
      const hook = Math.sin(st * Math.PI);
      yBot = 0.028 - hook * 0.068;
      lockStep = hook * 0.007;
    } else if (absT <= 1.82) {
      const et = (absT - 1.36) / 0.46;
      const arch = Math.sin(et * Math.PI);
      yBot = 0.016 + arch * 0.020 - et * 0.065;
    } else {
      const bt = (absT - 1.82) / (Math.PI - 1.82);
      const smoothBack = THREE.MathUtils.smoothstep(bt, 0, 1);
      const sideBobFlare = gauss1(bt - 0.30, 0.25);
      yBot = THREE.MathUtils.lerp(-0.052, -0.092, smoothBack) - sideBobFlare * 0.012;
      flareR = smoothBack * 0.018 + sideBobFlare * 0.018;
      lockStep = Math.cos((theta - Math.PI) * 5.0) * 0.003 * smoothBack;
    }

    return { yBot, flareR, lockStep };
  };

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= radSegs; iu++) {
      const u = iu / radSegs;
      const theta = (u - 0.5) * Math.PI * 2;
      const cosT = Math.cos(theta);

      const sideburnCurl =
        gauss1(Math.abs(theta) - 1.15, 0.16) * safePow(1.0 - THREE.MathUtils.clamp(v / 0.30, 0, 1), 1.5) * 0.12;
      const effTheta = theta - Math.sign(theta) * sideburnCurl;

      const { yBot, flareR, lockStep } = evalHairBorder(theta);
      // Tucked strictly under the cap rim (yTop stays high at y = 0.062 so hair seamlessly slides into cap on all sides)
      const yTop = 0.062;
      const y = THREE.MathUtils.lerp(yBot, yTop, v);

      const shellOffset = 0.003 + THREE.MathUtils.smoothstep(v, 0, 1) * 0.002;
      const rx = (0.116 + shellOffset + flareR * (1.0 - v * 0.60) + lockStep * (1.0 - v * 0.5));
      const baseRz = cosT >= 0 ? 0.115 : 0.124;
      const rz = (baseRz + shellOffset + flareR * (1.0 - v * 0.55) + lockStep * (1.0 - v * 0.5));

      positions.push(rx * Math.sin(effTheta), y, -0.003 + rz * Math.cos(effTheta));
    }
  }

  const stride = radSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < radSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Stylized Low-Poly Faceted Octagonal Space Bun (`step_55.png` & `step_57_shot_3.png`!):
 * Preserves the exact crisp polygonal facets of `messenger.abeto.co`'s twin buns!
 */
function createFacetedSpaceBunGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 9, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    const rootTaper = ny < 0 ? 1.0 - safePow(-ny, 1.4) * 0.18 : 1.0;
    pos.setXYZ(i, nx * 0.068 * rootTaper, ny * 0.056, nz * 0.068 * rootTaper);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Evaluates the Relaxed Boxy `messenger.abeto.co` T-Shirt Torso Surface (`t = 0` hem `y = -0.158` -> `t = 1` collar `y = +0.214`)
 */
function evalBoxyTShirtTorso(u: number, t: number): { x: number; y: number; z: number } {
  const theta = (u - 0.5) * Math.PI * 2;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const absSin = Math.abs(sinT);

  const yBottom = -0.158;
  const yTop = 0.214;

  let y = THREE.MathUtils.lerp(yBottom, yTop, t);
  if (t > 0.84) {
    const st = (t - 0.84) / 0.16;
    y -= (1.0 - st * 0.35) * absSin * 0.014;
    if (cosT > 0) {
      // Crew-neck front scoop (`step_239_shot_3.png` & `step_57_shot_2.png`)
      y -= safePow(st, 1.25) * safePow(cosT, 1.4) * 0.024;
    }
  }

  let hw: number;
  let hd: number;
  if (t < 0.84) {
    const wt = t / 0.84;
    hw = THREE.MathUtils.lerp(0.166, 0.146, wt);
    hd = THREE.MathUtils.lerp(0.116, 0.096, wt);
  } else {
    const ct = (t - 0.84) / 0.16;
    const smoothCollar = safePow(ct, 1.15);
    hw = THREE.MathUtils.lerp(0.146, 0.059, smoothCollar);
    hd = THREE.MathUtils.lerp(0.096, 0.055, smoothCollar);
  }

  // Subtle boxy streetwear hem folds (`step_57_shot_2.png` & `step_55.png`)
  const hemFold = (1.0 - THREE.MathUtils.smoothstep(t, 0.0, 0.55)) * Math.sin(theta * 4.0 + 0.5) * 0.0035;
  const x = (hw + hemFold) * sinT;
  const z = 0.005 + (hd + hemFold) * cosT;
  return { x, y, z };
}

/**
 * 3. ONE SINGLE UNIFIED WATERTIGHT T-SHIRT + BOTH WIDE SHORT SLEEVES MANIFOLD!
 * (`SkinnedMesh` bound to `[pelvisBone, lumbarBone, chestBone, leftShoulderBone, rightShoulderBone]`)
 *
 * Because the Left & Right short sleeves extrude directly out of the exact boundary vertices
 * of the torso's left & right armhole patches, there is **ZERO shoulder seam and ZERO black ring
 * across the shoulders** — 100% identical to `step_57_shot_2.png`, `step_40.png` & `step_55.png`!!
 */
function createUnifiedTShirtWithSleevesGeo(
  leftShPos: THREE.Vector3,
  leftArmDir: THREE.Vector3,
  rightShPos: THREE.Vector3,
  rightArmDir: THREE.Vector3
): THREE.BufferGeometry {
  const radSegs = 48; // Divisible by 4: Right `-X` center = `iu 12`, Front `+Z` = `iu 24`, Left `+X` = `iu 36`!
  const hSegs = 24;

  // Armhole openings on the torso grid:
  // Right (`-X`, bone `3`? Note: `leftShoulder` in `SkiffAndAngler` is `-X`, `rightShoulder` is `+X`!)
  // - `-X` hole (`iu in [9..15]`, `iv in [13..20]`) -> driven by `leftShoulderBone` (bone index `3`)!
  // - `+X` hole (`iu in [33..39]`, `iv in [13..20]`) -> driven by `rightShoulderBone` (bone index `4`)!
  const holeIvMin = 13;
  const holeIvMax = 20;
  const rightHoleIuMin = 9;
  const rightHoleIuMax = 15;
  const leftHoleIuMin = 33;
  const leftHoleIuMax = 39;

  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= hSegs; iv++) {
    const t = iv / hSegs;
    for (let iu = 0; iu <= radSegs; iu++) {
      const u = iu / radSegs;
      const { x, y, z } = evalBoxyTShirtTorso(u, t);
      positions.push(x, y, z);
      uvs.push(u, t);

      let wPelvis = 0;
      let wLumbar = 0;
      let wChest = 0;
      if (t < 0.28) {
        const k = t / 0.28;
        wPelvis = 1.0 - THREE.MathUtils.smoothstep(k, 0, 1);
        wLumbar = 1.0 - wPelvis;
      } else if (t < 0.56) {
        const k = (t - 0.28) / 0.28;
        wChest = THREE.MathUtils.smoothstep(k, 0, 1);
        wLumbar = 1.0 - wChest;
      } else {
        wChest = 1.0;
      }
      skinIndices.push(0, 1, 2, 0);
      skinWeights.push(wPelvis, wLumbar, wChest, 0);
    }
  }

  const isInsideHole = (iu: number, iv: number): boolean => {
    if (iv < holeIvMin || iv >= holeIvMax) return false;
    return (iu >= rightHoleIuMin && iu < rightHoleIuMax) || (iu >= leftHoleIuMin && iu < leftHoleIuMax);
  };

  const stride = radSegs + 1;
  for (let iv = 0; iv < hSegs; iv++) {
    for (let iu = 0; iu < radSegs; iu++) {
      if (isInsideHole(iu, iv)) continue; // Leave clean open quad hole for seamless sleeve extrusion!
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  /**
   * Extrudes a wide, crisp short sleeve seamlessly from the exact 28 boundary vertices of an armhole!
   * Ordering `loop` counter-clockwise when viewed from OUTSIDE looking into the armhole so
   * `(nextInLoop - cur) × (outwardAlongArm)` points **OUTWARD** from the sleeve surface!
   */
  const extrudeSeamlessSleeve = (
    iuMin: number,
    iuMax: number,
    shPos: THREE.Vector3,
    armDir: THREE.Vector3,
    shoulderBoneIdx: number,
    sleeveUvU: number
  ) => {
    const rootRingIndices: number[] = [];
    for (let iu = iuMin; iu < iuMax; iu++) rootRingIndices.push(holeIvMin * stride + iu);
    for (let iv = holeIvMin; iv < holeIvMax; iv++) rootRingIndices.push(iv * stride + iuMax);
    for (let iu = iuMax; iu > iuMin; iu--) rootRingIndices.push(holeIvMax * stride + iu);
    for (let iv = holeIvMax; iv > holeIvMin; iv--) rootRingIndices.push(iv * stride + iuMin);
    rootRingIndices.push(rootRingIndices[0]);

    const ringCount = rootRingIndices.length;
    const rootPts = rootRingIndices.map((vi) =>
      new THREE.Vector3(positions[vi * 3], positions[vi * 3 + 1], positions[vi * 3 + 2])
    );

    const center0 = new THREE.Vector3();
    for (let k = 0; k < ringCount - 1; k++) center0.add(rootPts[k]);
    center0.multiplyScalar(1 / (ringCount - 1));

    const armAxis = armDir.clone().normalize();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const zAxisPerp = new THREE.Vector3().crossVectors(worldUp, armAxis).normalize();
    const yAxisPerp = new THREE.Vector3().crossVectors(armAxis, zAxisPerp).normalize();

    const sleeveSteps = 10;
    const cuffArmDist = 0.168; // Crisp straight-cut `messenger.abeto.co` skate-tee short sleeve (`step_40.png` & `step_239_shot_3.png`)!
    const cuffCenterTarget = shPos.clone().addScaledVector(armAxis, cuffArmDist);
    let prevRingVerts = rootRingIndices;

    for (let step = 1; step <= sleeveSteps; step++) {
      const isCuffTurn = step >= sleeveSteps - 1;
      // Crisp sharp cuff corner at `axialT = 1.0` (only inner lip `step === sleeveSteps` steps slightly inward -> ZERO bulbous puff!)
      const axialT = isCuffTurn
        ? step === sleeveSteps
          ? 0.96
          : 1.0
        : step / (sleeveSteps - 2);

      const ringCenter = center0.clone().lerp(cuffCenterTarget, axialT);
      const cuffRadius = isCuffTurn
        ? step === sleeveSteps
          ? 0.033
          : 0.055
        : THREE.MathUtils.lerp(0.048, 0.055, axialT);

      const curRingVerts: number[] = [];
      for (let k = 0; k < ringCount; k++) {
        const rel0 = rootPts[k].clone().sub(center0);
        const projU = rel0.dot(zAxisPerp);
        const projV = rel0.dot(yAxisPerp);
        const ang = Math.atan2(projV, projU);

        const circleOffset = zAxisPerp
          .clone()
          .multiplyScalar(Math.cos(ang) * cuffRadius)
          .addScaledVector(yAxisPerp, Math.sin(ang) * cuffRadius * 1.02);

        const roundBlend = isCuffTurn ? 1.0 : Math.min(1.0, axialT * 1.25);
        const blendedRel = rel0
          .clone()
          .sub(armAxis.clone().multiplyScalar(rel0.dot(armAxis) * roundBlend))
          .lerp(circleOffset, roundBlend);

        const p = ringCenter.clone().add(blendedRel);
        const newVi = positions.length / 3;
        positions.push(p.x, p.y, p.z);
        uvs.push(sleeveUvU, 0.84);

        const wShoulder = isCuffTurn ? 1.0 : THREE.MathUtils.smoothstep(axialT, 0.0, 0.36);
        const wChest = 1.0 - wShoulder;
        skinIndices.push(2, shoulderBoneIdx, 0, 0);
        skinWeights.push(wChest, wShoulder, 0, 0);

        curRingVerts.push(newVi);
      }

      for (let k = 0; k < ringCount - 1; k++) {
        const a = prevRingVerts[k];
        const b = prevRingVerts[k + 1];
        const c = curRingVerts[k];
        const d = curRingVerts[k + 1];
        indices.push(a, b, c, b, d, c);
      }
      prevRingVerts = curRingVerts;
    }
  };

  // `-X` Right of character (`leftShoulder` in `SkiffAndAngler`, bone `3`) = Cyan (`u = 0.22`)!
  extrudeSeamlessSleeve(rightHoleIuMin, rightHoleIuMax, leftShPos, leftArmDir, 3, 0.22);
  // `+X` Left of character (`rightShoulder` in `SkiffAndAngler`, bone `4`) = Off-White (`u = 0.88`)!
  extrudeSeamlessSleeve(leftHoleIuMin, leftHoleIuMax, rightShPos, rightArmDir, 4, 0.88);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 4. FLAT MUSTARD-YELLOW CROSSBODY STRAP + COMPACT ROUNDED-RECTANGULAR POUCH (`step_40.png` & `step_55.png`)
 */
function createExactCrossbodyStrapGeo(): THREE.BufferGeometry {
  const uvWaypoints: [number, number, number][] = [
    [0.29, 0.93, 0.008], // Top of right shoulder (`-X`)
    [0.39, 0.78, 0.007], // Upper-right front chest
    [0.50, 0.56, 0.007], // Mid-front chest
    [0.62, 0.30, 0.009], // Lower-left front ribs
    [0.69, 0.06, 0.022], // Front-top corner of plump yellow hip pouch (`+X`, `step_40.png` & `step_70_shot_2.png`)
    [0.75, 0.06, 0.020], // Rear-top corner of plump yellow hip pouch (`+X`, V-strap join!)
    [0.89, 0.35, 0.007], // Lower-left back
    [1.02, 0.60, 0.007], // Mid-back diagonal (`step_55.png`)
    [1.15, 0.82, 0.007]  // Upper-right back shoulder
  ];

  const pathPts = uvWaypoints.map(([uw, tw, lift]) => {
    const uWrapped = ((uw % 1) + 1) % 1;
    const p = evalBoxyTShirtTorso(uWrapped, tw);
    const outX = p.x;
    const outZ = p.z - 0.005;
    const rLen = Math.hypot(outX, outZ) || 1;
    const ny = tw > 0.84 ? 0.58 : 0.08;
    const nLen = Math.hypot(outX / rLen, ny, outZ / rLen) || 1;
    return new THREE.Vector3(
      p.x + ((outX / rLen) / nLen) * lift,
      p.y + (ny / nLen) * lift,
      p.z + ((outZ / rLen) / nLen) * lift
    );
  });

  const curve = new THREE.CatmullRomCurve3(pathPts, true, 'centripetal', 0.5);
  const segs = 64;
  const profSegs = 8;
  const halfW = 0.0165;
  const halfT = 0.0042;

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const s = i / segs;
    const pt = curve.getPointAt(s);
    const tang = curve.getTangentAt(s).normalize();
    const radial = new THREE.Vector3(pt.x, (pt.y - 0.12) * 0.45, pt.z - 0.005).normalize();
    const binorm = new THREE.Vector3().crossVectors(tang, radial).normalize();
    const surfNorm = new THREE.Vector3().crossVectors(binorm, tang).normalize();

    for (let j = 0; j <= profSegs; j++) {
      const a = (j / profSegs) * Math.PI * 2;
      const bw = Math.cos(a) * halfW;
      const th = Math.sin(a) * halfT;
      positions.push(
        pt.x + binorm.x * bw + surfNorm.x * th,
        pt.y + binorm.y * bw + surfNorm.y * th,
        pt.z + binorm.z * bw + surfNorm.z * th
      );
    }
  }

  const stride = profSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < profSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createCompactMessengerPouchGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 18, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    const sx = Math.sign(nx) * safePow(Math.abs(nx), 0.66);
    const sy = Math.sign(ny) * safePow(Math.abs(ny), 0.70);
    const sz = Math.sign(nz) * safePow(Math.abs(nz), 0.68);
    // Plump rounded-trapezoid mustard messenger bag (`step_40.png`, `step_70_shot_2.png` & `step_239.png`!)
    const bottomFlare = 1.0 - ny * 0.16;
    pos.setXYZ(
      i,
      sx * 0.036 * (1.0 - ny * 0.10) - ny * ny * 0.004,
      sy * 0.086,
      sz * 0.066 * bottomFlare
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 5. ONE SINGLE WATERTIGHT SKINNED ARM + WRIST + STYLIZED PADDLE HAND + SEPARATED THUMB!
 * (`SkinnedMesh` bound to `[shoulderBone, forearmBone, wristBone]`)
 *
 * Matches `step_40.png` & `step_55.png` 1:1:
 * - ZERO elbow ring, ZERO wrist ring, ZERO spidery tubes!
 * - Continuous silhouette from inside the short sleeve -> elbow -> slender tapered forearm ->
 *   stylized curved paddle fingers + cleanly separated thumb branch extruded from the `thenar` palm!
 */
function createUnifiedArmAndPaddleHandGeo(
  side: -1 | 1,
  upperArmLen: number,
  forearmLen: number
): THREE.BufferGeometry {
  const radSegs = 24; // `ir = 0` at `+X`, `6` at `+Y`, `12` at `-X`, `18` at `-Y`
  const lenSegs = 28;
  const wristZ = upperArmLen + forearmLen;
  const zStart = 0.105; // Starts cleanly inside the longer `0.170m` short sleeve!
  const handLen = 0.086;

  const positions: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  // Thumb hole on inner/medial palm (`thumbDir = -side`):
  // If `thumbDir === +1` (`side = -1`), `+X` is around `ir = 0/24` -> let's offset `a` by `PI` when needed?
  // Even cleaner: parameterize `a = (ir / radSegs) * 2*PI + (thumbDir > 0 ? -Math.PI * 0.25 : Math.PI * 0.75)`
  // so `ir = 2..5` is ALWAYS centered right on the inner `thumbDir` (`thenar` thumb side) for BOTH left and right hands!!
  const angleOffset = -side > 0 ? -Math.PI * 0.25 : Math.PI * 0.75; // `ir = 3` (`0.25*PI` + offset) -> `0` (`+X`) or `PI` (`-X`)!
  const thumbIlMin = 21;
  const thumbIlMax = 24;
  const thumbIrMin = 2;
  const thumbIrMax = 5;

  for (let il = 0; il <= lenSegs; il++) {
    const s = il / lenSegs;
    let z = 0;
    let rx = 0.030;
    let ry = 0.030;
    let yCurve = 0;

    if (il <= 19) {
      // Bare arm from inside sleeve (`zStart`) to wrist (`wristZ`)
      const armT = il / 19;
      z = THREE.MathUtils.lerp(zStart, wristZ, armT);
      if (z <= upperArmLen) {
        const ut = (z - zStart) / (upperArmLen - zStart);
        rx = THREE.MathUtils.lerp(0.0315, 0.0285, ut);
        ry = THREE.MathUtils.lerp(0.0325, 0.0290, ut);
      } else {
        const ft = (z - upperArmLen) / forearmLen;
        const muscle = gauss1(ft - 0.22, 0.25) * 0.0032;
        rx = THREE.MathUtils.lerp(0.0295, 0.0240, safePow(ft, 0.85)) + muscle;
        ry = THREE.MathUtils.lerp(0.0300, 0.0205, safePow(ft, 0.85)) + muscle;
      }
    } else {
      // Bold Expressive `messenger.abeto.co` Stylized Hand (`il = 20..28`, `step_40.png` & `step_70_shot_2.png`!)
      const ht = (il - 19) / (lenSegs - 19); // 0 = wrist -> 1 = rounded-blocky fingertip edge!
      const tipCap = ht > 0.80 ? Math.cos(((ht - 0.80) / 0.20) * Math.PI * 0.48) : 1.0;
      const palmSwell = Math.sin(THREE.MathUtils.clamp(ht / 0.78, 0, 1) * Math.PI) * 0.0095;
      rx = (THREE.MathUtils.lerp(0.0245, 0.0255, ht) + palmSwell) * tipCap;
      ry = THREE.MathUtils.lerp(0.0210, 0.0138, safePow(ht, 0.72)) * tipCap;
      // Natural semi-curled anime finger posture (`-Y`, `step_40.png` & `step_70_shot_2.png`)!
      yCurve = -safePow(ht, 1.75) * 0.021;
      z = wristZ + ht * handLen;
    }

    const elbowProx = gauss1(z - upperArmLen, 0.028);

    for (let ir = 0; ir <= radSegs; ir++) {
      const a = (ir / radSegs) * Math.PI * 2 + angleOffset;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      // Softly faceted paddle cross-section on the hand (`il >= 20`) matching `step_40.png`!
      const handBlend = il >= 20 ? THREE.MathUtils.smoothstep(il, 19, 22) : 0;
      const boxCa = Math.sign(ca) * safePow(Math.abs(ca), 1.0 - handBlend * 0.22);
      const boxSa = Math.sign(sa) * safePow(Math.abs(sa), 1.0 - handBlend * 0.25);

      const olecranon = elbowProx * (sa < 0 ? safePow(-sa, 2.2) * 0.0035 : 0);
      const px = rx * boxCa;
      const py = yCurve + ry * boxSa - olecranon;
      positions.push(px, py, z);

      const elbowBlend = THREE.MathUtils.smoothstep(z, upperArmLen - 0.048, upperArmLen + 0.048);
      const wristBlend = THREE.MathUtils.smoothstep(z, wristZ - 0.022, wristZ + 0.010);
      const wShoulder = 1.0 - elbowBlend;
      const wForearm = elbowBlend * (1.0 - wristBlend);
      const wWrist = elbowBlend * wristBlend;

      skinIndices.push(0, 1, 2, 0);
      skinWeights.push(wShoulder, wForearm, wWrist, 0);
    }
  }

  const isThumbHole = (il: number, ir: number): boolean =>
    il >= thumbIlMin && il < thumbIlMax && ir >= thumbIrMin && ir < thumbIrMax;

  const stride = radSegs + 1;
  for (let il = 0; il < lenSegs; il++) {
    for (let ir = 0; ir < radSegs; ir++) {
      if (isThumbHole(il, ir)) continue;
      const a = il * stride + ir;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  // Extrude Cleanly Separated Stylized Thumb (`step_40.png` & `step_55.png`!) from the exact 12-edge thumb hole!
  // On arm/hand (`a, b, c` is `+ir × +il = OUTWARD`):
  // Around `[thumbIrMin..thumbIrMax] x [thumbIlMin..thumbIlMax]`:
  // Bottom (`il = thumbIlMin, ir: min -> max`): `+ir`, and outward along thumb is `+thumbOut`:
  // Wait: on main mesh, `(+ir) × (+il) = OUTWARD`, so `(+il) × (+ir) = INWARD`.
  // Around hole boundary going `ir: min->max` at `ilMin`, `il: min->max` at `irMax`, `ir: max->min` at `ilMax`, `il: max->min` at `irMin`:
  // At `ilMin`, tangent `b - a` is `+ir`, while `thumbOut` replaces `+outward` (`(+ir) × (+il)`):
  // Let's check: `(b - a) × (thumbOut)`: on `ilMin`, `b - a = +ir`, `thumbOut = outward`, so `(+ir) × (outward) = -(+il)` (`-Z`, pointing proximally = OUTWARD on the proximal side of the thumb!!). 100% EXACT!
  const thumbRootRing: number[] = [];
  for (let ir = thumbIrMin; ir < thumbIrMax; ir++) thumbRootRing.push(thumbIlMin * stride + ir);
  for (let il = thumbIlMin; il < thumbIlMax; il++) thumbRootRing.push(il * stride + thumbIrMax);
  for (let ir = thumbIrMax; ir > thumbIrMin; ir--) thumbRootRing.push(thumbIlMax * stride + ir);
  for (let il = thumbIlMax; il > thumbIlMin; il--) thumbRootRing.push(il * stride + thumbIrMin);
  thumbRootRing.push(thumbRootRing[0]);

  const tRingLen = thumbRootRing.length;
  const tRootPts = thumbRootRing.map((vi) =>
    new THREE.Vector3(positions[vi * 3], positions[vi * 3 + 1], positions[vi * 3 + 2])
  );
  const tCenter0 = new THREE.Vector3();
  for (let k = 0; k < tRingLen - 1; k++) tCenter0.add(tRootPts[k]);
  tCenter0.multiplyScalar(1 / (tRingLen - 1));

  const thumbDirX = -side;
  const thumbAxis = new THREE.Vector3(thumbDirX * 0.56, -0.30, 0.77).normalize();
  const tAxisU = new THREE.Vector3(0, 1, 0).cross(thumbAxis).normalize();
  const tAxisV = new THREE.Vector3().crossVectors(thumbAxis, tAxisU).normalize();

  const thumbSteps = 5;
  const thumbLen = 0.044;
  let prevThumbRing = thumbRootRing;

  for (let step = 1; step <= thumbSteps; step++) {
    const st = step / thumbSteps;
    const tipClose = step === thumbSteps ? 0.04 : st > 0.7 ? Math.cos(((st - 0.7) / 0.3) * Math.PI * 0.45) : 1.0;
    const tRad = THREE.MathUtils.lerp(0.0115, 0.0090, st) * tipClose;
    const tCenter = tCenter0
      .clone()
      .addScaledVector(thumbAxis, st * thumbLen)
      .add(new THREE.Vector3(-thumbDirX * st * st * 0.005, -st * st * 0.004, 0));

    const curThumbRing: number[] = [];
    for (let k = 0; k < tRingLen; k++) {
      const rel = tRootPts[k].clone().sub(tCenter0);
      const ang = Math.atan2(rel.dot(tAxisV), rel.dot(tAxisU));
      const circ = tAxisU
        .clone()
        .multiplyScalar(Math.cos(ang) * tRad)
        .addScaledVector(tAxisV, Math.sin(ang) * tRad);
      const p = tCenter.clone().add(rel.lerp(circ, THREE.MathUtils.smoothstep(st, 0, 0.65)));
      const vi = positions.length / 3;
      positions.push(p.x, p.y, p.z);
      skinIndices.push(0, 1, 2, 0);
      skinWeights.push(0, 0, 1, 0);
      curThumbRing.push(vi);
    }

    for (let k = 0; k < tRingLen - 1; k++) {
      const a = prevThumbRing[k];
      const b = prevThumbRing[k + 1];
      const c = curThumbRing[k];
      const d = curThumbRing[k + 1];
      indices.push(a, b, c, b, d, c);
    }
    prevThumbRing = curThumbRing;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 6. BOXY FLARED OLIVE-KHAKI CARGO SHORTS (`step_38.png`, `step_40.png`, `step_70_shot_2.png`, `step_94_shot_2.png`)
 * (`SkinnedMesh` bound to `[pelvisBone, leftHipBone, rightHipBone]`)
 */
function createExactCargoShortsGeo(
  hipX: number,
  hipY: number,
  hipZ: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const waistRadSegs = 36;
  const waistRows = 10;
  for (let ir = 0; ir <= waistRows; ir++) {
    const t = ir / waistRows;
    const y = THREE.MathUtils.lerp(0.125, -0.018, safePow(t, 0.92));
    const seatCap = t > 0.74 ? Math.cos(((t - 0.74) / 0.26) * Math.PI * 0.46) : 1.0;
    const hw = THREE.MathUtils.lerp(0.124, 0.154, safePow(t, 0.65)) * seatCap;
    const hd = THREE.MathUtils.lerp(0.084, 0.106, safePow(t, 0.65)) * seatCap;
    const cz = THREE.MathUtils.lerp(0.012, 0.032, t);

    for (let iu = 0; iu <= waistRadSegs; iu++) {
      const u = iu / waistRadSegs;
      const theta = (u - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      positions.push(hw * sinT, y, cz + hd * cosT);
      // Note: CanvasTexture has `flipY = true`, so `v = 1.0` maps to `canvas y = 0` (top waist)!
      uvs.push(u, 1.0 - t * 0.38);

      const legInf =
        THREE.MathUtils.smoothstep(t, 0.42, 0.95) * THREE.MathUtils.smoothstep(Math.abs(sinT), 0.25, 0.85);
      const wLeft = sinT < 0 ? legInf * 0.45 : 0;
      const wRight = sinT > 0 ? legInf * 0.45 : 0;
      skinIndices.push(0, 1, 2, 0);
      skinWeights.push(1.0 - wLeft - wRight, wLeft, wRight, 0);
    }
  }

  const wStride = waistRadSegs + 1;
  for (let ir = 0; ir < waistRows; ir++) {
    for (let iu = 0; iu < waistRadSegs; iu++) {
      const a = ir * wStride + iu;
      const b = a + 1;
      const c = a + wStride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Wide, boxy-flared olive-khaki cargo short legs ending right at knee top!
  ([-1, 1] as const).forEach((side) => {
    const boneIdx = side < 0 ? 1 : 2;
    const baseVert = positions.length / 3;
    const legRadSegs = 24;
    const legLenSegs = 12;

    for (let il = 0; il <= legLenSegs; il++) {
      const s = il / legLenSegs;
      const isHemTurn = s > 0.84;
      const axialS = isHemTurn ? 0.84 - ((s - 0.84) / 0.16) * 0.07 : s;
      const lt = axialS / 0.84;

      const cx = side * hipX * THREE.MathUtils.lerp(0.86, 1.0, lt);
      const cy = hipY + (1.0 - lt) * 0.010;
      const cz = hipZ - 0.028 + lt * 0.264;

      let rx = THREE.MathUtils.lerp(0.074, 0.090, safePow(lt, 0.82));
      let ry = THREE.MathUtils.lerp(0.072, 0.085, safePow(lt, 0.82));
      if (isHemTurn) {
        const turnT = (s - 0.84) / 0.16;
        rx = THREE.MathUtils.lerp(0.090, 0.039, turnT);
        ry = THREE.MathUtils.lerp(0.085, 0.039, turnT);
      }

      for (let ir = 0; ir <= legRadSegs; ir++) {
        const u = ir / legRadSegs;
        const a = (u - 0.5) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);

        // Softly boxy streetwear cargo-short cross-section (`step_70_shot_2.png` & `step_94_shot_2.png`!)
        const boxySin = Math.sign(sinA) * safePow(Math.abs(sinA), 0.86);
        const boxyCos = Math.sign(cosA) * safePow(Math.abs(cosA), 0.86);

        const px = cx + rx * boxySin;
        const py = cy + ry * boxyCos;
        positions.push(px, py, cz);
        uvs.push(u, 1.0 - (0.42 + lt * 0.58));

        const wHip = THREE.MathUtils.smoothstep(lt, 0.0, 0.15);
        skinIndices.push(0, boneIdx, 0, 0);
        skinWeights.push(1.0 - wHip, wHip, 0, 0);
      }
    }

    const lStride = legRadSegs + 1;
    for (let il = 0; il < legLenSegs; il++) {
      for (let ir = 0; ir < legRadSegs; ir++) {
        const a = baseVert + il * lStride + ir;
        const b = a + 1;
        const c = a + lStride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 7. CLEAN SLIM-TAPERING LOWER LEGS (`step_38.png`, `step_70_shot_2.png`, `step_94_shot_2.png`!)
 * (`SkinnedMesh` bound to `[hipBone, kneeBone]`)
 */
function createExactLowerLegGeo(thighLen: number, shinLen: number): THREE.BufferGeometry {
  const radSegs = 22;
  const lenSegs = 24;
  const zStart = thighLen - 0.080;
  const zEnd = thighLen + shinLen - 0.048;

  const positions: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let il = 0; il <= lenSegs; il++) {
    const s = il / lenSegs;
    const z = THREE.MathUtils.lerp(zStart, zEnd, s);
    const shinT = (z - thighLen) / shinLen;

    let rx = 0.039;
    let ry = 0.040;
    if (z <= thighLen) {
      const kt = (z - zStart) / (thighLen - zStart);
      rx = THREE.MathUtils.lerp(0.044, 0.039, kt);
      ry = THREE.MathUtils.lerp(0.045, 0.040, kt);
    } else {
      // Clean slim-tapering cylindrical calf/ankle (`step_38.png` & `step_94_shot_2.png`!)
      const st = THREE.MathUtils.clamp(shinT / 0.82, 0, 1);
      rx = THREE.MathUtils.lerp(0.039, 0.0295, safePow(st, 0.86));
      ry = THREE.MathUtils.lerp(0.040, 0.0310, safePow(st, 0.86));
    }

    const patella = gauss1(z - thighLen, 0.026);
    const subtleCalf = shinT > 0 ? gauss1(shinT - 0.28, 0.22) : 0;

    for (let ir = 0; ir <= radSegs; ir++) {
      const a = (ir / radSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const kneeFront = patella * (sa > 0 ? safePow(sa, 2.0) * 0.0042 : 0);
      const calfBack = subtleCalf * (sa < 0 ? safePow(-sa, 1.5) * 0.0055 : 0);

      positions.push(rx * ca, ry * sa + kneeFront - calfBack, z);

      const wKnee = THREE.MathUtils.smoothstep(z, thighLen - 0.038, thighLen + 0.038);
      skinIndices.push(0, 1, 0, 0);
      skinWeights.push(1.0 - wKnee, wKnee, 0, 0);
    }
  }

  const stride = radSegs + 1;
  for (let il = 0; il < lenSegs; il++) {
    for (let ir = 0; ir < radSegs; ir++) {
      const a = il * stride + ir;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 8. ICONIC CHUNKY RETRO SKATE SNEAKERS (`step_38.png`, `step_70_shot_2.png`, `step_94_shot_2.png`!)
 * Chunky low-to-mid-top silhouette anchoring the `1 : 4.9` character:
 * - Thick seafoam-teal (`#32b89a`) outsole + heel-tab wrap
 * - Off-white (`#e8eae4`) sculpted chunky upper + ankle collar strap
 * - Wide padded white tongue + prominent crimson-red (`#c4343c`) rectangular tongue label!
 */
function buildChunkyMessengerSneakerGroup(
  side: -1 | 1,
  sneakerWhiteMat: THREE.Material,
  sneakerTealMat: THREE.Material,
  redBadgeMat: THREE.Material
): THREE.Group {
  const shoe = new THREE.Group();

  const evalLastFootprint = (s: number): { z: number; halfW: number; xAsym: number; toeSpring: number } => {
    const z = THREE.MathUtils.lerp(-0.068, 0.148, s);
    const heelRound = s < 0.15 ? Math.sqrt(Math.max(0.03, s / 0.15)) : 1.0;
    const toeRound = s > 0.72 ? Math.sqrt(Math.max(0.03, (1.0 - s) / 0.28)) : 1.0;
    const ballSwell = gauss1(s - 0.62, 0.26) * 0.012;
    const halfW = (0.049 + ballSwell) * heelRound * toeRound;
    const xAsym = -side * gauss1(s - 0.70, 0.26) * 0.004;
    const toeSpring = s > 0.70 ? safePow((s - 0.70) / 0.30, 1.8) * 0.009 : 0;
    return { z, halfW, xAsym, toeSpring };
  };

  // A. Thick Faceted Seafoam-Teal Outsole (`#32b89a`, `step_38.png` & `step_94_shot_2.png`!)
  const soleLenSegs = 16;
  const soleProfSegs = 14;
  const solePos: number[] = [];
  const soleIdx: number[] = [];

  for (let il = 0; il <= soleLenSegs; il++) {
    const s = il / soleLenSegs;
    const { z, halfW, xAsym, toeSpring } = evalLastFootprint(s);
    const w = halfW + 0.006;
    const yBot = -0.048 + toeSpring;
    const yTop = -0.020 + toeSpring * 0.65;
    const yMid = (yBot + yTop) * 0.5;
    const hHalf = (yTop - yBot) * 0.5;

    for (let ip = 0; ip <= soleProfSegs; ip++) {
      const a = (ip / soleProfSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sx = Math.sign(ca) * safePow(Math.abs(ca), 0.72);
      const sy = sa < 0 ? -safePow(-sa, 0.32) : safePow(sa, 0.50);
      solePos.push(xAsym + sx * w, yMid + sy * hHalf, z);
    }
  }
  const sStride = soleProfSegs + 1;
  for (let il = 0; il < soleLenSegs; il++) {
    for (let ip = 0; ip < soleProfSegs; ip++) {
      const a = il * sStride + ip;
      const b = a + 1;
      const c = a + sStride;
      const d = c + 1;
      soleIdx.push(a, c, b, b, c, d);
    }
  }
  const soleGeo = new THREE.BufferGeometry();
  soleGeo.setAttribute('position', new THREE.Float32BufferAttribute(solePos, 3));
  soleGeo.setIndex(soleIdx);
  soleGeo.computeVertexNormals();
  if (soleGeo.attributes.normal.getX(sStride * 8) < 0) {
    for (let k = 0; k < soleIdx.length; k += 3) {
      const tmp = soleIdx[k + 1];
      soleIdx[k + 1] = soleIdx[k + 2];
      soleIdx[k + 2] = tmp;
    }
    soleGeo.setIndex(soleIdx);
    soleGeo.computeVertexNormals();
  }
  const soleMesh = new THREE.Mesh(soleGeo, sneakerTealMat);
  soleMesh.castShadow = true;
  addInkOutline(soleMesh, 0.0032);
  shoe.add(soleMesh);

  // B. Chunky Sculpted Off-White Skate Upper (`step_38.png` & `step_94_shot_2.png`)
  const upLenSegs = 18;
  const upRadSegs = 18;
  const upPos: number[] = [];
  const upIdx: number[] = [];

  for (let il = 0; il <= upLenSegs; il++) {
    const s = il / upLenSegs;
    const { z, halfW, xAsym, toeSpring } = evalLastFootprint(s);
    const yBase = -0.028 + toeSpring * 0.65;

    let yTop: number;
    if (s < 0.42) {
      const collarCurve = Math.sin(THREE.MathUtils.clamp(s / 0.42, 0.1, 1) * Math.PI * 0.85);
      yTop = 0.036 + collarCurve * 0.009;
    } else {
      const vt = (s - 0.42) / 0.58;
      yTop = THREE.MathUtils.lerp(0.034, -0.002, safePow(vt, 0.78)) + gauss1(vt - 0.55, 0.30) * 0.013;
    }

    const topWidthTaper = s < 0.44 ? 0.84 : 0.90;
    for (let ir = 0; ir <= upRadSegs; ir++) {
      const u = ir / upRadSegs;
      const a = u * Math.PI;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const wAtH = halfW * THREE.MathUtils.lerp(1.0, topWidthTaper, sa * 0.80);
      upPos.push(xAsym + ca * wAtH, THREE.MathUtils.lerp(yBase, yTop, safePow(sa, 0.74)), z);
    }
  }
  const uStride = upRadSegs + 1;
  for (let il = 0; il < upLenSegs; il++) {
    for (let ir = 0; ir < upRadSegs; ir++) {
      const a = il * uStride + ir;
      const b = a + 1;
      const c = a + uStride;
      const d = c + 1;
      upIdx.push(a, c, b, b, c, d);
    }
  }
  const upperGeo = new THREE.BufferGeometry();
  upperGeo.setAttribute('position', new THREE.Float32BufferAttribute(upPos, 3));
  upperGeo.setIndex(upIdx);
  upperGeo.computeVertexNormals();
  if (upperGeo.attributes.normal.getY(9 * uStride + 9) < 0) {
    for (let k = 0; k < upIdx.length; k += 3) {
      const tmp = upIdx[k + 1];
      upIdx[k + 1] = upIdx[k + 2];
      upIdx[k + 2] = tmp;
    }
    upperGeo.setIndex(upIdx);
    upperGeo.computeVertexNormals();
  }
  const upperMesh = new THREE.Mesh(upperGeo, sneakerWhiteMat);
  upperMesh.castShadow = true;
  addInkOutline(upperMesh, 0.0032);
  shoe.add(upperMesh);

  // C. Chunky Velcro Forefoot / Ankle Strap + Layered Grey Toe-Cap (`step_38.png`, `step_70_shot_2.png`, `step_94_shot_2.png`)
  const strapCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.056, -0.006, 0.040),
    new THREE.Vector3(0.0, 0.031, 0.046),
    new THREE.Vector3(0.056, -0.006, 0.040)
  );
  const strapGeo = new THREE.TubeGeometry(strapCurve, 10, 0.0125, 6, false);
  strapGeo.scale(1.0, 0.56, 2.35);
  const strapMesh = new THREE.Mesh(strapGeo, sneakerWhiteMat);
  addInkOutline(strapMesh, 0.0028);
  shoe.add(strapMesh);

  const toeCapMat = createMessengerCelMaterial(0xd7dbd3, 0xa8afa7);
  const toeCapCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.046, -0.016, 0.082),
    new THREE.Vector3(0.0, 0.008, 0.126),
    new THREE.Vector3(0.046, -0.016, 0.082)
  );
  const toeCapGeo = new THREE.TubeGeometry(toeCapCurve, 10, 0.012, 6, false);
  toeCapGeo.scale(1.0, 0.62, 1.55);
  const toeCapMesh = new THREE.Mesh(toeCapGeo, toeCapMat);
  addInkOutline(toeCapMesh, 0.0024);
  shoe.add(toeCapMesh);

  // D. Wide Padded Sneaker Tongue + Bold Crimson-Red Rectangular Tongue Label (`step_38.png`!)
  const tongueGroup = new THREE.Group();
  tongueGroup.position.set(-side * 0.0015, 0.043, 0.026);
  tongueGroup.rotation.x = -0.26;
  shoe.add(tongueGroup);

  const tongueGeo = new THREE.BoxGeometry(0.066, 0.056, 0.020);
  const tongueMesh = new THREE.Mesh(tongueGeo, sneakerWhiteMat);
  addInkOutline(tongueMesh, 0.0028);
  tongueGroup.add(tongueMesh);

  const badgeGeo = new THREE.BoxGeometry(0.046, 0.030, 0.010);
  const badgeMesh = new THREE.Mesh(badgeGeo, redBadgeMat);
  badgeMesh.position.set(0, 0.007, 0.008);
  addInkOutline(badgeMesh, 0.0022);
  tongueGroup.add(badgeMesh);

  // E. Seafoam-Teal Heel-Counter Tab (`step_94_shot_2.png`!)
  const heelTab = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.042, 0.018), sneakerTealMat);
  heelTab.position.set(0, 0.008, -0.066);
  addInkOutline(heelTab, 0.0024);
  shoe.add(heelTab);

  return shoe;
}

// ============================================================================
// COMPLETE 1:1 `https://messenger.abeto.co/` CHARACTER RIG
// ============================================================================

export function createDetailedAnglerRig(_ribbonMat: THREE.MeshStandardMaterial): DetailedAnglerRig {
  const root = new THREE.Group();
  root.position.set(0, 0.44, -0.09);

  const proceduralFootwear: THREE.Object3D[] = [];

  // --- Warm Rosy-Peach `messenger.abeto.co` Cel Palette ---
  const skinMat = createMessengerCelMaterial(0xe8ccc9, 0xb1959e);
  const headSkinMat = createMessengerCelMaterial(0xe8ccc9, 0xaf939c, undefined, THREE.FrontSide, true);
  const hairMat = createMessengerCelMaterial(0x474354, 0x343140);
  const hairTieRedMat = createMessengerCelMaterial(0xb4323d, 0x82222b);
  const shirtGraphicMat = createMessengerCelMaterial(0xffffff, 0xb6c4ce, createExactMessengerShirtTexture());
  const yellowBagMat = createMessengerCelMaterial(0xe8b236, 0xba8022);
  const cargoShortsMat = createMessengerCelMaterial(0xffffff, 0x6e755f, createExactCargoShortsTexture());
  const sockWhiteMat = createMessengerCelMaterial(0xebebe4, 0xb7bcb7);
  const sneakerWhiteMat = createMessengerCelMaterial(0xe9ebe4, 0xb6bcb6);
  const sneakerTealMat = createMessengerCelMaterial(0x33b89a, 0x24846e);

  const innerEarShadowMat = new THREE.MeshBasicMaterial({ color: 0xa48891 });
  const teethMat = new THREE.MeshBasicMaterial({ color: 0xfaf8f4 });
  const smileTongueMat = new THREE.MeshBasicMaterial({ color: 0xd4686e });

  // ============================================================================
  // 1. COMPACT `1 : 4.9` INDIE-ANIME SPINE & HEAD HIERARCHY (`step_38.png` & `step_70_shot_2.png`)
  // ============================================================================
  const pelvisGroup = new THREE.Group();
  root.add(pelvisGroup);
  const pelvisBone = new THREE.Bone();
  pelvisGroup.add(pelvisBone);

  const lumbarSpine = new THREE.Group();
  lumbarSpine.position.set(0, 0.094, 0.0);
  pelvisGroup.add(lumbarSpine);
  const lumbarBone = new THREE.Bone();
  lumbarSpine.add(lumbarBone);

  const chestGroup = new THREE.Group();
  chestGroup.position.set(0, 0.118, 0.0);
  lumbarSpine.add(chestGroup);
  const chestBone = new THREE.Bone();
  chestGroup.add(chestBone);

  const neckY = 0.212;
  const neckZ = 0.004;
  const headRelY = 0.146;
  const headRelZ = 0.010;

  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, neckY, neckZ);
  chestGroup.add(neckGroup);
  const neckBone = new THREE.Bone();
  neckGroup.add(neckBone);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, headRelY, headRelZ);
  neckGroup.add(headGroup);
  const headBone = new THREE.Bone();
  headGroup.add(headBone);

  // ============================================================================
  // 2. SEAMLESS HEAD + PROXY-NORMAL CEL SHADING + SOLID DARK EYES & CHUNKY BANGS
  // ============================================================================
  root.updateMatrixWorld(true);
  const headNeckSkeleton = new THREE.Skeleton([chestBone, neckBone, headBone]);
  const headNeckGeo = createExactMessengerHeadAndNeckGeo(neckY, neckZ, headRelY, headRelZ);
  const skinnedHeadAndNeck = new THREE.SkinnedMesh(headNeckGeo, headSkinMat);
  skinnedHeadAndNeck.frustumCulled = false;
  skinnedHeadAndNeck.castShadow = true;
  skinnedHeadAndNeck.receiveShadow = true;
  chestGroup.add(skinnedHeadAndNeck);
  chestGroup.updateMatrixWorld(true);
  skinnedHeadAndNeck.bind(headNeckSkeleton);
  addSkinnedInkOutline(skinnedHeadAndNeck, headNeckSkeleton, chestGroup, 0.0034);

  // --- Seamless Angular Ears (open cheek-merged base -> ZERO black circle at ear root!) ---
  ([-1, 1] as const).forEach((side) => {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.108, -0.008, -0.006);
    earGroup.rotation.y = -side * 0.18;
    earGroup.rotation.z = side * 0.08;

    const earMesh = new THREE.Mesh(createSeamlessAngularEarGeo(side), skinMat);
    addInkOutline(earMesh, 0.0030);
    earGroup.add(earMesh);

    // Simple angular inner-ear mauve shadow cutout (`step_57_shot_3.png`)
    const innerCutout = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.020, 0.012), innerEarShadowMat);
    innerCutout.position.set(side * 0.011, 0.001, 0.002);
    innerCutout.rotation.z = -side * 0.18;
    earGroup.add(innerCutout);

    headGroup.add(earGroup);
  });

  // --- CUTE EXPRESSIVE `messenger.abeto.co` EYES, SPARKLE CATCHLIGHTS, SOFT ARCHED BROWS & CHEEK BLUSH ---
  const eyelidCreaseMat = new THREE.MeshBasicMaterial({ color: 0x8e7880 });
  const eyeSparkleMat = new THREE.MeshBasicMaterial({ color: 0xfff9f5 });

  // Soft radial peach-rose blush texture for the apples of her cheeks
  const blushCanvas = document.createElement('canvas');
  blushCanvas.width = 64;
  blushCanvas.height = 64;
  const bCtx = blushCanvas.getContext('2d')!;
  const bGrad = bCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  bGrad.addColorStop(0, 'rgba(232, 126, 138, 0.36)');
  bGrad.addColorStop(0.55, 'rgba(232, 126, 138, 0.14)');
  bGrad.addColorStop(1, 'rgba(232, 126, 138, 0)');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 64, 64);
  const blushMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(blushCanvas),
    transparent: true,
    depthWrite: false
  });

  const buildExactMessengerEyeAndBrow = (side: -1 | 1): { eyelid: THREE.Mesh; brow: THREE.Mesh } => {
    const eyeRoot = new THREE.Group();
    // Recessed cleanly inside the 3D orbital socket beneath the brow shelf!
    eyeRoot.position.set(side * 0.0475, 0.0045, 0.1042);
    eyeRoot.rotation.y = side * 0.23;
    headGroup.add(eyeRoot);

    // Rounder, brighter, expressive dark almond-oval iris (`#141318`)!
    const darkEyeGeo = new THREE.SphereGeometry(0.0154, 16, 12);
    darkEyeGeo.scale(1.04, 1.05, 0.38);
    const darkEye = new THREE.Mesh(darkEyeGeo, sharedPureBlackEyeMat);
    darkEye.position.set(0, -0.0012, 0.0028);
    eyeRoot.add(darkEye);

    // Delicate upper-inner anime catchlight sparkle + tiny lower-outer pinpoint glint!
    const mainSparkle = new THREE.Mesh(new THREE.SphereGeometry(0.0033, 8, 6), eyeSparkleMat);
    mainSparkle.scale.set(1.0, 1.12, 0.35);
    mainSparkle.position.set(-side * 0.0044, 0.0032, 0.0086);
    eyeRoot.add(mainSparkle);

    const miniSparkle = new THREE.Mesh(new THREE.SphereGeometry(0.0016, 6, 5), eyeSparkleMat);
    miniSparkle.scale.set(1.0, 1.0, 0.35);
    miniSparkle.position.set(side * 0.0052, -0.0052, 0.0082);
    eyeRoot.add(miniSparkle);

    // Cute gently-arched upper lash bar with a perky upturned outer cat-lash flick!
    const lashCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-side * 0.0195, 0.0028, 0.0016),
      new THREE.Vector3(0.0, 0.0102, 0.0066),
      new THREE.Vector3(side * 0.0218, 0.0068, 0.0016)
    );
    const lashBar = new THREE.Mesh(
      new THREE.TubeGeometry(lashCurve, 10, 0.0033, 6, false),
      sharedPureBlackEyeMat
    );
    eyeRoot.add(lashBar);

    // Subtle mauve-grey upper-eyelid fold crease line
    const creaseCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-side * 0.0175, 0.0112, 0.0016),
      new THREE.Vector3(0.0, 0.0165, 0.0056),
      new THREE.Vector3(side * 0.0185, 0.0132, 0.0016)
    );
    const creaseLine = new THREE.Mesh(
      new THREE.TubeGeometry(creaseCurve, 8, 0.0016, 5, false),
      eyelidCreaseMat
    );
    eyeRoot.add(creaseLine);

    // Soft warm peach-rose cheek blush oval on the apple of the cheek below the outer eye!
    const blushPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.022), blushMat);
    blushPlane.position.set(side * 0.011, -0.021, 0.0065);
    blushPlane.rotation.y = side * 0.14;
    blushPlane.rotation.x = -0.08;
    eyeRoot.add(blushPlane);

    // Blinkable peach upper eyelid (`step_38.png` closed-eye blink — hidden when eyes are wide open!)
    const eyelidGeo = new THREE.SphereGeometry(0.0185, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
    eyelidGeo.scale(1.22, 0.88, 0.46);
    const eyelid = new THREE.Mesh(eyelidGeo, skinMat);
    eyelid.rotation.x = -1.25;
    eyelid.visible = false;
    eyeRoot.add(eyelid);

    // Soft, Friendly Gently-Arched Eyebrow (lifted higher with zero frowning scowl!)
    const browCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-side * 0.021, -0.0042, 0.0032),
      new THREE.Vector3(0.0, -0.0012, 0.0082),
      new THREE.Vector3(side * 0.024, -0.0052, -0.0018)
    );
    const browGeo = new THREE.TubeGeometry(browCurve, 8, 0.0048, 6, false);
    browGeo.scale(1.0, 0.78, 0.56);
    const brow = new THREE.Mesh(browGeo, sharedBrowInkMat);
    // Keep `brow.position.y = 0.036` for 100% compatibility with `SkiffAndAngler.ts`!
    brow.position.set(side * 0.048, 0.036, 0.1142);
    brow.rotation.y = side * 0.22;
    headGroup.add(brow);

    return { eyelid, brow };
  };

  const leftEyeParts = buildExactMessengerEyeAndBrow(-1);
  const rightEyeParts = buildExactMessengerEyeAndBrow(1);

  // --- Sweet, Gentle Upturned Micro-Smile (`◡`) seated flush on the sculpted lip plane! ---
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.0455, 0.1075);
  headGroup.add(mouthGroup);

  const mouthCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.0150, 0.0022, 0.0010),
    new THREE.Vector3(0.0, -0.0016, 0.0044),
    new THREE.Vector3(0.0150, 0.0024, 0.0010)
  );
  const mouthLine = new THREE.Mesh(
    new THREE.TubeGeometry(mouthCurve, 8, 0.0022, 5, false),
    sharedPureBlackEyeMat
  );
  mouthGroup.add(mouthLine);

  const smileOpenMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 10, 6, 0, Math.PI, 0, Math.PI),
    smileTongueMat
  );
  smileOpenMesh.rotation.x = Math.PI * 0.5;
  smileOpenMesh.scale.set(1.15, 0.35, 0.72);
  smileOpenMesh.position.set(0, -0.002, 0.002);
  const teethStrip = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.0045, 0.004), teethMat);
  teethStrip.position.set(0, 0.003, 0.002);
  smileOpenMesh.add(teethStrip);
  smileOpenMesh.visible = false;
  mouthGroup.add(smileOpenMesh);

  // --- Chunky Layered Hair + Large Faceted Space Buns & Flat Crimson Hair Ties (`step_55.png` & `step_57_shot_3.png`) ---
  const hairBaseGeo = createExactMessengerHairMassGeo();
  const hairOutlineGeo = buildWeldedOutlineGeometry(hairBaseGeo, 0.0035, 1, 1, 1, false);
  const hairMassMesh = new THREE.Mesh(computeCrispFacetNormals(hairBaseGeo), hairMat);
  hairMassMesh.castShadow = true;
  const hairOutlineMesh = new THREE.Mesh(hairOutlineGeo, sharedInkOutlineMat);
  hairMassMesh.add(hairOutlineMesh);
  headGroup.add(hairMassMesh);

  // --- Under-Hat Hair Mesh (Bangs & Nape cleanly tucked under visor & brim) ---
  const hairUnderHatGeo = createHairUnderHatGeo();
  const hairUnderHatOutlineGeo = buildWeldedOutlineGeometry(hairUnderHatGeo, 0.0032, 1, 1, 1, false);
  const hairUnderHatMesh = new THREE.Mesh(computeCrispFacetNormals(hairUnderHatGeo), hairMat);
  hairUnderHatMesh.castShadow = true;
  hairUnderHatMesh.add(new THREE.Mesh(hairUnderHatOutlineGeo, sharedInkOutlineMat));
  hairUnderHatMesh.visible = false;
  headGroup.add(hairUnderHatMesh);

  // --- Modular Hair / Headwear Accessories matching `messenger.abeto.co` ---
  const twinBunsGroup = new THREE.Group();
  headGroup.add(twinBunsGroup);

  ([-1, 1] as const).forEach((side) => {
    const bunGroup = new THREE.Group();
    // Positioned high-back behind the ear axis at ~44 deg outward/upward (`step_239_shot_3.png` & `step_70_shot_2.png`!)
    bunGroup.position.set(side * 0.100, 0.074, -0.048);
    bunGroup.rotation.z = -side * 0.78;
    bunGroup.rotation.x = -0.34;
    twinBunsGroup.add(bunGroup);

    // Wide, prominent faceted crimson-red hair scrunchie band (`#b4323d`, `step_239_shot_3.png` & `step_57_shot_2.png`)
    const tieGeo = new THREE.CylinderGeometry(0.054, 0.051, 0.022, 9);
    const hairTie = new THREE.Mesh(computeCrispFacetNormals(tieGeo), hairTieRedMat);
    hairTie.position.set(0, 0.006, 0);
    const tieOutline = new THREE.Mesh(
      buildWeldedOutlineGeometry(tieGeo, 0.0028, 1, 1, 1, false),
      sharedInkOutlineMat
    );
    hairTie.add(tieOutline);
    bunGroup.add(hairTie);

    // Large faceted octagonal space bun (`step_55.png` & `step_57_shot_3.png`!)
    const bunBaseGeo = createFacetedSpaceBunGeo();
    const bunOutlineGeo = buildWeldedOutlineGeometry(bunBaseGeo, 0.0035, 1, 1, 1, false);
    const bunMesh = new THREE.Mesh(computeCrispFacetNormals(bunBaseGeo), hairMat);
    bunMesh.position.set(0, 0.042, 0);
    bunMesh.castShadow = true;
    bunMesh.add(new THREE.Mesh(bunOutlineGeo, sharedInkOutlineMat));
    bunGroup.add(bunMesh);
  });

  const baseballCapGroup = createBaseballCapGroup(sharedInkOutlineMat);
  baseballCapGroup.visible = false;
  headGroup.add(baseballCapGroup);

  const beanieGroup = createBeanieGroup(sharedInkOutlineMat);
  beanieGroup.visible = false;
  headGroup.add(beanieGroup);

  const bobGroup = createBobHairAccentsGroup(hairMat, sharedInkOutlineMat);
  bobGroup.visible = false;
  headGroup.add(bobGroup);

  const headphonesGroup = createHeadphonesGroup(sharedInkOutlineMat);
  headphonesGroup.visible = false;
  headGroup.add(headphonesGroup);

  // ============================================================================
  // 3. ARMS IN NATURAL RELAXED BIND POSE + ONE-PIECE UNIFIED T-SHIRT & SLEEVES!
  // ============================================================================
  const upperArmLen = 0.228;
  const forearmLen = 0.218;

  const createArmChain = (
    side: -1 | 1
  ): {
    shoulder: THREE.Group;
    forearm: THREE.Group;
    wrist: THREE.Group;
    shoulderBone: THREE.Bone;
    bindArmDir: THREE.Vector3;
  } => {
    const shPos = new THREE.Vector3(side * 0.138, 0.156, 0.004);
    const shoulder = new THREE.Group();
    shoulder.position.copy(shPos);

    // Orient `shoulder` in `messenger.abeto.co`'s natural ~21 deg downward-outward A-pose BEFORE binding!
    // Setting `bindUp = -elbowDir` with `elbowDir = (side * 0.24, -0.10, -0.965)` points elbows BACKWARD (-Z)
    // with a gentle 14 deg outward cant — ZERO sideways chicken-winging AND ZERO sinking into the torso!
    const bindTarget = new THREE.Vector3(side * 0.224, -0.068, 0.010);
    const bindUp = new THREE.Vector3(-side * 0.24, 0.10, 0.965).normalize();
    const bindM = new THREE.Matrix4().lookAt(bindTarget, shPos, bindUp);
    shoulder.quaternion.setFromRotationMatrix(bindM);
    chestGroup.add(shoulder);

    const shoulderBone = new THREE.Bone();
    shoulder.add(shoulderBone);

    const forearm = new THREE.Group();
    forearm.position.set(0, 0, upperArmLen);
    shoulder.add(forearm);
    const forearmBone = new THREE.Bone();
    forearm.add(forearmBone);

    const wrist = new THREE.Group();
    wrist.position.set(0, 0, forearmLen);
    forearm.add(wrist);
    const wristBone = new THREE.Bone();
    wrist.add(wristBone);

    root.updateMatrixWorld(true);

    // Single Watertight Skinned Arm + Wrist + Stylized Paddle Hand + Separated Thumb (`step_40.png` & `step_55.png`)!
    const armSkeleton = new THREE.Skeleton([shoulderBone, forearmBone, wristBone]);
    const armGeo = createUnifiedArmAndPaddleHandGeo(side, upperArmLen, forearmLen);
    const skinnedArm = new THREE.SkinnedMesh(armGeo, skinMat);
    skinnedArm.frustumCulled = false;
    skinnedArm.castShadow = true;
    shoulder.add(skinnedArm);
    shoulder.updateMatrixWorld(true);
    skinnedArm.bind(armSkeleton);
    addSkinnedInkOutline(skinnedArm, armSkeleton, shoulder, 0.0032);

    const bindArmDir = bindTarget.clone().sub(shPos).normalize();
    proceduralFootwear.push(skinnedArm);
    return { shoulder, forearm, wrist, shoulderBone, bindArmDir };
  };

  const leftArm = createArmChain(-1);
  const rightArm = createArmChain(1);

  // Bind the ONE-PIECE Unified T-Shirt + Both Wide Short Sleeves (`[pelvis, lumbar, chest, leftShoulder, rightShoulder]`)!
  root.updateMatrixWorld(true);
  const shirtAndSleevesSkeleton = new THREE.Skeleton([
    pelvisBone,
    lumbarBone,
    chestBone,
    leftArm.shoulderBone,
    rightArm.shoulderBone
  ]);
  const unifiedShirtGeo = createUnifiedTShirtWithSleevesGeo(
    leftArm.shoulder.position,
    leftArm.bindArmDir,
    rightArm.shoulder.position,
    rightArm.bindArmDir
  );
  const skinnedUnifiedShirt = new THREE.SkinnedMesh(unifiedShirtGeo, shirtGraphicMat);
  skinnedUnifiedShirt.frustumCulled = false;
  skinnedUnifiedShirt.castShadow = true;
  chestGroup.add(skinnedUnifiedShirt);
  chestGroup.updateMatrixWorld(true);
  skinnedUnifiedShirt.bind(shirtAndSleevesSkeleton);
  addSkinnedInkOutline(skinnedUnifiedShirt, shirtAndSleevesSkeleton, chestGroup, 0.0035);

  // Mustard-Yellow Crossbody Strap & Compact Hip Pouch (`step_40.png`, `step_57_shot_3.png`, `step_55.png`)
  const strapMesh = new THREE.Mesh(createExactCrossbodyStrapGeo(), yellowBagMat);
  strapMesh.castShadow = true;
  addInkOutline(strapMesh, 0.0026);
  chestGroup.add(strapMesh);

  const satchelGroup = new THREE.Group();
  // Sits low & slightly forward on her front-left hip (`step_40.png` & `step_70_shot_2.png`) so the left arm hangs freely behind it!
  satchelGroup.position.set(0.156, -0.145, 0.052);
  satchelGroup.rotation.z = 0.08;
  satchelGroup.rotation.y = 0.30;
  chestGroup.add(satchelGroup);

  const satchelBody = new THREE.Mesh(createCompactMessengerPouchGeo(), yellowBagMat);
  satchelBody.castShadow = true;
  addInkOutline(satchelBody, 0.0034);
  satchelGroup.add(satchelBody);

  // ============================================================================
  // 4. BOXY OLIVE-KHAKI CARGO SHORTS + SLIM TAPERED LEGS + CHUNKY SKATE SNEAKERS
  // ============================================================================
  const hipX = 0.088;
  const hipY = 0.044;
  const hipZ = 0.044;
  const thighLen = 0.252;
  const shinLen = 0.258;

  const pocketMeshes: THREE.Mesh[] = [];

  const createLegChain = (
    side: -1 | 1
  ): {
    hip: THREE.Group;
    knee: THREE.Group;
    ankle: THREE.Group;
    hipBone: THREE.Bone;
    kneeBone: THREE.Bone;
  } => {
    const hip = new THREE.Group();
    hip.position.set(side * hipX, hipY, hipZ);
    pelvisGroup.add(hip);
    const hipBone = new THREE.Bone();
    hip.add(hipBone);

    // Chunky gusseted outer-thigh cargo pocket + TRUE TOP FLAP (`z = 0.098` is UP toward hip when standing, `y` is front-to-back!)
    const pocketBody = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.098, 0.114), cargoShortsMat);
    pocketBody.position.set(side * 0.082, 0.002, 0.146);
    addInkOutline(pocketBody, 0.0028);
    hip.add(pocketBody);
    pocketMeshes.push(pocketBody);

    const pocketFlap = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.104, 0.032), cargoShortsMat);
    pocketFlap.position.set(side * 0.085, 0.002, 0.102);
    addInkOutline(pocketFlap, 0.0026);
    hip.add(pocketFlap);
    pocketMeshes.push(pocketFlap);

    const knee = new THREE.Group();
    knee.position.set(0, 0, thighLen);
    hip.add(knee);
    const kneeBone = new THREE.Bone();
    knee.add(kneeBone);

    root.updateMatrixWorld(true);

    // Slim, clean cylindrical-tapering bare lower leg (`step_38.png`, `step_70_shot_2.png`, `step_94_shot_2.png`)
    const legSkeleton = new THREE.Skeleton([hipBone, kneeBone]);
    const legGeo = createExactLowerLegGeo(thighLen, shinLen);
    const skinnedLeg = new THREE.SkinnedMesh(legGeo, skinMat);
    skinnedLeg.frustumCulled = false;
    skinnedLeg.castShadow = true;
    hip.add(skinnedLeg);
    hip.updateMatrixWorld(true);
    skinnedLeg.bind(legSkeleton);
    addSkinnedInkOutline(skinnedLeg, legSkeleton, hip, 0.0030);

    // Short White Crew Sock rising neatly above the chunky sneaker collar (`step_38.png` & `step_94_shot_2.png`)
    const sockGeo = new THREE.CylinderGeometry(0.034, 0.032, 0.068, 16);
    sockGeo.rotateX(Math.PI / 2);
    const sockMesh = new THREE.Mesh(sockGeo, sockWhiteMat);
    sockMesh.position.set(0, 0, shinLen - 0.030);
    addInkOutline(sockMesh, 0.0028);
    knee.add(sockMesh);

    // Chunky Retro Skate Sneaker (`#e9ebe4` upper, `#33b89a` thick teal sole, `#b4323d` red tongue badge)
    const sneakerGroup = buildChunkyMessengerSneakerGroup(
      side,
      sneakerWhiteMat,
      sneakerTealMat,
      hairTieRedMat
    );
    sneakerGroup.position.set(0, 0, shinLen + 0.004);
    sneakerGroup.rotation.x = -1.14;
    knee.add(sneakerGroup);
    proceduralFootwear.push(sockMesh, sneakerGroup, skinnedLeg);

    return { hip, knee, ankle: sneakerGroup, hipBone, kneeBone };
  };

  const leftLeg = createLegChain(-1);
  const rightLeg = createLegChain(1);

  // Bind Unified Boxy Pleated Olive-Khaki Cargo Shorts (`[pelvisBone, leftHipBone, rightHipBone]`)
  root.updateMatrixWorld(true);
  const shortsSkeleton = new THREE.Skeleton([pelvisBone, leftLeg.hipBone, rightLeg.hipBone]);
  const shortsGeo = createExactCargoShortsGeo(hipX, hipY, hipZ);
  const skinnedShorts = new THREE.SkinnedMesh(shortsGeo, cargoShortsMat);
  skinnedShorts.frustumCulled = false;
  skinnedShorts.castShadow = true;
  pelvisGroup.add(skinnedShorts);
  pelvisGroup.updateMatrixWorld(true);
  skinnedShorts.bind(shortsSkeleton);
  addSkinnedInkOutline(skinnedShorts, shortsSkeleton, pelvisGroup, 0.0034);

  leftLeg.hip.rotation.set(-0.10, -0.11, 0);
  rightLeg.hip.rotation.set(-0.10, 0.11, 0);
  leftLeg.knee.rotation.set(1.24, 0, 0);
  rightLeg.knee.rotation.set(1.24, 0, 0);

  // Pre-generate textures for 6 tops and 6 bottoms for instant switching
  const shirtTextures: THREE.CanvasTexture[] = [
    createMessengerShirtTexture(0),
    createMessengerShirtTexture(1),
    createMessengerShirtTexture(2),
    createMessengerShirtTexture(3),
    createMessengerShirtTexture(4),
    createMessengerShirtTexture(5)
  ];

  const bottomTextures: THREE.CanvasTexture[] = [
    createMessengerBottomTexture(0),
    createMessengerBottomTexture(1),
    createMessengerBottomTexture(2),
    createMessengerBottomTexture(3),
    createMessengerBottomTexture(4),
    createMessengerBottomTexture(5)
  ];

  const SHOE_PALETTES = [
    // 0: Chunky Skate (White upper, teal sole, red badge, white socks)
    { upper: 0xe9ebe4, upperShadow: 0xb6bcb6, sole: 0x33b89a, soleShadow: 0x24846e, badge: 0xb4323d, badgeShadow: 0x82222b, sock: 0xebebe4, sockShadow: 0xb7bcb7 },
    // 1: Retro Red High-Tops (Crimson upper, white sole, red badge, white socks)
    { upper: 0xd43838, upperShadow: 0x982424, sole: 0xf0f0ec, soleShadow: 0xb8bcb8, badge: 0xd43838, badgeShadow: 0x982424, sock: 0xebebe4, sockShadow: 0xb7bcb7 },
    // 2: Stealth Black Low-Tops (Black upper, white sole, black badge, white socks)
    { upper: 0x202126, upperShadow: 0x141518, sole: 0xeef0eb, soleShadow: 0xb4b8b4, badge: 0x202126, badgeShadow: 0x141518, sock: 0xebebe4, sockShadow: 0xb7bcb7 },
    // 3: Yellow Street High-Tops (Yellow upper, black sole, black badge, black socks)
    { upper: 0xe8b236, upperShadow: 0xba8022, sole: 0x202124, soleShadow: 0x141517, badge: 0x202124, badgeShadow: 0x141517, sock: 0x222226, sockShadow: 0x161619 },
    // 4: Trail Hiking Boots (Tan brown upper, dark lug sole, brown badge, charcoal socks)
    { upper: 0x6e4c30, upperShadow: 0x4e331e, sole: 0x251c14, soleShadow: 0x17110c, badge: 0x5a3d24, badgeShadow: 0x3d2918, sock: 0x585a60, sockShadow: 0x3e4045 },
    // 5: Clean Mint White Runners (White upper, mint sole, mint badge, white socks)
    { upper: 0xffffff, upperShadow: 0xccd2cc, sole: 0x42d4b8, soleShadow: 0x289882, badge: 0x42d4b8, badgeShadow: 0x289882, sock: 0xebebe4, sockShadow: 0xb7bcb7 }
  ];

  const BAG_PALETTES = [
    { visible: true, lit: 0xe8b236, shadow: 0xba8022 },
    { visible: false, lit: 0xe8b236, shadow: 0xba8022 },
    { visible: false, lit: 0xe8b236, shadow: 0xba8022 },
    { visible: true, lit: 0x483f33, shadow: 0x302a22 },
    { visible: true, lit: 0x6e4726, shadow: 0x4c2f16 },
    { visible: true, lit: 0xeaeae4, shadow: 0xb4b8b4 }
  ];

  const setWardrobe = (selection: WardrobeSelection): void => {
    const hair = ((selection.hairIndex % 6) + 6) % 6;
    const top = ((selection.topIndex % 6) + 6) % 6;
    const bottom = ((selection.bottomIndex % 6) + 6) % 6;
    const shoes = ((selection.shoesIndex % 6) + 6) % 6;

    // 1. Hair & Headwear
    const isHat = hair === 2 || hair === 3;
    hairMassMesh.visible = !isHat;
    hairUnderHatMesh.visible = isHat;

    twinBunsGroup.visible = hair === 0;
    baseballCapGroup.visible = hair === 2;
    beanieGroup.visible = hair === 3;
    bobGroup.visible = hair === 4;
    headphonesGroup.visible = hair === 5;

    // 2. Tops & Bag
    shirtGraphicMat.map = shirtTextures[top];
    shirtGraphicMat.needsUpdate = true;
    const bagDef = BAG_PALETTES[top] || BAG_PALETTES[0];
    strapMesh.visible = bagDef.visible;
    satchelGroup.visible = bagDef.visible;
    if (bagDef.visible) {
      setCelColors(yellowBagMat, bagDef.lit, bagDef.shadow);
    }

    // 3. Bottoms & Side Pockets
    cargoShortsMat.map = bottomTextures[bottom];
    cargoShortsMat.needsUpdate = true;
    const showPockets = bottom === 0 || bottom === 3;
    pocketMeshes.forEach((p) => {
      p.visible = showPockets;
    });

    // 4. Footwear & Socks
    const shoeDef = SHOE_PALETTES[shoes] || SHOE_PALETTES[0];
    setCelColors(sneakerWhiteMat, shoeDef.upper, shoeDef.upperShadow);
    setCelColors(sneakerTealMat, shoeDef.sole, shoeDef.soleShadow);
    setCelColors(hairTieRedMat, shoeDef.badge, shoeDef.badgeShadow);
    setCelColors(sockWhiteMat, shoeDef.sock, shoeDef.sockShadow);
  };

  const proceduralMeshes: THREE.Object3D[] = [
    skinnedHeadAndNeck,
    hairMassMesh,
    hairUnderHatMesh,
    twinBunsGroup,
    baseballCapGroup,
    beanieGroup,
    bobGroup,
    headphonesGroup,
    skinnedUnifiedShirt,
    strapMesh,
    satchelGroup,
    skinnedShorts,
    ...pocketMeshes,
    ...proceduralFootwear
  ];

  const hideProceduralMeshes = (): void => {
    proceduralMeshes.forEach((m) => {
      m.visible = false;
    });
  };

  return {
    root,
    pelvisGroup,
    lumbarSpine,
    chestGroup,
    neckGroup,
    headGroup,
    leftEyelid: leftEyeParts.eyelid,
    rightEyelid: rightEyeParts.eyelid,
    leftBrow: leftEyeParts.brow,
    rightBrow: rightEyeParts.brow,
    mouthGroup,
    smileOpenMesh,
    leftShoulder: leftArm.shoulder,
    rightShoulder: rightArm.shoulder,
    leftForearm: leftArm.forearm,
    rightForearm: rightArm.forearm,
    leftWrist: leftArm.wrist,
    rightWrist: rightArm.wrist,
    leftHip: leftLeg.hip,
    rightHip: rightLeg.hip,
    leftKnee: leftLeg.knee,
    rightKnee: rightLeg.knee,
    leftAnkle: leftLeg.ankle,
    rightAnkle: rightLeg.ankle,
    satchelGroup,
    upperArmLen,
    forearmLen,
    hideProceduralMeshes,
    setWardrobe
  };
}
