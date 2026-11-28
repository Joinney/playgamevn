import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CoveZone, TimeOfDay, WeatherMode } from '../types';
import {
  UnderwaterShaderUniforms,
  applyUnderwaterCaustics,
  createPainterlyRockTexture,
  createRoofShingleTexture,
  createWatercolorLilyPadTexture,
  createWillowFrondTexture,
  createWoodPlankTexture,
  fbm3D
} from './ProceduralArt';
import { WaterVFX } from './WaterVFX';
import { WAVE_DOMAIN_SIZE, WaveSimulation } from './WaveSimulation';

interface ObstacleCircle {
  x: number;
  z: number;
  r: number;
}

interface AtmospherePreset {
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  shallowWater: THREE.Color;
  deepWater: THREE.Color;
  skyReflectColor: THREE.Color;
  sunSparkleStrength: number;
  causticStrength: number;
  lanternStrength: number;
  fireflyAlpha: number;
}

const PRESETS: Record<TimeOfDay, AtmospherePreset> = {
  midday: {
    skyColor: new THREE.Color(0x4a9ead),
    fogColor: new THREE.Color(0x5daab8),
    fogDensity: 0.0042,
    sunColor: new THREE.Color(0xfffaf0),
    sunIntensity: 2.35,
    sunPos: new THREE.Vector3(14, 25, 13),
    hemiSky: new THREE.Color(0xb8ecf5),
    hemiGround: new THREE.Color(0x28626e),
    hemiIntensity: 0.95,
    // Deep, jewel-clear emerald-cerulean water matching final_step_137.png!
    shallowWater: new THREE.Color(0x2b90a1),
    deepWater: new THREE.Color(0x0f566e),
    skyReflectColor: new THREE.Color(0x9ee0eb),
    sunSparkleStrength: 1.0,
    causticStrength: 0.42,
    lanternStrength: 0.0,
    fireflyAlpha: 0.16
  },
  golden: {
    skyColor: new THREE.Color(0x827868),
    fogColor: new THREE.Color(0x8c806d),
    fogDensity: 0.0082,
    sunColor: new THREE.Color(0xffb869),
    sunIntensity: 1.65,
    sunPos: new THREE.Vector3(-16, 19, 11),
    hemiSky: new THREE.Color(0xf5c893),
    hemiGround: new THREE.Color(0x3f4e4b),
    hemiIntensity: 0.85,
    shallowWater: new THREE.Color(0x5c736b),
    deepWater: new THREE.Color(0x2b454f),
    skyReflectColor: new THREE.Color(0xe8c79e),
    sunSparkleStrength: 0.38,
    causticStrength: 0.22,
    lanternStrength: 1.85,
    fireflyAlpha: 0.88
  },
  starlight: {
    skyColor: new THREE.Color(0x223846),
    fogColor: new THREE.Color(0x293f4d),
    fogDensity: 0.0092,
    sunColor: new THREE.Color(0x9bc4ed),
    sunIntensity: 0.72,
    sunPos: new THREE.Vector3(-12, 26, 12),
    hemiSky: new THREE.Color(0x4c728a),
    hemiGround: new THREE.Color(0x182a36),
    hemiIntensity: 0.65,
    shallowWater: new THREE.Color(0x2c4e5e),
    deepWater: new THREE.Color(0x142e3d),
    skyReflectColor: new THREE.Color(0x4c7087),
    sunSparkleStrength: 0.1,
    causticStrength: 0.18,
    lanternStrength: 2.6,
    fireflyAlpha: 1.0
  },
  dawn: {
    skyColor: new THREE.Color(0x6e8894),
    fogColor: new THREE.Color(0x7a939e),
    fogDensity: 0.0095,
    sunColor: new THREE.Color(0xffd6b8),
    sunIntensity: 1.38,
    sunPos: new THREE.Vector3(18, 20, 10),
    hemiSky: new THREE.Color(0xc5dae8),
    hemiGround: new THREE.Color(0x334e59),
    hemiIntensity: 0.88,
    shallowWater: new THREE.Color(0x447887),
    deepWater: new THREE.Color(0x214a5e),
    skyReflectColor: new THREE.Color(0xc8dce6),
    sunSparkleStrength: 0.35,
    causticStrength: 0.24,
    lanternStrength: 1.35,
    fireflyAlpha: 0.58
  }
};

export class CoveEnvironment {
  public readonly group = new THREE.Group();
  public readonly waterMesh: THREE.Mesh;
  public readonly obstacles: ObstacleCircle[] = [];
  public readonly underwaterUniforms: UnderwaterShaderUniforms;

  private scene: THREE.Scene;
  private vfx: WaterVFX;
  private waveSim: WaveSimulation;
  private refractionRT: THREE.WebGLRenderTarget;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private boathouseLantern: THREE.PointLight;
  private boathouseHalo!: THREE.Sprite;
  private boathouseWindowMat: THREE.MeshBasicMaterial;
  private waterUniforms: Record<string, THREE.IUniform>;
  private waterfallUniforms: Record<string, THREE.IUniform>;
  private waterfallSurfaceFXGroup = new THREE.Group();
  private wfSprayDrops: {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    age: number;
    maxAge: number;
    mode: 'lip' | 'plunge';
    baseScale: number;
  }[] = [];
  private wfMistSprites: {
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    basePos: THREE.Vector3;
    phase: number;
    speed: number;
    baseScaleX: number;
    baseScaleY: number;
  }[] = [];

  private willowFronds: THREE.Mesh[] = [];
  private underwaterReeds: THREE.Mesh[] = [];
  private lilyPads: THREE.Object3D[] = [];
  private fireflies: THREE.Points;
  private fireflyMat: THREE.PointsMaterial;
  private rainLines: THREE.LineSegments;
  private rainMat: THREE.LineBasicMaterial;
  private castReticle: THREE.Group;

  private currentTod: TimeOfDay = 'midday';
  private currentWeather: WeatherMode = 'clear';
  private rainDropTimer = 0;
  private waterfallWaveTimer = 0;
  private waterfallRingTimer = 0;
  private readonly tmpUpVec = new THREE.Vector3(0, 1, 0);
  private readonly tmpDirVec = new THREE.Vector3();
  private readonly tmpFoamTarget = new THREE.Color();

  constructor(scene: THREE.Scene, vfx: WaterVFX, waveSim: WaveSimulation) {
    this.scene = scene;
    this.vfx = vfx;
    this.waveSim = waveSim;
    this.scene.add(this.group);

    const rtW = Math.max(2, Math.floor(window.innerWidth * Math.min(window.devicePixelRatio, 1.5)));
    const rtH = Math.max(2, Math.floor(window.innerHeight * Math.min(window.devicePixelRatio, 1.5)));
    const depthTex = new THREE.DepthTexture(rtW, rtH);
    depthTex.type = THREE.UnsignedIntType;
    depthTex.format = THREE.DepthFormat;

    this.refractionRT = new THREE.WebGLRenderTarget(rtW, rtH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      depthTexture: depthTex
    });

    const initP = PRESETS.midday;
    this.scene.background = initP.skyColor.clone();
    this.scene.fog = new THREE.FogExp2(initP.fogColor.getHex(), initP.fogDensity);

    this.underwaterUniforms = {
      uTime: { value: 0 },
      uWaterTint: { value: initP.shallowWater.clone() },
      uDeepTint: { value: initP.deepWater.clone() },
      uCausticIntensity: { value: initP.causticStrength },
      uBoatLightPos: { value: new THREE.Vector3(0, 0.8, 0) },
      uBoatLightStrength: { value: initP.lanternStrength }
    };

    this.hemiLight = new THREE.HemisphereLight(
      initP.hemiSky.getHex(),
      initP.hemiGround.getHex(),
      initP.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(initP.sunColor.getHex(), initP.sunIntensity);
    this.sunLight.position.copy(initP.sunPos);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 85;
    const d = 26;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.boathouseLantern = new THREE.PointLight(0xffb457, initP.lanternStrength, 18, 1.45);
    this.boathouseWindowMat = new THREE.MeshBasicMaterial({ color: 0xdfe3c8 });
    this.waterfallUniforms = {
      uTime: { value: 0 },
      uWaterDeep: { value: new THREE.Color(0x11586c) },
      uWaterBright: { value: new THREE.Color(0x3393a6) },
      uFoamColor: { value: new THREE.Color(0xf2fbff) },
      uLightScale: { value: 1.0 }
    };

    this.buildSeabedAndGreenShore();
    this.buildShorelineFloraAndLogs();
    this.buildBoathouseAndDock();
    this.buildWeepingWillow();
    this.buildNorthWaterfall();
    this.buildSubmergedBouldersAndProps();
    this.buildLilyPads();

    this.waterUniforms = {
      uTime: { value: 0 },
      uRefractionMap: { value: this.refractionRT.texture },
      uDepthMap: { value: this.refractionRT.depthTexture },
      uWaveSimMap: { value: this.waveSim.texture },
      uWaveDomainSize: { value: WAVE_DOMAIN_SIZE },
      uCameraNear: { value: 0.5 },
      uCameraFar: { value: 180.0 },
      uShallowColor: { value: initP.shallowWater.clone() },
      uDeepColor: { value: initP.deepWater.clone() },
      uSkyReflectColor: { value: initP.skyReflectColor.clone() },
      uSunDir: { value: initP.sunPos.clone().normalize() },
      uSunColor: { value: initP.sunColor.clone() },
      uSunSparkleStrength: { value: initP.sunSparkleStrength },
      uBoatLanternPos: { value: new THREE.Vector3(0, 0.8, 0) },
      uDockLanternPos: { value: new THREE.Vector3(-6.9, 2.3, -3.5) },
      uLanternStrength: { value: initP.lanternStrength }
    };
    this.waterMesh = this.createWaterMesh();
    this.group.add(this.waterMesh);

    const ff = this.createFireflies();
    this.fireflies = ff.points;
    this.fireflyMat = ff.mat;
    this.group.add(this.fireflies);

    const rn = this.createRainSystem();
    this.rainLines = rn.lines;
    this.rainMat = rn.mat;
    this.group.add(this.rainLines);

    this.castReticle = this.createCastReticle();
    this.group.add(this.castReticle);
  }

  public setSize(width: number, height: number, dpr: number): void {
    const rtW = Math.max(2, Math.floor(width * Math.min(dpr, 1.5)));
    const rtH = Math.max(2, Math.floor(height * Math.min(dpr, 1.5)));
    this.refractionRT.setSize(rtW, rtH);
  }

  public renderRefractionPass(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera
  ): void {
    this.waterUniforms.uCameraNear.value = camera.near;
    this.waterUniforms.uCameraFar.value = camera.far;
    this.waterUniforms.uWaveSimMap.value = this.waveSim.texture;

    const prevTarget = renderer.getRenderTarget();
    this.waterMesh.visible = false;
    this.vfx.group.visible = false;
    this.waterfallSurfaceFXGroup.visible = false;
    const reticleWasVisible = this.castReticle.visible;
    this.castReticle.visible = false;

    renderer.setRenderTarget(this.refractionRT);
    renderer.clear();
    renderer.render(scene, camera);

    this.waterMesh.visible = true;
    this.vfx.group.visible = true;
    this.waterfallSurfaceFXGroup.visible = true;
    this.castReticle.visible = reticleWasVisible;
    renderer.setRenderTarget(prevTarget);
  }

  public getBedHeight(x: number, z: number): number {
    const ang = Math.atan2(z, x);
    const shoreRadius = 18.0 + Math.sin(ang * 3.0 + 0.5) * 1.1 + Math.cos(ang * 2.0 - 0.8) * 0.85;
    const dist = Math.hypot(x * 0.92, z * 0.96);

    if (dist > shoreRadius - 3.6) {
      const t = THREE.MathUtils.clamp((dist - (shoreRadius - 3.6)) / 4.8, 0, 1.5);
      return -1.4 + t * t * 1.65;
    }

    let h = -2.1;
    const dSanctuary = Math.hypot(x - 1.8, z - 8.5);
    h -= Math.exp(-(dSanctuary * dSanctuary) / 55) * 2.1;

    const dChannel = Math.hypot(x - 1.2, z - 3.2);
    h -= Math.exp(-(dChannel * dChannel) / 75) * 1.15;

    const dNW = Math.hypot(x + 9.5, z + 6.5);
    h += Math.exp(-(dNW * dNW) / 75) * 0.95;

    return h;
  }

  public getZoneAt(x: number, z: number): CoveZone {
    if (Math.hypot(x - 10.2, z + 7.8) < 8.5) {
      return 'Waterfall & Stones';
    }
    if (Math.hypot(x - 1.8, z - 8.5) < 6.4) {
      return 'Sanctuary Depths';
    }
    if (x < -4.2 || Math.hypot(x - 6.0, z - 1.8) < 5.0 || Math.hypot(x + 3.4, z + 3.2) < 4.6) {
      return 'Shallows & Reeds';
    }
    return 'Deep Channel';
  }

  public isNavigableWater(x: number, z: number, margin = 1.28): boolean {
    if (this.getBedHeight(x, z) > -0.38) return false;
    for (const obs of this.obstacles) {
      if (Math.hypot(x - obs.x, z - obs.z) < obs.r + margin) {
        return false;
      }
    }
    return true;
  }

  public spawnRipple(x: number, z: number, strength = 0.85, maxAge = 1.6): void {
    this.vfx.spawnDashedRing(x, z, 0.25, 1.1 + strength * 0.9, maxAge, strength * 0.8, 16);
    this.waveSim.addWorldImpulse(x, z, 0.65, -0.22 * strength);
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.currentTod = tod;
  }

  public setWeather(weather: WeatherMode): void {
    this.currentWeather = weather;
  }

  public setReticle(x: number, z: number, visible: boolean): void {
    this.castReticle.visible = visible;
    if (visible) {
      this.castReticle.position.set(x, 0.04, z);
    }
  }

  private createSculptedRockGeo(
    rx: number,
    ry: number,
    rz: number,
    seed: number,
    ribMode: 'horizontal' | 'parallel-diagonal',
    ribStrength = 0.055,
    flattenTop = false,
    detail = 4,
    smoothNormals = false
  ): THREE.BufferGeometry {
    let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
    if (smoothNormals) {
      geo.deleteAttribute('normal');
      geo = mergeVertices(geo, 1e-4);
    }
    const pos = geo.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i);
      let vy = pos.getY(i);
      let vz = pos.getZ(i);

      const n = fbm3D(vx * 1.35 + seed, vy * 1.35 + seed * 0.7, vz * 1.35 - seed, 4);
      const ribWave =
        ribMode === 'parallel-diagonal'
          ? Math.sin(vx * 7.5 + vz * 3.2 + n * 3.2) * ribStrength
          : Math.sin(vy * 11.0 + n * 4.0 + vx * 1.8) * ribStrength;
      const disp = 0.85 + n * 0.28 + ribWave;

      vx *= rx * disp;
      vy *= ry * disp;
      vz *= rz * disp;

      if (flattenTop && vy > ry * 0.5) {
        vy = ry * 0.5 + (vy - ry * 0.5) * 0.2;
      }

      pos.setXYZ(i, vx, vy, vz);
    }
    geo.computeVertexNormals();
    return geo;
  }

  private createHaloTexture(r: number, g: number, b: number): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`);
    grad.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, 0.42)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  private buildSeabedAndGreenShore(): void {
    const geo = new THREE.PlaneGeometry(72, 72, 136, 136);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors: number[] = [];
    const cMeadowBright = new THREE.Color(0x88bd66);
    const cMeadowBank = new THREE.Color(0x6ea354);
    const cSandShelf = new THREE.Color(0x478591);
    const cMidBed = new THREE.Color(0x286778);
    const cDeepBed = new THREE.Color(0x164457);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const n = (fbm3D(x * 0.2, 0, z * 0.2, 3) - 0.5) * 0.26;
      const y = this.getBedHeight(x, z) + (this.getBedHeight(x, z) > 0.1 ? n * 0.35 : n);
      pos.setY(i, y);

      if (y > 0.18) {
        tmp.copy(cMeadowBank).lerp(cMeadowBright, Math.min(1, (y - 0.18) / 0.8));
      } else if (y > -0.15) {
        tmp.copy(cSandShelf).lerp(cMeadowBank, (y + 0.15) / 0.33);
      } else if (y > -1.85) {
        tmp.copy(cSandShelf).lerp(cMidBed, (-y - 0.15) / 1.7);
      } else {
        tmp.copy(cMidBed).lerp(cDeepBed, Math.min(1, (-y - 1.85) / 2.2));
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02
    });
    applyUnderwaterCaustics(mat, this.underwaterUniforms, 0.0, 0.0);

    const bed = new THREE.Mesh(geo, mat);
    bed.receiveShadow = true;
    this.group.add(bed);
  }

  private buildShorelineFloraAndLogs(): void {
    const stalkMat = new THREE.MeshStandardMaterial({ color: 0x4e8645, roughness: 0.85 });
    const cattailHeadMat = new THREE.MeshStandardMaterial({ color: 0x69452c, roughness: 0.9 });
    const logBarkMat = new THREE.MeshStandardMaterial({ color: 0x6d695e, roughness: 0.9, flatShading: true });
    const logEndMat = new THREE.MeshStandardMaterial({ color: 0x45413a, roughness: 0.92 });
    const treeMat1 = new THREE.MeshStandardMaterial({
      color: 0x65a357,
      roughness: 0.82,
      flatShading: true
    });
    const treeMat2 = new THREE.MeshStandardMaterial({
      color: 0x76b465,
      roughness: 0.82,
      flatShading: true
    });

    const cattailAngles = [-2.25, -1.82, -1.48, -1.22, 2.38, 2.68, 0.58];
    cattailAngles.forEach((ang, idx) => {
      for (let s = 0; s < 5; s++) {
        const a = ang + (s - 2) * 0.026;
        const r = 18.6 + (s % 2) * 0.45;
        const cx = Math.cos(a) * r;
        const cz = Math.sin(a) * r * 0.96;
        const cy = this.getBedHeight(cx, cz);
        if (cy < 0.06) continue;

        const h = 1.35 + (s % 3) * 0.25;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, h, 6), stalkMat);
        stalk.position.set(cx, cy + h * 0.5, cz);
        stalk.rotation.z = ((s + idx) % 3 - 1) * 0.09;
        stalk.castShadow = true;
        this.group.add(stalk);

        if (s % 2 === 0) {
          const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.24, 4, 6), cattailHeadMat);
          head.position.set(cx, cy + h * 0.78, cz);
          head.rotation.z = stalk.rotation.z;
          this.group.add(head);
        }
      }
    });

    const logs: [number, number, number][] = [
      [-13.8, -13.4, 0.25],
      [6.8, -17.0, 1.48]
    ];
    logs.forEach(([lx, lz, rotY]) => {
      const ly = Math.max(0.22, this.getBedHeight(lx, lz));
      const logGroup = new THREE.Group();
      logGroup.position.set(lx, ly + 0.22, lz);
      logGroup.rotation.y = rotY;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.4, 8), logBarkMat);
      body.rotation.z = Math.PI / 2;
      body.castShadow = true;
      const hollow = new THREE.Mesh(new THREE.CircleGeometry(0.21, 8), logEndMat);
      hollow.rotation.y = Math.PI / 2;
      hollow.position.x = 1.21;
      logGroup.add(body, hollow);
      this.group.add(logGroup);
    });

    const shoreTrees: [number, number, number][] = [
      [-16.8, -14.0, 2.3],
      [-3.8, -18.8, 2.1],
      [2.2, -19.0, 1.7],
      [18.4, -11.5, 2.4],
      [17.4, 12.2, 2.6],
      [-17.5, 11.8, 2.5]
    ];
    shoreTrees.forEach(([tx, tz, rad], i) => {
      const ty = Math.max(0.2, this.getBedHeight(tx, tz));
      const puff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(rad, 1),
        i % 2 === 0 ? treeMat1 : treeMat2
      );
      puff.position.set(tx, ty + rad * 0.68, tz);
      puff.scale.y = 0.78;
      puff.castShadow = true;
      this.group.add(puff);
    });
  }

  /**
   * Tall-Piling Olive-Cedar Boathouse & Slatted Plank Dock matching final_step_137.png!
   */
  private buildBoathouseAndDock(): void {
    const bhGroup = new THREE.Group();
    bhGroup.position.set(-8.6, 0, -6.8);
    bhGroup.rotation.y = 0.16;
    bhGroup.scale.setScalar(0.84);
    this.group.add(bhGroup);

    const plankTex = createWoodPlankTexture();
    const deckPlankTex = plankTex.clone();
    deckPlankTex.needsUpdate = true;
    deckPlankTex.repeat.set(1.4, 1.2);

    const wallClapTex = plankTex.clone();
    wallClapTex.needsUpdate = true;
    wallClapTex.repeat.set(1.2, 1.8);

    const roofShingleTex = createRoofShingleTexture();
    roofShingleTex.repeat.set(2.0, 1.6);

    const woodDeckMat = new THREE.MeshStandardMaterial({
      map: deckPlankTex,
      color: 0xd9b88c,
      roughness: 0.82
    });
    const porchFloorMat = new THREE.MeshStandardMaterial({
      map: deckPlankTex,
      color: 0x9aa494,
      roughness: 0.86
    });
    const cabinWallMat = new THREE.MeshStandardMaterial({
      map: wallClapTex,
      color: 0x7c806a, // Weathered olive-sage cedar planks matching final_step_137.png!
      roughness: 0.86
    });
    const roofMat = new THREE.MeshStandardMaterial({
      map: roofShingleTex,
      color: 0xc29276,
      roughness: 0.8
    });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x6ea155, roughness: 0.88 });
    const darkTimberMat = new THREE.MeshStandardMaterial({ color: 0x483829, roughness: 0.88 });
    const pilingMat = new THREE.MeshStandardMaterial({ color: 0x5c5346, roughness: 0.88 });
    applyUnderwaterCaustics(pilingMat, this.underwaterUniforms);

    const deckY = 1.48; // Elevated high on pilings just like final_step_137.png!

    // Distinct individual deck planks with visible gaps
    for (let i = 0; i < 15; i++) {
      const isPorch = i < 10;
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.12, 0.39),
        isPorch ? porchFloorMat : woodDeckMat
      );
      plank.position.set(0, deckY + ((i * 7) % 3) * 0.006, -2.4 + i * 0.45);
      plank.castShadow = true;
      plank.receiveShadow = true;
      bhGroup.add(plank);
    }

    [-1.95, 0, 1.95].forEach((sx) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 6.7), darkTimberMat);
      beam.position.set(sx, deckY - 0.15, 0.85);
      bhGroup.add(beam);
    });

    const foamCollarMat = new THREE.MeshBasicMaterial({
      color: 0xf7fbfb,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const pilingCoords: [number, number][] = [
      [-2.1, -2.1],
      [2.1, -2.1],
      [-2.1, 1.1],
      [2.1, 1.1],
      [-2.1, 3.9],
      [2.1, 3.9]
    ];
    pilingCoords.forEach(([px, pz], idx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 5.8, 12), pilingMat);
      post.position.set(px, -0.8, pz);
      post.castShadow = true;
      bhGroup.add(post);

      if (idx >= 4) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.48, 12), darkTimberMat);
        cap.position.set(px, deckY + 0.26, pz);
        bhGroup.add(cap);

        const rope = new THREE.Mesh(
          new THREE.TorusGeometry(0.23, 0.042, 6, 16),
          new THREE.MeshStandardMaterial({ color: 0xcbb388, roughness: 0.9 })
        );
        rope.rotation.x = Math.PI / 2;
        rope.position.set(px, deckY + 0.24, pz);
        bhGroup.add(rope);
      }

      const foam = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.46, 20), foamCollarMat);
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(px, 0.035, pz);
      bhGroup.add(foam);
    });

    const leftRoom = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.9, 4.2), cabinWallMat);
    leftRoom.position.set(-1.08, deckY + 1.5, -0.35);
    leftRoom.castShadow = true;
    leftRoom.receiveShadow = true;
    bhGroup.add(leftRoom);

    const backRoom = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.9, 2.0), cabinWallMat);
    backRoom.position.set(1.12, deckY + 1.5, -1.45);
    backRoom.castShadow = true;
    backRoom.receiveShadow = true;
    bhGroup.add(backRoom);

    const gableShape = new THREE.Shape();
    gableShape.moveTo(-2.3, 0);
    gableShape.lineTo(2.3, 0);
    gableShape.lineTo(0, 1.6);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 4.25, bevelEnabled: false });
    const gable = new THREE.Mesh(gableGeo, cabinWallMat);
    gable.position.set(0, deckY + 2.94, -2.48);
    gable.castShadow = true;
    bhGroup.add(gable);

    [
      [-2.22, 1.75],
      [0.04, 1.75],
      [2.18, 1.75],
      [-2.22, -2.44],
      [2.18, -2.44]
    ].forEach(([tx, tz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.95, 0.16), darkTimberMat);
      post.position.set(tx, deckY + 1.5, tz);
      post.castShadow = true;
      bhGroup.add(post);
    });

    const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.18, 5.15), roofMat);
    roofLeft.position.set(-1.28, deckY + 3.68, -0.35);
    roofLeft.rotation.z = 0.57;
    roofLeft.castShadow = true;
    bhGroup.add(roofLeft);

    const roofRight = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.18, 5.15), roofMat);
    roofRight.position.set(1.28, deckY + 3.68, -0.35);
    roofRight.rotation.z = -0.57;
    roofRight.castShadow = true;
    bhGroup.add(roofRight);

    const mossRidge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 5.22), mossMat);
    mossRidge.position.set(0, deckY + 4.5, -0.35);
    bhGroup.add(mossRidge);

    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.98, 0.14), darkTimberMat);
    winFrame.position.set(-1.1, deckY + 1.65, 1.76);
    bhGroup.add(winFrame);

    const winPane = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.78), this.boathouseWindowMat);
    winPane.position.set(-1.1, deckY + 1.65, 1.84);
    bhGroup.add(winPane);

    const crateGroup = new THREE.Group();
    crateGroup.position.set(-1.35, deckY + 0.44, 2.5);
    crateGroup.rotation.y = 0.12;
    const crateCore = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.76, 0.86), cabinWallMat);
    crateCore.castShadow = true;
    crateGroup.add(crateCore);
    bhGroup.add(crateGroup);

    const ironMat = new THREE.MeshStandardMaterial({ color: 0x23282b, roughness: 0.5, metalness: 0.5 });
    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(1.42, deckY + 0.52, 1.95);
    const barrelBody = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.95, 14), darkTimberMat);
    barrelBody.castShadow = true;
    barrelGroup.add(barrelBody);
    [-0.24, 0.24].forEach((hy) => {
      const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.395, 0.395, 0.05, 14), ironMat);
      hoop.position.y = hy;
      barrelGroup.add(hoop);
    });
    bhGroup.add(barrelGroup);

    const lanternPost = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.75, 0.15), ironMat);
    lanternPost.position.set(2.1, deckY + 1.15, 3.45);
    bhGroup.add(lanternPost);

    const lanternArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.52), ironMat);
    lanternArm.position.set(2.1, deckY + 1.85, 3.68);
    bhGroup.add(lanternArm);

    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 8), ironMat);
    lanternCap.position.set(2.1, deckY + 1.62, 3.9);
    bhGroup.add(lanternCap);

    const lanternGlass = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffebb3 })
    );
    lanternGlass.position.set(2.1, deckY + 1.45, 3.9);
    bhGroup.add(lanternGlass);

    this.boathouseHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.createHaloTexture(255, 210, 125),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.boathouseHalo.scale.set(2.3, 2.3, 1);
    this.boathouseHalo.position.set(2.1, deckY + 1.45, 3.9);
    bhGroup.add(this.boathouseHalo);

    this.boathouseLantern.position.set(-6.8, 2.5, -3.5);
    this.scene.add(this.boathouseLantern);

    this.obstacles.push({ x: -8.6, z: -6.5, r: 3.5 });
    this.obstacles.push({ x: -8.2, z: -4.1, r: 2.4 });
  }

  /**
   * Lush Emerald-Sage Weeping Willow overhanging left of Boathouse with broad chartreuse ribbons!
   * Matches final_step_137.png!
   */
  private buildWeepingWillow(): void {
    const rockTex = createPainterlyRockTexture();
    const frondTex = createWillowFrondTexture();
    const frondMat = new THREE.MeshBasicMaterial({
      map: frondTex,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    const canopyMat1 = new THREE.MeshStandardMaterial({
      color: 0x67b558,
      roughness: 0.82,
      flatShading: true
    });
    const canopyMat2 = new THREE.MeshStandardMaterial({
      color: 0x77c266,
      roughness: 0.82,
      flatShading: true
    });
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4c3c2e,
      roughness: 0.9,
      flatShading: true
    });
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xf6fbfb,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const wg = new THREE.Group();
    wg.position.set(-13.8, 0, -5.0);
    this.group.add(wg);

    const bankGeo = this.createSculptedRockGeo(3.2, 1.3, 3.0, 17, 'horizontal', 0.05, true, 3);
    const bankMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      color: 0x4b6e52,
      roughness: 0.86,
      flatShading: true
    });
    applyUnderwaterCaustics(bankMat, this.underwaterUniforms, 0.35);
    const bank = new THREE.Mesh(bankGeo, bankMat);
    bank.position.y = -0.15;
    wg.add(bank);

    const shoreRing = new THREE.Mesh(new THREE.RingGeometry(2.65, 2.98, 32), foamMat);
    shoreRing.rotation.x = -Math.PI / 2;
    shoreRing.position.y = 0.03;
    wg.add(shoreRing);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.02, 5.4, 8), trunkMat);
    trunk.position.set(0, 2.7, 0);
    trunk.rotation.z = -0.16;
    trunk.castShadow = true;
    wg.add(trunk);

    // Big lush overlapping faceted canopy clusters overhanging toward the boathouse!
    const puffs: [number, number, number, number][] = [
      [0.6, 6.2, 0.6, 4.1],
      [3.4, 5.8, 1.8, 3.5],
      [-1.8, 5.9, 1.5, 3.3],
      [2.2, 6.9, -1.6, 3.6]
    ];
    puffs.forEach(([px, py, pz, r], idx) => {
      const puff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 2),
        idx % 2 === 0 ? canopyMat1 : canopyMat2
      );
      puff.position.set(px, py, pz);
      puff.scale.y = 0.78;
      puff.castShadow = true;
      wg.add(puff);
    });

    // Broad, graceful chartreuse-green hanging willow ribbon strips reaching down toward the water!
    for (let i = 0; i < 68; i++) {
      const angle = (i / 68) * Math.PI * 2;
      const ringLayer = i % 3;
      const dist = 2.2 + ringLayer * 1.05 + Math.sin(i * 1.7) * 0.28;
      const fx = 1.2 + Math.cos(angle) * dist;
      const fz = 0.55 + Math.sin(angle) * dist;
      const len = 3.8 + (i % 5) * 0.52;

      const frondGeo = new THREE.PlaneGeometry(0.28, len, 1, 5);
      frondGeo.translate(0, -len / 2, 0);
      const frond = new THREE.Mesh(frondGeo, frondMat);
      frond.position.set(fx, 5.65 - ringLayer * 0.18, fz);
      frond.rotation.y = angle + 0.35;
      frond.userData.phase = i * 0.42;
      wg.add(frond);
      this.willowFronds.push(frond);
    }

    this.obstacles.push({ x: -13.8, z: -5.0, r: 3.85 });
  }

  /**
   * Realistic 3D Curved Parabolic Waterfall Chute Geometry:
   * Approaches horizontally in the upper spring basin (uv.y = 1.0 -> 0.82),
   * rolls smoothly over a rounded rock spillway lip, and accelerates along a
   * free-fall parabolic arc into the plunge pool (uv.y -> 0.0) with 3D cross-arch.
   */
  private createWaterfallChuteGeo(
    topWidth: number,
    bottomWidth: number,
    topY: number,
    bottomY: number,
    poolStartZ: number,
    lipZ: number,
    plungeZ: number,
    archDepth: number,
    segX = 36,
    segY = 48
  ): THREE.BufferGeometry {
    const geo = new THREE.PlaneGeometry(1, 1, segX, segY);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uvAttr = geo.attributes.uv as THREE.BufferAttribute;

    const lipUvY = 0.82;
    for (let i = 0; i < pos.count; i++) {
      const u = uvAttr.getX(i); // 0..1 across width
      const v = uvAttr.getY(i); // 1 at upper pool, 0 at plunge base
      const centeredX = u - 0.5;

      let y: number;
      let z: number;
      let widthScale: number;

      if (v >= lipUvY) {
        // Upper spring approach channel gliding toward the spillway brink
        const t = (1.0 - v) / (1.0 - lipUvY); // 0 at back of pool -> 1 at lip brink
        const smoothT = t * t * (3.0 - 2.0 * t);
        y = topY - smoothT * 0.14;
        z = poolStartZ + (lipZ - poolStartZ) * t;
        widthScale = THREE.MathUtils.lerp(topWidth * 1.06, topWidth * 0.95, smoothT);
      } else {
        // Parabolic ballistic free-fall trajectory over the spillway crest
        const s = (lipUvY - v) / lipUvY; // 0 at lip brink -> 1 at plunge impact
        const lipY = topY - 0.14;
        const dropH = lipY - bottomY;
        // Smooth C1 rollover at s = 0 accelerating quadratically under gravity
        y = lipY - dropH * (0.16 * s + 0.84 * s * s);
        z = lipZ + (plungeZ - lipZ) * (1.22 * s - 0.22 * s * s);
        // Slightly pinches just below the brink due to vena contracta, then flares in spray
        const pinch = 1.0 - Math.sin(Math.min(1.0, s * 1.6) * Math.PI) * 0.07;
        widthScale = THREE.MathUtils.lerp(topWidth * 0.95, bottomWidth, s * s) * pinch;
      }

      const x = centeredX * widthScale;
      // 3D convex water sheet arch + subtle natural longitudinal rock-channel flutes
      const edgeFade = Math.sin(u * Math.PI);
      const flutes = Math.cos(u * Math.PI * 5.0 + 0.4) * 0.045 * edgeFade;
      const fallFactor = v < lipUvY ? (lipUvY - v) / lipUvY : 0.0;
      const zArch = edgeFade * archDepth * (0.35 + 0.65 * fallFactor) + flutes * fallFactor;

      pos.setXYZ(i, x, y, z + zArch);
    }

    geo.computeVertexNormals();
    return geo;
  }

  /**
   * Realistic Multi-Layered 3D North Spring Waterfall:
   * - Carved wet dark slate gorge + upper emerald spring headwater basin
   * - Parabolic 3D curved main chute + outer sheer spray veil + secondary side-step rivulet
   * - Physically downward-accelerating (`tau(d) - uTime * speed`) braided water & aerated whitewater shader
   * - Live 3D gravity spray droplets & rising/drifting mist clouds + radially boiling plunge basin
   */
  private buildNorthWaterfall(): void {
    const wfGroup = new THREE.Group();
    wfGroup.position.set(10.6, 0, -8.2);
    wfGroup.rotation.y = -0.35;
    this.group.add(wfGroup);
    wfGroup.add(this.waterfallSurfaceFXGroup);

    const rockTex = createPainterlyRockTexture();
    const cliffMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      color: 0x9bbac0,
      roughness: 0.7,
      flatShading: true
    });
    applyUnderwaterCaustics(cliffMat, this.underwaterUniforms, 0.45, 0.35);

    // Glistening dark wet slate rock inside the waterfall chute & splash zone
    const wetRockMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      color: 0x355862,
      roughness: 0.22,
      metalness: 0.12,
      flatShading: true
    });
    applyUnderwaterCaustics(wetRockMat, this.underwaterUniforms, 0.5, 0.35);

    const mossCapMat = new THREE.MeshStandardMaterial({
      color: 0x82bd62,
      roughness: 0.84,
      flatShading: true
    });
    applyUnderwaterCaustics(mossCapMat, this.underwaterUniforms, 0.28);

    // Flanking terraced cliffs forming a natural U-shaped spring canyon
    const ledges: [number, number, number, number, number, number, number, boolean][] = [
      [-3.55, 1.85, -0.65, 3.15, 3.1, 2.95, 1.3, true],
      [-2.35, 0.52, 1.72, 2.05, 1.18, 1.85, 2.7, true],
      [3.45, 2.05, -0.5, 3.35, 3.35, 3.05, 4.1, true],
      [2.65, 0.48, 1.88, 1.9, 1.1, 1.8, 5.5, true],
      [-2.35, 3.25, -2.55, 2.5, 3.2, 2.3, 6.4, true],
      [2.45, 3.35, -2.45, 2.6, 3.3, 2.35, 8.1, true],
      [0.0, 2.95, -3.75, 4.4, 3.9, 2.4, 7.2, true]
    ];

    ledges.forEach(([lx, ly, lz, rx, ry, rz, seed, hasMoss]) => {
      const rockGeo = this.createSculptedRockGeo(rx, ry, rz, seed, 'horizontal', 0.08, true, 3);
      const rock = new THREE.Mesh(rockGeo, cliffMat);
      rock.position.set(lx, ly, lz);
      rock.castShadow = true;
      rock.receiveShadow = true;
      wfGroup.add(rock);

      if (hasMoss) {
        const mossGeo = this.createSculptedRockGeo(
          rx * 0.86,
          0.42,
          rz * 0.86,
          seed + 9,
          'horizontal',
          0.02,
          false,
          2
        );
        const moss = new THREE.Mesh(mossGeo, mossCapMat);
        moss.position.set(lx, ly + ry * 0.53, lz);
        moss.receiveShadow = true;
        wfGroup.add(moss);
      }
    });

    // Wet dark rock spillway sill, recessed chute wall, and mid-stream deflection stones
    const wetStones: [number, number, number, number, number, number, number][] = [
      [-0.05, 3.18, -1.38, 2.05, 0.62, 1.38, 11.2], // Rounded wet spillway sill lip beneath water sheet
      [-0.05, 1.75, -0.78, 1.95, 2.35, 0.82, 12.8], // Dark wet cliff backing visible through water
      [0.62, 1.85, 0.14, 0.58, 0.42, 0.54, 14.5],   // Mid-fall wet rock shelf splitting right stream
      [-0.98, 0.20, 1.28, 0.68, 0.42, 0.64, 17.7],  // Splash-slicked boulder at left plunge edge
      [1.12, 0.18, 1.32, 0.64, 0.40, 0.62, 19.3]    // Splash-slicked boulder at right plunge edge
    ];
    wetStones.forEach(([wx, wy, wz, rx, ry, rz, seed]) => {
      const wGeo = this.createSculptedRockGeo(rx, ry, rz, seed, 'horizontal', 0.05, true, 2);
      const wRock = new THREE.Mesh(wGeo, wetRockMat);
      wRock.position.set(wx, wy, wz);
      wRock.castShadow = true;
      wRock.receiveShadow = true;
      wfGroup.add(wRock);
    });

    // Upper emerald headwater spring pool feeding seamlessly into the spillway chute
    const headPoolGeo = new THREE.CircleGeometry(1.75, 32);
    headPoolGeo.rotateX(-Math.PI / 2);
    headPoolGeo.scale(1.18, 1, 0.95);
    const headPoolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: this.waterfallUniforms.uTime,
        uWaterDeep: this.waterfallUniforms.uWaterDeep,
        uWaterBright: this.waterfallUniforms.uWaterBright,
        uFoamColor: this.waterfallUniforms.uFoamColor,
        uLightScale: this.waterfallUniforms.uLightScale
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform vec3 uWaterDeep;
        uniform vec3 uWaterBright;
        uniform vec3 uFoamColor;
        uniform float uLightScale;
        void main() {
          vec2 c = (vUv - 0.5) * 2.0;
          float r = length(c);
          float rip = sin(c.y * 10.0 - uTime * 4.2 + sin(c.x * 6.0) * 0.8) * 0.5 + 0.5;
          vec3 col = mix(uWaterDeep, uWaterBright, 0.45 + 0.35 * rip);
          col = mix(col, uFoamColor, smoothstep(0.25, 0.85, c.y) * rip * 0.32) * uLightScale;
          float alpha = smoothstep(1.0, 0.58, r) * 0.88;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    const headPoolMesh = new THREE.Mesh(headPoolGeo, headPoolMat);
    headPoolMesh.position.set(-0.05, 3.66, -1.68);
    headPoolMesh.renderOrder = 5;
    this.waterfallSurfaceFXGroup.add(headPoolMesh);

    const waterfallShaderVert = `
      varying vec2 vUv;
      varying float vFall;
      uniform float uTime;
      uniform float uLayerOffset;

      void main() {
        vUv = uv;
        float d = clamp((0.82 - uv.y) / 0.82, 0.0, 1.0);
        vFall = d;
        vec3 p = position;

        // Subtle downward-propagating surface waves (1.0 - uv.y - uTime * speed -> moves DOWN!)
        float edgeMask = sin(uv.x * 3.14159265);
        float w1 = sin((1.0 - uv.y) * 15.0 - uTime * 7.8 + uv.x * 5.0 + uLayerOffset * 4.0);
        float w2 = cos((1.0 - uv.y) * 27.0 - uTime * 11.4 - uv.x * 8.5);
        float disp = (w1 * 0.032 + w2 * 0.016) * edgeMask * (0.25 + 0.75 * d);
        p += normal * (disp + uLayerOffset);

        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `;

    const waterfallShaderFrag = `
      varying vec2 vUv;
      varying float vFall;
      uniform float uTime;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterBright;
      uniform vec3 uFoamColor;
      uniform float uLightScale;
      uniform float uVeilMode;

      float wfHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      // Smooth quintic 2D value noise (zero grid artifacts)
      float wfNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        float a = wfHash(i);
        float b = wfHash(i + vec2(1.0, 0.0));
        float c = wfHash(i + vec2(0.0, 1.0));
        float d = wfHash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float wfFbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += amp * wfNoise(p);
          p = rot * p * 2.03 + vec2(13.7, 7.3);
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        // d = 0.0 at upper spring pool, d = 0.18 at spillway brink, d = 1.0 at plunge impact
        float d = 1.0 - vUv.y;

        // Gravity acceleration warp: streaks stretch longer and fall faster toward bottom!
        // Because tau increases with d, (tau - uTime * speed) scrolls STRICTLY DOWNWARD!
        float tau = pow(d + 0.075, 0.63) * 1.95;

        // Slight natural braiding & rock-contour sway across X as water descends
        float sway = (wfNoise(vec2(vUv.x * 3.5, tau * 2.2 - uTime * 1.35)) - 0.5) * 0.085;
        float xCoord = vUv.x + sway;

        // Layer 1: Wide braided spring-water channels (medium downward speed)
        float streamA = wfFbm(vec2(xCoord * 7.5, tau * 3.4 - uTime * 1.55));
        // Layer 2: Fast-falling aerated whitewater ribbons (high downward speed)
        float streamB = wfFbm(vec2(xCoord * 14.5 + 4.2, tau * 4.8 - uTime * 2.45));
        // Layer 3: Fine high-velocity falling droplet streaks
        float droplets = wfNoise(vec2(xCoord * 28.0 - 2.1, tau * 7.2 - uTime * 3.55));
        float fineStreaks = smoothstep(0.58, 0.86, droplets);

        // Organic ragged side edges so waterfall never looks like a hard straight rectangle
        float edgeNoise = wfNoise(vec2(tau * 4.5 - uTime * 1.9, vUv.x * 4.0)) * 0.11;
        float leftEdge = smoothstep(0.01, 0.17 + edgeNoise, vUv.x);
        float rightEdge = smoothstep(0.99, 0.83 - edgeNoise, vUv.x);
        float sideMask = leftEdge * rightEdge;
        float topFade = smoothstep(0.0, 0.10, d);
        float bottomFade = smoothstep(1.0, 0.89, d);

        // Hydrodynamic zones:
        // 1. Spillway lip aeration crest right where water bends over the rock brink (d ~ 0.15..0.28)
        float lipCrest = exp(-pow((d - 0.19) * 10.5, 2.0)) * (0.48 + 0.52 * streamA);
        // 2. Mid-fall rock shelf deflection foam on right-center lobe (x ~ 0.68, d ~ 0.52)
        float ledgeHit = exp(-pow((vUv.x - 0.72) * 5.2, 2.0) - pow((d - 0.52) * 6.0, 2.0)) * 0.65;
        // 3. Plunge impact whitewater crash & upward boil at bottom (d > 0.72)
        float plungeCrash = smoothstep(0.68, 0.96, d) * (0.55 + 0.45 * streamB);
        // 4. Aerated side spray fringes where water shears against air
        float edgeSpray = (1.0 - smoothstep(0.14, 0.36, min(vUv.x, 1.0 - vUv.x))) * smoothstep(0.15, 0.55, d) * 0.42;

        float ribbonFoam = smoothstep(0.47, 0.76, streamA * 0.52 + streamB * 0.48) * smoothstep(0.08, 0.32, d);
        float foamMask = clamp(
          ribbonFoam * 0.78 +
          fineStreaks * 0.42 * smoothstep(0.16, 0.45, d) +
          lipCrest * 0.75 +
          ledgeHit +
          plungeCrash * 0.82 +
          edgeSpray,
          0.0,
          1.0
        );

        if (uVeilMode > 0.5) {
          // Outer sheer parallax veil: only render fast aerated spray streaks & crest highlights
          float veilStreaks = smoothstep(0.56, 0.84, streamB * 0.55 + droplets * 0.45);
          float veilAlpha = (veilStreaks * 0.52 + plungeCrash * 0.38 + lipCrest * 0.32)
            * sideMask * smoothstep(0.14, 0.26, d) * bottomFade;
          if (veilAlpha < 0.015) discard;
          vec3 veilCol = mix(uWaterBright, uFoamColor, 0.78) * uLightScale;
          gl_FragColor = vec4(veilCol, clamp(veilAlpha, 0.0, 0.68));
          return;
        }

        // Rich contrast between deep translucent jewel-teal water channels and crisp white foam!
        vec3 waterCol = mix(uWaterDeep, uWaterBright, smoothstep(0.22, 0.75, streamA));
        vec3 finalCol = mix(waterCol, uFoamColor, foamMask) * uLightScale;

        // Translucent in clear teal channels (~0.56) so wet dark rock shows behind, opaque in aerated foam (~0.95)
        float baseAlpha = mix(0.54, 0.96, foamMask);
        float alpha = baseAlpha * sideMask * topFade * bottomFade;
        if (alpha < 0.015) discard;

        gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.96));
      }
    `;

    const makeFallMaterial = (layerOffset: number, veilMode: number): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: this.waterfallUniforms.uTime,
          uWaterDeep: this.waterfallUniforms.uWaterDeep,
          uWaterBright: this.waterfallUniforms.uWaterBright,
          uFoamColor: this.waterfallUniforms.uFoamColor,
          uLightScale: this.waterfallUniforms.uLightScale,
          uLayerOffset: { value: layerOffset },
          uVeilMode: { value: veilMode }
        },
        vertexShader: waterfallShaderVert,
        fragmentShader: waterfallShaderFrag
      });

    // 1. Primary 3D Curved Parabolic Cascade
    const mainChuteGeo = this.createWaterfallChuteGeo(
      2.68,
      3.08,
      3.68,
      -0.16,
      -2.15,
      -0.58,
      1.26,
      0.24,
      36,
      48
    );
    const mainFallMesh = new THREE.Mesh(mainChuteGeo, makeFallMaterial(0.0, 0.0));
    mainFallMesh.position.set(-0.05, 0, 0);
    mainFallMesh.renderOrder = 6;
    this.waterfallSurfaceFXGroup.add(mainFallMesh);

    // 2. Outer Sheer Parallax Spray Veil (offset +0.085m along normal for genuine 3D depth)
    const veilFallMesh = new THREE.Mesh(mainChuteGeo, makeFallMaterial(0.085, 1.0));
    veilFallMesh.position.set(-0.05, 0, 0);
    veilFallMesh.renderOrder = 7;
    this.waterfallSurfaceFXGroup.add(veilFallMesh);

    // 3. Secondary Right-Shelf Cascade deflecting off the wet mid-fall stone
    const sideChuteGeo = this.createWaterfallChuteGeo(
      0.92,
      1.22,
      1.98,
      -0.12,
      -0.12,
      0.28,
      1.38,
      0.14,
      20,
      32
    );
    const sideFallMesh = new THREE.Mesh(sideChuteGeo, makeFallMaterial(0.04, 0.0));
    sideFallMesh.position.set(0.58, 0, 0.05);
    sideFallMesh.rotation.y = -0.12;
    sideFallMesh.renderOrder = 6;
    this.waterfallSurfaceFXGroup.add(sideFallMesh);

    // 4. Radially Boiling & Outward-Streaming Plunge Basin Foam (Dual-phase Cartesian advection — zero radial spoke artifacts!)
    const plungeGeo = new THREE.CircleGeometry(4.6, 56);
    plungeGeo.rotateX(-Math.PI / 2);
    const plungeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: this.waterfallUniforms.uTime,
        uWaterBright: this.waterfallUniforms.uWaterBright,
        uFoamColor: this.waterfallUniforms.uFoamColor,
        uLightScale: this.waterfallUniforms.uLightScale
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform vec3 uWaterBright;
        uniform vec3 uFoamColor;
        uniform float uLightScale;

        float pHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float pNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
          return mix(
            mix(pHash(i), pHash(i + vec2(1.0, 0.0)), u.x),
            mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float pFbm(vec2 p) {
          float v = 0.0;
          float a = 0.55;
          mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 3; i++) {
            v += a * pNoise(p);
            p = rot * p * 2.05 + vec2(9.1, 5.7);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 c = (vUv - vec2(0.5, 0.54)) * 2.0;
          c.x *= 0.94;
          c.y *= 1.06;

          float ang = atan(c.y, c.x);
          float lobes = 1.0
            + 0.08 * sin(ang * 4.0 + uTime * 0.95)
            + 0.05 * cos(ang * 7.0 - uTime * 1.35);
          float r = length(c) / lobes;

          // Dual phase-wrapped Cartesian expansion: isotropic foam clouds boil outward endlessly with ZERO radial spokes!
          float ph0 = fract(uTime * 0.34);
          float ph1 = fract(uTime * 0.34 + 0.5);
          float w0 = sin(ph0 * 3.14159265);
          float w1 = sin(ph1 * 3.14159265);

          vec2 uv0 = c * (3.8 / (0.52 + ph0 * 1.25)) + vec2(1.7, 3.1 - ph0 * 0.45);
          vec2 uv1 = c * (3.8 / (0.52 + ph1 * 1.25)) + vec2(8.3, -4.7 - ph1 * 0.45);
          float boil = (pFbm(uv0) * w0 + pFbm(uv1) * w1) / max(w0 + w1, 0.001);
          float fineBubbles = (pNoise(uv0 * 2.4) * w0 + pNoise(uv1 * 2.4) * w1) / max(w0 + w1, 0.001);

          float lacyFoam = smoothstep(0.38, 0.74, boil * 0.68 + fineBubbles * 0.32);
          float impactCore = exp(-r * r * 6.8) * (0.76 + 0.24 * fineBubbles);
          float softRings = (sin(r * 15.0 - uTime * 4.2 + boil * 2.2) * 0.5 + 0.5)
            * exp(-r * r * 2.35) * (0.32 + 0.68 * lacyFoam);

          float foamField = impactCore + lacyFoam * exp(-r * r * 2.75) * 0.66 + softRings * 0.30;
          float outerFeather = smoothstep(0.98, 0.50, r);
          float alpha = clamp(foamField * outerFeather, 0.0, 0.88);
          if (alpha < 0.012) discard;

          vec3 col = mix(uWaterBright, uFoamColor, clamp(impactCore * 0.85 + lacyFoam * 0.68 + 0.24, 0.0, 1.0))
            * uLightScale;
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    const plungeMesh = new THREE.Mesh(plungeGeo, plungeMat);
    plungeMesh.position.set(-0.12, 0.034, 1.44);
    plungeMesh.renderOrder = 6;
    this.waterfallSurfaceFXGroup.add(plungeMesh);

    // 5. Live 3D Gravity Spray Droplets (leaping off lip & erupting from plunge impact)
    const dropGeo = new THREE.OctahedronGeometry(0.058, 0);
    dropGeo.scale(0.7, 2.3, 0.7);
    for (let i = 0; i < 46; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf4fcff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(dropGeo, mat);
      mesh.renderOrder = 8;
      this.waterfallSurfaceFXGroup.add(mesh);

      const mode: 'lip' | 'plunge' = i < 16 ? 'lip' : 'plunge';
      const drop = {
        mesh,
        mat,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: Math.random() * 0.75,
        maxAge: 0.55 + Math.random() * 0.4,
        mode,
        baseScale: 0.65 + Math.random() * 0.65
      };
      this.resetWaterfallDrop(drop, true);
      this.wfSprayDrops.push(drop);
    }

    // 6. Animated Rising & Billowing Mist Clouds at Plunge Base
    const mistTex = this.createHaloTexture(244, 252, 255);
    for (let m = 0; m < 9; m++) {
      const mat = new THREE.SpriteMaterial({
        map: mistTex,
        transparent: true,
        opacity: 0.28,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      const basePos = new THREE.Vector3(
        -0.25 + (m - 4) * 0.48,
        0.34 + (m % 3) * 0.16,
        1.15 + (m % 2) * 0.36
      );
      sprite.position.copy(basePos);
      const baseScaleX = 2.1 + (m % 3) * 0.55;
      const baseScaleY = 1.35 + (m % 2) * 0.35;
      sprite.scale.set(baseScaleX, baseScaleY, 1);
      sprite.renderOrder = 8;
      this.waterfallSurfaceFXGroup.add(sprite);

      this.wfMistSprites.push({
        sprite,
        mat,
        basePos,
        phase: m * 0.72,
        speed: 0.48 + (m % 4) * 0.11,
        baseScaleX,
        baseScaleY
      });
    }

    this.obstacles.push({ x: 10.4, z: -7.9, r: 5.55 });
  }

  private resetWaterfallDrop(
    drop: {
      pos: THREE.Vector3;
      vel: THREE.Vector3;
      age: number;
      maxAge: number;
      mode: 'lip' | 'plunge';
      baseScale: number;
    },
    randomizeAge = false
  ): void {
    if (drop.mode === 'lip') {
      const fromSideStep = Math.random() < 0.26;
      if (fromSideStep) {
        drop.pos.set(-1.38 + (Math.random() - 0.5) * 0.65, 1.98, 0.28);
        drop.vel.set((Math.random() - 0.5) * 0.65, 0.35 + Math.random() * 0.6, 1.35 + Math.random() * 0.65);
        drop.maxAge = 0.52 + Math.random() * 0.24;
      } else {
        drop.pos.set(-0.05 + (Math.random() - 0.5) * 2.1, 3.55 + (Math.random() - 0.5) * 0.2, -0.52);
        drop.vel.set((Math.random() - 0.5) * 0.85, 0.45 + Math.random() * 0.85, 2.05 + Math.random() * 0.85);
        drop.maxAge = 0.72 + Math.random() * 0.28;
      }
    } else {
      const spreadX = -0.18 + (Math.random() - 0.5) * 2.85;
      const spreadZ = 1.18 + (Math.random() - 0.35) * 0.95;
      drop.pos.set(spreadX, 0.06 + Math.random() * 0.14, spreadZ);
      const outAng = (Math.random() - 0.5) * Math.PI * 0.95;
      const outSpd = 0.85 + Math.random() * 1.65;
      drop.vel.set(
        Math.sin(outAng) * outSpd,
        2.15 + Math.random() * 2.35,
        Math.cos(outAng) * outSpd * 0.95
      );
      drop.maxAge = 0.42 + Math.random() * 0.32;
    }
    drop.age = randomizeAge ? Math.random() * drop.maxAge : 0;
  }

  /**
   * Parallel-Ribbed Submerged River Boulders (matching final_step_137.png!)
   */
  private buildSubmergedBouldersAndProps(): void {
    const subRockMat = new THREE.MeshStandardMaterial({
      color: 0x5c8c96,
      roughness: 0.32,
      metalness: 0.08
    });
    // Parallel diagonal bedrock striations (`1.0`) — NO bullseye rings!
    applyUnderwaterCaustics(subRockMat, this.underwaterUniforms, 0.18, 0.92);

    const boulders: [number, number, number, number, number, number][] = [
      [-2.8, -1.42, -3.1, 2.8, 1.08, 2.5],
      [5.8, -1.38, 2.2, 3.3, 1.14, 3.0],
      [8.0, -1.48, 4.4, 2.0, 1.0, 1.9],
      [-11.8, -1.34, 4.6, 2.8, 1.08, 2.5],
      [-7.2, -1.62, 5.2, 1.4, 0.82, 1.3],
      [3.8, -1.78, 6.4, 1.15, 0.72, 1.1],
      [5.2, -1.84, 6.7, 0.9, 0.62, 0.9]
    ];

    boulders.forEach(([bx, by, bz, rx, ry, rz], idx) => {
      const geo = this.createSculptedRockGeo(
        rx,
        ry,
        rz,
        idx * 3.7 + 1.5,
        'parallel-diagonal',
        0.055,
        false,
        4,
        true
      );
      const mesh = new THREE.Mesh(geo, subRockMat);
      mesh.position.set(bx, by, bz);
      mesh.rotation.y = 0.35 + (idx % 3) * 0.22;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    });

    const reedMat = new THREE.MeshStandardMaterial({
      color: 0x266954,
      roughness: 0.78,
      side: THREE.DoubleSide
    });
    applyUnderwaterCaustics(reedMat, this.underwaterUniforms);

    const reedSpots: [number, number][] = [
      [-5.8, -1.8], [-6.6, -1.0], [-9.2, 2.2], [-8.2, 3.6],
      [4.2, 2.6], [4.8, 2.0], [8.8, 1.6], [9.2, 3.0],
      [-1.8, -5.2], [1.6, -4.8], [-10.2, 5.8], [-4.5, 7.2]
    ];
    reedSpots.forEach(([rx, rz], idx) => {
      const bedY = this.getBedHeight(rx, rz);
      for (let b = 0; b < 5; b++) {
        const h = 1.05 + (b % 3) * 0.36;
        const bladeGeo = new THREE.PlaneGeometry(0.14, h, 1, 5);
        const bp = bladeGeo.attributes.position;
        for (let k = 0; k < bp.count; k++) {
          const y = bp.getY(k) + h / 2;
          const t = y / h;
          bp.setXYZ(k, bp.getX(k) * (1 - t * 0.82), y, Math.sin(t * 2.2) * 0.14);
        }
        bladeGeo.computeVertexNormals();
        const blade = new THREE.Mesh(bladeGeo, reedMat);
        blade.position.set(rx + (b - 2) * 0.22, bedY, rz + ((b * 5) % 3 - 1) * 0.22);
        blade.rotation.y = idx + b * 0.9;
        blade.userData.phase = idx * 0.8 + b;
        this.group.add(blade);
        this.underwaterReeds.push(blade);
      }
    });

    const coralMat = new THREE.MeshStandardMaterial({ color: 0xb56d63, roughness: 0.82 });
    applyUnderwaterCaustics(coralMat, this.underwaterUniforms);
    const coralCoords: [number, number][] = [
      [8.6, 1.2], [8.0, 5.4], [8.6, 6.0], [-2.6, -5.8], [2.0, -4.2], [9.2, -1.0]
    ];
    coralCoords.forEach(([cx, cz]) => {
      const cy = this.getBedHeight(cx, cz);
      for (let k = 0; k < 4; k++) {
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.4 + (k % 2) * 0.15, 7), coralMat);
        knob.position.set(cx + (k - 1.5) * 0.22, cy + 0.2, cz + ((k * 3) % 3 - 1) * 0.18);
        this.group.add(knob);
      }
    });

    const starMat = new THREE.MeshStandardMaterial({ color: 0xc98a62, roughness: 0.85 });
    applyUnderwaterCaustics(starMat, this.underwaterUniforms);
    [[-10.5, 1.8], [-6.2, -5.8], [4.8, -4.2]].forEach(([sx, sz], sIdx) => {
      const starGroup = new THREE.Group();
      starGroup.position.set(sx, this.getBedHeight(sx, sz) + 0.08, sz);
      starGroup.rotation.y = sIdx * 0.9;
      for (let a = 0; a < 5; a++) {
        const arm = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 6), starMat);
        arm.rotation.z = Math.PI / 2;
        arm.rotation.y = (a / 5) * Math.PI * 2;
        arm.position.set(Math.cos((a / 5) * Math.PI * 2) * 0.16, 0, Math.sin((a / 5) * Math.PI * 2) * 0.16);
        starGroup.add(arm);
      }
      this.group.add(starGroup);
    });
  }

  private buildLilyPads(): void {
    const padMats = [-5, 0, 6].map((shift) => {
      const tex = createWatercolorLilyPadTexture(shift);
      return new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.15,
        roughness: 0.72,
        side: THREE.DoubleSide
      });
    });

    const petalOuterMat = new THREE.MeshStandardMaterial({ color: 0xf4b6c9, roughness: 0.55 });
    const petalInnerMat = new THREE.MeshStandardMaterial({ color: 0xfbe1ea, roughness: 0.5 });
    const stamenMat = new THREE.MeshStandardMaterial({ color: 0xf7d86a, roughness: 0.65 });

    const basePadGeo = new THREE.PlaneGeometry(2, 2, 12, 12);
    basePadGeo.rotateX(-Math.PI / 2);
    const pPos = basePadGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const r = Math.hypot(pPos.getX(i), pPos.getZ(i));
      pPos.setY(i, Math.pow(Math.min(1, r), 2.4) * 0.038);
    }
    basePadGeo.computeVertexNormals();

    const clusters: { cx: number; cz: number; count: number; spread: number }[] = [
      { cx: -6.4, cz: -1.8, count: 14, spread: 3.8 },
      { cx: -9.2, cz: 6.4, count: 11, spread: 3.3 },
      { cx: 5.2, cz: -5.8, count: 15, spread: 4.1 },
      { cx: 9.8, cz: -1.2, count: 12, spread: 3.5 }
    ];

    let idx = 0;
    clusters.forEach((cl) => {
      for (let i = 0; i < cl.count; i++) {
        idx++;
        const ang = i * 2.39996;
        const dist = Math.sqrt((i + 0.45) / cl.count) * cl.spread;
        const px = cl.cx + Math.cos(ang) * dist;
        const pz = cl.cz + Math.sin(ang) * dist;
        if (this.getBedHeight(px, pz) > -0.35) continue;

        const padHolder = new THREE.Group();
        padHolder.position.set(px, 0.032 + (idx % 4) * 0.003, pz);
        padHolder.rotation.y = (idx * 1.93) % (Math.PI * 2);
        padHolder.userData.phase = idx * 0.75;
        padHolder.userData.baseY = padHolder.position.y;

        const radius = 0.54 + (idx % 5) * 0.11;
        const padMesh = new THREE.Mesh(basePadGeo, padMats[idx % padMats.length]);
        padMesh.scale.set(radius, 1, radius);
        padMesh.castShadow = true;
        padMesh.receiveShadow = true;
        padHolder.add(padMesh);

        if (idx % 6 === 0) {
          const lotus = new THREE.Group();
          lotus.position.y = 0.03;
          for (let p = 0; p < 8; p++) {
            const pa = (p / 8) * Math.PI * 2;
            const petal = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), petalOuterMat);
            petal.scale.set(0.55, 0.28, 1.25);
            petal.position.set(Math.sin(pa) * 0.13, 0.05, Math.cos(pa) * 0.13);
            petal.rotation.y = pa;
            petal.rotation.x = -0.38;
            lotus.add(petal);
          }
          for (let p = 0; p < 6; p++) {
            const pa = (p / 6) * Math.PI * 2 + 0.25;
            const petal = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), petalInnerMat);
            petal.scale.set(0.52, 0.35, 1.1);
            petal.position.set(Math.sin(pa) * 0.075, 0.09, Math.cos(pa) * 0.075);
            petal.rotation.y = pa;
            petal.rotation.x = -0.68;
            lotus.add(petal);
          }
          const bud = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), stamenMat);
          bud.position.y = 0.1;
          lotus.add(bud);
          padHolder.add(lotus);
        }

        this.group.add(padHolder);
        this.lilyPads.push(padHolder);
      }
    });
  }

  /**
   * Crystal-Clear Jewel-Teal Two-Pass Refraction Water Shader + Crisp Dancing Sun Sparkles!
   * Matches final_step_137.png!
   */
  private createWaterMesh(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(72, 72, 160, 160);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const depths = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      depths[i] = -this.getBedHeight(pos.getX(i), pos.getZ(i));
    }
    geo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      uniforms: this.waterUniforms,
      vertexShader: `
        attribute float aDepth;
        varying vec3 vWorldPos;
        varying float vBedDepth;
        varying vec4 vClipPos;
        uniform float uTime;
        uniform sampler2D uWaveSimMap;
        uniform float uWaveDomainSize;

        void main() {
          vec3 p = position;
          float swell = sin(p.x * 0.55 + uTime * 1.15) * cos(p.z * 0.48 + uTime * 0.95) * 0.024;
          vec2 simUv = p.xz / uWaveDomainSize + 0.5;
          float simH = 0.0;
          if (simUv.x > 0.01 && simUv.x < 0.99 && simUv.y > 0.01 && simUv.y < 0.99) {
            simH = texture2D(uWaveSimMap, simUv).r * 0.085;
          }
          p.y += (swell + simH) * smoothstep(0.0, 0.35, aDepth);
          vBedDepth = aDepth;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vClipPos = projectionMatrix * viewMatrix * wp;
          gl_Position = vClipPos;
        }
      `,
      fragmentShader: `
        #include <packing>
        varying vec3 vWorldPos;
        varying float vBedDepth;
        varying vec4 vClipPos;

        uniform float uTime;
        uniform sampler2D uRefractionMap;
        uniform sampler2D uDepthMap;
        uniform sampler2D uWaveSimMap;
        uniform float uWaveDomainSize;
        uniform float uCameraNear;
        uniform float uCameraFar;

        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uSkyReflectColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunSparkleStrength;
        uniform vec3 uBoatLanternPos;
        uniform vec3 uDockLanternPos;
        uniform float uLanternStrength;

        float linearizeDepth(float fragCoordZ) {
          float viewZ = perspectiveDepthToViewZ(fragCoordZ, uCameraNear, uCameraFar);
          return -viewZ;
        }

        // Crisp multi-frequency surface wavelets for lively liquid refraction & sunlit flecks!
        vec2 ambientWaveSlope(vec2 p, float t) {
          vec2 slope = vec2(0.0);
          vec2 d1 = vec2(0.86, 0.51);
          slope += d1 * cos(dot(p, d1) * 1.75 + t * 1.55) * 0.068;
          vec2 d2 = vec2(-0.62, 0.78);
          slope += d2 * cos(dot(p, d2) * 2.45 - t * 1.95) * 0.056;
          vec2 d3 = vec2(0.35, -0.93);
          slope += d3 * cos(dot(p, d3) * 3.65 + t * 2.45) * 0.044;
          vec2 d4 = vec2(-0.91, -0.41);
          slope += d4 * cos(dot(p, d4) * 5.10 - t * 3.15) * 0.032;
          return slope;
        }

        void main() {
          if (vBedDepth < -0.02) discard;

          vec2 xz = vWorldPos.xz;
          vec2 screenUV = (vClipPos.xy / vClipPos.w) * 0.5 + 0.5;

          vec2 slope = ambientWaveSlope(xz, uTime);
          vec2 simUv = xz / uWaveDomainSize + 0.5;
          vec4 simData = vec4(0.0);
          if (simUv.x > 0.01 && simUv.x < 0.99 && simUv.y > 0.01 && simUv.y < 0.99) {
            simData = texture2D(uWaveSimMap, simUv);
            slope += simData.ba * 0.42;
          }

          vec3 N = normalize(vec3(-slope.x * 2.4, 1.0, -slope.y * 2.4));
          vec3 V = normalize(cameraPosition - vWorldPos);

          // Lively liquid refraction warping submerged boulders, pilings, caustics & fish!
          float waterSurfaceDist = linearizeDepth(gl_FragCoord.z);
          vec2 refractOffset = N.xz * 0.058 * smoothstep(0.02, 0.45, vBedDepth);
          vec2 refractedUV = clamp(screenUV + refractOffset, 0.002, 0.998);

          float rawRefractDepth = texture2D(uDepthMap, refractedUV).x;
          float refractedDist = linearizeDepth(rawRefractDepth);
          if (refractedDist < waterSurfaceDist - 0.02) {
            refractedUV = screenUV;
            rawRefractDepth = texture2D(uDepthMap, screenUV).x;
            refractedDist = linearizeDepth(rawRefractDepth);
          }

          vec3 underwaterCol = texture2D(uRefractionMap, refractedUV).rgb;
          float opticalThickness = max(0.0, refractedDist - waterSurfaceDist);
          float depthMeters = min(opticalThickness * 0.65, max(0.05, vBedDepth * 1.15));

          // Jewel-clear emerald-cerulean transmittance (keeps caustics & boulders vivid, NOT milky!)
          vec3 transmittance = exp(-depthMeters * vec3(0.46, 0.14, 0.11));
          vec3 scatterMedium = mix(uShallowColor, uDeepColor, clamp(depthMeters / 3.4, 0.0, 1.0));
          vec3 col = mix(scatterMedium, underwaterCol, clamp(transmittance * 0.88 + 0.06, 0.0, 0.96));

          // Delicate grazing sky reflection (kept subtle <= 0.18 so water stays crystal clear!)
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
          col = mix(col, uSkyReflectColor, clamp(fresnel * 0.36, 0.0, 0.18));

          // Signature delicate pin-prick white dancing sun-glint flecks (bottom-right of final_step_137.png!)
          vec2 capSlope = slope + vec2(
            cos(dot(xz, vec2(6.4, 4.1)) + uTime * 3.6) * 0.055,
            sin(dot(xz, vec2(-5.2, 6.8)) - uTime * 4.1) * 0.055
          );
          vec3 Nglint = normalize(vec3(-capSlope.x * 2.6, 1.0, -capSlope.y * 2.6));
          vec3 glintSunDir = normalize(vec3(0.48, 0.72, -0.50));
          vec3 H = normalize(glintSunDir + V);
          float ndh = max(dot(Nglint, H), 0.0);
          float specSoft = pow(max(dot(N, H), 0.0), 140.0) * 0.22;
          float specFleck = smoothstep(0.9968, 0.9992, ndh) * 0.88;
          float sunZone = smoothstep(-4.0, 8.0, xz.x * 0.7 + xz.y * 0.7);
          col += uSunColor * (specSoft + specFleck * (0.25 + 0.75 * sunZone)) * uSunSparkleStrength;

          // Warm golden lantern reflections shimmering across 3D waves at Dusk/Night/Dawn
          float dBoat = length(xz - uBoatLanternPos.xz);
          float boatGlow = exp(-(dBoat * dBoat) / 14.0) * uLanternStrength;
          float dDock = length(xz - uDockLanternPos.xz);
          float dockGlow = exp(-(dDock * dDock) / 13.0) * uLanternStrength * 0.85;
          float waveGlint = 0.78 + 0.45 * clamp(dot(N, normalize(vec3(0.2, 1.0, 0.3))), 0.0, 1.0);
          col += vec3(1.0, 0.78, 0.42) * (boatGlow + dockGlow) * 0.38 * waveGlint;

          // Subtle wake crest highlight + crisp white scalloped shoreline foam
          float wakeCrest = smoothstep(0.32, 0.80, abs(simData.r)) * 0.32;
          float scallop = 0.055 * sin(atan(xz.y, xz.x) * 28.0 + uTime * 1.8);
          float shoreFoam = smoothstep(0.32 + scallop, 0.08 + scallop, vBedDepth);
          col = mix(col, vec3(0.97, 0.99, 1.0), clamp(shoreFoam * 0.95 + wakeCrest, 0.0, 0.96));

          float edgeAlpha = smoothstep(-0.02, 0.05, vBedDepth);
          gl_FragColor = vec4(col, edgeAlpha);
        }
      `
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0;
    mesh.renderOrder = 4;
    return mesh;
  }

  private createFireflies(): { points: THREE.Points; mat: THREE.PointsMaterial } {
    const count = 90;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 32;
      positions[i * 3 + 1] = 0.35 + Math.random() * 3.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 28;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const mat = new THREE.PointsMaterial({
      size: 0.42,
      map: this.createHaloTexture(255, 242, 185),
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const points = new THREE.Points(geo, mat);
    points.renderOrder = 8;
    return { points, mat };
  }

  private createRainSystem(): { lines: THREE.LineSegments; mat: THREE.LineBasicMaterial } {
    const dropCount = 360;
    const positions = new Float32Array(dropCount * 6);
    for (let i = 0; i < dropCount; i++) {
      const x = (Math.random() - 0.5) * 42;
      const y = Math.random() * 18;
      const z = (Math.random() - 0.5) * 42;
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x - 0.24;
      positions[i * 6 + 4] = y - 1.35;
      positions[i * 6 + 5] = z + 0.1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xdbeaf2,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.visible = false;
    lines.renderOrder = 9;
    return { lines, mat };
  }

  private createCastReticle(): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const outer = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.51, 40), mat);
    outer.rotation.x = -Math.PI / 2;
    g.add(outer);

    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.055, 16), mat);
    inner.rotation.x = -Math.PI / 2;
    g.add(inner);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.14), mat);
      tick.rotation.x = -Math.PI / 2;
      tick.rotation.z = a;
      tick.position.set(Math.sin(a) * 0.36, 0.002, Math.cos(a) * 0.36);
      g.add(tick);
    }

    g.visible = false;
    g.renderOrder = 7;
    return g;
  }

  public update(dt: number, elapsed: number, boatLanternWorldPos: THREE.Vector3): void {
    this.waterUniforms.uTime.value = elapsed;
    this.waterfallUniforms.uTime.value = elapsed;
    this.underwaterUniforms.uTime.value = elapsed;
    (this.waterUniforms.uBoatLanternPos.value as THREE.Vector3).copy(boatLanternWorldPos);
    this.underwaterUniforms.uBoatLightPos.value.copy(boatLanternWorldPos);

    this.waterfallWaveTimer -= dt;
    if (this.waterfallWaveTimer <= 0) {
      this.waterfallWaveTimer = 0.16;
      this.waveSim.addWorldImpulse(
        10.05 + (Math.random() - 0.5) * 1.5,
        -6.85 + (Math.random() - 0.5) * 1.3,
        1.05,
        (Math.random() - 0.46) * 0.32
      );
    }

    this.waterfallRingTimer -= dt;
    if (this.waterfallRingTimer <= 0) {
      this.waterfallRingTimer = 0.44;
      this.vfx.spawnDashedRing(
        9.95 + (Math.random() - 0.5) * 0.9,
        -6.65 + (Math.random() - 0.5) * 0.7,
        1.25,
        4.35,
        2.35,
        0.48,
        22
      );
    }

    const target = PRESETS[this.currentTod];
    const lerpRate = Math.min(1, dt * 2.4);

    // Sync waterfall shading & spray particles with active time-of-day and weather
    const wfLightTarget =
      (this.currentTod === 'starlight'
        ? 0.42
        : this.currentTod === 'golden'
          ? 0.86
          : this.currentTod === 'dawn'
            ? 0.82
            : 1.0) * (this.currentWeather === 'rain' ? 0.86 : 1.0);
    this.waterfallUniforms.uLightScale.value +=
      (wfLightTarget - this.waterfallUniforms.uLightScale.value) * lerpRate;
    (this.waterfallUniforms.uWaterDeep.value as THREE.Color).lerp(target.deepWater, lerpRate);
    (this.waterfallUniforms.uWaterBright.value as THREE.Color).lerp(target.shallowWater, lerpRate);
    this.tmpFoamTarget.setHex(
      this.currentTod === 'golden'
        ? 0xfff1dc
        : this.currentTod === 'dawn'
          ? 0xf6eef5
          : this.currentTod === 'starlight'
            ? 0xcce2f2
            : 0xf2fbff
    );
    (this.waterfallUniforms.uFoamColor.value as THREE.Color).lerp(this.tmpFoamTarget, lerpRate);

    const activeFoamCol = this.waterfallUniforms.uFoamColor.value as THREE.Color;
    const activeWfLight = this.waterfallUniforms.uLightScale.value as number;

    // Animate 3D waterfall spray droplets under gravity (zero per-frame allocations)
    const clampedDt = Math.min(dt, 0.05);
    for (const drop of this.wfSprayDrops) {
      drop.age += clampedDt;
      if (drop.age >= drop.maxAge || drop.pos.y < -0.08) {
        this.resetWaterfallDrop(drop, false);
      }
      drop.vel.y -= 9.8 * clampedDt;
      drop.pos.addScaledVector(drop.vel, clampedDt);
      drop.mesh.position.copy(drop.pos);

      const spd = drop.vel.length();
      if (spd > 0.05) {
        this.tmpDirVec.copy(drop.vel).divideScalar(spd);
        drop.mesh.quaternion.setFromUnitVectors(this.tmpUpVec, this.tmpDirVec);
      }
      const lifeRatio = drop.age / drop.maxAge;
      const fade = Math.sin(lifeRatio * Math.PI);
      const stretch = THREE.MathUtils.clamp(0.65 + spd * 0.22, 0.7, 2.1);
      drop.mesh.scale.set(
        drop.baseScale * 0.85,
        drop.baseScale * stretch,
        drop.baseScale * 0.85
      );
      drop.mat.opacity = fade * 0.78;
      drop.mat.color.copy(activeFoamCol).multiplyScalar(activeWfLight);
    }

    // Animate rising & drifting waterfall mist clouds
    for (const m of this.wfMistSprites) {
      const cyc = (elapsed * m.speed + m.phase) % 1.0;
      const arch = Math.sin(cyc * Math.PI);
      m.sprite.position.set(
        m.basePos.x + Math.sin(elapsed * 0.9 + m.phase) * 0.28,
        m.basePos.y + cyc * 0.88,
        m.basePos.z + cyc * 0.95
      );
      const grow = 0.82 + cyc * 0.62;
      m.sprite.scale.set(m.baseScaleX * grow, m.baseScaleY * grow, 1);
      m.mat.opacity = arch * 0.28;
      m.mat.color.copy(activeFoamCol).multiplyScalar(activeWfLight);
    }

    (this.scene.background as THREE.Color).lerp(target.skyColor, lerpRate);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.lerp(target.fogColor, lerpRate);
    const rainFogBoost = this.currentWeather === 'rain' ? 0.0038 : 0;
    fog.density += (target.fogDensity + rainFogBoost - fog.density) * lerpRate;

    this.sunLight.color.lerp(target.sunColor, lerpRate);
    const rainDim = this.currentWeather === 'rain' ? 0.78 : 1.0;
    this.sunLight.intensity += (target.sunIntensity * rainDim - this.sunLight.intensity) * lerpRate;
    this.sunLight.position.lerp(target.sunPos, lerpRate);

    this.hemiLight.color.lerp(target.hemiSky, lerpRate);
    this.hemiLight.groundColor.lerp(target.hemiGround, lerpRate);
    this.hemiLight.intensity += (target.hemiIntensity - this.hemiLight.intensity) * lerpRate;

    (this.waterUniforms.uShallowColor.value as THREE.Color).lerp(target.shallowWater, lerpRate);
    (this.waterUniforms.uDeepColor.value as THREE.Color).lerp(target.deepWater, lerpRate);
    (this.waterUniforms.uSkyReflectColor.value as THREE.Color).lerp(target.skyReflectColor, lerpRate);
    this.underwaterUniforms.uWaterTint.value.lerp(target.shallowWater, lerpRate);
    this.underwaterUniforms.uDeepTint.value.lerp(target.deepWater, lerpRate);

    (this.waterUniforms.uSunColor.value as THREE.Color).lerp(target.sunColor, lerpRate);
    (this.waterUniforms.uSunDir.value as THREE.Vector3).copy(this.sunLight.position).normalize();

    const sparkleRainMul = this.currentWeather === 'rain' ? 0.25 : 1.0;
    this.waterUniforms.uSunSparkleStrength.value +=
      (target.sunSparkleStrength * sparkleRainMul - this.waterUniforms.uSunSparkleStrength.value) *
      lerpRate;
    this.underwaterUniforms.uCausticIntensity.value +=
      (target.causticStrength * rainDim - this.underwaterUniforms.uCausticIntensity.value) * lerpRate;
    this.waterUniforms.uLanternStrength.value +=
      (target.lanternStrength - this.waterUniforms.uLanternStrength.value) * lerpRate;
    this.underwaterUniforms.uBoatLightStrength.value = this.waterUniforms.uLanternStrength.value;

    const lStr = this.waterUniforms.uLanternStrength.value;
    this.boathouseLantern.intensity = lStr * 1.15;
    if (this.boathouseHalo) {
      (this.boathouseHalo.material as THREE.SpriteMaterial).opacity = Math.min(0.68, lStr * 0.32);
    }

    const winLit = Math.min(1, lStr * 0.68);
    this.boathouseWindowMat.color.setRGB(
      0.85 + winLit * 0.15,
      0.87 + winLit * 0.03,
      0.74 - winLit * 0.16
    );

    for (const frond of this.willowFronds) {
      const ph = frond.userData.phase as number;
      frond.rotation.z = Math.sin(elapsed * 1.35 + ph) * 0.08;
      frond.rotation.x = Math.cos(elapsed * 1.05 + ph) * 0.035;
    }
    for (const reed of this.underwaterReeds) {
      reed.rotation.z = Math.sin(elapsed * 1.6 + (reed.userData.phase as number)) * 0.13;
    }
    for (const pad of this.lilyPads) {
      const ph = pad.userData.phase as number;
      pad.position.y = (pad.userData.baseY as number) + Math.sin(elapsed * 1.4 + ph) * 0.008;
      pad.rotation.z = Math.sin(elapsed * 1.1 + ph) * 0.025;
    }

    this.fireflyMat.opacity += (target.fireflyAlpha * 0.85 - this.fireflyMat.opacity) * lerpRate;
    const ffPos = this.fireflies.geometry.attributes.position as THREE.BufferAttribute;
    const ffPhase = this.fireflies.geometry.attributes.aPhase as THREE.BufferAttribute;
    for (let i = 0; i < ffPos.count; i++) {
      const ph = ffPhase.getX(i);
      const y = ffPos.getY(i) + Math.sin(elapsed * 1.4 + ph) * 0.004;
      const x = ffPos.getX(i) + Math.cos(elapsed * 0.7 + ph) * 0.005;
      ffPos.setXY(i, x, y);
    }
    ffPos.needsUpdate = true;

    const targetRainOpacity = this.currentWeather === 'rain' ? 0.4 : 0.0;
    this.rainMat.opacity += (targetRainOpacity - this.rainMat.opacity) * Math.min(1, dt * 4);
    this.rainLines.visible = this.rainMat.opacity > 0.01;

    if (this.rainLines.visible) {
      const rPos = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      const fallDist = dt * 21.0;
      const windX = -dt * 3.6;
      for (let i = 0; i < rPos.count; i += 2) {
        let x1 = rPos.getX(i) + windX;
        let y1 = rPos.getY(i) - fallDist;
        let z1 = rPos.getZ(i);
        if (y1 < 0) {
          x1 = boatLanternWorldPos.x + (Math.random() - 0.5) * 38;
          y1 = 15 + Math.random() * 5;
          z1 = boatLanternWorldPos.z + (Math.random() - 0.5) * 38;
        }
        rPos.setXYZ(i, x1, y1, z1);
        rPos.setXYZ(i + 1, x1 - 0.24, y1 - 1.35, z1 + 0.1);
      }
      rPos.needsUpdate = true;

      this.rainDropTimer -= dt;
      if (this.rainDropTimer <= 0) {
        this.rainDropTimer = 0.07;
        const rx = boatLanternWorldPos.x + (Math.random() - 0.5) * 24;
        const rz = boatLanternWorldPos.z + (Math.random() - 0.5) * 24;
        if (this.getBedHeight(rx, rz) < -0.3) {
          this.vfx.spawnDashedRing(rx, rz, 0.1, 0.72, 0.9, 0.42, 10);
          this.waveSim.addWorldImpulse(rx, rz, 0.42, -0.14);
        }
      }
    }

    if (this.castReticle.visible) {
      const pulse = 1 + Math.sin(elapsed * 4.2) * 0.05;
      this.castReticle.scale.set(pulse, 1, pulse);
    }
  }
}
