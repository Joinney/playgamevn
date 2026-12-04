import * as THREE from 'three';
import { TimeOfDay, WeatherMode } from '../types';

interface CityBoxCollider {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
}

interface CityCircleCollider {
  x: number;
  z: number;
  r: number;
}

function createCityAsphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#38404a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(10, 0, 6, 256);
  ctx.fillRect(240, 0, 6, 256);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(124, 18, 8, 92);
  ctx.fillRect(124, 146, 8, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCitySidewalkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d4dae0';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(20, 20);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCitySignTexture(title: string, subtitle: string, bgHex: string, borderHex: string): THREE.CanvasTexture {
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
 * Dedicated 3D Seaside Town / City World (`/thanhpho`):
 * Sunlit urban avenue crossroads, Central Fountain Plaza, Fish Market, Tackle Shop,
 * Cafés, colorful Vietnamese shophouses, streetlamps, trees & exit gateway back to the Lake (`/`).
 */
export class CityWorldScene {
  public readonly group = new THREE.Group();
  private readonly boxColliders: CityBoxCollider[] = [];
  private readonly circleColliders: CityCircleCollider[] = [];
  private fountainJet!: THREE.Mesh;
  private exitPortalRing!: THREE.Mesh;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private readonly skyColor = new THREE.Color(0xc5e5ff);

  private readonly exitGateZ = 28.0;
  private readonly halfExtent = 34.0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'CityWorldScene';
    this.group.visible = false;
    scene.add(this.group);

    this.buildLighting();
    this.buildRainSystem();
    this.buildRoadsAndPlaza();
    this.buildExitGate();
    this.buildCentralFountain();
    this.buildCityBuildings();
    this.buildStreetFurniture();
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
    if (this.fountainJet) {
      const s = 0.92 + Math.sin(elapsed * 7.5) * 0.1;
      this.fountainJet.scale.set(1, s, 1);
    }
    if (this.exitPortalRing) {
      const pulse = 1 + Math.sin(elapsed * 3.4) * 0.06;
      this.exitPortalRing.scale.set(pulse, pulse, 1);
    }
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
            : isRain ? 0x7d92a6 : 0xc5e5ff;

    this.skyColor.lerp(new THREE.Color(skyHex), Math.min(1, dt * 4.5));
    (scene.background as THREE.Color).copy(this.skyColor);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(this.skyColor);
      fog.density = isRain ? 0.0085 : 0.0040;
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
        tod === 'starlight' ? 0x88b0e8 : tod === 'golden' ? 0xffb86c : tod === 'dawn' ? 0xffd5b5 : 0xfff6e0;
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
    return Math.abs(x) < 2.8 && Math.abs(z - this.exitGateZ) < 1.5;
  }

  public getEntrySpawn(): { x: number; y: number; z: number; yaw: number } {
    return { x: 0, y: 0, z: 23.6, yaw: Math.PI }; // Facing North (-Z) into City Plaza!
  }

  public resolveMovement(
    x: number,
    z: number,
    radius = 0.42
  ): { x: number; z: number; height: number; surface: 'rock' | 'wood' | 'grass' } {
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

    return { x: rx, z: rz, height: 0, surface: 'rock' };
  }

  private buildLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xe4f3ff, 0x6b7280, 1.05);
    this.group.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6e0, 1.65);
    this.sunLight.position.set(26, 46, 24);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 115;
    this.sunLight.shadow.camera.left = -44;
    this.sunLight.shadow.camera.right = 44;
    this.sunLight.shadow.camera.top = 44;
    this.sunLight.shadow.camera.bottom = -44;
    this.sunLight.shadow.bias = -0.0008;
    this.group.add(this.sunLight);
  }

  private buildRoadsAndPlaza(): void {
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: createCitySidewalkTexture(), roughness: 0.84 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), sidewalkMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Main N-S & E-W Urban Boulevards
    const nsTex = createCityAsphaltTexture();
    nsTex.repeat.set(1, 14);
    const nsRoad = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.08, 66),
      new THREE.MeshStandardMaterial({ map: nsTex, roughness: 0.86 })
    );
    nsRoad.position.set(0, -0.02, -1);
    nsRoad.receiveShadow = true;
    this.group.add(nsRoad);

    const ewTex = createCityAsphaltTexture();
    ewTex.repeat.set(1, 14);
    const ewRoad = new THREE.Mesh(
      new THREE.BoxGeometry(66, 0.075, 7.2),
      new THREE.MeshStandardMaterial({ map: ewTex, roughness: 0.86 })
    );
    ewRoad.position.set(0, -0.022, 0);
    ewRoad.receiveShadow = true;
    this.group.add(ewRoad);

    // Circular Central Plaza around Fountain
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(9.2, 9.5, 0.11, 32),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.82 })
    );
    plaza.position.set(0, -0.02, 0);
    plaza.receiveShadow = true;
    this.group.add(plaza);

    // Crisp white zebra crosswalks on all 4 sides of the plaza
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    for (const zPos of [-11.5, 11.5]) {
      for (let sx = -2.6; sx <= 2.61; sx += 0.85) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 1.8), stripeMat);
        s.position.set(sx, 0.025, zPos);
        this.group.add(s);
      }
    }
    for (const xPos of [-11.5, 11.5]) {
      for (let sz = -2.6; sz <= 2.61; sz += 0.85) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.02, 0.45), stripeMat);
        s.position.set(xPos, 0.025, sz);
        this.group.add(s);
      }
    }
  }

  private buildExitGate(): void {
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.55 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
    const gateZ = this.exitGateZ;

    for (const px of [-4.2, 4.2]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 5.0, 0.62), whiteMat);
      pillar.position.set(px, 2.5, gateZ);
      pillar.castShadow = true;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.6, 0.84), darkMat);
      base.position.set(px, 0.3, gateZ);
      this.group.add(pillar, base);
      this.circleColliders.push({ x: px, z: gateZ, r: 0.55 });
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.52, 0.7), darkMat);
    beam.position.set(0, 4.95, gateZ);
    beam.castShadow = true;
    this.group.add(beam);

    const signTex = createCitySignTexture('🎣 QUAY LẠI HỒ CÂU', 'SANCTUARY COVE LAKE', '#0f4c5c', '#38bdf8');
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signInner = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.5), signMat);
    signInner.position.set(0, 4.95, gateZ - 0.38);
    signInner.rotation.y = Math.PI;
    const signOuter = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.5), signMat);
    signOuter.position.set(0, 4.95, gateZ + 0.38);
    this.group.add(signInner, signOuter);

    this.exitPortalRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.42, 28),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.exitPortalRing.rotation.x = -Math.PI / 2;
    this.exitPortalRing.position.set(0, 0.05, gateZ);
    this.group.add(this.exitPortalRing);
  }

  private buildCentralFountain(): void {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 });
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.88
    });

    const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.85, 24), stoneMat);
    basin.position.y = 0.42;
    basin.castShadow = true;
    const water = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.05, 0.12, 24), waterMat);
    water.position.y = 0.72;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 2.2, 12), stoneMat);
    stem.position.y = 1.5;
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 0.9, 0.35, 16), stoneMat);
    tier.position.y = 2.4;

    this.fountainJet = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 1.4, 12),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.82 })
    );
    this.fountainJet.position.y = 3.2;
    this.group.add(basin, water, stem, tier, this.fountainJet);
    this.circleColliders.push({ x: 0, z: 0, r: 3.75 });
  }

  private buildCityBuildings(): void {
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 });
    const winMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });

    const specs: {
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      wall: number;
      awning: number;
      face: 'E' | 'W' | 'S' | 'N';
      label?: [string, string, string];
    }[] = [
      { x: -13.5, z: 16.5, w: 8.4, d: 7.4, h: 9.2, wall: 0xf5e6c8, awning: 0xd94f3d, face: 'E', label: ['🎣 CỬA HÀNG CÂU CÁ', 'PRO TACKLE SHOP', '#991b1b'] },
      { x: -13.5, z: 7.8, w: 8.0, d: 6.8, h: 7.6, wall: 0xd6e6f2, awning: 0x2563eb, face: 'E', label: ['☕ TIỆM CÀ PHÊ', 'CITY COFFEE', '#1e3a8a'] },
      { x: 13.5, z: 16.5, w: 8.4, d: 7.4, h: 8.6, wall: 0xf7d8c4, awning: 0x16a34a, face: 'W', label: ['🐟 CHỢ CÁ THÀNH PHỐ', 'FRESH FISH MARKET', '#14532d'] },
      { x: 13.5, z: 7.8, w: 8.0, d: 6.8, h: 10.4, wall: 0xe7f0d8, awning: 0xea580c, face: 'W', label: ['🏪 SIÊU THỊ MINI', 'SANCTUARY MART', '#9a3412'] },
      { x: -15.5, z: -12.5, w: 9.0, d: 8.2, h: 12.2, wall: 0xe0f2fe, awning: 0x0284c7, face: 'S' },
      { x: -25.5, z: -12.5, w: 8.0, d: 7.6, h: 9.6, wall: 0xfce7f3, awning: 0xdb2777, face: 'S' },
      { x: 15.5, z: -12.5, w: 9.0, d: 8.2, h: 11.4, wall: 0xfef3c7, awning: 0xd97706, face: 'S' },
      { x: 25.5, z: -12.5, w: 8.0, d: 7.6, h: 13.0, wall: 0xede9fe, awning: 0x7c3aed, face: 'S' },
      { x: -15.5, z: -24.5, w: 8.6, d: 7.6, h: 14.0, wall: 0xdcfce7, awning: 0x059669, face: 'E' },
      { x: 15.5, z: -24.5, w: 8.6, d: 7.6, h: 12.8, wall: 0xfde68a, awning: 0xb91c1c, face: 'W' }
    ];

    for (const s of specs) {
      const b = new THREE.Group();
      b.position.set(s.x, 0, s.z);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(s.w, s.h, s.d),
        new THREE.MeshStandardMaterial({ color: s.wall, roughness: 0.7 })
      );
      body.position.y = s.h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.4, 0.42, s.d + 0.4), roofMat);
      cap.position.y = s.h + 0.2;
      b.add(body, cap);

      // Front facade awning & glowing windows
      const front = new THREE.Group();
      if (s.face === 'E') front.rotation.y = Math.PI * 0.5;
      else if (s.face === 'W') front.rotation.y = -Math.PI * 0.5;
      else if (s.face === 'N') front.rotation.y = Math.PI;
      const halfFront = s.face === 'E' || s.face === 'W' ? s.w * 0.5 : s.d * 0.5;
      const spanW = s.face === 'E' || s.face === 'W' ? s.d : s.w;

      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(spanW * 0.78, 0.18, 1.25),
        new THREE.MeshStandardMaterial({ color: s.awning, roughness: 0.52 })
      );
      awning.position.set(0, 2.8, halfFront + 0.55);
      awning.rotation.x = 0.24;
      awning.castShadow = true;
      front.add(awning);

      const shopWin = new THREE.Mesh(new THREE.BoxGeometry(spanW * 0.62, 1.9, 0.14), winMat);
      shopWin.position.set(0, 1.45, halfFront + 0.02);
      front.add(shopWin);

      const floors = Math.floor((s.h - 3.2) / 2.6);
      for (let fl = 0; fl < floors; fl++) {
        const wy = 4.6 + fl * 2.6;
        for (const wx of [-spanW * 0.24, spanW * 0.24]) {
          const wMesh = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.25, 0.14), winMat);
          wMesh.position.set(wx, wy, halfFront + 0.02);
          front.add(wMesh);
        }
      }

      if (s.label) {
        const [title, sub, bg] = s.label;
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(4.4, 1.1),
          new THREE.MeshBasicMaterial({ map: createCitySignTexture(title, sub, bg, '#fde047') })
        );
        sign.position.set(0, 3.85, halfFront + 0.16);
        front.add(sign);
      }

      b.add(front);
      this.group.add(b);
      this.boxColliders.push({ cx: s.x, cz: s.z, hx: s.w * 0.52, hz: s.d * 0.52 });
    }
  }

  private buildStreetFurniture(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.55 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b8c42, roughness: 0.82 });
    const benchMat = new THREE.MeshStandardMaterial({ color: 0xb68250, roughness: 0.76 });

    // Streetlamps & urban trees along both boulevards
    for (const z of [-22, -14, 14, 22]) {
      for (const x of [-4.6, 4.6]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.2, 8), poleMat);
        pole.position.set(x, 2.1, z);
        pole.castShadow = true;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), bulbMat);
        bulb.position.set(x + (x < 0 ? 0.45 : -0.45), 4.05, z);
        this.group.add(pole, bulb);
        this.circleColliders.push({ x, z, r: 0.25 });
      }
    }

    // Plaza benches & ornamental trees around the Central Fountain
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const bx = Math.cos(ang) * 6.8;
      const bz = Math.sin(ang) * 6.8;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 0.62), benchMat);
      bench.position.set(bx, 0.24, bz);
      bench.rotation.y = Math.atan2(-bx, -bz);
      bench.castShadow = true;
      this.group.add(bench);
      this.circleColliders.push({ x: bx, z: bz, r: 0.75 });

      const tx = Math.cos(ang) * 10.6;
      const tz = Math.sin(ang) * 10.6;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 2.1, 8), trunkMat);
      trunk.position.set(tx, 1.05, tz);
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 1), leafMat);
      crown.position.set(tx, 2.8, tz);
      crown.castShadow = true;
      this.group.add(trunk, crown);
      this.circleColliders.push({ x: tx, z: tz, r: 0.45 });
    }
  }
}
