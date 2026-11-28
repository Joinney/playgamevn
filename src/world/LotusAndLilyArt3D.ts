import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createWatercolorLilyPadTexture } from './ProceduralArt';

export interface WaterFloraUniforms {
  uTime: THREE.IUniform<number>;
  uWaveSimMap: THREE.IUniform<THREE.Texture | null>;
  uWaveDomainSize: THREE.IUniform<number>;
  uFloraBoatPos: THREE.IUniform<THREE.Vector3>;
}

/**
 * Injects GPU vertex wave-coupling into floating pads (`instanced-pad`) and
 * emergent/floating lotus & water-lily flora (`anchored-lotus`).
 *
 * Every oar stroke, moving skiff wake, bobber splash, hooked fish surge,
 * swimming otter, duck wake, raindrop, and ambient pond swell physically
 * heaves, pitches, rolls, and sways the pads, lotus buds, and lotus flowers
 * at zero per-frame CPU cost!
 */
export function applyWaterFloraWaveMotion(
  mat: THREE.MeshStandardMaterial,
  uniforms: WaterFloraUniforms,
  mode: 'instanced-pad' | 'anchored-lotus'
): void {
  mat.customProgramCacheKey = () => `water-flora-${mode}-v1`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFloraTime = uniforms.uTime;
    shader.uniforms.uFloraWaveMap = uniforms.uWaveSimMap;
    shader.uniforms.uFloraWaveDomain = uniforms.uWaveDomainSize;
    shader.uniforms.uFloraBoatPos = uniforms.uFloraBoatPos;

    const attrDecl = mode === 'anchored-lotus' ? 'attribute vec4 aFloraAnchor;\n' : '';

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      ${attrDecl}
      uniform float uFloraTime;
      uniform sampler2D uFloraWaveMap;
      uniform float uFloraWaveDomain;
      uniform vec3 uFloraBoatPos;
      vec4 vFloraDisplacedWorldPos;
      `
    );

    const displacementGLSL =
      mode === 'instanced-pad'
        ? `
        vec4 floraWorldPos = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          floraWorldPos = instanceMatrix * floraWorldPos;
          vec2 anchorXZ = ( modelMatrix * vec4( instanceMatrix[3].xyz, 1.0 ) ).xz;
        #else
          vec2 anchorXZ = vec2( 0.0 );
        #endif
        floraWorldPos = modelMatrix * floraWorldPos;

        float ph = fract( sin( dot( anchorXZ, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) * 6.28318;

        // Sample real-time 2D shallow-water wave simulation at pad center (r = height, ba = dh/dx, dh/dz)
        vec2 centerUv = anchorXZ / uFloraWaveDomain + 0.5;
        vec4 simCenter = vec4( 0.0 );
        if ( centerUv.x > 0.01 && centerUv.x < 0.99 && centerUv.y > 0.01 && centerUv.y < 0.99 ) {
          simCenter = texture2D( uFloraWaveMap, centerUv );
        }

        // Ambient multi-directional pond swell & ripple slope
        vec2 ambSlope = vec2(
          0.0132 * cos( anchorXZ.x * 0.55 + uFloraTime * 1.15 ) * cos( anchorXZ.y * 0.48 + uFloraTime * 0.95 )
            + cos( anchorXZ.x * 1.35 + anchorXZ.y * 0.65 + uFloraTime * 1.75 + ph ) * 0.022,
          -0.0115 * sin( anchorXZ.x * 0.55 + uFloraTime * 1.15 ) * sin( anchorXZ.y * 0.48 + uFloraTime * 0.95 )
            + sin( anchorXZ.y * 1.45 - anchorXZ.x * 0.55 + uFloraTime * 1.55 + ph ) * 0.022
        );

        vec2 dynSlope = simCenter.ba * 0.48;

        // Horizontal orbital wave sway + gentle parting around the skiff hull
        vec2 toPad = anchorXZ - uFloraBoatPos.xz;
        float boatDist = length( toPad );
        vec2 pushDir = boatDist > 0.001 ? ( toPad / boatDist ) : vec2( 1.0, 0.0 );
        float hullPush = smoothstep( 2.65, 0.82, boatDist );

        vec2 driftXZ = -dynSlope * 0.36 - ambSlope * 0.45 + pushDir * ( hullPush * 0.46 );
        float driftLen = length( driftXZ );
        if ( driftLen > 0.55 ) {
          driftXZ = ( driftXZ / driftLen ) * 0.55;
        }
        floraWorldPos.xz += driftXZ;

        // Exact water height at displaced vertex so the pad rides & flexes 1:1 with concentric ripples!
        float swellAtV = sin( floraWorldPos.x * 0.55 + uFloraTime * 1.15 ) * cos( floraWorldPos.z * 0.48 + uFloraTime * 0.95 ) * 0.024;
        vec2 vertUv = floraWorldPos.xz / uFloraWaveDomain + 0.5;
        vec4 simVert = vec4( 0.0 );
        if ( vertUv.x > 0.01 && vertUv.x < 0.99 && vertUv.y > 0.01 && vertUv.y < 0.99 ) {
          simVert = texture2D( uFloraWaveMap, vertUv );
        }
        float exactWaterY = swellAtV + simVert.r * 0.085;

        vec2 relXZ = floraWorldPos.xz - ( anchorXZ + driftXZ );
        vec2 totalTiltSlope = ambSlope * 1.35 + dynSlope * 0.58 - pushDir * ( hullPush * 0.14 );
        float tiltY = clamp( -dot( relXZ, totalTiltSlope ), -0.014, 0.068 );
        floraWorldPos.y += exactWaterY + tiltY;

        #ifndef FLAT_SHADED
          vNormal = normalize( vNormal + mat3( viewMatrix ) * vec3( -totalTiltSlope.x * 1.25, 0.0, -totalTiltSlope.y * 1.25 ) );
        #endif

        vFloraDisplacedWorldPos = floraWorldPos;
        vec4 mvPosition = viewMatrix * floraWorldPos;
        gl_Position = projectionMatrix * mvPosition;
        `
        : `
        vec4 floraWorldPos = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          floraWorldPos = instanceMatrix * floraWorldPos;
        #endif
        floraWorldPos = modelMatrix * floraWorldPos;

        vec2 anchorXZ = aFloraAnchor.xy;
        float flexMode = aFloraAnchor.z;
        float ph = aFloraAnchor.w;

        vec2 centerUv = anchorXZ / uFloraWaveDomain + 0.5;
        vec4 simCenter = vec4( 0.0 );
        if ( centerUv.x > 0.01 && centerUv.x < 0.99 && centerUv.y > 0.01 && centerUv.y < 0.99 ) {
          simCenter = texture2D( uFloraWaveMap, centerUv );
        }

        vec2 toPlant = anchorXZ - uFloraBoatPos.xz;
        float boatDist = length( toPlant );
        vec2 pushDir = boatDist > 0.001 ? ( toPlant / boatDist ) : vec2( 1.0, 0.0 );
        float hullPush = smoothstep( 2.65, 0.82, boatDist );

        if ( flexMode < 0.5 ) {
          // Floating water-lily blossom sitting glued 1:1 onto its host lily pad!
          vec2 ambSlope = vec2(
            0.0132 * cos( anchorXZ.x * 0.55 + uFloraTime * 1.15 ) * cos( anchorXZ.y * 0.48 + uFloraTime * 0.95 )
              + cos( anchorXZ.x * 1.35 + anchorXZ.y * 0.65 + uFloraTime * 1.75 + ph ) * 0.022,
            -0.0115 * sin( anchorXZ.x * 0.55 + uFloraTime * 1.15 ) * sin( anchorXZ.y * 0.48 + uFloraTime * 0.95 )
              + sin( anchorXZ.y * 1.45 - anchorXZ.x * 0.55 + uFloraTime * 1.55 + ph ) * 0.022
          );
          vec2 dynSlope = simCenter.ba * 0.48;
          vec2 driftXZ = -dynSlope * 0.36 - ambSlope * 0.45 + pushDir * ( hullPush * 0.46 );
          float driftLen = length( driftXZ );
          if ( driftLen > 0.55 ) {
            driftXZ = ( driftXZ / driftLen ) * 0.55;
          }
          floraWorldPos.xz += driftXZ;

          float swellAtV = sin( floraWorldPos.x * 0.55 + uFloraTime * 1.15 ) * cos( floraWorldPos.z * 0.48 + uFloraTime * 0.95 ) * 0.024;
          vec2 vertUv = floraWorldPos.xz / uFloraWaveDomain + 0.5;
          vec4 simVert = vec4( 0.0 );
          if ( vertUv.x > 0.01 && vertUv.x < 0.99 && vertUv.y > 0.01 && vertUv.y < 0.99 ) {
            simVert = texture2D( uFloraWaveMap, vertUv );
          }
          float exactWaterY = swellAtV + simVert.r * 0.085;
          vec2 relXZ = floraWorldPos.xz - ( anchorXZ + driftXZ );
          vec2 totalTiltSlope = ambSlope * 1.35 + dynSlope * 0.58 - pushDir * ( hullPush * 0.14 );
          float tiltY = clamp( -dot( relXZ, totalTiltSlope ), -0.014, 0.068 );
          floraWorldPos.y += exactWaterY + tiltY;
        } else {
          // Emergent Sacred Lotus stem, Lotus Bud (Búp sen), Lotus Flower (Hoa sen), Tall Leaf & Seed Pod!
          vec3 origPos = floraWorldPos.xyz;
          float hLever = max( 0.0, origPos.y + 0.18 );
          float flex = hLever > 0.0005 ? pow( hLever, 1.32 ) : 0.0;

          vec2 breezeXZ = vec2(
            sin( uFloraTime * 1.45 + ph ) * 0.028 + sin( uFloraTime * 2.65 + ph * 1.7 ) * 0.009,
            cos( uFloraTime * 1.25 + ph * 0.85 ) * 0.024 + cos( uFloraTime * 2.35 - ph ) * 0.008
          );

          // Water wave slope & ripple energy physically rock and nod the emergent lotus stem!
          vec2 waveLean = -simCenter.ba * 0.54;
          float waveEnergy = clamp( abs( simCenter.r ) * 2.2 + length( simCenter.ba ) * 0.85, 0.0, 1.0 );
          vec2 rippleNod = vec2(
            sin( uFloraTime * 7.4 + ph * 2.1 ),
            cos( uFloraTime * 6.7 + ph * 1.4 )
          ) * ( waveEnergy * 0.036 );

          vec2 leanVec = breezeXZ + waveLean + rippleNod + pushDir * ( hullPush * 0.44 );
          float leanMag = length( leanVec );
          if ( leanMag > 0.62 ) {
            leanVec = ( leanVec / leanMag ) * 0.62;
          }

          vec2 deltaXZ = leanVec * flex;
          floraWorldPos.xz += deltaXZ;

          // Rigidly tilt flower cup, bud & umbrella leaf perpendicular to bent stem tangent!
          vec2 localOffXZ = origPos.xz - anchorXZ;
          float headTiltY = -dot( localOffXZ, leanVec * 1.15 ) * smoothstep( 0.02, 0.18, hLever );

          float swellCenter = sin( anchorXZ.x * 0.55 + uFloraTime * 1.15 ) * cos( anchorXZ.y * 0.48 + uFloraTime * 0.95 ) * 0.024;
          float waterHeave = ( swellCenter + simCenter.r * 0.072 ) * smoothstep( -0.20, 0.08, origPos.y );
          float arcDrop = -0.32 * dot( deltaXZ, deltaXZ ) / max( 0.22, hLever );

          floraWorldPos.y += waterHeave + headTiltY + arcDrop;
        }

        vFloraDisplacedWorldPos = floraWorldPos;
        vec4 mvPosition = viewMatrix * floraWorldPos;
        gl_Position = projectionMatrix * mvPosition;
        `;

    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', displacementGLSL);

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined( USE_SHADOWMAP ) || defined( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
        vec4 worldPosition = vFloraDisplacedWorldPos;
      #endif`
    );
  };
}

/**
 * Sculpted concave boat/spoon-shaped pointed Lotus Petal (`Cánh hoa sen`)
 * with smooth botanical base-to-tip vertex color gradient!
 */
function createSculptedLotusPetalGeo(
  length: number,
  width: number,
  cupDepth: number,
  tipCurl: number,
  baseHex: number,
  midHex: number,
  tipHex: number
): THREE.BufferGeometry {
  const uSegs = 6;
  const vSegs = 8;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color(baseHex);
  const cMid = new THREE.Color(midHex);
  const cTip = new THREE.Color(tipHex);
  const tmpCol = new THREE.Color();

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = base attachment -> 1 = pointed lotus petal tip
    // Broad rounded belly tapering to a crisp sacred-lotus pointed apex
    const widthProfile = Math.sin(Math.pow(v, 0.68) * Math.PI);
    const cupProfile = Math.sin(v * Math.PI);

    if (v < 0.55) {
      tmpCol.copy(cBase).lerp(cMid, v / 0.55);
    } else {
      tmpCol.copy(cMid).lerp(cTip, (v - 0.55) / 0.45);
    }

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = (iu / uSegs) * 2 - 1; // -1 .. +1 across petal width
      const x = u * (width * 0.5) * widthProfile;
      const y = v * length - Math.pow(v, 2.5) * tipCurl * 0.35;
      // Spoon concavity + delicate central longitudinal vein keel + outward/inward tip curl
      const spoonZ = (1 - u * u) * cupDepth * cupProfile + Math.abs(u) * 0.003;
      const z = spoonZ + Math.pow(v, 2.3) * tipCurl;

      // Subtle deeper rose tint right along the extreme petal edge & tip
      const edgeTint = Math.abs(u) * 0.14 * v;
      const r = THREE.MathUtils.lerp(tmpCol.r, cTip.r, edgeTint);
      const g = THREE.MathUtils.lerp(tmpCol.g, cTip.g, edgeTint);
      const b = THREE.MathUtils.lerp(tmpCol.b, cTip.b, edgeTint);

      positions.push(x, y, z);
      colors.push(r, g, b);
    }
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = (iv + 1) * stride + (iu + 1);
      const d = iv * stride + (iu + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function paintUniformColor(geo: THREE.BufferGeometry, hex: number, topHex?: number): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c0 = new THREE.Color(hex);
  const c1 = new THREE.Color(topHex ?? hex);
  const tmp = new THREE.Color();

  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(0.0001, maxY - minY);

  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - minY) / span;
    tmp.copy(c0).lerp(c1, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Curved green botanical lotus stem rising from underwater seabed/rhizome up into the air.
 */
function createCurvedLotusStemGeo(
  heightAboveWater: number,
  leanX: number,
  leanZ: number,
  radiusBottom = 0.017,
  radiusTop = 0.012
): { geo: THREE.BufferGeometry; tipPos: THREE.Vector3; tipTangent: THREE.Vector3 } {
  const p0 = new THREE.Vector3(0, -0.32, 0);
  const p1 = new THREE.Vector3(leanX * 0.42, heightAboveWater * 0.45, leanZ * 0.42);
  const p2 = new THREE.Vector3(leanX, heightAboveWater, leanZ);
  const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);

  const segs = 7;
  const radSegs = 6;
  const geo = new THREE.TubeGeometry(curve, segs, 1, radSegs, false);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(uv.getX(i), 0, 1);
    const center = curve.getPoint(t);
    const r = THREE.MathUtils.lerp(radiusBottom, radiusTop, t);
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * r,
      center.y + (pos.getY(i) - center.y) * r,
      center.z + (pos.getZ(i) - center.z) * r
    );
  }
  geo.computeVertexNormals();
  paintUniformColor(geo, 0x356938, 0x6ea857);

  return {
    geo,
    tipPos: p2,
    tipTangent: curve.getTangent(1).normalize()
  };
}

/**
 * Sculpted pointed closed/clasped Lotus Bud (`Búp sen chúm chím` & `Búp sen hé nở`)!
 */
function buildLotusBudGroup(
  mat: THREE.Material,
  heightAboveWater: number,
  leanX: number,
  leanZ: number,
  isWhiteVariety: boolean,
  isHalfOpen: boolean,
  scale = 1.0
): THREE.Group {
  const g = new THREE.Group();
  const { geo: stemGeo, tipPos, tipTangent } = createCurvedLotusStemGeo(
    heightAboveWater,
    leanX,
    leanZ,
    0.016 * scale,
    0.011 * scale
  );
  g.add(new THREE.Mesh(stemGeo, mat));

  const head = new THREE.Group();
  head.position.copy(tipPos);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTangent);
  head.scale.setScalar(scale);
  g.add(head);

  const baseHex = isWhiteVariety ? 0xedf6e6 : 0xfff5ec;
  const midHex = isWhiteVariety ? 0xfffcfd : 0xf8b2ce;
  const tipHex = isWhiteVariety ? 0xf296bc : 0xd93879;

  // 1. Plump sculpted pointed teardrop inner bud core (`Búp non nhọn đầu`)
  const coreGeo = new THREE.SphereGeometry(0.064, 12, 10);
  const cp = coreGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i);
    const y = cp.getY(i);
    const z = cp.getZ(i);
    const ny = THREE.MathUtils.clamp(y / 0.064, -1, 1);
    const t = THREE.MathUtils.clamp(ny * 0.5 + 0.5, 0, 1); // 0 = base -> 1 = pointed tip
    // Plump rounded lower belly tapering to a classic pointed lotus bud tip!
    const profile =
      t < 0.38
        ? 0.65 + 0.35 * Math.sin((t / 0.38) * (Math.PI * 0.5))
        : Math.pow(Math.max(0, 1 - (t - 0.38) / 0.62), 0.78);
    const rib = 1 + 0.035 * Math.cos(Math.atan2(x, z) * 5);
    cp.setXYZ(i, x * profile * 0.92 * rib, t * 0.165, z * profile * 0.92 * rib);
  }
  coreGeo.computeVertexNormals();
  paintUniformColor(coreGeo, baseHex, tipHex);
  head.add(new THREE.Mesh(coreGeo, mat));

  // 2. Green tender calyx sepals clasping the base of the bud
  const sepalGeo = createSculptedLotusPetalGeo(0.072, 0.044, 0.012, -0.008, 0x4f8746, 0x7ab062, 0xc8dba8);
  for (let s = 0; s < 4; s++) {
    const sa = (s / 4) * Math.PI * 2 + 0.3;
    const sepal = new THREE.Mesh(sepalGeo, mat);
    sepal.rotation.order = 'YXZ';
    sepal.rotation.y = sa;
    sepal.rotation.x = isHalfOpen ? 0.52 : 0.28;
    sepal.position.set(Math.sin(sa) * 0.018, -0.004, Math.cos(sa) * 0.018);
    head.add(sepal);
  }

  // 3. Clasping outer lotus bud petals (either tightly hugging or gently half-unfurling!)
  const budPetalGeo = createSculptedLotusPetalGeo(
    0.155,
    0.078,
    0.022,
    -0.018,
    baseHex,
    midHex,
    tipHex
  );
  const outerCount = isHalfOpen ? 6 : 5;
  for (let p = 0; p < outerCount; p++) {
    const pa = (p / outerCount) * Math.PI * 2;
    const petal = new THREE.Mesh(budPetalGeo, mat);
    petal.rotation.order = 'YXZ';
    petal.rotation.y = pa;
    petal.rotation.x = isHalfOpen ? 0.44 + (p % 2) * 0.08 : 0.11;
    const rad = isHalfOpen ? 0.028 : 0.022;
    petal.position.set(Math.sin(pa) * rad, 0.004, Math.cos(pa) * rad);
    head.add(petal);
  }

  return g;
}

/**
 * Multi-tiered Full Blooming Sacred Lotus Flower (`Hoa sen nở rộ`)
 * with 22 sculpted spoon-shaped pointed petals, golden flat-topped receptacle (`Gương sen`),
 * and a crown of golden stamens (`Nhụy sen vàng`)!
 */
function buildBloomingLotusGroup(
  mat: THREE.Material,
  heightAboveWater: number,
  leanX: number,
  leanZ: number,
  isWhiteVariety: boolean,
  scale = 1.0
): THREE.Group {
  const g = new THREE.Group();
  const { geo: stemGeo, tipPos, tipTangent } = createCurvedLotusStemGeo(
    heightAboveWater,
    leanX,
    leanZ,
    0.018 * scale,
    0.013 * scale
  );
  g.add(new THREE.Mesh(stemGeo, mat));

  const head = new THREE.Group();
  head.position.copy(tipPos);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTangent);
  head.scale.setScalar(scale);
  g.add(head);

  const baseHex = isWhiteVariety ? 0xf0f8ea : 0xfff7ef;
  const midHex = isWhiteVariety ? 0xffffff : 0xfabfd7;
  const tipHex = isWhiteVariety ? 0xf49ec1 : 0xe04282;

  // 1. Green basal sepals under the open flower cup
  const sepalGeo = createSculptedLotusPetalGeo(0.085, 0.048, 0.012, 0.01, 0x4d8544, 0x78ad5e, 0xd4e2b6);
  for (let s = 0; s < 4; s++) {
    const sa = (s / 4) * Math.PI * 2;
    const sep = new THREE.Mesh(sepalGeo, mat);
    sep.rotation.order = 'YXZ';
    sep.rotation.y = sa;
    sep.rotation.x = 1.28;
    sep.position.set(Math.sin(sa) * 0.022, -0.005, Math.cos(sa) * 0.022);
    head.add(sep);
  }

  // 2. Outer spreading ring (8 broad graceful spoon petals)
  const outerPetalGeo = createSculptedLotusPetalGeo(0.185, 0.096, 0.026, 0.018, baseHex, midHex, tipHex);
  for (let p = 0; p < 8; p++) {
    const pa = (p / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(outerPetalGeo, mat);
    petal.rotation.order = 'YXZ';
    petal.rotation.y = pa;
    petal.rotation.x = 1.08 + (p % 2) * 0.07; // ~62-66 deg open saucer
    petal.position.set(Math.sin(pa) * 0.032, 0.002, Math.cos(pa) * 0.032);
    head.add(petal);
  }

  // 3. Middle cupped ring (8 upright-cupped pointed petals, staggered)
  const midPetalGeo = createSculptedLotusPetalGeo(0.165, 0.086, 0.028, -0.008, baseHex, midHex, tipHex);
  for (let p = 0; p < 8; p++) {
    const pa = (p / 8) * Math.PI * 2 + Math.PI / 8;
    const petal = new THREE.Mesh(midPetalGeo, mat);
    petal.rotation.order = 'YXZ';
    petal.rotation.y = pa;
    petal.rotation.x = 0.72 + (p % 2) * 0.05; // ~42 deg lush lotus cup
    petal.position.set(Math.sin(pa) * 0.028, 0.012, Math.cos(pa) * 0.028);
    head.add(petal);
  }

  // 4. Inner ring (6 incurved petals cradling the golden receptacle)
  const innerPetalGeo = createSculptedLotusPetalGeo(0.132, 0.068, 0.022, -0.016, baseHex, midHex, tipHex);
  for (let p = 0; p < 6; p++) {
    const pa = (p / 6) * Math.PI * 2 + 0.2;
    const petal = new THREE.Mesh(innerPetalGeo, mat);
    petal.rotation.order = 'YXZ';
    petal.rotation.y = pa;
    petal.rotation.x = 0.42;
    petal.position.set(Math.sin(pa) * 0.024, 0.02, Math.cos(pa) * 0.024);
    head.add(petal);
  }

  // 5. Authentic Flat-Topped Inverted-Cone Golden Lotus Receptacle (`Gương sen vàng`)
  const podGeo = new THREE.CylinderGeometry(0.048, 0.022, 0.052, 10);
  podGeo.translate(0, 0.044, 0);
  paintUniformColor(podGeo, 0xdba01e, 0xf7cf43);
  head.add(new THREE.Mesh(podGeo, mat));

  // Tiny carpel seed dots on flat golden receptacle top
  const dotGeo = new THREE.SphereGeometry(0.007, 5, 4);
  paintUniformColor(dotGeo, 0x998c24, 0xb8ad32);
  for (let d = 0; d < 6; d++) {
    const da = (d / 6) * Math.PI * 2;
    const dot = new THREE.Mesh(dotGeo, mat);
    dot.position.set(Math.sin(da) * 0.024, 0.071, Math.cos(da) * 0.024);
    head.add(dot);
  }

  // 6. Crown of Golden Yellow Stamens (`Vòng nhụy sen vàng`)
  const stamenGeo = new THREE.CylinderGeometry(0.004, 0.0025, 0.058, 4);
  stamenGeo.translate(0, 0.029, 0);
  paintUniformColor(stamenGeo, 0xf5be2e, 0xfff08a);
  for (let st = 0; st < 12; st++) {
    const sa = (st / 12) * Math.PI * 2;
    const stamen = new THREE.Mesh(stamenGeo, mat);
    stamen.rotation.order = 'YXZ';
    stamen.position.set(Math.sin(sa) * 0.032, 0.024, Math.cos(sa) * 0.032);
    stamen.rotation.y = sa;
    stamen.rotation.x = 0.34;
    head.add(stamen);
  }

  return g;
}

/**
 * Emergent Wavy-Rimmed Peltate Umbrella Lotus Leaf (`Lá sen vươn cao khỏi mặt nước`)!
 */
function buildEmergentLotusLeafGroup(
  mat: THREE.Material,
  heightAboveWater: number,
  radius: number,
  leanX: number,
  leanZ: number
): THREE.Group {
  const g = new THREE.Group();
  const { geo: stemGeo, tipPos, tipTangent } = createCurvedLotusStemGeo(
    heightAboveWater,
    leanX,
    leanZ,
    0.019,
    0.013
  );
  g.add(new THREE.Mesh(stemGeo, mat));

  // Circular radially-wavy cupped peltate lotus leaf (no V-cleft — real lotus leaves are round wavy cups!)
  const rings = 5;
  const segs = 20;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cCenter = new THREE.Color(0xa6cf72); // Pale celadon lotus navel
  const cMid = new THREE.Color(0x4f9153); // Velvety jade-emerald lotus leaf
  const cRim = new THREE.Color(0x3c7844);
  const tmp = new THREE.Color();

  for (let ir = 0; ir <= rings; ir++) {
    const rFrac = ir / rings;
    const r = rFrac * radius;
    if (rFrac < 0.22) {
      tmp.copy(cCenter).lerp(cMid, rFrac / 0.22);
    } else {
      tmp.copy(cMid).lerp(cRim, (rFrac - 0.22) / 0.78);
    }

    for (let is = 0; is <= segs; is++) {
      const theta = (is / segs) * Math.PI * 2;
      // Saucer cup + signature 9-fold wavy lotus leaf margin!
      const cupY = Math.pow(rFrac, 1.65) * 0.068 * (radius / 0.36);
      const ruffleY = Math.sin(theta * 9) * Math.pow(rFrac, 2.2) * 0.022;
      positions.push(Math.cos(theta) * r, cupY + ruffleY, Math.sin(theta) * r);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const stride = segs + 1;
  for (let ir = 0; ir < rings; ir++) {
    for (let is = 0; is < segs; is++) {
      const a = ir * stride + is;
      const b = (ir + 1) * stride + is;
      const c = (ir + 1) * stride + (is + 1);
      const d = ir * stride + (is + 1);
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  leafGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  leafGeo.setIndex(indices);
  leafGeo.computeVertexNormals();

  const leafGroup = new THREE.Group();
  leafGroup.position.copy(tipPos);
  leafGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTangent);
  leafGroup.add(new THREE.Mesh(leafGeo, mat));
  g.add(leafGroup);

  return g;
}

/**
 * Mature Green Lotus Seed Pod (`Đài sen / Gương sen xanh`) nodding gently above the pond!
 */
function buildLotusSeedPodGroup(
  mat: THREE.Material,
  heightAboveWater: number,
  leanX: number,
  leanZ: number
): THREE.Group {
  const g = new THREE.Group();
  const { geo: stemGeo, tipPos, tipTangent } = createCurvedLotusStemGeo(
    heightAboveWater,
    leanX,
    leanZ,
    0.015,
    0.010
  );
  g.add(new THREE.Mesh(stemGeo, mat));

  const podGroup = new THREE.Group();
  podGroup.position.copy(tipPos);
  const nodDir = tipTangent.clone().add(new THREE.Vector3(0.22, 0, 0.14)).normalize();
  podGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nodDir);

  const coneGeo = new THREE.CylinderGeometry(0.068, 0.022, 0.068, 12);
  coneGeo.translate(0, 0.034, 0);
  paintUniformColor(coneGeo, 0x45783a, 0x7bb057);
  podGroup.add(new THREE.Mesh(coneGeo, mat));

  const seedGeo = new THREE.SphereGeometry(0.009, 5, 5);
  paintUniformColor(seedGeo, 0x3b4d28, 0x5c7339);
  for (let s = 0; s < 7; s++) {
    const rad = s === 0 ? 0 : 0.034;
    const sa = (s / 6) * Math.PI * 2;
    const seed = new THREE.Mesh(seedGeo, mat);
    seed.position.set(Math.sin(sa) * rad, 0.069, Math.cos(sa) * rad);
    podGroup.add(seed);
  }

  g.add(podGroup);
  return g;
}

/**
 * Floating Water-Lily Blossom (`Hoa súng nổi`) resting directly on a floating pad (`flexMode = 0`).
 */
function buildFloatingWaterLilyGroup(mat: THREE.Material, isWarmCream: boolean): THREE.Group {
  const lotus = new THREE.Group();
  const baseHex = isWarmCream ? 0xfff8e8 : 0xfff2f6;
  const midHex = isWarmCream ? 0xfffdf5 : 0xf9bfd4;
  const tipHex = isWarmCream ? 0xf6d98c : 0xec6f9e;

  const outerGeo = createSculptedLotusPetalGeo(0.145, 0.064, 0.016, 0.008, baseHex, midHex, tipHex);
  for (let p = 0; p < 8; p++) {
    const pa = (p / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(outerGeo, mat);
    petal.rotation.order = 'YXZ';
    petal.rotation.y = pa;
    petal.rotation.x = 1.24;
    petal.position.set(Math.sin(pa) * 0.02, 0.008, Math.cos(pa) * 0.02);
    lotus.add(petal);
  }

  const innerGeo = createSculptedLotusPetalGeo(0.11, 0.052, 0.018, -0.006, baseHex, midHex, tipHex);
  for (let p = 0; p < 6; p++) {
    const pa = (p / 6) * Math.PI * 2 + 0.26;
    const petal = new THREE.Mesh(innerGeo, mat);
    petal.rotation.order = 'YXZ';
    petal.rotation.y = pa;
    petal.rotation.x = 0.78;
    petal.position.set(Math.sin(pa) * 0.016, 0.016, Math.cos(pa) * 0.016);
    lotus.add(petal);
  }

  const heartGeo = new THREE.SphereGeometry(0.036, 8, 6);
  heartGeo.scale(1, 0.65, 1);
  heartGeo.translate(0, 0.03, 0);
  paintUniformColor(heartGeo, 0xeba823, 0xffe46b);
  lotus.add(new THREE.Mesh(heartGeo, mat));

  return lotus;
}

/**
 * Stamps `aFloraAnchor = vec4(anchorX, anchorZ, flexMode, phase)` onto all sub-meshes of `plantGroup`,
 * transforms them to world space, and appends into `targetGeos` for 1-draw-call merged rendering!
 */
function collectAnchoredPlantGeometries(
  plantGroup: THREE.Group,
  anchorX: number,
  anchorZ: number,
  flexMode: 0 | 1,
  phase: number,
  targetGeos: THREE.BufferGeometry[]
): void {
  plantGroup.updateMatrixWorld(true);
  plantGroup.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    let g = mesh.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(mesh.matrixWorld);

    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'color') {
        g.deleteAttribute(attr);
      }
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.color) {
      paintUniformColor(g, 0xffffff);
    }

    const vCount = g.attributes.position.count;
    const anchors = new Float32Array(vCount * 4);
    for (let i = 0; i < vCount; i++) {
      anchors[i * 4] = anchorX;
      anchors[i * 4 + 1] = anchorZ;
      anchors[i * 4 + 2] = flexMode;
      anchors[i * 4 + 3] = phase;
    }
    g.setAttribute('aFloraAnchor', new THREE.BufferAttribute(anchors, 4));
    targetGeos.push(g);
  });
}

/**
 * Builds the entire Wave-Reactive Floating Pad (`Các bèo / Lá súng`) &
 * Sacred Lotus (`Búp sen, Hoa sen, Lá sen cao, Đài sen`) ecosystem across the lake!
 *
 * Total Draw Calls: ONLY 4 (3 InstancedMesh pad varieties + 1 merged vertex-colored Lotus/Blossom mesh)!
 */
export function buildDynamicLotusAndLilyEcosystem(
  aboveWaterGroup: THREE.Group,
  getBedHeight: (x: number, z: number) => number,
  floraUniforms: WaterFloraUniforms
): void {
  // 1. Three hue-varied watercolor floating pad materials with GPU wave-motion coupling!
  const padMats = [-6, 0, 7].map((shift) => {
    const tex = createWatercolorLilyPadTexture(shift);
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.68,
      side: THREE.DoubleSide
    });
    applyWaterFloraWaveMotion(m, floraUniforms, 'instanced-pad');
    return m;
  });

  // 2. Single velvety vertex-colored botanical material for all Lotus Buds, Lotus Flowers, Tall Leaves & Seed Pods!
  const lotusBotanicalMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.46,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  applyWaterFloraWaveMotion(lotusBotanicalMat, floraUniforms, 'anchored-lotus');

  // Subdivided 8x8 floating pad disc with gently upturned rim so ripples flex smoothly across large pads
  const basePadGeo = new THREE.PlaneGeometry(2, 2, 8, 8);
  basePadGeo.rotateX(-Math.PI / 2);
  const pPos = basePadGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const r = Math.hypot(pPos.getX(i), pPos.getZ(i));
    pPos.setY(i, Math.pow(Math.min(1, r), 2.4) * 0.042);
  }
  basePadGeo.computeVertexNormals();

  // Scenic Lotus & Floating-Pad Colonies across shallow bays, boathouse cove, islet & pier!
  const clusters: { cx: number; cz: number; count: number; spread: number; lotusRichness: number }[] = [
    { cx: -6.8, cz: -2.2, count: 16, spread: 4.1, lotusRichness: 1.0 },   // Boathouse Cove (right in starting view!)
    { cx: -10.5, cz: 6.8, count: 15, spread: 4.2, lotusRichness: 1.0 },   // West Willow Bay
    { cx: 6.4, cz: -6.8, count: 16, spread: 4.4, lotusRichness: 1.0 },    // North-Central Sunny Shallows
    { cx: 13.8, cz: -8.6, count: 15, spread: 4.1, lotusRichness: 0.9 },   // NE Waterfall Approach Bay
    { cx: -17.8, cz: 10.4, count: 19, spread: 4.9, lotusRichness: 1.0 },  // SW Fishing Pier Lotus Marsh
    { cx: -21.5, cz: 1.5, count: 13, spread: 3.9, lotusRichness: 0.85 },  // Far West Reed Pocket
    { cx: 18.2, cz: 8.6, count: 15, spread: 4.2, lotusRichness: 1.0 },    // East Pine Islet Leeward Cove
    { cx: -3.5, cz: -14.8, count: 13, spread: 3.9, lotusRichness: 0.85 }, // North Cove Margin
    { cx: 2.8, cz: 19.5, count: 13, spread: 3.9, lotusRichness: 0.95 },   // South Sanctuary Shallows
    { cx: 11.4, cz: 1.6, count: 11, spread: 3.3, lotusRichness: 0.9 },    // Pine Islet Channel Margin
    { cx: 14.2, cz: 15.6, count: 13, spread: 4.0, lotusRichness: 0.95 }   // SE Campsite Lotus Cove
  ];

  const padTransforms: THREE.Matrix4[][] = [[], [], []];
  const mergedFloraGeos: THREE.BufferGeometry[] = [];
  const dummy = new THREE.Object3D();

  let idx = 0;
  clusters.forEach((cl, cIdx) => {
    // A. Main Floating Lily Pads + Baby Floating Duckweed/Frogbit Pads (`Các bèo lớn nhỏ`)
    for (let i = 0; i < cl.count; i++) {
      idx++;
      const ang = i * 2.39996 + cIdx * 0.65;
      const dist = Math.sqrt((i + 0.42) / cl.count) * cl.spread;
      const px = cl.cx + Math.cos(ang) * dist;
      const pz = cl.cz + Math.sin(ang) * dist;
      const bedY = getBedHeight(px, pz);
      if (bedY > -0.34) continue;

      const py = 0.028 + (idx % 4) * 0.003;
      const radius = 0.50 + (idx % 5) * 0.105;
      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, (idx * 1.93) % (Math.PI * 2), 0);
      dummy.scale.set(radius, 1, radius);
      dummy.updateMatrix();
      padTransforms[idx % 3].push(dummy.matrix.clone());

      // Scatter 1–2 cute baby floating `bèo` pads around every second pad for rich natural pond texture!
      if (i % 2 === 0) {
        const babyCount = (i % 4 === 0) ? 2 : 1;
        for (let b = 0; b < babyCount; b++) {
          const bAng = ang + 1.15 + b * 2.1;
          const bDist = radius + 0.22 + b * 0.16;
          const bx = px + Math.cos(bAng) * bDist;
          const bz = pz + Math.sin(bAng) * bDist;
          if (getBedHeight(bx, bz) <= -0.30) {
            const bRad = 0.16 + ((idx + b) % 3) * 0.055;
            dummy.position.set(bx, 0.025 + (b % 2) * 0.002, bz);
            dummy.rotation.set(0, (idx * 3.1 + b * 1.7) % (Math.PI * 2), 0);
            dummy.scale.set(bRad, 1, bRad);
            dummy.updateMatrix();
            padTransforms[(idx + b + 1) % 3].push(dummy.matrix.clone());
          }
        }
      }

      // Floating Water-Lily Blossom sitting directly on select pads (`flexMode = 0`)
      if (idx % 9 === 0) {
        const phase = ((idx * 1.37) % 1) * Math.PI * 2;
        const fl = buildFloatingWaterLilyGroup(lotusBotanicalMat, idx % 18 === 0);
        fl.position.set(px, py + 0.008, pz);
        fl.rotation.y = idx * 1.1;
        collectAnchoredPlantGeometries(fl, px, pz, 0, phase, mergedFloraGeos);
      }
    }

    // B. Emergent Sacred Lotus Stems: Closed Lotus Buds (`Búp sen`), Half-Open Buds (`Búp hé`),
    //    Full Blooming Sacred Lotuses (`Hoa sen`), Tall Umbrella Leaves (`Lá sen cao`), & Seed Pods (`Đài sen`)!
    const emergentSlots = Math.round(7 * cl.lotusRichness);
    for (let e = 0; e < emergentSlots; e++) {
      const eSeed = cIdx * 31 + e * 17;
      const eAng = e * 2.15 + cIdx * 1.1 + 0.4;
      const eDist = (0.22 + 0.62 * Math.sqrt((e + 0.5) / emergentSlots)) * cl.spread;
      const ex = cl.cx + Math.cos(eAng) * eDist;
      const ez = cl.cz + Math.sin(eAng) * eDist;
      const eBed = getBedHeight(ex, ez);
      if (eBed > -0.36) continue;

      const phase = ((eSeed * 0.618034) % 1) * Math.PI * 2;
      const leanX = Math.cos(eSeed * 1.7) * 0.055;
      const leanZ = Math.sin(eSeed * 2.3) * 0.055;
      const isWhite = (eSeed % 4) === 3; // ~75% iconic Vietnamese Pink Lotus, ~25% White Blush Lotus

      let plantGroup: THREE.Group;
      if (e === 0 || e === 3) {
        // Full Blooming Sacred Lotus (`Hoa sen nở rộ`)
        const h = 0.34 + (eSeed % 3) * 0.09;
        plantGroup = buildBloomingLotusGroup(lotusBotanicalMat, h, leanX, leanZ, isWhite, 1.05 + (e % 2) * 0.12);
      } else if (e === 1 || e === 4) {
        // Sculpted Pointed Closed or Half-Opening Lotus Bud (`Búp sen chúm chím / hé nở`)
        const h = 0.28 + (eSeed % 4) * 0.075;
        const halfOpen = e === 4;
        plantGroup = buildLotusBudGroup(lotusBotanicalMat, h, leanX, leanZ, isWhite, halfOpen, 1.02 + (eSeed % 2) * 0.1);
      } else if (e === 2 || e === 5) {
        // Emergent Cupped Umbrella Lotus Leaf (`Lá sen vươn cao`)
        const h = 0.22 + (eSeed % 3) * 0.085;
        const leafR = 0.30 + (eSeed % 3) * 0.055;
        plantGroup = buildEmergentLotusLeafGroup(lotusBotanicalMat, h, leafR, leanX * 0.8, leanZ * 0.8);
      } else {
        // Mature Green Lotus Seed Pod (`Đài sen xanh`) or extra Lotus Bud!
        const h = 0.36 + (eSeed % 2) * 0.08;
        plantGroup =
          cIdx % 2 === 0
            ? buildLotusSeedPodGroup(lotusBotanicalMat, h, leanX, leanZ)
            : buildLotusBudGroup(lotusBotanicalMat, h * 0.85, leanX, leanZ, false, false, 0.96);
      }

      plantGroup.position.set(ex, 0, ez);
      collectAnchoredPlantGeometries(plantGroup, ex, ez, 1, phase, mergedFloraGeos);
    }
  });

  // 3. Emit 3 InstancedMeshes for all floating pads (`Các bèo & Lá súng`)
  padTransforms.forEach((mats, mIdx) => {
    if (mats.length === 0) return;
    const inst = new THREE.InstancedMesh(basePadGeo, padMats[mIdx], mats.length);
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    mats.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    aboveWaterGroup.add(inst);
  });

  // 4. Emit 1 Merged Vertex-Colored Mesh for all Lotus Buds, Blooming Lotuses, Tall Leaves & Seed Pods!
  if (mergedFloraGeos.length > 0) {
    const merged = mergeGeometries(mergedFloraGeos, false);
    if (merged) {
      const lotusMesh = new THREE.Mesh(merged, lotusBotanicalMat);
      lotusMesh.receiveShadow = true;
      lotusMesh.frustumCulled = false;
      aboveWaterGroup.add(lotusMesh);
    }
    for (const g of mergedFloraGeos) g.dispose();
  }
}
