import * as THREE from 'three';

/**
 * Clones `hair1.drc` and trims long sideburn locks & upper-crown vertices so it sits
 * cleanly under the fitted Backward Red Snapback Cap with full forehead bangs!
 */
export function buildTrimmedCapHairGeometry(
  hair1Geo: THREE.BufferGeometry,
  baseGeo: THREE.BufferGeometry | null
): THREE.BufferGeometry {
  const trimmedGeo = hair1Geo.clone();
  const posAttr = trimmedGeo.attributes.position as THREE.BufferAttribute;
  if (!posAttr) return trimmedGeo;

  let headMidY = 1.50;
  if (baseGeo && baseGeo.attributes.position) {
    const bp = baseGeo.attributes.position;
    let minHy = Infinity;
    let maxHy = -Infinity;
    for (let k = 0; k < bp.count; k++) {
      const vy = bp.getY(k);
      if (vy > 1.34) {
        if (vy < minHy) minHy = vy;
        if (vy > maxHy) maxHy = vy;
      }
    }
    if (minHy < maxHy) headMidY = (minHy + maxHy) * 0.5;
  }

  const sideCutY = headMidY - 0.015;
  const capRimY = headMidY + 0.024;
  const frontCapRimY = headMidY + 0.064;
  for (let k = 0; k < posAttr.count; k++) {
    let vx = posAttr.getX(k);
    let vy = posAttr.getY(k);
    let vz = posAttr.getZ(k);
    // 1a. Compress back/side crown hair (`vz < 0.03`) inside the red cap
    if (vy > capRimY && vz < 0.03) {
      const blend = THREE.MathUtils.clamp((vy - capRimY) / 0.04, 0, 1);
      const shrink = 1 - blend * 0.22;
      vx *= shrink;
      vz *= shrink;
    } else if (vy > frontCapRimY) {
      // 1b. Gently tuck ONLY the high tips above the front cap rim inside the cap
      const blend = THREE.MathUtils.clamp((vy - frontCapRimY) / 0.03, 0, 1);
      const shrink = 1 - blend * 0.16;
      vx *= shrink;
      vz *= shrink;
    }
    // 2. Shorten long sideburn locks (`hai bên mai`) cleanly to mid-ear level
    if (Math.abs(vx) > 0.072 && vz > -0.055 && vy < sideCutY) {
      const excess = sideCutY - vy;
      vy = sideCutY - excess * 0.12;
      const pullIn = Math.min(0.14, excess * 0.65);
      vx *= 1 - pullIn;
      vz *= 1 - pullIn * 0.5;
    }
    posAttr.setXYZ(k, vx, vy, vz);
  }
  posAttr.needsUpdate = true;
  trimmedGeo.computeVertexNormals();
  return trimmedGeo;
}

/**
 * Paints a crisp 512x256 6-panel red snapback cap texture with clean stitching seams
 * and the centered front keyhole arch + adjustable snapback strap.
 */
function createBackwardCapTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#e33b2b');
  grad.addColorStop(0.75, '#d43022');
  grad.addColorStop(1, '#ba261a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = 'rgba(110, 16, 12, 0.42)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const x = (i / 6) * 512 + 42;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  ctx.fillStyle = '#9e1c13';
  ctx.fillRect(0, 240, 512, 16);

  const cx = 128; // SphereGeometry u=0.25 faces +Z front!
  ctx.fillStyle = '#23242a';
  ctx.beginPath();
  ctx.arc(cx, 224, 34, Math.PI, 0, false);
  ctx.lineTo(cx + 34, 256);
  ctx.lineTo(cx - 34, 256);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#18181c';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#e03929';
  ctx.fillRect(cx - 38, 222, 76, 22);
  ctx.strokeStyle = '#18181c';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(cx - 38, 222, 76, 22);

  ctx.fillStyle = '#991b12';
  for (let d = -2; d <= 2; d++) {
    ctx.beginPath();
    ctx.arc(cx + d * 11, 233, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds the fitted 3D Backward Red Snapback Baseball Cap mounted directly to `headBone` (`bones[5]`).
 */
export function createBackwardRedCapGroup(
  root: THREE.Group,
  headBone: THREE.Bone,
  baseGeo: THREE.BufferGeometry | null,
  outfitGrad: THREE.DataTexture
): THREE.Group {
  root.updateMatrixWorld(true);
  const headCenterWorld = new THREE.Vector3(0, 1.54, 0.01);
  let headR = 0.145;
  if (baseGeo && baseGeo.attributes.position) {
    const p = baseGeo.attributes.position;
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (v.y > 1.34) box.expandByPoint(v);
    }
    if (!box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3());
      const sz = box.getSize(new THREE.Vector3());
      headCenterWorld.copy(c);
      headR = Math.max(0.125, Math.min(0.165, (sz.x + sz.z) * 0.25));
    }
  }

  const headCenterInBone = headBone.worldToLocal(root.localToWorld(headCenterWorld.clone()));
  const g = new THREE.Group();
  g.position.copy(headCenterInBone);

  const capTex = createBackwardCapTexture();
  const capCrownMat = new THREE.MeshToonMaterial({
    map: capTex,
    gradientMap: outfitGrad,
    side: THREE.DoubleSide
  });
  const capRedMat = new THREE.MeshToonMaterial({
    color: 0xd93326,
    gradientMap: outfitGrad,
    side: THREE.DoubleSide
  });
  const capRedDarkMat = new THREE.MeshToonMaterial({
    color: 0xa61f16,
    gradientMap: outfitGrad,
    side: THREE.DoubleSide
  });

  const r = headR;
  const capGroup = new THREE.Group();
  capGroup.position.set(0, -r * 0.015, -r * 0.095);
  capGroup.rotation.x = -0.14;

  const crownGeo = new THREE.SphereGeometry(r * 1.04, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
  crownGeo.scale(1.0, 0.88, 0.98);
  const crown = new THREE.Mesh(crownGeo, capCrownMat);
  crown.castShadow = true;
  crown.receiveShadow = true;
  capGroup.add(crown);

  const topBtn = new THREE.Mesh(new THREE.SphereGeometry(r * 0.072, 12, 8), capRedDarkMat);
  topBtn.scale.set(1, 0.48, 1);
  topBtn.position.set(0, r * 0.91, 0);
  capGroup.add(topBtn);

  const brimShape = new THREE.Shape();
  const bw = r * 0.78;
  const bl = r * 0.96;
  brimShape.moveTo(-bw, 0);
  brimShape.quadraticCurveTo(-bw * 0.90, -bl * 0.86, 0, -bl);
  brimShape.quadraticCurveTo(bw * 0.90, -bl * 0.86, bw, 0);
  brimShape.quadraticCurveTo(0, r * 0.16, -bw, 0);

  const brimGeo = new THREE.ExtrudeGeometry(brimShape, {
    depth: r * 0.034,
    bevelEnabled: true,
    bevelThickness: r * 0.011,
    bevelSize: r * 0.011,
    bevelSegments: 2
  });
  brimGeo.rotateX(Math.PI / 2);
  const bp = brimGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const bx = bp.getX(i);
    const by = bp.getY(i);
    const bz = bp.getZ(i);
    const tipFactor = THREE.MathUtils.clamp(-bz / bl, 0, 1);
    const sideArch = -(bx * bx) / (bw * bw) * r * 0.05 * tipFactor;
    const tipDip = -tipFactor * tipFactor * r * 0.045;
    bp.setY(i, by + sideArch + tipDip);
  }
  brimGeo.computeVertexNormals();

  const brim = new THREE.Mesh(brimGeo, capRedMat);
  brim.position.set(0, -r * 0.055, -r * 0.50);
  brim.rotation.x = 0.0;
  brim.castShadow = true;
  brim.receiveShadow = true;
  capGroup.add(brim);

  g.add(capGroup);
  return g;
}

/**
 * Loads `/assets/vdt-logo.png`, crops border artifacts, keys out the red leather background cleanly,
 * and tints the crisp VDT + swoosh graphic either white (for the red bag) or crimson red (for the white hoodie).
 */
export function createVdtLogoTexture(tintHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const tint = new THREE.Color(tintHex);
  const tr = Math.round(tint.r * 255);
  const tg = Math.round(tint.g * 255);
  const tb = Math.round(tint.b * 255);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.clearRect(0, 0, c.width, c.height);
    const cropL = Math.round(img.width * 0.03);
    const cropR = Math.round(img.width * 0.05);
    const cropT = Math.round(img.height * 0.03);
    const cropB = Math.round(img.height * 0.03);
    ctx.drawImage(
      img,
      cropL,
      cropT,
      img.width - cropL - cropR,
      img.height - cropT - cropB,
      0,
      0,
      c.width,
      c.height
    );
    const id = ctx.getImageData(0, 0, c.width, c.height);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = d[i + 1];
      const b = d[i + 2];
      const gbMin = Math.min(g, b);
      const alpha = THREE.MathUtils.clamp((gbMin - 108) / 88, 0, 1);
      d[i] = tr;
      d[i + 1] = tg;
      d[i + 2] = tb;
      d[i + 3] = Math.round(alpha * 255);
    }
    ctx.putImageData(id, 0, 0);
    tex.needsUpdate = true;
  };
  img.src = '/assets/vdt-logo.png';
  return tex;
}

/**
 * Surgically removes the two flat emblem polygon islands on `top1.drc` (chest emblem + red bag emblem)
 * and builds surface-conformal curved 6x4 skinned decal meshes with uniform chest/bag bone skinning!
 */
export function replaceTop1EmblemsWithVdt(geo: THREE.BufferGeometry): {
  cleanedGeo: THREE.BufferGeometry;
  chestDecalGeo?: THREE.BufferGeometry;
  bagDecalGeo?: THREE.BufferGeometry;
} {
  const pos = geo.attributes.position;
  const idx = geo.index;
  const skinIdxAttr = geo.attributes.skinIndex;
  const skinWgtAttr = geo.attributes.skinWeight;
  if (!pos || !idx || !skinIdxAttr || !skinWgtAttr) {
    return { cleanedGeo: geo };
  }

  const triCount = Math.floor(idx.count / 3);
  const arr = idx.array;

  const vertToKey: string[] = new Array(pos.count);
  for (let v = 0; v < pos.count; v++) {
    vertToKey[v] = `${Math.round(pos.getX(v) * 1500)}_${Math.round(pos.getY(v) * 1500)}_${Math.round(pos.getZ(v) * 1500)}`;
  }

  const keyToTris = new Map<string, number[]>();
  for (let t = 0; t < triCount; t++) {
    for (let c = 0; c < 3; c++) {
      const k = vertToKey[arr[t * 3 + c]];
      let list = keyToTris.get(k);
      if (!list) {
        list = [];
        keyToTris.set(k, list);
      }
      list.push(t);
    }
  }

  const visited = new Uint8Array(triCount);
  const chestTris: number[] = [];
  const bagTris: number[] = [];
  const removeSet = new Set<number>();

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const nTmp = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    if (visited[t]) continue;
    const comp: number[] = [];
    const stack = [t];
    visited[t] = 1;
    while (stack.length > 0) {
      const cur = stack.pop()!;
      comp.push(cur);
      for (let c = 0; c < 3; c++) {
        const k = vertToKey[arr[cur * 3 + c]];
        const nbrs = keyToTris.get(k);
        if (nbrs) {
          for (const nt of nbrs) {
            if (!visited[nt]) {
              visited[nt] = 1;
              stack.push(nt);
            }
          }
        }
      }
    }

    if (comp.length > 36) continue;

    const box = new THREE.Box3();
    const avgN = new THREE.Vector3();
    const verts: THREE.Vector3[] = [];
    for (const ct of comp) {
      const i0 = arr[ct * 3];
      const i1 = arr[ct * 3 + 1];
      const i2 = arr[ct * 3 + 2];
      p0.fromBufferAttribute(pos, i0);
      p1.fromBufferAttribute(pos, i1);
      p2.fromBufferAttribute(pos, i2);
      box.expandByPoint(p0);
      box.expandByPoint(p1);
      box.expandByPoint(p2);
      verts.push(p0.clone(), p1.clone(), p2.clone());
      e1.subVectors(p1, p0);
      e2.subVectors(p2, p0);
      nTmp.crossVectors(e1, e2);
      avgN.add(nTmp);
    }

    const diag = box.min.distanceTo(box.max);
    if (diag > 0.17 || avgN.lengthSq() < 1e-10) continue;
    avgN.normalize();

    const center = box.getCenter(new THREE.Vector3());
    let minProj = Infinity;
    let maxProj = -Infinity;
    for (const v of verts) {
      const proj = v.clone().sub(center).dot(avgN);
      if (proj < minProj) minProj = proj;
      if (proj > maxProj) maxProj = proj;
    }
    if (maxProj - minProj > 0.025) continue;

    if (center.z > 0.05 && center.y > 1.05 && center.y < 1.38 && avgN.z > 0.45) {
      for (const ct of comp) {
        chestTris.push(ct);
        removeSet.add(ct);
      }
    } else if (center.z < -0.05 && center.y > 0.72 && center.y < 1.32 && avgN.z < -0.35) {
      for (const ct of comp) {
        bagTris.push(ct);
        removeSet.add(ct);
      }
    }
  }

  const kept: number[] = [];
  for (let t = 0; t < triCount; t++) {
    if (!removeSet.has(t)) {
      kept.push(arr[t * 3], arr[t * 3 + 1], arr[t * 3 + 2]);
    }
  }
  if (removeSet.size > 0) {
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(kept), 1));
  }

  const buildConformalDecal = (
    tris: number[],
    targetW: number,
    shiftU: number,
    shiftV: number,
    tiltRad: number
  ): THREE.BufferGeometry | undefined => {
    if (tris.length === 0) return undefined;

    const avgN = new THREE.Vector3();
    const center = new THREE.Vector3();
    const pts: THREE.Vector3[] = [];
    const refVertIdx = arr[tris[0] * 3];

    for (const ct of tris) {
      const i0 = arr[ct * 3];
      const i1 = arr[ct * 3 + 1];
      const i2 = arr[ct * 3 + 2];
      p0.fromBufferAttribute(pos, i0);
      p1.fromBufferAttribute(pos, i1);
      p2.fromBufferAttribute(pos, i2);
      pts.push(p0.clone(), p1.clone(), p2.clone());
      e1.subVectors(p1, p0);
      e2.subVectors(p2, p0);
      nTmp.crossVectors(e1, e2);
      avgN.add(nTmp);
    }
    for (const p of pts) center.add(p);
    center.divideScalar(pts.length);
    avgN.normalize();

    const worldUp = new THREE.Vector3(0, 1, 0);
    const baseU = new THREE.Vector3().crossVectors(worldUp, avgN).normalize();
    const baseV = new THREE.Vector3().crossVectors(avgN, baseU).normalize();
    const cosT = Math.cos(tiltRad);
    const sinT = Math.sin(tiltRad);
    const U = baseU.clone().multiplyScalar(cosT).addScaledVector(baseV, sinT).normalize();
    const V = baseV.clone().multiplyScalar(cosT).addScaledVector(baseU, -sinT).normalize();

    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const p of pts) {
      const rel = p.clone().sub(center);
      const du = rel.dot(U);
      const dv = rel.dot(V);
      if (du < minU) minU = du;
      if (du > maxU) maxU = du;
      if (dv < minV) minV = dv;
      if (dv > maxV) maxV = dv;
    }

    const midU = (minU + maxU) * 0.5 + shiftU;
    const midV = (minV + maxV) * 0.5 + shiftV;
    center.addScaledVector(U, midU).addScaledVector(V, midV);

    const targetH = targetW / 1.62;
    const hw = targetW * 0.5;
    const hh = targetH * 0.5;

    const nearbyTris: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; n: THREE.Vector3 }[] = [];
    const searchR = targetW * 1.45;
    for (let k = 0; k < kept.length; k += 3) {
      const ia = kept[k], ib = kept[k + 1], ic = kept[k + 2];
      const va = new THREE.Vector3().fromBufferAttribute(pos, ia);
      if (va.distanceTo(center) > searchR) continue;
      const vb = new THREE.Vector3().fromBufferAttribute(pos, ib);
      const vc = new THREE.Vector3().fromBufferAttribute(pos, ic);
      const tn = new THREE.Vector3().subVectors(vb, va).cross(new THREE.Vector3().subVectors(vc, va));
      if (tn.lengthSq() < 1e-12) continue;
      tn.normalize();
      if (tn.dot(avgN) > 0.20) {
        nearbyTris.push({ a: va, b: vb, c: vc, n: tn });
      }
    }

    const segU = 6;
    const segV = 4;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const skinIndices: number[] = [];
    const skinWeights: number[] = [];
    const indices: number[] = [];

    const ray = new THREE.Ray();
    const rayDir = avgN.clone().negate();
    const hitPt = new THREE.Vector3();

    for (let iv = 0; iv <= segV; iv++) {
      const fv = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const fu = iu / segU;
        const basePt = center
          .clone()
          .addScaledVector(U, (fu - 0.5) * 2 * hw)
          .addScaledVector(V, (fv - 0.5) * 2 * hh);

        ray.origin.copy(basePt).addScaledVector(avgN, 0.06);
        ray.direction.copy(rayDir);

        let bestDist = Infinity;
        let snappedPt = basePt.clone().addScaledVector(avgN, 0.0032);
        let snappedN = avgN.clone();

        for (const tri of nearbyTris) {
          if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, hitPt)) {
            const d = hitPt.distanceTo(ray.origin);
            if (d < bestDist && d < 0.14) {
              bestDist = d;
              snappedPt.copy(hitPt).addScaledVector(tri.n, 0.0032);
              snappedN.copy(tri.n);
            }
          }
        }

        positions.push(snappedPt.x, snappedPt.y, snappedPt.z);
        normals.push(snappedN.x, snappedN.y, snappedN.z);
        uvs.push(fu, fv);
        skinIndices.push(
          skinIdxAttr.getX(refVertIdx),
          skinIdxAttr.getY(refVertIdx),
          skinIdxAttr.getZ(refVertIdx),
          skinIdxAttr.getW(refVertIdx)
        );
        skinWeights.push(
          skinWgtAttr.getX(refVertIdx),
          skinWgtAttr.getY(refVertIdx),
          skinWgtAttr.getZ(refVertIdx),
          skinWgtAttr.getW(refVertIdx)
        );
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    dGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    dGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    dGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    dGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    dGeo.setIndex(indices);
    return dGeo;
  };

  const chestDecalGeo = buildConformalDecal(chestTris, 0.088, 0.016, 0.004, 0.04);
  const bagDecalGeo = buildConformalDecal(bagTris, 0.145, -0.014, 0.022, 0.34);

  return { cleanedGeo: geo, chestDecalGeo, bagDecalGeo };
}

/**
 * Surgically removes the flat white "Hill" emblem polygon islands on the back of `top2.drc`'s red backpack
 * and replaces them with a centered, surface-conformal curved VDT logo decal!
 */
export function replaceTop2BackpackEmblemWithVdt(bagGeo: THREE.BufferGeometry): {
  cleanedBagGeo: THREE.BufferGeometry;
  bagDecalGeo?: THREE.BufferGeometry;
} {
  const pos = bagGeo.attributes.position;
  const idx = bagGeo.index;
  const skinIdxAttr = bagGeo.attributes.skinIndex;
  const skinWgtAttr = bagGeo.attributes.skinWeight;
  if (!pos || !idx || !skinIdxAttr || !skinWgtAttr) {
    return { cleanedBagGeo: bagGeo };
  }

  const triCount = Math.floor(idx.count / 3);
  const arr = idx.array;

  const vertToKey: string[] = new Array(pos.count);
  for (let v = 0; v < pos.count; v++) {
    vertToKey[v] = `${Math.round(pos.getX(v) * 1500)}_${Math.round(pos.getY(v) * 1500)}_${Math.round(pos.getZ(v) * 1500)}`;
  }

  const keyToTris = new Map<string, number[]>();
  for (let t = 0; t < triCount; t++) {
    for (let c = 0; c < 3; c++) {
      const k = vertToKey[arr[t * 3 + c]];
      let list = keyToTris.get(k);
      if (!list) {
        list = [];
        keyToTris.set(k, list);
      }
      list.push(t);
    }
  }

  const visited = new Uint8Array(triCount);
  const emblemTris: number[] = [];
  const removeSet = new Set<number>();

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const nTmp = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    if (visited[t]) continue;
    const comp: number[] = [];
    const stack = [t];
    visited[t] = 1;
    while (stack.length > 0) {
      const cur = stack.pop()!;
      comp.push(cur);
      for (let c = 0; c < 3; c++) {
        const k = vertToKey[arr[cur * 3 + c]];
        const nbrs = keyToTris.get(k);
        if (nbrs) {
          for (const nt of nbrs) {
            if (!visited[nt]) {
              visited[nt] = 1;
              stack.push(nt);
            }
          }
        }
      }
    }

    // Small flat floating emblem islands on the back face of the red backpack
    if (comp.length > 64) continue;

    const box = new THREE.Box3();
    const avgN = new THREE.Vector3();
    const verts: THREE.Vector3[] = [];
    for (const ct of comp) {
      const i0 = arr[ct * 3];
      const i1 = arr[ct * 3 + 1];
      const i2 = arr[ct * 3 + 2];
      p0.fromBufferAttribute(pos, i0);
      p1.fromBufferAttribute(pos, i1);
      p2.fromBufferAttribute(pos, i2);
      box.expandByPoint(p0);
      box.expandByPoint(p1);
      box.expandByPoint(p2);
      verts.push(p0.clone(), p1.clone(), p2.clone());
      e1.subVectors(p1, p0);
      e2.subVectors(p2, p0);
      nTmp.crossVectors(e1, e2);
      avgN.add(nTmp);
    }

    const diag = box.min.distanceTo(box.max);
    if (diag > 0.28 || avgN.lengthSq() < 1e-10) continue;
    avgN.normalize();

    const center = box.getCenter(new THREE.Vector3());
    let minProj = Infinity;
    let maxProj = -Infinity;
    for (const v of verts) {
      const proj = v.clone().sub(center).dot(avgN);
      if (proj < minProj) minProj = proj;
      if (proj > maxProj) maxProj = proj;
    }
    if (maxProj - minProj > 0.03) continue;

    if (center.z < -0.08 && center.y > 0.72 && center.y < 1.48 && avgN.z < -0.35) {
      for (const ct of comp) {
        emblemTris.push(ct);
        removeSet.add(ct);
      }
    }
  }

  const kept: number[] = [];
  for (let t = 0; t < triCount; t++) {
    if (!removeSet.has(t)) {
      kept.push(arr[t * 3], arr[t * 3 + 1], arr[t * 3 + 2]);
    }
  }
  if (removeSet.size > 0) {
    bagGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(kept), 1));
  }

  if (emblemTris.length === 0) {
    return { cleanedBagGeo: bagGeo };
  }

  const avgN = new THREE.Vector3();
  const center = new THREE.Vector3();
  const pts: THREE.Vector3[] = [];
  const refVertIdx = arr[emblemTris[0] * 3];

  for (const ct of emblemTris) {
    const i0 = arr[ct * 3];
    const i1 = arr[ct * 3 + 1];
    const i2 = arr[ct * 3 + 2];
    p0.fromBufferAttribute(pos, i0);
    p1.fromBufferAttribute(pos, i1);
    p2.fromBufferAttribute(pos, i2);
    pts.push(p0.clone(), p1.clone(), p2.clone());
    e1.subVectors(p1, p0);
    e2.subVectors(p2, p0);
    nTmp.crossVectors(e1, e2);
    avgN.add(nTmp);
  }
  for (const p of pts) center.add(p);
  center.divideScalar(pts.length);
  avgN.normalize();

  const worldUp = new THREE.Vector3(0, 1, 0);
  const U = new THREE.Vector3().crossVectors(worldUp, avgN).normalize();
  const V = new THREE.Vector3().crossVectors(avgN, U).normalize();

  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const p of pts) {
    const rel = p.clone().sub(center);
    const du = rel.dot(U);
    const dv = rel.dot(V);
    if (du < minU) minU = du;
    if (du > maxU) maxU = du;
    if (dv < minV) minV = dv;
    if (dv > maxV) maxV = dv;
  }

  center.addScaledVector(U, (minU + maxU) * 0.5).addScaledVector(V, (minV + maxV) * 0.5);

  const targetW = 0.21;
  const targetH = targetW / 1.62;
  const hw = targetW * 0.5;
  const hh = targetH * 0.5;

  const nearbyTris: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; n: THREE.Vector3 }[] = [];
  const searchR = targetW * 1.65;
  for (let k = 0; k < kept.length; k += 3) {
    const ia = kept[k], ib = kept[k + 1], ic = kept[k + 2];
    const va = new THREE.Vector3().fromBufferAttribute(pos, ia);
    if (va.distanceTo(center) > searchR) continue;
    const vb = new THREE.Vector3().fromBufferAttribute(pos, ib);
    const vc = new THREE.Vector3().fromBufferAttribute(pos, ic);
    const tn = new THREE.Vector3().subVectors(vb, va).cross(new THREE.Vector3().subVectors(vc, va));
    if (tn.lengthSq() < 1e-12) continue;
    tn.normalize();
    if (tn.dot(avgN) > 0.20) {
      nearbyTris.push({ a: va, b: vb, c: vc, n: tn });
    }
  }

  const segU = 6;
  const segV = 4;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const ray = new THREE.Ray();
  const rayDir = avgN.clone().negate();
  const hitPt = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const fv = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const fu = iu / segU;
      const basePt = center
        .clone()
        .addScaledVector(U, (fu - 0.5) * 2 * hw)
        .addScaledVector(V, (fv - 0.5) * 2 * hh);

      ray.origin.copy(basePt).addScaledVector(avgN, 0.06);
      ray.direction.copy(rayDir);

      let bestDist = Infinity;
      let snappedPt = basePt.clone().addScaledVector(avgN, 0.0038);
      let snappedN = avgN.clone();

      for (const tri of nearbyTris) {
        if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, hitPt)) {
          const d = hitPt.distanceTo(ray.origin);
          if (d < bestDist && d < 0.14) {
            bestDist = d;
            snappedPt.copy(hitPt).addScaledVector(tri.n, 0.0038);
            snappedN.copy(tri.n);
          }
        }
      }

      positions.push(snappedPt.x, snappedPt.y, snappedPt.z);
      normals.push(snappedN.x, snappedN.y, snappedN.z);
      uvs.push(fu, fv);
      skinIndices.push(
        skinIdxAttr.getX(refVertIdx),
        skinIdxAttr.getY(refVertIdx),
        skinIdxAttr.getZ(refVertIdx),
        skinIdxAttr.getW(refVertIdx)
      );
      skinWeights.push(
        skinWgtAttr.getX(refVertIdx),
        skinWgtAttr.getY(refVertIdx),
        skinWgtAttr.getZ(refVertIdx),
        skinWgtAttr.getW(refVertIdx)
      );
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  dGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  dGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  dGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  dGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  dGeo.setIndex(indices);

  return { cleanedBagGeo: bagGeo, bagDecalGeo: dGeo };
}


/**
 * Recolors a Backward Snapback Cap group to Red (0), Matte Black (2), or Navy Blue (3).
 */
export function tintBackwardCapGroup(capRoot: THREE.Group, hatIndex: number): void {
  const palette =
    hatIndex === 2
      ? { crown: 0x30363f, brim: 0x252a32, dark: 0x181c22 } // Matte Black
      : hatIndex === 3
        ? { crown: 0x2a4f8c, brim: 0x203f73, dark: 0x162c52 } // Navy Blue
        : { crown: 0xffffff, brim: 0xd93326, dark: 0xa61f16 }; // Original Red (textured crown uses white multiplier)

  let meshIdx = 0;
  capRoot.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      const mat = (o as THREE.Mesh).material as THREE.MeshToonMaterial;
      if (meshIdx === 0) mat.color.setHex(palette.crown);
      else if (meshIdx === 1) mat.color.setHex(palette.dark);
      else mat.color.setHex(palette.brim);
      meshIdx++;
    }
  });
}

/**
 * Builds a cozy 3D beige Angler Bucket Hat (`Nón Tai Bèo Câu Cá`) mounted cleanly on `headBone`.
 */
export function createAnglerBucketHatGroup(
  root: THREE.Group,
  headBone: THREE.Bone,
  baseGeo: THREE.BufferGeometry | null,
  outfitGrad: THREE.DataTexture
): THREE.Group {
  root.updateMatrixWorld(true);
  const headCenterWorld = new THREE.Vector3(0, 1.54, 0.01);
  let headR = 0.145;
  if (baseGeo && baseGeo.attributes.position) {
    const p = baseGeo.attributes.position;
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (v.y > 1.34) box.expandByPoint(v);
    }
    if (!box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3());
      const sz = box.getSize(new THREE.Vector3());
      headCenterWorld.copy(c);
      headR = Math.max(0.125, Math.min(0.165, (sz.x + sz.z) * 0.25));
    }
  }

  const headCenterInBone = headBone.worldToLocal(root.localToWorld(headCenterWorld.clone()));
  const g = new THREE.Group();
  g.position.copy(headCenterInBone);

  const canvasMat = new THREE.MeshToonMaterial({
    color: 0xd8c39e,
    gradientMap: outfitGrad,
    side: THREE.DoubleSide
  });
  const bandMat = new THREE.MeshToonMaterial({
    color: 0x3b6e52,
    gradientMap: outfitGrad
  });

  const r = headR;
  const hat = new THREE.Group();
  hat.position.set(0, r * 0.22, -r * 0.04);
  hat.rotation.x = -0.08;

  // Tapered flat-top bucket crown (sized cleanly outside hair crown)
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 1.06, r * 0.74, 24), canvasMat);
  crown.position.y = r * 0.30;
  crown.castShadow = true;
  hat.add(crown);

  // Decorative olive-green ribbon band
  const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.035, r * 1.075, r * 0.14, 24), bandMat);
  band.position.y = r * 0.02;
  hat.add(band);

  // Sloped 360-deg floppy angler brim
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 1.50, r * 0.18, 28, 1, true), canvasMat);
  brim.position.y = -r * 0.08;
  brim.castShadow = true;
  hat.add(brim);

  g.add(hat);
  return g;
}

/**
 * Builds a stylized 3D Adventure / Fishing Backpack mounted cleanly on the character's upper spine bone.
 * Supports instant recoloring for Forest Green (2), Black-Gold (3), and Ocean Blue (4)!
 */
export function createCustomBackpackGroup(outfitGrad: THREE.DataTexture): {
  group: THREE.Group;
  setStyle: (bagIndex: number) => void;
} {
  const group = new THREE.Group();
  // Positioned cleanly against the upper back of the spine bone
  group.position.set(0, 0.08, -0.16);

  const bodyMat = new THREE.MeshToonMaterial({ color: 0x3d6e4c, gradientMap: outfitGrad });
  const accentMat = new THREE.MeshToonMaterial({ color: 0x8a5a36, gradientMap: outfitGrad });
  const buckleMat = new THREE.MeshToonMaterial({ color: 0xf4c430, gradientMap: outfitGrad });

  const mainPack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.14), bodyMat);
  mainPack.castShadow = true;
  group.add(mainPack);

  const topFlap = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.09, 0.155), accentMat);
  topFlap.position.set(0, 0.14, 0.005);
  group.add(topFlap);

  const frontPocket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.06), accentMat);
  frontPocket.position.set(0, -0.06, -0.085);
  group.add(frontPocket);

  const buckleL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.04, 0.02), buckleMat);
  buckleL.position.set(-0.075, 0.07, -0.082);
  const buckleR = buckleL.clone();
  buckleR.position.x = 0.075;
  group.add(buckleL, buckleR);

  const setStyle = (bagIndex: number) => {
    if (bagIndex === 2) {
      bodyMat.color.setHex(0x3d6e4c); // Forest green
      accentMat.color.setHex(0x8a5a36); // Tan leather
      buckleMat.color.setHex(0xe8c266);
    } else if (bagIndex === 3) {
      bodyMat.color.setHex(0x232830); // Matte black
      accentMat.color.setHex(0x3a414d);
      buckleMat.color.setHex(0xf5c542); // Gold trim
    } else {
      bodyMat.color.setHex(0x266da8); // Ocean blue
      accentMat.color.setHex(0x1b4e7a);
      buckleMat.color.setHex(0xf8fafc);
    }
  };

  return { group, setStyle };
}

/**
 * Generates a rich painted chestnut-brown silky hair-strand texture with crisp vertical strand highlights,
 * warm anime crown angel-ring sheen, and deep wave shadows.
 */
export function createWavyHairTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#724b31');
  grad.addColorStop(0.15, '#7e5539');
  grad.addColorStop(0.26, '#9c704e'); // silky warm crown highlight band (angel ring)
  grad.addColorStop(0.40, '#784e33');
  grad.addColorStop(0.70, '#6c462c');
  grad.addColorStop(0.90, '#5e3b24');
  grad.addColorStop(1.0, '#4f301c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Rich multi-layered wavy hair strand detail (light caramel + deep espresso shadow grooves)
  for (let i = 0; i < 160; i++) {
    const x = (i / 160) * 512;
    const mode = i % 4;
    ctx.strokeStyle =
      mode === 0
        ? 'rgba(218, 174, 134, 0.34)'
        : mode === 1
          ? 'rgba(42, 22, 10, 0.30)'
          : mode === 2
            ? 'rgba(180, 132, 92, 0.20)'
            : 'rgba(65, 36, 18, 0.18)';
    ctx.lineWidth = mode === 0 ? 2.6 : mode === 1 ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 24) {
      const wave = Math.sin(y * 0.032 + i * 0.45) * 4.5 * Math.min(1, y / 180);
      ctx.lineTo(x + wave, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a sleek, thin, tapered anime hair ribbon along a CatmullRomCurve3.
 */
function buildSculptedHairLockGeometry(
  points: THREE.Vector3[],
  widthScale: number,
  thicknessScale: number,
  tubularSegments = 18,
  radialSegments = 8
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);

    const rootTaper = THREE.MathUtils.smoothstep(t, 0.0, 0.12);
    const tipTaper = 1.0 - Math.pow(Math.max(0, (t - 0.45) / 0.55), 1.5);
    const profile = Math.max(0.03, (0.55 + 0.45 * rootTaper) * tipTaper);
    const rw = widthScale * profile;
    const rt = thicknessScale * profile;

    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const ang = (j / radialSegments) * Math.PI * 2;
      v.copy(pt)
        .addScaledVector(N, Math.cos(ang) * rt)
        .addScaledVector(B, Math.sin(ang) * rw);
      positions.push(v.x, v.y, v.z);
      uvs.push(j / radialSegments, t);
    }
  }

  const ringStride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the sleek, fitted 3D Long Wavy Chestnut-Brown Female Hairstyle (`TOC_07` / `hairIndex = 7`)
 * matching the 4 orthographic reference views (Front, Left, Right, Back):
 * - Continuous parametric crown-to-mid-back sculpted wavy shell (ZERO gaps, ZERO spiky tentacles, ZERO bulky helmet!)
 * - Delicate forehead-hugging wispy bangs framing the anime eyes cleanly
 * - Slim cheek & front-shoulder S-wave curls tucked neatly to the body
 */
export interface HairPhysicsUniforms {
  uHairTime: { value: number };
  uHairSpeed: { value: number };
  uHairAir: { value: number };
  uHairHeadY: { value: number };
  /** 0 = no hat, 1 = backward cap, 2 = bucket hat (compresses upper hair cleanly under hat shell!) */
  uHairHatFit: { value: number };
}

/**
 * Creates a silky chestnut-brown MeshToonMaterial with realtime GPU vertex-shader hair physics:
 * - Soft lakeside breeze sway while standing still (`idle`)
 * - Dynamic trailing flow & bounce when walking / running / sprinting
 * - Weightless upward float while jumping / airborne
 * Roots above `uHairHeadY` stay 100% locked to the skull; tips flow freely!
 */
export function createAnimatedWavyHairMaterial(outfitGrad: THREE.DataTexture): {
  material: THREE.MeshToonMaterial;
  uniforms: HairPhysicsUniforms;
} {
  const uniforms: HairPhysicsUniforms = {
    uHairTime: { value: 0 },
    uHairSpeed: { value: 0 },
    uHairAir: { value: 0 },
    uHairHeadY: { value: 1.54 },
    uHairHatFit: { value: 0 }
  };

  const material = new THREE.MeshToonMaterial({
    map: createWavyHairTexture(),
    color: 0xffffff,
    gradientMap: outfitGrad,
    side: THREE.DoubleSide
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHairTime = uniforms.uHairTime;
    shader.uniforms.uHairSpeed = uniforms.uHairSpeed;
    shader.uniforms.uHairAir = uniforms.uHairAir;
    shader.uniforms.uHairHeadY = uniforms.uHairHeadY;
    shader.uniforms.uHairHatFit = uniforms.uHairHatFit;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uHairTime;
      uniform float uHairSpeed;
      uniform float uHairAir;
      uniform float uHairHeadY;
      uniform float uHairHatFit;`
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      // 0. Hat-Hair Layering Compression: when wearing any hat (Hat > Hair), smoothly compress ONLY
      //    the upper hair dome inside the tilted hat shell while staying strictly OUTSIDE the forehead skin
      //    (forehead ~0.130 < compressed hair ~0.136 < hat crown ~0.151 -> ZERO bald forehead & ZERO hair poke-through!).
      if (uHairHatFit > 0.5) {
        vec3 hatC = vec3(0.0, uHairHeadY - 0.002, -0.012);
        vec3 relH = transformed - hatC;
        // Tilted hat rim line: sits higher above the front forehead bangs, lower in the back
        float frontT = smoothstep(-0.08, 0.10, relH.z);
        float rimY = mix(-0.018, 0.056, frontT);
        float aboveRim = smoothstep(rimY - 0.025, rimY + 0.028, relH.y);
        if (aboveRim > 0.001) {
          float radXZ = length(relH.xz);
          float maxXZ = mix(0.128, 0.138, frontT);
          if (radXZ > maxXZ && radXZ > 0.0001) {
            float targetXZ = mix(radXZ, maxXZ, aboveRim);
            transformed.xz = hatC.xz + relH.xz * (targetXZ / radXZ);
          }
          if (relH.y > 0.098) {
            transformed.y = mix(transformed.y, hatC.y + 0.098, aboveRim);
          }
        }
        // Tuck back hair cleanly underneath the backward cap brim (uHairHatFit == 1.0)
        if (uHairHatFit < 1.5 && relH.z < -0.04) {
          float brimBand = smoothstep(-0.082, -0.022, relH.y) * (1.0 - smoothstep(0.022, 0.068, relH.y));
          if (brimBand > 0.001 && transformed.z < -0.124) {
            transformed.z = mix(transformed.z, -0.124, brimBand);
          }
        }
      }
      // 1. Main back & side wavy curtain + high ponytail physics (0 at crown/bangs/knot, 1 toward wavy tips)
      float sideLockMask = smoothstep(0.025, 0.065, position.z) * smoothstep(0.045, 0.085, abs(position.x));
      float verticalDrop = clamp((uHairHeadY - 0.02 - position.y) / 0.40, 0.0, 1.0);
      // High ponytail arch extends cleanly behind the knot (z < -0.15): give the full tail lively bounce & sway!
      float tailArcDrop = clamp((-position.z - 0.155) / 0.22, 0.0, 1.0) * 0.65;
      float hairDrop = max(verticalDrop, tailArcDrop);
      float hairFlex = hairDrop * hairDrop * (1.0 - sideLockMask);
      float runAmt = clamp(uHairSpeed, 0.0, 1.35);

      if (hairFlex > 0.001) {
        // Lively lakeside breeze ripple
        float breezeWave = sin(uHairTime * 2.7 + position.x * 8.5 - hairDrop * 3.8);
        float breezeSide = cos(uHairTime * 2.1 + position.z * 6.5 - hairDrop * 3.0);
        transformed.x += breezeSide * 0.020 * hairFlex;
        transformed.z += (breezeWave * 0.024 - 0.010) * hairFlex;

        // Dynamic running/sprinting trail & lively bounce
        if (runAmt > 0.01) {
          float runBounce = sin(uHairTime * 12.0 - hairDrop * 4.6);
          float runSway = cos(uHairTime * 6.8 + position.x * 5.5 - hairDrop * 3.4);
          transformed.z -= (0.155 * runAmt + 0.040 * runBounce * runAmt) * hairFlex;
          transformed.y += (0.042 * runAmt + 0.022 * abs(runBounce) * runAmt) * hairFlex;
          transformed.x += runSway * 0.032 * runAmt * hairFlex;
        }

        // Weightless airborne float while jumping
        if (uHairAir > 0.01) {
          transformed.y += 0.105 * uHairAir * hairFlex;
          transformed.z -= 0.125 * uHairAir * hairFlex;
        }
      }

      // 2. Dedicated face-safe physics for the two female cheek side-locks (tóc mai nữ):
      //    Roots locked seamlessly to temple/crown; lower tips flutter & stream OUTWARD-and-back
      //    so they have lively wind/run/jump motion while NEVER clipping inward into the cheeks/jaw!
      float lockDrop = clamp((uHairHeadY - 0.01 - position.y) / 0.16, 0.0, 1.0);
      float lockFlex = lockDrop * lockDrop * sideLockMask;
      if (lockFlex > 0.001) {
        float sideSign = position.x >= 0.0 ? 1.0 : -1.0;
        float lockBreeze = sin(uHairTime * 3.1 + sideSign * 1.1 - lockDrop * 2.8);
        float lockFlutter = 0.5 + 0.5 * sin(uHairTime * 2.4 - sideSign * 0.7 - lockDrop * 2.2);

        // Idle lakeside breeze: gentle outward flutter & silky tip sway
        transformed.x += sideSign * (0.004 + 0.010 * lockFlutter) * lockFlex;
        transformed.z += (lockBreeze * 0.009 + 0.003) * lockFlex;
        transformed.y += 0.003 * lockFlutter * lockFlex;

        // Walking / Running: side-locks flare neatly outward past the cheeks & trail back with bounce
        if (runAmt > 0.01) {
          float lockRunWave = sin(uHairTime * 11.5 + sideSign * 0.8 - lockDrop * 3.6);
          transformed.x += sideSign * (0.026 + 0.009 * lockRunWave) * runAmt * lockFlex;
          transformed.z -= (0.022 + 0.007 * lockRunWave) * runAmt * lockFlex;
          transformed.y += (0.009 + 0.008 * abs(lockRunWave)) * runAmt * lockFlex;
        }

        // Jumping / Airborne: soft airy outward & upward lift
        if (uHairAir > 0.01) {
          transformed.x += sideSign * 0.022 * uHairAir * lockFlex;
          transformed.y += 0.024 * uHairAir * lockFlex;
          transformed.z -= 0.012 * uHairAir * lockFlex;
        }
      }`
    );
  };

  return { material, uniforms };
}

/**
 * Builds `TOC_07` (Long Wavy Chestnut-Brown Female Hair) as ONE SINGLE 100% SEAMLESS CONTINUOUS MESH
 * directly from the real artist-sculpted `hair5.drc`:
 *  1. Surgically removes the 2 top space-buns & smooths the upper crown dome.
 *  2. Subdivides lower side/back triangles (2 passes of 1->4 midpoint subdivision with full skinning interpolation)
 *     so the mesh has high-resolution silky geometry.
 *  3. Smoothly stretches & S-wave sculpts the lower side/back vertices downward past the shoulders
 *     with C1-continuous easing (ZERO seam, ZERO hood gap, ZERO temple step, exact artist bangs!).
 */
export function buildBunFreeHair5BaseGeometry(
  hair5Geo: THREE.BufferGeometry,
  baseGeo: THREE.BufferGeometry | null
): THREE.BufferGeometry {
  const geo = hair5Geo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  const idxAttr = geo.index;
  if (!posAttr || !idxAttr) return geo;

  // Estimate head center & skull radius from baseGeo
  const headCenter = new THREE.Vector3(0, 1.54, 0.01);
  let headR = 0.145;
  if (baseGeo && baseGeo.attributes.position) {
    const bp = baseGeo.attributes.position;
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let i = 0; i < bp.count; i++) {
      v.fromBufferAttribute(bp, i);
      if (v.y > 1.34) box.expandByPoint(v);
    }
    if (!box.isEmpty()) {
      headCenter.copy(box.getCenter(new THREE.Vector3()));
      const sz = box.getSize(new THREE.Vector3());
      headR = Math.max(0.125, Math.min(0.165, (sz.x + sz.z) * 0.25));
    }
  }

  // 1. Remove disconnected space-bun polygon islands on upper-left/right
  const arr = idxAttr.array;
  const triCount = Math.floor(idxAttr.count / 3);
  const vertToKey: string[] = new Array(posAttr.count);
  for (let v = 0; v < posAttr.count; v++) {
    vertToKey[v] = `${Math.round(posAttr.getX(v) * 1000)}_${Math.round(posAttr.getY(v) * 1000)}_${Math.round(posAttr.getZ(v) * 1000)}`;
  }
  const keyToTris = new Map<string, number[]>();
  for (let t = 0; t < triCount; t++) {
    for (let c = 0; c < 3; c++) {
      const k = vertToKey[arr[t * 3 + c]];
      let list = keyToTris.get(k);
      if (!list) {
        list = [];
        keyToTris.set(k, list);
      }
      list.push(t);
    }
  }

  const visited = new Uint8Array(triCount);
  const removeSet = new Set<number>();
  const tmp = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    if (visited[t]) continue;
    const comp: number[] = [];
    const stack = [t];
    visited[t] = 1;
    while (stack.length > 0) {
      const cur = stack.pop()!;
      comp.push(cur);
      for (let c = 0; c < 3; c++) {
        const nbrs = keyToTris.get(vertToKey[arr[cur * 3 + c]]);
        if (nbrs) {
          for (const nt of nbrs) {
            if (!visited[nt]) {
              visited[nt] = 1;
              stack.push(nt);
            }
          }
        }
      }
    }

    if (comp.length < triCount * 0.45) {
      const box = new THREE.Box3();
      for (const ct of comp) {
        for (let c = 0; c < 3; c++) {
          tmp.fromBufferAttribute(posAttr, arr[ct * 3 + c]);
          box.expandByPoint(tmp);
        }
      }
      const c = box.getCenter(new THREE.Vector3());
      if (Math.abs(c.x - headCenter.x) > headR * 0.45 && c.y > headCenter.y + headR * 0.35) {
        for (const ct of comp) removeSet.add(ct);
      }
    }
  }

  let curIndices: number[] = [];
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const triN = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    if (removeSet.has(t)) continue;
    const i0 = arr[t * 3];
    const i1 = arr[t * 3 + 1];
    const i2 = arr[t * 3 + 2];
    pA.fromBufferAttribute(posAttr, i0);
    pB.fromBufferAttribute(posAttr, i1);
    pC.fromBufferAttribute(posAttr, i2);
    const cy = (pA.y + pB.y + pC.y) / 3;
    const cx = (pA.x + pB.x + pC.x) / 3;
    const cz = (pA.z + pB.z + pC.z) / 3;
    triN.subVectors(pB, pA).cross(new THREE.Vector3().subVectors(pC, pA));
    if (triN.lengthSq() > 1e-12) triN.normalize();
    // Strip ONLY the front underside neck/chin closing cap (strictly cz > -0.10*headR!)
    // so we NEVER punch holes in the back hair curtain!
    const isUnderChinCap =
      cy < headCenter.y - headR * 0.30 &&
      Math.abs(cx - headCenter.x) < headR * 0.72 &&
      cz > headCenter.z - headR * 0.10;
    if (isUnderChinCap) continue;
    curIndices.push(i0, i1, i2);
  }

  // Smoothly clamp ANY welded bun/cap-flap protrusions onto a sleek, rounded human crown ellipsoid
  // (eliminates both upper-left/right mushroom nubs with ZERO sharp step or ledge!)
  const domeCenter = new THREE.Vector3(headCenter.x, headCenter.y + headR * 0.02, headCenter.z - headR * 0.02);
  const domeRx = headR * 1.05;
  const domeRy = headR * 1.08;
  const domeRz = headR * 1.06;
  const positions: number[] = Array.from(posAttr.array as ArrayLike<number>);
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const uvs: number[] = uvAttr ? Array.from(uvAttr.array as ArrayLike<number>) : new Array((positions.length / 3) * 2).fill(0);
  const skinIdxAttr = geo.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWgtAttr = geo.attributes.skinWeight as THREE.BufferAttribute | undefined;
  const skinIndices: number[] = skinIdxAttr ? Array.from(skinIdxAttr.array as ArrayLike<number>) : [];
  const skinWeights: number[] = skinWgtAttr ? Array.from(skinWgtAttr.array as ArrayLike<number>) : [];
  const hasSkin = Boolean(skinIdxAttr && skinWgtAttr);

  for (let i = 0; i < positions.length / 3; i++) {
    const px = positions[i * 3];
    const py = positions[i * 3 + 1];
    const pz = positions[i * 3 + 2];
    const rx = px - headCenter.x;
    const dy = py - headCenter.y;
    const rz = pz - headCenter.z;
    // Preserve front forehead bangs untouched
    if (rz > headR * 0.36 && Math.abs(rx) < headR * 0.65 && dy < headR * 0.62) continue;
    const upperMask = THREE.MathUtils.smoothstep(dy, headR * 0.06, headR * 0.24);
    if (upperMask > 0.001) {
      const ex = (px - domeCenter.x) / domeRx;
      const ey = (py - domeCenter.y) / domeRy;
      const ez = (pz - domeCenter.z) / domeRz;
      const ellip = Math.hypot(ex, ey, ez);
      if (ellip > 1.0) {
        const targetX = domeCenter.x + (px - domeCenter.x) / ellip;
        const targetY = domeCenter.y + (py - domeCenter.y) / ellip;
        const targetZ = domeCenter.z + (pz - domeCenter.z) / ellip;
        positions[i * 3] = THREE.MathUtils.lerp(px, targetX, upperMask);
        positions[i * 3 + 1] = THREE.MathUtils.lerp(py, targetY, upperMask);
        positions[i * 3 + 2] = THREE.MathUtils.lerp(pz, targetZ, upperMask);
      }
    }
  }

  // 2. Two passes of 1->4 midpoint subdivision on the entire hair mesh so S-waves are silky-smooth (zero sharp facets!)
  const subdivideOnce = () => {
    const edgeMidCache = new Map<string, number>();
    const getMid = (a: number, b: number): number => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const existing = edgeMidCache.get(key);
      if (existing !== undefined) return existing;
      const newIdx = positions.length / 3;
      positions.push(
        (positions[a * 3] + positions[b * 3]) * 0.5,
        (positions[a * 3 + 1] + positions[b * 3 + 1]) * 0.5,
        (positions[a * 3 + 2] + positions[b * 3 + 2]) * 0.5
      );
      uvs.push(
        (uvs[a * 2] + uvs[b * 2]) * 0.5,
        (uvs[a * 2 + 1] + uvs[b * 2 + 1]) * 0.5
      );
      if (hasSkin) {
        // Inherit bone indices/weights cleanly from vertex `a` (all hair vertices follow headBone)
        skinIndices.push(
          skinIndices[a * 4],
          skinIndices[a * 4 + 1],
          skinIndices[a * 4 + 2],
          skinIndices[a * 4 + 3]
        );
        skinWeights.push(
          skinWeights[a * 4],
          skinWeights[a * 4 + 1],
          skinWeights[a * 4 + 2],
          skinWeights[a * 4 + 3]
        );
      }
      edgeMidCache.set(key, newIdx);
      return newIdx;
    };

    const nextIndices: number[] = [];
    for (let i = 0; i < curIndices.length; i += 3) {
      const a = curIndices[i];
      const b = curIndices[i + 1];
      const c = curIndices[i + 2];
      const ab = getMid(a, b);
      const bc = getMid(b, c);
      const ca = getMid(c, a);
      nextIndices.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    curIndices = nextIndices;
  };
  subdivideOnce();
  subdivideOnce();

  // 3. Measure ACTUAL lowest vertex Y per angular sector (initialize to Infinity so high center-back nape is measured accurately!)
  const startY = headCenter.y + headR * 0.18;
  const NUM_SECTORS = 24;
  const sectorMinY = new Float32Array(NUM_SECTORS).fill(Infinity);
  for (let i = 0; i < positions.length / 3; i++) {
    const px = positions[i * 3];
    const py = positions[i * 3 + 1];
    const pz = positions[i * 3 + 2];
    if (py >= startY) continue;
    const rx = px - headCenter.x;
    const rz = pz - headCenter.z;
    // Exclude front forehead bangs from sector measurements
    if (rz > headR * 0.28 && Math.abs(rx) < headR * 0.68) continue;
    const ang = Math.atan2(rx, -rz); // -PI..+PI (0 = center back)
    const sIdx = Math.min(NUM_SECTORS - 1, Math.max(0, Math.floor(((ang + Math.PI) / (Math.PI * 2)) * NUM_SECTORS)));
    if (py < sectorMinY[sIdx]) {
      sectorMinY[sIdx] = py;
    }
  }
  for (let s = 0; s < NUM_SECTORS; s++) {
    if (!Number.isFinite(sectorMinY[s])) {
      sectorMinY[s] = startY - headR * 0.12;
    }
  }
  // Smooth sectorMinY gently with neighbors so there are zero vertical ridges
  const smoothMinY = new Float32Array(NUM_SECTORS);
  for (let s = 0; s < NUM_SECTORS; s++) {
    const prev = sectorMinY[(s - 1 + NUM_SECTORS) % NUM_SECTORS];
    const next = sectorMinY[(s + 1) % NUM_SECTORS];
    smoothMinY[s] = prev * 0.22 + sectorMinY[s] * 0.56 + next * 0.22;
  }

  // 4. Smoothly stretch & S-wave sculpt the ENTIRE back & side hair into a lush, full wavy mid-back curtain!
  for (let i = 0; i < positions.length / 3; i++) {
    const px = positions[i * 3];
    const py = positions[i * 3 + 1];
    const pz = positions[i * 3 + 2];

    if (py >= startY) continue;

    const rx = px - headCenter.x;
    const rz = pz - headCenter.z;

    // STRICT guard: NEVER stretch front forehead bangs over the eyes!
    if (rz > headR * 0.28 && Math.abs(rx) < headR * 0.68) continue;

    const backAndSideFactor = 1.0 - THREE.MathUtils.smoothstep(rz, headR * 0.04, headR * 0.42);
    const sideMask = THREE.MathUtils.smoothstep(Math.abs(rx), headR * 0.56, headR * 0.80);
    const regionMask = Math.max(backAndSideFactor, sideMask);
    if (regionMask <= 0.001) continue;

    const phi = Math.atan2(rx, -rz); // 0 = center back, ±PI/2 = sides
    const sIdx = Math.min(NUM_SECTORS - 1, Math.max(0, Math.floor(((phi + Math.PI) / (Math.PI * 2)) * NUM_SECTORS)));
    const localSpanY = Math.max(headR * 0.06, startY - smoothMinY[sIdx]);

    const u = THREE.MathUtils.clamp((startY - py) / localSpanY, 0, 1);
    const ease = u * u * (3 - 2 * u);
    const weight = ease * regionMask;

    const backBias = Math.max(0, Math.cos(phi)); // 1 at center back, 0 at sides
    const sideBias = Math.abs(Math.sin(phi)); // 1 at left/right cheeks

    // Target bottom height: lush full V/U back curtain reaching mid-back (completely covers neck & upper back!)
    const targetBottomY = headCenter.y - headR * (2.60 + 0.65 * backBias);
    const stretchedY = THREE.MathUtils.lerp(py, targetBottomY, Math.pow(u, 1.05) * regionMask);

    const radialLen = Math.hypot(rx, rz) || 0.001;
    const dirX = rx / radialLen;
    const dirZ = rz / radialLen;

    const earCoverSwell = sideBias * headR * 0.15 * Math.sin(u * Math.PI * 0.75);
    const shoulderSwell = Math.sin(u * Math.PI * 0.85) * headR * (0.30 + 0.08 * sideBias);
    const tipCurlIn = Math.pow(u, 2.3) * headR * 0.16;
    const sWave = Math.sin(u * Math.PI * 2.6 + Math.abs(phi) * 1.4) * headR * 0.145 * Math.sin(u * Math.PI * 0.92);
    const flute = Math.cos(phi * 9.0 + Math.sin(u * Math.PI * 2.3) * 0.9) * headR * 0.052 * u;

    const radialDelta = (earCoverSwell + shoulderSwell - tipCurlIn + sWave + flute) * weight;
    // Generous torso, shoulder-sleeve & backpack clearance so hair drapes cleanly OUTSIDE clothes (ZERO poke-through!)
    const backClear = backBias * headR * (0.72 * Math.sin(u * Math.PI * 0.84) + 0.42 * u) * regionMask;

    let nx = px + dirX * radialDelta;
    let ny = stretchedY;
    let nz = pz + dirZ * radialDelta - backClear;

    // Smooth continuous anti-clipping neck, jacket-shoulder & back guard (zero sleeve/shirt poke-through!)
    if (ny < headCenter.y - headR * 0.42) {
      const torsoT = THREE.MathUtils.clamp((headCenter.y - headR * 0.42 - ny) / (headR * 1.60), 0, 1);
      const minRadX = headR * THREE.MathUtils.lerp(0.68, 1.66, Math.pow(torsoT, 0.62));
      const minRadZ = headR * THREE.MathUtils.lerp(0.66, 1.38, Math.pow(torsoT, 0.65));
      const tx = nx - headCenter.x;
      const tz = nz - (headCenter.z - headR * 0.06);
      const ellip = Math.hypot(tx / minRadX, tz / minRadZ);
      if (ellip < 1.0 && ellip > 1e-4) {
        const backWeight = 1.0 - THREE.MathUtils.smoothstep(Math.abs(tx) / minRadX, 0.32, 0.82);
        const push = 1.08 / ellip;
        const pushedX = headCenter.x + tx * push;
        const pushedZ = headCenter.z - headR * 0.06 + Math.min(tz * push, -minRadZ * 0.30 * backWeight);
        nx = THREE.MathUtils.lerp(pushedX, headCenter.x + tx, backWeight * 0.45);
        nz = Math.min(nz, pushedZ);
      }
    }

    positions[i * 3] = nx;
    positions[i * 3 + 1] = ny;
    positions[i * 3 + 2] = nz;

    // Blend lower hair skinning smoothly from Head (bone 5) -> Upper Chest (bone 2)
    // so tipping/nodding the head NEVER plunges the long back hair through the torso!
    if (hasSkin && u > 0.32) {
      const chestBlend = THREE.MathUtils.smoothstep(u, 0.32, 0.95) * 0.38 * regionMask;
      skinIndices[i * 4] = 5;
      skinIndices[i * 4 + 1] = 2;
      skinIndices[i * 4 + 2] = 0;
      skinIndices[i * 4 + 3] = 0;
      skinWeights[i * 4] = 1 - chestBlend;
      skinWeights[i * 4 + 1] = chestBlend;
      skinWeights[i * 4 + 2] = 0;
      skinWeights[i * 4 + 3] = 0;
    }
  }

  const hair5VertCount = positions.length / 3;
  // 4.5. Append two delicate, cheek-hugging female face-framing side-locks (`tóc mai nữ hai bên`)
  //      DIRECTLY into this single unified SkinnedMesh in bind-pose space, conformed onto the actual
  //      3D cheek/temple surface of `baseGeo` so they merge 100% seamlessly from the crown with ZERO gap!
  const headTris: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3 }[] = [];
  if (baseGeo && baseGeo.attributes.position && baseGeo.index) {
    const bp = baseGeo.attributes.position;
    const bi = baseGeo.index.array;
    const va = new THREE.Vector3();
    const vb = new THREE.Vector3();
    const vc = new THREE.Vector3();
    const minHeadTriY = headCenter.y - headR * 1.25;
    for (let t = 0; t < bi.length; t += 3) {
      va.fromBufferAttribute(bp, bi[t]);
      vb.fromBufferAttribute(bp, bi[t + 1]);
      vc.fromBufferAttribute(bp, bi[t + 2]);
      if ((va.y + vb.y + vc.y) / 3 > minHeadTriY) {
        headTris.push({ a: va.clone(), b: vb.clone(), c: vc.clone() });
      }
    }
  }

  const ray = new THREE.Ray();
  const hitPt = new THREE.Vector3();
  const LOCK_SEGS = 18;
  const LOCK_RAD = 8;

  for (const side of [-1, 1] as const) {
    const sampleY = new Float32Array(LOCK_SEGS + 1);
    const sampleAz = new Float32Array(LOCK_SEGS + 1);
    const sampleR = new Float32Array(LOCK_SEGS + 1);

    let lastValidR = headR * 0.92;
    for (let k = 0; k <= LOCK_SEGS; k++) {
      const t = k / LOCK_SEGS;
      // Starts high inside the upper temple/crown of hair5 -> glides down cheek -> tapers neatly along jaw
      const y = headCenter.y + headR * 0.56 - t * (headR * 1.62);
      // Azimuth from +Z (front) toward ±X (side): 66° at crown -> 57° on cheekbone -> 43° tapering onto lower jaw
      const azDeg =
        t < 0.5
          ? THREE.MathUtils.lerp(66, 57, t / 0.5)
          : THREE.MathUtils.lerp(57, 43, Math.pow((t - 0.5) / 0.5, 1.15));
      const az = THREE.MathUtils.degToRad(azDeg);
      const dirX = side * Math.sin(az);
      const dirZ = Math.cos(az);

      sampleY[k] = y;
      sampleAz[k] = az;

      // Raycast radially inward onto the actual 3D face/cheek surface of baseGeo
      let bestHitDist = Infinity;
      let hitR = -1;
      if (headTris.length > 0) {
        const castR = headR * 2.2;
        ray.origin.set(headCenter.x + dirX * castR, y, headCenter.z + dirZ * castR);
        ray.direction.set(-dirX, 0, -dirZ);
        for (const tri of headTris) {
          if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, hitPt)) {
            const d = hitPt.distanceTo(ray.origin);
            if (d < bestHitDist && d < castR * 0.92) {
              bestHitDist = d;
              hitR = Math.hypot(hitPt.x - headCenter.x, hitPt.z - headCenter.z);
            }
          }
        }
      }

      if (hitR > headR * 0.58 && t < 0.78) {
        sampleR[k] = hitR;
        lastValidR = hitR;
      } else {
        // Below jawline or fallback: continue smoothly downward with subtle inward hug toward jaw/chin
        const tailT = THREE.MathUtils.clamp((t - 0.72) / 0.28, 0, 1);
        sampleR[k] = lastValidR * THREE.MathUtils.lerp(1.0, 0.90, tailT);
      }
    }

    // Smooth radial profile so the ribbon glides over low-poly cheek facets without kinks
    for (let pass = 0; pass < 2; pass++) {
      const copy = sampleR.slice();
      for (let k = 1; k < LOCK_SEGS; k++) {
        sampleR[k] = copy[k - 1] * 0.25 + copy[k] * 0.5 + copy[k + 1] * 0.25;
      }
    }

    const baseVertIdx = positions.length / 3;
    const ringStride = LOCK_RAD + 1;

    for (let k = 0; k <= LOCK_SEGS; k++) {
      const t = k / LOCK_SEGS;
      const y = sampleY[k];
      const az = sampleAz[k];
      const dirX = side * Math.sin(az);
      const dirZ = Math.cos(az);
      // Tangent across the cheek surface (perpendicular to radial outward normal)
      const tanX = -side * dirZ;
      const tanZ = side * dirX;

      // Embed the top root smoothly INSIDE the crown/bangs shell of hair5 so it is 100% one seamless piece,
      // then hug the cheek surface tightly (+3.5mm) all the way down to the tapered tip!
      const rootEmbed = THREE.MathUtils.lerp(-0.009, 0.0032, THREE.MathUtils.smoothstep(t, 0.0, 0.24));
      const spineR = sampleR[k] + rootEmbed;
      const cx = headCenter.x + dirX * spineR;
      const cz = headCenter.z + dirZ * spineR;

      // Sleek flat ribbon profile: broad enough to merge into temple, tapering to a delicate pointed anime tip
      const rootBlend = 0.78 + 0.22 * THREE.MathUtils.smoothstep(t, 0.0, 0.16);
      const tipTaper = 1.0 - Math.pow(Math.max(0, (t - 0.35) / 0.65), 1.45);
      const profile = Math.max(0.04, rootBlend * tipTaper);
      const halfW = headR * 0.155 * profile;
      const halfT = headR * 0.036 * profile;

      for (let j = 0; j <= LOCK_RAD; j++) {
        const ang = (j / LOCK_RAD) * Math.PI * 2;
        const cA = Math.cos(ang); // +1 = outer face, -1 = inner cheek-facing side
        const sA = Math.sin(ang); // -1..+1 across ribbon width
        // Domed outer face, flat inner face hugging the cheek, edges curved gently inward onto the cheek!
        const outOffset = cA >= 0 ? cA * halfT * 1.15 : cA * halfT * 0.35;
        const edgeWrapIn = -sA * sA * halfW * 0.16;
        const nShift = outOffset + edgeWrapIn;
        const bShift = sA * halfW;

        positions.push(cx + dirX * nShift + tanX * bShift, y, cz + dirZ * nShift + tanZ * bShift);
        uvs.push(0, 0); // overwritten immediately below with exact crown-to-tip cylindrical UVs!
        if (hasSkin) {
          skinIndices.push(5, 0, 0, 0);
          skinWeights.push(1, 0, 0, 0);
        }
      }
    }

    for (let k = 0; k < LOCK_SEGS; k++) {
      for (let j = 0; j < LOCK_RAD; j++) {
        const a = baseVertIdx + k * ringStride + j;
        const b = baseVertIdx + (k + 1) * ringStride + j;
        const c = baseVertIdx + (k + 1) * ringStride + (j + 1);
        const d = baseVertIdx + k * ringStride + (j + 1);
        // Ensure outward-facing normals on BOTH left (+1) and right (-1) cheeks for 100% matched toon lighting!
        if (side > 0) {
          curIndices.push(a, d, b, b, d, c);
        } else {
          curIndices.push(a, b, d, b, c, d);
        }
      }
    }
  }

  // 4.6. Seamless Skull-Conformal Crown Filler Dome: seals 100% of the upper skull where the 2 space-buns
  //      were removed so ZERO bald skin patch can ever peek through from any top/back/side camera angle!
  {
    const DOME_RINGS = 10;
    const DOME_SEGS = 28;
    const domeBaseIdx = positions.length / 3;
    const domeStride = DOME_SEGS + 1;
    const dir = new THREE.Vector3();

    for (let r = 0; r <= DOME_RINGS; r++) {
      const fr = r / DOME_RINGS; // 0 = top pole, 1 = lower tuck edge
      for (let s = 0; s <= DOME_SEGS; s++) {
        const phi = (s / DOME_SEGS) * Math.PI * 2; // 0 = back (-Z), PI = front (+Z)
        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);
        // Stop higher above the forehead (+Z) so we never cover eyebrows; extend deeper in back/sides!
        const frontFrac = Math.max(0, -cosP);
        const maxThetaDeg = THREE.MathUtils.lerp(76, 52, Math.pow(frontFrac, 1.3));
        const theta = THREE.MathUtils.degToRad(Math.max(0.5, fr * maxThetaDeg));
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        dir.set(sinT * sinP, cosT, -sinT * cosP).normalize();

        // Raycast inward onto actual baseGeo skull surface so the filler cap hugs the skull cleanly!
        let skullR = headR * 0.96;
        if (headTris.length > 0) {
          const castDist = headR * 2.2;
          ray.origin.copy(headCenter).addScaledVector(dir, castDist);
          ray.direction.copy(dir).negate();
          let bestD = Infinity;
          for (const tri of headTris) {
            if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, hitPt)) {
              const d = hitPt.distanceTo(ray.origin);
              if (d < bestD && d < castDist * 0.92) {
                bestD = d;
                skullR = hitPt.distanceTo(headCenter);
              }
            }
          }
        }

        // +8.5mm outside skin on top crown, tucking smoothly to +3.5mm at the outer edge inside surrounding hair
        const pad = THREE.MathUtils.lerp(0.0085, 0.0035, Math.pow(fr, 2.0));
        const finalR = skullR + pad;
        positions.push(
          headCenter.x + dir.x * finalR,
          headCenter.y + dir.y * finalR,
          headCenter.z + dir.z * finalR
        );
        uvs.push(0, 0);
        if (hasSkin) {
          skinIndices.push(5, 0, 0, 0);
          skinWeights.push(1, 0, 0, 0);
        }
      }
    }

    for (let r = 0; r < DOME_RINGS; r++) {
      for (let s = 0; s < DOME_SEGS; s++) {
        const a = domeBaseIdx + r * domeStride + s;
        const b = domeBaseIdx + (r + 1) * domeStride + s;
        const c = domeBaseIdx + (r + 1) * domeStride + (s + 1);
        const d = domeBaseIdx + r * domeStride + (s + 1);
        // Outward-facing CCW winding (+dir) so crown dome receives identical sunlight/color as surrounding hair!
        curIndices.push(a, d, b, b, d, c);
      }
    }
  }

  // Recompute clean cylindrical hair-flow UVs so the 512px silky wavy strand texture wraps crisply from crown to tips!
  const topUvY = headCenter.y + headR * 1.18;
  const botUvY = headCenter.y - headR * 3.25;
  const uvSpanY = Math.max(0.1, topUvY - botUvY);
  for (let i = 0; i < positions.length / 3; i++) {
    const ux = positions[i * 3] - headCenter.x;
    const uy = positions[i * 3 + 1];
    const uz = positions[i * 3 + 2] - headCenter.z;
    const ang = Math.atan2(ux, -uz); // -PI..+PI
    uvs[i * 2] = ((ang + Math.PI) / (Math.PI * 2)) * 4.0;
    uvs[i * 2 + 1] = THREE.MathUtils.clamp((topUvY - uy) / uvSpanY, 0, 1);
  }

  // 5. Gentle 2-pass Laplacian smoothing on the upper-crown bun-removal zone only (preserve exact cheek-conformal side-locks!)
  const vCount = hair5VertCount;
  const neighbors: Set<number>[] = Array.from({ length: vCount }, () => new Set<number>());
  for (let i = 0; i < curIndices.length; i += 3) {
    const a = curIndices[i], b = curIndices[i + 1], c = curIndices[i + 2];
    if (a >= vCount || b >= vCount || c >= vCount) continue;
    neighbors[a].add(b); neighbors[a].add(c);
    neighbors[b].add(a); neighbors[b].add(c);
    neighbors[c].add(a); neighbors[c].add(b);
  }
  for (let pass = 0; pass < 4; pass++) {
    const nextPos = positions.slice();
    for (let i = 0; i < vCount; i++) {
      const px = positions[i * 3];
      const py = positions[i * 3 + 1];
      const pz = positions[i * 3 + 2];
      const dy = py - headCenter.y;
      const rx = px - headCenter.x;
      const rz = pz - headCenter.z;
      // Smooth the entire upper crown & side-flap transition zone (keep front bangs crisp!)
      if (rz > headR * 0.36 && Math.abs(rx) < headR * 0.65 && dy < headR * 0.62) continue;
      if (dy > headR * 0.14 && neighbors[i].size >= 3) {
        let sx = 0, sy = 0, sz = 0;
        for (const n of neighbors[i]) {
          sx += positions[n * 3];
          sy += positions[n * 3 + 1];
          sz += positions[n * 3 + 2];
        }
        const inv = 1 / neighbors[i].size;
        nextPos[i * 3] = px * 0.5 + sx * inv * 0.5;
        nextPos[i * 3 + 1] = py * 0.5 + sy * inv * 0.5;
        nextPos[i * 3 + 2] = pz * 0.5 + sz * inv * 0.5;
      }
    }
    for (let i = 0; i < positions.length; i++) positions[i] = nextPos[i];
  }

  const outGeo = new THREE.BufferGeometry();
  outGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  outGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (hasSkin) {
    outGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    outGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  }
  outGeo.setIndex(curIndices);
  outGeo.computeVertexNormals();
  return outGeo;
}

/**
 * Builds `TOC_08` (High Wavy Chestnut-Brown Female Ponytail — `Tóc Đuôi Ngựa Cao Sóng Nâu`)
 * as ONE SINGLE unified multi-material SkinnedMesh (`Group 0: chestnutHairMat`, `Group 1: burgundy hairTieMat`):
 *  - Sleek pulled-back bun-free `hair5.drc` crown & wispy bangs + full seamless skull-conformal back dome
 *  - Two cheek-hugging female side-locks (`tóc mai nữ hai bên`) conformed onto `baseGeo`
 *  - Sculpted burgundy-rose hair tie ring at the high upper-back knot
 *  - Voluminous, fluted S-wave high ponytail + 3 layered outer S-wave accent locks with outward CCW normals
 */
export function buildHighWavyPonytailGeometry(
  hair5Geo: THREE.BufferGeometry,
  baseGeo: THREE.BufferGeometry | null
): THREE.BufferGeometry {
  const geo = hair5Geo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  const idxAttr = geo.index;
  if (!posAttr || !idxAttr) return geo;

  // Estimate head center & skull radius from baseGeo
  const headCenter = new THREE.Vector3(0, 1.54, 0.01);
  let headR = 0.145;
  if (baseGeo && baseGeo.attributes.position) {
    const bp = baseGeo.attributes.position;
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let i = 0; i < bp.count; i++) {
      v.fromBufferAttribute(bp, i);
      if (v.y > 1.34) box.expandByPoint(v);
    }
    if (!box.isEmpty()) {
      headCenter.copy(box.getCenter(new THREE.Vector3()));
      const sz = box.getSize(new THREE.Vector3());
      headR = Math.max(0.125, Math.min(0.165, (sz.x + sz.z) * 0.25));
    }
  }

  // 1. Remove the 2 space-bun polygon islands from hair5.drc
  const arr = idxAttr.array;
  const triCount = Math.floor(idxAttr.count / 3);
  const vertToKey: string[] = new Array(posAttr.count);
  for (let v = 0; v < posAttr.count; v++) {
    vertToKey[v] = `${Math.round(posAttr.getX(v) * 1000)}_${Math.round(posAttr.getY(v) * 1000)}_${Math.round(posAttr.getZ(v) * 1000)}`;
  }
  const keyToTris = new Map<string, number[]>();
  for (let t = 0; t < triCount; t++) {
    for (let c = 0; c < 3; c++) {
      const k = vertToKey[arr[t * 3 + c]];
      let list = keyToTris.get(k);
      if (!list) {
        list = [];
        keyToTris.set(k, list);
      }
      list.push(t);
    }
  }

  const visited = new Uint8Array(triCount);
  const removeSet = new Set<number>();
  const tmp = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    if (visited[t]) continue;
    const comp: number[] = [];
    const stack = [t];
    visited[t] = 1;
    while (stack.length > 0) {
      const cur = stack.pop()!;
      comp.push(cur);
      for (let c = 0; c < 3; c++) {
        const nbrs = keyToTris.get(vertToKey[arr[cur * 3 + c]]);
        if (nbrs) {
          for (const nt of nbrs) {
            if (!visited[nt]) {
              visited[nt] = 1;
              stack.push(nt);
            }
          }
        }
      }
    }
    if (comp.length < triCount * 0.45) {
      const box = new THREE.Box3();
      for (const ct of comp) {
        for (let c = 0; c < 3; c++) {
          tmp.fromBufferAttribute(posAttr, arr[ct * 3 + c]);
          box.expandByPoint(tmp);
        }
      }
      const c = box.getCenter(new THREE.Vector3());
      if (Math.abs(c.x - headCenter.x) > headR * 0.45 && c.y > headCenter.y + headR * 0.35) {
        for (const ct of comp) removeSet.add(ct);
      }
    }
  }

  // Strip under-chin cap AND lower hanging side/back tails below the ears so the nape & neck are cleanly swept up!
  const hairIndices: number[] = [];
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    if (removeSet.has(t)) continue;
    const i0 = arr[t * 3];
    const i1 = arr[t * 3 + 1];
    const i2 = arr[t * 3 + 2];
    pA.fromBufferAttribute(posAttr, i0);
    pB.fromBufferAttribute(posAttr, i1);
    pC.fromBufferAttribute(posAttr, i2);
    const cy = (pA.y + pB.y + pC.y) / 3;
    const cx = (pA.x + pB.x + pC.x) / 3;
    const cz = (pA.z + pB.z + pC.z) / 3;
    const isUnderChinCap =
      cy < headCenter.y - headR * 0.28 &&
      Math.abs(cx - headCenter.x) < headR * 0.72 &&
      cz > headCenter.z - headR * 0.12;
    // Strip the flared back/side skirt of hair5 behind the ears so our sleek skull-conformal pulled-back
    // nape dome takes over cleanly all the way down to the hairline with ZERO sticking-out flap!
    const isFlaredBackSkirt =
      (cz < headCenter.z - headR * 0.08 && cy < headCenter.y + headR * 0.05) ||
      cy < headCenter.y - headR * 0.24;
    if (isUnderChinCap || isFlaredBackSkirt) continue;
    hairIndices.push(i0, i1, i2);
  }

  const positions: number[] = Array.from(posAttr.array as ArrayLike<number>);
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const uvs: number[] = uvAttr ? Array.from(uvAttr.array as ArrayLike<number>) : new Array((positions.length / 3) * 2).fill(0);
  const skinIdxAttr = geo.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWgtAttr = geo.attributes.skinWeight as THREE.BufferAttribute | undefined;
  const skinIndices: number[] = skinIdxAttr ? Array.from(skinIdxAttr.array as ArrayLike<number>) : [];
  const skinWeights: number[] = skinWgtAttr ? Array.from(skinWgtAttr.array as ArrayLike<number>) : [];
  const hasSkin = Boolean(skinIdxAttr && skinWgtAttr);

  // Smoothly clamp upper crown onto sleek rounded ellipsoid (zero mushroom nubs!)
  const domeCenter = new THREE.Vector3(headCenter.x, headCenter.y + headR * 0.02, headCenter.z - headR * 0.02);
  const domeRx = headR * 1.04;
  const domeRy = headR * 1.07;
  const domeRz = headR * 1.05;
  for (let i = 0; i < positions.length / 3; i++) {
    const px = positions[i * 3];
    const py = positions[i * 3 + 1];
    const pz = positions[i * 3 + 2];
    const rx = px - headCenter.x;
    const dy = py - headCenter.y;
    const rz = pz - headCenter.z;
    if (rz > headR * 0.36 && Math.abs(rx) < headR * 0.65 && dy < headR * 0.62) continue;
    const upperMask = THREE.MathUtils.smoothstep(dy, headR * 0.04, headR * 0.22);
    if (upperMask > 0.001) {
      const ex = (px - domeCenter.x) / domeRx;
      const ey = (py - domeCenter.y) / domeRy;
      const ez = (pz - domeCenter.z) / domeRz;
      const ellip = Math.hypot(ex, ey, ez);
      if (ellip > 1.0) {
        positions[i * 3] = THREE.MathUtils.lerp(px, domeCenter.x + (px - domeCenter.x) / ellip, upperMask);
        positions[i * 3 + 1] = THREE.MathUtils.lerp(py, domeCenter.y + (py - domeCenter.y) / ellip, upperMask);
        positions[i * 3 + 2] = THREE.MathUtils.lerp(pz, domeCenter.z + (pz - domeCenter.z) / ellip, upperMask);
      }
    }
  }

  // Collect baseGeo head triangles for exact cheek & skull conformance
  const headTris: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3 }[] = [];
  if (baseGeo && baseGeo.attributes.position && baseGeo.index) {
    const bp = baseGeo.attributes.position;
    const bi = baseGeo.index.array;
    const va = new THREE.Vector3();
    const vb = new THREE.Vector3();
    const vc = new THREE.Vector3();
    const minHeadTriY = headCenter.y - headR * 1.25;
    for (let t = 0; t < bi.length; t += 3) {
      va.fromBufferAttribute(bp, bi[t]);
      vb.fromBufferAttribute(bp, bi[t + 1]);
      vc.fromBufferAttribute(bp, bi[t + 2]);
      if ((va.y + vb.y + vc.y) / 3 > minHeadTriY) {
        headTris.push({ a: va.clone(), b: vb.clone(), c: vc.clone() });
      }
    }
  }

  const ray = new THREE.Ray();
  const hitPt = new THREE.Vector3();

  // 2. Full Seamless Skull-Conformal Pulled-Back Crown & Full Nape Hairline Dome
  //    (covers 100% of the back of the head behind the ears all the way down to the nape — ZERO shaved undercut!)
  {
    const DOME_RINGS = 18;
    const DOME_SEGS = 32;
    const domeBaseIdx = positions.length / 3;
    const domeStride = DOME_SEGS + 1;
    const dir = new THREE.Vector3();

    for (let r = 0; r <= DOME_RINGS; r++) {
      const fr = r / DOME_RINGS;
      for (let s = 0; s <= DOME_SEGS; s++) {
        const phi = (s / DOME_SEGS) * Math.PI * 2; // 0 = back (-Z), PI = front (+Z)
        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);
        // Full natural hairline with clean ear-cutout arch:
        // - Back of head (cosP = +1): extends all the way down to nape (136°)
        // - Right over both ears (|sinP| = 1): arches cleanly ABOVE the ear (72°) so 100% of the ear is exposed!
        // - Front forehead (cosP = -1): stops high behind the bangs (52°)
        const earArch = Math.pow(Math.abs(sinP), 3.0);
        const baseBackToFront =
          cosP >= 0
            ? THREE.MathUtils.lerp(136, 72, Math.pow(1 - cosP, 0.72))
            : THREE.MathUtils.lerp(72, 52, Math.pow(-cosP, 0.85));
        const maxThetaDeg = THREE.MathUtils.lerp(baseBackToFront, 72, earArch * 0.85);
        const theta = THREE.MathUtils.degToRad(Math.max(0.5, fr * maxThetaDeg));
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        dir.set(sinT * sinP, cosT, -sinT * cosP).normalize();

        let skullR = headR * 0.96;
        if (headTris.length > 0) {
          const castDist = headR * 2.2;
          ray.origin.copy(headCenter).addScaledVector(dir, castDist);
          ray.direction.copy(dir).negate();
          let bestD = Infinity;
          for (const tri of headTris) {
            if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, hitPt)) {
              const d = hitPt.distanceTo(ray.origin);
              if (d < bestD && d < castDist * 0.92) {
                bestD = d;
                skullR = hitPt.distanceTo(headCenter);
              }
            }
          }
        }

        // Subtle upward gather swell near the ponytail knot at upper-back
        const knotDirX = 0;
        const knotDirY = 0.36;
        const knotDirZ = -0.93;
        const knotDot = Math.max(0, dir.x * knotDirX + dir.y * knotDirY + dir.z * knotDirZ);
        const gatherSwell = Math.pow(knotDot, 5.0) * 0.012;

        // Hug tightly (+9mm on top/back, tapering smoothly to +4.5mm at the nape hairline edge)
        const pad = THREE.MathUtils.lerp(0.009, 0.0045, Math.pow(fr, 2.2)) + gatherSwell;
        const finalR = skullR + pad;
        positions.push(
          headCenter.x + dir.x * finalR,
          headCenter.y + dir.y * finalR,
          headCenter.z + dir.z * finalR
        );
        uvs.push(0, 0);
        if (hasSkin) {
          skinIndices.push(5, 0, 0, 0);
          skinWeights.push(1, 0, 0, 0);
        }
      }
    }

    for (let r = 0; r < DOME_RINGS; r++) {
      for (let s = 0; s < DOME_SEGS; s++) {
        const a = domeBaseIdx + r * domeStride + s;
        const b = domeBaseIdx + (r + 1) * domeStride + s;
        const c = domeBaseIdx + (r + 1) * domeStride + (s + 1);
        const d = domeBaseIdx + r * domeStride + (s + 1);
        hairIndices.push(a, d, b, b, d, c);
      }
    }
  }

  // 3. Two delicate, cheek-hugging female face-framing side-locks (`tóc mai nữ hai bên`)
  const LOCK_SEGS = 18;
  const LOCK_RAD = 8;
  for (const side of [-1, 1] as const) {
    const sampleY = new Float32Array(LOCK_SEGS + 1);
    const sampleAz = new Float32Array(LOCK_SEGS + 1);
    const sampleR = new Float32Array(LOCK_SEGS + 1);
    let lastValidR = headR * 0.92;

    for (let k = 0; k <= LOCK_SEGS; k++) {
      const t = k / LOCK_SEGS;
      const y = headCenter.y + headR * 0.56 - t * (headR * 1.50);
      const azDeg =
        t < 0.5
          ? THREE.MathUtils.lerp(66, 57, t / 0.5)
          : THREE.MathUtils.lerp(57, 44, Math.pow((t - 0.5) / 0.5, 1.15));
      const az = THREE.MathUtils.degToRad(azDeg);
      const dirX = side * Math.sin(az);
      const dirZ = Math.cos(az);
      sampleY[k] = y;
      sampleAz[k] = az;

      let bestHitDist = Infinity;
      let hitR = -1;
      if (headTris.length > 0) {
        const castR = headR * 2.2;
        ray.origin.set(headCenter.x + dirX * castR, y, headCenter.z + dirZ * castR);
        ray.direction.set(-dirX, 0, -dirZ);
        for (const tri of headTris) {
          if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, hitPt)) {
            const d = hitPt.distanceTo(ray.origin);
            if (d < bestHitDist && d < castR * 0.92) {
              bestHitDist = d;
              hitR = Math.hypot(hitPt.x - headCenter.x, hitPt.z - headCenter.z);
            }
          }
        }
      }

      if (hitR > headR * 0.58 && t < 0.78) {
        sampleR[k] = hitR;
        lastValidR = hitR;
      } else {
        const tailT = THREE.MathUtils.clamp((t - 0.72) / 0.28, 0, 1);
        sampleR[k] = lastValidR * THREE.MathUtils.lerp(1.0, 0.90, tailT);
      }
    }

    for (let pass = 0; pass < 2; pass++) {
      const copy = sampleR.slice();
      for (let k = 1; k < LOCK_SEGS; k++) {
        sampleR[k] = copy[k - 1] * 0.25 + copy[k] * 0.5 + copy[k + 1] * 0.25;
      }
    }

    const baseVertIdx = positions.length / 3;
    const ringStride = LOCK_RAD + 1;
    for (let k = 0; k <= LOCK_SEGS; k++) {
      const t = k / LOCK_SEGS;
      const y = sampleY[k];
      const az = sampleAz[k];
      const dirX = side * Math.sin(az);
      const dirZ = Math.cos(az);
      const tanX = -side * dirZ;
      const tanZ = side * dirX;

      const rootEmbed = THREE.MathUtils.lerp(-0.009, 0.0032, THREE.MathUtils.smoothstep(t, 0.0, 0.24));
      const spineR = sampleR[k] + rootEmbed;
      const cx = headCenter.x + dirX * spineR;
      const cz = headCenter.z + dirZ * spineR;

      const rootBlend = 0.78 + 0.22 * THREE.MathUtils.smoothstep(t, 0.0, 0.16);
      const tipTaper = 1.0 - Math.pow(Math.max(0, (t - 0.35) / 0.65), 1.45);
      const profile = Math.max(0.04, rootBlend * tipTaper);
      const halfW = headR * 0.15 * profile;
      const halfT = headR * 0.035 * profile;

      for (let j = 0; j <= LOCK_RAD; j++) {
        const ang = (j / LOCK_RAD) * Math.PI * 2;
        const cA = Math.cos(ang);
        const sA = Math.sin(ang);
        const outOffset = cA >= 0 ? cA * halfT * 1.15 : cA * halfT * 0.35;
        const edgeWrapIn = -sA * sA * halfW * 0.16;
        const nShift = outOffset + edgeWrapIn;
        const bShift = sA * halfW;

        positions.push(cx + dirX * nShift + tanX * bShift, y, cz + dirZ * nShift + tanZ * bShift);
        uvs.push(0, 0);
        if (hasSkin) {
          skinIndices.push(5, 0, 0, 0);
          skinWeights.push(1, 0, 0, 0);
        }
      }
    }

    for (let k = 0; k < LOCK_SEGS; k++) {
      for (let j = 0; j < LOCK_RAD; j++) {
        const a = baseVertIdx + k * ringStride + j;
        const b = baseVertIdx + (k + 1) * ringStride + j;
        const c = baseVertIdx + (k + 1) * ringStride + (j + 1);
        const d = baseVertIdx + k * ringStride + (j + 1);
        if (side > 0) {
          hairIndices.push(a, d, b, b, d, c);
        } else {
          hairIndices.push(a, b, d, b, c, d);
        }
      }
    }
  }

  // Recompute cylindrical crown-to-tip UVs for the crown, bangs & side-locks before appending the ponytail!
  const crownVertCount = positions.length / 3;
  const topUvY = headCenter.y + headR * 1.18;
  const botUvY = headCenter.y - headR * 3.0;
  const uvSpanY = Math.max(0.1, topUvY - botUvY);
  for (let i = 0; i < crownVertCount; i++) {
    const ux = positions[i * 3] - headCenter.x;
    const uy = positions[i * 3 + 1];
    const uz = positions[i * 3 + 2] - headCenter.z;
    const ang = Math.atan2(ux, -uz);
    uvs[i * 2] = ((ang + Math.PI) / (Math.PI * 2)) * 4.0;
    uvs[i * 2 + 1] = THREE.MathUtils.clamp((topUvY - uy) / uvSpanY, 0, 1);
  }

  // 4. Sculpted Lush S-Wave High Ponytail + 3 Layered Outer Wavy Accent Locks!
  const knot = new THREE.Vector3(headCenter.x, headCenter.y + headR * 0.34, headCenter.z - headR * 0.92);
  const xAxis = new THREE.Vector3(1, 0, 0);
  const ptTmp = new THREE.Vector3();
  const tanTmp = new THREE.Vector3();
  const bTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();

  const appendWavyPonytailStrand = (
    ctrlPts: THREE.Vector3[],
    rxBase: number,
    rzBase: number,
    tubularSegs: number,
    radialSegs: number,
    fluteLobes: number,
    fluteAmp: number,
    uvRepeatU: number,
    chestMaxBlend: number
  ) => {
    const curve = new THREE.CatmullRomCurve3(ctrlPts);
    const startIdx = positions.length / 3;
    const stride = radialSegs + 1;

    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      curve.getPointAt(t, ptTmp);
      curve.getTangentAt(t, tanTmp).normalize();

      // Right-handed twist-free basis (N, B, T) where N x B = T
      bTmp.crossVectors(tanTmp, xAxis);
      if (bTmp.lengthSq() < 1e-5) bTmp.set(0, 0, -1);
      else bTmp.normalize();
      nTmp.crossVectors(bTmp, tanTmp).normalize();

      // Cinched at the hair tie -> blooms into lush wavy mid-volume -> tapers to delicate curled point!
      const rootBloom = 0.36 + 0.64 * Math.sin(Math.min(1, t / 0.34) * (Math.PI * 0.5));
      const tipTaper = 1.0 - Math.pow(Math.max(0, (t - 0.46) / 0.54), 1.55);
      const profile = Math.max(0.035, rootBloom * tipTaper);
      const rx = rxBase * profile;
      const rz = rzBase * profile;

      // Blend lower ponytail skinning smoothly from Head (bone 5) -> Upper Chest (bone 2)
      const chestBlend = t > 0.35 ? THREE.MathUtils.smoothstep(t, 0.35, 0.95) * chestMaxBlend : 0;

      for (let j = 0; j <= radialSegs; j++) {
        const uFrac = j / radialSegs;
        const ang = uFrac * Math.PI * 2;
        const flute =
          1.0 + fluteAmp * Math.sin(ang * fluteLobes + t * Math.PI * 3.2) * Math.sin(t * Math.PI);
        const cA = Math.cos(ang) * rx * flute;
        const sA = Math.sin(ang) * rz * flute;

        positions.push(
          ptTmp.x + nTmp.x * cA + bTmp.x * sA,
          ptTmp.y + nTmp.y * cA + bTmp.y * sA,
          ptTmp.z + nTmp.z * cA + bTmp.z * sA
        );
        uvs.push(uFrac * uvRepeatU, 0.14 + t * 0.84);
        if (hasSkin) {
          skinIndices.push(5, 2, 0, 0);
          skinWeights.push(1 - chestBlend, chestBlend, 0, 0);
        }
      }
    }

    for (let i = 0; i < tubularSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = startIdx + i * stride + j;
        const b = startIdx + (i + 1) * stride + j;
        const c = startIdx + (i + 1) * stride + (j + 1);
        const d = startIdx + i * stride + (j + 1);
        // Verified outward CCW winding: (d - a) x (b - a) = B x T = +N (radial_out)
        hairIndices.push(a, d, b, b, d, c);
      }
    }
  };

  // Main voluminous S-wave high ponytail core
  const mainTailPts = [
    knot.clone().add(new THREE.Vector3(0, 0.0, 0.02 * headR)),
    knot.clone().add(new THREE.Vector3(0, 0.16 * headR, -0.44 * headR)),
    knot.clone().add(new THREE.Vector3(0.05 * headR, -0.22 * headR, -0.84 * headR)),
    knot.clone().add(new THREE.Vector3(-0.07 * headR, -0.88 * headR, -0.74 * headR)),
    knot.clone().add(new THREE.Vector3(0.06 * headR, -1.56 * headR, -0.94 * headR)),
    knot.clone().add(new THREE.Vector3(-0.03 * headR, -2.14 * headR, -0.74 * headR)),
    knot.clone().add(new THREE.Vector3(0.0, -2.44 * headR, -0.52 * headR))
  ];
  appendWavyPonytailStrand(mainTailPts, headR * 0.44, headR * 0.40, 34, 22, 6, 0.17, 3.0, 0.22);

  // 3 layered outer S-wave accent locks hugging the ponytail for sculpted anime fullness from every angle
  const leftLockPts = [
    knot.clone().add(new THREE.Vector3(-0.06 * headR, 0.02 * headR, -0.02 * headR)),
    knot.clone().add(new THREE.Vector3(-0.26 * headR, 0.12 * headR, -0.46 * headR)),
    knot.clone().add(new THREE.Vector3(-0.44 * headR, -0.44 * headR, -0.82 * headR)),
    knot.clone().add(new THREE.Vector3(-0.32 * headR, -1.18 * headR, -0.92 * headR)),
    knot.clone().add(new THREE.Vector3(-0.46 * headR, -1.78 * headR, -0.78 * headR)),
    knot.clone().add(new THREE.Vector3(-0.22 * headR, -2.26 * headR, -0.60 * headR))
  ];
  appendWavyPonytailStrand(leftLockPts, headR * 0.21, headR * 0.18, 24, 12, 3, 0.12, 1.5, 0.22);

  const rightLockPts = [
    knot.clone().add(new THREE.Vector3(0.06 * headR, 0.02 * headR, -0.02 * headR)),
    knot.clone().add(new THREE.Vector3(0.26 * headR, 0.12 * headR, -0.46 * headR)),
    knot.clone().add(new THREE.Vector3(0.44 * headR, -0.40 * headR, -0.86 * headR)),
    knot.clone().add(new THREE.Vector3(0.32 * headR, -1.14 * headR, -0.80 * headR)),
    knot.clone().add(new THREE.Vector3(0.44 * headR, -1.74 * headR, -0.94 * headR)),
    knot.clone().add(new THREE.Vector3(0.20 * headR, -2.22 * headR, -0.66 * headR))
  ];
  appendWavyPonytailStrand(rightLockPts, headR * 0.21, headR * 0.18, 24, 12, 3, 0.12, 1.5, 0.22);

  const backCrestLockPts = [
    knot.clone().add(new THREE.Vector3(0, 0.06 * headR, -0.04 * headR)),
    knot.clone().add(new THREE.Vector3(0, 0.26 * headR, -0.52 * headR)),
    knot.clone().add(new THREE.Vector3(-0.08 * headR, -0.18 * headR, -1.04 * headR)),
    knot.clone().add(new THREE.Vector3(0.10 * headR, -0.96 * headR, -1.02 * headR)),
    knot.clone().add(new THREE.Vector3(-0.08 * headR, -1.70 * headR, -1.10 * headR)),
    knot.clone().add(new THREE.Vector3(0.02 * headR, -2.30 * headR, -0.80 * headR))
  ];
  appendWavyPonytailStrand(backCrestLockPts, headR * 0.24, headR * 0.20, 26, 14, 4, 0.14, 1.6, 0.22);

  // 5. Burgundy-Rose Hair Tie Ring (`dây cột tóc`) — Material Group 1, locked 100% to bone 5 right at the knot!
  const tieIndices: number[] = [];
  {
    const tieAxis = new THREE.Vector3(0, 0.32, -0.95).normalize();
    const tieCenter = knot.clone().addScaledVector(tieAxis, headR * 0.06);
    const tieB = new THREE.Vector3().crossVectors(tieAxis, xAxis).normalize();
    const tieN = new THREE.Vector3().crossVectors(tieB, tieAxis).normalize();
    const majorR = headR * 0.25;
    const tubeR = headR * 0.072;
    const U_SEGS = 20;
    const V_SEGS = 10;
    const tieBaseIdx = positions.length / 3;
    const tieStride = V_SEGS + 1;
    const uVec = new THREE.Vector3();

    for (let iu = 0; iu <= U_SEGS; iu++) {
      const uAng = (iu / U_SEGS) * Math.PI * 2;
      uVec.copy(tieN).multiplyScalar(Math.cos(uAng)).addScaledVector(tieB, Math.sin(uAng));
      for (let iv = 0; iv <= V_SEGS; iv++) {
        const vAng = (iv / V_SEGS) * Math.PI * 2;
        const rOff = majorR + tubeR * Math.cos(vAng);
        const tOff = tubeR * Math.sin(vAng);
        positions.push(
          tieCenter.x + uVec.x * rOff + tieAxis.x * tOff,
          tieCenter.y + uVec.y * rOff + tieAxis.y * tOff,
          tieCenter.z + uVec.z * rOff + tieAxis.z * tOff
        );
        uvs.push(iu / U_SEGS, iv / V_SEGS);
        if (hasSkin) {
          skinIndices.push(5, 0, 0, 0);
          skinWeights.push(1, 0, 0, 0);
        }
      }
    }

    for (let iu = 0; iu < U_SEGS; iu++) {
      for (let iv = 0; iv < V_SEGS; iv++) {
        const a = tieBaseIdx + iu * tieStride + iv;
        const b = tieBaseIdx + (iu + 1) * tieStride + iv;
        const c = tieBaseIdx + (iu + 1) * tieStride + (iv + 1);
        const d = tieBaseIdx + iu * tieStride + (iv + 1);
        tieIndices.push(a, b, d, b, c, d);
      }
    }
  }

  const allIndices = new Uint32Array(hairIndices.length + tieIndices.length);
  allIndices.set(hairIndices, 0);
  allIndices.set(tieIndices, hairIndices.length);

  const outGeo = new THREE.BufferGeometry();
  outGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  outGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (hasSkin) {
    outGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    outGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  }
  outGeo.setIndex(new THREE.BufferAttribute(allIndices, 1));
  outGeo.clearGroups();
  outGeo.addGroup(0, hairIndices.length, 0);
  outGeo.addGroup(hairIndices.length, tieIndices.length, 1);
  outGeo.computeVertexNormals();
  return outGeo;
}

export function createLongWavyChestnutHairGroup(
  root: THREE.Group,
  headBone: THREE.Bone,
  baseGeo: THREE.BufferGeometry | null,
  outfitGrad: THREE.DataTexture,
  sharedMat?: THREE.Material
): THREE.Group {
  root.updateMatrixWorld(true);
  const headCenterWorld = new THREE.Vector3(0, 1.54, 0.01);
  let headR = 0.145;
  if (baseGeo && baseGeo.attributes.position) {
    const p = baseGeo.attributes.position;
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (v.y > 1.34) box.expandByPoint(v);
    }
    if (!box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3());
      const sz = box.getSize(new THREE.Vector3());
      headCenterWorld.copy(c);
      headR = Math.max(0.125, Math.min(0.165, (sz.x + sz.z) * 0.25));
    }
  }

  const headCenterInBone = headBone.worldToLocal(root.localToWorld(headCenterWorld.clone()));
  const g = new THREE.Group();
  g.position.copy(headCenterInBone);

  const hairMat =
    sharedMat ??
    new THREE.MeshToonMaterial({
      color: 0x7d5438,
      gradientMap: outfitGrad,
      side: THREE.DoubleSide
    });

  const addMesh = (geo: THREE.BufferGeometry) => {
    const m = new THREE.Mesh(geo, hairMat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // Build ONLY the two delicate, softly curved female face-framing side-locks (`tóc mai nữ hai bên`)
  // in front of the ears, starting seamlessly inside the temple hairline and tapering gracefully
  // inward past the cheekbones toward the chin/collarbone (sharing the exact animated `chestnutHairMat`!).
  for (const side of [-1, 1] as const) {
    // Primary delicate cheek-framing side-lock (`tóc mai dài ôm má`)
    const ptsMain: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      // Tuck root cleanly inside temple -> hug cheekbone in front of ear -> gentle inward S-curve at chin/collarbone
      const cheekArc = Math.sin(t * Math.PI * 0.78) * 0.014;
      const tipCurlIn = Math.pow(Math.max(0, t - 0.45) / 0.55, 2.0) * 0.030;
      const x = side * headR * THREE.MathUtils.lerp(0.76, 0.94, Math.sin(t * Math.PI * 0.55)) + side * (cheekArc - tipCurlIn);
      const y = headR * 0.44 - t * (headR * 1.95);
      const z = headR * THREE.MathUtils.lerp(0.28, 0.56, Math.sin(t * Math.PI * 0.72)) + Math.sin(t * Math.PI * 1.6) * 0.008;
      ptsMain.push(new THREE.Vector3(x, y, z));
    }
    addMesh(buildSculptedHairLockGeometry(ptsMain, 0.022, 0.011, 24, 10));

    // Secondary wispy inner strand (`sợi mai mảnh ôm gọn sát má`)
    const ptsWisp: THREE.Vector3[] = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const tipCurlIn = Math.pow(Math.max(0, t - 0.40) / 0.60, 2.0) * 0.026;
      const x = side * headR * THREE.MathUtils.lerp(0.72, 0.88, Math.sin(t * Math.PI * 0.55)) - side * tipCurlIn;
      const y = headR * 0.48 - t * (headR * 1.45);
      const z = headR * THREE.MathUtils.lerp(0.36, 0.66, Math.sin(t * Math.PI * 0.75));
      ptsWisp.push(new THREE.Vector3(x, y, z));
    }
    addMesh(buildSculptedHairLockGeometry(ptsWisp, 0.014, 0.007, 20, 8));
  }

  return g;
}


/**
 * Splits a Draco top mesh (`top1..top9.drc`) into two clean, skinned geometries:
 *  - `shirtGeo`: pure shirt/jacket/hoodie with ZERO bag, backpack, or shoulder strap attached
 *  - `bagGeo`: the real sculpted Draco bag/backpack + shoulder straps (preserving exact 22-bone skinning!)
 *
 * Uses spatial-welded connected components (Union-Find) so UV seam splits stay welded cleanly.
 */
export function splitTopAndBagGeometry(geo: THREE.BufferGeometry): {
  shirtGeo: THREE.BufferGeometry;
  bagGeo: THREE.BufferGeometry | null;
} {
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  const idxAttr = geo.index;
  if (!posAttr || !idxAttr) {
    return { shirtGeo: geo, bagGeo: null };
  }

  const vCount = posAttr.count;
  const parent = new Int32Array(vCount);
  for (let i = 0; i < vCount; i++) parent[i] = i;

  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    let cur = x;
    while (cur !== r) {
      const next = parent[cur];
      parent[cur] = r;
      cur = next;
    }
    return r;
  };

  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  // 1. Weld coincident vertices (within ~1.4mm) so UV seam splits stay in the same island
  const weldMap = new Map<string, number>();
  for (let i = 0; i < vCount; i++) {
    const key = `${Math.round(posAttr.getX(i) * 700)}_${Math.round(posAttr.getY(i) * 700)}_${Math.round(posAttr.getZ(i) * 700)}`;
    const prev = weldMap.get(key);
    if (prev !== undefined) {
      union(i, prev);
    } else {
      weldMap.set(key, i);
    }
  }

  // 2. Union triangle vertices
  const idxArr = idxAttr.array;
  for (let t = 0; t < idxArr.length; t += 3) {
    union(idxArr[t], idxArr[t + 1]);
    union(idxArr[t + 1], idxArr[t + 2]);
  }

  // 3. Collect connected triangle islands + bounding boxes
  interface CompStats {
    root: number;
    tris: number[];
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  }
  const compMap = new Map<number, CompStats>();
  for (let t = 0; t < idxArr.length; t += 3) {
    const i0 = idxArr[t];
    const i1 = idxArr[t + 1];
    const i2 = idxArr[t + 2];
    const r = find(i0);
    let c = compMap.get(r);
    if (!c) {
      c = {
        root: r,
        tris: [],
        minX: Infinity,
        maxX: -Infinity,
        minY: Infinity,
        maxY: -Infinity,
        minZ: Infinity,
        maxZ: -Infinity
      };
      compMap.set(r, c);
    }
    c.tris.push(i0, i1, i2);
    for (const vi of [i0, i1, i2]) {
      const vx = posAttr.getX(vi);
      const vy = posAttr.getY(vi);
      const vz = posAttr.getZ(vi);
      if (vx < c.minX) c.minX = vx;
      if (vx > c.maxX) c.maxX = vx;
      if (vy < c.minY) c.minY = vy;
      if (vy > c.maxY) c.maxY = vy;
      if (vz < c.minZ) c.minZ = vz;
      if (vz > c.maxZ) c.maxZ = vz;
    }
  }

  const comps = Array.from(compMap.values()).sort((a, b) => b.tris.length - a.tris.length);
  if (comps.length <= 1) {
    return { shirtGeo: geo, bagGeo: null };
  }

  // 4. Classify islands: comp[0] (largest torso+sleeves island) is always the shirt body.
  //    Secondary islands protruding behind the back, wrapping front-to-back as straps,
  //    or hanging off the hip are classified as the Bag/Backpack!
  const shirtIndices: number[] = [];
  const bagIndices: number[] = [];

  for (let ci = 0; ci < comps.length; ci++) {
    const c = comps[ci];
    if (ci === 0) {
      for (let k = 0; k < c.tris.length; k++) shirtIndices.push(c.tris[k]);
      continue;
    }

    const triCount = c.tris.length / 3;
    const spanY = c.maxY - c.minY;
    const spanZ = c.maxZ - c.minZ;
    const isSymmetricCenter = c.minX < -0.05 && c.maxX > 0.05;
    const isOneShoulderOnly = c.minX > 0.015 || c.maxX < -0.015;

    // 1. Preserve Hoodie Hoods & Collars: symmetric across X=0 and sitting high around the neck (`minY > 1.16`)!
    const isHoodieHood = isSymmetricCenter && c.minY > 1.16;
    if (isHoodieHood) {
      for (let k = 0; k < c.tris.length; k++) shirtIndices.push(c.tris[k]);
      continue;
    }

    // 2. Classify Bag / Backpack / Shoulder Strap / Shoulder Pad islands:
    const protrudesBack = c.minZ < -0.145 && c.minY < 1.16;
    const isShoulderStrap = spanZ > 0.15 && spanY > 0.16 && c.minY < 1.18;
    const isShoulderPad =
      isOneShoulderOnly && c.maxY > 1.22 && c.minZ < -0.02 && c.maxZ > 0.02;
    const isSideCrossbodyBag =
      (c.maxX > 0.21 || c.minX < -0.21) && c.minY < 1.06 && spanY > 0.10 && triCount >= 16;

    if (protrudesBack || isShoulderStrap || isShoulderPad || isSideCrossbodyBag) {
      for (let k = 0; k < c.tris.length; k++) bagIndices.push(c.tris[k]);
    } else {
      for (let k = 0; k < c.tris.length; k++) shirtIndices.push(c.tris[k]);
    }
  }

  if (bagIndices.length === 0) {
    return { shirtGeo: geo, bagGeo: null };
  }

  const shirtGeo = geo.clone();
  shirtGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(shirtIndices), 1));
  shirtGeo.computeVertexNormals();

  const bagGeo = geo.clone();
  bagGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(bagIndices), 1));
  bagGeo.computeVertexNormals();

  return { shirtGeo, bagGeo };
}

/**
 * Surgically splits a Draco hair mesh (`hair1..hair6.drc`) into:
 *  - `hairGeo`: clean hair-only geometry (preserving exact 22-bone skinning!)
 *  - `headphonesGeo`: extracted 3D over-ear headphones (if present on that hair mesh, e.g. `hair6.drc`)
 *  - `maskGeo`: extracted 3D face mask + ear loops (if present on that hair mesh)
 *
 * Uses spatial-welded Union-Find connected components so UV seam splits stay intact.
 */
export function splitHairAccessoryGeometry(
  geo: THREE.BufferGeometry,
  baseGeo: THREE.BufferGeometry | null
): {
  hairGeo: THREE.BufferGeometry;
  headphonesGeo: THREE.BufferGeometry | null;
  maskGeo: THREE.BufferGeometry | null;
} {
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  const idxAttr = geo.index;
  if (!posAttr || !idxAttr) {
    return { hairGeo: geo, headphonesGeo: null, maskGeo: null };
  }

  // Estimate head center & radius from baseGeo
  const headCenter = new THREE.Vector3(0, 1.54, 0.01);
  let headR = 0.145;
  if (baseGeo && baseGeo.attributes.position) {
    const bp = baseGeo.attributes.position;
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let i = 0; i < bp.count; i++) {
      v.fromBufferAttribute(bp, i);
      if (v.y > 1.34) box.expandByPoint(v);
    }
    if (!box.isEmpty()) {
      headCenter.copy(box.getCenter(new THREE.Vector3()));
      const sz = box.getSize(new THREE.Vector3());
      headR = Math.max(0.125, Math.min(0.165, (sz.x + sz.z) * 0.25));
    }
  }

  const vCount = posAttr.count;
  const parent = new Int32Array(vCount);
  for (let i = 0; i < vCount; i++) parent[i] = i;

  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    let cur = x;
    while (cur !== r) {
      const next = parent[cur];
      parent[cur] = r;
      cur = next;
    }
    return r;
  };

  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  const weldMap = new Map<string, number>();
  for (let i = 0; i < vCount; i++) {
    const key = `${Math.round(posAttr.getX(i) * 700)}_${Math.round(posAttr.getY(i) * 700)}_${Math.round(posAttr.getZ(i) * 700)}`;
    const prev = weldMap.get(key);
    if (prev !== undefined) union(i, prev);
    else weldMap.set(key, i);
  }

  const idxArr = idxAttr.array;
  for (let t = 0; t < idxArr.length; t += 3) {
    union(idxArr[t], idxArr[t + 1]);
    union(idxArr[t + 1], idxArr[t + 2]);
  }

  interface CompStats {
    tris: number[];
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  }
  const compMap = new Map<number, CompStats>();
  for (let t = 0; t < idxArr.length; t += 3) {
    const i0 = idxArr[t], i1 = idxArr[t + 1], i2 = idxArr[t + 2];
    const r = find(i0);
    let c = compMap.get(r);
    if (!c) {
      c = {
        tris: [],
        minX: Infinity, maxX: -Infinity,
        minY: Infinity, maxY: -Infinity,
        minZ: Infinity, maxZ: -Infinity
      };
      compMap.set(r, c);
    }
    c.tris.push(i0, i1, i2);
    for (const vi of [i0, i1, i2]) {
      const vx = posAttr.getX(vi), vy = posAttr.getY(vi), vz = posAttr.getZ(vi);
      if (vx < c.minX) c.minX = vx;
      if (vx > c.maxX) c.maxX = vx;
      if (vy < c.minY) c.minY = vy;
      if (vy > c.maxY) c.maxY = vy;
      if (vz < c.minZ) c.minZ = vz;
      if (vz > c.maxZ) c.maxZ = vz;
    }
  }

  const comps = Array.from(compMap.values()).sort((a, b) => b.tris.length - a.tris.length);
  if (comps.length <= 1) {
    return { hairGeo: geo, headphonesGeo: null, maskGeo: null };
  }

  const hairIndices: number[] = [];
  const headphoneIndices: number[] = [];
  const maskIndices: number[] = [];

  for (let ci = 0; ci < comps.length; ci++) {
    const c = comps[ci];
    if (ci === 0) {
      // Largest component is always the main hair mesh
      for (let k = 0; k < c.tris.length; k++) hairIndices.push(c.tris[k]);
      continue;
    }

    const cx = (c.minX + c.maxX) * 0.5;
    const cy = (c.minY + c.maxY) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    const spanX = c.maxX - c.minX;
    const spanZ = c.maxZ - c.minZ;

    // 1. Face Mask (sits over lower front nose/mouth/chin, centered in X, spanning cheek-to-cheek)
    const isFrontMask =
      cz > headCenter.z + headR * 0.14 &&
      cy < headCenter.y - headR * 0.02 &&
      cy > headCenter.y - headR * 0.98 &&
      Math.abs(cx - headCenter.x) < headR * 0.35 &&
      spanX > headR * 0.55;

    // 2. Over-Ear Headphones:
    //    - Headband arch: symmetric across X, reaches over top of crown, narrow front-to-back
    //    - Ear cups: sit outside left/right ears around ear height (distinct from high twin space-buns!)
    const isHeadband =
      c.minX < headCenter.x - headR * 0.72 &&
      c.maxX > headCenter.x + headR * 0.72 &&
      c.maxY > headCenter.y + headR * 0.72 &&
      spanZ < headR * 1.15;
    const isEarCup =
      Math.abs(cx - headCenter.x) > headR * 0.78 &&
      cy < headCenter.y + headR * 0.25 &&
      cy > headCenter.y - headR * 0.58 &&
      spanZ < headR * 1.05;

    if (isFrontMask) {
      for (let k = 0; k < c.tris.length; k++) maskIndices.push(c.tris[k]);
    } else if (isHeadband || isEarCup) {
      for (let k = 0; k < c.tris.length; k++) headphoneIndices.push(c.tris[k]);
    } else {
      for (let k = 0; k < c.tris.length; k++) hairIndices.push(c.tris[k]);
    }
  }

  if (headphoneIndices.length === 0 && maskIndices.length === 0) {
    return { hairGeo: geo, headphonesGeo: null, maskGeo: null };
  }

  const hairGeo = geo.clone();
  hairGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(hairIndices), 1));
  hairGeo.computeVertexNormals();

  let headphonesGeo: THREE.BufferGeometry | null = null;
  if (headphoneIndices.length > 0) {
    headphonesGeo = geo.clone();
    headphonesGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(headphoneIndices), 1));
    headphonesGeo.computeVertexNormals();
  }

  let maskGeo: THREE.BufferGeometry | null = null;
  if (maskIndices.length > 0) {
    maskGeo = geo.clone();
    maskGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(maskIndices), 1));
    maskGeo.computeVertexNormals();
  }

  return { hairGeo, headphonesGeo, maskGeo };
}
