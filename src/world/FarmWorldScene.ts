import * as THREE from 'three';
import { TimeOfDay, WeatherMode } from '../types';
import { FarmLivestockManager } from './FarmLivestockBuilder';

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
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Rich velvety storybook emerald-meadow base (matches reference videos!)
  ctx.fillStyle = '#5da446';
  ctx.fillRect(0, 0, 512, 512);

  // Soft painterly mottled sunlit & mossy meadow washes
  for (let i = 0; i < 65; i++) {
    const x = (i * 97) % 512;
    const y = (i * 151) % 512;
    const r = 34 + (i % 5) * 16;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    if (i % 2 === 0) {
      grad.addColorStop(0, 'rgba(138, 206, 82, 0.28)');
      grad.addColorStop(1, 'rgba(138, 206, 82, 0.0)');
    } else {
      grad.addColorStop(0, 'rgba(58, 122, 54, 0.24)');
      grad.addColorStop(1, 'rgba(58, 122, 54, 0.0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delicate soft vertical grass-stroke texture
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(166, 224, 96, 0.22)' : 'rgba(46, 98, 44, 0.16)';
    ctx.fillRect(x, y, 2, 7 + (i % 5));
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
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
  private livestock!: FarmLivestockManager;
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
    this.buildCropFields();
    this.livestock = new FarmLivestockManager(this.group, this.boxColliders, this.circleColliders);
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
    this.livestock.update(dt, elapsed, tod, weather === 'rain');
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
    return { x: 0, y: 0, z: 16.5, yaw: Math.PI }; // Facing North (-Z) right down the central animal sanctuary lane!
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
      if (this.livestock) {
        for (const a of this.livestock.getAnimalColliders()) {
          const dx = rx - a.x;
          const dz = rz - a.z;
          const d = Math.hypot(dx, dz);
          const minD = a.r + radius;
          if (d < minD) {
            const nx = d > 0.0001 ? dx / d : 1;
            const nz = d > 0.0001 ? dz / d : 0;
            rx = a.x + nx * minD;
            rz = a.z + nz * minD;
          }
        }
      }
    }

    const onRoad = Math.abs(rx) <= 2.3 && rz >= 11.5;
    return { x: rx, z: rz, height: 0, surface: onRoad ? 'sand' : 'grass' };
  }

  private buildLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xeef8ff, 0x4f8640, 1.12);
    this.group.add(this.hemiLight);

    // Warm sunlit upper-left directional sun casting crisp soft shadows (matches reference videos!)
    this.sunLight = new THREE.DirectionalLight(0xfff1cc, 1.72);
    this.sunLight.position.set(-24, 38, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.camera.left = -38;
    this.sunLight.shadow.camera.right = 38;
    this.sunLight.shadow.camera.top = 38;
    this.sunLight.shadow.camera.bottom = -38;
    this.sunLight.shadow.bias = -0.0005;
    this.group.add(this.sunLight);
  }

  private buildGroundAndRoads(): void {
    const grassMat = new THREE.MeshStandardMaterial({ map: createFarmGrassTexture(), roughness: 0.92 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Cozy entry dirt path from Exit Gate (z=25) leading up to the central animal sanctuary lane (z=13.5)
    const pathTex = createFarmPathTexture();
    pathTex.repeat.set(1, 3);
    const nsPathMat = new THREE.MeshStandardMaterial({ map: pathTex, roughness: 0.9 });
    const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 12.0), nsPathMat);
    nsRoad.position.set(0, -0.02, 19.6);
    nsRoad.receiveShadow = true;
    this.group.add(nsRoad);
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

    // Grand Red Farm Barn tucked cleanly on the far West side (-24.5, -18.0)
    const barn = new THREE.Group();
    barn.position.set(-24.5, 0, -18.0);
    barn.rotation.y = 0.28;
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
    this.boxColliders.push({ cx: -24.5, cz: -18.0, hx: 5.0, hz: 4.2 });

    // Tall Grain Silo next to Barn
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 8.8, 16), whiteTrimMat);
    silo.position.set(-30.2, 4.4, -19.5);
    silo.castShadow = true;
    const siloDome = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), barnRedMat);
    siloDome.position.set(-30.2, 8.8, -19.5);
    this.group.add(silo, siloDome);
    this.circleColliders.push({ x: -30.2, z: -19.5, r: 2.35 });

    // Golden Hay Bales beside Barn
    for (const [hx, hz, hy] of [
      [-18.8, -14.2, 0.55],
      [-17.2, -14.2, 0.55],
      [-18.0, -14.2, 1.52]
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
      // South-West organic crop garden (clear 2.5m walkway south of Cow & Capybara pens)
      [-10.5, 17.6], [-15.5, 17.6], [-20.5, 17.6],
      [-10.5, 21.6], [-15.5, 21.6], [-20.5, 21.6],
      // South-East organic crop garden (clear 2.5m walkway south of Pig & Bunny pens)
      [10.5, 17.6], [15.5, 17.6], [20.5, 17.6],
      [10.5, 21.6], [15.5, 21.6], [20.5, 21.6]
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
