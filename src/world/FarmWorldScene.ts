import * as THREE from 'three';
import { TimeOfDay, WeatherMode } from '../types';

interface FarmBoxCollider {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
}

interface FarmCircleCollider {
  x: number;
  z: number;
  r: number;
}

interface FarmAnimal {
  group: THREE.Group;
  kind: 'cow' | 'pig' | 'chicken' | 'sheep';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  targetX: number;
  targetZ: number;
  speed: number;
  pauseTimer: number;
  phase: number;
  head?: THREE.Object3D;
  tail?: THREE.Object3D;
  legs: THREE.Object3D[];
}

function createFarmPathTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8a376';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 160; i++) {
    const x = (i * 53) % 236 + 10;
    const y = (i * 89) % 246 + 5;
    ctx.fillStyle = i % 3 === 0 ? '#b68c5e' : i % 3 === 1 ? '#d7b68d' : '#a77e52';
    ctx.beginPath();
    ctx.ellipse(x, y, 9 + (i % 6), 6 + (i % 4), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFarmGrassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6fb056';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = (i * 67) % 256;
    const y = (i * 113) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(134, 206, 98, 0.35)' : 'rgba(72, 130, 52, 0.25)';
    ctx.fillRect(x, y, 5, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignboardTexture(title: string, subtitle: string, bgHex: string, borderHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 116, 18);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = borderHex;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 38px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 48);

  ctx.fillStyle = '#fde68a';
  ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dedicated 3D Countryside Farm World (`/nongtrai`):
 * Spacious sunlit meadow with Red Barn, animated spinning Windmill, Farm Market Stall,
 * 18 lush organic crop plots (pumpkins, wheat, cabbages, sunflowers), orchard trees,
 * pond & exit archway leading smoothly back to the Lake (`/`).
 */
export class FarmWorldScene {
  public readonly group = new THREE.Group();
  private readonly boxColliders: FarmBoxCollider[] = [];
  private readonly circleColliders: FarmCircleCollider[] = [];
  private readonly animals: FarmAnimal[] = [];
  private windmillHub!: THREE.Group;
  private exitPortalRing!: THREE.Mesh;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private readonly skyColor = new THREE.Color(0xbce6ff);

  private readonly exitGateZ = 24.5;
  private readonly halfExtent = 34.0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'FarmWorldScene';
    this.group.visible = false;
    scene.add(this.group);

    this.buildLighting();
    this.buildRainSystem();
    this.buildGroundAndRoads();
    this.buildExitGate();
    this.buildBarnAndSilo();
    this.buildWindmill();
    this.buildMarketStallAndWell();
    this.buildCropFields();
    this.buildLivestockPens();
    this.buildOrchardAndFences();
  }

  public setActive(active: boolean): void {
    this.group.visible = active;
  }

  public update(
    dt: number,
    elapsed: number,
    tod: TimeOfDay,
    weather: WeatherMode,
    focusPos: THREE.Vector3,
    scene: THREE.Scene
  ): void {
    if (!this.group.visible) return;
    if (this.windmillHub) {
      this.windmillHub.rotation.z -= dt * (weather === 'rain' ? 1.15 : 0.65);
    }
    if (this.exitPortalRing) {
      const pulse = 1 + Math.sin(elapsed * 3.4) * 0.06;
      this.exitPortalRing.scale.set(pulse, pulse, 1);
    }
    this.updateAnimals(dt, elapsed);
    this.updateAtmosphere(dt, tod, weather, focusPos, scene);
  }

  private buildRainSystem(): void {
    const count = 420;
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 44;
      const y = Math.random() * 20;
      const z = (Math.random() - 0.5) * 44;
      const idx = i * 6;
      pos[idx] = x;
      pos[idx + 1] = y;
      pos[idx + 2] = z;
      pos[idx + 3] = x - 0.16;
      pos[idx + 4] = y - 0.95;
      pos[idx + 5] = z;
    }
    this.rainPositions = pos;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);
  }

  private updateAtmosphere(
    dt: number,
    tod: TimeOfDay,
    weather: WeatherMode,
    focusPos: THREE.Vector3,
    scene: THREE.Scene
  ): void {
    const isRain = weather === 'rain';
    const skyHex =
      tod === 'starlight'
        ? isRain ? 0x0d1524 : 0x132038
        : tod === 'golden'
          ? isRain ? 0x807570 : 0xf0aa72
          : tod === 'dawn'
            ? isRain ? 0x828496 : 0xdcb9cc
            : isRain ? 0x7d92a6 : 0xbce6ff;

    this.skyColor.lerp(new THREE.Color(skyHex), Math.min(1, dt * 4.5));
    (scene.background as THREE.Color).copy(this.skyColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(this.skyColor);
      fog.density = isRain ? 0.0085 : 0.0042;
    }

    if (this.hemiLight && this.sunLight) {
      const sunInt =
        tod === 'starlight'
          ? isRain ? 0.35 : 0.55
          : tod === 'golden'
            ? isRain ? 0.85 : 1.55
            : tod === 'dawn'
              ? isRain ? 0.80 : 1.28
              : isRain ? 0.92 : 1.65;
      const sunCol =
        tod === 'starlight' ? 0x88b0e8 : tod === 'golden' ? 0xffb86c : tod === 'dawn' ? 0xffd5b5 : 0xfff4d8;
      this.sunLight.intensity += (sunInt - this.sunLight.intensity) * Math.min(1, dt * 4.5);
      this.sunLight.color.lerp(new THREE.Color(sunCol), Math.min(1, dt * 4.5));
      this.hemiLight.intensity += ((tod === 'starlight' ? 0.45 : isRain ? 0.72 : 1.05) - this.hemiLight.intensity) * Math.min(1, dt * 4.5);
    }

    if (this.rainLines) {
      this.rainLines.visible = isRain;
      if (isRain) {
        this.rainLines.position.set(focusPos.x, 0, focusPos.z);
        const pos = this.rainPositions;
        const drop = dt * 24.0;
        for (let i = 0; i < pos.length; i += 6) {
          pos[i + 1] -= drop;
          pos[i + 4] -= drop;
          if (pos[i + 1] < 0) {
            const ny = 18 + Math.random() * 4;
            pos[i + 1] = ny;
            pos[i + 4] = ny - 0.95;
          }
        }
        (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    }
  }

  public isAtExitGate(x: number, z: number): boolean {
    return Math.abs(x) < 2.25 && Math.abs(z - this.exitGateZ) < 1.35;
  }

  public getEntrySpawn(): { x: number; y: number; z: number; yaw: number } {
    return { x: 0, y: 0, z: 20.6, yaw: Math.PI }; // Facing North (-Z) into the Farm!
  }

  public resolveMovement(
    x: number,
    z: number,
    radius = 0.42
  ): { x: number; z: number; height: number; surface: 'grass' | 'sand' | 'wood' } {
    let rx = THREE.MathUtils.clamp(x, -this.halfExtent, this.halfExtent);
    let rz = THREE.MathUtils.clamp(z, -this.halfExtent, this.exitGateZ + 1.2);

    for (let iter = 0; iter < 2; iter++) {
      for (const b of this.boxColliders) {
        const dx = rx - b.cx;
        const dz = rz - b.cz;
        const ox = b.hx + radius - Math.abs(dx);
        const oz = b.hz + radius - Math.abs(dz);
        if (ox > 0 && oz > 0) {
          if (ox < oz) rx += dx >= 0 ? ox : -ox;
          else rz += dz >= 0 ? oz : -oz;
        }
      }
      for (const c of this.circleColliders) {
        const dx = rx - c.x;
        const dz = rz - c.z;
        const d = Math.hypot(dx, dz);
        const minD = c.r + radius;
        if (d < minD) {
          const nx = d > 0.0001 ? dx / d : 1;
          const nz = d > 0.0001 ? dz / d : 0;
          rx = c.x + nx * minD;
          rz = c.z + nz * minD;
        }
      }
    }

    const onRoad = Math.abs(rx) <= 2.3 || (Math.abs(rz - 2.0) <= 2.1 && Math.abs(rx) <= 28.0);
    return { x: rx, z: rz, height: 0, surface: onRoad ? 'sand' : 'grass' };
  }

  private buildLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x5c8b42, 1.05);
    this.group.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d8, 1.65);
    this.sunLight.position.set(28, 42, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.camera.left = -42;
    this.sunLight.shadow.camera.right = 42;
    this.sunLight.shadow.camera.top = 42;
    this.sunLight.shadow.camera.bottom = -42;
    this.sunLight.shadow.bias = -0.0008;
    this.group.add(this.sunLight);
  }

  private buildGroundAndRoads(): void {
    const grassMat = new THREE.MeshStandardMaterial({ map: createFarmGrassTexture(), roughness: 0.92 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Main N-S Farm Boulevard & E-W Crossroads
    const pathTex = createFarmPathTexture();
    pathTex.repeat.set(1, 14);
    const nsPathMat = new THREE.MeshStandardMaterial({ map: pathTex, roughness: 0.9 });
    const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 56), nsPathMat);
    nsRoad.position.set(0, -0.02, -1.5);
    nsRoad.receiveShadow = true;
    this.group.add(nsRoad);

    const ewPathTex = createFarmPathTexture();
    ewPathTex.repeat.set(1, 14);
    const ewPathMat = new THREE.MeshStandardMaterial({ map: ewPathTex, roughness: 0.9 });
    const ewRoad = new THREE.Mesh(new THREE.BoxGeometry(56, 0.075, 4.0), ewPathMat);
    ewRoad.position.set(0, -0.022, 2.0);
    ewRoad.receiveShadow = true;
    this.group.add(ewRoad);

    // Central round stone plaza
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 4.8, 0.09, 24),
      new THREE.MeshStandardMaterial({ color: 0xd8cfc2, roughness: 0.85 })
    );
    plaza.position.set(0, -0.015, 2.0);
    plaza.receiveShadow = true;
    this.group.add(plaza);
  }

  private buildExitGate(): void {
    const woodPostMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2d, roughness: 0.82 });
    const gateZ = this.exitGateZ;

    for (const px of [-2.6, 2.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.4, 8), woodPostMat);
      post.position.set(px, 2.2, gateZ);
      post.castShadow = true;
      this.group.add(post);
      this.circleColliders.push({ x: px, z: gateZ, r: 0.42 });
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.38, 0.42), woodPostMat);
    beam.position.set(0, 4.3, gateZ);
    beam.castShadow = true;
    this.group.add(beam);

    const signTex = createSignboardTexture('🎣 QUAY LẠI HỒ CÂU', 'SANCTUARY COVE LAKE', '#0f4c5c', '#fde047');
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signInner = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), signMat);
    signInner.position.set(0, 4.3, gateZ - 0.24);
    signInner.rotation.y = Math.PI;
    const signOuter = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), signMat);
    signOuter.position.set(0, 4.3, gateZ + 0.24);
    this.group.add(signInner, signOuter);

    this.exitPortalRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.25, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.exitPortalRing.rotation.x = -Math.PI / 2;
    this.exitPortalRing.position.set(0, 0.05, gateZ);
    this.group.add(this.exitPortalRing);
  }

  private buildBarnAndSilo(): void {
    const barnRedMat = new THREE.MeshStandardMaterial({ color: 0xb8382c, roughness: 0.68 });
    const whiteTrimMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f2, roughness: 0.6 });
    const roofDarkMat = new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.72 });
    const hayMat = new THREE.MeshStandardMaterial({ color: 0xdcb45a, roughness: 0.88 });
    const winMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });

    // Grand Red Farm Barn at (-14, -14)
    const barn = new THREE.Group();
    barn.position.set(-14.5, 0, -14.0);
    barn.rotation.y = 0.25;
    const body = new THREE.Mesh(new THREE.BoxGeometry(9.2, 5.2, 7.6), barnRedMat);
    body.position.y = 2.6;
    body.castShadow = true;
    body.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 3.4, 4), roofDarkMat);
    roof.rotation.y = Math.PI * 0.25;
    roof.position.y = 6.9;
    roof.castShadow = true;
    barn.add(body, roof);

    // Iconic white X-framed barn doors
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.4, 0.16), whiteTrimMat);
    doorFrame.position.set(0, 1.7, 3.82);
    const doorInner = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.05, 0.18), barnRedMat);
    doorInner.position.set(0, 1.68, 3.83);
    const x1 = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.16, 0.20), whiteTrimMat);
    x1.position.set(0, 1.7, 3.84);
    x1.rotation.z = 0.8;
    const x2 = x1.clone();
    x2.rotation.z = -0.8;
    const loftWin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 0.16), winMat);
    loftWin.position.set(0, 4.1, 3.82);
    barn.add(doorFrame, doorInner, x1, x2, loftWin);
    this.group.add(barn);
    this.boxColliders.push({ cx: -14.5, cz: -14.0, hx: 5.0, hz: 4.2 });

    // Tall Grain Silo next to Barn
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 8.8, 16), whiteTrimMat);
    silo.position.set(-21.2, 4.4, -15.5);
    silo.castShadow = true;
    const siloDome = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), barnRedMat);
    siloDome.position.set(-21.2, 8.8, -15.5);
    this.group.add(silo, siloDome);
    this.circleColliders.push({ x: -21.2, z: -15.5, r: 2.35 });

    // Golden Hay Bales beside Barn
    for (const [hx, hz, hy] of [
      [-8.5, -10.2, 0.55],
      [-6.8, -10.2, 0.55],
      [-7.65, -10.2, 1.52]
    ]) {
      const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.35, 12), hayMat);
      bale.rotation.x = Math.PI / 2;
      bale.position.set(hx, hy, hz);
      bale.castShadow = true;
      this.group.add(bale);
    }
  }

  private buildWindmill(): void {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: 0.62 });
    const redCapMat = new THREE.MeshStandardMaterial({ color: 0xb8382c, roughness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2d, roughness: 0.82 });
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xe6ca85, roughness: 0.84 });

    const mill = new THREE.Group();
    mill.position.set(14.5, 0, -14.5);
    mill.rotation.y = -0.35;

    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.6, 9.2, 10), whiteMat);
    tower.position.y = 4.6;
    tower.castShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.2, 10), redCapMat);
    cap.position.y = 10.3;
    cap.castShadow = true;
    mill.add(tower, cap);

    this.windmillHub = new THREE.Group();
    this.windmillHub.position.set(0, 8.2, 1.65);
    const hubCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 10), woodMat);
    hubCyl.rotation.x = Math.PI / 2;
    this.windmillHub.add(hubCyl);

    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i / 4) * Math.PI * 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.8, 0.12), woodMat);
      spar.position.y = 2.4;
      const sail = new THREE.Mesh(new THREE.BoxGeometry(1.05, 3.6, 0.05), sailMat);
      sail.position.set(0.45, 2.7, 0.04);
      arm.add(spar, sail);
      this.windmillHub.add(arm);
    }
    mill.add(this.windmillHub);
    this.group.add(mill);
    this.circleColliders.push({ x: 14.5, z: -14.5, r: 2.75 });
  }

  private buildMarketStallAndWell(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.8 });
    const awningMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
    const waterMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    // Farm Market Stall (`Chợ Nông Sản`) at (8.5, 8.2)
    const stall = new THREE.Group();
    stall.position.set(9.0, 0, 8.2);
    stall.rotation.y = -Math.PI * 0.5;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.05, 1.4), woodMat);
    counter.position.y = 0.52;
    counter.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 2.1), awningMat);
    roof.position.set(0, 2.85, 0.1);
    roof.rotation.x = 0.18;
    roof.castShadow = true;
    stall.add(counter, roof);
    for (const px of [-1.95, 1.95]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.85, 0.16), woodMat);
      p.position.set(px, 1.42, -0.55);
      stall.add(p);
    }
    const stallSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.85),
      new THREE.MeshBasicMaterial({
        map: createSignboardTexture('🥕 CHỢ NÔNG SẢN', 'FRESH FARM MARKET', '#9a3412', '#fde047')
      })
    );
    stallSign.position.set(0, 3.25, 0.95);
    stall.add(stallSign);
    this.group.add(stall);
    this.boxColliders.push({ cx: 9.0, cz: 8.2, hx: 1.0, hz: 2.2 });

    // Stone Wishing Well right at the central plaza edge (`(-6.2, 2.0)`)
    const well = new THREE.Group();
    well.position.set(-6.5, 0, -2.5);
    const wellRing = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.95, 12), stoneMat);
    wellRing.position.y = 0.48;
    wellRing.castShadow = true;
    const wellWater = new THREE.Mesh(new THREE.CircleGeometry(0.85, 12), waterMat);
    wellWater.rotation.x = -Math.PI / 2;
    wellWater.position.y = 0.82;
    const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.95, 4), awningMat);
    wellRoof.rotation.y = Math.PI * 0.25;
    wellRoof.position.y = 2.65;
    for (const wx of [-0.9, 0.9]) {
      const wp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.1, 0.12), woodMat);
      wp.position.set(wx, 1.35, 0);
      well.add(wp);
    }
    well.add(wellRing, wellWater, wellRoof);
    this.group.add(well);
    this.circleColliders.push({ x: -6.5, z: -2.5, r: 1.2 });
  }

  private buildCropFields(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2d, roughness: 0.85 });
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x5d402a, roughness: 0.95 });
    const pumpkinMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 });
    const cabbageMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.72 });
    const wheatMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.78 });
    const berryMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x2f6d31, roughness: 0.8 });

    const kinds: ('pumpkin' | 'cabbage' | 'wheat' | 'berry')[] = ['pumpkin', 'cabbage', 'wheat', 'berry'];
    const coords: [number, number][] = [
      // Southwest fields
      [-8.5, 8.5], [-13.5, 8.5], [-18.5, 8.5],
      [-8.5, 13.5], [-13.5, 13.5], [-18.5, 13.5],
      [-8.5, 18.5], [-13.5, 18.5], [-18.5, 18.5],
      // East / Northeast fields
      [8.5, -5.5], [13.5, -5.5], [18.5, -5.5],
      [8.5, 14.5], [13.5, 14.5], [18.5, 14.5],
      [8.5, 19.5], [13.5, 19.5], [18.5, 19.5]
    ];

    coords.forEach(([cx, cz], idx) => {
      const kind = kinds[idx % kinds.length];
      const bed = new THREE.Group();
      bed.position.set(cx, 0, cz);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.34, 3.0), woodMat);
      frame.position.y = 0.17;
      frame.receiveShadow = true;
      const soil = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.36, 2.65), soilMat);
      soil.position.y = 0.18;
      bed.add(frame, soil);

      for (let gx = -1; gx <= 1; gx++) {
        for (let gz = -1; gz <= 1; gz += 2) {
          const px = gx * 1.0;
          const pz = gz * 0.65;
          if (kind === 'pumpkin') {
            const pk = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), pumpkinMat);
            pk.scale.set(1.15, 0.78, 1.15);
            pk.position.set(px, 0.52, pz);
            pk.castShadow = true;
            const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.15, 6), stemMat);
            st.position.set(px, 0.76, pz);
            bed.add(pk, st);
          } else if (kind === 'cabbage') {
            const cb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.30, 0), cabbageMat);
            cb.position.set(px, 0.50, pz);
            cb.castShadow = true;
            bed.add(cb);
          } else if (kind === 'wheat') {
            const wt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.95, 7), wheatMat);
            wt.position.set(px, 0.80, pz);
            wt.castShadow = true;
            bed.add(wt);
          } else {
            const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), stemMat);
            bush.position.set(px, 0.48, pz);
            const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), berryMat);
            b1.position.set(px + 0.14, 0.56, pz + 0.12);
            const b2 = b1.clone();
            b2.position.set(px - 0.12, 0.62, pz - 0.08);
            bed.add(bush, b1, b2);
          }
        }
      }
      this.group.add(bed);
    });
  }

  private updateAnimals(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.05);
    for (const a of this.animals) {
      if (a.pauseTimer > 0) {
        a.pauseTimer -= safeDt;
        // Gentle idle grazing / pecking animation
        if (a.head) {
          if (a.kind === 'chicken') {
            a.head.rotation.x = 0.25 + Math.max(0, Math.sin(elapsed * 7.5 + a.phase)) * 0.48;
          } else {
            a.head.rotation.x = 0.28 + Math.sin(elapsed * 2.1 + a.phase) * 0.14;
          }
        }
        if (a.tail) {
          a.tail.rotation.z = Math.sin(elapsed * 4.2 + a.phase) * 0.25;
        }
        for (const leg of a.legs) {
          leg.rotation.x *= 0.85;
        }
        a.group.position.y = 0;
        if (a.pauseTimer <= 0) {
          a.targetX = a.minX + Math.random() * (a.maxX - a.minX);
          a.targetZ = a.minZ + Math.random() * (a.maxZ - a.minZ);
        }
        continue;
      }

      const dx = a.targetX - a.group.position.x;
      const dz = a.targetZ - a.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.22) {
        a.pauseTimer = 1.6 + Math.random() * 2.8;
        continue;
      }

      const desiredYaw = Math.atan2(dx, dz);
      let diff = desiredYaw - a.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.group.rotation.y += diff * Math.min(1, safeDt * 5.2);

      const step = Math.min(dist, a.speed * safeDt);
      a.group.position.x += (dx / dist) * step;
      a.group.position.z += (dz / dist) * step;

      const strideFreq = a.kind === 'chicken' ? 13.0 : a.kind === 'pig' ? 9.5 : 6.8;
      const swing = Math.sin(elapsed * strideFreq + a.phase);
      if (a.legs.length >= 4) {
        a.legs[0].rotation.x = swing * 0.42;
        a.legs[1].rotation.x = -swing * 0.42;
        a.legs[2].rotation.x = -swing * 0.42;
        a.legs[3].rotation.x = swing * 0.42;
      } else if (a.legs.length === 2) {
        a.legs[0].rotation.x = swing * 0.55;
        a.legs[1].rotation.x = -swing * 0.55;
      }
      if (a.head) {
        a.head.rotation.x = Math.sin(elapsed * strideFreq * 0.5 + a.phase) * 0.08;
      }
      if (a.tail) {
        a.tail.rotation.z = Math.sin(elapsed * 5.5 + a.phase) * 0.32;
      }
      a.group.position.y = a.kind === 'chicken' || a.kind === 'sheep' ? Math.abs(swing) * 0.05 : Math.abs(swing) * 0.025;
    }
  }

  private buildLivestockPens(): void {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2d, roughness: 0.85 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x9b6b3e, roughness: 0.82 });
    const roofRedMat = new THREE.MeshStandardMaterial({ color: 0xb8382c, roughness: 0.68 });
    const roofWoodMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.78 });
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xdcb45a, roughness: 0.92 });
    const troughWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.86 });
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25 });
    const mudMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.96 });
    const dirtPadMat = new THREE.MeshStandardMaterial({ color: 0xb59163, roughness: 0.95 });

    const buildPenShell = (opts: {
      cx: number;
      cz: number;
      w: number;
      d: number;
      gateSide: 'south' | 'north' | 'west';
      title: string;
      subtitle: string;
      signBg: string;
      signBorder: string;
      groundMat: THREE.Material;
    }) => {
      const { cx, cz, w, d, gateSide, title, subtitle, signBg, signBorder, groundMat } = opts;
      const hx = w * 0.5;
      const hz = d * 0.5;
      const gateHalf = 1.35;

      // Ground bedding pad inside the pen
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w - 0.25, 0.05, d - 0.25), groundMat);
      pad.position.set(cx, 0.012, cz);
      pad.receiveShadow = true;
      this.group.add(pad);

      const addFenceSegment = (x1: number, z1: number, x2: number, z2: number) => {
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 0.2) return;
        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        const yaw = Math.atan2(dx, dz);

        for (const ry of [0.42, 0.88]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, len), railMat);
          rail.position.set(mx, ry, mz);
          rail.rotation.y = yaw;
          rail.castShadow = true;
          this.group.add(rail);
        }

        const posts = Math.max(2, Math.round(len / 2.2) + 1);
        for (let i = 0; i < posts; i++) {
          const t = i / (posts - 1);
          const px = x1 + dx * t;
          const pz = z1 + dz * t;
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.18, 0.18), postMat);
          post.position.set(px, 0.59, pz);
          post.castShadow = true;
          this.group.add(post);
        }

        // Collider along fence segment
        if (Math.abs(dx) >= Math.abs(dz)) {
          this.boxColliders.push({ cx: mx, cz: mz, hx: len * 0.5 + 0.08, hz: 0.18 });
        } else {
          this.boxColliders.push({ cx: mx, cz: mz, hx: 0.18, hz: len * 0.5 + 0.08 });
        }
      };

      // North wall (z = cz - hz)
      if (gateSide === 'north') {
        addFenceSegment(cx - hx, cz - hz, cx - gateHalf, cz - hz);
        addFenceSegment(cx + gateHalf, cz - hz, cx + hx, cz - hz);
      } else {
        addFenceSegment(cx - hx, cz - hz, cx + hx, cz - hz);
      }

      // South wall (z = cz + hz)
      if (gateSide === 'south') {
        addFenceSegment(cx - hx, cz + hz, cx - gateHalf, cz + hz);
        addFenceSegment(cx + gateHalf, cz + hz, cx + hx, cz + hz);
      } else {
        addFenceSegment(cx - hx, cz + hz, cx + hx, cz + hz);
      }

      // West wall (x = cx - hx)
      if (gateSide === 'west') {
        addFenceSegment(cx - hx, cz - hz, cx - hx, cz - gateHalf);
        addFenceSegment(cx - hx, cz + gateHalf, cx - hx, cz + hz);
      } else {
        addFenceSegment(cx - hx, cz - hz, cx - hx, cz + hz);
      }

      // East wall (x = cx + hx)
      addFenceSegment(cx + hx, cz - hz, cx + hx, cz + hz);

      // Overhead wooden gate arch + signboard
      const arch = new THREE.Group();
      if (gateSide === 'south') {
        arch.position.set(cx, 0, cz + hz);
      } else if (gateSide === 'north') {
        arch.position.set(cx, 0, cz - hz);
        arch.rotation.y = Math.PI;
      } else {
        arch.position.set(cx - hx, 0, cz);
        arch.rotation.y = -Math.PI * 0.5;
      }
      for (const gx of [-gateHalf, gateHalf]) {
        const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 2.85, 8), postMat);
        gp.position.set(gx, 1.42, 0);
        gp.castShadow = true;
        arch.add(gp);
      }
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(gateHalf * 2 + 0.65, 0.22, 0.24), postMat);
      topBeam.position.set(0, 2.82, 0);
      topBeam.castShadow = true;
      arch.add(topBeam);

      const signTex = createSignboardTexture(title, subtitle, signBg, signBorder);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      const signFront = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 0.72), signMat);
      signFront.position.set(0, 2.95, 0.14);
      const signBack = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 0.72), signMat);
      signBack.position.set(0, 2.95, -0.14);
      signBack.rotation.y = Math.PI;
      arch.add(signFront, signBack);
      this.group.add(arch);
    };

    const addTrough = (x: number, z: number, rotY: number, isWater: boolean) => {
      const tg = new THREE.Group();
      tg.position.set(x, 0, z);
      tg.rotation.y = rotY;
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.45, 0.68), troughWoodMat);
      box.position.y = 0.225;
      box.castShadow = true;
      const fill = new THREE.Mesh(
        new THREE.BoxGeometry(1.55, 0.14, 0.5),
        isWater ? waterMat : strawMat
      );
      fill.position.y = 0.41;
      tg.add(box, fill);
      this.group.add(tg);
    };

    const addShelter = (x: number, z: number, w: number, d: number, h: number, roofMat: THREE.Material) => {
      const sh = new THREE.Group();
      sh.position.set(x, 0, z);
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), postMat);
      backWall.position.set(0, h * 0.5, -d * 0.5 + 0.08);
      backWall.castShadow = true;
      sh.add(backWall);

      for (const sx of [-w * 0.5 + 0.12, w * 0.5 - 0.12]) {
        for (const sz of [-d * 0.5 + 0.12, d * 0.5 - 0.12]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.18), postMat);
          p.position.set(sx, h * 0.5, sz);
          p.castShadow = true;
          sh.add(p);
        }
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.16, d + 0.55), roofMat);
      roof.position.set(0, h + 0.12, 0.05);
      roof.rotation.x = 0.14;
      roof.castShadow = true;
      sh.add(roof);

      const bedding = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.08, d - 0.3), strawMat);
      bedding.position.set(0, 0.05, 0);
      sh.add(bedding);
      this.group.add(sh);
      this.boxColliders.push({ cx: x, cz: z - d * 0.5 + 0.12, hx: w * 0.5, hz: 0.24 });
    };

    // ---------------------------------------------------------
    // 1. 🐄 CHUỒNG BÒ SỮA (Cow Pen) — West-North Pasture (-24, -5)
    // ---------------------------------------------------------
    buildPenShell({
      cx: -24.0,
      cz: -5.0,
      w: 10.0,
      d: 9.0,
      gateSide: 'south',
      title: '🐄 CHUỒNG BÒ SỮA',
      subtitle: 'DAIRY COW PASTURE',
      signBg: '#1e3a5f',
      signBorder: '#fde047',
      groundMat: dirtPadMat
    });
    addShelter(-24.0, -7.8, 5.2, 2.4, 2.25, roofRedMat);
    addTrough(-20.4, -7.4, Math.PI * 0.5, false);
    addTrough(-27.6, -7.4, Math.PI * 0.5, true);
    for (const [ax, az] of [[-25.8, -3.2], [-22.4, -4.4], [-24.2, -2.0]]) {
      this.spawnCow(ax, az, -27.8, -20.2, -6.0, -1.6);
    }

    // ---------------------------------------------------------
    // 2. 🐔 CHUỒNG GÀ (Chicken Coop) — East-North Pasture (26.5, -5.5)
    // ---------------------------------------------------------
    buildPenShell({
      cx: 26.5,
      cz: -5.5,
      w: 8.4,
      d: 8.4,
      gateSide: 'south',
      title: '🐔 CHUỒNG GÀ',
      subtitle: 'FREE-RANGE CHICKEN COOP',
      signBg: '#9a3412',
      signBorder: '#fde047',
      groundMat: dirtPadMat
    });
    // Raised wooden coop house inside Chicken Coop
    const coopHouse = new THREE.Group();
    coopHouse.position.set(26.5, 0, -8.0);
    const coopBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.55, 2.0), railMat);
    coopBody.position.y = 1.25;
    coopBody.castShadow = true;
    const coopRoof = new THREE.Mesh(new THREE.ConeGeometry(2.35, 1.15, 4), roofRedMat);
    coopRoof.rotation.y = Math.PI * 0.25;
    coopRoof.position.y = 2.58;
    coopRoof.castShadow = true;
    const coopDoor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.08), new THREE.MeshStandardMaterial({ color: 0x3b2414 }));
    coopDoor.position.set(0, 0.88, 1.01);
    const coopRamp = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 1.35), postMat);
    coopRamp.position.set(0, 0.34, 1.52);
    coopRamp.rotation.x = 0.42;
    for (const lx of [-1.4, 1.4]) {
      for (const lz of [-0.8, 0.8]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.55, 0.16), postMat);
        leg.position.set(lx, 0.27, lz);
        coopHouse.add(leg);
      }
    }
    coopHouse.add(coopBody, coopRoof, coopDoor, coopRamp);
    this.group.add(coopHouse);
    this.boxColliders.push({ cx: 26.5, cz: -8.0, hx: 1.75, hz: 1.15 });
    addTrough(29.4, -4.8, Math.PI * 0.5, false);

    for (let i = 0; i < 6; i++) {
      const cx = 23.8 + (i % 3) * 2.5;
      const cz = -5.6 + Math.floor(i / 3) * 2.2;
      this.spawnChicken(cx, cz, 23.2, 29.5, -6.2, -2.2, i === 0);
    }

    // ---------------------------------------------------------
    // 3. 🐷 CHUỒNG HEO (Pig Pen) — East-South Pasture (26.5, 9.5)
    // ---------------------------------------------------------
    buildPenShell({
      cx: 26.5,
      cz: 9.5,
      w: 8.4,
      d: 8.4,
      gateSide: 'north',
      title: '🐷 CHUỒNG HEO',
      subtitle: 'SUNNY PIGGY PEN',
      signBg: '#9d174d',
      signBorder: '#fde047',
      groundMat: dirtPadMat
    });
    // Cozy mud bath patch in Pig Pen
    const mudPatch = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.2, 0.06, 16), mudMat);
    mudPatch.position.set(25.2, 0.03, 9.2);
    mudPatch.receiveShadow = true;
    this.group.add(mudPatch);
    addShelter(26.5, 12.1, 4.4, 2.1, 1.85, roofWoodMat);
    addTrough(29.4, 8.8, Math.PI * 0.5, false);
    addTrough(23.6, 8.8, Math.PI * 0.5, true);

    for (const [px, pz] of [[24.8, 8.4], [27.6, 8.2], [25.6, 10.2], [28.0, 10.0]]) {
      this.spawnPig(px, pz, 23.4, 29.4, 6.4, 10.6);
    }

    // ---------------------------------------------------------
    // 4. 🐑 CHUỒNG CỪU (Sheep Pen) — North-East Meadow (8.8, -24.5)
    // ---------------------------------------------------------
    buildPenShell({
      cx: 8.8,
      cz: -24.5,
      w: 10.0,
      d: 8.4,
      gateSide: 'west',
      title: '🐑 CHUỒNG CỪU',
      subtitle: 'FLUFFY SHEEP MEADOW',
      signBg: '#166534',
      signBorder: '#fde047',
      groundMat: new THREE.MeshStandardMaterial({ color: 0x7bc25c, roughness: 0.92 })
    });
    addShelter(11.6, -26.8, 3.8, 2.2, 1.95, roofWoodMat);
    addTrough(6.6, -27.4, 0, false);
    addTrough(6.6, -21.6, 0, true);

    for (const [sx, sz] of [[6.4, -24.8], [8.8, -23.4], [10.4, -24.6], [7.6, -25.8]]) {
      this.spawnSheep(sx, sz, 5.0, 12.4, -26.8, -21.6);
    }
  }

  private spawnCow(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.72 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xe5d3b3, roughness: 0.65 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.76, 1.48), whiteMat);
    body.position.set(0, 0.96, 0);
    body.castShadow = true;
    g.add(body);

    // Classic dairy cow black patches
    const spot1 = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.38, 0.52), blackMat);
    spot1.position.set(0, 1.06, -0.22);
    const spot2 = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.34, 0.42), blackMat);
    spot2.position.set(0, 0.88, 0.36);
    g.add(spot1, spot2);

    const head = new THREE.Group();
    head.position.set(0, 1.18, 0.82);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.48, 0.56), whiteMat);
    skull.castShadow = true;
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.22), snoutMat);
    snout.position.set(0, -0.09, 0.32);
    for (const ex of [-0.24, 0.24]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.12), blackMat);
      ear.position.set(ex * 1.4, 0.14, -0.05);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 6), hornMat);
      horn.position.set(ex * 0.82, 0.30, -0.06);
      horn.rotation.z = ex > 0 ? -0.35 : 0.35;
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), blackMat);
      eye.position.set(ex * 0.75, 0.08, 0.28);
      head.add(ear, horn, eye);
    }
    head.add(skull, snout);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.08), blackMat);
    tail.position.set(0, 0.86, -0.78);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.28, 0.50], [0.28, 0.50], [-0.28, -0.50], [0.28, -0.50]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.18), whiteMat);
      leg.position.set(lx, 0.31, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    this.group.add(g);
    this.animals.push({
      group: g,
      kind: 'cow',
      minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z,
      speed: 0.75,
      pauseTimer: Math.random() * 2.5,
      phase: Math.random() * Math.PI * 2,
      head, tail, legs
    });
  }

  private spawnPig(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf4a4b8, roughness: 0.72 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xec7c98, roughness: 0.68 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.52, 0.96), pinkMat);
    body.position.set(0, 0.54, 0);
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.64, 0.56);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.40, 0.42), pinkMat);
    skull.castShadow = true;
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.16), snoutMat);
    snout.position.set(0, -0.05, 0.24);
    for (const ex of [-0.18, 0.18]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.08), snoutMat);
      ear.position.set(ex * 1.15, 0.22, 0.0);
      ear.rotation.z = ex > 0 ? -0.35 : 0.35;
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.04), darkMat);
      eye.position.set(ex * 0.78, 0.06, 0.21);
      head.add(ear, eye);
    }
    head.add(skull, snout);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.028, 6, 10), snoutMat);
    tail.position.set(0, 0.62, -0.52);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.20, 0.30], [0.20, 0.30], [-0.20, -0.30], [0.20, -0.30]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.30, 0.14), pinkMat);
      leg.position.set(lx, 0.15, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    this.group.add(g);
    this.animals.push({
      group: g,
      kind: 'pig',
      minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z,
      speed: 0.95,
      pauseTimer: Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
      head, tail, legs
    });
  }

  private spawnChicken(
    x: number,
    z: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    isRooster: boolean
  ): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: isRooster ? 0xf59e0b : 0xfefce8,
      roughness: 0.78
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: isRooster ? 0xb45309 : 0xe7e5e4,
      roughness: 0.8
    });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.42), bodyMat);
    body.position.set(0, 0.32, 0);
    body.castShadow = true;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.28), wingMat);
    wingL.position.set(-0.18, 0.32, -0.02);
    const wingR = wingL.clone();
    wingR.position.x = 0.18;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), wingMat);
    tail.position.set(0, 0.44, -0.22);
    tail.rotation.x = -0.35;
    g.add(body, wingL, wingR, tail);

    const head = new THREE.Group();
    head.position.set(0, 0.48, 0.20);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.20), bodyMat);
    const comb = new THREE.Mesh(new THREE.BoxGeometry(0.05, isRooster ? 0.14 : 0.08, 0.14), redMat);
    comb.position.set(0, 0.13, 0.01);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 4), beakMat);
    beak.rotation.x = Math.PI * 0.5;
    beak.position.set(0, -0.01, 0.14);
    for (const ex of [-0.10, 0.10]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.03), darkMat);
      eye.position.set(ex, 0.03, 0.05);
      head.add(eye);
    }
    head.add(skull, comb, beak);
    g.add(head);

    const legs: THREE.Object3D[] = [];
    for (const lx of [-0.08, 0.08]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.04), beakMat);
      leg.position.set(lx, 0.09, 0.02);
      g.add(leg);
      legs.push(leg);
    }

    this.group.add(g);
    this.animals.push({
      group: g,
      kind: 'chicken',
      minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z,
      speed: 1.15,
      pauseTimer: Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
      head, tail, legs
    });
  }

  private spawnSheep(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const woolMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92 });
    const faceMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 });

    // Fluffy cloud-like wool body
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 1.06), woolMat);
    core.position.set(0, 0.72, 0);
    core.castShadow = true;
    const puffTop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), woolMat);
    puffTop.scale.set(1.05, 0.82, 1.25);
    puffTop.position.set(0, 0.82, 0);
    g.add(core, puffTop);

    const head = new THREE.Group();
    head.position.set(0, 0.82, 0.64);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.42), faceMat);
    skull.castShadow = true;
    const crownWool = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.28), woolMat);
    crownWool.position.set(0, 0.18, -0.04);
    for (const ex of [-0.22, 0.22]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.10), faceMat);
      ear.position.set(ex, 0.06, -0.04);
      ear.rotation.z = ex > 0 ? -0.3 : 0.3;
      head.add(ear);
    }
    head.add(skull, crownWool);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.20, 0.18), woolMat);
    tail.position.set(0, 0.72, -0.58);
    g.add(tail);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.22, 0.34], [0.22, 0.34], [-0.22, -0.34], [0.22, -0.34]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 0.12), faceMat);
      leg.position.set(lx, 0.22, lz);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    this.group.add(g);
    this.animals.push({
      group: g,
      kind: 'sheep',
      minX, maxX, minZ, maxZ,
      targetX: x, targetZ: z,
      speed: 0.85,
      pauseTimer: Math.random() * 2.5,
      phase: Math.random() * Math.PI * 2,
      head, tail, legs
    });
  }

  private buildOrchardAndFences(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8f3d, roughness: 0.82 });
    const appleMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.84 });

    // Orchard fruit trees framing the outer farm perimeter (clear of livestock pens)
    const treePts: [number, number][] = [
      [-31, -30], [-20, -31], [-8, -31], [19, -31], [31, -30],
      [-32, -16], [-32, 6], [-32, 18], [32.5, -16], [32.5, 2], [32.5, 18],
      [-26, 24], [-12, 24], [12, 24], [26, 24]
    ];
    for (const [tx, tz] of treePts) {
      const tr = new THREE.Group();
      tr.position.set(tx, 0, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 2.2, 8), trunkMat);
      trunk.position.y = 1.1;
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.85, 1), leafMat);
      crown.position.y = 3.1;
      crown.castShadow = true;
      tr.add(trunk, crown);
      for (let a = 0; a < 4; a++) {
        const ang = (a / 4) * Math.PI * 2;
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), appleMat);
        fruit.position.set(Math.cos(ang) * 1.45, 2.8 + (a % 2) * 0.4, Math.sin(ang) * 1.45);
        tr.add(fruit);
      }
      this.group.add(tr);
      this.circleColliders.push({ x: tx, z: tz, r: 0.55 });
    }

    // Perimeter wooden ranch fence around the farm border
    const border = 35.2;
    const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      const rail1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, len), fenceMat);
      rail1.position.set((x1 + x2) * 0.5, 0.45, (z1 + z2) * 0.5);
      rail1.rotation.y = yaw;
      const rail2 = rail1.clone();
      rail2.position.y = 0.92;
      this.group.add(rail1, rail2);
    };
    addFenceSpan(-border, -border, border, -border);
    addFenceSpan(-border, -border, -border, this.exitGateZ);
    addFenceSpan(border, -border, border, this.exitGateZ);
    addFenceSpan(-border, this.exitGateZ, -2.8, this.exitGateZ);
    addFenceSpan(2.8, this.exitGateZ, border, this.exitGateZ);
  }
}
