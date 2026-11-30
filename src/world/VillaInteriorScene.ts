import * as THREE from 'three';

interface InteriorBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Luxury French Oak Herringbone Parquet texture (`sàn gỗ xương cá cao cấp`).
 */
function createHerringboneParquetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c9a074';
  ctx.fillRect(0, 0, 512, 512);

  const plankW = 32;
  const plankL = 96;
  const palette = ['#cfa77c', '#c79c70', '#d6b289', '#be9266', '#d1aa80'];

  for (let gx = -2; gx < 18; gx++) {
    for (let gy = -2; gy < 18; gy++) {
      const idx = Math.abs(gx * 7 + gy * 13) % palette.length;
      const isA = (gx + gy) % 2 === 0;
      ctx.save();
      ctx.translate(gx * plankW * 1.45, gy * plankW * 1.45);
      ctx.rotate(isA ? Math.PI / 4 : -Math.PI / 4);
      ctx.fillStyle = palette[idx];
      ctx.fillRect(0, 0, plankL, plankW);

      // Subtle wood grain lines
      ctx.strokeStyle = 'rgba(110, 74, 42, 0.14)';
      ctx.lineWidth = 1;
      for (let g = 4; g < plankW; g += 6) {
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(plankL, g + Math.sin(g + idx) * 1.5);
        ctx.stroke();
      }
      // Crisp plank bevel seam
      ctx.strokeStyle = 'rgba(92, 62, 34, 0.30)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(0.5, 0.5, plankL - 1, plankW - 1);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.repeat.set(3.2, 2.8);
  return tex;
}

/**
 * Calacatta White & Gold Veined Marble texture (`đá Marble Calacatta vân vàng`).
 */
function createCalacattaMarbleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#fcfbf8');
  bg.addColorStop(0.5, '#f5f2ec');
  bg.addColorStop(1, '#faf8f4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Soft grey & champagne-gold marble veins
  for (let v = 0; v < 14; v++) {
    ctx.beginPath();
    let x = (v * 73) % 512;
    let y = 0;
    ctx.moveTo(x, y);
    for (let step = 0; step < 16; step++) {
      x += Math.sin(step * 0.7 + v * 1.9) * 28 + 12;
      y += 34;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(196, 168, 120, 0.30)' : 'rgba(150, 146, 140, 0.22)';
    ctx.lineWidth = v % 4 === 0 ? 3.5 : 1.6;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Luxury Woven Ivory & Champagne-Gold Designer Area Rug texture.
 */
function createDesignerRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2ece1';
  ctx.fillRect(0, 0, 512, 384);

  // Fine woven textile grain
  ctx.fillStyle = 'rgba(170, 152, 126, 0.14)';
  for (let y = 0; y < 384; y += 4) {
    ctx.fillRect(0, y, 512, 1.5);
  }
  for (let x = 0; x < 512; x += 6) {
    ctx.fillRect(x, 0, 1, 384);
  }

  // Minimalist luxury geometric border & diamond inlay
  ctx.strokeStyle = '#c4a474';
  ctx.lineWidth = 6;
  ctx.strokeRect(22, 22, 468, 340);
  ctx.strokeStyle = '#d7c29e';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, 440, 312);

  // Subtle modern organic arches
  ctx.strokeStyle = 'rgba(164, 134, 92, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(256, 192, 140, 92, 0, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Bright sunlit lakeside sky & emerald hills view painted for the panoramic villa windows.
 */
function createWindowViewTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, 175);
  sky.addColorStop(0, '#78c5eb');
  sky.addColorStop(0.65, '#c4ebfa');
  sky.addColorStop(1, '#eef9fd');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 256);

  // Soft sunlit clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(65, 58, 22, 0, Math.PI * 2);
  ctx.arc(90, 52, 28, 0, Math.PI * 2);
  ctx.arc(118, 60, 20, 0, Math.PI * 2);
  ctx.arc(195, 76, 24, 0, Math.PI * 2);
  ctx.fill();

  // Distant lush green hills
  ctx.fillStyle = '#6da876';
  ctx.beginPath();
  ctx.moveTo(0, 175);
  ctx.quadraticCurveTo(75, 132, 145, 162);
  ctx.quadraticCurveTo(210, 128, 256, 158);
  ctx.lineTo(256, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  // Sparkling azure lake strip at window bottom
  const lake = ctx.createLinearGradient(0, 180, 0, 256);
  lake.addColorStop(0, '#44b3c9');
  lake.addColorStop(1, '#2a8fa8');
  ctx.fillStyle = lake;
  ctx.fillRect(0, 180, 256, 76);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Clean luxury linen & gold-trimmed exit mat texture (`LỐI RA · EXIT`).
 */
function createExitMatTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ede4d5';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#c59d5f';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.fillStyle = '#4e3824';
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LỐI RA · EXIT', 128, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dedicated standalone 3D Luxury Architectural Villa Interior Map ("Ottervplay Villa").
 * Bright, ultra-clean modern Indochine / Japandi luxury palette:
 * - Herringbone French oak parquet & Calacatta gold-veined marble
 * - Fluted walnut wood slats, brushed brass trim, sheer pleated linen curtains
 * - Handcrafted bouclé L-sofa, marble coffee table with tea set & lilies, OLED TV feature wall,
 *   boutique hotel tufted bed, marble island kitchen, dining set, Arco floor lamp & botanical plants!
 */
export class VillaInteriorScene {
  public readonly group = new THREE.Group();
  private readonly colliders: InteriorBoxCollider[] = [];
  private readonly lights: THREE.Light[] = [];
  private exitRingMesh!: THREE.Mesh;
  private exitRingMat!: THREE.MeshBasicMaterial;

  // Walkable floor bounds (`12.4m x 10.4m`)
  private readonly halfW = 5.75;
  private readonly halfD = 4.75;

  constructor(scene: THREE.Scene) {
    this.group.visible = false;
    scene.add(this.group);
    this.buildInterior();
  }

  public setActive(active: boolean): void {
    this.group.visible = active;
    for (const l of this.lights) {
      l.visible = active;
    }
  }

  public update(elapsed: number): void {
    if (!this.group.visible) return;
    const pulse = 0.50 + 0.35 * Math.sin(elapsed * 3.2);
    this.exitRingMat.opacity = pulse;
    const sc = 1.0 + Math.sin(elapsed * 3.2) * 0.035;
    this.exitRingMesh.scale.set(sc, sc, 1);
  }

  public isAtExitDoor(x: number, z: number): boolean {
    return Math.abs(x) < 1.35 && z > 4.15;
  }

  public resolveMovement(nextX: number, nextZ: number): { x: number; z: number } {
    const r = 0.32;
    let rx = THREE.MathUtils.clamp(nextX, -this.halfW + r, this.halfW - r);
    let rz = THREE.MathUtils.clamp(nextZ, -this.halfD + r, this.halfD - r);

    for (let pass = 0; pass < 2; pass++) {
      for (const b of this.colliders) {
        const minX = b.minX - r;
        const maxX = b.maxX + r;
        const minZ = b.minZ - r;
        const maxZ = b.maxZ + r;
        if (rx > minX && rx < maxX && rz > minZ && rz < maxZ) {
          const dL = rx - minX;
          const dR = maxX - rx;
          const dB = rz - minZ;
          const dF = maxZ - rz;
          const m = Math.min(dL, dR, dB, dF);
          if (m === dL) rx = minX;
          else if (m === dR) rx = maxX;
          else if (m === dB) rz = minZ;
          else rz = maxZ;
        }
      }
    }
    return { x: rx, z: rz };
  }

  private addBoxCollider(cx: number, cz: number, w: number, d: number): void {
    this.colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5
    });
  }

  /**
   * Builds a sculpted realistic potted botanical plant (ribbed ceramic pot + dark soil + fanned glossy leaves).
   */
  private addBotanicalPlant(
    x: number,
    z: number,
    scale: number,
    potMat: THREE.Material,
    leafMat: THREE.Material,
    stemMat: THREE.Material
  ): void {
    const plant = new THREE.Group();
    plant.position.set(x, 0, z);
    plant.scale.setScalar(scale);

    // Ribbed matte ceramic planter
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.20, 0.44, 16), potMat);
    pot.position.y = 0.22;
    pot.castShadow = true;
    pot.receiveShadow = true;
    plant.add(pot);

    const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.024, 8, 18), potMat);
    potRim.rotation.x = Math.PI / 2;
    potRim.position.y = 0.44;
    plant.add(potRim);

    const soil = new THREE.Mesh(
      new THREE.CircleGeometry(0.23, 14),
      new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.95 })
    );
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 0.42;
    plant.add(soil);

    // Sculpted arched stems & fanned tropical leaves
    const leafGeo = new THREE.SphereGeometry(0.22, 10, 8);
    leafGeo.scale(0.62, 0.14, 1.38);

    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2 + (i % 2) * 0.22;
      const tier = i < 4 ? 0.85 : 1.18;
      const spread = i < 4 ? 0.24 : 0.18;

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, tier * 0.72, 6), stemMat);
      stem.position.set(Math.cos(ang) * spread * 0.45, 0.40 + tier * 0.34, Math.sin(ang) * spread * 0.45);
      stem.rotation.z = -Math.cos(ang) * 0.24;
      stem.rotation.x = Math.sin(ang) * 0.24;
      plant.add(stem);

      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(Math.cos(ang) * spread * 1.15, 0.42 + tier * 0.68, Math.sin(ang) * spread * 1.15);
      leaf.rotation.y = -ang + Math.PI * 0.5;
      leaf.rotation.x = 0.42 + (i % 3) * 0.12;
      leaf.castShadow = true;
      plant.add(leaf);
    }

    this.group.add(plant);
    this.addBoxCollider(x, z, 0.56 * scale, 0.56 * scale);
  }

  private buildInterior(): void {
    // Architectural PBR Textures & Materials
    const parquetTex = createHerringboneParquetTexture();
    const marbleTex = createCalacattaMarbleTexture();
    const rugTex = createDesignerRugTexture();
    const winViewTex = createWindowViewTexture();

    const floorMat = new THREE.MeshStandardMaterial({
      map: parquetTex,
      roughness: 0.36,
      metalness: 0.04
    });
    const marbleMat = new THREE.MeshStandardMaterial({
      map: marbleTex,
      roughness: 0.22,
      metalness: 0.06
    });
    const wallAlabasterMat = new THREE.MeshStandardMaterial({
      color: 0xefe9de,
      roughness: 0.84
    });
    const wallWarmGreyMat = new THREE.MeshStandardMaterial({
      color: 0xe4ddd1,
      roughness: 0.85
    });
    const walnutMat = new THREE.MeshStandardMaterial({
      color: 0x5c3c24,
      roughness: 0.46,
      metalness: 0.04
    });
    const lightOakMat = new THREE.MeshStandardMaterial({
      color: 0xb68a5c,
      roughness: 0.50
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9b36c,
      roughness: 0.28,
      metalness: 0.82
    });
    const matteBlackMat = new THREE.MeshStandardMaterial({
      color: 0x22262b,
      roughness: 0.42,
      metalness: 0.55
    });
    const boucleCreamMat = new THREE.MeshStandardMaterial({
      color: 0xf7f2e8,
      roughness: 0.90
    });
    const velvetSageMat = new THREE.MeshStandardMaterial({
      color: 0x5c8370,
      roughness: 0.82
    });
    const velvetCaramelMat = new THREE.MeshStandardMaterial({
      color: 0xc97b4b,
      roughness: 0.80
    });
    const cognacLeatherMat = new THREE.MeshStandardMaterial({
      color: 0xa65a34,
      roughness: 0.48,
      metalness: 0.06
    });
    const linenSheerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      transparent: true,
      opacity: 0.82
    });
    const whiteCeramicMat = new THREE.MeshStandardMaterial({
      color: 0xfaf9f6,
      roughness: 0.25,
      metalness: 0.05
    });
    const warmGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
    const ledStripMat = new THREE.MeshBasicMaterial({ color: 0xffe4ad });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3a7d52, roughness: 0.55 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4b633c, roughness: 0.78 });

    // =========================================================================
    // 1. ARCHITECTURAL SHELL: HERRINGBONE FLOOR, MARBLE KITCHEN INLAY,
    //    ALABASTER WALLS, BRASS TRIM, PANORAMIC WINDOWS & SHEER CURTAINS
    // =========================================================================
    const floor = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.32, 10.6), floorMat);
    floor.position.set(0, -0.16, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    // Calacatta Marble floor zone in the Kitchen / Dining back-left corner
    const kitchenMarbleFloor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.014, 3.7), marbleMat);
    kitchenMarbleFloor.position.set(-3.8, 0.007, -3.1);
    kitchenMarbleFloor.receiveShadow = true;
    this.group.add(kitchenMarbleFloor);

    // Subtle brass divider strip between marble kitchen floor & oak parquet
    const brassFloorTrimA = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.016, 0.04), brassMat);
    brassFloorTrimA.position.set(-3.8, 0.009, -1.25);
    this.group.add(brassFloorTrimA);
    const brassFloorTrimB = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.016, 3.72), brassMat);
    brassFloorTrimB.position.set(-1.6, 0.009, -3.1);
    this.group.add(brassFloorTrimB);

    const wallH = 4.15;
    // Back Wall (`z = -5.15`) & Left Wall (`x = -6.15`)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(12.6, wallH, 0.30), wallAlabasterMat);
    backWall.position.set(0, wallH * 0.5, -5.15);
    backWall.receiveShadow = true;
    this.group.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.30, wallH, 10.6), wallWarmGreyMat);
    leftWall.position.set(-6.15, wallH * 0.5, 0);
    leftWall.receiveShadow = true;
    this.group.add(leftWall);

    // Crisp white crown molding & walnut+brass baseboards
    const backBase = new THREE.Mesh(new THREE.BoxGeometry(12.3, 0.16, 0.06), walnutMat);
    backBase.position.set(0, 0.08, -4.98);
    this.group.add(backBase);
    const leftBase = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 10.3), walnutMat);
    leftBase.position.set(-5.98, 0.08, 0);
    this.group.add(leftBase);

    const backCrown = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.14, 0.12), wallAlabasterMat);
    backCrown.position.set(0, wallH - 0.07, -4.96);
    this.group.add(backCrown);
    const leftCrown = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 10.4), wallAlabasterMat);
    leftCrown.position.set(-5.96, wallH - 0.07, 0);
    this.group.add(leftCrown);

    // Sleek architectural cutaway border on Front (`z = +5.15`) and Right (`x = +6.15`)
    const rightCurb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 10.6), walnutMat);
    rightCurb.position.set(6.15, 0.17, 0);
    this.group.add(rightCurb);
    const rightCurbCap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 10.6), brassMat);
    rightCurbCap.position.set(6.15, 0.35, 0);
    this.group.add(rightCurbCap);

    for (const side of [-1, 1]) {
      const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.34, 0.26), walnutMat);
      frontCurb.position.set(side * 3.9, 0.17, 5.15);
      this.group.add(frontCurb);
      const frontCap = new THREE.Mesh(new THREE.BoxGeometry(4.52, 0.04, 0.28), brassMat);
      frontCap.position.set(side * 3.9, 0.35, 5.15);
      this.group.add(frontCap);
    }

    // Helper: Panoramic Window with Matte-Black Mullions, Lakeside View & Pleated Sheer Linen Curtains!
    const addPanoramicWindow = (
      x: number,
      z: number,
      width: number,
      height: number,
      onLeftWall: boolean
    ) => {
      const wg = new THREE.Group();
      wg.position.set(x, 2.15, z);
      if (onLeftWall) wg.rotation.y = Math.PI / 2;

      // Painted sunlit lake & sky backdrop
      const viewPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(width - 0.14, height - 0.14),
        new THREE.MeshBasicMaterial({ map: winViewTex })
      );
      viewPlane.position.z = 0.04;
      wg.add(viewPlane);

      // Slim matte-black aluminum perimeter & center mullions
      const frameT = 0.07;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(width, frameT, 0.12), matteBlackMat);
      topBar.position.y = height * 0.5;
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.09, 0.18), marbleMat);
      botBar.position.y = -height * 0.5;
      wg.add(topBar, botBar);
      for (const sx of [-width * 0.5, 0, width * 0.5]) {
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(frameT * 0.85, height, 0.11), matteBlackMat);
        vBar.position.x = sx;
        wg.add(vBar);
      }

      // Brushed-brass curtain rod + pleated sheer white linen drapes on both sides
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, width + 0.95, 10), brassMat);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, height * 0.5 + 0.22, 0.14);
      wg.add(rod);

      for (const side of [-1, 1]) {
        for (let f = 0; f < 3; f++) {
          const pleat = new THREE.Mesh(
            new THREE.CylinderGeometry(0.075, 0.095, height + 0.85, 8),
            linenSheerMat
          );
          pleat.scale.set(1.0, 1.0, 0.55);
          pleat.position.set(side * (width * 0.5 + 0.10 + f * 0.11), -0.18, 0.14);
          wg.add(pleat);
        }
      }
      this.group.add(wg);
    };

    addPanoramicWindow(-5.98, 1.05, 2.75, 2.25, true);
    addPanoramicWindow(4.05, -4.98, 2.45, 2.15, false);

    // =========================================================================
    // 2. LUXURY LIVING ROOM LOUNGE (CENTER-LEFT)
    // =========================================================================
    // Designer Woven Rug
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.024, 3.5),
      new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.92 })
    );
    rug.position.set(-1.65, 0.012, 1.05);
    rug.receiveShadow = true;
    this.group.add(rug);

    // Sculpted Bouclé Cream L-Sectional Sofa with Walnut Plinth & Brass Feet
    const sofaGroup = new THREE.Group();
    sofaGroup.position.set(-4.65, 0, 1.15);

    const sofaPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 3.25), walnutMat);
    sofaPlinth.position.set(0, 0.14, 0);
    sofaGroup.add(sofaPlinth);
    for (const [fx, fz] of [[-0.45, -1.5], [0.45, -1.5], [-0.45, 1.5], [0.45, 1.5]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.10, 8), brassMat);
      foot.position.set(fx, 0.05, fz);
      sofaGroup.add(foot);
    }
    // 3 plump sculpted seat cushions
    for (let i = -1; i <= 1; i++) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.24, 1.02), boucleCreamMat);
      seat.position.set(0.04, 0.32, i * 1.05);
      seat.castShadow = true;
      seat.receiveShadow = true;
      sofaGroup.add(seat);

      const backCush = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 0.98), boucleCreamMat);
      backCush.position.set(-0.36, 0.68, i * 1.05);
      backCush.rotation.z = 0.14;
      backCush.castShadow = true;
      sofaGroup.add(backCush);
    }
    // Sofa backrest shell & padded armrests
    const sofaShell = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.78, 3.25), boucleCreamMat);
    sofaShell.position.set(-0.48, 0.58, 0);
    sofaShell.castShadow = true;
    sofaGroup.add(sofaShell);
    for (const az of [-1.62, 1.62]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.48, 0.22), boucleCreamMat);
      arm.position.set(0, 0.44, az);
      arm.castShadow = true;
      sofaGroup.add(arm);
    }
    // Velvet accent pillows (sage & caramel)
    for (const [pz, mat, tilt] of [
      [-1.12, velvetCaramelMat, -0.22],
      [0.0, velvetSageMat, -0.18],
      [1.12, velvetCaramelMat, -0.24]
    ] as [number, THREE.Material, number][]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.40), mat);
      pil.position.set(-0.18, 0.62, pz);
      pil.rotation.set(0.08, 0.12, tilt);
      pil.castShadow = true;
      sofaGroup.add(pil);
    }
    // Draped sage cashmere throw blanket over right arm
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.46, 0.26), velvetSageMat);
    blanket.position.set(0.22, 0.44, 1.62);
    sofaGroup.add(blanket);

    this.group.add(sofaGroup);
    this.addBoxCollider(-4.65, 1.15, 1.25, 3.45);

    // Calacatta Marble & Brushed-Brass Oval Coffee Table with Tea Set & White Lilies
    const tableGroup = new THREE.Group();
    tableGroup.position.set(-2.35, 0, 1.15);

    const marbleTop = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.06, 28), marbleMat);
    marbleTop.scale.set(0.82, 1, 1.38);
    marbleTop.position.y = 0.44;
    marbleTop.castShadow = true;
    marbleTop.receiveShadow = true;
    tableGroup.add(marbleTop);

    const brassRim = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.018, 8, 32), brassMat);
    brassRim.rotation.x = Math.PI / 2;
    brassRim.scale.set(0.82, 1.38, 1);
    brassRim.position.y = 0.44;
    tableGroup.add(brassRim);

    for (const [lx, lz] of [[-0.42, -0.68], [0.42, -0.68], [-0.42, 0.68], [0.42, 0.68]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.42, 8), brassMat);
      leg.position.set(lx, 0.21, lz);
      tableGroup.add(leg);
    }
    // Wooden serving tray + porcelain teapot & 2 cups + white flower vase
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.56), walnutMat);
    tray.position.set(0, 0.485, -0.25);
    tableGroup.add(tray);
    const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 10), whiteCeramicMat);
    teapot.position.set(0, 0.58, -0.32);
    tableGroup.add(teapot);
    for (const cx of [-0.12, 0.12]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.065, 10), whiteCeramicMat);
      cup.position.set(cx, 0.53, -0.10);
      tableGroup.add(cup);
    }
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.22, 12), whiteCeramicMat);
    vase.position.set(0.06, 0.58, 0.42);
    tableGroup.add(vase);
    for (let f = 0; f < 3; f++) {
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), boucleCreamMat);
      bloom.position.set(0.06 + (f - 1) * 0.055, 0.74 + (f === 1 ? 0.04 : 0), 0.42 + (f % 2) * 0.03);
      tableGroup.add(bloom);
    }

    this.group.add(tableGroup);
    this.addBoxCollider(-2.35, 1.15, 1.28, 2.08);

    // =========================================================================
    // 3. LUXURY FLUTED-WALNUT & MARBLE TV FEATURE WALL (BACK-CENTER)
    // =========================================================================
    const tvCenterX = 0.05;
    // Backlit Calacatta Marble Panel
    const tvMarblePanel = new THREE.Mesh(new THREE.BoxGeometry(2.75, 2.75, 0.08), marbleMat);
    tvMarblePanel.position.set(tvCenterX, 1.95, -4.92);
    tvMarblePanel.receiveShadow = true;
    this.group.add(tvMarblePanel);

    // Warm LED vertical accent strips flanking marble slab
    for (const side of [-1, 1]) {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.65, 0.04), ledStripMat);
      led.position.set(tvCenterX + side * 1.40, 1.95, -4.93);
      this.group.add(led);

      // Vertical fluted walnut wood slats (`lam gỗ óc chó`)
      for (let s = 0; s < 6; s++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.075, 3.65, 0.09), walnutMat);
        slat.position.set(tvCenterX + side * (1.56 + s * 0.14), 1.92, -4.94);
        slat.castShadow = true;
        this.group.add(slat);
      }
    }

    // Floating Walnut & Brass Media Console
    const consoleBody = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.44, 0.56), walnutMat);
    consoleBody.position.set(tvCenterX, 0.40, -4.64);
    consoleBody.castShadow = true;
    consoleBody.receiveShadow = true;
    this.group.add(consoleBody);
    const consoleTop = new THREE.Mesh(new THREE.BoxGeometry(3.28, 0.04, 0.58), marbleMat);
    consoleTop.position.set(tvCenterX, 0.64, -4.64);
    this.group.add(consoleTop);
    for (const hx of [-1.05, 0, 1.05]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.03), brassMat);
      handle.position.set(tvCenterX + hx, 0.48, -4.35);
      this.group.add(handle);
    }

    // Ultra-thin OLED TV with Ottervplay Ambient Screen + Soundbar
    const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.24, 0.05), matteBlackMat);
    tvFrame.position.set(tvCenterX, 1.68, -4.84);
    this.group.add(tvFrame);
    const tvScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.04, 1.13),
      new THREE.MeshBasicMaterial({ map: winViewTex })
    );
    tvScreen.position.set(tvCenterX, 1.68, -4.81);
    this.group.add(tvScreen);
    const soundbar = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 0.11), matteBlackMat);
    soundbar.position.set(tvCenterX, 0.70, -4.58);
    this.group.add(soundbar);
    this.addBoxCollider(tvCenterX, -4.64, 3.32, 0.66);

    // Museum-Framed Ottervplay Art on the Left Wall with Brass Picture Light!
    const portraitTex = new THREE.TextureLoader().load('/favicon.jpg');
    portraitTex.colorSpace = THREE.SRGBColorSpace;
    const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.68, 1.68), brassMat);
    outerFrame.position.set(-5.96, 2.25, -2.35);
    this.group.add(outerFrame);
    const matBoard = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.54, 1.54), whiteCeramicMat);
    matBoard.position.set(-5.95, 2.25, -2.35);
    this.group.add(matBoard);
    const artCanvas = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 1.32),
      new THREE.MeshBasicMaterial({ map: portraitTex })
    );
    artCanvas.rotation.y = Math.PI / 2;
    artCanvas.position.set(-5.90, 2.25, -2.35);
    this.group.add(artCanvas);
    // Brass gallery picture light bar
    const picLightBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 8), brassMat);
    picLightBar.rotation.x = Math.PI / 2;
    picLightBar.position.set(-5.78, 3.22, -2.35);
    this.group.add(picLightBar);

    // =========================================================================
    // 4. BOUTIQUE HOTEL BEDROOM SUITE (BACK-RIGHT)
    // =========================================================================
    const bedX = 4.05;
    const bedZ = -3.15;
    const bedPlinth = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.34, 2.65), walnutMat);
    bedPlinth.position.set(bedX, 0.17, bedZ);
    bedPlinth.castShadow = true;
    bedPlinth.receiveShadow = true;
    this.group.add(bedPlinth);

    // Tufted Cream Upholstered Headboard + Brass Trim
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.32, 0.18), boucleCreamMat);
    headboard.position.set(bedX, 0.76, -4.52);
    headboard.castShadow = true;
    this.group.add(headboard);
    const hbBrass = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.04, 0.20), brassMat);
    hbBrass.position.set(bedX, 1.43, -4.52);
    this.group.add(hbBrass);

    // Crisp White Hotel Mattress + Folded Sage-Emerald Quilted Duvet + 4 Layered Pillows
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.26, 2.46), whiteCeramicMat);
    mattress.position.set(bedX, 0.46, bedZ);
    mattress.receiveShadow = true;
    this.group.add(mattress);

    const duvet = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.18, 1.62), velvetSageMat);
    duvet.position.set(bedX, 0.56, bedZ + 0.44);
    duvet.castShadow = true;
    this.group.add(duvet);

    const throwRunner = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.06, 0.48), velvetCaramelMat);
    throwRunner.position.set(bedX, 0.66, bedZ + 0.92);
    this.group.add(throwRunner);

    for (const px of [bedX - 0.54, bedX + 0.54]) {
      const pBack = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.44), boucleCreamMat);
      pBack.position.set(px, 0.68, -4.08);
      pBack.rotation.x = 0.24;
      this.group.add(pBack);
      const pFront = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.20, 0.34), velvetSageMat);
      pFront.position.set(px, 0.66, -3.72);
      pFront.rotation.x = 0.28;
      this.group.add(pFront);
    }
    this.addBoxCollider(bedX, bedZ, 2.55, 2.75);

    // Marble-Topped Walnut Nightstand + Glass-Globe Brass Bedside Lamp
    const nsX = 2.38;
    const nsZ = -4.22;
    const nightstand = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.54, 0.54), walnutMat);
    nightstand.position.set(nsX, 0.27, nsZ);
    nightstand.castShadow = true;
    this.group.add(nightstand);
    const nsTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.56), marbleMat);
    nsTop.position.set(nsX, 0.56, nsZ);
    this.group.add(nsTop);
    const nsLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.16, 12), brassMat);
    nsLampBase.position.set(nsX, 0.66, nsZ);
    this.group.add(nsLampBase);
    const nsLampGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), warmGlowMat);
    nsLampGlobe.position.set(nsX, 0.84, nsZ);
    this.group.add(nsLampGlobe);
    this.addBoxCollider(nsX, nsZ, 0.72, 0.60);

    // =========================================================================
    // 5. MODERN MARBLE KITCHEN & WALNUT DINING CORNER (BACK-LEFT)
    // =========================================================================
    const kBase = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.88, 0.76), wallAlabasterMat);
    kBase.position.set(-4.45, 0.44, -4.55);
    kBase.castShadow = true;
    this.group.add(kBase);
    const kTop = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.07, 0.82), marbleMat);
    kTop.position.set(-4.45, 0.915, -4.55);
    kTop.receiveShadow = true;
    this.group.add(kTop);
    const kSplash = new THREE.Mesh(new THREE.BoxGeometry(2.90, 0.92, 0.04), marbleMat);
    kSplash.position.set(-4.45, 1.40, -4.94);
    this.group.add(kSplash);
    // Upper floating walnut cabinets + warm under-cabinet LED strip
    const kUpper = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.78, 0.44), walnutMat);
    kUpper.position.set(-4.45, 2.38, -4.74);
    kUpper.castShadow = true;
    this.group.add(kUpper);
    const kLed = new THREE.Mesh(new THREE.BoxGeometry(2.70, 0.025, 0.06), ledStripMat);
    kLed.position.set(-4.45, 1.98, -4.64);
    this.group.add(kLed);
    // Stainless sink & arched brass faucet + espresso machine
    const sink = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.03, 0.46), matteBlackMat);
    sink.position.set(-4.85, 0.95, -4.55);
    this.group.add(sink);
    const faucetStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.34, 8), brassMat);
    faucetStem.position.set(-4.85, 1.12, -4.76);
    this.group.add(faucetStem);
    const espresso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.30), matteBlackMat);
    espresso.position.set(-3.55, 1.13, -4.62);
    this.group.add(espresso);
    this.addBoxCollider(-4.45, -4.55, 2.96, 0.86);

    // Sculpted Round Walnut Dining Table + 3 Curved Designer Chairs
    const dtX = -3.65;
    const dtZ = -2.45;
    const dTop = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.07, 24), lightOakMat);
    dTop.position.set(dtX, 0.78, dtZ);
    dTop.castShadow = true;
    dTop.receiveShadow = true;
    this.group.add(dTop);
    const dPed = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 0.75, 14), walnutMat);
    dPed.position.set(dtX, 0.375, dtZ);
    this.group.add(dPed);
    // Porcelain plates on table
    for (const [px, pz] of [[-0.42, 0], [0.42, 0], [0, 0.42]]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.02, 14), whiteCeramicMat);
      plate.position.set(dtX + px, 0.825, dtZ + pz);
      this.group.add(plate);
    }
    for (const ang of [0, Math.PI * 0.65, Math.PI * 1.35]) {
      const cg = new THREE.Group();
      cg.position.set(dtX + Math.cos(ang) * 1.02, 0, dtZ + Math.sin(ang) * 1.02);
      cg.rotation.y = -ang - Math.PI * 0.5;
      const cSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12), boucleCreamMat);
      cSeat.position.y = 0.46;
      const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.07), lightOakMat);
      cBack.position.set(0, 0.74, -0.20);
      cg.add(cSeat, cBack);
      for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.46, 6), walnutMat);
        leg.position.set(lx, 0.23, lz);
        cg.add(leg);
      }
      this.group.add(cg);
    }
    this.addBoxCollider(dtX, dtZ, 2.05, 2.05);

    // =========================================================================
    // 6. DESIGNER READING NOOK, ARCO BRASS FLOOR LAMP & BOTANICAL PLANTS
    // =========================================================================
    const chairGroup = new THREE.Group();
    chairGroup.position.set(4.15, 0, 1.75);
    chairGroup.rotation.y = -0.68;

    const acSeat = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.86), cognacLeatherMat);
    acSeat.position.y = 0.36;
    acSeat.castShadow = true;
    const acBack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.64, 0.20), cognacLeatherMat);
    acBack.position.set(0, 0.68, -0.36);
    acBack.rotation.x = -0.16;
    acBack.castShadow = true;
    chairGroup.add(acSeat, acBack);
    for (const side of [-1, 1]) {
      const acArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.82), walnutMat);
      acArm.position.set(side * 0.46, 0.46, -0.02);
      chairGroup.add(acArm);
    }
    this.group.add(chairGroup);
    this.addBoxCollider(4.15, 1.75, 1.15, 1.15);

    // Arched Brass Arco Floor Lamp with Marble Base
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.14, 14), marbleMat);
    lampBase.position.set(4.95, 0.07, 0.55);
    this.group.add(lampBase);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.95, 8), brassMat);
    lampStem.position.set(4.95, 1.05, 0.55);
    this.group.add(lampStem);
    const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.65, 8), brassMat);
    lampArm.rotation.z = 1.15;
    lampArm.position.set(4.68, 2.08, 0.72);
    this.group.add(lampArm);
    const lampGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), warmGlowMat);
    lampGlobe.position.set(4.42, 1.98, 0.86);
    this.group.add(lampGlobe);
    this.addBoxCollider(4.95, 0.55, 0.48, 0.48);

    // Realistic Sculpted Botanical Potted Plants!
    this.addBotanicalPlant(-5.35, -3.55, 1.05, whiteCeramicMat, leafMat, stemMat);
    this.addBotanicalPlant(1.65, -4.45, 1.25, whiteCeramicMat, leafMat, stemMat);
    this.addBotanicalPlant(5.15, 3.65, 1.12, whiteCeramicMat, leafMat, stemMat);

    // =========================================================================
    // 7. CLEAN LINEN & BRASS EXIT MAT (`z = +4.45, x = 0`)
    // =========================================================================
    const exitMatMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 1.05),
      new THREE.MeshBasicMaterial({ map: createExitMatTexture() })
    );
    exitMatMesh.rotation.x = -Math.PI / 2;
    exitMatMesh.position.set(0, 0.022, 4.45);
    this.group.add(exitMatMesh);

    this.exitRingMat = new THREE.MeshBasicMaterial({
      color: 0xf2c97d,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide
    });
    this.exitRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.12, 32), this.exitRingMat);
    this.exitRingMesh.rotation.x = -Math.PI / 2;
    this.exitRingMesh.position.set(0, 0.026, 4.45);
    this.group.add(this.exitRingMesh);

    // =========================================================================
    // 8. BALANCED LUXURY ARCHITECTURAL LIGHTING (OUTDOOR SUN IS TURNED OFF INDOORS!)
    // =========================================================================
    // Soft daylight sky fill + warm oak floor bounce (rich contrast, zero glare!)
    const hemi = new THREE.HemisphereLight(0xf2f6ff, 0x7c6248, 0.72);
    this.group.add(hemi);
    this.lights.push(hemi);

    // Gentle angled sunlit window key light casting clean architectural shadows
    const sunKey = new THREE.DirectionalLight(0xfff1db, 0.95);
    sunKey.position.set(-7.5, 9.5, 5.5);
    sunKey.castShadow = true;
    sunKey.shadow.mapSize.set(1024, 1024);
    sunKey.shadow.camera.near = 2;
    sunKey.shadow.camera.far = 28;
    const d = 9.5;
    sunKey.shadow.camera.left = -d;
    sunKey.shadow.camera.right = d;
    sunKey.shadow.camera.top = d;
    sunKey.shadow.camera.bottom = -d;
    sunKey.shadow.bias = -0.0005;
    this.group.add(sunKey);
    this.lights.push(sunKey);

    // Subtle warm 3000K architectural accent pools (Living Room, Bedside Lamp, Floor Lamp)
    const livingLight = new THREE.PointLight(0xffdca8, 0.78, 15, 1.5);
    livingLight.position.set(-1.4, 3.6, 0.8);
    this.group.add(livingLight);
    this.lights.push(livingLight);

    const bedLight = new THREE.PointLight(0xffcf8a, 0.62, 10, 1.6);
    bedLight.position.set(2.4, 1.6, -3.6);
    this.group.add(bedLight);
    this.lights.push(bedLight);

    const readLight = new THREE.PointLight(0xffd596, 0.58, 9, 1.6);
    readLight.position.set(4.3, 2.2, 1.1);
    this.group.add(readLight);
    this.lights.push(readLight);

    for (const l of this.lights) {
      l.visible = false;
    }
  }
}
