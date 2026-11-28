import * as THREE from 'three';
import { createWovenStrawTexture } from './ProceduralArt';

export interface DetailedAnglerRig {
  /** Root seated on the wooden center thwart (`y = 0.44, z = -0.09`) */
  root: THREE.Group;
  /** Pelvis & Hips (rotates subtly during casting/reeling so waist never separates!) */
  pelvisGroup: THREE.Group;
  /** Lumbar lower-spine pivot (primary torso pitch & yaw) */
  lumbarSpine: THREE.Group;
  /** Thoracic ribcage / upper chest pivot (secondary arch, breathing & shoulder twist) */
  chestGroup: THREE.Group;
  /** Anatomical neck base */
  neckGroup: THREE.Group;
  /** Sculpted human head with eyes, brows, 3D nose, lips, ears, hair & straw hat */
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

/**
 * Subtle warm human skin texture with rosy cheek & nose bridge warmth!
 */
function createHumanSkinTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#f4cbb0');
  g.addColorStop(0.5, '#f1c2a3');
  g.addColorStop(1, '#e6b292');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle sun-kissed cheek & nose warmth across mid-face band
  const cheekL = ctx.createRadialGradient(92, 136, 4, 92, 136, 36);
  cheekL.addColorStop(0, 'rgba(228, 132, 116, 0.28)');
  cheekL.addColorStop(1, 'rgba(228, 132, 116, 0)');
  ctx.fillStyle = cheekL;
  ctx.fillRect(0, 0, 256, 256);

  const cheekR = ctx.createRadialGradient(164, 136, 4, 164, 136, 36);
  cheekR.addColorStop(0, 'rgba(228, 132, 116, 0.28)');
  cheekR.addColorStop(1, 'rgba(228, 132, 116, 0)');
  ctx.fillStyle = cheekR;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Subtle woven indigo denim/canvas fabric texture for the angler's overalls!
 */
function createDenimFabricTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#294d78';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let i = -128; i < 256; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(14, 28, 48, 0.12)';
  for (let y = 0; y < 128; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/**
 * Sculpted anatomical human head geometry:
 * Rounded cranium, natural temple taper, subtle cheekbones, and defined jawline/chin!
 */
function createSculptedHumanHeadGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.108, 24, 20);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / 0.108;
    const ny = y / 0.108;
    const nz = z / 0.108;

    // Realistic human cranial aspect ratio (vertical oval, slightly deeper than wide)
    x *= 0.90;
    y *= 1.08;
    z *= 0.98;

    // Taper lower jaw & chin below cheekbones (ny < 0)
    if (ny < 0.05) {
      const jawT = THREE.MathUtils.clamp((0.05 - ny) / 1.05, 0, 1);
      x *= 1.0 - jawT * 0.28;
      // Forward chin projection on the front lower face (nz > 0)
      if (nz > 0) {
        z += Math.sin(jawT * Math.PI) * 0.008 + Math.pow(jawT, 1.8) * nz * 0.010;
      } else {
        // Taper back of skull inward toward neck occipital base
        z *= 1.0 - jawT * 0.24;
      }
    }

    // Subtle brow ridge & eye-socket hollow on front face (nz > 0.45)
    if (nz > 0.45) {
      const browBump = Math.exp(-Math.pow((ny - 0.22) * 5.5, 2.0)) * Math.exp(-Math.pow(nx * 1.4, 2.0));
      z += browBump * 0.007;

      const eyeSocket =
        Math.exp(-Math.pow((ny - 0.06) * 6.5, 2.0)) *
        Math.exp(-Math.pow((Math.abs(nx) - 0.36) * 4.5, 2.0));
      z -= eyeSocket * 0.006;

      // Subtle cheekbone fullness
      const cheek =
        Math.exp(-Math.pow((ny + 0.14) * 5.0, 2.0)) *
        Math.exp(-Math.pow((Math.abs(nx) - 0.48) * 3.8, 2.0));
      x += Math.sign(nx) * cheek * 0.006;
      z += cheek * 0.005;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Anatomical V-tapered upper torso / ribcage geometry (broad athletic shoulders tapering to waist).
 */
function createAthleticTorsoGeo(
  height: number,
  waistHalfW: number,
  chestHalfW: number,
  waistHalfD: number,
  chestHalfD: number
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1, 1, height, 18, 8, false);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp(y / height + 0.5, 0, 1); // 0 = waist -> 1 = shoulders

    // Natural human trapezius/shoulder slope (no abrupt pinch, blends smoothly into deltoids!)
    const shoulderRound = t > 0.90 ? Math.cos(((t - 0.90) / 0.10) * (Math.PI * 0.32)) : 1.0;
    const hw = THREE.MathUtils.lerp(waistHalfW, chestHalfW, Math.pow(t, 0.72)) * shoulderRound;
    const hd = THREE.MathUtils.lerp(waistHalfD, chestHalfD, Math.sin(t * Math.PI * 0.65) * 0.35 + 0.65) * shoulderRound;

    const frontPec = z > 0 ? Math.sin(t * Math.PI) * 0.010 * z : 0;
    pos.setXYZ(i, x * hw, y, z * hd + frontPec);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Detailed 5-Fingered Sculpted Human Hand (Palm + Opposable Thumb + 4 Curled Grip Fingers)!
 * Oriented so forearm extends along +Z, wrist is at (0,0,0), and curled fingers wrap around a handle at z ~ +0.055!
 */
function buildDetailedHandGroup(side: -1 | 1, skinMat: THREE.Material): THREE.Group {
  const wrist = new THREE.Group();

  // 1. Sculpted Human Palm / Metacarpals
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.026, 0.058), skinMat);
  // Round palm edges slightly via scale/capsule blend
  palm.position.set(0, 0, 0.028);
  wrist.add(palm);

  const palmPad = new THREE.Mesh(new THREE.SphereGeometry(0.030, 8, 8), skinMat);
  palmPad.scale.set(0.95, 0.52, 1.02);
  palmPad.position.set(0, -0.003, 0.028);
  wrist.add(palmPad);

  // 2. Four Articulated Curled Fingers (Index, Middle, Ring, Little) wrapping around grip!
  const fingerWidths = [0.0068, 0.0072, 0.0068, 0.0060];
  const fingerLengths = [0.030, 0.034, 0.031, 0.025];
  const fingerX = [-0.019, -0.0065, 0.0065, 0.0185];

  for (let f = 0; f < 4; f++) {
    // Flip finger order so Index is always on the inner/thumb side (-side * X)!
    const fx = -side * fingerX[f];
    const r = fingerWidths[f];
    const len = fingerLengths[f];

    const fGroup = new THREE.Group();
    fGroup.position.set(fx, 0.002, 0.054);

    // Proximal phalanx curving down around handle
    const p1 = new THREE.Mesh(new THREE.CapsuleGeometry(r, len * 0.55, 4, 6), skinMat);
    p1.rotation.x = Math.PI / 2 + 0.55;
    p1.position.set(0, -0.008, 0.012);
    fGroup.add(p1);

    // Distal/middle phalanx curling back underneath the oar/rod grip
    const p2 = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.88, len * 0.48, 4, 6), skinMat);
    p2.rotation.x = Math.PI / 2 + 1.55;
    p2.position.set(0, -0.024, 0.018);
    fGroup.add(p2);

    wrist.add(fGroup);
  }

  // 3. Opposable 2-Segment Human Thumb (`Ngón cái`) locking the grip on the inner side!
  const thumbSide = -side; // Inner side of hand (right hand -> -X thumb, left hand -> +X thumb)
  const thumbGroup = new THREE.Group();
  thumbGroup.position.set(thumbSide * 0.026, -0.002, 0.020);
  thumbGroup.rotation.y = thumbSide * 0.52;
  thumbGroup.rotation.z = -thumbSide * 0.25;

  const t1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0082, 0.020, 4, 6), skinMat);
  t1.rotation.x = Math.PI / 2 + 0.25;
  t1.position.set(0, -0.004, 0.014);
  thumbGroup.add(t1);

  const t2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0074, 0.016, 4, 6), skinMat);
  t2.rotation.x = Math.PI / 2 + 0.78;
  t2.rotation.y = -thumbSide * 0.35;
  t2.position.set(-thumbSide * 0.004, -0.014, 0.028);
  thumbGroup.add(t2);

  wrist.add(thumbGroup);
  return wrist;
}

/**
 * Builds the Complete Anatomically Proportioned, Expressive 3D Human Angler Rig!
 */
export function createDetailedAnglerRig(ribbonMat: THREE.MeshStandardMaterial): DetailedAnglerRig {
  const root = new THREE.Group();
  root.position.set(0, 0.44, -0.09); // Seated cleanly on wooden center thwart (`y = 0.457`)

  const skinTex = createHumanSkinTexture();
  const skinMat = new THREE.MeshStandardMaterial({
    map: skinTex,
    emissive: 0x3b1d14,
    emissiveIntensity: 0.14,
    roughness: 0.58,
    metalness: 0.01
  });
  const plainSkinMat = new THREE.MeshStandardMaterial({
    color: 0xf0c2a4,
    emissive: 0x3b1d14,
    emissiveIntensity: 0.14,
    roughness: 0.60,
    metalness: 0.01
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: 0xd16b64,
    emissive: 0x381212,
    emissiveIntensity: 0.12,
    roughness: 0.44
  });
  const mouthDarkMat = new THREE.MeshBasicMaterial({ color: 0x4a2022 });
  const teethMat = new THREE.MeshBasicMaterial({ color: 0xfbf7f0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x362319, roughness: 0.78 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x2c1b13, roughness: 0.8 });

  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e4, roughness: 0.78 });
  const shirtCollarMat = new THREE.MeshStandardMaterial({ color: 0xebe4d5, roughness: 0.8 });
  const denimTex = createDenimFabricTexture();
  const overallsMat = new THREE.MeshStandardMaterial({
    map: denimTex,
    color: 0xd8e6f8,
    roughness: 0.82
  });
  const cuffDenimMat = new THREE.MeshStandardMaterial({ color: 0x5c7aa1, roughness: 0.84 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x4d3322, roughness: 0.68 });
  const bootSoleMat = new THREE.MeshStandardMaterial({ color: 0x261b15, roughness: 0.9 });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xd9d0be, roughness: 0.9 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4ad59, metalness: 0.68, roughness: 0.32 });
  const strawTex = createWovenStrawTexture();
  const strawMat = new THREE.MeshStandardMaterial({ map: strawTex, roughness: 0.8, side: THREE.DoubleSide });

  // ============================================================================
  // 1. PELVIS & ARTICULATED LEGS (Hips -> Thighs -> Knees -> Calves -> Laced Boots)
  // ============================================================================
  const pelvisGroup = new THREE.Group();
  root.add(pelvisGroup);

  // Sculpted seated pelvis / denim seat & waist belt
  const pelvisMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.15, 16), overallsMat);
  pelvisMesh.scale.set(1.06, 1.0, 0.84);
  pelvisMesh.position.set(0, 0.06, 0.01);
  pelvisMesh.castShadow = true;
  pelvisGroup.add(pelvisMesh);

  const hipSeatRound = new THREE.Mesh(new THREE.SphereGeometry(0.162, 14, 10), overallsMat);
  hipSeatRound.scale.set(1.04, 0.58, 0.84);
  hipSeatRound.position.set(0, 0.015, 0.0);
  pelvisGroup.add(hipSeatRound);

  // Leather belt & brass belt buckle around waist
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.160, 0.162, 0.036, 16), leatherMat);
  belt.scale.set(1.06, 1.0, 0.85);
  belt.position.set(0, 0.125, 0.01);
  pelvisGroup.add(belt);

  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.042, 0.018), brassMat);
  beltBuckle.position.set(0, 0.125, 0.148);
  pelvisGroup.add(beltBuckle);

  const buildLegRig = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, 0.045, 0.05);
    hip.rotation.y = side * 0.11; // Natural relaxed outward knee splay!
    hip.rotation.x = -0.10; // Thigh slightly angled up toward knee
    pelvisGroup.add(hip);

    // Tapered anatomical thigh (hip -> knee along +Z, length 0.30m)
    const thighGeo = new THREE.CylinderGeometry(0.068, 0.084, 0.29, 12);
    thighGeo.rotateX(Math.PI / 2);
    const thigh = new THREE.Mesh(thighGeo, overallsMat);
    thigh.position.set(0, 0, 0.145);
    thigh.castShadow = true;
    hip.add(thigh);

    // Rounded knee joint cap (`Đầu gối`)
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.069, 10, 10), overallsMat);
    kneeCap.position.set(0, 0.004, 0.29);
    hip.add(kneeCap);

    const knee = new THREE.Group();
    knee.position.set(0, 0, 0.29);
    knee.rotation.x = 1.24; // Natural seated knee bend (~71 deg down toward floorboard!)
    hip.add(knee);

    // Tapered calf / shin (extends along +Z of knee = downward/forward toward floorboards, length 0.27m)
    const shinGeo = new THREE.CylinderGeometry(0.048, 0.064, 0.24, 12);
    shinGeo.rotateX(Math.PI / 2);
    const shin = new THREE.Mesh(shinGeo, overallsMat);
    shin.position.set(0, 0, 0.12);
    shin.castShadow = true;
    knee.add(shin);

    // Rolled-up light denim trouser cuff + knitted fisherman sock!
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.038, 12), cuffDenimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0, 0.228);
    knee.add(cuff);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.045, 10), sockMat);
    sock.rotation.x = Math.PI / 2;
    sock.position.set(0, 0, 0.255);
    knee.add(sock);

    // Detailed Laced Leather Fisherman Boot (`Giày bốt da`)
    const bootGroup = new THREE.Group();
    bootGroup.position.set(0, 0, 0.285);
    bootGroup.rotation.x = -1.18; // Levels boot sole flat/braced against the boat ribs!
    knee.add(bootGroup);

    const ankleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.050, 0.065, 10), leatherMat);
    ankleCollar.position.set(0, 0.025, 0);
    bootGroup.add(ankleCollar);

    const vamp = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.095, 5, 10), leatherMat);
    vamp.rotation.x = Math.PI / 2;
    vamp.scale.set(1.0, 0.78, 1.0);
    vamp.position.set(0, -0.008, 0.042);
    vamp.castShadow = true;
    bootGroup.add(vamp);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.022, 0.185), bootSoleMat);
    sole.position.set(0, -0.036, 0.040);
    bootGroup.add(sole);

    // Brass bootlace eyelets accent
    const laceStrip = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.012, 0.055), brassMat);
    laceStrip.rotation.x = 0.42;
    laceStrip.position.set(0, 0.022, 0.036);
    bootGroup.add(laceStrip);

    return { hip, knee };
  };

  const leftLeg = buildLegRig(-1);
  const rightLeg = buildLegRig(1);

  // ============================================================================
  // 2. ARTICULATED LUMBAR & THORACIC SPINE + TAILORED FISHERMAN SHIRT & OVERALLS
  // ============================================================================
  const lumbarSpine = new THREE.Group();
  lumbarSpine.position.set(0, 0.11, 0.0); // Relative to pelvis
  pelvisGroup.add(lumbarSpine);

  // Lower abdomen / waist bridge so bending forward/back never reveals any gap!
  const abdomen = new THREE.Mesh(
    createAthleticTorsoGeo(0.18, 0.152, 0.168, 0.122, 0.132),
    overallsMat
  );
  abdomen.position.set(0, 0.075, 0.008);
  abdomen.castShadow = true;
  lumbarSpine.add(abdomen);

  const chestGroup = new THREE.Group();
  chestGroup.position.set(0, 0.15, 0.0);
  lumbarSpine.add(chestGroup);

  // Sculpted V-tapered upper ribcage in warm cream linen Henley shirt
  const ribcage = new THREE.Mesh(
    createAthleticTorsoGeo(0.28, 0.156, 0.184, 0.122, 0.136),
    shirtMat
  );
  ribcage.position.set(0, 0.135, 0.006);
  ribcage.castShadow = true;
  chestGroup.add(ribcage);

  // Curved Concentric Denim Bib Apron + Chest Pocket + Contoured Straps (ZERO zig-zag clipping!)
  const bibShellMat = overallsMat.clone();
  bibShellMat.side = THREE.DoubleSide;

  const frontBibGeo = new THREE.CylinderGeometry(0.182, 0.166, 0.168, 16, 1, true, -0.58, 1.16);
  frontBibGeo.scale(1.02, 1.0, 0.89);
  const frontBib = new THREE.Mesh(frontBibGeo, bibShellMat);
  frontBib.position.set(0, 0.084, 0.010);
  chestGroup.add(frontBib);

  const bibPocketGeo = new THREE.CylinderGeometry(0.186, 0.178, 0.078, 10, 1, true, -0.28, 0.56);
  bibPocketGeo.scale(1.02, 1.0, 0.91);
  const bibPocket = new THREE.Mesh(bibPocketGeo, cuffDenimMat);
  bibPocket.position.set(0, 0.082, 0.012);
  chestGroup.add(bibPocket);

  const backBibGeo = new THREE.CylinderGeometry(0.182, 0.166, 0.158, 14, 1, true, Math.PI - 0.52, 1.04);
  backBibGeo.scale(1.02, 1.0, 0.87);
  const backBib = new THREE.Mesh(backBibGeo, bibShellMat);
  backBib.position.set(0, 0.080, 0.004);
  chestGroup.add(backBib);

  [-1, 1].forEach((side) => {
    // Curved shoulder strap riding cleanly outside the linen shirt over the trapezius!
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.086, 0.162, 0.154),
      new THREE.Vector3(side * 0.096, 0.252, 0.118),
      new THREE.Vector3(side * 0.100, 0.286, 0.020),
      new THREE.Vector3(side * 0.096, 0.256, -0.098),
      new THREE.Vector3(side * 0.082, 0.152, -0.140)
    ]);
    const strapGeo = new THREE.TubeGeometry(strapCurve, 14, 0.020, 6, false);
    strapGeo.scale(1.22, 0.42, 1.0);
    const strap = new THREE.Mesh(strapGeo, overallsMat);
    chestGroup.add(strap);

    // Brass overall buckle clasp on front chest!
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.022, 0.012), brassMat);
    clasp.position.set(side * 0.086, 0.166, 0.158);
    clasp.rotation.y = side * 0.30;
    chestGroup.add(clasp);
  });

  // Neat folded linen shirt collar & throat base (zero protruding neck sphere!)
  const shirtCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.015, 6, 16, Math.PI * 1.55),
    shirtCollarMat
  );
  shirtCollar.rotation.x = Math.PI / 2 + 0.10;
  shirtCollar.rotation.z = Math.PI * 0.725;
  shirtCollar.position.set(0, 0.274, 0.008);
  chestGroup.add(shirtCollar);

  // ============================================================================
  // 3. ANATOMICAL NECK & SCULPTED HUMAN HEAD + FULL 3D FACIAL FEATURES + HAT
  // ============================================================================
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 0.272, 0.008);
  chestGroup.add(neckGroup);

  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.064, 0.125, 14), plainSkinMat);
  neckMesh.position.set(0, 0.036, 0.0);
  neckMesh.castShadow = true;
  neckGroup.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.132, 0.012);
  neckGroup.add(headGroup);

  // Main Sculpted Human Cranium,Cheeks & Jaw
  const headMesh = new THREE.Mesh(createSculptedHumanHeadGeo(), skinMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // --- A. 3D Sculpted Human Nose (`Sống mũi, chóp mũi & hai cánh mũi`) ---
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0, -0.006, 0.104);
  headGroup.add(noseGroup);

  const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.032, 5, 8), plainSkinMat);
  noseBridge.rotation.x = -0.26;
  noseBridge.scale.set(0.88, 1.0, 0.95);
  noseBridge.position.set(0, 0.014, 0.004);
  noseGroup.add(noseBridge);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 10, 8), plainSkinMat);
  noseTip.scale.set(1.02, 0.86, 1.08);
  noseTip.position.set(0, -0.004, 0.013);
  noseGroup.add(noseTip);

  [-1, 1].forEach((side) => {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 7, 6), plainSkinMat);
    nostril.scale.set(1.0, 0.78, 0.92);
    nostril.position.set(side * 0.0105, -0.008, 0.006);
    noseGroup.add(nostril);
  });

  // --- B. Expressive 3D Human Eyes, Eyelids & Eyebrows (`Mắt, mí mắt & chân mày`) ---
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xfcfaf7 });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x5c3820 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x120d0b });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lashMat = new THREE.MeshStandardMaterial({ color: 0x2b1b14, roughness: 0.7 });

  const buildEyeAndBrow = (side: -1 | 1): { eyelid: THREE.Mesh; brow: THREE.Mesh } => {
    const eyeRoot = new THREE.Group();
    eyeRoot.position.set(side * 0.036, 0.014, 0.096);
    eyeRoot.rotation.y = side * 0.18;
    headGroup.add(eyeRoot);

    // Almond sclera eyeball (natural calm human eye proportion, not startled!)
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.0148, 12, 10), scleraMat);
    sclera.scale.set(1.16, 0.78, 0.58);
    eyeRoot.add(sclera);

    // Warm chestnut-hazel iris
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0098, 10, 8), irisMat);
    iris.scale.set(1.0, 0.96, 0.45);
    iris.position.set(0, 0, 0.0068);
    eyeRoot.add(iris);

    // Dark pupil
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0056, 8, 8), pupilMat);
    pupil.scale.set(1.0, 0.96, 0.48);
    pupil.position.set(0, 0, 0.0092);
    eyeRoot.add(pupil);

    // Crisp living eye catchlight!
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 6, 6), glintMat);
    glint.position.set(-side * 0.0030, 0.0032, 0.0115);
    eyeRoot.add(glint);

    // Upper lash crease arc
    const lashCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.0155, 0.001, 0.0065),
      new THREE.Vector3(0.0, 0.0098, 0.0112),
      new THREE.Vector3(0.0155, 0.0005, 0.006)
    );
    const lash = new THREE.Mesh(new THREE.TubeGeometry(lashCurve, 7, 0.0020, 5, false), lashMat);
    eyeRoot.add(lash);

    // Blinkable upper eyelid dome (`Mí mắt chớp tự nhiên`)
    const eyelid = new THREE.Mesh(
      new THREE.SphereGeometry(0.0165, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      plainSkinMat
    );
    eyelid.scale.set(1.15, 0.82, 0.64);
    eyelid.rotation.x = -0.92; // Relaxed warm human upper eyelid rest pose!
    eyeRoot.add(eyelid);

    // Sculpted Curved Eyebrow (`Chân mày`)
    const browCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-side * 0.016, 0.0, 0.0),
      new THREE.Vector3(0.0, 0.006, 0.004),
      new THREE.Vector3(side * 0.018, -0.002, -0.004)
    );
    const brow = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 7, 0.0046, 5, false), browMat);
    brow.position.set(side * 0.037, 0.036, 0.098);
    brow.rotation.y = side * 0.16;
    headGroup.add(brow);

    return { eyelid, brow };
  };

  const leftEyeParts = buildEyeAndBrow(-1);
  const rightEyeParts = buildEyeAndBrow(1);

  // --- C. Sculpted 3D Mouth, Upper/Lower Lips & Expressive Grin (`Miệng & đôi môi`) ---
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.042, 0.098);
  headGroup.add(mouthGroup);

  const upperLipCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.024, 0.003, -0.003),
    new THREE.Vector3(0.0, 0.0035, 0.0075),
    new THREE.Vector3(0.024, 0.003, -0.003)
  );
  const upperLip = new THREE.Mesh(new THREE.TubeGeometry(upperLipCurve, 8, 0.0045, 6, false), lipMat);
  mouthGroup.add(upperLip);

  const lowerLipCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.021, 0.002, -0.003),
    new THREE.Vector3(0.0, -0.0055, 0.0068),
    new THREE.Vector3(0.021, 0.002, -0.003)
  );
  const lowerLip = new THREE.Mesh(new THREE.TubeGeometry(lowerLipCurve, 8, 0.0050, 6, false), lipMat);
  mouthGroup.add(lowerLip);

  // Subtle warm smile corner seam
  const seamCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.025, 0.004, -0.003),
    new THREE.Vector3(0.0, -0.001, 0.0072),
    new THREE.Vector3(0.025, 0.004, -0.003)
  );
  const mouthSeam = new THREE.Mesh(new THREE.TubeGeometry(seamCurve, 8, 0.0022, 4, false), mouthDarkMat);
  mouthGroup.add(mouthSeam);

  // Excited beaming grin mesh (scales smoothly open when celebrating a catch!)
  const smileOpenMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 10, 6, 0, Math.PI, 0, Math.PI),
    teethMat
  );
  smileOpenMesh.rotation.x = Math.PI * 0.5;
  smileOpenMesh.scale.set(1.15, 0.35, 0.01);
  smileOpenMesh.position.set(0, -0.001, 0.003);
  smileOpenMesh.visible = false;
  mouthGroup.add(smileOpenMesh);

  // --- D. Sculpted 3D Human Ears (`Hai vành tai & dái tai`) ---
  [-1, 1].forEach((side) => {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.095, 0.002, -0.004);
    earGroup.rotation.y = -side * 0.28;
    earGroup.rotation.z = -side * 0.08;

    const helix = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0065, 6, 12, Math.PI * 1.35), plainSkinMat);
    helix.rotation.z = side > 0 ? -Math.PI * 0.65 : -Math.PI * 0.35;
    helix.scale.set(0.75, 1.18, 0.85);
    earGroup.add(helix);

    const concha = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), plainSkinMat);
    concha.scale.set(0.42, 1.05, 0.78);
    concha.position.set(-side * 0.003, -0.002, 0);
    earGroup.add(concha);

    headGroup.add(earGroup);
  });

  // --- E. Layered 3D Chestnut Hair Locks (`Mái tóc, tóc mai & tóc gáy`) ---
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.109, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hairCap.scale.set(0.93, 1.06, 1.02);
  hairCap.rotation.x = -0.24;
  hairCap.position.set(0, 0.012, -0.008);
  headGroup.add(hairCap);

  // Windswept front hair fringe / bangs peeking beneath the straw hat brim!
  const bangSpecs: [number, number, number, number, number][] = [
    [-0.045, 0.068, 0.088, 0.35, 0.022],
    [-0.015, 0.074, 0.096, 0.18, 0.025],
    [0.020, 0.072, 0.095, -0.22, 0.024],
    [0.052, 0.064, 0.084, -0.42, 0.020]
  ];
  bangSpecs.forEach(([bx, by, bz, rotZ, r]) => {
    const lock = new THREE.Mesh(new THREE.ConeGeometry(r, 0.058, 6), hairMat);
    lock.scale.set(1.0, 1.0, 0.52);
    lock.position.set(bx, by, bz);
    lock.rotation.x = Math.PI - 0.32;
    lock.rotation.z = rotZ;
    headGroup.add(lock);
  });

  // Sideburns in front of ears + back nape hair
  [-1, 1].forEach((side) => {
    const sideburn = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.038, 4, 6), hairMat);
    sideburn.scale.set(0.55, 1.0, 0.9);
    sideburn.position.set(side * 0.088, 0.018, 0.024);
    sideburn.rotation.x = 0.18;
    headGroup.add(sideburn);
  });

  const napeHair = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.065, 10, 1, false, Math.PI * 0.6, Math.PI * 0.8), hairMat);
  napeHair.position.set(0, -0.048, -0.028);
  headGroup.add(napeHair);

  // --- F. Proportionate Woven Straw Fisherman's Sun Hat (Tilted back so the face shines!) ---
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.086, -0.024);
  hatGroup.rotation.x = -0.24; // Tilted slightly back on the crown so eyes, nose & smile are clearly visible!
  headGroup.add(hatGroup);

  const brimR = 0.355;
  const brimGeo = new THREE.CylinderGeometry(brimR * 0.96, brimR, 0.018, 28, 2);
  const bp = brimGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const rx = bp.getX(i);
    const rz = bp.getZ(i);
    const rFrac = Math.hypot(rx, rz) / brimR;
    // Gentle organic cowboy/angler sun-hat wave: slightly upturned front, shaded sides!
    const arch = Math.cos(Math.atan2(rx, rz) * 2) * 0.014 * rFrac * rFrac;
    bp.setY(i, bp.getY(i) - Math.pow(rFrac, 2.2) * 0.018 + arch);
  }
  brimGeo.computeVertexNormals();
  const brim = new THREE.Mesh(brimGeo, strawMat);
  brim.castShadow = false; // Keep face brightly lit without harsh shadow-map band across nose/lips!
  hatGroup.add(brim);

  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.148, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    strawMat
  );
  crown.scale.set(0.96, 0.82, 1.08);
  crown.position.y = 0.006;
  crown.castShadow = true;
  hatGroup.add(crown);

  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.153, 0.032, 20), ribbonMat);
  ribbon.scale.set(0.96, 1.0, 1.08);
  ribbon.position.y = 0.022;
  hatGroup.add(ribbon);

  // ============================================================================
  // 4. ARTICULATED SHOULDERS, UPPER ARMS, ELBOWS, FOREARMS, WRISTS & 5-FINGER HANDS
  // ============================================================================
  const upperArmLen = 0.265;
  const forearmLen = 0.255;

  const buildArmChain = (
    side: -1 | 1
  ): { shoulder: THREE.Group; forearm: THREE.Group; wrist: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.174, 0.222, 0.008); // Natural human shoulder socket width!
    chestGroup.add(shoulder);

    // Smooth natural deltoid shoulder blend (no bulbous puff-ball!)
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), shirtMat);
    deltoid.scale.set(0.92, 0.96, 0.96);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    // Rolled linen shirt sleeve upper arm (extends along +Z to 0.17m)
    const sleeveGeo = new THREE.CylinderGeometry(0.046, 0.051, 0.165, 12);
    sleeveGeo.rotateX(Math.PI / 2);
    const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    sleeve.position.set(0, 0, 0.088);
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    // Rolled-up shirt sleeve cuff fold!
    const sleeveCuff = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.011, 6, 14), shirtCollarMat);
    sleeveCuff.position.set(0, 0, 0.168);
    shoulder.add(sleeveCuff);

    // Distal bare skin bicep/humerus down to elbow (`z = 0.17..0.265`)
    const lowerBicepGeo = new THREE.CylinderGeometry(0.043, 0.047, 0.10, 10);
    lowerBicepGeo.rotateX(Math.PI / 2);
    const lowerBicep = new THREE.Mesh(lowerBicepGeo, plainSkinMat);
    lowerBicep.position.set(0, 0, 0.218);
    shoulder.add(lowerBicep);

    // Rounded anatomical elbow joint (`Khuỷu tay`)
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), plainSkinMat);
    elbowJoint.position.set(0, 0, upperArmLen);
    shoulder.add(elbowJoint);

    const forearm = new THREE.Group();
    forearm.position.set(0, 0, upperArmLen);
    shoulder.add(forearm);

    // Tapered muscular human forearm (`Cẳng tay` narrowing cleanly into wrist!)
    const forearmGeo = new THREE.CylinderGeometry(0.031, 0.045, forearmLen - 0.025, 12);
    forearmGeo.rotateX(Math.PI / 2);
    const forearmMesh = new THREE.Mesh(forearmGeo, plainSkinMat);
    forearmMesh.position.set(0, 0, (forearmLen - 0.025) * 0.5);
    forearmMesh.castShadow = true;
    forearm.add(forearmMesh);

    // Leather angler wristwatch on left wrist!
    if (side === -1) {
      const watchBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0335, 0.0345, 0.020, 12), leatherMat);
      watchBand.rotation.x = Math.PI / 2;
      watchBand.position.set(0, 0, forearmLen - 0.038);
      forearm.add(watchBand);

      const watchDial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.008, 10), brassMat);
      watchDial.position.set(0, 0.033, forearmLen - 0.038);
      forearm.add(watchDial);
    }

    // Wrist joint + Detailed 5-Finger Hand (`Cổ tay & bàn tay 5 ngón`)
    const wrist = buildDetailedHandGroup(side, plainSkinMat);
    wrist.position.set(0, 0, forearmLen - 0.022);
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
