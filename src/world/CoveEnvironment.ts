import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
    lanternStrength: 0.52,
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
    lanternStrength: 0.95,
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
    lanternStrength: 0.38,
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
  private isletHalo!: THREE.Sprite;
  private pierHalo!: THREE.Sprite;
  private campfireLight!: THREE.PointLight;
  private campfireHalo!: THREE.Sprite;
  private campfireFlames: THREE.Mesh[] = [];
  private mooredDinghy?: THREE.Group;
  private boathouseWindowMat: THREE.MeshBasicMaterial;
  private shoreLanternGlassMat = new THREE.MeshBasicMaterial({
    color: 0xc8b59a,
    transparent: true,
    opacity: 0.65
  });
  private sunOffset = new THREE.Vector3();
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
  private aboveWaterGroup = new THREE.Group();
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
    this.group.add(this.aboveWaterGroup);

    const rtW = Math.max(2, Math.floor(window.innerWidth * 0.5));
    const rtH = Math.max(2, Math.floor(window.innerHeight * 0.5));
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

    this.sunOffset.copy(initP.sunPos);
    this.sunLight = new THREE.DirectionalLight(initP.sunColor.getHex(), initP.sunIntensity);
    this.sunLight.position.copy(initP.sunPos);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 110;
    const d = 36;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.024;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.boathouseLantern = new THREE.PointLight(0xffa94d, initP.lanternStrength, 10.5, 2.0);
    this.campfireLight = new THREE.PointLight(0xff7b29, 0, 10.0, 2.0);
    this.scene.add(this.campfireLight);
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
    this.buildEastPineIslet();
    this.buildSouthwestFishingPier();
    this.buildSoutheastCampsite();
    this.buildSubmergedBouldersAndProps();
    this.buildLilyPads();

    this.waterUniforms = {
      uTime: { value: 0 },
      uRefractionMap: { value: this.refractionRT.texture },
      uDepthMap: { value: this.refractionRT.depthTexture },
      uWaveSimMap: { value: this.waveSim.texture },
      uWaveDomainSize: { value: WAVE_DOMAIN_SIZE },
      uCameraNear: { value: 0.5 },
      uCameraFar: { value: 240.0 },
      uShallowColor: { value: initP.shallowWater.clone() },
      uDeepColor: { value: initP.deepWater.clone() },
      uSkyReflectColor: { value: initP.skyReflectColor.clone() },
      uSunDir: { value: initP.sunPos.clone().normalize() },
      uSunColor: { value: initP.sunColor.clone() },
      uSunSparkleStrength: { value: initP.sunSparkleStrength },
      uBoatLanternPos: { value: new THREE.Vector3(0, 0.8, 0) },
      uDockLanternPos: { value: new THREE.Vector3(-9.9, 2.3, -5.8) },
      uIsletLanternPos: { value: new THREE.Vector3(11.6, 1.9, 3.2) },
      uPierLanternPos: { value: new THREE.Vector3(-20.4, 1.9, 11.8) },
      uLanternStrength: { value: initP.lanternStrength }
    };
    this.waterMesh = this.createWaterMesh();
    this.group.add(this.waterMesh);

    const ff = this.createFireflies();
    this.fireflies = ff.points;
    this.fireflyMat = ff.mat;
    this.aboveWaterGroup.add(this.fireflies);

    const rn = this.createRainSystem();
    this.rainLines = rn.lines;
    this.rainMat = rn.mat;
    this.aboveWaterGroup.add(this.rainLines);

    this.castReticle = this.createCastReticle();
    this.group.add(this.castReticle);
  }

  public setSize(width: number, height: number, _dpr: number): void {
    const rtW = Math.max(2, Math.floor(width * 0.5));
    const rtH = Math.max(2, Math.floor(height * 0.5));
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
    this.aboveWaterGroup.visible = false;
    const reticleWasVisible = this.castReticle.visible;
    this.castReticle.visible = false;

    renderer.setRenderTarget(this.refractionRT);
    renderer.clear();
    renderer.render(scene, camera);

    this.waterMesh.visible = true;
    this.vfx.group.visible = true;
    this.waterfallSurfaceFXGroup.visible = true;
    this.aboveWaterGroup.visible = true;
    this.castReticle.visible = reticleWasVisible;
    renderer.setRenderTarget(prevTarget);
  }

  private batchStaticMeshes(container: THREE.Group): void {
    container.updateMatrixWorld(true);
    const invRoot = container.matrixWorld.clone().invert();
    const buckets = new Map<
      string,
      {
        mat: THREE.Material;
        cast: boolean;
        receive: boolean;
        geos: THREE.BufferGeometry[];
      }
    >();

    container.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const mat = mesh.material as THREE.Material;
        const key = `${mat.uuid}_${mesh.castShadow ? 1 : 0}_${mesh.receiveShadow ? 1 : 0}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            mat,
            cast: mesh.castShadow,
            receive: mesh.receiveShadow,
            geos: []
          };
          buckets.set(key, bucket);
        }

        const relMat = invRoot.clone().multiply(mesh.matrixWorld);
        let g = mesh.geometry.clone();
        if (g.index) g = g.toNonIndexed();
        g.applyMatrix4(relMat);

        const hasMap = Boolean((mat as THREE.MeshStandardMaterial).map);
        for (const attrName of Object.keys(g.attributes)) {
          if (attrName !== 'position' && attrName !== 'normal' && !(hasMap && attrName === 'uv')) {
            g.deleteAttribute(attrName);
          }
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        if (hasMap && !g.attributes.uv) {
          g.setAttribute(
            'uv',
            new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)
          );
        }
        bucket.geos.push(g);
      }
    });

    container.clear();
    for (const bucket of buckets.values()) {
      if (bucket.geos.length === 0) continue;
      const merged = mergeGeometries(bucket.geos, false);
      bucket.geos.forEach((g) => g.dispose());
      const batchedMesh = new THREE.Mesh(merged, bucket.mat);
      batchedMesh.castShadow = bucket.cast;
      batchedMesh.receiveShadow = bucket.receive;
      container.add(batchedMesh);
    }
  }

  public getShoreRadius(ang: number): number {
    return (
      35.5 +
      Math.sin(ang * 2.0 - 0.45) * 4.2 +
      Math.cos(ang * 3.0 + 0.75) * 3.1 +
      Math.sin(ang * 5.0 - 1.1) * 1.6
    );
  }

  private getShoreWorldPoint(ang: number, radialOffset = 0): [number, number] {
    const r0 = this.getShoreRadius(ang) + radialOffset;
    const x0 = (r0 / 0.92) * Math.cos(ang);
    const z0 = (r0 / 0.96) * Math.sin(ang);
    const refinedAng = Math.atan2(z0, x0);
    const r = this.getShoreRadius(refinedAng) + radialOffset;
    return [(r / 0.92) * Math.cos(ang), (r / 0.96) * Math.sin(ang)];
  }

  public getBedHeight(x: number, z: number): number {
    const ang = Math.atan2(z, x);
    const shoreRadius = this.getShoreRadius(ang);
    const dist = Math.hypot(x * 0.92, z * 0.96);

    let h = -2.25;

    // Deep Sanctuary Abyss in the Southeast / South basin
    const dSanctuary = Math.hypot(x - 7.5, z - 16.5);
    h -= Math.exp(-(dSanctuary * dSanctuary) / 140) * 2.35;

    // Winding Central Deep Channel from NW past the Islet to South Bay
    const dChannelA = Math.hypot(x + 2.5, z - 1.5);
    h -= Math.exp(-(dChannelA * dChannelA) / 135) * 1.15;
    const dChannelB = Math.hypot(x - 4.5, z - 9.5);
    h -= Math.exp(-(dChannelB * dChannelB) / 120) * 1.1;

    // Northeast Waterfall plunge basin carved deep right in front of the NE cliff canyon
    const dWfPlunge = Math.hypot(x - 26.2, z + 19.6);
    h -= Math.exp(-(dWfPlunge * dWfPlunge) / 72) * 2.15;

    // Lush shallow Southwest Reed & Sandbar Bay
    const dSWShoal = Math.hypot(x + 17.5, z - 11.5);
    h += Math.exp(-(dSWShoal * dSWShoal) / 125) * 1.05;

    // Northwest Weeping Willow & Boathouse headland shelf
    const dWillowPoint = Math.hypot((x + 18.2) * 0.95, (z + 9.2) * 1.05);
    h += Math.exp(-(dWillowPoint * dWillowPoint) / 18.5) * 3.05;

    // Scenic Mid-Lake East Windswept Pine Islet (creates natural sandy shoal + shoreline foam ring!)
    const dIslet = Math.hypot((x - 14.5) * 0.95, (z - 5.2) * 1.05);
    h += Math.exp(-(dIslet * dIslet) / 17.5) * 3.25;

    // Outer multi-bay sandy beach sloping into rolling green meadows & pine hills
    if (dist > shoreRadius - 5.2) {
      const t = THREE.MathUtils.clamp((dist - (shoreRadius - 5.2)) / 5.2, 0, 3.2);
      const bankH = -1.65 + t * t * 1.65;
      const hillUndulation =
        t > 1.0 ? (Math.sin(x * 0.11 + 0.6) * Math.cos(z * 0.11 - 0.4) + 1.0) * (t - 1.0) * 0.65 : 0;
      h = Math.max(h, Math.min(4.2, bankH + hillUndulation));
    }

    return h;
  }

  public getZoneAt(x: number, z: number): CoveZone {
    if (Math.hypot(x - 26.5, z + 20.0) < 15.0) {
      return 'Waterfall & Stones';
    }
    if (Math.hypot(x - 7.5, z - 16.5) < 12.0 || (z > 13.5 && x > -2.0)) {
      return 'Sanctuary Depths';
    }
    if (
      x < -9.5 ||
      Math.hypot(x - 14.5, z - 5.2) < 7.8 ||
      Math.hypot(x + 17.5, z - 11.5) < 9.5 ||
      this.getBedHeight(x, z) > -1.45
    ) {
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
    const geo = new THREE.PlaneGeometry(164, 164, 148, 148);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors: number[] = [];
    const cHighHill = new THREE.Color(0x5b9449);
    const cMeadowBright = new THREE.Color(0x88bd66);
    const cMeadowBank = new THREE.Color(0x6ea354);
    const cWetSand = new THREE.Color(0xb8ad8e);
    const cSandShelf = new THREE.Color(0x478591);
    const cMidBed = new THREE.Color(0x286778);
    const cDeepBed = new THREE.Color(0x133e50);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const baseH = this.getBedHeight(x, z);
      const n = (fbm3D(x * 0.16, 0, z * 0.16, 3) - 0.5) * 0.28;
      const y = baseH + (baseH > 0.08 ? n * 0.42 : n);
      pos.setY(i, y);

      if (y > 1.35) {
        tmp.copy(cMeadowBright).lerp(cHighHill, Math.min(1, (y - 1.35) / 2.2));
      } else if (y > 0.24) {
        tmp.copy(cMeadowBank).lerp(cMeadowBright, Math.min(1, (y - 0.24) / 0.95));
      } else if (y > -0.02) {
        // Realistic sandy/pebbly shoreline beach margin between water and grass
        tmp.copy(cWetSand).lerp(cMeadowBank, (y + 0.02) / 0.26);
      } else if (y > -0.32) {
        tmp.copy(cSandShelf).lerp(cWetSand, (y + 0.32) / 0.3);
      } else if (y > -2.05) {
        tmp.copy(cSandShelf).lerp(cMidBed, (-y - 0.32) / 1.73);
      } else {
        tmp.copy(cMidBed).lerp(cDeepBed, Math.min(1, (-y - 2.05) / 2.4));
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

  private createPineTree(height: number, seed: number): THREE.Group {
    const g = new THREE.Group();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x543e2e, roughness: 0.9, flatShading: true });
    const needleDark = new THREE.MeshStandardMaterial({ color: 0x3b7548, roughness: 0.84, flatShading: true });
    const needleMid = new THREE.MeshStandardMaterial({ color: 0x4b8a55, roughness: 0.84, flatShading: true });

    const trunkH = height * 0.38;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, trunkH, 7), trunkMat);
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    g.add(trunk);

    const tiers = 4;
    for (let t = 0; t < tiers; t++) {
      const ratio = t / (tiers - 1);
      const coneR = height * (0.34 - ratio * 0.18);
      const coneH = height * (0.34 - ratio * 0.06);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(coneR, coneH, 8),
        t % 2 === 0 ? needleDark : needleMid
      );
      cone.position.y = trunkH * 0.72 + t * (height * 0.19);
      cone.rotation.y = seed + t * 0.65;
      cone.castShadow = true;
      cone.receiveShadow = true;
      g.add(cone);
    }
    return g;
  }

  private createBirchTree(height: number, seed: number): THREE.Group {
    const g = new THREE.Group();
    const birchBarkMat = new THREE.MeshStandardMaterial({ color: 0xe6e3d8, roughness: 0.78 });
    const knotMat = new THREE.MeshStandardMaterial({ color: 0x3a3833, roughness: 0.9 });
    const leafGoldGreen = new THREE.MeshStandardMaterial({
      color: seed % 2 === 0 ? 0x82c25f : 0x99c958,
      roughness: 0.8,
      flatShading: true
    });

    const trunkH = height * 0.62;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.17, trunkH, 7), birchBarkMat);
    trunk.position.y = trunkH * 0.5;
    trunk.rotation.z = Math.sin(seed) * 0.06;
    trunk.castShadow = true;
    g.add(trunk);

    for (let k = 0; k < 4; k++) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.15, 0.08, 7), knotMat);
      band.position.y = 0.45 + k * (trunkH * 0.2);
      g.add(band);
    }

    const crowns: [number, number, number, number][] = [
      [0, trunkH + 0.35, 0, height * 0.28],
      [0.45, trunkH - 0.1, 0.3, height * 0.21],
      [-0.42, trunkH + 0.05, -0.25, height * 0.22]
    ];
    crowns.forEach(([cx, cy, cz, cr]) => {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(cr, 1), leafGoldGreen);
      puff.position.set(cx, cy, cz);
      puff.scale.y = 0.82;
      puff.castShadow = true;
      g.add(puff);
    });
    return g;
  }

  private buildShorelineFloraAndLogs(): void {
    const floraRoot = new THREE.Group();
    this.aboveWaterGroup.add(floraRoot);

    const stalkMat = new THREE.MeshStandardMaterial({ color: 0x4e8645, roughness: 0.85 });
    const cattailHeadMat = new THREE.MeshStandardMaterial({ color: 0x69452c, roughness: 0.9 });
    const logBarkMat = new THREE.MeshStandardMaterial({ color: 0x6d695e, roughness: 0.9, flatShading: true });
    const logEndMat = new THREE.MeshStandardMaterial({ color: 0x45413a, roughness: 0.92 });
    const rockTex = createPainterlyRockTexture();
    const shoreRockMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      color: 0x869e9c,
      roughness: 0.78,
      flatShading: true
    });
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
    const flowerColors = [0xf6e06d, 0xf2a7c3, 0xb8a4f2, 0xffffff];
    const flowerMats = flowerColors.map(
      (col) => new THREE.MeshBasicMaterial({ color: col })
    );

    // 1. Lush Cattail & Bullrush Stands along shallow bays & marsh margins
    const cattailAngles = [
      -2.75, -2.42, -2.05, -1.68, -1.35, -0.98, 0.15, 0.48,
      1.05, 1.42, 1.88, 2.22, 2.48, 2.72, 2.95, -3.02
    ];
    cattailAngles.forEach((ang, idx) => {
      for (let s = 0; s < 7; s++) {
        const a = ang + (s - 3) * 0.018;
        const [cx, cz] = this.getShoreWorldPoint(a, -0.55 + (s % 3) * 0.42);
        const cy = this.getBedHeight(cx, cz);
        if (cy < -0.35 || cy > 0.65) continue;

        const h = 1.35 + (s % 3) * 0.3;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.038, h, 5), stalkMat);
        stalk.position.set(cx, Math.max(-0.08, cy) + h * 0.5, cz);
        stalk.rotation.z = ((s + idx) % 3 - 1) * 0.09;
        floraRoot.add(stalk);

        if (s % 2 === 0) {
          const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.25, 3, 5), cattailHeadMat);
          head.position.set(cx, Math.max(-0.08, cy) + h * 0.78, cz);
          head.rotation.z = stalk.rotation.z;
          floraRoot.add(head);
        }
      }
    });

    // 2. Half-submerged Driftwood Logs & Fallen Shoreline Timbers
    const logSpecs: [number, number, number][] = [
      [-1.95, -0.8, 0.35],
      [2.35, -1.4, 1.12],
      [2.82, -0.6, -0.45],
      [1.25, -0.5, 1.65],
      [-0.22, -0.9, 0.85]
    ];
    logSpecs.forEach(([ang, offset, rotY]) => {
      const [lx, lz] = this.getShoreWorldPoint(ang, offset);
      const ly = Math.max(-0.06, this.getBedHeight(lx, lz));
      const logGroup = new THREE.Group();
      logGroup.position.set(lx, ly + 0.18, lz);
      logGroup.rotation.y = rotY;
      logGroup.rotation.z = 0.06;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 2.8, 7), logBarkMat);
      body.rotation.z = Math.PI / 2;
      body.castShadow = true;
      const hollow = new THREE.Mesh(new THREE.CircleGeometry(0.22, 7), logEndMat);
      hollow.rotation.y = Math.PI / 2;
      hollow.position.x = 1.41;
      logGroup.add(body, hollow);
      floraRoot.add(logGroup);
    });

    // 3. Natural Shoreline Boulders & Pebble Clusters around the lake rim
    for (let b = 0; b < 22; b++) {
      const ang = (b / 22) * Math.PI * 2 + 0.13;
      if (Math.abs(ang + 0.65) < 0.28) continue;
      const [rx, rz] = this.getShoreWorldPoint(ang, (b % 3 - 1) * 0.85);
      const ry = this.getBedHeight(rx, rz);
      const scaleX = 0.75 + (b % 4) * 0.38;
      const scaleY = 0.45 + (b % 3) * 0.24;
      const rockGeo = this.createSculptedRockGeo(
        scaleX,
        scaleY,
        scaleX * 0.88,
        b * 2.3 + 5,
        'horizontal',
        0.05,
        false,
        2
      );
      const rock = new THREE.Mesh(rockGeo, shoreRockMat);
      rock.position.set(rx, ry + scaleY * 0.25, rz);
      rock.rotation.y = b * 0.9;
      rock.castShadow = true;
      rock.receiveShadow = true;
      floraRoot.add(rock);
    }

    // 4. Layered Conifer Pines, Silver Birches & Meadow Trees framing the expanded lake
    for (let t = 0; t < 38; t++) {
      const ang = (t / 38) * Math.PI * 2 + (t % 2) * 0.04;
      if (Math.abs(ang + 0.66) < 0.22) continue;
      const inland = 3.2 + (t % 5) * 2.6;
      const [tx, tz] = this.getShoreWorldPoint(ang, inland);
      const ty = Math.max(0.2, this.getBedHeight(tx, tz));

      if (t % 3 === 0) {
        const pine = this.createPineTree(4.6 + (t % 4) * 0.95, t * 1.3);
        pine.position.set(tx, ty - 0.1, tz);
        floraRoot.add(pine);
      } else if (t % 3 === 1) {
        const birch = this.createBirchTree(4.2 + (t % 3) * 0.75, t);
        birch.position.set(tx, ty - 0.08, tz);
        floraRoot.add(birch);
      } else {
        const rad = 2.0 + (t % 3) * 0.55;
        const puff = new THREE.Mesh(
          new THREE.IcosahedronGeometry(rad, 1),
          t % 2 === 0 ? treeMat1 : treeMat2
        );
        puff.position.set(tx, ty + rad * 0.68, tz);
        puff.scale.y = 0.78;
        puff.castShadow = true;
        floraRoot.add(puff);
      }
    }

    // 5. Wildflower Meadow Patches along the sunny grassy banks
    const petalGeo = new THREE.SphereGeometry(0.085, 5, 4);
    petalGeo.scale(1, 0.55, 1);
    for (let f = 0; f < 28; f++) {
      const ang = (f / 28) * Math.PI * 2 + 0.21;
      const [fx, fz] = this.getShoreWorldPoint(ang, 1.8 + (f % 4) * 1.4);
      const fy = this.getBedHeight(fx, fz);
      if (fy < 0.25) continue;
      const mat = flowerMats[f % flowerMats.length];
      for (let p = 0; p < 6; p++) {
        const px = fx + Math.cos(p * 1.4 + f) * (0.35 + (p % 3) * 0.28);
        const pz = fz + Math.sin(p * 1.7 + f) * (0.35 + (p % 3) * 0.28);
        const py = this.getBedHeight(px, pz);
        const blossom = new THREE.Mesh(petalGeo, mat);
        blossom.position.set(px, py + 0.08, pz);
        floraRoot.add(blossom);
      }
    }

    // Collapse ~750 perimeter flora/tree/rock/flower meshes into ~14 static batched draw calls!
    this.batchStaticMeshes(floraRoot);
  }

  /**
   * Tall-Piling Olive-Cedar Boathouse & Slatted Plank Dock matching final_step_137.png!
   */
  private buildBoathouseAndDock(): void {
    const bhGroup = new THREE.Group();
    bhGroup.position.set(-10.8, 0, -8.2);
    bhGroup.rotation.y = 0.18;
    bhGroup.scale.setScalar(0.86);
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
      new THREE.SphereGeometry(0.14, 10, 10),
      this.shoreLanternGlassMat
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

    this.boathouseLantern.position.set(-8.42, 2.52, -5.22);
    this.scene.add(this.boathouseLantern);

    // Realistic Moored Spare Wooden Dinghy gently bobbing alongside the dock + mooring rope!
    const dinghy = new THREE.Group();
    dinghy.position.set(3.25, 0.08, 2.45);
    dinghy.rotation.y = 0.28;
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x8d5a3b, roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.72 });
    const hullBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.48, 0.42, 12), hullMat);
    hullBottom.scale.set(0.88, 1, 2.15);
    hullBottom.castShadow = true;
    dinghy.add(hullBottom);
    const gunwale = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 6, 18), trimMat);
    gunwale.rotation.x = Math.PI / 2;
    gunwale.scale.set(0.88, 2.15, 1);
    gunwale.position.y = 0.2;
    dinghy.add(gunwale);
    [-0.45, 0.35].forEach((bz) => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.24), woodDeckMat);
      bench.position.set(0, 0.14, bz);
      dinghy.add(bench);
    });
    bhGroup.add(dinghy);
    this.mooredDinghy = dinghy;

    const tieRopeGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(2.1, deckY + 0.22, 3.85),
      new THREE.Vector3(2.75, 0.62, 3.4),
      new THREE.Vector3(3.15, 0.26, 3.65)
    ]);
    bhGroup.add(
      new THREE.Line(tieRopeGeo, new THREE.LineBasicMaterial({ color: 0xd4be94 }))
    );

    this.obstacles.push({ x: -10.8, z: -7.9, r: 3.6 });
    this.obstacles.push({ x: -10.2, z: -5.4, r: 2.6 });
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
    wg.position.set(-16.8, 0, -8.4);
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

    // Broad, graceful chartreuse-green hanging willow ribbon strips (batched into 2 swaying curtains = 2 draw calls instead of 68!)
    const frondGeosA: THREE.BufferGeometry[] = [];
    const frondGeosB: THREE.BufferGeometry[] = [];
    const pivotCenter = new THREE.Vector3(1.2, 5.55, 0.55);
    for (let i = 0; i < 68; i++) {
      const angle = (i / 68) * Math.PI * 2;
      const ringLayer = i % 3;
      const dist = 2.2 + ringLayer * 1.05 + Math.sin(i * 1.7) * 0.28;
      const fx = 1.2 + Math.cos(angle) * dist - pivotCenter.x;
      const fy = 5.65 - ringLayer * 0.18 - pivotCenter.y;
      const fz = 0.55 + Math.sin(angle) * dist - pivotCenter.z;
      const len = 3.8 + (i % 5) * 0.52;

      const frondGeo = new THREE.PlaneGeometry(0.28, len, 1, 3).toNonIndexed();
      frondGeo.translate(0, -len / 2, 0);
      frondGeo.rotateY(angle + 0.35);
      frondGeo.translate(fx, fy, fz);
      if (i % 2 === 0) frondGeosA.push(frondGeo);
      else frondGeosB.push(frondGeo);
    }

    [frondGeosA, frondGeosB].forEach((list, idx) => {
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      const curtain = new THREE.Mesh(merged, frondMat);
      curtain.position.copy(pivotCenter);
      curtain.userData.phase = idx * 1.8;
      wg.add(curtain);
      this.willowFronds.push(curtain);
    });

    this.obstacles.push({ x: -17.2, z: -8.6, r: 4.5 });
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
    wfGroup.position.set(28.2, 0, -21.8);
    wfGroup.rotation.y = -0.58;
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

    // Crown the upper waterfall canyon cliffs with windswept mountain pines
    const leftCliffPine = this.createPineTree(4.8, 2.1);
    leftCliffPine.position.set(-3.2, 4.65, -2.4);
    wfGroup.add(leftCliffPine);
    const rightCliffPine = this.createPineTree(5.2, 5.4);
    rightCliffPine.position.set(3.1, 4.85, -2.2);
    wfGroup.add(rightCliffPine);

    this.obstacles.push({ x: 28.0, z: -21.5, r: 5.8 });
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
   * Scenic Mid-Lake East Windswept Pine Islet + Channel Navigation Beacon
   */
  private buildEastPineIslet(): void {
    const ix = 14.5;
    const iz = 5.2;
    const isletGroup = new THREE.Group();
    isletGroup.position.set(ix, 0, iz);
    this.group.add(isletGroup);

    const rockTex = createPainterlyRockTexture();
    const rockMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      color: 0x7f9fa4,
      roughness: 0.74,
      flatShading: true
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x7cb85e,
      roughness: 0.85,
      flatShading: true
    });

    const rocks: [number, number, number, number, number, number][] = [
      [-0.6, 0.52, -0.3, 1.55, 0.85, 1.35],
      [0.95, 0.38, 0.55, 1.25, 0.68, 1.15],
      [-1.35, 0.12, 0.85, 0.85, 0.48, 0.78]
    ];
    rocks.forEach(([rx, ry, rz, sx, sy, sz], i) => {
      const rGeo = this.createSculptedRockGeo(sx, sy, sz, 31 + i * 4.1, 'horizontal', 0.06, true, 2);
      const mesh = new THREE.Mesh(rGeo, rockMat);
      mesh.position.set(rx, ry, rz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      isletGroup.add(mesh);

      const mGeo = this.createSculptedRockGeo(sx * 0.82, 0.26, sz * 0.82, 41 + i * 3, 'horizontal', 0.02, false, 2);
      const moss = new THREE.Mesh(mGeo, mossMat);
      moss.position.set(rx, ry + sy * 0.5, rz);
      isletGroup.add(moss);
    });

    // Windswept twin lakeside pines leaning slightly over the channel
    const mainPine = this.createPineTree(5.4, 3.7);
    mainPine.position.set(-0.35, 0.82, -0.25);
    mainPine.rotation.z = 0.08;
    isletGroup.add(mainPine);

    const youngPine = this.createPineTree(3.5, 8.2);
    youngPine.position.set(0.95, 0.62, 0.45);
    youngPine.rotation.z = -0.11;
    isletGroup.add(youngPine);

    // Timber Channel Navigation Beacon Post standing in the shallow NW reef of the islet
    const postMat = new THREE.MeshStandardMaterial({ color: 0x59493a, roughness: 0.88 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262b2e, roughness: 0.5, metalness: 0.45 });
    const beaconX = -2.7;
    const beaconZ = -1.7;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 2.8, 10), postMat);
    post.position.set(beaconX, 0.65, beaconZ);
    post.castShadow = true;
    isletGroup.add(post);

    const foamCollar = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.42, 20),
      new THREE.MeshBasicMaterial({
        color: 0xf7fbfb,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    foamCollar.rotation.x = -Math.PI / 2;
    foamCollar.position.set(beaconX, 0.035, beaconZ);
    isletGroup.add(foamCollar);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 8), ironMat);
    cap.position.set(beaconX, 2.18, beaconZ);
    isletGroup.add(cap);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 10, 10),
      this.shoreLanternGlassMat
    );
    bulb.position.set(beaconX, 2.02, beaconZ);
    isletGroup.add(bulb);

    this.isletHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.createHaloTexture(255, 208, 120),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.isletHalo.scale.set(2.1, 2.1, 1);
    this.isletHalo.position.set(beaconX, 2.02, beaconZ);
    isletGroup.add(this.isletHalo);

    this.obstacles.push({ x: ix, z: iz, r: 3.3 });
    this.obstacles.push({ x: ix + beaconX, z: iz + beaconZ, r: 0.75 });
  }

  /**
   * Rustic Southwest Timber Angler's Jetty jutting into the Marsh & Lily Bay
   */
  private buildSouthwestFishingPier(): void {
    const pierAng = 2.62;
    const [shoreX, shoreZ] = this.getShoreWorldPoint(pierAng, 0.6);
    const pierGroup = new THREE.Group();
    pierGroup.position.set(shoreX, 0, shoreZ);
    // Point directly inward toward lake center
    const inwardYaw = Math.atan2(-shoreX, -shoreZ);
    pierGroup.rotation.y = inwardYaw;
    this.group.add(pierGroup);

    const plankTex = createWoodPlankTexture();
    const deckMat = new THREE.MeshStandardMaterial({
      map: plankTex,
      color: 0xc8a982,
      roughness: 0.84
    });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x524234, roughness: 0.88 });
    applyUnderwaterCaustics(timberMat, this.underwaterUniforms);
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262b2e, roughness: 0.5, metalness: 0.45 });
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xf7fbfb,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const deckY = 1.05;
    const pierLen = 7.4;

    for (let i = 0; i < 18; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.1, 0.34), deckMat);
      plank.position.set(0, deckY + ((i * 3) % 2) * 0.005, i * 0.42);
      plank.castShadow = true;
      plank.receiveShadow = true;
      pierGroup.add(plank);
    }

    [-0.88, 0.88].forEach((bx) => {
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, pierLen), timberMat);
      stringer.position.set(bx, deckY - 0.12, pierLen * 0.48);
      pierGroup.add(stringer);
    });

    [1.4, 3.8, 6.8].forEach((pz, pIdx) => {
      [-0.95, 0.95].forEach((px) => {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 10), timberMat);
        piling.position.set(px, -0.55, pz);
        piling.castShadow = true;
        pierGroup.add(piling);

        if (pIdx >= 1) {
          const collar = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.36, 18), foamMat);
          collar.rotation.x = -Math.PI / 2;
          collar.position.set(px, 0.034, pz);
          pierGroup.add(collar);
        }
      });
    });

    // Angler's wooden bench, tackle bucket & resting rod at pier end
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.36), deckMat);
    benchSeat.position.set(-0.35, deckY + 0.38, 6.2);
    benchSeat.castShadow = true;
    pierGroup.add(benchSeat);
    [-0.78, 0.08].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.32), timberMat);
      leg.position.set(lx, deckY + 0.19, 6.2);
      pierGroup.add(leg);
    });

    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.14, 0.32, 10),
      new THREE.MeshStandardMaterial({ color: 0x6c8794, roughness: 0.55, metalness: 0.25 })
    );
    bucket.position.set(0.55, deckY + 0.21, 6.45);
    bucket.castShadow = true;
    pierGroup.add(bucket);

    // Warm Pier Lantern Post at pier tip
    const lPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.55, 0.12), timberMat);
    lPost.position.set(0.95, deckY + 0.78, 6.95);
    pierGroup.add(lPost);
    const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.15, 8), ironMat);
    lCap.position.set(0.95, deckY + 1.66, 6.95);
    pierGroup.add(lCap);
    const lBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 10),
      this.shoreLanternGlassMat
    );
    lBulb.position.set(0.95, deckY + 1.52, 6.95);
    pierGroup.add(lBulb);

    this.pierHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.createHaloTexture(255, 210, 125),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.pierHalo.scale.set(2.0, 2.0, 1);
    this.pierHalo.position.set(0.95, deckY + 1.52, 6.95);
    pierGroup.add(this.pierHalo);

    const tipX = shoreX + Math.sin(inwardYaw) * 6.95;
    const tipZ = shoreZ + Math.cos(inwardYaw) * 6.95;
    const midX = shoreX + Math.sin(inwardYaw) * 3.8;
    const midZ = shoreZ + Math.cos(inwardYaw) * 3.8;
    this.obstacles.push({ x: midX, z: midZ, r: 1.85 });
    this.obstacles.push({ x: tipX, z: tipZ, r: 1.85 });
  }

  /**
   * Cozy Southeast Shoreline Campsite: Canvas A-Frame Tent, Log Seat & Flickering Stone Campfire
   */
  private buildSoutheastCampsite(): void {
    const campAng = 0.74;
    const [cx, cz] = this.getShoreWorldPoint(campAng, 2.5);
    const cy = Math.max(0.28, this.getBedHeight(cx, cz));

    const campGroup = new THREE.Group();
    campGroup.position.set(cx, cy, cz);
    campGroup.rotation.y = Math.atan2(-cx, -cz) + 0.25;
    this.group.add(campGroup);

    // Canvas A-Frame Angler's Tent
    const tentMat = new THREE.MeshStandardMaterial({
      color: 0xd9cbb0,
      roughness: 0.88,
      side: THREE.DoubleSide
    });
    const tentDarkMat = new THREE.MeshStandardMaterial({ color: 0x5c4b3a, roughness: 0.9 });
    const tentShape = new THREE.Shape();
    tentShape.moveTo(-1.15, 0);
    tentShape.lineTo(1.15, 0);
    tentShape.lineTo(0, 1.55);
    tentShape.closePath();
    const tentGeo = new THREE.ExtrudeGeometry(tentShape, { depth: 2.35, bevelEnabled: false });
    const tent = new THREE.Mesh(tentGeo, tentMat);
    tent.position.set(-1.35, -0.05, -1.65);
    tent.rotation.y = 0.35;
    tent.castShadow = true;
    tent.receiveShadow = true;
    campGroup.add(tent);

    const doorFlap = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.32, 3), tentDarkMat);
    doorFlap.position.set(-0.52, 0.55, 0.52);
    doorFlap.rotation.y = 0.35;
    campGroup.add(doorFlap);

    // Split-log campfire bench
    const seatLog = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.22, 1.85, 8),
      new THREE.MeshStandardMaterial({ color: 0x6e553e, roughness: 0.9 })
    );
    seatLog.rotation.z = Math.PI / 2;
    seatLog.position.set(1.25, 0.18, -0.55);
    seatLog.rotation.y = -0.45;
    seatLog.castShadow = true;
    campGroup.add(seatLog);

    // Stone campfire ring + charred logs + flickering 3D flames
    const fireRingX = 0.65;
    const fireRingZ = 1.15;
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x687578, roughness: 0.85, flatShading: true });
    for (let s = 0; s < 9; s++) {
      const sa = (s / 9) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), stoneMat);
      stone.scale.set(1.1, 0.7, 1.0);
      stone.position.set(fireRingX + Math.cos(sa) * 0.48, 0.08, fireRingZ + Math.sin(sa) * 0.48);
      campGroup.add(stone);
    }

    for (let l = 0; l < 3; l++) {
      const fLog = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.72, 6), tentDarkMat);
      fLog.position.set(fireRingX, 0.12, fireRingZ);
      fLog.rotation.z = Math.PI / 2 - 0.28;
      fLog.rotation.y = (l / 3) * Math.PI;
      campGroup.add(fLog);
    }

    const flameColors = [0xff6b1a, 0xffa62b, 0xffe169];
    flameColors.forEach((col, fIdx) => {
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.18 - fIdx * 0.035, 0.58 + fIdx * 0.08, 6),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.88,
          depthWrite: false
        })
      );
      flame.position.set(
        fireRingX + (fIdx - 1) * 0.06,
        0.34 + fIdx * 0.04,
        fireRingZ + ((fIdx % 2) - 0.5) * 0.05
      );
      campGroup.add(flame);
      this.campfireFlames.push(flame);
    });

    this.campfireHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.createHaloTexture(255, 165, 75),
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.campfireHalo.scale.set(2.4, 2.4, 1);
    this.campfireHalo.position.set(fireRingX, 0.55, fireRingZ);
    campGroup.add(this.campfireHalo);

    const worldFire = new THREE.Vector3(fireRingX, 0.85, fireRingZ);
    campGroup.updateMatrixWorld(true);
    worldFire.applyMatrix4(campGroup.matrixWorld);
    this.campfireLight.position.copy(worldFire);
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
      [8.2, -1.48, -3.4, 2.2, 1.02, 2.0],
      [-11.8, -1.34, 4.6, 2.8, 1.08, 2.5],
      [-7.2, -1.62, 5.2, 1.4, 0.82, 1.3],
      [3.8, -1.78, 8.4, 1.55, 0.82, 1.4],
      [5.6, -1.84, 9.1, 1.05, 0.68, 1.0],
      [-18.5, -1.36, -1.2, 2.6, 1.05, 2.3],
      [-14.2, -1.28, 13.5, 2.4, 0.98, 2.1],
      [18.8, -1.42, -3.8, 2.5, 1.05, 2.3],
      [21.4, -1.48, 11.2, 2.7, 1.08, 2.4],
      [-4.8, -1.55, 17.8, 2.3, 0.98, 2.1],
      [11.5, -1.65, 15.2, 1.9, 0.88, 1.8],
      [-1.2, -1.48, -13.6, 2.4, 1.02, 2.2]
    ];

    const subStaticRoot = new THREE.Group();
    this.group.add(subStaticRoot);

    boulders.forEach(([bx, by, bz, rx, ry, rz], idx) => {
      const geo = this.createSculptedRockGeo(
        rx,
        ry,
        rz,
        idx * 3.7 + 1.5,
        'parallel-diagonal',
        0.055,
        false,
        3,
        true
      );
      const mesh = new THREE.Mesh(geo, subRockMat);
      mesh.position.set(bx, by, bz);
      mesh.rotation.y = 0.35 + (idx % 3) * 0.22;
      mesh.receiveShadow = true;
      subStaticRoot.add(mesh);
    });

    const reedMat = new THREE.MeshStandardMaterial({
      color: 0x266954,
      roughness: 0.78,
      side: THREE.DoubleSide
    });
    applyUnderwaterCaustics(reedMat, this.underwaterUniforms);

    const reedSpots: [number, number][] = [
      [-5.8, -1.8], [-6.6, -1.0], [-9.2, 2.2], [-8.2, 3.6],
      [4.2, 2.6], [4.8, 2.0], [9.8, 1.8], [10.4, 7.6],
      [-1.8, -5.2], [1.6, -4.8], [-10.2, 5.8], [-4.5, 7.2],
      [-16.4, 8.8], [-18.2, 10.6], [-20.5, 4.2], [-22.0, -2.5],
      [18.6, 1.8], [19.4, 8.4], [12.5, -8.8], [6.4, -12.4],
      [-6.8, -14.2], [-12.6, 15.8], [2.4, 20.2], [15.8, 18.4]
    ];

    // Single InstancedMesh for all 120 underwater reed blades (1 draw call instead of 120!)
    const baseBladeGeo = new THREE.PlaneGeometry(0.14, 1.35, 1, 4);
    const bp = baseBladeGeo.attributes.position;
    for (let k = 0; k < bp.count; k++) {
      const y = bp.getY(k) + 0.675;
      const t = y / 1.35;
      bp.setXYZ(k, bp.getX(k) * (1 - t * 0.82), y, Math.sin(t * 2.2) * 0.14);
    }
    baseBladeGeo.computeVertexNormals();
    const reedInst = new THREE.InstancedMesh(baseBladeGeo, reedMat, reedSpots.length * 5);
    const dummy = new THREE.Object3D();
    let rIdx = 0;
    reedSpots.forEach(([rx, rz], idx) => {
      const bedY = this.getBedHeight(rx, rz);
      for (let b = 0; b < 5; b++) {
        dummy.position.set(rx + (b - 2) * 0.22, bedY, rz + ((b * 5) % 3 - 1) * 0.22);
        dummy.rotation.set(0, idx + b * 0.9, ((b % 3) - 1) * 0.08);
        dummy.scale.set(1, 0.82 + (b % 3) * 0.25, 1);
        dummy.updateMatrix();
        reedInst.setMatrixAt(rIdx++, dummy.matrix);
      }
    });
    reedInst.instanceMatrix.needsUpdate = true;
    this.group.add(reedInst);

    const coralMat = new THREE.MeshStandardMaterial({ color: 0xb56d63, roughness: 0.82 });
    applyUnderwaterCaustics(coralMat, this.underwaterUniforms);
    const coralCoords: [number, number][] = [
      [8.6, 1.2], [8.0, 5.4], [8.6, 6.0], [-2.6, -5.8], [2.0, -4.2], [9.2, -1.0]
    ];
    coralCoords.forEach(([cx, cz]) => {
      const cy = this.getBedHeight(cx, cz);
      for (let k = 0; k < 4; k++) {
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.4 + (k % 2) * 0.15, 6), coralMat);
        knob.position.set(cx + (k - 1.5) * 0.22, cy + 0.2, cz + ((k * 3) % 3 - 1) * 0.18);
        subStaticRoot.add(knob);
      }
    });

    const starMat = new THREE.MeshStandardMaterial({ color: 0xc98a62, roughness: 0.85 });
    applyUnderwaterCaustics(starMat, this.underwaterUniforms);
    [[-10.5, 1.8], [-6.2, -5.8], [4.8, -4.2]].forEach(([sx, sz], sIdx) => {
      const starGroup = new THREE.Group();
      starGroup.position.set(sx, this.getBedHeight(sx, sz) + 0.08, sz);
      starGroup.rotation.y = sIdx * 0.9;
      for (let a = 0; a < 5; a++) {
        const arm = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 5), starMat);
        arm.rotation.z = Math.PI / 2;
        arm.rotation.y = (a / 5) * Math.PI * 2;
        arm.position.set(Math.cos((a / 5) * Math.PI * 2) * 0.16, 0, Math.sin((a / 5) * Math.PI * 2) * 0.16);
        starGroup.add(arm);
      }
      subStaticRoot.add(starGroup);
    });

    // Note: Keep boulders individual so vUwLocalPos diagonal bedrock striations stay in boulder-local space,
    // and batch corals + starfish!
    const coralStarOnly = new THREE.Group();
    while (subStaticRoot.children.length > boulders.length) {
      coralStarOnly.add(subStaticRoot.children[boulders.length]);
    }
    this.batchStaticMeshes(coralStarOnly);
    this.group.add(coralStarOnly);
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

    const basePadGeo = new THREE.PlaneGeometry(2, 2, 8, 8);
    basePadGeo.rotateX(-Math.PI / 2);
    const pPos = basePadGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const r = Math.hypot(pPos.getX(i), pPos.getZ(i));
      pPos.setY(i, Math.pow(Math.min(1, r), 2.4) * 0.038);
    }
    basePadGeo.computeVertexNormals();

    const clusters: { cx: number; cz: number; count: number; spread: number }[] = [
      { cx: -6.8, cz: -2.2, count: 14, spread: 3.9 },
      { cx: -10.5, cz: 6.8, count: 13, spread: 4.0 },
      { cx: 6.4, cz: -6.8, count: 15, spread: 4.3 },
      { cx: 13.8, cz: -8.6, count: 14, spread: 4.0 },
      { cx: -17.8, cz: 10.4, count: 18, spread: 4.8 },
      { cx: -21.5, cz: 1.5, count: 12, spread: 3.8 },
      { cx: 18.2, cz: 8.6, count: 13, spread: 4.0 },
      { cx: -3.5, cz: -14.8, count: 12, spread: 3.8 },
      { cx: 2.8, cz: 19.5, count: 11, spread: 3.6 }
    ];

    // Pre-collect valid lily pad & lotus matrices -> 422 draw calls collapsed into 4 InstancedMeshes!
    const padTransforms: THREE.Matrix4[][] = [[], [], []];
    const lotusRoot = new THREE.Group();
    this.aboveWaterGroup.add(lotusRoot);
    const dummy = new THREE.Object3D();

    let idx = 0;
    clusters.forEach((cl) => {
      for (let i = 0; i < cl.count; i++) {
        idx++;
        const ang = i * 2.39996;
        const dist = Math.sqrt((i + 0.45) / cl.count) * cl.spread;
        const px = cl.cx + Math.cos(ang) * dist;
        const pz = cl.cz + Math.sin(ang) * dist;
        if (this.getBedHeight(px, pz) > -0.35) continue;

        const py = 0.032 + (idx % 4) * 0.003;
        const radius = 0.54 + (idx % 5) * 0.11;
        dummy.position.set(px, py, pz);
        dummy.rotation.set(0, (idx * 1.93) % (Math.PI * 2), 0);
        dummy.scale.set(radius, 1, radius);
        dummy.updateMatrix();
        padTransforms[idx % 3].push(dummy.matrix.clone());

        if (idx % 6 === 0) {
          const lotus = new THREE.Group();
          lotus.position.set(px, py + 0.03, pz);
          for (let p = 0; p < 8; p++) {
            const pa = (p / 8) * Math.PI * 2;
            const petal = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), petalOuterMat);
            petal.scale.set(0.55, 0.28, 1.25);
            petal.position.set(Math.sin(pa) * 0.13, 0.05, Math.cos(pa) * 0.13);
            petal.rotation.y = pa;
            petal.rotation.x = -0.38;
            lotus.add(petal);
          }
          for (let p = 0; p < 6; p++) {
            const pa = (p / 6) * Math.PI * 2 + 0.25;
            const petal = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), petalInnerMat);
            petal.scale.set(0.52, 0.35, 1.1);
            petal.position.set(Math.sin(pa) * 0.075, 0.09, Math.cos(pa) * 0.075);
            petal.rotation.y = pa;
            petal.rotation.x = -0.68;
            lotus.add(petal);
          }
          const bud = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), stamenMat);
          bud.position.y = 0.1;
          lotus.add(bud);
          lotusRoot.add(lotus);
        }
      }
    });

    this.batchStaticMeshes(lotusRoot);

    padTransforms.forEach((mats, mIdx) => {
      if (mats.length === 0) return;
      const inst = new THREE.InstancedMesh(basePadGeo, padMats[mIdx], mats.length);
      inst.receiveShadow = true;
      mats.forEach((m, i) => inst.setMatrixAt(i, m));
      inst.instanceMatrix.needsUpdate = true;
      this.aboveWaterGroup.add(inst);
    });
  }

  /**
   * Crystal-Clear Jewel-Teal Two-Pass Refraction Water Shader + Crisp Dancing Sun Sparkles!
   */
  private createWaterMesh(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(164, 164, 160, 160);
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
        uniform vec3 uIsletLanternPos;
        uniform vec3 uPierLanternPos;
        uniform float uLanternStrength;

        float linearizeDepth(float fragCoordZ) {
          float viewZ = perspectiveDepthToViewZ(fragCoordZ, uCameraNear, uCameraFar);
          return -viewZ;
        }

        // Isotropic domain-warped 5-direction wavelets (zero straight parallel plane-wave stripes!)
        vec2 ambientWaveSlope(vec2 p, float t) {
          vec2 wp = p + vec2(
            sin(p.y * 0.34 + t * 0.45) + cos(p.x * 0.23 - t * 0.35),
            cos(p.x * 0.31 - t * 0.42) - sin(p.y * 0.27 + t * 0.38)
          ) * 1.45;
          vec2 slope = vec2(0.0);
          vec2 d1 = vec2(0.951, 0.309);
          vec2 d2 = vec2(0.000, 1.000);
          vec2 d3 = vec2(-0.951, 0.309);
          vec2 d4 = vec2(-0.588, -0.809);
          vec2 d5 = vec2(0.588, -0.809);
          slope += d1 * cos(dot(wp, d1) * 1.65 + t * 1.45) * 0.042;
          slope += d2 * cos(dot(wp, d2) * 2.15 - t * 1.75) * 0.040;
          slope += d3 * cos(dot(wp, d3) * 2.65 + t * 2.05) * 0.036;
          slope += d4 * cos(dot(wp, d4) * 3.35 - t * 2.35) * 0.032;
          slope += d5 * cos(dot(wp, d5) * 4.15 + t * 2.75) * 0.028;
          return slope;
        }

        float sparkleHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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

          // Scattered organic pin-prick sun sparkles (zero parallel band stripes at any zoom!)
          float camDist = length(cameraPosition - vWorldPos);
          float glintLod = smoothstep(64.0, 26.0, camDist);
          vec2 cellUv = xz * 1.35 + slope * 3.2;
          vec2 cellId = floor(cellUv);
          vec2 cellF = fract(cellUv) - 0.5;
          float rndA = sparkleHash(cellId);
          float rndB = sparkleHash(cellId + vec2(19.3, 47.1));
          vec2 jitter = (vec2(rndA, rndB) - 0.5) * 0.52;
          float distToGlint = length(cellF - jitter);
          float twinkle = pow(sin(uTime * (2.4 + rndA * 2.6) + rndB * 6.28318) * 0.5 + 0.5, 3.0);
          float specFleck = smoothstep(0.16, 0.04, distToGlint) * twinkle * step(0.58, rndA) * (0.28 + 0.72 * glintLod);
          float sunZone = smoothstep(-10.0, 12.0, xz.x * 0.65 + xz.y * 0.65);
          col += uSunColor * (specFleck * 0.92 * (0.25 + 0.75 * sunZone)) * uSunSparkleStrength;

          // Realistic intimate oil-lantern shimmer dancing on nearby wave ripples (zero blinding floodlight!)
          vec3 lCol = vec3(1.0, 0.68, 0.32);
          vec3 toBoatL = uBoatLanternPos - vWorldPos;
          float dBoat = length(toBoatL.xz);
          vec3 hBoat = normalize(normalize(toBoatL) + V);
          float specBoat = pow(max(dot(N, hBoat), 0.0), 22.0) * 0.55 + 0.12;
          float boatGlow = exp(-(dBoat * dBoat) / 4.2) * specBoat * uLanternStrength;

          vec3 toDockL = uDockLanternPos - vWorldPos;
          float dDock = length(toDockL.xz);
          vec3 hDock = normalize(normalize(toDockL) + V);
          float dockGlow = exp(-(dDock * dDock) / 5.2) * (pow(max(dot(N, hDock), 0.0), 20.0) * 0.5 + 0.10) * uLanternStrength;

          float dIslet = length(xz - uIsletLanternPos.xz);
          float isletGlow = exp(-(dIslet * dIslet) / 4.8) * uLanternStrength * 0.22;
          float dPier = length(xz - uPierLanternPos.xz);
          float pierGlow = exp(-(dPier * dPier) / 4.8) * uLanternStrength * 0.22;
          col += lCol * (boatGlow + dockGlow + isletGlow + pierGlow) * 0.28;

          // Subtle wake crest highlight + crisp white world-space scalloped shoreline foam (works on bays & islands!)
          float wakeCrest = smoothstep(0.32, 0.80, abs(simData.r)) * 0.32;
          float scallop = sin(xz.x * 1.85 + xz.y * 1.65 + uTime * 2.0) * 0.042
            + cos(xz.x * 3.1 - xz.y * 2.5 - uTime * 1.55) * 0.028;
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
    const count = 190;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 68;
      positions[i * 3 + 1] = 0.35 + Math.random() * 3.6;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 64;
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
    const dropCount = 520;
    const positions = new Float32Array(dropCount * 6);
    for (let i = 0; i < dropCount; i++) {
      const x = (Math.random() - 0.5) * 58;
      const y = Math.random() * 19;
      const z = (Math.random() - 0.5) * 58;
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
        27.3 + (Math.random() - 0.5) * 1.6,
        -20.65 + (Math.random() - 0.5) * 1.4,
        1.15,
        (Math.random() - 0.46) * 0.32
      );
    }

    this.waterfallRingTimer -= dt;
    if (this.waterfallRingTimer <= 0) {
      this.waterfallRingTimer = 0.44;
      this.vfx.spawnDashedRing(
        27.2 + (Math.random() - 0.5) * 0.95,
        -20.5 + (Math.random() - 0.5) * 0.85,
        1.25,
        4.45,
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
    this.sunOffset.lerp(target.sunPos, lerpRate);
    // Keep high-resolution shadow frustum centered around the boat across the entire expanded lake!
    this.sunLight.target.position.set(boatLanternWorldPos.x, 0, boatLanternWorldPos.z);
    this.sunLight.position.set(
      boatLanternWorldPos.x + this.sunOffset.x,
      this.sunOffset.y,
      boatLanternWorldPos.z + this.sunOffset.z
    );
    this.sunLight.target.updateMatrixWorld();

    this.hemiLight.color.lerp(target.hemiSky, lerpRate);
    this.hemiLight.groundColor.lerp(target.hemiGround, lerpRate);
    this.hemiLight.intensity += (target.hemiIntensity - this.hemiLight.intensity) * lerpRate;

    (this.waterUniforms.uShallowColor.value as THREE.Color).lerp(target.shallowWater, lerpRate);
    (this.waterUniforms.uDeepColor.value as THREE.Color).lerp(target.deepWater, lerpRate);
    (this.waterUniforms.uSkyReflectColor.value as THREE.Color).lerp(target.skyReflectColor, lerpRate);
    this.underwaterUniforms.uWaterTint.value.lerp(target.shallowWater, lerpRate);
    this.underwaterUniforms.uDeepTint.value.lerp(target.deepWater, lerpRate);

    (this.waterUniforms.uSunColor.value as THREE.Color).lerp(target.sunColor, lerpRate);
    (this.waterUniforms.uSunDir.value as THREE.Vector3).copy(this.sunOffset).normalize();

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
    const dockFlicker = 0.93 + Math.sin(elapsed * 8.2) * 0.05;
    this.boathouseLantern.intensity = lStr * 0.85 * dockFlicker;
    const shoreLit = lStr > 0.04;
    this.shoreLanternGlassMat.color.setHex(shoreLit ? 0xe8a856 : 0xc8b59a);
    this.shoreLanternGlassMat.opacity = shoreLit ? 0.82 : 0.5;
    if (this.boathouseHalo) {
      this.boathouseHalo.scale.set(1.25, 1.25, 1);
      (this.boathouseHalo.material as THREE.SpriteMaterial).opacity = Math.min(0.24, lStr * 0.22) * dockFlicker;
    }
    if (this.isletHalo) {
      this.isletHalo.scale.set(1.15, 1.15, 1);
      (this.isletHalo.material as THREE.SpriteMaterial).opacity = Math.min(0.24, lStr * 0.22);
    }
    if (this.pierHalo) {
      this.pierHalo.scale.set(1.15, 1.15, 1);
      (this.pierHalo.material as THREE.SpriteMaterial).opacity = Math.min(0.24, lStr * 0.22);
    }

    // Flickering Southeast Shoreline Campfire (warm cozy glow without glare!)
    const fireFlicker = 0.86 + Math.sin(elapsed * 11.5) * 0.09 + Math.cos(elapsed * 17.3) * 0.07;
    const baseFire = 0.32 + lStr * 0.52;
    this.campfireLight.intensity = baseFire * 0.95 * fireFlicker;
    if (this.campfireHalo) {
      this.campfireHalo.scale.set(1.45, 1.45, 1);
      (this.campfireHalo.material as THREE.SpriteMaterial).opacity =
        Math.min(0.28, 0.12 + lStr * 0.16) * fireFlicker;
    }
    this.campfireFlames.forEach((fl, fIdx) => {
      const s = 0.88 + Math.sin(elapsed * 13.0 + fIdx * 2.1) * 0.18;
      fl.scale.set(1, s, 1);
      fl.rotation.z = Math.sin(elapsed * 8.5 + fIdx) * 0.12;
    });

    if (this.mooredDinghy) {
      this.mooredDinghy.position.y = 0.08 + Math.sin(elapsed * 1.65 + 0.5) * 0.025;
      this.mooredDinghy.rotation.z = Math.sin(elapsed * 1.3) * 0.035;
      this.mooredDinghy.rotation.x = Math.cos(elapsed * 1.1) * 0.025;
    }

    const winLit = Math.min(1, lStr * 0.68);
    this.boathouseWindowMat.color.setRGB(
      0.85 + winLit * 0.15,
      0.87 + winLit * 0.03,
      0.74 - winLit * 0.16
    );

    for (const frond of this.willowFronds) {
      const ph = frond.userData.phase as number;
      frond.rotation.z = Math.sin(elapsed * 1.25 + ph) * 0.038;
      frond.rotation.x = Math.cos(elapsed * 0.95 + ph) * 0.025;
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
