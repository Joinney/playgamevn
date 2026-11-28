import * as THREE from 'three';

export interface CuteOtterRig {
  root: THREE.Group;
  rollGroup: THREE.Group;
  skinnedBody: THREE.SkinnedMesh;
  bones: [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone];
  neckPivot: THREE.Group;
  headGroup: THREE.Group;
  leftEyeGroup: THREE.Group;
  rightEyeGroup: THREE.Group;
  frontLeftPaw: THREE.Group;
  frontRightPaw: THREE.Group;
  hindLeftFoot: THREE.Group;
  hindRightFoot: THREE.Group;
  scallopShell: THREE.Group;
}

/**
 * High-Resolution 512x512 Plush River Otter Body Fur Texture:
 * UV mapping:
 *   u = 0.0 (neck collar +Z) -> 1.0 (tail tip -Z)
 *   v = 1.0 (dorsal back +Y, canvas y=0) -> 0.0 (ventral tummy -Y, canvas y=512)
 */
function createOtterBodyFurTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  // Warm sunlit cocoa-cinnamon coat transitioning smoothly to fluffy creamy-latte tummy!
  const bg = ctx.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0.0, '#68432d'); // Rich warm chestnut dorsal ridge
  bg.addColorStop(0.36, '#7f553b'); // Warm milk-chocolate flanks
  bg.addColorStop(0.56, '#a97f61'); // Soft golden-fawn transition
  bg.addColorStop(0.72, '#e4cfb4'); // Feathered cream border
  bg.addColorStop(1.0, '#f7ecda'); // Plush creamy-ivory throat & belly
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Taper belly cream patch out along the tail (u > 0.56 is tail -> rich cocoa all around!)
  const tailGrad = ctx.createLinearGradient(S * 0.50, 0, S * 0.72, 0);
  tailGrad.addColorStop(0, 'rgba(112, 74, 50, 0)');
  tailGrad.addColorStop(1, 'rgba(104, 67, 45, 0.96)');
  ctx.fillStyle = tailGrad;
  ctx.fillRect(S * 0.50, S * 0.45, S * 0.50, S * 0.55);

  // Thousands of fine layered soft fur brush strokes for genuine plush furry warmth!
  for (let i = 0; i < 2200; i++) {
    const x = (i * 73) % S;
    const y = (i * 41 + Math.floor(i / 7) * 13) % S;
    const vNorm = y / S;
    const inTail = x > S * 0.62;

    if (!inTail && vNorm > 0.66) {
      ctx.strokeStyle =
        i % 2 === 0 ? 'rgba(255, 250, 242, 0.36)' : 'rgba(214, 188, 156, 0.28)';
    } else {
      ctx.strokeStyle =
        i % 3 === 0
          ? 'rgba(166, 122, 90, 0.28)'
          : i % 3 === 1
            ? 'rgba(78, 48, 31, 0.30)'
            : 'rgba(198, 154, 118, 0.18)';
    }
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 6, y + ((i % 5) - 2) * 1.1, x + 13, y + ((i % 3) - 1) * 1.6);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * High-Resolution 512x512 Hand-Painted Cute Otter Face Texture!
 * UV mapping on custom sculpted head:
 *   u = 0.5 at center front nose/forehead (+Z), 0.0 / 1.0 at back of skull (-Z)
 *   v = 1.0 at top crown (+Y, canvas y=0), 0.0 at chin/throat (-Y, canvas y=512)
 */
function createOtterHeadTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  // Base warm milk-chocolate fur cap
  const capGrad = ctx.createLinearGradient(0, 0, 0, S);
  capGrad.addColorStop(0.0, '#69432c');
  capGrad.addColorStop(0.48, '#82573d');
  capGrad.addColorStop(0.70, '#c7a282');
  capGrad.addColorStop(1.0, '#f7ecda');
  ctx.fillStyle = capGrad;
  ctx.fillRect(0, 0, S, S);

  // Iconic Asian Small-Clawed Otter Creamy Two-Tone Cheek & Muzzle Mask centered at u = 0.5!
  const maskGrad = ctx.createRadialGradient(S * 0.5, S * 0.68, 18, S * 0.5, S * 0.68, S * 0.36);
  maskGrad.addColorStop(0.0, 'rgba(251, 243, 232, 0.98)');
  maskGrad.addColorStop(0.62, 'rgba(246, 234, 216, 0.92)');
  maskGrad.addColorStop(0.86, 'rgba(222, 196, 168, 0.45)');
  maskGrad.addColorStop(1.0, 'rgba(130, 87, 61, 0)');
  ctx.fillStyle = maskGrad;
  ctx.fillRect(0, 0, S, S);

  // Subtle pale cream fur halos around both eye sockets so dark eyes sparkle & pop!
  [S * 0.39, S * 0.61].forEach((ex) => {
    const eyeHalo = ctx.createRadialGradient(ex, S * 0.42, 4, ex, S * 0.42, 34);
    eyeHalo.addColorStop(0, 'rgba(238, 216, 190, 0.55)');
    eyeHalo.addColorStop(1, 'rgba(130, 87, 61, 0)');
    ctx.fillStyle = eyeHalo;
    ctx.beginPath();
    ctx.arc(ex, S * 0.42, 34, 0, Math.PI * 2);
    ctx.fill();
  });

  // Adorable soft rosy-peach blush on chubby cheeks!
  [S * 0.36, S * 0.64].forEach((bx) => {
    const blush = ctx.createRadialGradient(bx, S * 0.57, 2, bx, S * 0.57, 28);
    blush.addColorStop(0, 'rgba(238, 146, 132, 0.34)');
    blush.addColorStop(1, 'rgba(238, 146, 132, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(bx, S * 0.57, 28, 0, Math.PI * 2);
    ctx.fill();
  });

  // Soft radiating facial fur strokes around crown, cheeks, and muzzle
  for (let i = 0; i < 1400; i++) {
    const x = (i * 67) % S;
    const y = (i * 43 + Math.floor(i / 9) * 11) % S;
    const distMask = Math.hypot((x - S * 0.5) / (S * 0.32), (y - S * 0.68) / (S * 0.28));
    ctx.strokeStyle =
      distMask < 0.85
        ? i % 2 === 0
          ? 'rgba(255, 252, 246, 0.35)'
          : 'rgba(216, 192, 165, 0.24)'
        : i % 2 === 0
          ? 'rgba(168, 124, 92, 0.26)'
          : 'rgba(76, 46, 30, 0.28)';
    ctx.lineWidth = 1.4;
    const ang = Math.atan2(y - S * 0.48, x - S * 0.5);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * 8, y + Math.sin(ang) * 6);
    ctx.stroke();
  }

  // Cute delicate "ω" otter smile line right below nose center (u = 0.5, y ~ 0.60)
  ctx.strokeStyle = 'rgba(72, 42, 32, 0.72)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(S * 0.5, S * 0.55);
  ctx.lineTo(S * 0.5, S * 0.60);
  ctx.moveTo(S * 0.455, S * 0.605);
  ctx.quadraticCurveTo(S * 0.478, S * 0.635, S * 0.5, S * 0.60);
  ctx.quadraticCurveTo(S * 0.522, S * 0.635, S * 0.545, S * 0.605);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Seamless 5-Bone Skinned Sleek Mustelid River Otter Body + Long Buoyant Rudder Tail!
 * True lithe river-otter ~4:1 torso length-to-width ratio (NOT short or chubby!):
 * Neck collar = +0.52 Z, Hips = -0.52 Z, Long tapered tail tip = -1.36 Z (total length = 1.88!).
 */
function createSeamlessOtterBodyGeometry(): THREE.BufferGeometry {
  const rings = 40;
  const radialSegs = 22;
  const zStart = 0.52;
  const zEnd = -1.36;

  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  // 5 Spine Bones spaced along the elongated lithe spine: [+0.36, +0.02, -0.34, -0.72, -1.08]
  const computeSkin = (u: number): [number, number, number, number] => {
    const pos = Math.max(0, Math.min(4, (u - 0.07) * 4.55));
    const b0 = Math.min(3, Math.floor(pos));
    const b1 = b0 + 1;
    const f = pos - b0;
    const sf = f * f * (3 - 2 * f);
    return [b0, b1, 1 - sf, sf];
  };

  for (let i = 0; i <= rings; i++) {
    const u = i / rings; // 0 = neck (+0.52), 0.55 = tail root (-0.51), 1.0 = tail tip (-1.36)
    const z = zStart + (zEnd - zStart) * u;

    let halfW: number;
    let dorsalH: number;
    let ventralH: number;
    let yCenterOffset = 0;

    if (u < 0.55) {
      // Sleek, long, supple, sinuous river-otter neck & streamlined mustelid torso!
      const t = u / 0.55; // 0 at neck -> 1 at tail base
      const neckSlender = 0.112 + Math.sin(Math.pow(t, 0.85) * Math.PI) * 0.042;
      const hipMuscle = Math.exp(-Math.pow((t - 0.72) * 4.2, 2.0)) * 0.014;
      const torsoR = neckSlender + hipMuscle; // Max radius ~0.158 (width ~0.31 vs 1.04m torso = sleek 3.4:1!)
      const collarSmooth = u < 0.03 ? Math.pow(u / 0.03, 0.35) : 1.0;

      halfW = torsoR * 0.96 * collarSmooth;
      dorsalH = torsoR * 0.86 * collarSmooth;
      ventralH = torsoR * 0.82 * collarSmooth;
      // Gentle natural arch so the sleek dorsal back rides cleanly above the waterline!
      yCenterOffset = Math.sin(t * Math.PI) * 0.028 + (1 - t) * 0.025;
    } else {
      // Long, muscular, buoyant otter tail skimming right along the water surface!
      const t = (u - 0.55) / 0.45; // 0 at tail root -> 1 at tail tip
      const taper = Math.cos(t * Math.PI * 0.48);
      halfW = Math.max(0.014, 0.112 * Math.pow(taper, 0.88));
      dorsalH = Math.max(0.011, 0.092 * Math.pow(taper, 0.96));
      ventralH = dorsalH * 0.88;
      // Keep tail buoyant at surface level instead of sinking underwater!
      yCenterOffset = 0.012 * (1 - t * 0.6);
    }

    const [idx0, idx1, w0, w1] = computeSkin(u);

    for (let j = 0; j <= radialSegs; j++) {
      const vFrac = j / radialSegs;
      const theta = vFrac * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const ry = cosT >= 0 ? dorsalH : ventralH;
      const x = sinT * halfW;
      const y = cosT * ry + yCenterOffset;

      positions.push(x, y, z);
      uvs.push(u, cosT * 0.5 + 0.5);
      skinIndices.push(idx0, idx1, 0, 0);
      skinWeights.push(w0, w1, 0, 0);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(d, c, b);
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
 * Sleek, Cute, Authentic River-Otter Head Geometry (streamlined flat-crowned skull & defined muzzle!)
 */
function createSculptedOtterHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.175, 24, 20);
  const pos = geo.attributes.position;
  const uvs = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / 0.175;
    const ny = y / 0.175;
    const nz = z / 0.175;

    // Streamlined hydrodynamic otter skull (sleeker width, longer snout, gently flattened crown)
    x *= 0.98;
    y *= 0.84;
    z *= 1.24;

    // Defined otter whisker-pad cheeks at front muzzle (+Z)
    const cheekPuff =
      Math.exp(-Math.pow(ny + 0.18, 2.0) * 5.0) *
      Math.exp(-Math.pow(nz - 0.62, 2.0) * 4.0) *
      Math.abs(nx);
    x += Math.sign(nx) * cheekPuff * 0.028;
    z += cheekPuff * 0.022;

    // Distinct tapered otter snout projecting forward at +Z
    if (nz > 0.35) {
      const snoutFactor =
        Math.pow((nz - 0.35) / 0.65, 1.2) * Math.exp(-Math.pow(ny + 0.06, 2.0) * 3.0);
      z += snoutFactor * 0.055;
      x *= 1.0 - snoutFactor * 0.16;
      y -= snoutFactor * 0.01;
    }

    pos.setXYZ(i, x, y, z);

    const azim = Math.atan2(nx, nz);
    const u = 0.5 + azim / (Math.PI * 2);
    const v = Math.max(0, Math.min(1, ny * 0.5 + 0.5));
    uvs.setXY(i, u, v);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the Complete Seamless Skinned Cute 3D River Otter Rig!
 */
export function createCuteOtterRig(): CuteOtterRig {
  const root = new THREE.Group();
  const rollGroup = new THREE.Group();
  root.add(rollGroup);

  const bodyFurMat = new THREE.MeshStandardMaterial({
    map: createOtterBodyFurTexture(),
    roughness: 0.52,
    metalness: 0.03
  });
  const headFurMat = new THREE.MeshStandardMaterial({
    map: createOtterHeadTexture(),
    roughness: 0.54,
    metalness: 0.03
  });
  const darkMittenMat = new THREE.MeshStandardMaterial({ color: 0x563624, roughness: 0.58 });
  const outerEarMat = new THREE.MeshStandardMaterial({ color: 0x66412b, roughness: 0.62 });
  const pinkBeanMat = new THREE.MeshStandardMaterial({ color: 0xe29b90, roughness: 0.52 });
  const creamMuzzleMat = new THREE.MeshStandardMaterial({ color: 0xf9eee0, roughness: 0.62 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x321c18, roughness: 0.24, metalness: 0.08 });

  // 1. 5-Bone Elongated Lithe Spine & Buoyant Tail ([+0.36, +0.02, -0.34, -0.72, -1.08])
  const chestBone = new THREE.Bone();
  chestBone.position.set(0, 0, 0.36);

  const midBone = new THREE.Bone();
  midBone.position.set(0, 0, -0.34);
  chestBone.add(midBone);

  const hipBone = new THREE.Bone();
  hipBone.position.set(0, 0, -0.36);
  midBone.add(hipBone);

  const tailBaseBone = new THREE.Bone();
  tailBaseBone.position.set(0, 0, -0.38);
  hipBone.add(tailBaseBone);

  const tailTipBone = new THREE.Bone();
  tailTipBone.position.set(0, 0, -0.36);
  tailBaseBone.add(tailTipBone);

  const bodyGeo = createSeamlessOtterBodyGeometry();
  const skinnedBody = new THREE.SkinnedMesh(bodyGeo, bodyFurMat);
  skinnedBody.frustumCulled = false;
  skinnedBody.castShadow = true;
  skinnedBody.receiveShadow = true;
  skinnedBody.add(chestBone);
  rollGroup.add(skinnedBody);
  root.updateMatrixWorld(true);
  skinnedBody.bind(new THREE.Skeleton([chestBone, midBone, hipBone, tailBaseBone, tailTipBone]));

  // 2. Graceful Arched Mustelid Neck & Cute Whiskered Otter Head
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.055, 0.14); // Relative to chestBone (+0.50 world Z)
  chestBone.add(neckPivot);

  // Smooth furry neck cylinder bridging collar to skull seamlessly even on high periscope lift!
  const neckBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.122, 0.18, 14), bodyFurMat);
  neckBridge.rotation.x = Math.PI / 4;
  neckBridge.position.set(0, 0.035, 0.045);
  neckPivot.add(neckBridge);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.075, 0.105);
  neckPivot.add(headGroup);

  const headMesh = new THREE.Mesh(createSculptedOtterHeadGeometry(), headFurMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Prominent 3D puffy cream whisker-pads right at the front of the snout (+Z = 0.225)!
  [-0.042, 0.042].forEach((mx) => {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), creamMuzzleMat);
    pad.scale.set(1.08, 0.82, 0.95);
    pad.position.set(mx, -0.018, 0.222);
    headGroup.add(pad);
  });

  // Cute heart-button glossy nose + specular highlight!
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), noseMat);
  nose.scale.set(1.22, 0.86, 0.88);
  nose.position.set(0, 0.016, 0.268);
  headGroup.add(nose);

  const noseShine = new THREE.Mesh(
    new THREE.SphereGeometry(0.008, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xfff0ea })
  );
  noseShine.position.set(-0.009, 0.025, 0.292);
  headGroup.add(noseShine);

  // Big, Soulful, Expressive Otter Eyes
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x5c371c });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x100c0b });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const makeExpressiveEye = (side: -1 | 1): THREE.Group => {
    const eg = new THREE.Group();
    eg.position.set(side * 0.082, 0.052, 0.178);
    eg.rotation.y = side * 0.32;
    eg.rotation.x = -0.24;

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), irisMat);
    iris.scale.set(0.88, 1.0, 0.55);
    eg.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.031, 10, 10), pupilMat);
    pupil.scale.set(0.88, 1.0, 0.58);
    pupil.position.set(0, 0.002, 0.006);
    eg.add(pupil);

    const bigGlint = new THREE.Mesh(new THREE.SphereGeometry(0.012, 7, 7), glintMat);
    bigGlint.position.set(-0.009, 0.012, 0.020);
    eg.add(bigGlint);

    const tinyGlint = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), glintMat);
    tinyGlint.position.set(0.010, -0.010, 0.019);
    eg.add(tinyGlint);

    headGroup.add(eg);
    return eg;
  };
  const leftEyeGroup = makeExpressiveEye(-1);
  const rightEyeGroup = makeExpressiveEye(1);

  // Cute Little Rounded Low-Set Otter Ears with Rosy-Cream Inner Fluff!
  [-1, 1].forEach((side) => {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.158, 0.072, 0.01);
    earGroup.rotation.y = side * 0.42;
    earGroup.rotation.z = -side * 0.18;

    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), outerEarMat);
    outer.scale.set(0.72, 0.92, 0.52);
    earGroup.add(outer);

    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), pinkBeanMat);
    inner.scale.set(0.68, 0.82, 0.42);
    inner.position.set(0, -0.002, 0.014);
    earGroup.add(inner);

    headGroup.add(earGroup);
  });

  // SIGNATURE PROMINENT 3D FRONT OTTER WHISKERS (12 Curved Tapered 3D Bristles sprouting right off the front snout!)
  const whiskerMat = new THREE.MeshStandardMaterial({
    color: 0xfffcf5,
    emissive: 0xfff8eb,
    emissiveIntensity: 0.22,
    roughness: 0.35
  });
  [-1, 1].forEach((side) => {
    // 5 fanned muzzle vibrissae per side projecting forward & outward clearly in front of the cheeks!
    const fanSpecs: [number, number, number, number][] = [
      [0.0, 0.258, 0.28, 0.025],    // Upper forward whisker
      [-0.010, 0.262, 0.31, -0.005], // Mid-upper long forward whisker
      [-0.020, 0.258, 0.32, -0.035], // Center longest signature otter whisker
      [-0.028, 0.248, 0.29, -0.062], // Lower-mid drooping whisker
      [-0.034, 0.236, 0.24, -0.082]  // Chin-side whisker
    ];
    fanSpecs.forEach(([yStart, zStart, xSpan, yDrop], wIdx) => {
      const p0 = new THREE.Vector3(side * 0.048, yStart, zStart);
      const p1 = new THREE.Vector3(side * (0.048 + xSpan * 0.52), yStart + yDrop * 0.32, zStart + 0.018 - wIdx * 0.006);
      const p2 = new THREE.Vector3(side * (0.048 + xSpan), yStart + yDrop, zStart - 0.035 - wIdx * 0.012);
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      const wGeo = new THREE.TubeGeometry(curve, 7, 0.0034, 5, false);
      // Taper whisker from root to fine tip!
      const wp = wGeo.attributes.position;
      const wUv = wGeo.attributes.uv;
      for (let k = 0; k < wp.count; k++) {
        const t = wUv.getX(k);
        const center = curve.getPoint(t);
        const taper = 1.0 - t * 0.72;
        wp.setXYZ(
          k,
          center.x + (wp.getX(k) - center.x) * taper,
          center.y + (wp.getY(k) - center.y) * taper,
          center.z + (wp.getZ(k) - center.z) * taper
        );
      }
      wGeo.computeVertexNormals();
      headGroup.add(new THREE.Mesh(wGeo, whiskerMat));
    });

    // Cute subtle eyebrow vibrissa above each eye!
    const browCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(side * 0.072, 0.086, 0.185),
      new THREE.Vector3(side * 0.115, 0.118, 0.175),
      new THREE.Vector3(side * 0.155, 0.112, 0.145)
    );
    headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(browCurve, 5, 0.0022, 4, false), whiskerMat));
  });

  // 3. Sleek Proportionate Front Paws with Pink Toe-Beans & Webbed Hind Flippers!
  const makeFrontPaw = (side: -1 | 1): THREE.Group => {
    const pg = new THREE.Group();
    pg.position.set(side * 0.118, -0.055, -0.02); // Relative to chestBone

    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.085, 6, 8), darkMittenMat);
    arm.position.set(0, -0.04, 0.02);
    arm.rotation.x = -0.35;
    pg.add(arm);

    const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), darkMittenMat);
    mitten.scale.set(1.02, 0.65, 1.25);
    mitten.position.set(0, -0.082, 0.05);
    pg.add(mitten);

    const palmBean = new THREE.Mesh(new THREE.SphereGeometry(0.022, 7, 6), pinkBeanMat);
    palmBean.scale.set(1.1, 0.45, 1.0);
    palmBean.position.set(0, -0.106, 0.045);
    pg.add(palmBean);

    for (let t = -1.5; t <= 1.5; t += 1) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), darkMittenMat);
      toe.position.set(t * 0.015, -0.084, 0.098);
      pg.add(toe);
    }

    chestBone.add(pg);
    return pg;
  };
  const frontLeftPaw = makeFrontPaw(-1);
  const frontRightPaw = makeFrontPaw(1);

  const makeHindFlipper = (side: -1 | 1): THREE.Group => {
    const hg = new THREE.Group();
    hg.position.set(side * 0.125, -0.052, -0.04); // Relative to hipBone

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.09, 6, 8), darkMittenMat);
    thigh.position.set(0, -0.035, -0.02);
    hg.add(thigh);

    const flipper = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), darkMittenMat);
    flipper.scale.set(1.12, 0.4, 1.48);
    flipper.position.set(0, -0.082, 0.032);
    hg.add(flipper);

    const heelPad = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 6), pinkBeanMat);
    heelPad.scale.set(1.0, 0.38, 1.15);
    heelPad.position.set(0, -0.102, 0.032);
    hg.add(heelPad);

    for (let t = -1.5; t <= 1.5; t += 1) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), darkMittenMat);
      toe.scale.set(0.85, 0.65, 1.45);
      toe.position.set(t * 0.019, -0.082, 0.105);
      hg.add(toe);
    }

    hipBone.add(hg);
    return hg;
  };
  const hindLeftFoot = makeHindFlipper(-1);
  const hindRightFoot = makeHindFlipper(1);

  // 4. Detailed Coral-Pink Ribbed Scallop Shell held on creamy chest during back-float!
  const scallopShell = new THREE.Group();
  const shellMainMat = new THREE.MeshStandardMaterial({ color: 0xf4a896, roughness: 0.46 });
  const shellRibMat = new THREE.MeshStandardMaterial({ color: 0xfbe3d8, roughness: 0.48 });
  const valve = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 8), shellMainMat);
  valve.scale.set(1.18, 0.36, 1.05);
  scallopShell.add(valve);
  for (let r = -2; r <= 2; r++) {
    const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.09, 4, 6), shellRibMat);
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = r * 0.22;
    rib.position.set(r * 0.019, -0.015, 0.008);
    scallopShell.add(rib);
  }
  scallopShell.position.set(0, -0.132, -0.06);
  scallopShell.visible = false;
  chestBone.add(scallopShell);

  root.scale.setScalar(1.08);

  return {
    root,
    rollGroup,
    skinnedBody,
    bones: [chestBone, midBone, hipBone, tailBaseBone, tailTipBone],
    neckPivot,
    headGroup,
    leftEyeGroup,
    rightEyeGroup,
    frontLeftPaw,
    frontRightPaw,
    hindLeftFoot,
    hindRightFoot,
    scallopShell
  };
}
