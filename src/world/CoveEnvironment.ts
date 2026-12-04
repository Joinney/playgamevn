import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CoveZone, TimeOfDay, WalkSurfaceKind, WeatherMode } from '../types';
import {
  UnderwaterShaderUniforms,
  applyUnderwaterCaustics,
  createPainterlyRockTexture,
  createWoodPlankTexture,
  fbm3D
} from './ProceduralArt';
import { WaterVFX } from './WaterVFX';
import { WAVE_DOMAIN_SIZE, WaveSimulation } from './WaveSimulation';
import { WaterFloraUniforms, buildDynamicLotusAndLilyEcosystem } from './LotusAndLilyArt3D';
import { buildRealisticWaterfrontBoathouse } from './BoathouseArt3D';
import {
  type CoveFoliageVariant,
  createFoliageMassAsset,
  updateFoliageMassWind
} from './FoliageMassDecor';
import {
  ClimbableRock,
  buildEmergentLakeBoulders,
  buildRealisticWeepingWillow
} from './TreesAndRocksArt3D';
import {
  VillageBoxCollider,
  VillageCircleCollider,
  VillageHousePlot,
  buildVietnameseVillageAndPark
} from './VietnameseVillageAndPark';
import { buildCityAndFarmExpansion, FarmGatePortal } from './CityAndFarmExpansion';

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
  private worldCircleColliders: VillageCircleCollider[] = [];
  public readonly climbableRocks: ClimbableRock[] = [];
  private villageBoxColliders: VillageBoxCollider[] = [];
  private villageCircleColliders: VillageCircleCollider[] = [];
  private villageWindowMaterials: THREE.MeshBasicMaterial[] = [];
  private villageLampGlassMaterials: THREE.MeshBasicMaterial[] = [];
  private villageLampLights: THREE.PointLight[] = [];
  private sampleVillaFloor: ((x: number, z: number, curY: number) => { height: number; surface: 'wood' | 'rock' } | null) | null = null;
  private checkVillaDoorway: ((x: number, z: number, curY: number) => boolean) | null = null;
  private fetchVillaExitSpawn: (() => { x: number; y: number; z: number; yaw: number }) | null = null;
  private housePlots: VillageHousePlot[] = [];
  private farmGatePortal: FarmGatePortal | null = null;
  private cityGatePortal: FarmGatePortal | null = null;
  private shoreLanternGlassMat = new THREE.MeshBasicMaterial({
    color: 0xc8b59a,
    transparent: true,
    opacity: 0.65
  });
  private sunOffset = new THREE.Vector3();
  private waterUniforms: Record<string, THREE.IUniform>;
  private floraUniforms: WaterFloraUniforms;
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

    const rtW = Math.max(2, Math.floor(window.innerWidth * 0.38));
    const rtH = Math.max(2, Math.floor(window.innerHeight * 0.38));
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
    this.sunLight.shadow.mapSize.set(1536, 1536);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 110;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.radius = 2.4;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.018;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.boathouseLantern = new THREE.PointLight(0xffa94d, initP.lanternStrength, 10.5, 2.0);
    this.campfireLight = new THREE.PointLight(0xff7b29, 0, 10.0, 2.0);
    this.scene.add(this.campfireLight);
    this.boathouseWindowMat = new THREE.MeshBasicMaterial({ color: 0x2f434f });
    this.waterfallUniforms = {
      uTime: { value: 0 },
      uWaterDeep: { value: new THREE.Color(0x11586c) },
      uWaterBright: { value: new THREE.Color(0x3393a6) },
      uFoamColor: { value: new THREE.Color(0xf2fbff) },
      uLightScale: { value: 1.0 }
    };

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

    this.floraUniforms = {
      uTime: this.waterUniforms.uTime as THREE.IUniform<number>,
      uWaveSimMap: this.waterUniforms.uWaveSimMap as THREE.IUniform<THREE.Texture | null>,
      uWaveDomainSize: this.waterUniforms.uWaveDomainSize as THREE.IUniform<number>,
      uFloraBoatPos: { value: new THREE.Vector3(0, 0, 0) }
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

    // Expanded Vietnamese lakeside hamlet (xóm thôn), tiled sidewalks & walkable park!
    const village = buildVietnameseVillageAndPark(
      (x, z) => this.getBedHeight(x, z),
      (ang, extraOut) => this.getShoreWorldPoint(ang, extraOut)
    );
    this.aboveWaterGroup.add(village.group);
    // Keep dynamic house owner signs & doorway rings outside static mesh batching!
    this.housePlots = village.housePlots;
    for (const plot of this.housePlots) {
      this.aboveWaterGroup.add(plot.signSprite);
      this.aboveWaterGroup.add(plot.portalRing);
    }
    // Batch ~350+ static village, villa, bench & streetlamp meshes into ~20 draw calls (preserving all PointLights!)
    this.batchStaticMeshes(village.group);
    this.villageBoxColliders = village.boxColliders;
    this.villageCircleColliders = village.circleColliders;
    this.villageWindowMaterials = village.windowMaterials;
    this.villageLampGlassMaterials = village.lampGlassMaterials;
    this.villageLampLights = village.lampLights;
    this.sampleVillaFloor = village.sampleVillaFloor;
    this.checkVillaDoorway = village.isAtVillaDoorway;
    this.fetchVillaExitSpawn = village.getVillaExitSpawn;

    // West City Boulevard & North Farm Zone branching cleanly off the 360-degree lakeside promenade!
    const cityAndFarm = buildCityAndFarmExpansion(
      (x, z) => this.getBedHeight(x, z),
      (ang, extraOut) => this.getShoreWorldPoint(ang, extraOut)
    );
    this.aboveWaterGroup.add(cityAndFarm.group);
    this.batchStaticMeshes(cityAndFarm.group);
    this.villageBoxColliders.push(...cityAndFarm.boxColliders);
    this.villageCircleColliders.push(...cityAndFarm.circleColliders);
    this.villageWindowMaterials.push(...cityAndFarm.windowMaterials);
    this.farmGatePortal = cityAndFarm.farmGatePortal;
    this.cityGatePortal = cityAndFarm.cityGatePortal;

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
    const rtW = Math.max(2, Math.floor(width * 0.38));
    const rtH = Math.max(2, Math.floor(height * 0.38));
    if (this.refractionRT.width === rtW && this.refractionRT.height === rtH) return;
    this.refractionRT.setSize(rtW, rtH);
    this.waterUniforms.uRefractionMap.value = this.refractionRT.texture;
    this.waterUniforms.uDepthMap.value = this.refractionRT.depthTexture;
  }

  public setOutdoorLightsVisible(visible: boolean): void {
    this.sunLight.visible = visible;
    this.hemiLight.visible = visible;
    this.boathouseLantern.visible = visible;
    this.campfireLight.visible = visible;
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

  private batchStaticMeshes(
    container: THREE.Group,
    exclude?: Set<THREE.Object3D>
  ): void {
    container.updateMatrixWorld(true);
    const invRoot = container.matrixWorld.clone().invert();
    const preserved: { obj: THREE.Object3D; relMat: THREE.Matrix4 }[] = [];
    const buckets = new Map<
      string,
      {
        mat: THREE.Material;
        cast: boolean;
        receive: boolean;
        geos: THREE.BufferGeometry[];
      }
    >();

    const isExcluded = (obj: THREE.Object3D): boolean => {
      if (!exclude) return false;
      let cur: THREE.Object3D | null = obj;
      while (cur && cur !== container) {
        if (exclude.has(cur)) return true;
        cur = cur.parent;
      }
      return false;
    };

    container.traverse((obj) => {
      if (obj === container) return;

      // Preserve excluded subtrees, lights, sprites, instanced/skinned meshes, lines & points intact
      if (exclude?.has(obj)) {
        preserved.push({ obj, relMat: invRoot.clone().multiply(obj.matrixWorld) });
        return;
      }
      if (isExcluded(obj)) return;

      if (
        (obj as THREE.Light).isLight ||
        (obj as THREE.Sprite).isSprite ||
        (obj as THREE.InstancedMesh).isInstancedMesh ||
        (obj as THREE.SkinnedMesh).isSkinnedMesh ||
        (obj as THREE.Line).isLine ||
        (obj as THREE.Points).isPoints
      ) {
        preserved.push({ obj, relMat: invRoot.clone().multiply(obj.matrixWorld) });
        return;
      }

      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (Array.isArray(mesh.material)) {
          preserved.push({ obj: mesh, relMat: invRoot.clone().multiply(mesh.matrixWorld) });
          return;
        }
        const mat = mesh.material as THREE.Material;
        const stdMat = mat as THREE.MeshStandardMaterial;
        const hasUvMap = Boolean(stdMat.map || stdMat.normalMap || stdMat.roughnessMap || stdMat.bumpMap || stdMat.alphaMap);
        const hasVertCol = Boolean(mesh.geometry.attributes.color);
        const key = `${mat.uuid}_${mesh.castShadow ? 1 : 0}_${mesh.receiveShadow ? 1 : 0}_${hasUvMap ? 1 : 0}_${hasVertCol ? 1 : 0}`;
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

        for (const attrName of Object.keys(g.attributes)) {
          if (
            attrName !== 'position' &&
            attrName !== 'normal' &&
            !(hasUvMap && attrName === 'uv') &&
            !(hasVertCol && attrName === 'color')
          ) {
            g.deleteAttribute(attrName);
          }
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        if (hasUvMap && !g.attributes.uv) {
          g.setAttribute(
            'uv',
            new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)
          );
        }
        bucket.geos.push(g);
      }
    });

    container.clear();

    for (const item of preserved) {
      item.obj.position.set(0, 0, 0);
      item.obj.rotation.set(0, 0, 0);
      item.obj.scale.set(1, 1, 1);
      item.obj.applyMatrix4(item.relMat);
      container.add(item.obj);
    }

    for (const bucket of buckets.values()) {
      if (bucket.geos.length === 0) continue;
      const merged = mergeGeometries(bucket.geos, false);
      bucket.geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const batchedMesh = new THREE.Mesh(merged, bucket.mat);
      batchedMesh.castShadow = bucket.cast;
      batchedMesh.receiveShadow = bucket.receive;
      batchedMesh.matrixAutoUpdate = false;
      batchedMesh.updateMatrix();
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

  public getShoreWorldPoint(ang: number, radialOffset = 0): [number, number] {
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
      let shoreH = Math.min(4.2, bankH + hillUndulation);

      // Clean, seamless 360-degree graded Lakeside Promenade Terrace (ZERO bumps, ZERO grass poking through!)
      //  - All 360 degrees: beach rises 0.0m -> 1.15m (0..4.2m), then 100% LEVEL y = 1.15m across the entire white promenade!
      //  - Behind NE waterfall (ang ~ -0.64 rad): level shelf widens smoothly to 15.2m to carry the detour path cleanly!
      //  - South / SE / SW Village, Park & Villa Peninsula (ang = 0.20..2.74): 2nd tier terrace 1.15m -> 1.68m (9.8..12.6m)
      if (dist > shoreRadius) {
        const extraOut = dist - shoreRadius;
        const beachRise = THREE.MathUtils.smoothstep(extraOut, 0.0, 4.2) * 1.15;

        const dWfAng = Math.abs(Math.atan2(Math.sin(ang + 0.64), Math.cos(ang + 0.64)));
        const wfDetour = 1.0 - THREE.MathUtils.smoothstep(dWfAng, 0.26, 0.56);

        // Flat graded avenues extending outward to West City Gateway (ang ~ 3.10) & North Farm Zone (ang ~ 4.32)
        const dCityAng = Math.abs(Math.atan2(Math.sin(ang - 3.10), Math.cos(ang - 3.10)));
        const cityBlend = 1.0 - THREE.MathUtils.smoothstep(dCityAng, 0.22, 0.46);
        const dFarmAng = Math.abs(Math.atan2(Math.sin(ang - 4.32), Math.cos(ang - 4.32)));
        const farmBlend = 1.0 - THREE.MathUtils.smoothstep(dFarmAng, 0.24, 0.48);
        const corridorExpand = Math.max(cityBlend, farmBlend) * 56.0;

        const promOuterEdge = 9.8 + wfDetour * 5.4 + corridorExpand;

        const southBlend =
          ang > 0.14 && ang < 2.78
            ? THREE.MathUtils.smoothstep(ang, 0.14, 0.34) *
              (1.0 - THREE.MathUtils.smoothstep(ang, 2.52, 2.78))
            : 0.0;

        // South Village/Park/Villa 2-tier terrace height
        const southTerraceStep = THREE.MathUtils.smoothstep(extraOut, 9.8, 12.6) * 0.53;
        const southBackHills = THREE.MathUtils.smoothstep(extraOut, 28.5, 39.0) * 2.1;
        const southH = beachRise + southTerraceStep + southBackHills;

        // Rest of 360-degree lake: 100% flat 1.15m across the promenade, gentle outer meadow hills beyond promOuterEdge!
        const outerMeadowRise = THREE.MathUtils.smoothstep(extraOut, promOuterEdge + 0.5, promOuterEdge + 13.5) * 1.85;
        const ringH = beachRise + outerMeadowRise;

        shoreH = THREE.MathUtils.lerp(ringH, southH, southBlend);
      }

      h = Math.max(h, shoreH);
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

  /**
   * Resolves boat movement with smooth tangential obstacle sliding & shoreline pushback
   * so the skiff never glues or dead-locks on dock pilings, islands, or sandbanks!
   */
  public resolveBoatMovement(
    curX: number,
    curZ: number,
    nextX: number,
    nextZ: number,
    margin = 1.25
  ): { x: number; z: number; hit: boolean; normalX: number; normalZ: number } {
    let rx = nextX;
    let rz = nextZ;
    let hit = false;
    let normalX = 0;
    let normalZ = 0;

    // 1. Push smoothly outside all circular obstacles (tangential wall-sliding!)
    for (let pass = 0; pass < 2; pass++) {
      for (const obs of this.obstacles) {
        const dx = rx - obs.x;
        const dz = rz - obs.z;
        const dist = Math.hypot(dx, dz);
        const minDist = obs.r + margin;
        if (dist < minDist) {
          const nx = dist > 0.0001 ? dx / dist : 1;
          const nz = dist > 0.0001 ? dz / dist : 0;
          rx = obs.x + nx * minDist;
          rz = obs.z + nz * minDist;
          hit = true;
          normalX += nx;
          normalZ += nz;
        }
      }
    }

    // 2. Slide smoothly along shallow sandbanks / shoreline contours (`bedHeight <= -0.38`)
    const bedH = this.getBedHeight(rx, rz);
    if (bedH > -0.38) {
      hit = true;
      const eps = 0.45;
      const gx = this.getBedHeight(rx + eps, rz) - this.getBedHeight(rx - eps, rz);
      const gz = this.getBedHeight(rx, rz + eps) - this.getBedHeight(rx, rz - eps);
      const gLen = Math.hypot(gx, gz);
      if (gLen > 0.0001) {
        // Deeper water is along (-gx, -gz)
        const nx = -gx / gLen;
        const nz = -gz / gLen;
        normalX += nx;
        normalZ += nz;
        for (let step = 1; step <= 5; step++) {
          const tx = rx + nx * (step * 0.22);
          const tz = rz + nz * (step * 0.22);
          if (this.getBedHeight(tx, tz) <= -0.385 && this.isNavigableWater(tx, tz, margin * 0.96)) {
            rx = tx;
            rz = tz;
            break;
          }
        }
      }
      if (!this.isNavigableWater(rx, rz, margin * 0.95)) {
        rx = curX;
        rz = curZ;
      }
    }

    const nLen = Math.hypot(normalX, normalZ);
    if (nLen > 0.0001) {
      normalX /= nLen;
      normalZ /= nLen;
    }

    return { x: rx, z: rz, hit, normalX, normalZ };
  }

  /** Converts world `(x, z)` to Waterfront Boathouse local `(lx, lz)` (`scale = 0.86, rotY = 0.18` at `(-10.8, -8.2)`) */
  private worldToBoathouseLocal(x: number, z: number): [number, number] {
    const dx = x - -10.8;
    const dz = z - -8.2;
    const c = Math.cos(0.18);
    const s = Math.sin(0.18);
    return [(dx * c - dz * s) / 0.86, (dx * s + dz * c) / 0.86];
  }

  private boathouseLocalToWorld(lx: number, lz: number): [number, number] {
    const c = Math.cos(0.18);
    const s = Math.sin(0.18);
    return [-10.8 + 0.86 * (lx * c + lz * s), -8.2 + 0.86 * (-lx * s + lz * c)];
  }

  /**
   * Evaluates the exact 3D walkable surface elevation, surface material (`wood` / `grass` / `sand` / `rock` / `water`),
   * and water depth (`max(0, 0.02 - height)`) at any world `(x, z)`:
   * - Supports walking up the 5 wooden Boathouse stairs (`0.275m -> 1.297m`), across the covered veranda & front dock,
   *   out along the Southwest Timber Fishing Pier (`1.10m`), onto East Pine Islet & Willow Island, and all 360-deg beaches/meadows!
   */
  public sampleWalkableSurface(
    x: number,
    z: number,
    curY = 0
  ): { height: number; surface: WalkSurfaceKind; waterDepth: number } {
    const bedH = this.getBedHeight(x, z);
    let height = bedH;
    let surface: WalkSurfaceKind =
      bedH >= 0.30 ? 'grass' : bedH >= -0.58 ? 'sand' : 'water';

    // 1. Waterfront Boathouse Deck, Veranda, 5-Step Wooden Staircase & Water-Level Landing Platform!
    const [bhX, bhZ] = this.worldToBoathouseLocal(x, z);
    const deckWorldY = (1.46 + 0.048) * 0.86; // 1.297m
    const landingWorldY = (0.28 + 0.04) * 0.86; // 0.275m

    if (bhX >= 2.38 && bhX <= 3.36 && bhZ >= 3.18 && bhZ <= 4.38) {
      // Water-level timber boat-landing platform — reachable directly from swimming or skiff!
      if (landingWorldY >= height && curY >= -0.65) {
        height = landingWorldY;
        surface = 'wood';
      }
    } else if (bhX >= 2.40 && bhX <= 3.24 && bhZ >= 1.42 && bhZ < 3.18) {
      // 5-Step Wooden Boat-Landing Staircase ramping smoothly from landing platform (`3.18`) up to veranda (`1.42`)!
      const stairFrac = THREE.MathUtils.clamp((3.18 - bhZ) / (3.18 - 1.42), 0, 1);
      const stairY = THREE.MathUtils.lerp(landingWorldY, deckWorldY, stairFrac);
      if (stairY >= height && curY >= stairY - 0.62) {
        height = stairY;
        surface = 'wood';
      }
    } else if (bhX >= -2.52 && bhX <= 2.52 && bhZ >= -2.65 && bhZ <= 4.36) {
      // Main Boathouse Wooden Dock & Covered Front-Right Veranda (step-up gated so swimmers stay in water below high dock!)
      if (deckWorldY >= height && (curY >= 0.68 || bedH >= 0.62)) {
        height = deckWorldY;
        surface = 'wood';
      }
    }

    // 2. Southwest Rustic Timber Fishing Pier (`pierAng = 2.62`, `deckY = 1.10m`)!
    const [pierShoreX, pierShoreZ] = this.getShoreWorldPoint(2.62, 0.6);
    const pierYaw = Math.atan2(-pierShoreX, -pierShoreZ);
    const pdx = x - pierShoreX;
    const pdz = z - pierShoreZ;
    const pc = Math.cos(pierYaw);
    const ps = Math.sin(pierYaw);
    const px = pdx * pc - pdz * ps;
    const pz = pdx * ps + pdz * pc;

    if (Math.abs(px) <= 1.08 && pz >= -1.85 && pz <= 7.38) {
      const pierDeckY = 1.10;
      const targetPierY =
        pz < 0.0
          ? THREE.MathUtils.lerp(bedH, pierDeckY, THREE.MathUtils.clamp((pz + 1.85) / 1.85, 0, 1))
          : pierDeckY;
      if (targetPierY >= height && (curY >= targetPierY - 0.60 || pz < 0.35)) {
        height = targetPierY;
        surface = 'wood';
      }
    }

    // 3. Mossy Granite Rock Ledges on East Pine Islet (`(14.5, 5.2)`)
    const dIsletCore = Math.hypot(x - 14.5, z - 5.2);
    if (dIsletCore < 2.2 && height > 0.25) {
      surface = 'rock';
    }

    // Check climbable waterfall cliff ledges & emergent boulders using EXACT tight rotated ellipses (zero floating!)
    for (const rock of this.climbableRocks) {
      const dx = x - rock.x;
      const dz = z - rock.z;
      const cosY = Math.cos(rock.yaw);
      const sinY = Math.sin(rock.yaw);
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;
      const normR = Math.hypot(lx / rock.rx, lz / rock.rz);
      if (normR <= 0.98 && curY >= rock.topY - 0.55) {
        // Gently follow rounded rock crown near outer 28% rim so feet never float over curved edges
        const edgeDip = normR > 0.70 ? Math.pow((normR - 0.70) / 0.28, 2) * 0.14 : 0;
        const surfY = rock.topY - edgeDip;
        if (surfY > height) {
          height = surfY;
          surface = 'rock';
        }
      }
    }

    // Player's Personal Lakeside Villa (`Nhà Của Tôi`): walkable front steps, covered porch & living room floor!
    if (this.sampleVillaFloor) {
      const vf = this.sampleVillaFloor(x, z, curY);
      if (vf && vf.height > height) {
        height = vf.height;
        surface = vf.surface;
      }
    }

    const waterDepth = Math.max(0, 0.02 - height);
    return { height, surface, waterDepth };
  }

  public isAtCityGate(x: number, z: number): boolean {
    if (!this.cityGatePortal) return false;
    return Math.hypot(x - this.cityGatePortal.x, z - this.cityGatePortal.z) <= 2.15;
  }

  public getCityGateExitSpawn(): { x: number; y: number; z: number; yaw: number } {
    if (this.cityGatePortal) {
      return {
        x: this.cityGatePortal.exitX,
        y: this.cityGatePortal.exitY,
        z: this.cityGatePortal.exitZ,
        yaw: this.cityGatePortal.exitYaw
      };
    }
    return { x: -34, y: 1.2, z: 0, yaw: Math.PI * 0.5 };
  }

  public isAtFarmGate(x: number, z: number): boolean {
    if (!this.farmGatePortal) return false;
    return Math.hypot(x - this.farmGatePortal.x, z - this.farmGatePortal.z) <= 1.75;
  }

  public getFarmGateExitSpawn(): { x: number; y: number; z: number; yaw: number } {
    if (this.farmGatePortal) {
      return {
        x: this.farmGatePortal.exitX,
        y: this.farmGatePortal.exitY,
        z: this.farmGatePortal.exitZ,
        yaw: this.farmGatePortal.exitYaw
      };
    }
    return { x: 0, y: 1.2, z: -26, yaw: 0 };
  }

  public isAtVillaDoorway(x: number, z: number, curY: number): boolean {
    return this.getDoorwayPlotAt(x, z, curY) > 0;
  }

  public getDoorwayPlotAt(x: number, z: number, curY: number): number {
    if (this.checkVillaDoorway && this.checkVillaDoorway(x, z, curY)) {
      return 1;
    }
    for (const plot of this.housePlots) {
      if (plot.plotId === 1) continue;
      if (Math.abs(curY - plot.doorY) > 1.5) continue;
      if (Math.hypot(x - plot.doorX, z - plot.doorZ) <= 1.32) {
        return plot.plotId;
      }
    }
    return 0;
  }

  public getHouseExitSpawn(plotId: number): { x: number; y: number; z: number; yaw: number } {
    if (plotId === 1 && this.fetchVillaExitSpawn) {
      return this.fetchVillaExitSpawn();
    }
    const plot = this.housePlots.find((p) => p.plotId === plotId);
    if (plot) {
      return { x: plot.exitX, y: plot.exitY, z: plot.exitZ, yaw: plot.exitYaw };
    }
    if (this.fetchVillaExitSpawn) return this.fetchVillaExitSpawn();
    return { x: 0, y: 1.5, z: 0, yaw: 0 };
  }

  public getVillaExitSpawn(): { x: number; y: number; z: number; yaw: number } {
    return this.getHouseExitSpawn(1);
  }

  public updateHousePlotOwners(ownersByPlot: Map<number, { name: string; isSelf: boolean }>): void {
    for (const plot of this.housePlots) {
      const info = ownersByPlot.get(plot.plotId);
      const label = info ? `🏠 Nhà của ${info.name}${info.isSelf ? ' (Bạn)' : ''}` : '';
      if (plot.lastOwnerLabel !== label) {
        plot.lastOwnerLabel = label;
        if (!label) {
          plot.signSprite.visible = false;
          plot.portalRing.visible = false;
        } else {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d')!;
          const fontSize = 30;
          ctx.font = `700 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
          const textW = Math.ceil(ctx.measureText(label).width);
          const w = Math.max(140, textW + 44);
          const h = fontSize + 24;
          canvas.width = w;
          canvas.height = h;
          const r = h * 0.46;
          ctx.beginPath();
          ctx.moveTo(r, 2);
          ctx.lineTo(w - r, 2);
          ctx.quadraticCurveTo(w - 2, 2, w - 2, r);
          ctx.lineTo(w - 2, h - r);
          ctx.quadraticCurveTo(w - 2, h - 2, w - r, h - 2);
          ctx.lineTo(r, h - 2);
          ctx.quadraticCurveTo(2, h - 2, 2, h - r);
          ctx.lineTo(2, r);
          ctx.quadraticCurveTo(2, 2, r, 2);
          ctx.closePath();
          ctx.fillStyle = info?.isSelf ? 'rgba(20, 83, 45, 0.90)' : 'rgba(30, 41, 59, 0.88)';
          ctx.fill();
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = info?.isSelf ? '#fde047' : '#38bdf8';
          ctx.stroke();
          ctx.font = `700 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, w / 2, h / 2 + 1);

          const tex = new THREE.CanvasTexture(canvas);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.needsUpdate = true;
          plot.signSprite.material.map?.dispose();
          plot.signSprite.material.map = tex;
          plot.signSprite.material.needsUpdate = true;
          const spriteH = 0.62;
          plot.signSprite.scale.set(spriteH * (w / h), spriteH, 1);
          plot.signSprite.visible = true;
          plot.portalRing.visible = plot.plotId !== 1; // Plot 1 already has its built-in villa doorway ring
        }
      }
    }
  }

  /**
   * Finds a nearby solid climbable rock/cliff wall when the player pushes toward it,
   * using exact tight rotated-ellipse surface distance (zero oversized air bubbles!).
   */
  public findClimbableRock(
    x: number,
    y: number,
    z: number,
    moveX: number,
    moveZ: number
  ): ClimbableRock | null {
    const moveLen = Math.hypot(moveX, moveZ);
    let best: ClimbableRock | null = null;
    let bestDist = Infinity;
    for (const rock of this.climbableRocks) {
      if (rock.topY < 0.36 || y >= rock.topY - 0.14) continue;
      const dx = x - rock.x;
      const dz = z - rock.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.001) continue;

      const cosY = Math.cos(rock.yaw);
      const sinY = Math.sin(rock.yaw);
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;
      const angLocal = Math.atan2(lz, lx);
      const effR =
        (rock.rx * rock.rz) /
        Math.max(0.001, Math.hypot(rock.rz * Math.cos(angLocal), rock.rx * Math.sin(angLocal)));
      const surfaceDist = d - effR;
      if (surfaceDist < 0.78 && surfaceDist > -0.45) {
        if (moveLen > 0.05) {
          const dot = (-dx * moveX - dz * moveZ) / (d * moveLen);
          if (dot < 0.22) continue;
        }
        if (surfaceDist < bestDist) {
          bestDist = surfaceDist;
          best = rock;
        }
      }
    }
    return best;
  }

  /**
   * Resolves on-foot / wading / swimming movement with smooth sliding around:
   * - Boathouse L-shaped cabin walls & left rope guardrail (when on deck) or dock pilings & moored dinghy (when in water)
   * - Weeping Willow trunk, Waterfall cliff wall, East Islet trees/beacon, Emergent lake boulders, SE Campsite tent & fire
   * - Parked wooden skiff capsule hull & outer forest perimeter!
   */
  public resolveCharacterMovement(
    _curX: number,
    curY: number,
    _curZ: number,
    nextX: number,
    nextZ: number,
    skiffX: number,
    skiffZ: number,
    skiffYaw: number
  ): { x: number; z: number } {
    let rx = nextX;
    let rz = nextZ;
    const charRadius = 0.32;

    const pushCircle = (ox: number, oz: number, r: number) => {
      const dx = rx - ox;
      const dz = rz - oz;
      const d = Math.hypot(dx, dz);
      const minD = r + charRadius;
      if (d < minD) {
        const nx = d > 0.0001 ? dx / d : 1;
        const nz = d > 0.0001 ? dz / d : 0;
        rx = ox + nx * minD;
        rz = oz + nz * minD;
      }
    };

    const pushBoathouseAABB = (minX: number, maxX: number, minZ: number, maxZ: number) => {
      const [lx, lz] = this.worldToBoathouseLocal(rx, rz);
      if (lx > minX && lx < maxX && lz > minZ && lz < maxZ) {
        const dLeft = lx - minX;
        const dRight = maxX - lx;
        const dBack = lz - minZ;
        const dFront = maxZ - lz;
        const m = Math.min(dLeft, dRight, dBack, dFront);
        let nlx = lx;
        let nlz = lz;
        if (m === dLeft) nlx = minX;
        else if (m === dRight) nlx = maxX;
        else if (m === dBack) nlz = minZ;
        else nlz = maxZ;
        [rx, rz] = this.boathouseLocalToWorld(nlx, nlz);
      }
    };

    // 1. Boathouse Architecture Collision
    if (curY > 0.65) {
      // Solid L-shaped clapboard cabin wings on the deck (leaving front dock, right veranda & staircase wide open!)
      pushBoathouseAABB(-2.42, 0.42, -2.52, 2.02);
      pushBoathouseAABB(0.20, 2.42, -2.52, 0.52);
      // Left-side rope guardrail (`lx = -2.38, lz = 1.0..3.85`)
      const [lx, lz] = this.worldToBoathouseLocal(rx, rz);
      if (lz > 0.95 && lz < 3.95 && lx < -2.12 && lx > -2.65) {
        [rx, rz] = this.boathouseLocalToWorld(-2.12, lz);
      }
    } else {
      // Water-level pilings + moored wooden dinghy next to landing platform
      const pilings: [number, number][] = [
        [-2.25, -2.35], [0.0, -2.35], [2.25, -2.35],
        [-2.25, 0.85], [0.0, 0.85], [2.25, 0.85],
        [-2.25, 3.85], [0.0, 3.85], [2.25, 3.85]
      ];
      for (const [px, pz] of pilings) {
        const [wx, wz] = this.boathouseLocalToWorld(px, pz);
        pushCircle(wx, wz, 0.22);
      }
      const [dinghyX, dinghyZ] = this.boathouseLocalToWorld(3.95, 3.65);
      pushCircle(dinghyX, dinghyZ, 0.72);
    }

    // 2. Natural Landmarks, Tree Trunks & Campsite Props
    //    (Waterfall cliff ledges & emergent boulders are handled with height-aware colliders via `this.climbableRocks`
    //     so players can climb & stand on top of every single rock without being shoved off!)
    pushCircle(-17.2, -8.6, 1.15); // Gnarled Weeping Willow trunk
    pushCircle(14.25, 4.98, 0.52); // East Islet Cloud-Pad Bonsai trunk
    pushCircle(15.48, 5.68, 0.52); // East Islet Pine trunk
    pushCircle(11.8, 3.5, 0.36);   // East Islet channel beacon post

    // Southeast Campsite A-Frame Tent & Stone Campfire Ring
    const [campBaseX, campBaseZ] = this.getShoreWorldPoint(0.74, 2.5);
    const campYaw = Math.atan2(-campBaseX, -campBaseZ) + 0.25;
    const cc = Math.cos(campYaw);
    const cs = Math.sin(campYaw);
    const tentWx = campBaseX + (-1.15 * cc + -0.55 * cs);
    const tentWz = campBaseZ + (1.15 * cs + -0.55 * cc);
    const fireWx = campBaseX + (0.65 * cc + 1.15 * cs);
    const fireWz = campBaseZ + (-0.65 * cs + 1.15 * cc);
    pushCircle(tentWx, tentWz, 1.25);
    pushCircle(fireWx, fireWz, 0.58);

    // 3. Parked Wooden Skiff 3-Sphere Capsule Hull Collider (so swimming around your boat feels physical!)
    if (curY < 0.72) {
      const sinB = Math.sin(skiffYaw);
      const cosB = Math.cos(skiffYaw);
      for (const localZ of [-1.05, 0.0, 1.05]) {
        pushCircle(skiffX + sinB * localZ, skiffZ + cosB * localZ, 0.68);
      }
    }

    // 3b. Solid Physics Colliders for ALL Village Houses (OBB), Park Benches, Pavilion Pillars,
    //     Park Trees, Streetlamps, Shoreline Rocks & Forest Tree Trunks (2 iterations for tight corners!)
    for (let iter = 0; iter < 2; iter++) {
      for (const box of this.villageBoxColliders) {
        const dx = rx - box.cx;
        const dz = rz - box.cz;
        const cosY = Math.cos(box.yaw);
        const sinY = Math.sin(box.yaw);
        // Exact inverse of Three.js rotation.y: world -> box local
        const lx = dx * cosY - dz * sinY;
        const lz = dx * sinY + dz * cosY;
        const ex = box.hx + charRadius;
        const ez = box.hz + charRadius;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          const penX = ex - Math.abs(lx);
          const penZ = ez - Math.abs(lz);
          let nlx = lx;
          let nlz = lz;
          if (penX < penZ) {
            nlx = lx >= 0 ? ex : -ex;
          } else {
            nlz = lz >= 0 ? ez : -ez;
          }
          // Exact Three.js rotation.y: box local -> world
          rx = box.cx + nlx * cosY + nlz * sinY;
          rz = box.cz - nlx * sinY + nlz * cosY;
        }
      }
      for (const c of this.villageCircleColliders) {
        pushCircle(c.x, c.z, c.r);
      }
      for (const c of this.worldCircleColliders) {
        pushCircle(c.x, c.z, c.r);
      }
      // Waterfall terraced cliff ledges & climbable boulders: tight rotated-ellipse walls until climbed atop!
      for (const rock of this.climbableRocks) {
        if (curY < rock.topY - 0.34) {
          const dx = rx - rock.x;
          const dz = rz - rock.z;
          const cosY = Math.cos(rock.yaw);
          const sinY = Math.sin(rock.yaw);
          const lx = dx * cosY - dz * sinY;
          const lz = dx * sinY + dz * cosY;
          const ex = rock.rx + charRadius;
          const ez = rock.rz + charRadius;
          const q = Math.hypot(lx / ex, lz / ez);
          if (q < 1.0) {
            const scale = q > 0.0001 ? 1.0 / q : 1.0;
            const nlx = q > 0.0001 ? lx * scale : ex;
            const nlz = q > 0.0001 ? lz * scale : 0;
            rx = rock.x + nlx * cosY + nlz * sinY;
            rz = rock.z - nlx * sinY + nlz * cosY;
          }
        }
      }
    }

    // 4. Expanded Walkable Perimeter (360-degree lakeside promenade + South Village + West City + North Farm!):
    const ang = Math.atan2(rz, rx);
    const southExpansion = THREE.MathUtils.smoothstep(rz, 4.0, 20.0) * 18.5;
    const neWaterfallExpansion =
      THREE.MathUtils.smoothstep(rx, 14.0, 26.0) * THREE.MathUtils.smoothstep(-rz, 10.0, 22.0) * 7.5;
    const dCityAng = Math.abs(Math.atan2(Math.sin(ang - 3.10), Math.cos(ang - 3.10)));
    const cityExpansion = (1.0 - THREE.MathUtils.smoothstep(dCityAng, 0.20, 0.44)) * 46.5;
    const dFarmAng = Math.abs(Math.atan2(Math.sin(ang - 4.32), Math.cos(ang - 4.32)));
    const farmExpansion = (1.0 - THREE.MathUtils.smoothstep(dFarmAng, 0.22, 0.46)) * 46.5;
    const maxR =
      this.getShoreRadius(ang) +
      12.5 +
      southExpansion +
      neWaterfallExpansion +
      Math.max(cityExpansion, farmExpansion);
    const ellipDist = Math.hypot(rx * 0.92, rz * 0.96);
    if (ellipDist > maxR) {
      const scale = maxR / ellipDist;
      rx *= scale;
      rz *= scale;
    }

    return { x: rx, z: rz };
  }

  /**
   * Finds the most natural disembark point from the skiff:
   * - Prefers stepping straight onto a nearby dry dock, boat-landing platform, fishing pier, island, or beach (`<= 2.9m`)!
   * - Otherwise hops cleanly over the gunwale into navigable water alongside the boat!
   */
  public findNearestDisembarkSpot(
    boatX: number,
    boatZ: number,
    boatYaw: number
  ): { x: number; y: number; z: number; yaw: number; intoWater: boolean } {
    // Check 16 radial candidates around the boat for dry wood/sand/grass landing (`dist = 1.45..2.85m`)
    let bestDry: { x: number; y: number; z: number; dist: number } | null = null;

    // Explicit priority check for Boathouse Boat-Landing Platform (`lx = 2.85, lz = 3.65`)
    const [landWx, landWz] = this.boathouseLocalToWorld(2.85, 3.65);
    const dLanding = Math.hypot(landWx - boatX, landWz - boatZ);
    if (dLanding <= 3.35) {
      const surf = this.sampleWalkableSurface(landWx, landWz, 0.35);
      return {
        x: landWx,
        y: surf.height,
        z: landWz,
        yaw: Math.atan2(landWx - boatX, landWz - boatZ),
        intoWater: false
      };
    }

    for (const r of [1.65, 2.25, 2.80]) {
      for (let i = 0; i < 16; i++) {
        const a = boatYaw + Math.PI * 0.5 + (i / 16) * Math.PI * 2;
        const cx = boatX + Math.sin(a) * r;
        const cz = boatZ + Math.cos(a) * r;
        const resolved = this.resolveCharacterMovement(cx, 1.15, cz, cx, cz, boatX, boatZ, boatYaw);
        if (Math.hypot(resolved.x - cx, resolved.z - cz) > 0.25) continue;
        const surf = this.sampleWalkableSurface(cx, cz, 1.15);
        if (surf.waterDepth <= 0.16 && surf.height >= -0.14) {
          if (!bestDry || r < bestDry.dist) {
            bestDry = { x: cx, y: surf.height, z: cz, dist: r };
          }
        }
      }
      if (bestDry) break;
    }

    if (bestDry) {
      return {
        x: bestDry.x,
        y: bestDry.y,
        z: bestDry.z,
        yaw: Math.atan2(bestDry.x - boatX, bestDry.z - boatZ),
        intoWater: false
      };
    }

    // Open water: hop cleanly off starboard or port gunwale (`1.35m` perpendicular to hull)!
    const cosB = Math.cos(boatYaw);
    const sinB = Math.sin(boatYaw);
    for (const side of [1, -1] as const) {
      const wx = boatX + cosB * side * 1.38;
      const wz = boatZ - sinB * side * 1.38;
      const res = this.resolveCharacterMovement(wx, 0, wz, wx, wz, boatX, boatZ, boatYaw);
      const surf = this.sampleWalkableSurface(res.x, res.z, 0);
      return {
        x: res.x,
        y: surf.height,
        z: res.z,
        yaw: Math.atan2(res.x - boatX, res.z - boatZ),
        intoWater: surf.waterDepth > 0.35
      };
    }

    return { x: boatX + 1.35, y: -1.5, z: boatZ, yaw: boatYaw, intoWater: true };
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
    const geo = new THREE.PlaneGeometry(236, 236, 184, 184);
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
    return createFoliageMassAsset('conifer-dense', seed, height, false);
  }

  private createBirchTree(height: number, seed: number): THREE.Group {
    return createFoliageMassAsset('meadow-birch', seed, height, false);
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
      if (scaleX > 0.72) {
        this.worldCircleColliders.push({ x: rx, z: rz, r: scaleX * 0.72 });
      }
    }

    // Batch static cattails, driftwood logs & shoreline stones into minimal draw calls
    this.batchStaticMeshes(floraRoot);

    // 4. Stylized Ghibli / SpeedTree Forest & Botanical Shoreline Ring powered by `koerye/foliage-mass-prototype`!
    // Kept on `foliageMassRoot` (unbatched so custom SSS/bark/moss/wind shaders & vertex colors work 100% natively!)
    const foliageMassRoot = new THREE.Group();
    this.aboveWaterGroup.add(foliageMassRoot);

    const treeCycle: CoveFoliageVariant[] = [
      'conifer-dense',
      'meadow-birch',
      'ghibli-cloud-oak',
      'painterly-oak',
      'sakura-bonsai',
      'conifer-tall',
      'maple-autumn',
      'meadow-birch',
      'bamboo-grove',
      'feathery-poplar'
    ];

    for (let t = 0; t < 40; t++) {
      const ang = (t / 40) * Math.PI * 2 + (t % 2) * 0.035;
      // Leave clear canyon opening around NE waterfall (`ang ~ 5.64 / -0.64`)
      const dWf = Math.abs(Math.atan2(Math.sin(ang + 0.64), Math.cos(ang + 0.64)));
      if (dWf < 0.26) continue;
      // Leave clear corridors for West City Boulevard (`ang ~ 3.10`) and North Farm Road (`ang ~ 4.32`)!
      const dCity = Math.abs(Math.atan2(Math.sin(ang - 3.10), Math.cos(ang - 3.10)));
      const dFarm = Math.abs(Math.atan2(Math.sin(ang - 4.32), Math.cos(ang - 4.32)));
      if (dCity < 0.34 || dFarm < 0.36) continue;
      // Keep the South/SW/SE Vietnamese village, park & villa peninsula clear of random forest trees
      if (ang > 0.34 && ang < 2.52) continue;

      const variant = treeCycle[t % treeCycle.length];
      // Place ALL forest trees strictly OUTSIDE the 360-degree white lakeside promenade (never inside the walkway!)
      const minInland = dWf < 0.60 ? 16.4 : 10.6;
      const inland = minInland + (t % 4) * 2.4;
      const [tx, tz] = this.getShoreWorldPoint(ang, inland);
      const ty = Math.max(0.18, this.getBedHeight(tx, tz));

      const targetH =
        variant === 'feathery-poplar' || variant === 'conifer-tall'
          ? 6.6 + (t % 3) * 0.9
          : variant === 'bamboo-grove'
            ? 5.4 + (t % 3) * 0.7
            : 4.8 + (t % 4) * 0.75;

      const tree = createFoliageMassAsset(variant, t, targetH, false);
      tree.position.set(tx, ty - 0.12, tz);
      tree.rotation.y = (t * 1.37) % (Math.PI * 2);
      foliageMassRoot.add(tree);
      this.worldCircleColliders.push({ x: tx, z: tz, r: variant === 'bamboo-grove' ? 0.65 : 0.52 });
    }

    // 5. Lush Botanical Shrubs, Wild-Rose Bushes, Hydrangeas, Cosmos, Ferns & Stemmed Flowerbeds along grassy banks!
    const shrubCycle: CoveFoliageVariant[] = [
      'shrub-wildrose',
      'hydrangea-bush',
      'cosmos-bush',
      'fern-clump',
      'flowerbed-gold',
      'violet-groundcover'
    ];
    for (let f = 0; f < 34; f++) {
      const ang = (f / 34) * Math.PI * 2 + 0.17;
      const dWf = Math.abs(Math.atan2(Math.sin(ang + 0.64), Math.cos(ang + 0.64)));
      if (dWf < 0.28) continue;
      // Keep shrubs strictly on the beach bank (1.35..3.25m) so ZERO foliage pokes into the 4.7..8.1m white promenade!
      const [fx, fz] = this.getShoreWorldPoint(ang, 1.35 + (f % 3) * 0.92);
      const fy = this.getBedHeight(fx, fz);
      if (fy < 0.15) continue;

      const sVar = shrubCycle[f % shrubCycle.length];
      const sHeight =
        sVar === 'shrub-wildrose'
          ? 1.15 + (f % 2) * 0.2
          : sVar === 'fern-clump'
            ? 0.9 + (f % 2) * 0.18
            : sVar === 'violet-groundcover'
              ? 0.34
              : 0.68 + (f % 3) * 0.12;

      const plant = createFoliageMassAsset(sVar, f, sHeight, false);
      plant.position.set(fx, fy - 0.04, fz);
      plant.rotation.y = f * 1.9;
      foliageMassRoot.add(plant);
    }

    // 6. Scenic NW Headland & Willow-Island Accents (100% grounded on mossy island / shoreline bank!)
    const [nwBx, nwBz] = this.getShoreWorldPoint(-2.32, 2.0);
    const bhBamboo = createFoliageMassAsset('bamboo-grove', 0, 5.8, true);
    bhBamboo.position.set(nwBx, Math.max(0.22, this.getBedHeight(nwBx, nwBz)) - 0.08, nwBz);
    bhBamboo.rotation.y = 0.6;
    foliageMassRoot.add(bhBamboo);

    const [nwSx, nwSz] = this.getShoreWorldPoint(-2.06, 2.2);
    const bhSakura = createFoliageMassAsset('sakura-bonsai', 0, 5.4, true);
    bhSakura.position.set(nwSx, Math.max(0.24, this.getBedHeight(nwSx, nwSz)) - 0.08, nwSz);
    bhSakura.rotation.y = -0.55;
    foliageMassRoot.add(bhSakura);

    // Freeze static world matrices on foliage trees/shrubs (wind sway runs 100% on GPU vertex shaders!)
    foliageMassRoot.updateMatrixWorld(true);
    foliageMassRoot.traverse((o) => {
      o.matrixAutoUpdate = false;
    });

    // Companion Dwarf Sakura Bonsai perched right on the mossy Willow Island bank (`(-18.2, -9.4)`)!
    const willowIslandSakura = createFoliageMassAsset('sakura-bonsai', 1, 3.8, true);
    willowIslandSakura.position.set(-18.3, 0.28, -9.5);
    willowIslandSakura.rotation.y = 0.95;
    this.group.add(willowIslandSakura);

    const [nwHx, nwHz] = this.getShoreWorldPoint(-2.19, 1.35);
    const bhHydrangea = createFoliageMassAsset('hydrangea-bush', 1, 0.82, true);
    bhHydrangea.position.set(nwHx, Math.max(0.18, this.getBedHeight(nwHx, nwHz)) - 0.04, nwHz);
    foliageMassRoot.add(bhHydrangea);
  }

  /**
   * Realistic Handcrafted Waterfront Timber Boathouse, Covered Veranda, Boat-Landing Steps,
   * Stone Chimney & Lived-In Fisherman Props!
   */
  private buildBoathouseAndDock(): void {
    const res = buildRealisticWaterfrontBoathouse({
      parentGroup: this.group,
      underwaterUniforms: this.underwaterUniforms,
      windowPaneMat: this.boathouseWindowMat,
      lanternGlassMat: this.shoreLanternGlassMat,
      haloTex: this.createHaloTexture(255, 210, 125)
    });

    this.mooredDinghy = res.mooredDinghy;
    this.boathouseHalo = res.boathouseHalo;
    this.boathouseLantern.position.copy(res.lanternWorldPos);
    this.scene.add(this.boathouseLantern);

    this.obstacles.push({ x: -10.8, z: -7.9, r: 3.6 });
    this.obstacles.push({ x: -10.2, z: -5.2, r: 2.5 });
    this.obstacles.push({ x: -7.15, z: -5.35, r: 1.45 }); // Boat-landing steps & moored wooden dinghy
  }

  /**
   * Lush Gnarled Lakeside Weeping Willow with Detailed Leaf Crowns & Feathered Leaf-Spray Curtains!
   */
  private buildWeepingWillow(): void {
    buildRealisticWeepingWillow(this.group, this.underwaterUniforms, this.willowFronds);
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

    const wfCos = Math.cos(wfGroup.rotation.y);
    const wfSin = Math.sin(wfGroup.rotation.y);
    const wfLocalToWorld = (lx: number, lz: number): [number, number] => [
      wfGroup.position.x + lx * wfCos + lz * wfSin,
      wfGroup.position.z - lx * wfSin + lz * wfCos
    ];

    const measureTightRockBounds = (
      geo: THREE.BufferGeometry,
      baseY: number,
      extraGeo?: THREE.BufferGeometry,
      extraBaseY = 0
    ): { rx: number; rz: number; topY: number } => {
      const scan = (g: THREE.BufferGeometry, yOff: number) => {
        const p = g.attributes.position;
        let maxY = -Infinity;
        let maxX = 0;
        let maxZ = 0;
        for (let i = 0; i < p.count; i++) {
          const vx = p.getX(i);
          const vy = p.getY(i) + yOff;
          const vz = p.getZ(i);
          if (vy > maxY) maxY = vy;
          if (vy >= -0.08) {
            if (Math.abs(vx) > maxX) maxX = Math.abs(vx);
            if (Math.abs(vz) > maxZ) maxZ = Math.abs(vz);
          }
        }
        let sumTop = 0;
        let cntTop = 0;
        for (let i = 0; i < p.count; i++) {
          const vy = p.getY(i) + yOff;
          if (vy >= maxY - 0.14) {
            sumTop += vy;
            cntTop++;
          }
        }
        return {
          maxX,
          maxZ,
          topY: cntTop > 0 ? sumTop / cntTop : maxY
        };
      };
      const main = scan(geo, baseY);
      let topY = main.topY;
      if (extraGeo) {
        const cap = scan(extraGeo, extraBaseY);
        topY = Math.max(topY, cap.topY);
      }
      return {
        rx: Math.max(0.40, main.maxX * 0.90),
        rz: Math.max(0.40, main.maxZ * 0.90),
        topY: topY - 0.02
      };
    };

    ledges.forEach(([lx, ly, lz, rx, ry, rz, seed, hasMoss]) => {
      const rockGeo = this.createSculptedRockGeo(rx, ry, rz, seed, 'horizontal', 0.08, true, 3);
      const rock = new THREE.Mesh(rockGeo, cliffMat);
      rock.position.set(lx, ly, lz);
      rock.castShadow = true;
      rock.receiveShadow = true;
      wfGroup.add(rock);

      let mossGeo: THREE.BufferGeometry | undefined;
      const mossY = ly + ry * 0.53;
      if (hasMoss) {
        mossGeo = this.createSculptedRockGeo(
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
        moss.position.set(lx, mossY, lz);
        moss.receiveShadow = true;
        wfGroup.add(moss);
      }

      const [rwx, rwz] = wfLocalToWorld(lx, lz);
      const tight = measureTightRockBounds(rockGeo, ly, mossGeo, mossY);
      this.climbableRocks.push({
        x: rwx,
        z: rwz,
        rx: tight.rx,
        rz: tight.rz,
        r: (tight.rx + tight.rz) * 0.5,
        yaw: wfGroup.rotation.y,
        topY: tight.topY
      });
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

      const [wwx, wwz] = wfLocalToWorld(wx, wz);
      const tight = measureTightRockBounds(wGeo, wy);
      this.climbableRocks.push({
        x: wwx,
        z: wwz,
        rx: tight.rx,
        rz: tight.rz,
        r: (tight.rx + tight.rz) * 0.5,
        yaw: wfGroup.rotation.y,
        topY: tight.topY
      });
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
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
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
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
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
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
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
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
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

    // Crown the upper waterfall canyon cliffs with Crimson Autumn Maple, Cloud-Pad Bonsai & Mountain Conifer!
    const leftCliffMaple = createFoliageMassAsset('maple-autumn', 0, 5.2, true);
    leftCliffMaple.position.set(-3.35, 4.65, -2.35);
    leftCliffMaple.rotation.y = 0.65;
    wfGroup.add(leftCliffMaple);

    const rightCliffPine = createFoliageMassAsset('conifer-tall', 0, 6.2, true);
    rightCliffPine.position.set(3.25, 4.82, -2.25);
    wfGroup.add(rightCliffPine);

    const cliffBonsai = createFoliageMassAsset('bonsai-cloud-pine', 1, 3.2, true);
    cliffBonsai.position.set(2.55, 2.15, 0.95);
    cliffBonsai.rotation.y = -2.2;
    wfGroup.add(cliffBonsai);

    // Mist-loving ferns & hydrangeas on the lower waterfall rock shelves
    const wfFernL = createFoliageMassAsset('fern-clump', 0, 0.95, true);
    wfFernL.position.set(-2.35, 1.05, 1.68);
    wfGroup.add(wfFernL);

    const wfFernR = createFoliageMassAsset('fern-clump', 1, 0.9, true);
    wfFernR.position.set(2.55, 0.98, 1.82);
    wfGroup.add(wfFernR);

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

    // Iconic `koerye/foliage-mass-prototype` Horizontal Cloud-Pad Bonsai (`卧枝云片古树`) + Painterly Conifer + Ferns on East Islet!
    const isletBonsai = createFoliageMassAsset('bonsai-cloud-pine', 0, 4.2, true);
    isletBonsai.position.set(-0.25, 0.88, -0.22);
    isletBonsai.rotation.y = 0.55;
    isletGroup.add(isletBonsai);

    const isletPine = createFoliageMassAsset('conifer-dense', 1, 4.8, true);
    isletPine.position.set(0.98, 0.68, 0.48);
    isletPine.rotation.z = -0.06;
    isletGroup.add(isletPine);

    const isletRoseBush = createFoliageMassAsset('shrub-wildrose', 0, 1.05, true);
    isletRoseBush.position.set(0.25, 0.65, 0.65);
    isletGroup.add(isletRoseBush);

    const isletFern = createFoliageMassAsset('fern-clump', 0, 0.85, true);
    isletFern.position.set(-1.18, 0.36, 0.72);
    isletGroup.add(isletFern);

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

    // Hero Twisted Ancient Sakura Bonsai (`盘曲古樱`) & Bamboo Grove framing the SW Fishing Pier shorehead!
    const pierSakura = createFoliageMassAsset('sakura-bonsai', 1, 5.4, true);
    pierSakura.position.set(-2.55, 0.32, -1.15);
    pierSakura.rotation.y = 0.85;
    pierGroup.add(pierSakura);

    const pierBamboo = createFoliageMassAsset('bamboo-grove', 1, 5.5, true);
    pierBamboo.position.set(2.45, 0.28, -0.95);
    pierGroup.add(pierBamboo);

    const pierCosmos = createFoliageMassAsset('cosmos-bush', 0, 0.78, true);
    pierCosmos.position.set(-1.65, 0.28, -0.35);
    pierGroup.add(pierCosmos);

    // Batch all static wooden planks, pilings & benches on the SW pier while preserving foliage wind shaders & halo!
    this.batchStaticMeshes(pierGroup, new Set<THREE.Object3D>([pierSakura, pierBamboo, pierCosmos]));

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
    this.aboveWaterGroup.add(campGroup);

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

    // Cozy Campsite Canopy: Crimson Autumn Maple, Ghibli Cloud Oak & Flowering Wild-Rose Shrubs!
    const campMaple = createFoliageMassAsset('maple-autumn', 1, 5.1, true);
    campMaple.position.set(-2.85, -0.05, -2.15);
    campMaple.rotation.y = 1.15;
    campGroup.add(campMaple);

    const campCloudOak = createFoliageMassAsset('ghibli-cloud-oak', 0, 4.9, true);
    campCloudOak.position.set(2.55, -0.05, -1.95);
    campCloudOak.rotation.y = -0.8;
    campGroup.add(campCloudOak);

    const campWildRose = createFoliageMassAsset('shrub-wildrose', 1, 1.1, true);
    campWildRose.position.set(-2.35, -0.04, 0.65);
    campGroup.add(campWildRose);

    const campFlowers = createFoliageMassAsset('flowerbed-gold', 0, 0.55, false);
    campFlowers.position.set(2.15, -0.02, 0.75);
    campGroup.add(campFlowers);

    // Batch static tent, logs & fire-ring stones while preserving animated flames, halo & foliage shaders!
    this.batchStaticMeshes(
      campGroup,
      new Set<THREE.Object3D>([
        ...this.campfireFlames,
        campMaple,
        campCloudOak,
        campWildRose,
        campFlowers
      ])
    );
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
    this.batchStaticMeshes(subStaticRoot);

    // Scenic Emergent Lake Boulders protruding naturally above the water surface with exact mesh-fitted colliders!
    buildEmergentLakeBoulders(this.group, this.underwaterUniforms, this.obstacles, this.climbableRocks);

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
    buildDynamicLotusAndLilyEcosystem(
      this.aboveWaterGroup,
      (x, z) => this.getBedHeight(x, z),
      this.floraUniforms
    );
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
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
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

  public update(
    dt: number,
    elapsed: number,
    boatLanternWorldPos: THREE.Vector3,
    boatWorldPos?: THREE.Vector3
  ): void {
    this.waterUniforms.uTime.value = elapsed;
    this.waterfallUniforms.uTime.value = elapsed;
    this.underwaterUniforms.uTime.value = elapsed;
    updateFoliageMassWind(elapsed, this.currentWeather === 'rain');
    (this.waterUniforms.uBoatLanternPos.value as THREE.Vector3).copy(boatLanternWorldPos);
    this.underwaterUniforms.uBoatLightPos.value.copy(boatLanternWorldPos);
    this.floraUniforms.uFloraBoatPos.value.copy(boatWorldPos ?? boatLanternWorldPos);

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
    // Keep high-resolution shadow frustum centered around active player/boat focus across the entire lake!
    const focusPos = boatWorldPos ?? boatLanternWorldPos;
    this.sunLight.target.position.set(focusPos.x, 0, focusPos.z);
    this.sunLight.position.set(
      focusPos.x + this.sunOffset.x,
      this.sunOffset.y,
      focusPos.z + this.sunOffset.z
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

    // Realistic window glass: cool shadowy interior depth by day, cozy warm amber hearth glow at dusk/night!
    const winLit = Math.min(1, lStr * 0.95);
    this.boathouseWindowMat.color.setRGB(
      THREE.MathUtils.lerp(0.18, 0.94, winLit),
      THREE.MathUtils.lerp(0.26, 0.72, winLit),
      THREE.MathUtils.lerp(0.32, 0.38, winLit)
    );
    for (const vWin of this.villageWindowMaterials) {
      vWin.color.copy(this.boathouseWindowMat.color);
    }
    // Smooth distance-attenuated intensity for village/villa lamps (NEVER toggle `.visible` per frame,
    // which causes WebGL program recompiles & lighting flicker!)
    const lampTargetIntensity = lStr * 1.15;
    const lampWorldPos = this.tmpDirVec;
    for (const vLamp of this.villageLampLights) {
      if (lampTargetIntensity <= 0.02) {
        vLamp.intensity = 0;
      } else {
        vLamp.getWorldPosition(lampWorldPos);
        const dLamp = Math.hypot(lampWorldPos.x - focusPos.x, lampWorldPos.z - focusPos.z);
        const distFade = THREE.MathUtils.clamp((30 - dLamp) / 10, 0, 1);
        vLamp.intensity = lampTargetIntensity * distFade;
      }
    }
    for (const vGlass of this.villageLampGlassMaterials) {
      vGlass.color.setRGB(
        THREE.MathUtils.lerp(0.86, 1.0, winLit),
        THREE.MathUtils.lerp(0.84, 0.88, winLit),
        THREE.MathUtils.lerp(0.76, 0.56, winLit)
      );
    }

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
          x1 = focusPos.x + (Math.random() - 0.5) * 38;
          y1 = 15 + Math.random() * 5;
          z1 = focusPos.z + (Math.random() - 0.5) * 38;
        }
        rPos.setXYZ(i, x1, y1, z1);
        rPos.setXYZ(i + 1, x1 - 0.24, y1 - 1.35, z1 + 0.1);
      }
      rPos.needsUpdate = true;

      this.rainDropTimer -= dt;
      if (this.rainDropTimer <= 0) {
        this.rainDropTimer = 0.07;
        const rx = focusPos.x + (Math.random() - 0.5) * 24;
        const rz = focusPos.z + (Math.random() - 0.5) * 24;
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
