import * as THREE from 'three';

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
  /** Sculpted anatomical Messenger head with cheekbones, jawline, nose & nestled twin buns */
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

  upperArmLen: number;
  forearmLen: number;
}

const INK_COLOR = 0x26222c;
const sharedInkOutlineMat = new THREE.MeshBasicMaterial({
  color: INK_COLOR,
  side: THREE.BackSide
});
const sharedDarkInkMat = new THREE.MeshBasicMaterial({
  color: INK_COLOR
});

/** Safe power helper preventing Float32 NaN on zero/negative bases */
function safePow(base: number, exp: number): number {
  return Math.pow(Math.max(0, base), exp);
}

/** Smooth 2D Gaussian lobe for organic anatomical bone/muscle sculpting */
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
 * Creates a soft-edged 2-tone gouache Cel/Toon Material calibrated to `messenger.abeto.co`
 * under `ACESFilmicToneMapping`:
 * - Terminator set at `NdL ~ 0.28` so facial bone planes (cheekbones, jawline, nose bridge,
 *   brow ridge, neck tendons) and garment folds catch crisp, readable warm-to-cool shadow!
 */
function createMessengerCelMaterial(
  litHex: number,
  shadowHex: number,
  map?: THREE.Texture,
  side: THREE.Side = THREE.FrontSide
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

  mat.customProgramCacheKey = () => `messenger-sculpt-cel-v2-${map ? 'tex' : 'solid'}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCelLitColor = uCelLit;
    shader.uniforms.uCelShadowColor = uCelShadow;

    shader.fragmentShader =
      `uniform vec3 uCelLitColor;\nuniform vec3 uCelShadowColor;\n` +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          #if NUM_DIR_LIGHTS > 0
            vec3 celL = normalize( directionalLights[0].direction );
            float celNdL = dot( normalize( geometryNormal ), celL );
            float celBand = smoothstep( 0.18, 0.34, celNdL );
            float deepShade = smoothstep( -0.35, 0.08, celNdL );
            vec3 baseShadow = uCelShadowColor * mix( 0.90, 1.0, deepShade );
            vec3 celTone = mix( baseShadow, uCelLitColor, celBand );
            vec3 sceneAmb = clamp( directionalLights[0].color * 0.36 + reflectedLight.indirectDiffuse * 0.68, vec3( 0.24 ), vec3( 0.96 ) );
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

/**
 * Displaces a cloned geometry outward along position-welded smooth normals so UV seams
 * never crack, producing a delicate exterior-only hand-inked contour line (`~0.0025m`).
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
  if (!keepSkinning) {
    if (outlineGeo.attributes.skinIndex) outlineGeo.deleteAttribute('skinIndex');
    if (outlineGeo.attributes.skinWeight) outlineGeo.deleteAttribute('skinWeight');
  }
  if (!outlineGeo.attributes.normal) {
    outlineGeo.computeVertexNormals();
  }

  const pos = outlineGeo.attributes.position;
  const norm = outlineGeo.attributes.normal;
  const accum = new Map<string, [number, number, number]>();

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const key = `${Math.round(px * 10000)}_${Math.round(py * 10000)}_${Math.round(pz * 10000)}`;
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const entry = accum.get(key);
    if (entry) {
      entry[0] += nx;
      entry[1] += ny;
      entry[2] += nz;
    } else {
      accum.set(key, [nx, ny, nz]);
    }
  }

  const sx = Math.max(0.05, Math.abs(scaleX));
  const sy = Math.max(0.05, Math.abs(scaleY));
  const sz = Math.max(0.05, Math.abs(scaleZ));

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const key = `${Math.round(px * 10000)}_${Math.round(py * 10000)}_${Math.round(pz * 10000)}`;
    const [ax, ay, az] = accum.get(key)!;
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

function addInkOutline(mesh: THREE.Mesh, thickness = 0.0026): THREE.Mesh {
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
  thickness = 0.0026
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

// ============================================================================
// BESPOKE GOUACHE TEXTURE MAPS (`messenger.abeto.co` Details & Soft Creases)
// ============================================================================

/**
 * Subtle Anatomical Skin Shading Map for the Seamless Head + Neck Mesh:
 * Adds delicate gouache warmth to cheeks, nose tip, lips, orbital socket depth,
 * submental under-jaw shadow, and clavicle hollow (`u = 0.5` is front center `+Z`).
 */
function createHeadSkinTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, S, S);

  // Soft submental & neck-base clavicle shadow (`v = 0..0.34` -> canvas `y = 0.66*S..S`)
  const neckGrad = ctx.createLinearGradient(0, S * 0.62, 0, S);
  neckGrad.addColorStop(0.0, 'rgba(186, 148, 154, 0.26)'); // Crisp shadow directly under chin/jaw
  neckGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.0)');
  neckGrad.addColorStop(0.82, 'rgba(205, 170, 174, 0.16)'); // Clavicle hollow warmth
  neckGrad.addColorStop(1.0, 'rgba(190, 155, 160, 0.22)');
  ctx.fillStyle = neckGrad;
  ctx.fillRect(0, S * 0.62, S, S * 0.38);

  // Subtle rosy-peach cheek warmth over zygomatic cheekbones (`u ~ 0.40` & `0.60`, `y ~ 0.49*S`)
  [S * 0.405, S * 0.595].forEach((cx) => {
    const g = ctx.createRadialGradient(cx, S * 0.49, 2, cx, S * 0.49, S * 0.068);
    g.addColorStop(0, 'rgba(232, 166, 158, 0.24)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - S * 0.08, S * 0.41, S * 0.16, S * 0.16);
  });

  // Soft orbital eye-socket gouache tint (`u ~ 0.435` & `0.565`, `y ~ 0.43*S`)
  [S * 0.438, S * 0.562].forEach((cx) => {
    const g = ctx.createRadialGradient(cx, S * 0.43, 2, cx, S * 0.43, S * 0.045);
    g.addColorStop(0, 'rgba(182, 145, 152, 0.25)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - S * 0.05, S * 0.38, S * 0.10, S * 0.10);
  });

  // Delicate nose-tip warmth & underside nostril shadow (`u = 0.50`, `y ~ 0.475*S`)
  const noseTipG = ctx.createRadialGradient(S * 0.5, S * 0.468, 1, S * 0.5, S * 0.468, S * 0.026);
  noseTipG.addColorStop(0, 'rgba(230, 168, 160, 0.24)');
  noseTipG.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = noseTipG;
  ctx.fillRect(S * 0.46, S * 0.44, S * 0.08, S * 0.06);

  // Crisp subtle nostril shadow dots under alar wings
  ctx.fillStyle = 'rgba(92, 68, 76, 0.55)';
  [S * 0.491, S * 0.509].forEach((nx) => {
    ctx.beginPath();
    ctx.ellipse(nx, S * 0.492, 3.2, 1.8, nx < S * 0.5 ? 0.25 : -0.25, 0, Math.PI * 2);
    ctx.fill();
  });

  // Subtle natural upper/lower lip warmth & labiomental shadow (`y ~ 0.545*S`)
  const lipG = ctx.createRadialGradient(S * 0.5, S * 0.545, 1, S * 0.5, S * 0.545, S * 0.032);
  lipG.addColorStop(0, 'rgba(212, 146, 146, 0.30)');
  lipG.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = lipG;
  ctx.fillRect(S * 0.46, S * 0.51, S * 0.08, S * 0.07);

  // Suprasternal collarbone V-hollow accent at front neck base (`u = 0.5`, `y ~ 0.88*S`)
  ctx.strokeStyle = 'rgba(162, 126, 134, 0.42)';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(S * 0.455, S * 0.865);
  ctx.quadraticCurveTo(S * 0.5, S * 0.905, S * 0.545, S * 0.865);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Iconic `messenger.abeto.co` Asymmetric Diagonal Color-Block T-Shirt Texture (`512x512`):
 * Parametric UV convention on `createSculptedTShirtGeo`:
 * - `u = 0.50` is Front Center (`+Z, x = 0`)
 * - `u = 0.75` is Character's Left Side (`+X`, viewer's right in front view — CREAM shoulder/side!)
 * - `u = 0.25` is Character's Right Side (`-X`, viewer's left in front view — CERULEAN BLUE!)
 * - `u = 0.00 / 1.00` is Back Center (`-Z, x = 0`)
 * - `v = 1.0` (`canvas y = 0`) is Crew-Neck Collar; `v = 0.0` (`canvas y = H`) is Bottom Hem!
 */
function createMessengerShirtTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const cyan = '#329fd2';
  const cream = '#efede4';
  const pureWhite = '#fbfaf6';
  const ink = '#28242e';

  // Base fill: Rich Cerulean Sky-Blue
  ctx.fillStyle = cyan;
  ctx.fillRect(0, 0, W, H);

  // Off-White Cream Diagonal Block covering Character's Left Shoulder & Upper-Left Chest/Back (`u = 0.50..1.00`)!
  // Front (`u = 0.50 -> 0.75`): diagonal runs from center crew-neck (`u = 0.505, y = 0`)
  // down-right to left lower ribcage (`u = 0.675, y = 0.80*H`), wraps under left arm (`u = 0.675..0.83`),
  // and angles back up across the left shoulder-blade to center back neck (`u = 0.995, y = 0`)!
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.moveTo(W * 0.504, 0);
  ctx.lineTo(W * 1.0, 0);
  ctx.lineTo(W * 0.84, H * 0.68);
  ctx.lineTo(W * 0.675, H * 0.82);
  ctx.closePath();
  ctx.fill();

  // Crisp tailored seam line along the diagonal color-block boundary
  ctx.strokeStyle = 'rgba(38, 34, 44, 0.78)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(W * 0.504, 0);
  ctx.lineTo(W * 0.675, H * 0.82);
  ctx.moveTo(W * 0.998, 0);
  ctx.lineTo(W * 0.84, H * 0.68);
  ctx.stroke();

  // Signature White Upward-Pointing Triangle rising from the bottom front hem (`step_10.png`!)
  // Centered slightly toward the blue side of front center (`u = 0.485`)
  ctx.fillStyle = pureWhite;
  ctx.beginPath();
  ctx.moveTo(W * 0.486, H * 0.68);
  ctx.lineTo(W * 0.562, H + 4);
  ctx.lineTo(W * 0.410, H + 4);
  ctx.closePath();
  ctx.fill();

  // Signature Small White Diamond on center-chest (`u = 0.490, y = 0.46*H`, `step_10.png`!)
  const dCx = W * 0.490;
  const dCy = H * 0.465;
  ctx.beginPath();
  ctx.moveTo(dCx, dCy - H * 0.042);
  ctx.lineTo(dCx + W * 0.020, dCy);
  ctx.lineTo(dCx, dCy + H * 0.042);
  ctx.lineTo(dCx - W * 0.020, dCy);
  ctx.closePath();
  ctx.fill();

  // Subtle hand-painted gouache fabric drape creases (waist gather & underarm hang)
  ctx.strokeStyle = 'rgba(32, 68, 96, 0.24)';
  ctx.lineWidth = 2.6;
  [
    [0.37, 0.62, 0.40, 0.86],
    [0.29, 0.48, 0.27, 0.78],
    [0.14, 0.58, 0.17, 0.88]
  ].forEach(([x0, y0, x1, y1]) => {
    ctx.beginPath();
    ctx.moveTo(W * x0, H * y0);
    ctx.quadraticCurveTo(W * ((x0 + x1) * 0.5 + 0.008), H * ((y0 + y1) * 0.5), W * x1, H * y1);
    ctx.stroke();
  });

  ctx.strokeStyle = 'rgba(130, 134, 128, 0.28)';
  [
    [0.72, 0.44, 0.70, 0.74],
    [0.88, 0.48, 0.86, 0.76]
  ].forEach(([x0, y0, x1, y1]) => {
    ctx.beginPath();
    ctx.moveTo(W * x0, H * y0);
    ctx.quadraticCurveTo(W * ((x0 + x1) * 0.5 - 0.006), H * ((y0 + y1) * 0.5), W * x1, H * y1);
    ctx.stroke();
  });

  // Flat-knitted Crew-Neck Collar Ribbing trim at `y = 0..14` + fine collar stitch line
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.lineTo(W, 12);
  ctx.stroke();

  // Clean bottom hem ink trim
  ctx.fillStyle = ink;
  ctx.fillRect(0, H - 4, W, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Tailored Sage-Olive Bermuda Cargo Shorts Texture (`512x512`):
 * Adds crisp center fly seam, waistband top-stitch, side seam, and soft drape fold shading!
 */
function createCargoShortsTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#9ca184';
  ctx.fillRect(0, 0, S, S);

  // Subtle waist shadow under overhanging T-shirt (`y = 0..0.18*S`)
  const waistG = ctx.createLinearGradient(0, 0, 0, S * 0.22);
  waistG.addColorStop(0, 'rgba(68, 72, 54, 0.34)');
  waistG.addColorStop(1, 'rgba(68, 72, 54, 0)');
  ctx.fillStyle = waistG;
  ctx.fillRect(0, 0, S, S * 0.22);

  // Center front J-fly seam (`u = 0.50`, `step_22.png`!) & center back rise seam (`u = 0.0/1.0`)
  ctx.strokeStyle = 'rgba(42, 44, 36, 0.65)';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(S * 0.50, S * 0.04);
  ctx.lineTo(S * 0.50, S * 0.36);
  ctx.quadraticCurveTo(S * 0.518, S * 0.40, S * 0.528, S * 0.41);
  ctx.stroke();

  // Vertical pleat & thigh drape crease lines (`step_22.png` & `step_8.png`)
  ctx.strokeStyle = 'rgba(64, 68, 52, 0.35)';
  ctx.lineWidth = 2.6;
  [0.43, 0.57, 0.22, 0.78].forEach((u) => {
    ctx.beginPath();
    ctx.moveTo(S * u, S * 0.28);
    ctx.lineTo(S * u, S * 0.94);
    ctx.stroke();
  });

  // Crisp stitched cuff hem line
  ctx.strokeStyle = 'rgba(38, 36, 42, 0.75)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(0, S - 10);
  ctx.lineTo(S, S - 10);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Multi-Panel Cream Leather Sneaker Texture (`256x256`) so toe-cap, quarter & vamp seams
 * read cleanly on a single sculpted shoe-last mesh without blocky LEGO boxes!
 */
function createSneakerUpperTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#ebe9df';
  ctx.fillRect(0, 0, S, S);

  // Subtle warm-grey panel contrast on heel counter & quarter overlay
  ctx.fillStyle = '#dfe0d6';
  ctx.fillRect(0, S * 0.12, S * 0.26, S * 0.88);
  ctx.fillRect(S * 0.74, S * 0.12, S * 0.26, S * 0.88);

  // Fine architectural sneaker panel ink lines (toe cap curve + quarter overlay)
  ctx.strokeStyle = 'rgba(42, 40, 48, 0.68)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  // Molded toe-box seam (`u ~ 0.36..0.64`)
  ctx.moveTo(S * 0.34, S * 0.88);
  ctx.quadraticCurveTo(S * 0.50, S * 0.58, S * 0.66, S * 0.88);
  // Quarter collar panel lines
  ctx.moveTo(S * 0.26, S * 0.14);
  ctx.lineTo(S * 0.32, S * 0.86);
  ctx.moveTo(S * 0.74, S * 0.14);
  ctx.lineTo(S * 0.68, S * 0.86);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ============================================================================
// PARAMETRIC ANATOMICAL & GARMENT SCULPTING FUNCTIONS (ZERO PRIMITIVE SEAMS!)
// ============================================================================

/**
 * 1. SINGLE SEAMLESS SCULPTED HEAD + FACIAL BONE STRUCTURE + 3D NOSE + LIPS + NECK
 * (`SkinnedMesh` bound to `[chestBone, neckBone, headBone]` in `chestGroup` local space!)
 *
 * Sculpted anatomical landmarks visible from every angle (`step_10`, `step_8`, `step_24`):
 * - Clavicle & suprasternal collar base (`v = 0.00..0.14`)
 * - Slender cylindrical-conical `sternocleidomastoid` neck (`v = 0.14..0.33`)
 * - Sharp submental under-jaw tuck + crisp mandible jawline & gonial jaw corner (`v = 0.33..0.46`)
 * - Sculpted chin (`mentum`), labiomental crease, lower & upper lips, philtrum (`v = 0.36..0.52`)
 * - Integrated 3D human nose: glabella dip, slender bridge, upturned nasal tip & alar wings (`v = 0.49..0.66`)
 * - Zygomatic cheekbones, concave orbital eye sockets & supraorbital brow ridge (`v = 0.54..0.76`)
 * - Natural human cranium & occipital skull curve (`v = 0.76..1.00`)
 */
function createSculptedHeadAndNeckGeo(
  neckY: number,
  neckZ: number,
  headRelY: number,
  headRelZ: number
): THREE.BufferGeometry {
  const radSegs = 64;
  const hSegs = 54;
  const headCenterY = neckY + headRelY; // ~0.398 in chestGroup space
  const headCenterZ = neckZ + headRelZ; // ~0.014 in chestGroup space

  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= hSegs; iv++) {
    const v = iv / hSegs;

    for (let iu = 0; iu <= radSegs; iu++) {
      const u = iu / radSegs;
      // `theta = 0` at Front Center (`+Z`), `+PI/2` at Left (`+X`), `+-PI` at Back (`-Z`)
      const theta = (u - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const absTheta = Math.abs(theta);

      let x = 0;
      let y = 0;
      let z = 0;

      if (v <= 0.33) {
        // --- A. Tucked Neck Base -> Slender Anatomical Neck -> Submental Jaw Base ---
        const nt = v / 0.33; // 0 = base tucked cleanly inside T-shirt chest -> 1 = under-jaw/occipital base
        const rx = 0.033 + safePow(nt, 2.6) * 0.0085;
        const rz = 0.035 + safePow(nt, 2.6) * 0.0115;

        // Subtle sternocleidomastoid side-front tendon relief
        const scm = gauss1(absTheta - 0.62, 0.32) * Math.sin(nt * Math.PI) * 0.0026;
        // Slight natural forward cervical curve
        const neckCenterZ = neckZ + nt * 0.006;
        const neckBaseY = neckY - 0.038;
        const neckTopY = headCenterY - 0.072;

        x = (rx + scm) * sinT;
        y = THREE.MathUtils.lerp(neckBaseY, neckTopY, nt);
        z = neckCenterZ + (rz + scm) * cosT;
      } else {
        // --- B. Sculpted Human Head, Jawline, Cheekbones, Eye Sockets, Nose & Lips ---
        const ht = (v - 0.33) / 0.67; // 0 = submental/neck junction -> 1 = top of cranium
        // Latitude `phi` from `-0.44*PI` (open bottom into neck) to `+0.50*PI` (closed crown)
        const phi = THREE.MathUtils.lerp(-Math.PI * 0.43, Math.PI * 0.5, ht);
        const cosPhi = Math.cos(phi);
        const sinPhi = Math.sin(phi);

        // Base human cranial dimensions (`width ~ 0.162m, height ~ 0.204m, depth ~ 0.184m`)
        let rx = 0.081 * cosPhi;
        let ry = 0.102 * sinPhi;
        let rz = (cosT >= 0 ? 0.091 : 0.094) * cosPhi;

        // Smooth transition right at `ht = 0` so neck-to-jaw/occiput is 100% C1 seamless!
        const neckBlend = Math.exp(-safePow(ht / 0.085, 2.0));
        if (neckBlend > 0.001) {
          const targetRx = 0.0415;
          const targetRz = 0.0465;
          rx = THREE.MathUtils.lerp(rx, targetRx, neckBlend);
          rz = THREE.MathUtils.lerp(rz, targetRz, neckBlend);
          ry = THREE.MathUtils.lerp(ry, -0.072, neckBlend);
        }

        const faceMask = cosT > 0 ? safePow(cosT, 0.65) : 0;

        // 1. Lower Face Taper, Mandible Jawline & Gonial Jaw Corner (`sinPhi < 0.05`)
        if (sinPhi < 0.12 && ht > 0.04) {
          const jawT = THREE.MathUtils.clamp((0.12 - sinPhi) / 0.95, 0, 1);
          // Narrow lower face toward chin while preserving crisp gonial jaw corner at `absTheta ~ 1.25`
          const frontNarrow = cosT > 0 ? safePow(cosT, 1.4) * 0.22 : 0.14;
          rx *= 1.0 - safePow(jawT, 1.25) * (0.20 + frontNarrow);

          // Gonial mandible corner accent (`absTheta ~ 1.18, sinPhi ~ -0.34`, visible in `step_8` & `step_10`!)
          const gonial = gauss2(absTheta - 1.18, sinPhi + 0.34, 0.34, 0.22);
          rx += gonial * 0.0055;
          ry -= gonial * 0.0045;

          // Flatter stylized-realistic human front cheek/jaw plane
          if (cosT > 0.25) {
            rz *= 1.0 - jawT * 0.06;
          }
        }

        // 2. Sculpted Chin (`mentum` at `theta = 0, sinPhi ~ -0.66`) & Labiomental Groove (`sinPhi ~ -0.50`)
        const chinLobe = gauss2(theta, sinPhi + 0.66, 0.30, 0.16);
        rz += chinLobe * 0.0105;
        ry -= chinLobe * 0.0035;

        const labioGroove = gauss2(theta, sinPhi + 0.51, 0.26, 0.075);
        rz -= labioGroove * 0.0042;

        // 3. Subtle Sculpted Lower & Upper Lips + Philtrum (`step_8.png` profile!)
        const lowerLip = gauss2(theta, sinPhi + 0.42, 0.22, 0.065);
        const upperLip = gauss2(theta, sinPhi + 0.32, 0.24, 0.065);
        const mouthPart = gauss2(theta, sinPhi + 0.37, 0.23, 0.028);
        rz += lowerLip * 0.0052 + upperLip * 0.0062 - mouthPart * 0.0038;

        // 4. INTEGRATED 3D HUMAN NOSE (Glabella dip -> Dorsum bridge -> Upturned tip -> Alar nostrils!)
        const glabellaDip = gauss2(theta, sinPhi - 0.22, 0.20, 0.10);
        const noseBridge = gauss2(theta, sinPhi - 0.04, 0.105, 0.16);
        const noseTip = gauss2(theta, sinPhi + 0.13, 0.115, 0.105);
        const alarLeft = gauss2(theta - 0.135, sinPhi + 0.16, 0.075, 0.070);
        const alarRight = gauss2(theta + 0.135, sinPhi + 0.16, 0.075, 0.070);
        const subnasale = gauss2(theta, sinPhi + 0.23, 0.14, 0.060);

        const noseProj =
          -glabellaDip * 0.0032 +
          noseBridge * 0.0115 +
          noseTip * 0.0215 +
          (alarLeft + alarRight) * 0.0075 -
          subnasale * 0.0025;
        rz += noseProj * (cosT > 0 ? 1 : 0);
        // Upturned cute-realistic nasal tip lift (`step_8.png`!)
        ry += noseTip * 0.0038;

        // 5. Concave Orbital Eye Sockets (`theta ~ +-0.44, sinPhi ~ +0.08`) & Supraorbital Brow Arch (`sinPhi ~ +0.25`)
        const leftSocket = gauss2(theta - 0.44, sinPhi - 0.08, 0.22, 0.13);
        const rightSocket = gauss2(theta + 0.44, sinPhi - 0.08, 0.22, 0.13);
        rz -= (leftSocket + rightSocket) * 0.0068;

        const leftBrowArch = gauss2(theta - 0.43, sinPhi - 0.24, 0.26, 0.09);
        const rightBrowArch = gauss2(theta + 0.43, sinPhi - 0.24, 0.26, 0.09);
        rz += (leftBrowArch + rightBrowArch) * 0.0048;

        // 6. Zygomatic Cheekbones (`theta ~ +-0.72, sinPhi ~ -0.08`) & Temporal Side Planes (`theta ~ +-1.15`)
        const leftCheekbone = gauss2(theta - 0.70, sinPhi + 0.07, 0.28, 0.16);
        const rightCheekbone = gauss2(theta + 0.70, sinPhi + 0.07, 0.28, 0.16);
        rx += (leftCheekbone + rightCheekbone) * 0.0046;
        rz += (leftCheekbone + rightCheekbone) * 0.0042;

        // Clean temporal flat-plane subtly narrowing above ears (`absTheta ~ 1.35, sinPhi ~ 0.18`)
        const templePlane = gauss2(absTheta - 1.35, sinPhi - 0.18, 0.34, 0.26);
        rx -= templePlane * 0.0040;

        // 7. Natural Occipital Back-of-Skull Curve (`absTheta > 2.1, sinPhi ~ 0.05`, `step_8.png`)
        const occiput = gauss2(absTheta - Math.PI, sinPhi - 0.06, 0.85, 0.36);
        rz += occiput * 0.0065; // Note: `cosT < 0`, so larger `rz` pushes `-Z` backward!

        // Gentle flat-front facial plane harmony so features sit cleanly
        if (faceMask > 0 && sinPhi > -0.35 && sinPhi < 0.35) {
          rz -= faceMask * 0.003;
        }

        const forwardShift = (1.0 - neckBlend) * headRelZ;
        x = rx * sinT;
        y = headCenterY + ry;
        z = neckZ + forwardShift + rz * cosT;
      }

      positions.push(x, y, z);
      uvs.push(u, v);

      // Smooth 3-bone skinning: `0 = chestBone`, `1 = neckBone`, `2 = headBone`
      let wChest = 0;
      let wNeck = 0;
      let wHead = 0;
      if (v < 0.16) {
        const t = v / 0.16;
        wChest = 1.0 - THREE.MathUtils.smoothstep(t, 0.0, 1.0);
        wNeck = 1.0 - wChest;
      } else if (v < 0.37) {
        const t = (v - 0.16) / 0.21;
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
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted Anatomical Human Ear Geometry (C-shaped helix rim, antihelix, tragus & earlobe,
 * plus recessed concha bowl — matches `step_8.png`, `step_10.png` & `step_24.png`!).
 */
function createSculptedEarGeo(side: -1 | 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 16, 14);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    // Taper lower earlobe (`ny < 0`) slightly narrower than upper pinna (`ny > 0`)
    const pinnaW = ny > 0 ? 0.0135 : 0.0135 * (1.0 - safePow(-ny, 1.4) * 0.28);
    let x = nx * 0.0085;
    let y = ny * 0.0235;
    let z = nz * pinnaW;

    // Concave inner concha bowl on outward-facing side (`side * nx > 0.25`) surrounded by raised helix rim!
    const radial2D = Math.hypot(ny * 0.85, nz);
    if (nx * side > 0.15 && radial2D < 0.72) {
      const bowl = (0.72 - radial2D) / 0.72;
      x -= side * bowl * 0.0052;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 2. SINGLE UNIFIED SCULPTED HAIRSTYLE (`createSculptedHairMassGeo`):
 * Continuous crown + asymmetric swept forehead fringe locks (with off-center left V-part &
 * 3D strand ridges) + preauricular sideburn tabs + arched ear cutouts + softly fluted rounded nape bob!
 * Zero separate forehead ovals -> ZERO internal black outline circles!
 */
function createSculptedHairMassGeo(): THREE.BufferGeometry {
  const radSegs = 72;
  const vSegs = 34;
  const positions: number[] = [];
  const indices: number[] = [];

  /**
   * Computes the exact sculpted 360-deg lower border `yBottom(theta)` & radial thickness of the hair shell:
   * - `theta = 0` is Front Center (`+Z`), `+PI/2` is Left (`+X`), `+-PI` is Back (`-Z`).
   */
  const evalHairBorder = (theta: number): { yBot: number; flareR: number; strandRidge: number } => {
    const absT = Math.abs(theta);

    // Default crown/nape baseline
    let yBot = 0.042;
    let flareR = 0.0;
    let strandRidge = 0.0;

    if (absT <= 0.96) {
      // --- Front Asymmetric Swept Forehead Fringe (`step_10.png`!) ---
      // Base hairline sits cleanly ABOVE the eyebrows (`y = +0.030`), around `y = +0.040..+0.056`
      yBot = 0.041 + 0.005 * Math.cos(theta * 2.2);

      // Signature off-center left V-part notch (`theta ~ +0.34`, Character's Left / viewer's right!)
      const partNotch = gauss1(theta - 0.34, 0.13);
      yBot += partNotch * 0.022;

      // Subtle sculpted lock tips & strand flutes sweeping across forehead (3 natural locks, NOT spheres!)
      const lock1 = gauss1(theta + 0.48, 0.16);
      const lock2 = gauss1(theta + 0.05, 0.20);
      const lock3 = gauss1(theta - 0.62, 0.16);
      yBot -= lock1 * 0.006 + lock2 * 0.007 + lock3 * 0.005;
      strandRidge = (lock1 + lock2 * 1.15 + lock3) * 0.0045 - partNotch * 0.003;
    } else if (absT <= 1.34) {
      // --- Neat Tapered Preauricular Sideburn Locks in Front of Ears (`step_8.png` & `step_24.png`!) ---
      const st = (absT - 0.96) / 0.38; // 0 -> 1
      const tabDip = Math.sin(st * Math.PI);
      yBot = 0.038 - tabDip * 0.052; // Dips down to `y = -0.014` cleanly in front of ear tragus!
      strandRidge = tabDip * 0.0035;
    } else if (absT <= 1.84) {
      // --- Clean Arch UP and OVER the Sculpted Human Ear (`step_8.png` & `step_10.png`!) ---
      const et = (absT - 1.34) / 0.50; // 0 -> 1
      const earArch = Math.sin(et * Math.PI);
      yBot = 0.018 + earArch * 0.018 - et * 0.055; // Arches to `+0.026` over ear, then drops behind ear!
    } else {
      // --- Softly Gathered Rounded Short Nape Bob (`step_8.png` & `step_18.png`!) ---
      const bt = (absT - 1.84) / (Math.PI - 1.84); // 0 behind ear -> 1 center back nape
      const smoothBack = THREE.MathUtils.smoothstep(bt, 0, 1);
      yBot = THREE.MathUtils.lerp(-0.037, -0.076, smoothBack) + Math.cos((theta - Math.PI) * 5.0) * 0.0025;
      flareR = smoothBack * 0.0085;
      strandRidge = Math.cos((theta - Math.PI) * 7.0) * 0.0018 * smoothBack;
    }

    return { yBot, flareR, strandRidge };
  };

  const yCrown = 0.112;

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = sculpted lower hair border -> 1 = top crown apex
    // Add subtle crown center-part groove near top (`v > 0.7`)
    for (let iu = 0; iu <= radSegs; iu++) {
      const u = iu / radSegs;
      const theta = (u - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const { yBot, flareR, strandRidge } = evalHairBorder(theta);

      // Smooth dome profile from `y = yBot` (`v = 0`) up to `y = yCrown` (`v = 1`)
      const y = THREE.MathUtils.lerp(yBot, yCrown, Math.sin(v * Math.PI * 0.5));

      // Normalized height on cranium `[-1..+1]` to wrap snugly outside the sculpted skull (`rx=0.081, rz=0.094`)
      const ny = THREE.MathUtils.clamp((y - 0.004) / 0.108, -0.96, 1.0);
      const domeHoriz = Math.sqrt(Math.max(0, 1.0 - ny * ny));

      // Taper hair thickness neatly right at `v = 0` (`tipTaper`) so bangs & sideburns sit flush against skin!
      const borderTaper = THREE.MathUtils.smoothstep(v, 0.0, 0.14);
      const loftVolume = Math.sin(v * Math.PI) * 0.0065;
      const shellOffset = 0.0045 + borderTaper * 0.0055 + loftVolume;

      const rx = (0.0825 + shellOffset + flareR * (1.0 - v * 0.65) + strandRidge * (1.0 - v * 0.5)) * domeHoriz;
      const baseRz = cosT >= 0 ? 0.0925 : 0.100;
      const rz = (baseRz + shellOffset + flareR * (1.0 - v * 0.55) + strandRidge * (1.0 - v * 0.5)) * domeHoriz;

      const x = rx * sinT;
      const z = -0.003 + rz * cosT;

      positions.push(x, y, z);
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
  // Ensure outward-pointing normals (`crown` at `v = 1` should have `+Y` normal)
  const norm = geo.attributes.normal;
  const topIdx = vSegs * stride;
  if (norm.getY(topIdx) < 0) {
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
 * Sculpted Gathered Chignon / Odango Bun Geometry (`step_10.png`, `step_8.png`, `step_18.png`):
 * Softly fluted organic hair pillow that nestles directly into the upper-back crown!
 */
function createSculptedChignonBunGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 20, 16);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    const ang = Math.atan2(nz, nx);
    // Subtle gathered hair twist flutes radiating from the hairband base (`ny = -1`)
    const flute = Math.cos(ang * 5.0 + ny * 1.4) * 0.035 * (1.0 - Math.abs(ny) * 0.5);
    // Slightly tapered root (`ny < 0`) so it tucks cleanly inside the red hairband!
    const rootTaper = ny < 0 ? 1.0 - safePow(-ny, 1.5) * 0.22 : 1.0;

    const rx = 0.043 * rootTaper * (1.0 + flute);
    const ry = 0.036;
    const rz = 0.044 * rootTaper * (1.0 + flute);
    pos.setXYZ(i, nx * rx, ny * ry, nz * rz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper evaluating the exact 3D surface `(x, y, z)` of the Slender Draped T-Shirt Torso
 * in `chestGroup` local space (`t = 0` at loose bottom hem `y = -0.175`, `t = 1` at crew-neck collar `y = +0.238`)!
 * Used BOTH to generate `createSculptedTShirtGeo` AND to wrap the flat yellow messenger strap
 * `+0.005m` cleanly over the exact shoulder/chest/back contour with ZERO clipping!
 */
function evalTShirtSurface(u: number, t: number): { x: number; y: number; z: number } {
  const theta = (u - 0.5) * Math.PI * 2; // 0 = +Z front, +PI/2 = +X left, +-PI = -Z back
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const absSin = Math.abs(sinT);

  const yBottom = -0.172;
  const yTop = 0.238;

  // Natural sloping human clavicle/trapezius shoulder line (`t > 0.87`):
  // Outer shoulder acromion (`|sinT| = 1`, `t = 0.87`) sits at `y = 0.200`, sloping smoothly
  // up at ~24 deg to the crew-neck collar rim (`t = 1.0`, `y = 0.234`)!
  let y = THREE.MathUtils.lerp(yBottom, yTop, t);
  if (t > 0.87) {
    const st = (t - 0.87) / 0.13;
    y -= (1.0 - st * 0.35) * absSin * 0.014;
    // Crew-neck front scoop (`cosT > 0` dips slightly lower at front collarbone than back nape!)
    if (cosT > 0) {
      y -= safePow(st, 1.3) * safePow(cosT, 1.5) * 0.018;
    }
  }

  // Slender, graceful human torso widths (`messenger.abeto.co` `step_10.png` & `step_22.png`!):
  let hw: number;
  let hd: number;
  if (t < 0.87) {
    const wt = t / 0.87;
    const waistDip = Math.sin(wt * Math.PI) * 0.009;
    hw = THREE.MathUtils.lerp(0.144, 0.126, wt) - waistDip;
    hd = THREE.MathUtils.lerp(0.102, 0.082, wt) - waistDip * 0.6;
  } else {
    const ct = (t - 0.87) / 0.13;
    const smoothCollar = safePow(ct, 1.15);
    hw = THREE.MathUtils.lerp(0.126, 0.047, smoothCollar);
    hd = THREE.MathUtils.lerp(0.082, 0.046, smoothCollar);
  }

  // Subtle anatomical chest/pectoral & shoulder-blade volume + soft organic fabric drape folds at hem!
  const chestCurve =
    cosT > 0 ? Math.sin(THREE.MathUtils.clamp((t - 0.35) / 0.48, 0, 1) * Math.PI) * safePow(cosT, 1.2) * 0.010 : 0;
  const drapeFolds =
    (1.0 - THREE.MathUtils.smoothstep(t, 0.0, 0.62)) *
    (Math.sin(theta * 5.0 + 0.4) * 0.0038 + Math.cos(theta * 3.0 - 0.6) * 0.0026);
  // Subtle raised crew-neck collar rib welt right at `t > 0.94`
  const collarWelt = t > 0.94 ? Math.sin(((t - 0.94) / 0.06) * Math.PI) * 0.0025 : 0;

  const x = (hw + drapeFolds + collarWelt) * sinT;
  const z = 0.006 + (hd + chestCurve + drapeFolds + collarWelt) * cosT;
  return { x, y, z };
}

/**
 * 3. HARDWARE-SKINNED DRAPED T-SHIRT TORSO (`SkinnedMesh` bound to `[pelvisBone, lumbarBone, chestBone]`)
 */
function createSculptedTShirtGeo(): THREE.BufferGeometry {
  const radSegs = 56;
  const hSegs = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= hSegs; iv++) {
    const t = iv / hSegs; // 0 = bottom hem -> 1 = crew-neck collar
    for (let iu = 0; iu <= radSegs; iu++) {
      const u = iu / radSegs;
      const { x, y, z } = evalTShirtSurface(u, t);
      positions.push(x, y, z);
      uvs.push(u, t);

      // Skin across `0 = pelvisBone`, `1 = lumbarBone`, `2 = chestBone` so waist & hem follow hips!
      let wPelvis = 0;
      let wLumbar = 0;
      let wChest = 0;
      if (t < 0.28) {
        const k = t / 0.28;
        wPelvis = 1.0 - THREE.MathUtils.smoothstep(k, 0.0, 1.0);
        wLumbar = 1.0 - wPelvis;
      } else if (t < 0.56) {
        const k = (t - 0.28) / 0.28;
        wChest = THREE.MathUtils.smoothstep(k, 0.0, 1.0);
        wLumbar = 1.0 - wChest;
      } else {
        wChest = 1.0;
      }
      skinIndices.push(0, 1, 2, 0);
      skinWeights.push(wPelvis, wLumbar, wChest, 0);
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
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 4. FLAT WOVEN CANVAS CROSSBODY STRAP (`width = 0.026m, thickness = 0.006m`)
 * Sampled directly outside `evalTShirtSurface` so it hugs the right shoulder, diagonal chest,
 * left hip, and diagonal back with ZERO clipping (`step_10.png`, `step_8.png`, `step_18.png`)!
 */
function createFlatCrossbodyStrapGeo(): THREE.BufferGeometry {
  // Key `(u, t)` waypoints around `evalTShirtSurface`:
  // `u = 0.25` is Right Shoulder (`-X`), `u = 0.50` is Front Center (`+Z`),
  // `u = 0.75` is Left Hip (`+X`), `u = 0.00 / 1.00` is Back Center (`-Z`).
  const uvWaypoints: [number, number, number][] = [
    [0.27, 0.90, 0.007], // Top of right clavicle/shoulder (`-X`)
    [0.37, 0.78, 0.006], // Upper-right front chest
    [0.50, 0.56, 0.006], // Mid-front sternum crossing
    [0.63, 0.32, 0.007], // Lower-left front ribs
    [0.74, 0.13, 0.012], // Front mouth of yellow hip satchel (`+X`)
    [0.77, 0.12, 0.012], // Rear mouth of yellow hip satchel (`+X`)
    [0.90, 0.36, 0.006], // Lower-left back
    [1.02, 0.58, 0.006], // Mid-back spine crossing
    [1.15, 0.80, 0.006]  // Upper-right shoulder blade back to `0.27 + 1.0`
  ];

  const pathPts = uvWaypoints.map(([uw, tw, lift]) => {
    const uWrapped = ((uw % 1) + 1) % 1;
    const p = evalTShirtSurface(uWrapped, tw);
    const outX = p.x;
    const outZ = p.z - 0.006;
    const rLen = Math.hypot(outX, outZ) || 1;
    const ny = tw > 0.84 ? 0.55 : 0.08;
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
  const halfW = 0.0135; // 2.7cm wide flat woven strap
  const halfT = 0.0032; // 6.4mm crisp canvas thickness

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const s = i / segs;
    const pt = curve.getPointAt(s);
    const tang = curve.getTangentAt(s).normalize();

    // Outward normal from torso centerline `(0, pt.y, 0.006)` so the flat face of the strap always lies flush!
    const radial = new THREE.Vector3(pt.x, (pt.y - 0.14) * 0.45, pt.z - 0.006).normalize();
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

/**
 * Sleek Sculpted Rounded-Trapezoid Messenger Satchel (`step_10.png` & `step_8.png`):
 * Contoured slightly inward against the hip, wider near the lower base than the top mouth!
 */
function createSculptedSatchelGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 20, 16);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    // Superellipsoid soft-box courier pouch (`height ~ 0.148m, depth ~ 0.106m, thickness ~ 0.048m`)
    const sx = Math.sign(nx) * safePow(Math.abs(nx), 0.72);
    const sy = Math.sign(ny) * safePow(Math.abs(ny), 0.76);
    const sz = Math.sign(nz) * safePow(Math.abs(nz), 0.74);

    // Subtle courier-bag trapezoid taper (slightly fuller near bottom `ny < 0` than top `ny > 0` — `step_10.png`!)
    const trapZ = 0.050 * (1.0 - ny * 0.14);
    const trapX = 0.024 * (1.0 - ny * 0.10);
    // Slight inward hip-hugging curve along `ny`
    const hipCurve = -ny * ny * 0.005;

    pos.setXYZ(i, sx * trapX + hipCurve, sy * 0.064, sz * trapZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 5. CONTINUOUS SCULPTED RELAXED SHORT SLEEVE (`createSculptedRelaxedSleeveGeo`)
 * One seamless mesh in `shoulder` local space: smooth spherical deltoid head centered at `(0,0,0)`
 * (so 90-deg rowing/casting rotation NEVER puffs above the T-shirt clavicle!) flowing into a
 * natural relaxed T-shirt sleeve bell with inward-folded cuff wall — ZERO separate shoulder ball!
 */
function createSculptedRelaxedSleeveGeo(side: -1 | 1): THREE.BufferGeometry {
  const radSegs = 28;
  const lenSegs = 18;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let il = 0; il <= lenSegs; il++) {
    const s = il / lenSegs;
    let cz: number;
    let rx: number;
    let ry: number;
    let isCapOrTurn = false;

    if (s < 0.28) {
      // Smooth spherical deltoid cap centered around `(0, 0, 0)` (`cz = -0.038 -> 0.0`)
      isCapOrTurn = true;
      const capAng = (1.0 - s / 0.28) * Math.PI * 0.5; // PI/2 at closed pole -> 0 at `z = 0`
      const cosCap = Math.cos(capAng);
      cz = -Math.sin(capAng) * 0.038;
      rx = 0.0385 * cosCap;
      ry = 0.0405 * cosCap;
    } else if (s <= 0.86) {
      // Relaxed flared T-shirt short-sleeve bell (`z = 0.0 -> 0.132m`, `step_10.png` & `step_8.png`!)
      const bt = (s - 0.28) / 0.58;
      cz = bt * 0.132;
      rx = THREE.MathUtils.lerp(0.0385, 0.0445, safePow(bt, 0.85));
      ry = THREE.MathUtils.lerp(0.0405, 0.0465, safePow(bt, 0.85));
    } else {
      // Clean inward cuff lip (`z = 0.132 -> 0.118`) hugging the bare bicep with zero gap!
      isCapOrTurn = true;
      const turnT = (s - 0.86) / 0.14;
      cz = 0.132 - turnT * 0.014;
      rx = THREE.MathUtils.lerp(0.0445, 0.0265, turnT);
      ry = THREE.MathUtils.lerp(0.0465, 0.0280, turnT);
    }

    for (let ir = 0; ir <= radSegs; ir++) {
      const a = (ir / radSegs) * Math.PI * 2;
      const drapeWave = !isCapOrTurn ? Math.sin(a * 3.0 + side * 0.5) * 0.0014 : 0;
      const px = (rx + drapeWave) * Math.cos(a);
      const py = (ry + drapeWave) * Math.sin(a);
      positions.push(px, py, cz);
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
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 6. HARDWARE-SKINNED SEAMLESS ANATOMICAL BARE ARM (`[shoulderBone, forearmBone, wristBone]`)
 * Continuous sculpted mesh from inside the sleeve (`z = 0.075m`) -> bicep/tricep ->
 * bony `olecranon` elbow & cubital fossa -> `brachioradialis` forearm muscle belly ->
 * slender oval wrist with subtle ulnar styloid bone! Zero joint spheres, zero seams!
 */
function createSkinnedAnatomicalArmGeo(
  side: -1 | 1,
  upperArmLen: number,
  forearmLen: number
): THREE.BufferGeometry {
  const radSegs = 26;
  const lenSegs = 28;
  const zStart = 0.072; // Tucked deep inside short sleeve
  const zEnd = upperArmLen + forearmLen + 0.008; // Overlaps seamlessly into sculpted palm base

  const positions: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let il = 0; il <= lenSegs; il++) {
    const s = il / lenSegs;
    const z = THREE.MathUtils.lerp(zStart, zEnd, s);
    // `uArm = 0` at shoulder, `1.0` at elbow (`upperArmLen`), `2.0` at wrist (`upperArmLen + forearmLen`)
    const elbowRel = (z - upperArmLen) / forearmLen;

    let rx = 0.026;
    let ry = 0.028;
    let yOffset = 0;
    let xOffset = 0;

    if (z <= upperArmLen) {
      // Upper arm: deltoid insertion -> slender bicep/tricep -> slight distal humeral epicondyle width at elbow
      const ut = (z - zStart) / (upperArmLen - zStart); // 0 -> 1 at elbow
      const bicepCurve = Math.sin(ut * Math.PI) * 0.0025;
      const epicondyle = gauss1(ut - 0.98, 0.14) * 0.0022;
      rx = THREE.MathUtils.lerp(0.0275, 0.0235, ut) + epicondyle;
      ry = THREE.MathUtils.lerp(0.0295, 0.0240, ut) + bicepCurve;
    } else {
      // Forearm: fuller `brachioradialis` muscle belly (`elbowRel ~ 0.22`), tapering gracefully to a
      // slender flattened oval human wrist (`rx = 0.0195, ry = 0.0145`)!
      const ft = THREE.MathUtils.clamp(elbowRel, 0, 1.05);
      const forearmMuscle = gauss1(ft - 0.22, 0.24) * 0.0046;
      rx = THREE.MathUtils.lerp(0.0245, 0.0192, safePow(ft, 0.85)) + forearmMuscle;
      ry = THREE.MathUtils.lerp(0.0240, 0.0142, safePow(ft, 0.90)) + forearmMuscle * 0.85;
      xOffset = side * forearmMuscle * 0.22;
    }

    // Anatomical `olecranon` bony elbow tip on `-Y` posterior side & cubital crease on `+Y` anterior side!
    const elbowProx = gauss1(z - upperArmLen, 0.028);
    // Subtle ulnar styloid wrist bone bump at `z ~ upperArmLen + forearmLen - 0.012`
    const wristBoneProx = gauss1(z - (upperArmLen + forearmLen - 0.012), 0.016);

    for (let ir = 0; ir <= radSegs; ir++) {
      const a = (ir / radSegs) * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);

      // Pointed olecranon elbow bone at `sinA ~ -1` (`-Y`), gentle cubital contour at `sinA ~ +1` (`+Y`)
      const olecranon =
        elbowProx * (sinA < 0 ? safePow(-sinA, 2.2) * 0.0042 : -safePow(sinA, 2.0) * 0.0012);
      // Ulnar styloid bump on outer wrist (`cosA * side > 0`)
      const ulnaBump = wristBoneProx * (cosA * side > 0.3 ? safePow(cosA * side, 2.0) * 0.0022 : 0);

      const px = xOffset + (rx + ulnaBump) * cosA;
      const py = yOffset + ry * sinA - (sinA < 0 ? olecranon : -olecranon);
      positions.push(px, py, z);

      // Wide silky-smooth skinning across `0 = shoulderBone`, `1 = forearmBone`, `2 = wristBone`:
      const elbowBlend = THREE.MathUtils.smoothstep(z, upperArmLen - 0.052, upperArmLen + 0.052);
      const wristBlend = THREE.MathUtils.smoothstep(
        z,
        upperArmLen + forearmLen - 0.024,
        upperArmLen + forearmLen + 0.008
      );
      const wShoulder = 1.0 - elbowBlend;
      const wForearm = elbowBlend * (1.0 - wristBlend);
      const wWrist = elbowBlend * wristBlend;

      skinIndices.push(0, 1, 2, 0);
      skinWeights.push(wShoulder, wForearm, wWrist, 0);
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
 * Sculpted Tapered Phalanx Finger / Thumb Mesh (3-joint anatomical curve & nail-tip taper!)
 */
function createSculptedFingerGeo(
  length: number,
  baseRadius: number,
  curlAngle: number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -Math.sin(curlAngle * 0.25) * length * 0.36, length * 0.38),
    new THREE.Vector3(
      0,
      -Math.sin(curlAngle * 0.65) * length * 0.68,
      length * 0.38 + Math.cos(curlAngle * 0.55) * length * 0.34
    ),
    new THREE.Vector3(
      0,
      -Math.sin(curlAngle) * length * 0.92,
      length * 0.38 + Math.cos(curlAngle * 0.55) * length * 0.34 + Math.cos(curlAngle) * length * 0.28
    )
  ]);

  const segs = 10;
  const radSegs = 8;
  const geo = new THREE.TubeGeometry(curve, segs, baseRadius, radSegs, false);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(uv.getX(i), 0, 1);
    const center = curve.getPointAt(t);
    // Subtle PIP knuckle swell at `t ~ 0.42`, smooth taper to delicate fingertip (`0.58 * baseRadius`)
    const knuckle = gauss1(t - 0.42, 0.14) * 0.08;
    const tipRound = t > 0.88 ? Math.cos(((t - 0.88) / 0.12) * Math.PI * 0.48) : 1.0;
    const scale = (1.0 - t * 0.34 + knuckle) * tipRound;
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * scale,
      center.y + (pos.getY(i) - center.y) * scale * 0.92,
      center.z + (pos.getZ(i) - center.z) * scale
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 7. DETAILED ANATOMICAL 5-FINGERED HUMAN HAND (`buildAnatomicalHandGroup`)
 * Sculpted metacarpal palm with `thenar` thumb muscle pad + 5 individual tapered human fingers
 * (thumb, index, middle, ring, pinky) — ZERO LEGO box mitts!
 */
function buildAnatomicalHandGroup(side: -1 | 1, skinMat: THREE.Material): THREE.Group {
  const wrist = new THREE.Group();
  const thumbDir = -side; // Inner/medial thumb side

  // Sculpted Anatomical Metacarpal Palm (`z = -0.004..+0.044m`):
  // Narrow oval at wrist (`rx = 0.019m, ry = 0.013m`), widening smoothly to knuckles (`rx = 0.022m, ry = 0.011m`)
  // with arched dorsum (`+Y`), concave palm hollow (`-Y`), and plump `thenar` thumb-base muscle!
  const palmGeo = new THREE.SphereGeometry(1, 16, 14);
  const pPos = palmGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const nx = pPos.getX(i);
    const ny = pPos.getY(i);
    const nz = pPos.getZ(i);
    const zt = (nz + 1) * 0.5; // 0 = wrist base -> 1 = MCP knuckle ridge

    const halfW = THREE.MathUtils.lerp(0.0185, 0.0225, zt);
    const halfH = THREE.MathUtils.lerp(0.0132, 0.0102, zt);
    const thenar =
      nx * thumbDir > 0 && ny < 0.2 ? gauss1(zt - 0.38, 0.32) * (nx * thumbDir) * 0.0045 : 0;
    const palmHollow = ny < -0.2 ? gauss2(nx, zt - 0.55, 0.55, 0.35) * 0.0032 : 0;

    pPos.setXYZ(
      i,
      nx * halfW + thumbDir * thenar * 0.5,
      ny * halfH - thenar * 0.35 + palmHollow,
      0.020 + nz * 0.024
    );
  }
  palmGeo.computeVertexNormals();
  const palmMesh = new THREE.Mesh(palmGeo, skinMat);
  palmMesh.castShadow = true;
  addInkOutline(palmMesh, 0.0019);
  wrist.add(palmMesh);

  // 4 Individual Graduated Human Fingers (Index, Middle, Ring, Pinky) curled naturally around grip!
  const fingerSpecs: [number, number, number, number, number][] = [
    [0.84, 0.033, 0.0046, 1.38, 0.01],  // Index finger
    [0.28, 0.036, 0.0048, 1.44, 0.00],  // Middle finger (longest)
    [-0.28, 0.033, 0.0045, 1.48, -0.01], // Ring finger
    [-0.84, 0.027, 0.0041, 1.54, -0.02]  // Little / pinky finger
  ];

  fingerSpecs.forEach(([latFrac, fLen, fRad, curl, splay]) => {
    const fGeo = createSculptedFingerGeo(fLen, fRad, curl);
    const fMesh = new THREE.Mesh(fGeo, skinMat);
    const fx = thumbDir * latFrac * 0.0138;
    const archY = -Math.abs(latFrac) * 0.0018 + 0.0020;
    const knuckleZ = 0.039 - Math.abs(latFrac) * 0.0030;
    fMesh.position.set(fx, archY, knuckleZ);
    fMesh.rotation.y = thumbDir * splay;
    addInkOutline(fMesh, 0.0014);
    wrist.add(fMesh);
  });

  // Opposable 2-Phalanx Human Thumb emerging from the `thenar` eminence!
  const thumbGroup = new THREE.Group();
  thumbGroup.position.set(thumbDir * 0.0185, -0.0035, 0.014);
  thumbGroup.rotation.y = thumbDir * 0.56;
  thumbGroup.rotation.z = -thumbDir * 0.34;
  const thumbGeo = createSculptedFingerGeo(0.031, 0.0056, 0.68);
  const thumbMesh = new THREE.Mesh(thumbGeo, skinMat);
  addInkOutline(thumbMesh, 0.0017);
  thumbGroup.add(thumbMesh);
  wrist.add(thumbGroup);

  return wrist;
}

/**
 * 8. UNIFIED HARDWARE-SKINNED TAILORED BERMUDA CARGO SHORTS
 * (`SkinnedMesh` bound to `[pelvisBone, leftHipBone, rightHipBone]` in `pelvisGroup` space!)
 *
 * One continuous sculpted garment from waistband -> tailored seat & rise -> A-line pleated
 * left & right short legs with flared folded cuffs + contoured side cargo pockets!
 * Zero cylinder pop at hips when seated or swiveling 360 degrees on the thwart!
 */
function createSkinnedCargoShortsGeo(
  hipX: number,
  hipY: number,
  hipZ: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  // A. Sculpted Pelvis / Hip-Rise Saddle (`pelvis` waistband `y = 0.145` curving smoothly into hip thighs!)
  const waistRadSegs = 36;
  const waistRows = 10;
  for (let ir = 0; ir <= waistRows; ir++) {
    const t = ir / waistRows; // 0 = top waist tucked cleanly inside loose T-shirt -> 1 = seated seat curve
    const y = THREE.MathUtils.lerp(0.135, 0.004, safePow(t, 0.92));
    // Round the bottom seat (`t > 0.72`) smoothly onto the wooden bench
    const seatCap = t > 0.72 ? Math.cos(((t - 0.72) / 0.28) * Math.PI * 0.46) : 1.0;
    const hw = THREE.MathUtils.lerp(0.108, 0.132, safePow(t, 0.65)) * seatCap;
    const hd = THREE.MathUtils.lerp(0.072, 0.090, safePow(t, 0.65)) * seatCap;
    const cz = THREE.MathUtils.lerp(0.016, 0.028, t);

    for (let iu = 0; iu <= waistRadSegs; iu++) {
      const u = iu / waistRadSegs;
      const theta = (u - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const px = hw * sinT;
      const pz = cz + hd * cosT;

      positions.push(px, y, pz);
      uvs.push(u, t * 0.42);

      // Blend sides smoothly toward left/right hip bones near lower rise (`t > 0.45`)
      const legInf = THREE.MathUtils.smoothstep(t, 0.42, 0.95) * THREE.MathUtils.smoothstep(Math.abs(sinT), 0.25, 0.85);
      const wLeft = sinT < 0 ? legInf * 0.45 : 0;
      const wRight = sinT > 0 ? legInf * 0.45 : 0;
      const wPelvis = 1.0 - wLeft - wRight;
      skinIndices.push(0, 1, 2, 0);
      skinWeights.push(wPelvis, wLeft, wRight, 0);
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

  // B. Left & Right Draped Flared Bermuda Short Legs (`side = -1` -> bone `1`, `side = +1` -> bone `2`)
  // Bind pose of `hip` in `pelvisGroup` has `position = (side * hipX, hipY, hipZ)`, identity rotation (`rotation` applied after bind!).
  ([-1, 1] as const).forEach((side) => {
    const boneIdx = side < 0 ? 1 : 2;
    const baseVert = positions.length / 3;
    const legRadSegs = 28;
    const legLenSegs = 14;

    for (let il = 0; il <= legLenSegs; il++) {
      const s = il / legLenSegs;
      const isHemTurn = s > 0.86;
      const axialS = isHemTurn ? 0.86 - ((s - 0.86) / 0.14) * 0.06 : s;
      const lt = axialS / 0.86; // 0 = upper thigh root tucked into pelvis -> 1 = flared knee-top cuff (`z = 0.236m`)

      const cx = side * hipX * THREE.MathUtils.lerp(0.86, 1.0, lt);
      const cy = hipY + (1.0 - lt) * 0.012;
      const cz = hipZ - 0.032 + lt * 0.268;

      // Tailored straight-A-line Bermuda cargo short leg (`messenger.abeto.co` `step_22.png` & `step_8.png`!)
      let rx = THREE.MathUtils.lerp(0.062, 0.068, safePow(lt, 0.85));
      let ry = THREE.MathUtils.lerp(0.062, 0.066, safePow(lt, 0.85));
      if (isHemTurn) {
        const turnT = (s - 0.86) / 0.14;
        rx = THREE.MathUtils.lerp(0.068, 0.042, turnT);
        ry = THREE.MathUtils.lerp(0.066, 0.042, turnT);
      }

      for (let ir = 0; ir <= legRadSegs; ir++) {
        const u = ir / legRadSegs;
        const a = (u - 0.5) * Math.PI * 2;
        const cosA = Math.cos(a); // +1 = top of thigh (`+Y`), -1 = hamstring (`-Y`)
        const sinA = Math.sin(a); // +-1 = inner/outer thigh (`+-X`)

        // Organic fabric pleat & cuff fold waves + subtle outer cargo-pocket relief!
        const foldWave =
          !isHemTurn
            ? lt * (Math.cos(a * 4.0 + side * 0.4) * 0.0032 + Math.sin(a * 2.0) * 0.0022)
            : 0;

        // Sleek tailored side cargo patch pocket + top flap sculpted smoothly on outer thigh (`sinA * side > 0.45`)!
        let pocketRelief = 0;
        if (!isHemTurn && sinA * side > 0.42 && lt > 0.34 && lt < 0.84 && Math.abs(cosA) < 0.62) {
          const pOut = THREE.MathUtils.smoothstep(sinA * side, 0.42, 0.68);
          const pHeight = THREE.MathUtils.smoothstep(0.62 - Math.abs(cosA), 0.0, 0.16);
          const pLen =
            THREE.MathUtils.smoothstep(lt, 0.34, 0.40) *
            THREE.MathUtils.smoothstep(0.84, 0.78, lt);
          // Flap step at upper/proximal edge of pocket (`cosA > 0.24` on outer side)
          const isFlap = cosA > 0.22 ? 1.32 : 1.0;
          pocketRelief = pOut * pHeight * pLen * 0.0115 * isFlap;
        }

        const px = cx + (rx + foldWave + pocketRelief) * sinA;
        const py = cy + (ry + foldWave) * cosA;
        positions.push(px, py, cz);
        uvs.push(u, 0.40 + lt * 0.60);

        const wHip = THREE.MathUtils.smoothstep(lt, 0.0, 0.36);
        const wPelvis = 1.0 - wHip;
        skinIndices.push(0, boneIdx, 0, 0);
        skinWeights.push(wPelvis, wHip, 0, 0);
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
 * 9. HARDWARE-SKINNED ANATOMICAL BARE LOWER LEG (`[hipBone, kneeBone]`)
 * Sculpted kneecap (`patella`), straight anterior `tibia` shinbone, curved posterior
 * `gastrocnemius` calf muscle belly, and slender Achilles tendon + `malleolus` ankle bones!
 * (`step_22.png`, `step_8.png`, `step_18.png`)
 */
function createSkinnedAnatomicalLegGeo(
  side: -1 | 1,
  thighLen: number,
  shinLen: number
): THREE.BufferGeometry {
  const radSegs = 28;
  const lenSegs = 28;
  const zStart = thighLen - 0.085; // Tucked deep inside flared Bermuda cargo short cuff
  const zEnd = thighLen + shinLen - 0.052; // Enters cleanly inside ribbed crew sock

  const positions: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let il = 0; il <= lenSegs; il++) {
    const s = il / lenSegs;
    const z = THREE.MathUtils.lerp(zStart, zEnd, s);
    const shinT = (z - thighLen) / shinLen; // < 0 = distal thigh, 0 = knee joint, 0..0.80 = bare calf -> ankle

    let rx = 0.042;
    let ry = 0.044;

    if (z <= thighLen) {
      // Distal thigh tapering toward femoral condyles at knee
      const kt = (z - zStart) / (thighLen - zStart); // 0 -> 1 at knee
      rx = THREE.MathUtils.lerp(0.047, 0.040, kt);
      ry = THREE.MathUtils.lerp(0.049, 0.041, kt);
    } else {
      // Lower leg: upper calf (`shinT ~ 0.28`) curves out via `gastrocnemius` muscle, then tapers
      // gracefully to a slender bony ankle (`rx = 0.025, ry = 0.028` at `shinT ~ 0.80`)!
      const st = THREE.MathUtils.clamp(shinT / 0.82, 0, 1);
      rx = THREE.MathUtils.lerp(0.039, 0.0245, safePow(st, 0.88));
      ry = THREE.MathUtils.lerp(0.040, 0.0275, safePow(st, 0.88));
    }

    // Anatomical `patella` kneecap (`z ~ thighLen, +Y`) & tibial tuberosity (`shinT ~ 0.09, +Y`)
    const patella = gauss1(z - thighLen, 0.026);
    // Curved `gastrocnemius` calf muscle belly on posterior `-Y` (`shinT ~ 0.28`, `step_22` & `step_18`!)
    const calfBelly = shinT > 0 ? gauss1(shinT - 0.28, 0.20) : 0;
    // Medial & lateral `malleolus` ankle bone bumps near sock cuff (`shinT ~ 0.76`)
    const ankleBone = gauss1(shinT - 0.76, 0.08);

    for (let ir = 0; ir <= radSegs; ir++) {
      const a = (ir / radSegs) * Math.PI * 2;
      const cosA = Math.cos(a); // +-1 = medial/lateral X
      const sinA = Math.sin(a); // +1 = anterior knee/shin (`+Y`), -1 = posterior popliteal/calf (`-Y`)

      const kneeCapRelief =
        patella * (sinA > 0 ? safePow(sinA, 2.0) * 0.0058 : -safePow(-sinA, 1.8) * 0.0032);
      // Calf projects backward (`-Y`) & slightly wider laterally (`step_22.png`!)
      const calfBack = calfBelly * (sinA < 0 ? safePow(-sinA, 1.5) * 0.0115 : 0);
      const calfWide = calfBelly * 0.0042;
      // Crisp anterior `tibia` shin crest (`sinA > 0.5, shinT > 0.08`)
      const shinCrest =
        shinT > 0.06 && sinA > 0.4 ? safePow(sinA, 2.6) * 0.0022 * (1.0 - shinT * 0.4) : 0;
      const malleolus = ankleBone * safePow(Math.abs(cosA), 2.4) * 0.0028;

      const px = (rx + calfWide + malleolus) * cosA + side * calfBelly * 0.0012;
      const py = ry * sinA + (sinA > 0 ? kneeCapRelief + shinCrest : -calfBack + kneeCapRelief);

      positions.push(px, py, z);

      const wKnee = THREE.MathUtils.smoothstep(z, thighLen - 0.032, thighLen + 0.032);
      const wHip = 1.0 - wKnee;
      skinIndices.push(0, 1, 0, 0);
      skinWeights.push(wHip, wKnee, 0, 0);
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
 * Fitted Ribbed Crew Sock Geometry (`z = shinLen - 0.068 .. shinLen + 0.004` along `knee`)
 */
function createRibbedCrewSockGeo(shinLen: number): THREE.BufferGeometry {
  const z0 = shinLen - 0.068;
  const z1 = shinLen + 0.004;
  const h = z1 - z0;
  const geo = new THREE.CylinderGeometry(0.0295, 0.0280, h, 20, 8, false);
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((z - (-h * 0.5)) / h, 0, 1); // 0 = top rib cuff -> 1 = ankle base
    const ang = Math.atan2(y, x);
    // Subtle vertical knit ribs + gentle cuff roll at `t < 0.18`
    const rib = Math.cos(ang * 14.0) * 0.0006;
    const cuffWelt = t < 0.18 ? Math.sin((t / 0.18) * Math.PI) * 0.0016 : 0;
    const ankleFlare = t > 0.72 ? ((t - 0.72) / 0.28) * 0.003 : 0;
    const rScale = 1.0 + (rib + cuffWelt + ankleFlare) / 0.029;
    pos.setXYZ(i, x * rScale, y * rScale * 1.06, z + (z0 + z1) * 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 10. COHESIVE SCULPTED SHOE-LAST SNEAKERS (`buildSculptedSneakerGroup`, `step_10`, `step_22`, `step_8`, `step_18`)
 * Replaces 5 stacked primitive boxes/capsules with a true anatomical shoe-last upper + contoured
 * flat-bottomed seafoam-mint outsole, flush forefoot strap, mint heel tab & angled tongue with crimson badge!
 */
function buildSculptedSneakerGroup(
  side: -1 | 1,
  sneakerUpperMat: THREE.Material,
  sneakerCreamSolidMat: THREE.Material,
  sneakerMintMat: THREE.Material,
  redBadgeMat: THREE.Material
): THREE.Group {
  const shoe = new THREE.Group();

  /** Foot-last half-width & center X curve (`s = 0` rounded heel `z = -0.052` -> `s = 1` rounded toe `z = +0.118`) */
  const evalLastFootprint = (s: number): { z: number; halfW: number; xAsym: number; toeSpring: number } => {
    const z = THREE.MathUtils.lerp(-0.052, 0.118, s);
    // Natural sneaker footprint: rounded heel (`0.034m`), slight midfoot arch (`0.032m`), broader ball (`0.043m`), tapered rounded toe!
    const heelRound = s < 0.14 ? Math.sqrt(Math.max(0.02, s / 0.14)) : 1.0;
    const toeRound = s > 0.74 ? Math.sqrt(Math.max(0.02, (1.0 - s) / 0.26)) : 1.0;
    const ballSwell = gauss1(s - 0.64, 0.24) * 0.0085;
    const archPinch = gauss1(s - 0.36, 0.16) * 0.0028;
    const halfW = (0.036 + ballSwell - archPinch) * heelRound * toeRound;
    // Slight anatomical big-toe medial curve (`-side` is medial inside edge!)
    const xAsym = -side * gauss1(s - 0.72, 0.26) * 0.0035;
    // Subtle sporty upward toe-spring (`s > 0.68`, `step_8.png`!)
    const toeSpring = s > 0.68 ? safePow((s - 0.68) / 0.32, 1.8) * 0.0085 : 0;
    return { z, halfW, xAsym, toeSpring };
  };

  // A. Single Continuous Contoured Flat-Bottomed Seafoam-Mint Outsole/Midsole (`y = -0.046..-0.026`)
  const soleLenSegs = 22;
  const soleProfSegs = 16;
  const solePos: number[] = [];
  const soleIdx: number[] = [];

  for (let il = 0; il <= soleLenSegs; il++) {
    const s = il / soleLenSegs;
    const { z, halfW, xAsym, toeSpring } = evalLastFootprint(s);
    const w = halfW + 0.0042; // Crisp 4mm outsole welt overhang (`step_8.png` & `step_18.png`!)
    const yBot = -0.046 + toeSpring;
    const yTop = -0.025 + toeSpring * 0.65;
    const yMid = (yBot + yTop) * 0.5;
    const hHalf = (yTop - yBot) * 0.5;

    for (let ip = 0; ip <= soleProfSegs; ip++) {
      const a = (ip / soleProfSegs) * Math.PI * 2;
      // Flat treaded bottom (`sin(a) < 0` clamped flat!), crisp vertical sidewall
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sx = Math.sign(ca) * safePow(Math.abs(ca), 0.75);
      const sy = sa < 0 ? -safePow(-sa, 0.35) : safePow(sa, 0.55);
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
  const soleNorm = soleGeo.attributes.normal;
  // Verify outward normals on sole sidewall (`ip = 0 -> +X`)
  if (soleNorm.getX(sStride * 10) < 0) {
    for (let k = 0; k < soleIdx.length; k += 3) {
      const tmp = soleIdx[k + 1];
      soleIdx[k + 1] = soleIdx[k + 2];
      soleIdx[k + 2] = tmp;
    }
    soleGeo.setIndex(soleIdx);
    soleGeo.computeVertexNormals();
  }
  const soleMesh = new THREE.Mesh(soleGeo, sneakerMintMat);
  soleMesh.castShadow = true;
  addInkOutline(soleMesh, 0.0024);
  shoe.add(soleMesh);

  // B. Single Cohesive Sculpted Cream Leather Sneaker Upper (`createSculptedUpper`: heel collar -> instep -> sleek toe box!)
  const upLenSegs = 24;
  const upRadSegs = 22;
  const upPos: number[] = [];
  const upUvs: number[] = [];
  const upIdx: number[] = [];

  for (let il = 0; il <= upLenSegs; il++) {
    const s = il / upLenSegs; // 0 = heel back -> 1 = toe tip
    const { z, halfW, xAsym, toeSpring } = evalLastFootprint(s);
    const yBase = -0.027 + toeSpring * 0.65;

    // Sculpted sneaker topline profile (`step_8.png` & `step_10.png`!):
    // Mid-top padded collar (`yTop ~ +0.022` around `s = 0.04..0.38`), sloping smoothly down the instep vamp
    // (`s = 0.40..0.78`) into a sleek rounded toe box (`yTop ~ -0.003` at `s = 0.90`)!
    let yTop: number;
    if (s < 0.38) {
      const collarCurve = Math.sin(THREE.MathUtils.clamp(s / 0.38, 0.08, 1) * Math.PI * 0.85);
      yTop = 0.018 + collarCurve * 0.006;
    } else {
      const vt = (s - 0.38) / 0.62; // 0 = throat/instep -> 1 = toe tip
      yTop = THREE.MathUtils.lerp(0.020, -0.014, safePow(vt, 0.82)) + gauss1(vt - 0.55, 0.28) * 0.007;
    }

    // Taper ankle collar width subtly toward top (`s < 0.42`) so it hugs the crew sock cleanly!
    const topWidthTaper = s < 0.44 ? 0.80 : 0.88;

    for (let ir = 0; ir <= upRadSegs; ir++) {
      const u = ir / upRadSegs;
      // Arch from right sole edge (`a = 0`) over top of shoe (`a = PI/2`) to left sole edge (`a = PI`)
      const a = u * Math.PI;
      const ca = Math.cos(a); // +1..-1 across width
      const sa = Math.sin(a); // 0 at sole welt -> 1 at topline ridge

      // Malleolus ankle dip on sides of collar (`s ~ 0.22, sa > 0.75`)
      const ankleDip = s < 0.38 ? gauss1(s - 0.22, 0.12) * (1.0 - Math.abs(ca)) * 0.004 : 0;
      const wAtH = halfW * THREE.MathUtils.lerp(1.0, topWidthTaper, sa * 0.85);
      const px = xAsym + ca * wAtH;
      const py = THREE.MathUtils.lerp(yBase, yTop - ankleDip, safePow(sa, 0.78));

      upPos.push(px, py, z);
      upUvs.push(u, s);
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
  upperGeo.setAttribute('uv', new THREE.Float32BufferAttribute(upUvs, 2));
  upperGeo.setIndex(upIdx);
  upperGeo.computeVertexNormals();
  if (upperGeo.attributes.normal.getY(12 * uStride + 11) < 0) {
    for (let k = 0; k < upIdx.length; k += 3) {
      const tmp = upIdx[k + 1];
      upIdx[k + 1] = upIdx[k + 2];
      upIdx[k + 2] = tmp;
    }
    upperGeo.setIndex(upIdx);
    upperGeo.computeVertexNormals();
  }
  const upperMesh = new THREE.Mesh(upperGeo, sneakerUpperMat);
  upperMesh.castShadow = true;
  addInkOutline(upperMesh, 0.0024);
  shoe.add(upperMesh);

  // C. Contoured Forefoot Velcro Strap hugging seamlessly over the instep (`s ~ 0.50`, `step_10` & `step_8`!)
  const strapCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.041, -0.016, 0.034),
    new THREE.Vector3(0.0, 0.016, 0.036),
    new THREE.Vector3(0.041, -0.016, 0.034)
  );
  const strapGeo = new THREE.TubeGeometry(strapCurve, 12, 0.0085, 6, false);
  strapGeo.scale(1.0, 0.45, 2.1);
  const strapMesh = new THREE.Mesh(strapGeo, sneakerCreamSolidMat);
  addInkOutline(strapMesh, 0.0018);
  shoe.add(strapMesh);

  // D. Angled Padded Sneaker Tongue + Signature Crimson-Red Woven Label (`step_10.png`!)
  const tongueGroup = new THREE.Group();
  tongueGroup.position.set(-side * 0.0015, 0.025, 0.020);
  tongueGroup.rotation.x = -0.32;
  shoe.add(tongueGroup);

  const tongueGeo = new THREE.SphereGeometry(1, 12, 10);
  tongueGeo.scale(0.026, 0.024, 0.0075);
  const tongueMesh = new THREE.Mesh(tongueGeo, sneakerCreamSolidMat);
  addInkOutline(tongueMesh, 0.0019);
  tongueGroup.add(tongueMesh);

  const badgeGeo = new THREE.BoxGeometry(0.032, 0.021, 0.004);
  const badgeMesh = new THREE.Mesh(badgeGeo, redBadgeMat);
  badgeMesh.position.set(0, 0.002, 0.0068);
  addInkOutline(badgeMesh, 0.0014);
  tongueGroup.add(badgeMesh);

  // E. Flush Seafoam-Mint Heel Counter Wrap (`step_8.png` & `step_18.png`!)
  const heelArcCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.028, -0.006, -0.036),
    new THREE.Vector3(0.0, -0.002, -0.055),
    new THREE.Vector3(0.028, -0.006, -0.036)
  );
  const heelTabGeo = new THREE.TubeGeometry(heelArcCurve, 10, 0.011, 6, false);
  heelTabGeo.scale(1.0, 1.45, 0.48);
  const heelTab = new THREE.Mesh(heelTabGeo, sneakerMintMat);
  addInkOutline(heelTab, 0.0016);
  shoe.add(heelTab);

  return shoe;
}

// ============================================================================
// COMPLETE SCULPTED & HARDWARE-SKINNED `messenger.abeto.co` CHARACTER RIG
// ============================================================================

export function createDetailedAnglerRig(_ribbonMat: THREE.MeshStandardMaterial): DetailedAnglerRig {
  const root = new THREE.Group();
  root.position.set(0, 0.44, -0.09); // Seated cleanly on wooden center thwart

  // --- Calibrated `messenger.abeto.co` Gouache Cel Palette (Zero ACESFilmic Chalky Blowout!) ---
  const skinMat = createMessengerCelMaterial(0xe6c1b7, 0xb59196);
  const headSkinMat = createMessengerCelMaterial(0xe6c1b7, 0xb59196, createHeadSkinTexture());
  const hairMat = createMessengerCelMaterial(0x4c4256, 0x322b3a);
  const hairTieRedMat = createMessengerCelMaterial(0xd64545, 0x992c30);
  const shirtGraphicMat = createMessengerCelMaterial(0xffffff, 0xb4c2cc, createMessengerShirtTexture());
  const shirtCyanMat = createMessengerCelMaterial(0x329fd2, 0x22729c);
  const shirtCreamMat = createMessengerCelMaterial(0xefede4, 0xbac0bd);
  const yellowBagMat = createMessengerCelMaterial(0xeebc38, 0xbd8a20);
  const cargoShortsMat = createMessengerCelMaterial(0xffffff, 0x767b63, createCargoShortsTexture());
  const sockWhiteMat = createMessengerCelMaterial(0xeeece4, 0xbabeb9);
  const sneakerUpperMat = createMessengerCelMaterial(0xffffff, 0xb8bdb8, createSneakerUpperTexture());
  const sneakerCreamSolidMat = createMessengerCelMaterial(0xebe9df, 0xb8bdb8);
  const sneakerMintMat = createMessengerCelMaterial(0x4eb59e, 0x338270);

  const innerEarShadowMat = new THREE.MeshBasicMaterial({ color: 0xa27e86 });
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf7f5f0 });
  const irisHighlightMat = new THREE.MeshBasicMaterial({ color: 0xf4f2ee });
  const teethMat = new THREE.MeshBasicMaterial({ color: 0xfaf8f4 });
  const smileTongueMat = new THREE.MeshBasicMaterial({ color: 0xd4686e });

  // ============================================================================
  // 1. RIG HIERARCHY & BONES (Bind Pose Initialized cleanly BEFORE Post-Bind Rotations!)
  // ============================================================================
  const pelvisGroup = new THREE.Group();
  root.add(pelvisGroup);
  const pelvisBone = new THREE.Bone();
  pelvisGroup.add(pelvisBone);

  const lumbarSpine = new THREE.Group();
  lumbarSpine.position.set(0, 0.105, 0.0);
  pelvisGroup.add(lumbarSpine);
  const lumbarBone = new THREE.Bone();
  lumbarSpine.add(lumbarBone);

  const chestGroup = new THREE.Group();
  chestGroup.position.set(0, 0.135, 0.0);
  lumbarSpine.add(chestGroup);
  const chestBone = new THREE.Bone();
  chestGroup.add(chestBone);

  const neckY = 0.236;
  const neckZ = 0.004;
  const headRelY = 0.128;
  const headRelZ = 0.008;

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
  // 2. SEAMLESS HARDWARE-SKINNED HEAD + JAW + CHEEKBONES + NOSE + NECK (`[chest, neck, head]`)
  // ============================================================================
  root.updateMatrixWorld(true);
  const headNeckSkeleton = new THREE.Skeleton([chestBone, neckBone, headBone]);
  const headNeckGeo = createSculptedHeadAndNeckGeo(neckY, neckZ, headRelY, headRelZ);
  const skinnedHeadAndNeck = new THREE.SkinnedMesh(headNeckGeo, headSkinMat);
  skinnedHeadAndNeck.frustumCulled = false;
  skinnedHeadAndNeck.castShadow = true;
  chestGroup.add(skinnedHeadAndNeck);
  chestGroup.updateMatrixWorld(true);
  skinnedHeadAndNeck.bind(headNeckSkeleton);
  addSkinnedInkOutline(skinnedHeadAndNeck, headNeckSkeleton, chestGroup, 0.0024);

  // --- Sculpted Anatomical Human Ears (`step_8.png`, `step_10.png`, `step_24.png`) ---
  ([-1, 1] as const).forEach((side) => {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.079, -0.006, -0.005);
    earGroup.rotation.y = -side * 0.22;
    earGroup.rotation.z = -side * 0.06;

    const earMesh = new THREE.Mesh(createSculptedEarGeo(side), skinMat);
    addInkOutline(earMesh, 0.0020);
    earGroup.add(earMesh);

    // Subtle mauve inner concha recess line
    const concha = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 6), innerEarShadowMat);
    concha.scale.set(0.35, 0.95, 0.65);
    concha.position.set(side * 0.0042, -0.001, 0.0015);
    earGroup.add(concha);

    headGroup.add(earGroup);
  });

  // --- Flush-Contoured Expressive Almond Eyes & Natural Sculpted Brows (`step_10.png`) ---
  const buildSculptedEyeAndBrow = (side: -1 | 1): { eyelid: THREE.Mesh; brow: THREE.Mesh } => {
    const eyeRoot = new THREE.Group();
    // Nestled flush inside our sculpted orbital socket (`x = +-0.034, y = +0.007, z = +0.080`)
    eyeRoot.position.set(side * 0.0335, 0.0075, 0.0795);
    eyeRoot.rotation.y = side * 0.24;
    headGroup.add(eyeRoot);

    // Curved almond sclera conforming smoothly to orbital contour
    const scleraGeo = new THREE.SphereGeometry(0.0132, 12, 10);
    scleraGeo.scale(1.18, 0.66, 0.36);
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    eyeRoot.add(sclera);

    // Calm dark charcoal-espresso iris/pupil (`messenger.abeto.co` signature almond gaze!)
    const pupilGeo = new THREE.SphereGeometry(0.0094, 12, 10);
    pupilGeo.scale(0.98, 0.88, 0.42);
    const pupil = new THREE.Mesh(pupilGeo, sharedDarkInkMat);
    pupil.position.set(-side * 0.001, 0.0004, 0.0030);
    eyeRoot.add(pupil);

    // Tiny subtle pinprick eye glint so eyes feel alive up close without looking cartoony
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 6, 6), irisHighlightMat);
    glint.position.set(-0.0026, 0.0026, 0.0068);
    eyeRoot.add(glint);

    // Tapered winged upper eyelash crease
    const lashCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.0145, -0.0012, 0.0032),
      new THREE.Vector3(0.0, 0.0076, 0.0068),
      new THREE.Vector3(0.0152, 0.0008, 0.0028)
    );
    const lashGeo = new THREE.TubeGeometry(lashCurve, 10, 0.0020, 5, false);
    const lash = new THREE.Mesh(lashGeo, sharedDarkInkMat);
    eyeRoot.add(lash);

    // Delicate double-eyelid fold line just above lash (`step_10.png`!)
    const foldCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.011, 0.0038, 0.0035),
      new THREE.Vector3(0.0, 0.0096, 0.0062),
      new THREE.Vector3(0.012, 0.0048, 0.0030)
    );
    const foldMesh = new THREE.Mesh(
      new THREE.TubeGeometry(foldCurve, 8, 0.0008, 4, false),
      innerEarShadowMat
    );
    eyeRoot.add(foldMesh);

    // Blinkable peach upper eyelid
    const eyelidGeo = new THREE.SphereGeometry(0.0146, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54);
    eyelidGeo.scale(1.16, 0.72, 0.46);
    const eyelid = new THREE.Mesh(eyelidGeo, skinMat);
    eyelid.rotation.x = -0.92;
    eyeRoot.add(eyelid);

    // Expressive tapered dark-plum eyebrow hugging the supraorbital brow ridge (`y = 0.036` compatible with `SkiffAndAngler`!)
    const browCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-side * 0.0155, -0.0085, 0.0025),
      new THREE.Vector3(0.0, -0.0045, 0.0055),
      new THREE.Vector3(side * 0.0165, -0.0065, -0.0025)
    );
    const browGeo = new THREE.TubeGeometry(browCurve, 8, 0.0036, 6, false);
    const bPos = browGeo.attributes.position;
    const bUv = browGeo.attributes.uv;
    for (let k = 0; k < bPos.count; k++) {
      const bt = bUv.getX(k);
      const bc = browCurve.getPoint(bt);
      // Taper outer tail of eyebrow gracefully (`bt -> 1`)
      const taper = 1.0 - safePow(bt, 1.8) * 0.55;
      bPos.setXYZ(
        k,
        bc.x + (bPos.getX(k) - bc.x) * taper,
        bc.y + (bPos.getY(k) - bc.y) * taper * 0.78,
        bc.z + (bPos.getZ(k) - bc.z) * taper * 0.65
      );
    }
    browGeo.computeVertexNormals();
    const brow = new THREE.Mesh(browGeo, sharedDarkInkMat);
    brow.position.set(side * 0.0345, 0.036, 0.0825);
    brow.rotation.y = side * 0.22;
    headGroup.add(brow);

    return { eyelid, brow };
  };

  const leftEyeParts = buildSculptedEyeAndBrow(-1);
  const rightEyeParts = buildSculptedEyeAndBrow(1);

  // --- Subtle Sculpted Oral Commissure Line + Joyful Catch Smile ---
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.0375, 0.0855);
  headGroup.add(mouthGroup);

  const mouthCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.0125, -0.0006, -0.0005),
    new THREE.Vector3(0.0, 0.0006, 0.0038),
    new THREE.Vector3(0.0125, -0.0004, -0.0005)
  );
  const mouthLine = new THREE.Mesh(
    new THREE.TubeGeometry(mouthCurve, 8, 0.0014, 5, false),
    sharedDarkInkMat
  );
  mouthGroup.add(mouthLine);

  const smileOpenMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.013, 10, 6, 0, Math.PI, 0, Math.PI),
    smileTongueMat
  );
  smileOpenMesh.rotation.x = Math.PI * 0.5;
  smileOpenMesh.scale.set(1.12, 0.34, 0.72);
  smileOpenMesh.position.set(0, -0.002, 0.002);
  const teethStrip = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.0038, 0.004), teethMat);
  teethStrip.position.set(0, 0.003, 0.002);
  smileOpenMesh.add(teethStrip);
  smileOpenMesh.visible = false;
  mouthGroup.add(smileOpenMesh);

  // --- Unified Sculpted Hairstyle + Snugly Nestled Chignon Buns (`step_10`, `step_8`, `step_18`) ---
  const hairMassMesh = new THREE.Mesh(createSculptedHairMassGeo(), hairMat);
  hairMassMesh.castShadow = true;
  addInkOutline(hairMassMesh, 0.0026);
  headGroup.add(hairMassMesh);

  ([-1, 1] as const).forEach((side) => {
    const bunGroup = new THREE.Group();
    // Snugly nestled against upper-back-side crown (`step_8.png` & `step_18.png` — NOT sticking out on stalks!)
    bunGroup.position.set(side * 0.072, 0.072, -0.044);
    bunGroup.rotation.z = -side * 0.68;
    bunGroup.rotation.x = -0.34;
    headGroup.add(bunGroup);

    // Flush contoured crimson-red hairband wrapping the gathered root of the chignon bun!
    const tieGeo = new THREE.TorusGeometry(0.031, 0.0072, 10, 20);
    tieGeo.rotateX(Math.PI / 2);
    tieGeo.scale(1.02, 0.88, 1.04);
    const hairTie = new THREE.Mesh(tieGeo, hairTieRedMat);
    hairTie.position.set(0, 0.002, 0);
    addInkOutline(hairTie, 0.0018);
    bunGroup.add(hairTie);

    // Softly fluted chignon bun nestled tightly onto the hairband (`y = +0.022`)
    const bunMesh = new THREE.Mesh(createSculptedChignonBunGeo(), hairMat);
    bunMesh.position.set(0, 0.023, 0);
    bunMesh.castShadow = true;
    addInkOutline(bunMesh, 0.0026);
    bunGroup.add(bunMesh);
  });

  // ============================================================================
  // 3. HARDWARE-SKINNED DRAPED T-SHIRT + FLAT CROSSBODY STRAP + SATCHEL
  // ============================================================================
  root.updateMatrixWorld(true);
  const shirtSkeleton = new THREE.Skeleton([pelvisBone, lumbarBone, chestBone]);
  const tshirtGeo = createSculptedTShirtGeo();
  const skinnedTShirt = new THREE.SkinnedMesh(tshirtGeo, shirtGraphicMat);
  skinnedTShirt.frustumCulled = false;
  skinnedTShirt.castShadow = true;
  chestGroup.add(skinnedTShirt);
  chestGroup.updateMatrixWorld(true);
  skinnedTShirt.bind(shirtSkeleton);
  addSkinnedInkOutline(skinnedTShirt, shirtSkeleton, chestGroup, 0.0028);

  // Flat Woven Yellow Crossbody Strap hugging the sculpted T-shirt surface (`step_10`, `step_8`, `step_18`)
  const strapMesh = new THREE.Mesh(createFlatCrossbodyStrapGeo(), yellowBagMat);
  strapMesh.castShadow = true;
  addInkOutline(strapMesh, 0.0020);
  chestGroup.add(strapMesh);

  // Sleek Rounded-Trapezoid Yellow Messenger Satchel on Left Hip (`+X`, `step_10` & `step_8`)
  const satchelGroup = new THREE.Group();
  satchelGroup.position.set(0.146, -0.138, 0.018);
  satchelGroup.rotation.z = 0.11;
  satchelGroup.rotation.y = 0.08;
  chestGroup.add(satchelGroup);

  const satchelBody = new THREE.Mesh(createSculptedSatchelGeo(), yellowBagMat);
  satchelBody.castShadow = true;
  addInkOutline(satchelBody, 0.0025);
  satchelGroup.add(satchelBody);

  // Subtle folded courier flap seam accent on outer face of satchel
  const flapSeamCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0.023, 0.012, -0.044),
    new THREE.Vector3(0.026, 0.002, 0.0),
    new THREE.Vector3(0.023, 0.012, 0.044)
  );
  const flapSeam = new THREE.Mesh(
    new THREE.TubeGeometry(flapSeamCurve, 10, 0.0018, 5, false),
    sharedDarkInkMat
  );
  satchelGroup.add(flapSeam);

  // ============================================================================
  // 4. CONTINUOUS RELAXED SHORT SLEEVES + SEAMLESS SKINNED ARMS + 5-FINGERED HANDS
  // ============================================================================
  const upperArmLen = 0.236;
  const forearmLen = 0.226;

  const buildSkinnedArmAndSleeve = (
    side: -1 | 1
  ): { shoulder: THREE.Group; forearm: THREE.Group; wrist: THREE.Group } => {
    const shX = side * 0.112;
    const shY = 0.162;
    const shZ = 0.006;

    const shoulder = new THREE.Group();
    shoulder.position.set(shX, shY, shZ);
    chestGroup.add(shoulder);
    const shoulderBone = new THREE.Bone();
    shoulder.add(shoulderBone);

    const forearm = new THREE.Group();
    forearm.position.set(0, 0, upperArmLen);
    shoulder.add(forearm);
    const forearmBone = new THREE.Bone();
    forearm.add(forearmBone);

    const wrist = buildAnatomicalHandGroup(side, skinMat);
    wrist.position.set(0, 0, forearmLen);
    forearm.add(wrist);
    const wristBone = new THREE.Bone();
    wrist.add(wristBone);

    root.updateMatrixWorld(true);

    // A. Continuous Sculpted Relaxed Short Sleeve (`side < 0` Right = Cerulean, `side > 0` Left = Cream!)
    const sleeveMat = side < 0 ? shirtCyanMat : shirtCreamMat;
    const sleeveMesh = new THREE.Mesh(createSculptedRelaxedSleeveGeo(side), sleeveMat);
    sleeveMesh.castShadow = true;
    addInkOutline(sleeveMesh, 0.0025);
    shoulder.add(sleeveMesh);

    // B. Hardware-Skinned Continuous Anatomical Bare Arm (`[shoulderBone, forearmBone, wristBone]`)
    // Created in `shoulder` local bind space -> ZERO elbow seam, real bony `olecranon` & tapered oval wrist!
    const armSkeleton = new THREE.Skeleton([shoulderBone, forearmBone, wristBone]);
    const armGeo = createSkinnedAnatomicalArmGeo(side, upperArmLen, forearmLen);
    const skinnedArm = new THREE.SkinnedMesh(armGeo, skinMat);
    skinnedArm.frustumCulled = false;
    skinnedArm.castShadow = true;
    shoulder.add(skinnedArm);
    shoulder.updateMatrixWorld(true);
    skinnedArm.bind(armSkeleton);
    addSkinnedInkOutline(skinnedArm, armSkeleton, shoulder, 0.0023);

    return { shoulder, forearm, wrist };
  };

  const leftArm = buildSkinnedArmAndSleeve(-1);
  const rightArm = buildSkinnedArmAndSleeve(1);

  // ============================================================================
  // 5. HARDWARE-SKINNED TAILORED CARGO SHORTS + ANATOMICAL LEGS + SCULPTED SNEAKERS
  // ============================================================================
  const hipX = 0.078;
  const hipY = 0.046;
  const hipZ = 0.046;
  const thighLen = 0.258;
  const shinLen = 0.268;

  const createLegChain = (
    side: -1 | 1
  ): { hip: THREE.Group; knee: THREE.Group; hipBone: THREE.Bone; kneeBone: THREE.Bone } => {
    // Keep identity rotation during bind, then set seated pose right after binding!
    const hip = new THREE.Group();
    hip.position.set(side * hipX, hipY, hipZ);
    pelvisGroup.add(hip);
    const hipBone = new THREE.Bone();
    hip.add(hipBone);

    const knee = new THREE.Group();
    knee.position.set(0, 0, thighLen);
    hip.add(knee);
    const kneeBone = new THREE.Bone();
    knee.add(kneeBone);

    root.updateMatrixWorld(true);

    // Continuous Skinned Bare Lower Leg (`patella` knee + `tibia` shin + curved `gastrocnemius` calf + ankle!)
    const legSkeleton = new THREE.Skeleton([hipBone, kneeBone]);
    const legGeo = createSkinnedAnatomicalLegGeo(side, thighLen, shinLen);
    const skinnedLeg = new THREE.SkinnedMesh(legGeo, skinMat);
    skinnedLeg.frustumCulled = false;
    skinnedLeg.castShadow = true;
    hip.add(skinnedLeg);
    hip.updateMatrixWorld(true);
    skinnedLeg.bind(legSkeleton);
    addSkinnedInkOutline(skinnedLeg, legSkeleton, hip, 0.0024);

    // Fitted Ribbed Ivory Crew Sock (`step_10`, `step_22`, `step_8`, `step_18`)
    const sockMesh = new THREE.Mesh(createRibbedCrewSockGeo(shinLen), sockWhiteMat);
    sockMesh.castShadow = true;
    addInkOutline(sockMesh, 0.0022);
    knee.add(sockMesh);

    // Cohesive Sculpted Shoe-Last Sneaker resting cleanly on the skiff floorboards
    const sneakerGroup = buildSculptedSneakerGroup(
      side,
      sneakerUpperMat,
      sneakerCreamSolidMat,
      sneakerMintMat,
      hairTieRedMat
    );
    sneakerGroup.position.set(0, 0, shinLen + 0.004);
    sneakerGroup.rotation.x = -1.14;
    knee.add(sneakerGroup);

    return { hip, knee, hipBone, kneeBone };
  };

  const leftLeg = createLegChain(-1);
  const rightLeg = createLegChain(1);

  // Bind Unified Hardware-Skinned Pleated Bermuda Cargo Shorts across `[pelvisBone, leftHipBone, rightHipBone]`
  // BEFORE applying initial seated hip/knee rotations so bind pose is 100% distortion-free!
  root.updateMatrixWorld(true);
  const shortsSkeleton = new THREE.Skeleton([pelvisBone, leftLeg.hipBone, rightLeg.hipBone]);
  const shortsGeo = createSkinnedCargoShortsGeo(hipX, hipY, hipZ);
  const skinnedShorts = new THREE.SkinnedMesh(shortsGeo, cargoShortsMat);
  skinnedShorts.frustumCulled = false;
  skinnedShorts.castShadow = true;
  pelvisGroup.add(skinnedShorts);
  pelvisGroup.updateMatrixWorld(true);
  skinnedShorts.bind(shortsSkeleton);
  addSkinnedInkOutline(skinnedShorts, shortsSkeleton, pelvisGroup, 0.0027);

  // Apply natural seated leg stance after all skeletons are bound!
  leftLeg.hip.rotation.set(-0.10, -0.11, 0);
  rightLeg.hip.rotation.set(-0.10, 0.11, 0);
  leftLeg.knee.rotation.set(1.24, 0, 0);
  rightLeg.knee.rotation.set(1.24, 0, 0);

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
    upperArmLen,
    forearmLen
  };
}
