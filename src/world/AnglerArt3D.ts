import * as THREE from 'three';

export interface DetailedAnglerRig {
  /** Root seated on the wooden center thwart (`y = 0.44, z = -0.09`) */
  root: THREE.Group;
  /** Pelvis & Hips (rotates smoothly during casting/reeling & 360-deg bench swivel!) */
  pelvisGroup: THREE.Group;
  /** Lumbar lower-spine pivot (primary torso pitch & yaw) */
  lumbarSpine: THREE.Group;
  /** Thoracic ribcage / boxy T-shirt pivot (secondary arch, breathing & shoulder twist) */
  chestGroup: THREE.Group;
  /** Neck base */
  neckGroup: THREE.Group;
  /** Stylized indie-anime Messenger head with twin space buns, almond eyes & thick brows */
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

const INK_COLOR = 0x222028;
const sharedInkOutlineMat = new THREE.MeshBasicMaterial({
  color: INK_COLOR,
  side: THREE.BackSide
});
const sharedDarkInkMat = new THREE.MeshBasicMaterial({
  color: INK_COLOR
});

/**
 * Creates a crisp 2-tone matte gouache Cel/Toon Material matching `messenger.abeto.co`:
 * - Hard-edged 2-band cel transition (`smoothstep(-0.04, 0.05, dot(N, L))`)
 * - Color-shifted cool/warm shadow palette (zero muddy grey & zero glossy plastic shine)
 * - Reacts naturally to Sanctuary Cove's sun color, twilight hemisphere light & night bow lantern!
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

  mat.customProgramCacheKey = () => `messenger-cel-v1-${map ? 'tex' : 'solid'}`;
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
            float celNdL = dot( geometryNormal, celL );
            float celBand = smoothstep( -0.04, 0.05, celNdL );
            vec3 sceneAmb = clamp( directionalLights[0].color * 0.40 + reflectedLight.indirectDiffuse * 0.72, vec3( 0.24 ), vec3( 1.08 ) );
            vec3 celTone = mix( uCelShadowColor, uCelLitColor, celBand );
            vec3 sunContrib = directionalLights[0].color * max( 0.0, celNdL ) * diffuseColor.rgb * 0.318309886;
            vec3 lanternGlow = max( vec3( 0.0 ), reflectedLight.directDiffuse - sunContrib );
            reflectedLight.directDiffuse = diffuseColor.rgb * celTone * sceneAmb + lanternGlow * 0.65;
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
 * Builds a watertight, crack-free Inverted-Hull Ink Outline (`THREE.BackSide`) by averaging
 * vertex normals across shared 3D positions (so boxy pockets, sneaker soles & cylinder caps never split!).
 */
function addInkOutline(mesh: THREE.Mesh, thickness = 0.0068): THREE.Mesh {
  const src = mesh.geometry;
  const outlineGeo = src.clone();
  // Strip UVs/tangents not needed by MeshBasicMaterial
  if (outlineGeo.attributes.uv) outlineGeo.deleteAttribute('uv');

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
    const key = `${Math.round(px * 8000)}_${Math.round(py * 8000)}_${Math.round(pz * 8000)}`;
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

  // Compensate for any non-uniform scale on the host mesh so ink line weight stays uniform
  const sx = Math.max(0.05, Math.abs(mesh.scale.x));
  const sy = Math.max(0.05, Math.abs(mesh.scale.y));
  const sz = Math.max(0.05, Math.abs(mesh.scale.z));

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const key = `${Math.round(px * 8000)}_${Math.round(py * 8000)}_${Math.round(pz * 8000)}`;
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

  const outlineMesh = new THREE.Mesh(outlineGeo, sharedInkOutlineMat);
  outlineMesh.castShadow = false;
  outlineMesh.receiveShadow = false;
  mesh.add(outlineMesh);
  return outlineMesh;
}

/**
 * Paints the iconic `messenger.abeto.co` Asymmetric Diagonal Color-Block T-Shirt Texture!
 * Three.js CylinderGeometry UV convention:
 * - `u = 0.0` at `+Z`? Let's verify: in Three.js `CylinderGeometry`, `theta = u * 2*PI + thetaStart` (`thetaStart = 0`),
 *   where `x = R * sin(theta), z = R * cos(theta)`!
 *   - Front center (`+Z, x = 0`) is at `u = 0.0` (and `u = 1.0`)!
 *   - Character's Left side (`+X`, viewer's right in front view) is `theta = PI/2 -> u = 0.25`!
 *   - Back center (`-Z, x = 0`) is `theta = PI -> u = 0.50`!
 *   - Character's Right side (`-X`, viewer's left in front view) is `theta = 3*PI/2 -> u = 0.75`!
 * - `v = 1.0` (canvas `y = 0`) is TOP shoulders/neck; `v = 0.0` (canvas `y = H`) is BOTTOM hem!
 */
function createMessengerShirtTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const cyan = '#39a9db';
  const cream = '#f5f3eb';
  const pureWhite = '#ffffff';
  const ink = '#232129';

  // Base fill: Sky-Cyan across the character's right side (`u ~ 0.50..1.0`) & lower front/back
  ctx.fillStyle = cyan;
  ctx.fillRect(0, 0, W, H);

  // Off-white / Cream diagonal block covering Character's Left Shoulder & Upper-Left Chest/Back (`u ~ 0.0..0.52`)!
  // - On front (`u = 0` -> `u = 0.25`): diagonal splits from top-center neck (`u = 0.0, y = 0`)
  //   down-right to left side-waist (`u = 0.16, y = H * 0.86`)!
  // - Wraps across the `+X` side (`u = 0.16..0.34`) and diagonally up the back (`u = 0.34 -> 0.51, y = 0`)!
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W * 0.52, 0);
  ctx.lineTo(W * 0.36, H * 0.66);
  ctx.lineTo(W * 0.15, H * 0.86);
  ctx.lineTo(W * 0.0, H * 0.04);
  ctx.closePath();
  ctx.fill();

  // Subtle hand-drawn ink seam along the diagonal color-block boundary
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(W * 0.005, H * 0.03);
  ctx.lineTo(W * 0.15, H * 0.86);
  ctx.moveTo(W * 0.52, 0);
  ctx.lineTo(W * 0.36, H * 0.66);
  ctx.stroke();

  // Signature Large White Upward-Pointing Triangle rising from the bottom front hem!
  // Centered slightly toward the cyan front (`u ~ 0.96..1.0` & `0.0..0.06`, i.e. wraps across `u = 0 / 1` front center!)
  const drawFrontTriangle = (centerX: number) => {
    ctx.fillStyle = pureWhite;
    ctx.beginPath();
    ctx.moveTo(centerX, H * 0.67); // Crisp apex pointing up!
    ctx.lineTo(centerX + W * 0.085, H + 4);
    ctx.lineTo(centerX - W * 0.085, H + 4);
    ctx.closePath();
    ctx.fill();
  };
  // Draw at both `x = 0 - offset` (`W - W*0.015`) and `x = -W*0.015` so `u = 0/1` seam is 100% seamless!
  drawFrontTriangle(W * 0.985);
  drawFrontTriangle(-W * 0.015);

  // Signature Small White Diamond near center-chest on the cyan side (`u ~ 0.975`, `y ~ H * 0.46`)!
  const drawChestDiamond = (cx: number, cy: number) => {
    const rx = W * 0.022;
    const ry = H * 0.046;
    ctx.fillStyle = pureWhite;
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry);
    ctx.lineTo(cx + rx, cy);
    ctx.lineTo(cx, cy + ry);
    ctx.lineTo(cx - rx, cy);
    ctx.closePath();
    ctx.fill();
  };
  drawChestDiamond(W * 0.985, H * 0.46);
  drawChestDiamond(-W * 0.015, H * 0.46);

  // Crisp bottom hem ink trim line
  ctx.fillStyle = ink;
  ctx.fillRect(0, H - 6, W, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Stylized Indie-Anime Messenger Head Geometry (`1 : 5.2` expressive proportion):
 * Rounded cranium, clean angular anime cheek planes, and a soft small chin!
 */
function createMessengerHeadGeo(): THREE.BufferGeometry {
  const r = 0.132;
  const geo = new THREE.SphereGeometry(r, 24, 20);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / r;
    const ny = y / r;
    const nz = z / r;

    // Stylized youthful proportions: slightly wide cranium, crisp tapered lower jaw
    x *= 0.96;
    y *= 1.02;
    z *= 0.95;

    if (ny < 0.08) {
      const jawT = THREE.MathUtils.clamp((0.08 - ny) / 1.08, 0, 1);
      // Angular anime jaw taper toward a cute pointed-rounded chin
      x *= 1.0 - Math.pow(jawT, 1.15) * 0.36;
      if (nz > 0) {
        // Flatter anime face plane in front with subtle chin projection
        z *= 1.0 - jawT * 0.08;
        z += Math.sin(jawT * Math.PI) * 0.008;
      } else {
        z *= 1.0 - jawT * 0.26;
      }
    }

    // Flatter expressive anime front face plane (`nz > 0.45`)
    if (nz > 0.45 && ny > -0.45 && ny < 0.35) {
      z -= (nz - 0.45) * 0.016;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Boxy, relaxed untucked Crew-Neck T-Shirt Torso Geometry (wider at hem than waist so it drapes like `messenger.abeto.co`!).
 */
function createBoxyTShirtGeo(height: number): THREE.BufferGeometry {
  // Solid boxy T-shirt torso bridging seamlessly from loose waist hem up to crew-neck collar & sleeves!
  const geo = new THREE.CylinderGeometry(1, 1, height, 24, 8, false);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp(y / height + 0.5, 0, 1); // 0 = loose hem -> 1 = top shoulder line

    // Keep broad boxy T-shirt shoulders (`~0.172m` half-width at top) so sleeves join with zero gap!
    const shoulderSlope = t > 0.88 ? THREE.MathUtils.lerp(1.0, 0.90, (t - 0.88) / 0.12) : 1.0;
    const hw = THREE.MathUtils.lerp(0.198, 0.188, t * 0.55) * shoulderSlope;
    const hd = THREE.MathUtils.lerp(0.148, 0.132, t * 0.55) * shoulderSlope;

    const hemWave = (1 - t) * Math.sin(Math.atan2(x, z) * 5.0) * 0.004;
    pos.setXYZ(i, x * hw + hemWave, y, z * hd + hemWave);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Stylized Expressive Messenger Hand (Separated opposable thumb + clean sculpted finger mitt with knuckle ink creases)
 * Oriented identically to our IK rig (`wrist` at `(0,0,0)`, grip center at `z ~ +0.052`).
 */
function buildMessengerHandGroup(side: -1 | 1, skinMat: THREE.Material): THREE.Group {
  const wrist = new THREE.Group();

  // Chunky stylized palm + curled finger block (reads super cleanly with ink outline!)
  const palmGeo = new THREE.BoxGeometry(0.058, 0.030, 0.056);
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.position.set(0, 0, 0.028);
  addInkOutline(palm, 0.0052);
  wrist.add(palm);

  // Curled unified finger mass wrapping around oar/rod handle + subtle finger groove lines
  const fingersGeo = new THREE.CapsuleGeometry(0.016, 0.030, 5, 8);
  fingersGeo.rotateZ(Math.PI / 2);
  const fingers = new THREE.Mesh(fingersGeo, skinMat);
  fingers.position.set(0, -0.012, 0.056);
  addInkOutline(fingers, 0.0050);
  wrist.add(fingers);

  // Subtle ink knuckle separator lines on back of fingers
  [-0.010, 0.010].forEach((kx) => {
    const crease = new THREE.Mesh(new THREE.BoxGeometry(0.0028, 0.018, 0.024), sharedDarkInkMat);
    crease.position.set(kx, -0.004, 0.058);
    wrist.add(crease);
  });

  // Separated chunky opposable thumb on inner side (`-side`)
  const thumbSide = -side;
  const thumbGroup = new THREE.Group();
  thumbGroup.position.set(thumbSide * 0.028, -0.002, 0.022);
  thumbGroup.rotation.y = thumbSide * 0.48;
  thumbGroup.rotation.z = -thumbSide * 0.22;

  const thumbGeo = new THREE.CapsuleGeometry(0.0105, 0.024, 4, 6);
  thumbGeo.rotateX(Math.PI / 2 + 0.35);
  const thumb = new THREE.Mesh(thumbGeo, skinMat);
  thumb.position.set(0, -0.006, 0.016);
  addInkOutline(thumb, 0.0048);
  thumbGroup.add(thumb);

  wrist.add(thumbGroup);
  return wrist;
}

/**
 * Builds the Complete `messenger.abeto.co`-Inspired Cel-Shaded & Ink-Outlined 3D Character Rig!
 */
export function createDetailedAnglerRig(_ribbonMat: THREE.MeshStandardMaterial): DetailedAnglerRig {
  const root = new THREE.Group();
  root.position.set(0, 0.44, -0.09); // Seated cleanly on wooden center thwart

  // --- Authentic `messenger.abeto.co` Matte Gouache Cel Palette ---
  const skinMat = createMessengerCelMaterial(0xf3ddd4, 0xb89fa4);
  const hairMat = createMessengerCelMaterial(0x52495c, 0x383142);
  const hairTieRedMat = createMessengerCelMaterial(0xe04848, 0xa32e33);
  const shirtGraphicMat = createMessengerCelMaterial(0xffffff, 0xb5c2cc, createMessengerShirtTexture());
  const shirtCyanMat = createMessengerCelMaterial(0x39a9db, 0x2578a3);
  const shirtCreamMat = createMessengerCelMaterial(0xf5f3eb, 0xc0c5c2);
  const yellowBagMat = createMessengerCelMaterial(0xf5c642, 0xc79226);
  const cargoShortsMat = createMessengerCelMaterial(0xa8ad8f, 0x797f66);
  const sockWhiteMat = createMessengerCelMaterial(0xf6f4ec, 0xc2c6c2);
  const sneakerCreamMat = createMessengerCelMaterial(0xf3f1e8, 0xbec3be);
  const sneakerMintMat = createMessengerCelMaterial(0x56bfa8, 0x398c7a);
  const innerEarShadowMat = new THREE.MeshBasicMaterial({ color: 0x9b8088 });
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xfcfbf7 });
  const teethMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const smileTongueMat = new THREE.MeshBasicMaterial({ color: 0xd96b70 });

  // ============================================================================
  // 1. PELVIS & KHAKI-SAGE CARGO SHORTS + SLENDER LEGS + CHUNKY MESSENGER SNEAKERS
  // ============================================================================
  const pelvisGroup = new THREE.Group();
  root.add(pelvisGroup);

  const pelvisGeo = new THREE.CylinderGeometry(0.158, 0.168, 0.155, 16);
  pelvisGeo.scale(1.04, 1.0, 0.84);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, cargoShortsMat);
  pelvisMesh.position.set(0, 0.062, 0.01);
  pelvisMesh.castShadow = true;
  addInkOutline(pelvisMesh, 0.0068);
  pelvisGroup.add(pelvisMesh);

  const seatRoundGeo = new THREE.SphereGeometry(0.162, 14, 10);
  seatRoundGeo.scale(1.02, 0.56, 0.84);
  const hipSeatRound = new THREE.Mesh(seatRoundGeo, cargoShortsMat);
  hipSeatRound.position.set(0, 0.018, 0.0);
  pelvisGroup.add(hipSeatRound);

  const buildLegRig = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.102, 0.046, 0.048);
    hip.rotation.y = side * 0.10;
    hip.rotation.x = -0.10;
    pelvisGroup.add(hip);

    // Loose boxy-flared Khaki-Sage Cargo Short Leg (`z = 0..0.26m`)!
    const shortLegGeo = new THREE.CylinderGeometry(0.096, 0.086, 0.255, 14);
    shortLegGeo.rotateX(Math.PI / 2);
    const shortLeg = new THREE.Mesh(shortLegGeo, cargoShortsMat);
    shortLeg.position.set(0, 0, 0.132);
    shortLeg.castShadow = true;
    addInkOutline(shortLeg, 0.0068);
    hip.add(shortLeg);

    // Dark interior short-leg shadow disk at cuff opening
    const shortHole = new THREE.Mesh(new THREE.CircleGeometry(0.090, 12), sharedDarkInkMat);
    shortHole.position.set(0, 0, 0.259);
    hip.add(shortHole);

    // Signature Rectangular Side Cargo Pocket + Top Flap on outer thigh!
    const pocketBodyGeo = new THREE.BoxGeometry(0.028, 0.088, 0.115);
    const pocketBody = new THREE.Mesh(pocketBodyGeo, cargoShortsMat);
    pocketBody.position.set(side * 0.088, -0.002, 0.148);
    addInkOutline(pocketBody, 0.0045);
    hip.add(pocketBody);

    const pocketFlapGeo = new THREE.BoxGeometry(0.034, 0.032, 0.122);
    const pocketFlap = new THREE.Mesh(pocketFlapGeo, cargoShortsMat);
    pocketFlap.position.set(side * 0.091, 0.034, 0.148);
    addInkOutline(pocketFlap, 0.0042);
    hip.add(pocketFlap);

    // Bare Peach Knee Joint + Slender Tapered Calf (`knee` at `z = 0.275`)
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), skinMat);
    kneeCap.position.set(0, 0.0, 0.275);
    hip.add(kneeCap);

    const knee = new THREE.Group();
    knee.position.set(0, 0, 0.275);
    knee.rotation.x = 1.24; // Seated knee bend toward skiff floorboards
    hip.add(knee);

    // Slender youthful bare calf (`z = 0..0.175`)
    const calfGeo = new THREE.CylinderGeometry(0.036, 0.046, 0.175, 12);
    calfGeo.rotateX(Math.PI / 2);
    const calf = new THREE.Mesh(calfGeo, skinMat);
    calf.position.set(0, 0, 0.088);
    calf.castShadow = true;
    addInkOutline(calf, 0.0056);
    knee.add(calf);

    // Off-White Crew Sock (`z = 0.168..0.228`) rising cleanly above sneaker collar!
    const sockGeo = new THREE.CylinderGeometry(0.042, 0.039, 0.064, 12);
    sockGeo.rotateX(Math.PI / 2);
    const sock = new THREE.Mesh(sockGeo, sockWhiteMat);
    sock.position.set(0, 0, 0.198);
    addInkOutline(sock, 0.0052);
    knee.add(sock);

    // ========================================================================
    // Oversized Chunky `messenger.abeto.co` Mid-Top Sneakers!
    // Positioned so the thick Mint-Seafoam outsole rests cleanly ON TOP of the skiff floorboards!
    // ========================================================================
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, 0, 0.246);
    shoeGroup.rotation.x = -1.16;
    knee.add(shoeGroup);

    // Padded chunky mid-top ankle collar
    const collarGeo = new THREE.CylinderGeometry(0.058, 0.062, 0.072, 12);
    collarGeo.scale(1.0, 1.0, 1.12);
    const collar = new THREE.Mesh(collarGeo, sneakerCreamMat);
    collar.position.set(0, 0.026, -0.002);
    collar.castShadow = true;
    addInkOutline(collar, 0.0062);
    shoeGroup.add(collar);

    // Rounded bulbous sneaker vamp / toe-box
    const vampGeo = new THREE.CapsuleGeometry(0.058, 0.095, 6, 12);
    vampGeo.rotateX(Math.PI / 2);
    vampGeo.scale(1.04, 0.78, 1.0);
    const vamp = new THREE.Mesh(vampGeo, sneakerCreamMat);
    vamp.position.set(0, -0.006, 0.046);
    vamp.castShadow = true;
    addInkOutline(vamp, 0.0065);
    shoeGroup.add(vamp);

    // Wide chunky cream forefoot/instep strap across top of sneaker
    const strapGeo = new THREE.BoxGeometry(0.124, 0.028, 0.046);
    const shoeStrap = new THREE.Mesh(strapGeo, sneakerCreamMat);
    shoeStrap.position.set(0, 0.020, 0.038);
    shoeStrap.rotation.x = 0.22;
    addInkOutline(shoeStrap, 0.0045);
    shoeGroup.add(shoeStrap);

    // Tall padded sneaker tongue + Iconic Bright Crimson-Red Rectangular Patch!
    const tongueGeo = new THREE.BoxGeometry(0.066, 0.064, 0.020);
    const tongue = new THREE.Mesh(tongueGeo, sneakerCreamMat);
    tongue.position.set(0, 0.056, 0.034);
    tongue.rotation.x = -0.22;
    addInkOutline(tongue, 0.0045);
    shoeGroup.add(tongue);

    const redBadge = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.034, 0.012), hairTieRedMat);
    redBadge.position.set(0, 0.058, 0.044);
    redBadge.rotation.x = -0.22;
    addInkOutline(redBadge, 0.0032);
    shoeGroup.add(redBadge);

    // Thick Mint-Seafoam (`#56bfa8`) Platform Outsole + Mint Heel Tab!
    const outsoleGeo = new THREE.CapsuleGeometry(0.064, 0.105, 5, 12);
    outsoleGeo.rotateX(Math.PI / 2);
    outsoleGeo.scale(1.06, 0.42, 1.02);
    const outsole = new THREE.Mesh(outsoleGeo, sneakerMintMat);
    outsole.position.set(0, -0.034, 0.042);
    addInkOutline(outsole, 0.0062);
    shoeGroup.add(outsole);

    const heelTab = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.048, 0.020), sneakerMintMat);
    heelTab.position.set(0, 0.018, -0.068);
    addInkOutline(heelTab, 0.0038);
    shoeGroup.add(heelTab);

    return { hip, knee };
  };

  const leftLeg = buildLegRig(-1);
  const rightLeg = buildLegRig(1);

  // ============================================================================
  // 2. SPINE + ASYMMETRIC DIAGONAL CYAN/CREAM T-SHIRT + YELLOW MESSENGER SATCHEL
  // ============================================================================
  const lumbarSpine = new THREE.Group();
  lumbarSpine.position.set(0, 0.105, 0.0);
  pelvisGroup.add(lumbarSpine);

  // Waist bridge tucked inside the overhanging boxy T-shirt so spine pitch never shows a gap
  const waistBridgeGeo = new THREE.CylinderGeometry(0.148, 0.152, 0.15, 14);
  waistBridgeGeo.scale(1.0, 1.0, 0.82);
  const waistBridge = new THREE.Mesh(waistBridgeGeo, cargoShortsMat);
  waistBridge.position.set(0, 0.055, 0.006);
  lumbarSpine.add(waistBridge);

  const chestGroup = new THREE.Group();
  chestGroup.position.set(0, 0.135, 0.0);
  lumbarSpine.add(chestGroup);

  // Loose Boxy Asymmetric Diagonal Color-Block T-Shirt (`y = -0.045..+0.275`, overhangs shorts!)
  const tshirtGeo = createBoxyTShirtGeo(0.32);
  const tshirtMesh = new THREE.Mesh(tshirtGeo, shirtGraphicMat);
  tshirtMesh.position.set(0, 0.115, 0.006);
  tshirtMesh.castShadow = true;
  addInkOutline(tshirtMesh, 0.0072);
  chestGroup.add(tshirtMesh);

  // Sky-Cyan Crew-Neck Collar Ring (`#39a9db`) with crisp ink outline!
  const collarRingGeo = new THREE.TorusGeometry(0.074, 0.016, 7, 18);
  collarRingGeo.rotateX(Math.PI / 2 + 0.08);
  collarRingGeo.scale(1.02, 1.0, 0.94);
  const collarRing = new THREE.Mesh(collarRingGeo, shirtCyanMat);
  collarRing.position.set(0, 0.274, 0.008);
  addInkOutline(collarRing, 0.0042);
  chestGroup.add(collarRing);

  // ============================================================================
  // Signature Golden-Yellow Crossbody Messenger Satchel (`#f5c642` + Ink Outline)!
  // Strap runs from Right Shoulder (`x = -0.105, y = 0.272`) diagonally across chest & back
  // down to the rounded yellow Messenger Pouch on the Left Hip (`x = +0.188, y = -0.025`)!
  // ============================================================================
  const strapCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.108, 0.276, 0.016),  // Top of right shoulder (`-X`)
      new THREE.Vector3(-0.042, 0.195, 0.148),  // Upper-right front chest
      new THREE.Vector3(0.072, 0.078, 0.156),   // Lower-left front chest
      new THREE.Vector3(0.186, -0.018, 0.082),  // Front anchor of hip satchel (`+X`)
      new THREE.Vector3(0.188, -0.024, -0.058), // Under/behind hip satchel (`+X`)
      new THREE.Vector3(0.068, 0.082, -0.144),  // Lower-left back
      new THREE.Vector3(-0.048, 0.198, -0.136)  // Upper-right back
    ],
    true
  );
  const bagStrapGeo = new THREE.TubeGeometry(strapCurve, 32, 0.017, 6, true);
  const bagStrap = new THREE.Mesh(bagStrapGeo, yellowBagMat);
  bagStrap.castShadow = true;
  addInkOutline(bagStrap, 0.0045);
  chestGroup.add(bagStrap);

  // Plump Rounded Golden-Yellow Messenger Pouch resting on Left Hip (`+X`, viewer's right!)
  const satchelGroup = new THREE.Group();
  satchelGroup.position.set(0.188, -0.038, 0.018);
  satchelGroup.rotation.z = 0.12;
  satchelGroup.rotation.y = 0.10;
  chestGroup.add(satchelGroup);

  const pouchBodyGeo = new THREE.CapsuleGeometry(0.052, 0.088, 6, 12);
  pouchBodyGeo.scale(0.68, 1.0, 1.18);
  const pouchBody = new THREE.Mesh(pouchBodyGeo, yellowBagMat);
  pouchBody.castShadow = true;
  addInkOutline(pouchBody, 0.0058);
  satchelGroup.add(pouchBody);

  // Folded messenger bag top flap with crisp ink outline seam
  const pouchFlapGeo = new THREE.CylinderGeometry(0.056, 0.058, 0.095, 10, 1, false, 0, Math.PI);
  pouchFlapGeo.rotateX(Math.PI / 2);
  pouchFlapGeo.rotateZ(-Math.PI / 2);
  pouchFlapGeo.scale(0.72, 1.02, 1.16);
  const pouchFlap = new THREE.Mesh(pouchFlapGeo, yellowBagMat);
  pouchFlap.position.set(0.008, 0.028, 0);
  addInkOutline(pouchFlap, 0.0046);
  satchelGroup.add(pouchFlap);

  // ============================================================================
  // 3. NECK & EXPRESSIVE MESSENGER HEAD + TWIN ODANGO SPACE BUNS + CURTAIN BANGS
  // ============================================================================
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 0.272, 0.008);
  chestGroup.add(neckGroup);

  const neckGeo = new THREE.CylinderGeometry(0.050, 0.058, 0.115, 12);
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.set(0, 0.036, 0.0);
  addInkOutline(neckMesh, 0.0052);
  neckGroup.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.148, 0.014);
  neckGroup.add(headGroup);

  // Main Stylized Indie-Anime Head (`r = 0.132m`) with crisp ink silhouette!
  const headMesh = new THREE.Mesh(createMessengerHeadGeo(), skinMat);
  headMesh.castShadow = true;
  addInkOutline(headMesh, 0.0068);
  headGroup.add(headMesh);

  // --- A. Minimalist Sculpted Anime Nose ---
  const noseGeo = new THREE.ConeGeometry(0.013, 0.028, 5);
  noseGeo.rotateX(Math.PI * 0.58);
  noseGeo.scale(0.85, 1.0, 0.92);
  const noseMesh = new THREE.Mesh(noseGeo, skinMat);
  noseMesh.position.set(0, -0.008, 0.125);
  headGroup.add(noseMesh);

  // Tiny dark ink nostril/bridge accent line on underside of nose tip
  const noseInk = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.003, 0.006), sharedDarkInkMat);
  noseInk.position.set(0, -0.018, 0.126);
  headGroup.add(noseInk);

  // --- B. Calm Dark Charcoal Almond Eyes & Bold Thick Eyebrows (`step_10.png`) ---
  const buildMessengerEyeAndBrow = (side: -1 | 1): { eyelid: THREE.Mesh; brow: THREE.Mesh } => {
    const eyeRoot = new THREE.Group();
    eyeRoot.position.set(side * 0.045, 0.008, 0.114);
    eyeRoot.rotation.y = side * 0.19;
    headGroup.add(eyeRoot);

    // Subtle off-white almond sclera backing
    const scleraGeo = new THREE.SphereGeometry(0.0175, 10, 8);
    scleraGeo.scale(1.22, 0.72, 0.42);
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    eyeRoot.add(sclera);

    // Bold dark charcoal-ink pupil/iris (`messenger.abeto.co` signature matte dark almond eye!)
    const pupilGeo = new THREE.SphereGeometry(0.0128, 10, 8);
    pupilGeo.scale(1.02, 0.92, 0.46);
    const pupil = new THREE.Mesh(pupilGeo, sharedDarkInkMat);
    pupil.position.set(-side * 0.0015, 0.0, 0.0042);
    eyeRoot.add(pupil);

    // Crisp winged upper ink lash line
    const lashCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.019, -0.001, 0.005),
      new THREE.Vector3(0.0, 0.0105, 0.0095),
      new THREE.Vector3(0.020, 0.0015, 0.0045)
    );
    const lash = new THREE.Mesh(
      new THREE.TubeGeometry(lashCurve, 8, 0.0030, 5, false),
      sharedDarkInkMat
    );
    eyeRoot.add(lash);

    // Blinkable peach upper eyelid
    const eyelidGeo = new THREE.SphereGeometry(0.0195, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.54);
    eyelidGeo.scale(1.20, 0.78, 0.52);
    const eyelid = new THREE.Mesh(eyelidGeo, skinMat);
    eyelid.rotation.x = -0.92;
    eyeRoot.add(eyelid);

    // Signature Bold, Thick Charcoal-Black Eyebrow (`step_10.png`!)
    const browCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-side * 0.020, -0.002, 0.002),
      new THREE.Vector3(0.0, 0.0045, 0.006),
      new THREE.Vector3(side * 0.022, 0.002, -0.004)
    );
    const brow = new THREE.Mesh(
      new THREE.TubeGeometry(browCurve, 7, 0.0065, 6, false),
      sharedDarkInkMat
    );
    brow.position.set(side * 0.046, 0.036, 0.118);
    brow.rotation.y = side * 0.17;
    headGroup.add(brow);

    return { eyelid, brow };
  };

  const leftEyeParts = buildMessengerEyeAndBrow(-1);
  const rightEyeParts = buildMessengerEyeAndBrow(1);

  // --- C. Minimalist Ink-Line Mouth + Joyful Catch Celebration Grin ---
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.046, 0.114);
  headGroup.add(mouthGroup);

  const mouthLineCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.017, -0.001, 0.001),
    new THREE.Vector3(0.0, 0.0012, 0.0055),
    new THREE.Vector3(0.017, -0.0005, 0.001)
  );
  const mouthLine = new THREE.Mesh(
    new THREE.TubeGeometry(mouthLineCurve, 6, 0.0026, 5, false),
    sharedDarkInkMat
  );
  mouthGroup.add(mouthLine);

  // Happy open anime smile when hoisting a caught fish!
  const smileOpenMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.018, 10, 6, 0, Math.PI, 0, Math.PI),
    smileTongueMat
  );
  smileOpenMesh.rotation.x = Math.PI * 0.5;
  smileOpenMesh.scale.set(1.15, 0.36, 0.75);
  smileOpenMesh.position.set(0, -0.003, 0.003);
  const teethStrip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.005, 0.006), teethMat);
  teethStrip.position.set(0, 0.004, 0.003);
  smileOpenMesh.add(teethStrip);
  smileOpenMesh.visible = false;
  mouthGroup.add(smileOpenMesh);

  // --- D. Stylized Rounded Ears with Mauve Inner Concha Shadow ---
  [-1, 1].forEach((side) => {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.120, -0.006, -0.006);
    earGroup.rotation.y = -side * 0.24;

    const earGeo = new THREE.SphereGeometry(0.025, 10, 8);
    earGeo.scale(0.52, 1.12, 0.86);
    const ear = new THREE.Mesh(earGeo, skinMat);
    addInkOutline(ear, 0.0048);
    earGroup.add(ear);

    const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.013, 7, 6), innerEarShadowMat);
    innerEar.scale.set(0.55, 0.95, 0.72);
    innerEar.position.set(side * 0.006, -0.001, 0.004);
    earGroup.add(innerEar);

    headGroup.add(earGroup);
  });

  // --- E. Iconic Dusty Slate-Plum Hair + Twin High Space Buns + Red Hair Ties (`step_10` & `step_18`) ---
  // 1. Main Cranial Hair Dome — tilted BACK (`rotation.x = -0.48`) so front rim stays HIGH (`y >= +0.072`)
  //    leaving 100% of the forehead brows (`y = +0.036`) and dark almond eyes (`y = +0.008`) wide open!
  const hairDomeGeo = new THREE.SphereGeometry(0.137, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
  hairDomeGeo.scale(0.99, 1.03, 1.01);
  const hairDome = new THREE.Mesh(hairDomeGeo, hairMat);
  hairDome.rotation.x = -0.48;
  hairDome.position.set(0, 0.020, -0.012);
  hairDome.castShadow = true;
  addInkOutline(hairDome, 0.0068);
  headGroup.add(hairDome);

  // 2. Neat Tapered Back Nape Bob (`step_18.png` — covers ONLY the back half `-Z` of the skull!)
  const napeBobGeo = new THREE.CylinderGeometry(0.124, 0.096, 0.135, 14, 1, false, Math.PI * 0.55, Math.PI * 0.90);
  const napeBob = new THREE.Mesh(napeBobGeo, hairMat);
  napeBob.position.set(0, -0.022, -0.016);
  addInkOutline(napeBob, 0.0060);
  headGroup.add(napeBob);

  // 3. High Sculpted Asymmetric Forehead Bangs (`bottom edge ~ y = +0.056`, cleanly ABOVE thick eyebrows at `y = +0.036`!)
  const bangSweeps: [number, number, number, number, number, number][] = [
    [-0.062, 0.090, 0.102, 0.044, 0.034, 0.28],  // Right-temple bang sweep
    [-0.010, 0.092, 0.114, 0.052, 0.035, 0.10],  // Center-right bang lobe above brow
    [0.056, 0.092, 0.104, 0.042, 0.032, -0.28]   // Left-temple bang sweep after signature V-part notch!
  ];
  bangSweeps.forEach(([bx, by, bz, rx, ry, rotZ]) => {
    const bGeo = new THREE.SphereGeometry(1, 12, 10);
    bGeo.scale(rx, ry, 0.028);
    const bang = new THREE.Mesh(bGeo, hairMat);
    bang.position.set(bx, by, bz);
    bang.rotation.z = rotZ;
    bang.rotation.x = -0.24;
    addInkOutline(bang, 0.0048);
    headGroup.add(bang);
  });

  // 4. Curved Cheek Side-Locks framing in front of the ears (leaving eyes & brows completely clear!)
  [-1, 1].forEach((side) => {
    const lockCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(side * 0.104, 0.068, 0.052),
      new THREE.Vector3(side * 0.120, 0.016, 0.044),
      new THREE.Vector3(side * 0.108, -0.032, 0.032)
    );
    const sideLockGeo = new THREE.TubeGeometry(lockCurve, 8, 0.016, 7, false);
    sideLockGeo.scale(0.68, 1.0, 1.15);
    const sideLock = new THREE.Mesh(sideLockGeo, hairMat);
    addInkOutline(sideLock, 0.0046);
    headGroup.add(sideLock);
  });

  // 5. Twin Prominent High Space Buns (Odango) + Bright Crimson-Red Hair Ties (`#e04848`)!
  [-1, 1].forEach((side) => {
    const bunGroup = new THREE.Group();
    bunGroup.position.set(side * 0.118, 0.106, -0.022);
    // Point local +Y outward along the bun axis (`~48 deg` outward & slightly back)
    bunGroup.rotation.z = -side * 0.78;
    bunGroup.rotation.x = -0.18;
    headGroup.add(bunGroup);

    // Bright Crimson-Red Hair Tie Scrunchie Ring at bun base!
    const tieGeo = new THREE.TorusGeometry(0.040, 0.0125, 8, 16);
    tieGeo.rotateX(Math.PI / 2);
    const hairTie = new THREE.Mesh(tieGeo, hairTieRedMat);
    hairTie.position.set(0, 0.006, 0);
    addInkOutline(hairTie, 0.0038);
    bunGroup.add(hairTie);

    // Plump Round Space Bun
    const bunGeo = new THREE.SphereGeometry(0.056, 14, 12);
    bunGeo.scale(1.04, 0.94, 1.04);
    const bun = new THREE.Mesh(bunGeo, hairMat);
    bun.position.set(0, 0.040, 0);
    bun.castShadow = true;
    addInkOutline(bun, 0.0064);
    bunGroup.add(bun);
  });

  // ============================================================================
  // 4. ASYMMETRIC SHORT SLEEVES (`-X` CYAN, `+X` CREAM) & SLENDER ARMS + HANDS
  // ============================================================================
  const upperArmLen = 0.258;
  const forearmLen = 0.248;

  const buildArmChain = (
    side: -1 | 1
  ): { shoulder: THREE.Group; forearm: THREE.Group; wrist: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.166, 0.218, 0.008);
    chestGroup.add(shoulder);

    // Asymmetric Sleeve Color matching `messenger.abeto.co`:
    // `side === -1` (Character's Right, viewer's left) = Sky-Cyan!
    // `side === +1` (Character's Left, viewer's right) = Off-White Cream!
    const sleeveMat = side < 0 ? shirtCyanMat : shirtCreamMat;

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.054, 12, 10), sleeveMat);
    shoulderCap.castShadow = true;
    addInkOutline(shoulderCap, 0.0058);
    shoulder.add(shoulderCap);

    // Loose flared T-shirt short sleeve (`z = 0..0.155m`)
    const sleeveGeo = new THREE.CylinderGeometry(0.064, 0.052, 0.155, 12);
    sleeveGeo.rotateX(Math.PI / 2);
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.position.set(0, 0, 0.080);
    sleeve.castShadow = true;
    addInkOutline(sleeve, 0.0060);
    shoulder.add(sleeve);

    // Dark interior sleeve cuff shadow disk
    const sleeveHole = new THREE.Mesh(new THREE.CircleGeometry(0.060, 12), sharedDarkInkMat);
    sleeveHole.position.set(0, 0, 0.158);
    shoulder.add(sleeveHole);

    // Slender bare peach upper arm emerging from the loose short sleeve (`z = 0.135..0.258m`)
    const bicepGeo = new THREE.CylinderGeometry(0.033, 0.036, 0.125, 10);
    bicepGeo.rotateX(Math.PI / 2);
    const bicep = new THREE.Mesh(bicepGeo, skinMat);
    bicep.position.set(0, 0, 0.196);
    bicep.castShadow = true;
    addInkOutline(bicep, 0.0052);
    shoulder.add(bicep);

    // Smooth elbow joint
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.033, 9, 9), skinMat);
    elbowJoint.position.set(0, 0, upperArmLen);
    shoulder.add(elbowJoint);

    const forearm = new THREE.Group();
    forearm.position.set(0, 0, upperArmLen);
    shoulder.add(forearm);

    // Slender tapered forearm (`z = 0..0.248m`)
    const forearmGeo = new THREE.CylinderGeometry(0.027, 0.033, forearmLen, 10);
    forearmGeo.rotateX(Math.PI / 2);
    const forearmMesh = new THREE.Mesh(forearmGeo, skinMat);
    forearmMesh.position.set(0, 0, forearmLen * 0.5);
    forearmMesh.castShadow = true;
    addInkOutline(forearmMesh, 0.0052);
    forearm.add(forearmMesh);

    const wrist = buildMessengerHandGroup(side, skinMat);
    wrist.position.set(0, 0, forearmLen);
    forearm.add(wrist);

    return { shoulder, forearm, wrist };
  };

  const leftArm = buildArmChain(-1);
  const rightArm = buildArmChain(1);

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
