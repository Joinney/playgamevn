import * as THREE from 'three';

interface InteriorBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function createInteriorOakFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c5925d';
  ctx.fillRect(0, 0, 256, 256);

  const planks = 8;
  const pw = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const shade = ((i * 17) % 15) - 7;
    ctx.fillStyle = `rgb(${194 + shade}, ${142 + shade}, ${92 + shade})`;
    ctx.fillRect(i * pw + 1, 0, pw - 2, 256);
    ctx.fillStyle = 'rgba(85, 50, 22, 0.28)';
    ctx.fillRect(i * pw, 0, 1.5, 256);
    const seamY = ((i * 73 + 38) % 210) + 20;
    ctx.fillRect(i * pw, seamY, pw, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(5, 4);
  return tex;
}

function createExitMatTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9c663b';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#f2d08b';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 108);
  ctx.fillStyle = '#fff5da';
  ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LỐI RA · EXIT', 128, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dedicated standalone 3D Interior Map for the Player's Lakeside Villa ("Ottervplay Villa").
 * Cutaway front & right walls give the isometric camera an unobstructed view of all 4 cozy rooms:
 * Living Room Lounge, Bedroom Nook, Kitchen/Dining Corner, and Fishing Gear Corner!
 */
export class VillaInteriorScene {
  public readonly group = new THREE.Group();
  private readonly colliders: InteriorBoxCollider[] = [];
  private readonly lights: THREE.Light[] = [];
  private exitRingMesh!: THREE.Mesh;
  private exitRingMat!: THREE.MeshBasicMaterial;

  // Room walkable bounds (`12m x 10m` floor centered at origin)
  private readonly halfW = 5.65;
  private readonly halfD = 4.65;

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
    const pulse = 0.55 + 0.35 * Math.sin(elapsed * 3.4);
    this.exitRingMat.opacity = pulse;
    const sc = 1.0 + Math.sin(elapsed * 3.4) * 0.04;
    this.exitRingMesh.scale.set(sc, sc, 1);
  }

  public isAtExitDoor(x: number, z: number): boolean {
    return Math.abs(x) < 1.35 && z > 4.08;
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

  private buildInterior(): void {
    const floorTex = createInteriorOakFloorTexture();
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.62 });
    const wallCreamMat = new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.85 });
    const wallSageMat = new THREE.MeshStandardMaterial({ color: 0xd9e4d5, roughness: 0.86 });
    const trimWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c361e, roughness: 0.72 });
    const teakMat = new THREE.MeshStandardMaterial({ color: 0x7b4c2a, roughness: 0.70 });
    const creamFabricMat = new THREE.MeshStandardMaterial({ color: 0xf5ecdc, roughness: 0.88 });
    const terracottaMat = new THREE.MeshStandardMaterial({ color: 0xd46745, roughness: 0.84 });
    const sageFabricMat = new THREE.MeshStandardMaterial({ color: 0x6c9678, roughness: 0.86 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.45, metalness: 0.55 });
    const warmLampMat = new THREE.MeshBasicMaterial({ color: 0xffe6a6 });
    const windowSkyMat = new THREE.MeshBasicMaterial({ color: 0x9bd7ef });

    // =========================================================================
    // 1. FLOOR, CUTAWAY WALLS, BASEBOARDS & SUNLIT WINDOWS
    // =========================================================================
    const floor = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.30, 10.2), floorMat);
    floor.position.set(0, -0.15, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    const wallH = 3.85;
    // Full Back Wall (`z = -5.0`)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(12.2, wallH, 0.28), wallCreamMat);
    backWall.position.set(0, wallH * 0.5, -5.0);
    backWall.receiveShadow = true;
    this.group.add(backWall);

    // Full Left Wall (`x = -6.0`)
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, wallH, 10.2), wallSageMat);
    leftWall.position.set(-6.0, wallH * 0.5, 0);
    leftWall.receiveShadow = true;
    this.group.add(leftWall);

    // Low Cutaway Curbs on Front (`z = +5.0`) and Right (`x = +6.0`) so isometric camera sees everything!
    const rightCurb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 10.2), trimWoodMat);
    rightCurb.position.set(6.0, 0.19, 0);
    this.group.add(rightCurb);

    for (const side of [-1, 1]) {
      const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.38, 0.24), trimWoodMat);
      frontCurb.position.set(side * 3.8, 0.19, 5.0);
      this.group.add(frontCurb);
    }

    // Timber baseboards along Back & Left walls
    const backBase = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.22, 0.08), trimWoodMat);
    backBase.position.set(0, 0.11, -4.84);
    this.group.add(backBase);
    const leftBase = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 10.0), trimWoodMat);
    leftBase.position.set(-5.84, 0.11, 0);
    this.group.add(leftBase);

    // Sunlit lakeside windows on Back Wall & Left Wall
    for (const wx of [-3.4, 2.8]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.65, 0.14), trimWoodMat);
      frame.position.set(wx, 2.15, -4.86);
      this.group.add(frame);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.42), windowSkyMat);
      pane.position.set(wx, 2.15, -4.78);
      this.group.add(pane);
    }
    const leftWinFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.65, 2.5), trimWoodMat);
    leftWinFrame.position.set(-5.86, 2.15, 0.9);
    this.group.add(leftWinFrame);
    const leftWinPane = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 1.42), windowSkyMat);
    leftWinPane.rotation.y = Math.PI / 2;
    leftWinPane.position.set(-5.78, 2.15, 0.9);
    this.group.add(leftWinPane);

    // =========================================================================
    // 2. LIVING ROOM LOUNGE (CENTER-LEFT) + LARGE OTTERVPLAY FRAMED PORTRAIT
    // =========================================================================
    const rug = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.03, 3.2), terracottaMat);
    rug.position.set(-1.6, 0.015, 0.9);
    rug.receiveShadow = true;
    this.group.add(rug);

    // L-shaped Cream Sectional Sofa
    const sofaMain = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.44, 3.1), creamFabricMat);
    sofaMain.position.set(-4.55, 0.22, 0.9);
    sofaMain.castShadow = true;
    sofaMain.receiveShadow = true;
    this.group.add(sofaMain);
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.88, 3.1), creamFabricMat);
    sofaBack.position.set(-5.0, 0.56, 0.9);
    sofaBack.castShadow = true;
    this.group.add(sofaBack);
    for (const pz of [-0.15, 0.9, 1.95]) {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.36, 0.42), pz === 0.9 ? sageFabricMat : terracottaMat);
      cushion.position.set(-4.74, 0.62, pz);
      cushion.rotation.z = -0.22;
      this.group.add(cushion);
    }
    this.addBoxCollider(-4.62, 0.9, 1.25, 3.2);

    // Teak Coffee Table + Ceramic Teapot & Fruit Bowl
    const coffeeTop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 1.85), teakMat);
    coffeeTop.position.set(-2.55, 0.46, 0.9);
    coffeeTop.castShadow = true;
    coffeeTop.receiveShadow = true;
    this.group.add(coffeeTop);
    for (const [lx, lz] of [[-0.48, -0.78], [0.48, -0.78], [-0.48, 0.78], [0.48, 0.78]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), trimWoodMat);
      leg.position.set(-2.55 + lx, 0.22, 0.9 + lz);
      this.group.add(leg);
    }
    const teapot = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x2b7a6f, roughness: 0.32 })
    );
    teapot.position.set(-2.55, 0.62, 0.65);
    this.group.add(teapot);
    this.addBoxCollider(-2.55, 0.9, 1.20, 1.90);

    // Entertainment Console, TV & Large Framed Ottervplay Art on Back-Center Wall (`z = -4.4`)
    const tvConsole = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.58, 0.62), trimWoodMat);
    tvConsole.position.set(-0.3, 0.29, -4.45);
    tvConsole.castShadow = true;
    this.group.add(tvConsole);
    const tvPanel = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 1.12, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x161d24, roughness: 0.22, metalness: 0.4 })
    );
    tvPanel.position.set(-0.3, 1.38, -4.74);
    this.group.add(tvPanel);
    this.addBoxCollider(-0.3, -4.45, 2.88, 0.70);

    // Big Framed Ottervplay Logo Portrait on the Left Wall above the Sofa!
    const portraitTex = new THREE.TextureLoader().load('/favicon.jpg');
    portraitTex.colorSpace = THREE.SRGBColorSpace;
    const artFrame = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.55, 1.55), teakMat);
    artFrame.position.set(-5.82, 2.15, -2.55);
    this.group.add(artFrame);
    const artImg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.36, 1.36),
      new THREE.MeshBasicMaterial({ map: portraitTex })
    );
    artImg.rotation.y = Math.PI / 2;
    artImg.position.set(-5.76, 2.15, -2.55);
    this.group.add(artImg);

    // =========================================================================
    // 3. COZY BEDROOM NOOK (BACK-RIGHT)
    // =========================================================================
    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.36, 2.55), teakMat);
    bedFrame.position.set(3.85, 0.18, -3.15);
    bedFrame.castShadow = true;
    bedFrame.receiveShadow = true;
    this.group.add(bedFrame);
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.15, 0.16), trimWoodMat);
    headboard.position.set(3.85, 0.65, -4.38);
    this.group.add(headboard);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.24, 2.38), creamFabricMat);
    mattress.position.set(3.85, 0.48, -3.12);
    this.group.add(mattress);
    const duvet = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.18, 1.55), sageFabricMat);
    duvet.position.set(3.85, 0.56, -2.68);
    this.group.add(duvet);
    for (const px of [3.35, 4.35]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.20, 0.44), creamFabricMat);
      pil.position.set(px, 0.66, -3.95);
      this.group.add(pil);
    }
    this.addBoxCollider(3.85, -3.15, 2.45, 2.65);

    // Nightstand + glowing bedside lamp
    const nightstand = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.58, 0.58), trimWoodMat);
    nightstand.position.set(2.15, 0.29, -4.15);
    nightstand.castShadow = true;
    this.group.add(nightstand);
    const bedLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.34, 12), warmLampMat);
    bedLamp.position.set(2.15, 0.78, -4.15);
    this.group.add(bedLamp);
    this.addBoxCollider(2.15, -4.15, 0.72, 0.62);

    // =========================================================================
    // 4. KITCHEN & DINING CORNER (BACK-LEFT)
    // =========================================================================
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.92, 0.72), wallCreamMat);
    counter.position.set(-4.35, 0.46, -4.35);
    counter.castShadow = true;
    this.group.add(counter);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.08, 0.78), teakMat);
    counterTop.position.set(-4.35, 0.95, -4.35);
    this.group.add(counterTop);
    this.addBoxCollider(-4.35, -4.35, 2.50, 0.80);

    // Round wooden dining table
    const dTable = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.08, 16), teakMat);
    dTable.position.set(-3.45, 0.76, -2.55);
    dTable.castShadow = true;
    this.group.add(dTable);
    const dPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 0.74, 10), trimWoodMat);
    dPedestal.position.set(-3.45, 0.37, -2.55);
    this.group.add(dPedestal);
    this.addBoxCollider(-3.45, -2.55, 1.48, 1.48);

    // =========================================================================
    // 5. FISHING GEAR & READING CORNER (FRONT-RIGHT)
    // =========================================================================
    // Cozy reading armchair
    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.88), terracottaMat);
    chairSeat.position.set(4.15, 0.21, 1.65);
    chairSeat.rotation.y = -0.55;
    chairSeat.castShadow = true;
    this.group.add(chairSeat);
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.82, 0.22), terracottaMat);
    chairBack.position.set(4.42, 0.56, 1.38);
    chairBack.rotation.y = -0.55;
    this.group.add(chairBack);
    this.addBoxCollider(4.22, 1.58, 1.05, 1.05);

    // Standing floor lamp
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.75, 8), metalMat);
    lampPole.position.set(4.95, 0.875, 0.45);
    this.group.add(lampPole);
    const floorLampShade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.30, 12, 1, true), warmLampMat);
    floorLampShade.position.set(4.95, 1.78, 0.45);
    this.group.add(floorLampShade);
    this.addBoxCollider(4.95, 0.45, 0.42, 0.42);

    // Potted indoor monstera plant
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.20, 0.42, 10), terracottaMat);
    pot.position.set(1.35, 0.21, -4.35);
    this.group.add(pot);
    const plantLeaves = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.45, 1),
      new THREE.MeshStandardMaterial({ color: 0x3f8c56, roughness: 0.78, flatShading: true })
    );
    plantLeaves.position.set(1.35, 0.78, -4.35);
    this.group.add(plantLeaves);
    this.addBoxCollider(1.35, -4.35, 0.56, 0.56);

    // =========================================================================
    // 6. GLOWING WELCOME / EXIT MAT (`z = +4.35, x = 0`)
    // =========================================================================
    const exitMatMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.05),
      new THREE.MeshBasicMaterial({ map: createExitMatTexture() })
    );
    exitMatMesh.rotation.x = -Math.PI / 2;
    exitMatMesh.position.set(0, 0.02, 4.35);
    this.group.add(exitMatMesh);

    this.exitRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe08a,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide
    });
    this.exitRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 32), this.exitRingMat);
    this.exitRingMesh.rotation.x = -Math.PI / 2;
    this.exitRingMesh.position.set(0, 0.025, 4.35);
    this.group.add(this.exitRingMesh);

    // =========================================================================
    // 7. WARM COZY INTERIOR LIGHTING (ONLY ACTIVE WHEN INDOORS!)
    // =========================================================================
    const hemi = new THREE.HemisphereLight(0xfff5e4, 0x6b533e, 0.95);
    this.group.add(hemi);
    this.lights.push(hemi);

    const livingLight = new THREE.PointLight(0xffd28f, 2.4, 18, 1.3);
    livingLight.position.set(-1.2, 3.6, 0.6);
    livingLight.castShadow = true;
    this.group.add(livingLight);
    this.lights.push(livingLight);

    const bedLight = new THREE.PointLight(0xffc97a, 1.6, 12, 1.5);
    bedLight.position.set(2.4, 2.2, -3.2);
    this.group.add(bedLight);
    this.lights.push(bedLight);

    const kitchenLight = new THREE.PointLight(0xffe1a8, 1.5, 12, 1.5);
    kitchenLight.position.set(-3.8, 3.0, -3.2);
    this.group.add(kitchenLight);
    this.lights.push(kitchenLight);

    for (const l of this.lights) {
      l.visible = false;
    }
  }
}
