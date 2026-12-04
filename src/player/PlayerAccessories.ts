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

  const crownGeo = new THREE.SphereGeometry(r * 0.94, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54);
  crownGeo.scale(0.98, 0.86, 0.96);
  const crown = new THREE.Mesh(crownGeo, capCrownMat);
  crown.castShadow = true;
  crown.receiveShadow = true;
  capGroup.add(crown);

  const topBtn = new THREE.Mesh(new THREE.SphereGeometry(r * 0.07, 12, 8), capRedDarkMat);
  topBtn.scale.set(1, 0.48, 1);
  topBtn.position.set(0, r * 0.81, 0);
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
  brim.position.set(0, -r * 0.064, -r * 0.45);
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

  // Tapered flat-top bucket crown
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.98, r * 0.72, 24), canvasMat);
  crown.position.y = r * 0.30;
  crown.castShadow = true;
  hat.add(crown);

  // Decorative olive-green ribbon band
  const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.955, r * 0.995, r * 0.14, 24), bandMat);
  band.position.y = r * 0.02;
  hat.add(band);

  // Sloped 360-deg floppy angler brim
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.98, r * 1.44, r * 0.18, 28, 1, true), canvasMat);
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
 * Generates a high-res 512x512 painted silky chestnut-brown hair texture with soft anime crown sheen
 * and fine natural strand shading matching the Korean wavy hairstyle reference.
 */
function createWavyHairTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#62412c');
  grad.addColorStop(0.14, '#7d563c');
  grad.addColorStop(0.24, '#a67d5e'); // silky anime angel-ring crown highlight
  grad.addColorStop(0.34, '#7d563c');
  grad.addColorStop(0.65, '#6e4a33');
  grad.addColorStop(1.0, '#523422');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine painted hair strands with soft wave highlights & depth
  for (let i = 0; i < 180; i++) {
    const x = (i / 180) * 512;
    const mod = i % 5;
    ctx.strokeStyle =
      mod === 0
        ? 'rgba(218, 178, 142, 0.28)'
        : mod === 2
          ? 'rgba(54, 32, 18, 0.25)'
          : 'rgba(130, 88, 58, 0.16)';
    ctx.lineWidth = mod === 0 ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 24) {
      ctx.lineTo(x + Math.sin(y * 0.032 + i * 0.45) * 3.0, y);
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
 * Generates a crisp 512x512 alpha-masked Korean wispy bangs ("mái thưa + mái bay") texture
 * so the forehead fringe has delicate, tapered, natural hair wisps instead of blocky 3D tubes!
 */
function createWispyBangsTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Helper to paint one smoothly tapered curved hair wisp with silky chestnut gradient
  const drawWisp = (
    xTop: number,
    wTop: number,
    xTip: number,
    yEnd: number,
    ctrlOffsetX: number,
    tintShift: number
  ) => {
    const grad = ctx.createLinearGradient(0, 0, 0, yEnd);
    const l1 = Math.min(255, 118 + tintShift);
    const l2 = Math.min(255, 154 + tintShift);
    const l3 = Math.max(40, 88 + tintShift);
    grad.addColorStop(0.0, `rgb(${l1}, ${Math.round(l1 * 0.68)}, ${Math.round(l1 * 0.48)})`);
    grad.addColorStop(0.35, `rgb(${l2}, ${Math.round(l2 * 0.72)}, ${Math.round(l2 * 0.52)})`);
    grad.addColorStop(0.85, `rgb(${l1}, ${Math.round(l1 * 0.68)}, ${Math.round(l1 * 0.47)})`);
    grad.addColorStop(1.0, `rgb(${l3}, ${Math.round(l3 * 0.65)}, ${Math.round(l3 * 0.44)})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(xTop - wTop * 0.5, 0);
    ctx.quadraticCurveTo(xTop - wTop * 0.48 + ctrlOffsetX, yEnd * 0.55, xTip, yEnd);
    ctx.quadraticCurveTo(xTop + wTop * 0.48 + ctrlOffsetX, yEnd * 0.55, xTop + wTop * 0.5, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle dark edge contour + inner highlight streak for crisp hand-drawn anime look
    ctx.strokeStyle = 'rgba(62, 37, 22, 0.42)';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(215, 174, 138, 0.30)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(xTop, 10);
    ctx.quadraticCurveTo(xTop + ctrlOffsetX * 0.8, yEnd * 0.52, xTip, yEnd * 0.88);
    ctx.stroke();
  };

  // Solid hairline root band at very top so it blends invisibly into the crown dome
  const rootGrad = ctx.createLinearGradient(0, 0, 0, 145);
  rootGrad.addColorStop(0.0, '#6c4831');
  rootGrad.addColorStop(0.75, '#7c553b');
  rootGrad.addColorStop(1.0, 'rgba(124, 85, 59, 0)');
  ctx.fillStyle = rootGrad;
  ctx.fillRect(0, 0, 512, 145);

  // Outer curtain side-swept bangs ("mái bay" curving gracefully around temples & cheeks)
  drawWisp(56, 86, 18, 495, -18, -6);
  drawWisp(456, 86, 494, 495, 18, -6);
  drawWisp(108, 72, 62, 465, -16, 4);
  drawWisp(404, 72, 450, 465, 16, 4);
  drawWisp(152, 56, 118, 415, -12, 10);
  drawWisp(360, 56, 394, 415, 12, 10);

  // Center airy Korean wispy bangs ("mái thưa" — delicate gaps letting skin & eyebrows peek through!)
  drawWisp(192, 42, 176, 368, -8, 12);
  drawWisp(320, 42, 336, 368, 8, 12);
  drawWisp(224, 34, 214, 348, -5, 16);
  drawWisp(288, 34, 298, 348, 5, 16);
  drawWisp(256, 30, 260, 336, 2, 14);

  // Fine accent micro-strands for airy natural softness
  drawWisp(172, 18, 160, 355, -6, 18);
  drawWisp(340, 18, 352, 355, 6, 18);
  drawWisp(240, 14, 236, 322, -2, 20);
  drawWisp(272, 14, 276, 326, 2, 20);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a flat-facing, ribbon-aligned tapered 3D hair curl (NEVER twists sideways like Frenet frames!).
 */
function buildFlatRibbonHairLock(
  points: THREE.Vector3[],
  widthScale: number,
  thicknessScale: number,
  tubularSegments = 22,
  radialSegments = 8
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const tang = new THREE.Vector3();
  const radialOut = new THREE.Vector3();
  const sideBinorm = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);
    curve.getTangentAt(t, tang).normalize();

    // Always orient ribbon flatness facing outward from the head Y-axis (zero Frenet twist!)
    radialOut.set(pt.x, 0, pt.z);
    if (radialOut.lengthSq() < 1e-6) radialOut.set(0, 0, 1);
    radialOut.normalize();
    sideBinorm.crossVectors(tang, radialOut).normalize();
    radialOut.crossVectors(sideBinorm, tang).normalize();

    const rootTaper = THREE.MathUtils.smoothstep(t, 0.0, 0.12);
    const tipTaper = 1.0 - Math.pow(Math.max(0, (t - 0.50) / 0.50), 1.55);
    const profile = Math.max(0.03, (0.55 + 0.45 * rootTaper) * tipTaper);
    const rw = widthScale * profile;
    const rt = thicknessScale * profile;

    for (let j = 0; j <= radialSegments; j++) {
      const ang = (j / radialSegments) * Math.PI * 2;
      v.copy(pt)
        .addScaledVector(radialOut, Math.cos(ang) * rt)
        .addScaledVector(sideBinorm, Math.sin(ang) * rw);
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
 * Builds the detailed, salon-quality 3D Korean Wispy-Bangs & Soft Wavy Chestnut Hair (`TOC_07` / `hairIndex = 7`),
 * fitted to the exact ellipsoidal cranium dimensions (`rx, ry, rz`) of `base.drc`:
 * - Heart-shaped soft center-part crown dome hugging the skull naturally
 * - High-res 512x512 alpha-card curved wispy bangs ("mái thưa + mái bay") right at the eyebrows
 * - Continuous 56x32 sculpted S-wave back & side curtain curving gracefully inward at the collarbones & mid-back
 * - Delicate twist-free flat-ribbon cheek & collarbone curls framing the face
 */
export function createLongWavyChestnutHairGroup(
  root: THREE.Group,
  headBone: THREE.Bone,
  baseGeo: THREE.BufferGeometry | null,
  outfitGrad: THREE.DataTexture
): THREE.Group {
  root.updateMatrixWorld(true);
  const headCenterWorld = new THREE.Vector3(0, 1.56, 0.01);
  let rx = 0.142;
  let ry = 0.148;
  let rz = 0.146;

  if (baseGeo && baseGeo.attributes.position) {
    const p = baseGeo.attributes.position;
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // Sample strictly the head cranium (exclude neck vertices below 1.41)
      if (v.y > 1.41) box.expandByPoint(v);
    }
    if (!box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3());
      const sz = box.getSize(new THREE.Vector3());
      headCenterWorld.copy(c);
      rx = Math.max(0.115, Math.min(0.17, sz.x * 0.5));
      ry = Math.max(0.120, Math.min(0.175, sz.y * 0.5));
      rz = Math.max(0.115, Math.min(0.175, sz.z * 0.5));
    }
  }

  const headCenterInBone = headBone.worldToLocal(root.localToWorld(headCenterWorld.clone()));
  const g = new THREE.Group();
  g.position.copy(headCenterInBone);

  const hairTex = createWavyHairTexture();
  const hairMat = new THREE.MeshToonMaterial({
    map: hairTex,
    color: 0xffffff,
    gradientMap: outfitGrad,
    side: THREE.DoubleSide
  });

  const bangsTex = createWispyBangsTexture();
  const bangsMat = new THREE.MeshToonMaterial({
    map: bangsTex,
    color: 0xffffff,
    gradientMap: outfitGrad,
    transparent: true,
    alphaTest: 0.22,
    side: THREE.DoubleSide
  });

  const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material = hairMat, isBangs = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = !isBangs;
    m.receiveShadow = true;
    if (isBangs) m.userData.__isAlphaBangs = true;
    g.add(m);
    return m;
  };

  // 1. HIGH-RES CONTINUOUS SCULPTED CROWN-TO-BACK WAVY HAIR SHELL (56x32)
  //    Hugs the exact ellipsoidal cranium (rx, ry, rz) with heart-shaped center-part crown & soft inward-curling waves!
  const segU = 56;
  const segV = 32;
  const shellPos: number[] = [];
  const shellUvs: number[] = [];
  const shellIdx: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = (iu / segU) * 2 - 1; // -1 (left cheek) .. 0 (center back) .. +1 (right cheek)
      const absU = Math.abs(u);
      const phi = Math.PI - u * (Math.PI * 0.74);
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);

      let x = 0;
      let y = 0;
      let z = 0;

      if (v <= 0.36) {
        const t = v / 0.36;
        const theta = t * (Math.PI * 0.54);
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        // Soft heart-shaped center part (two gentle rounded arches on top, matching reference!)
        const partArch = 1.0 + 0.055 * Math.sin(Math.min(1, Math.abs(sinP) * 2.2) * Math.PI) * (1 - t * 0.5);
        const partDip = Math.exp(-Math.pow(sinP, 2) / 0.025) * (1 - t * 0.7) * ry * 0.065;
        const flute = Math.sin(u * Math.PI * 9.0) * 0.003 * t;

        x = sinP * sinT * (rx * 1.07 + flute);
        y = cosT * (ry * 1.06 * partArch) - partDip;
        z = cosP * sinT * (rz * 1.07 + flute) - rz * 0.02;
      } else {
        const t = (v - 0.36) / 0.64;

        // Soft V/U back silhouette reaching mid-back / collarbone
        const strandLen = ry * (3.15 - Math.pow(absU, 1.75) * 0.52);
        const tipScallop = Math.sin(u * Math.PI * 7.5) * 0.015 * Math.pow(t, 1.4);
        y = -ry * 0.08 - t * strandLen + tipScallop;

        // Korean soft wave silhouette: hugs temples -> gentle airy swell near jaw/shoulders -> soft INWARD curl at tips!
        const cheekSwell = Math.sin(t * Math.PI * 0.92) * 0.20;
        const bottomInwardCurl = Math.pow(t, 2.3) * 0.22;
        const radialScale = 1.08 + cheekSwell - bottomInwardCurl;

        // Multi-layer soft S-wave undulations + natural sculpted wave ridges
        const sWave = Math.sin(t * Math.PI * 2.45 + absU * 1.4) * rx * 0.11 * Math.sin(t * Math.PI * 0.90);
        const waveRidge = Math.cos(u * Math.PI * 8.0 + Math.sin(t * Math.PI * 2.1) * 1.1) * rx * 0.044 * (0.25 + 0.75 * t);

        const rxFinal = rx * radialScale + sWave + waveRidge;
        const rzFinal = rz * radialScale + sWave * 0.85 + waveRidge;
        const backClear = Math.max(0, -cosP) * rz * (0.16 * Math.sin(t * Math.PI * 0.85) + 0.06 * t);

        x = sinP * rxFinal;
        z = cosP * rzFinal - rz * 0.02 - backClear;
      }

      shellPos.push(x, y, z);
      shellUvs.push((iu / segU) * 3.5, v);
    }
  }

  const rowStride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * rowStride + iu;
      const b = (iv + 1) * rowStride + iu;
      const c = (iv + 1) * rowStride + (iu + 1);
      const d = iv * rowStride + (iu + 1);
      shellIdx.push(a, b, d, b, c, d);
    }
  }

  const shellGeo = new THREE.BufferGeometry();
  shellGeo.setAttribute('position', new THREE.Float32BufferAttribute(shellPos, 3));
  shellGeo.setAttribute('uv', new THREE.Float32BufferAttribute(shellUvs, 2));
  shellGeo.setIndex(shellIdx);
  shellGeo.computeVertexNormals();
  addMesh(shellGeo);

  // 2. Fitted Top-Front Crown Cap (closes the front top hairline seamlessly with heart-part arch)
  const capGeo = new THREE.SphereGeometry(1, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.48);
  const capPos = capGeo.attributes.position;
  for (let i = 0; i < capPos.count; i++) {
    const ux = capPos.getX(i);
    const uy = capPos.getY(i);
    const uz = capPos.getZ(i);
    const partArch = 1.0 + 0.055 * Math.sin(Math.min(1, Math.abs(ux) * 2.2) * Math.PI) * Math.max(0, uy);
    const partDip = Math.exp(-(ux * ux) / 0.025) * Math.max(0, uy) * ry * 0.065;
    capPos.setXYZ(i, ux * rx * 1.065, uy * ry * 1.055 * partArch - partDip, uz * rz * 1.065 - rz * 0.02);
  }
  capGeo.computeVertexNormals();
  addMesh(capGeo);

  // 3. HIGH-RES ALPHA-CARD CURVED KOREAN WISPY BANGS ("Mái Thưa + Mái Bay")
  //    Wraps cleanly in front of the forehead (`rz * 1.12`) from top hairline down to just above the eyes!
  const bSegU = 22;
  const bSegV = 10;
  const bPos: number[] = [];
  const bUvs: number[] = [];
  const bIdx: number[] = [];

  for (let iv = 0; iv <= bSegV; iv++) {
    const v = iv / bSegV; // 0 = upper forehead hairline, 1 = eyebrow / cheek tips
    for (let iu = 0; iu <= bSegU; iu++) {
      const u = iu / bSegU; // 0 (left temple) .. 0.5 (center) .. 1 (right temple)
      const sU = u * 2 - 1; // -1 .. +1
      const absU = Math.abs(sU);
      const ang = sU * (Math.PI * 0.44);

      // Gentle convex dome curve hugging the forehead & curving slightly outward at cheek tips
      const theta = THREE.MathUtils.lerp(0.46, 1.48 + absU * 0.18, v);
      const radBoost = 1.085 + 0.045 * Math.sin(v * Math.PI * 0.85) + 0.03 * absU * v;
      const x = Math.sin(ang) * Math.sin(theta) * rx * radBoost;
      const y = Math.cos(theta) * ry * 1.06 - v * absU * ry * 0.28;
      const z = Math.cos(ang) * Math.sin(theta) * rz * (radBoost + 0.025);

      bPos.push(x, y, z);
      bUvs.push(u, 1 - v);
    }
  }

  const bStride = bSegU + 1;
  for (let iv = 0; iv < bSegV; iv++) {
    for (let iu = 0; iu < bSegU; iu++) {
      const a = iv * bStride + iu;
      const b = (iv + 1) * bStride + iu;
      const c = (iv + 1) * bStride + (iu + 1);
      const d = iv * bStride + (iu + 1);
      bIdx.push(a, b, d, b, c, d);
    }
  }

  const bangsGeo = new THREE.BufferGeometry();
  bangsGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
  bangsGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bUvs, 2));
  bangsGeo.setIndex(bIdx);
  bangsGeo.computeVertexNormals();
  addMesh(bangsGeo, bangsMat, true);

  // 4. Delicate Face-Framing "Mái Bay" Cheek & Collarbone S-Wave Curls (twist-free flat ribbons!)
  for (const side of [-1, 1] as const) {
    // Inner face-framing S-curl hugging cheek -> flaring softly at jaw -> curling INWARD over collarbone!
    const ptsInner: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const sCurve = Math.sin(t * Math.PI * 2.15 + 0.2) * 0.014 * Math.sin(t * Math.PI * 0.88);
      const inwardTip = Math.pow(t, 2.2) * 0.022;
      const x = side * rx * THREE.MathUtils.lerp(0.92, 1.12, Math.sin(t * Math.PI * 0.72)) + side * (sCurve - inwardTip);
      const y = ry * 0.42 - t * (ry * 2.95);
      const z = rz * THREE.MathUtils.lerp(0.54, 0.44, t) + Math.cos(t * Math.PI * 2.2) * 0.010;
      ptsInner.push(new THREE.Vector3(x, y, z));
    }
    addMesh(buildFlatRibbonHairLock(ptsInner, 0.028, 0.012, 20, 8));

    // Outer shoulder wave cascading gracefully with soft bounce
    const ptsOuter: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const sCurve = Math.sin(t * Math.PI * 2.35 + 1.4) * 0.016 * Math.sin(t * Math.PI * 0.90);
      const inwardTip = Math.pow(t, 2.4) * 0.018;
      const x = side * rx * THREE.MathUtils.lerp(1.02, 1.24, Math.sin(t * Math.PI * 0.72)) + side * (sCurve - inwardTip);
      const y = ry * 0.36 - t * (ry * 3.18);
      const z = rz * THREE.MathUtils.lerp(0.22, 0.16, t) + Math.cos(t * Math.PI * 2.3 + 1.0) * 0.012;
      ptsOuter.push(new THREE.Vector3(x, y, z));
    }
    addMesh(buildFlatRibbonHairLock(ptsOuter, 0.032, 0.014, 20, 8));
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
