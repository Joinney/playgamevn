import * as THREE from 'three';
import { TopoMapLabels, TopoPoiLabel, TopoRoadLabel } from './TopoMapLabels';
import {
  createDakLakGroundTexture,
  createRoofTileTexture,
  createVietnameseFacadeTexture
} from './TopoMapTextures';

interface GeoJsonFeature {
  type: string;
  properties?: Record<string, unknown>;
  geometry?: {
    type: string;
    coordinates: unknown;
  };
}

interface GeoJsonCollection {
  type: string;
  features: GeoJsonFeature[];
}

interface BuildingBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const ORIGIN_X = 192641.5;
const ORIGIN_Y = 1373512.4;
const GRID_CELL_SIZE = 20;
const MAP_BOUND = 1340;

const WALL_PALETTE = [
  new THREE.Color(0xf4ead8), // Warm cream plaster
  new THREE.Color(0xefe1c6), // Sunlit stucco
  new THREE.Color(0xe9d3b8), // Soft sand ochre
  new THREE.Color(0xe5ece8), // Pale mint plaster
  new THREE.Color(0xf2dfd3), // Soft peach stucco
  new THREE.Color(0xe6ebf2), // Light sky concrete
  new THREE.Color(0xebd8ae)  // Classic Vietnamese yellow wall
];

const ROOF_PALETTE = [
  new THREE.Color(0xb8523c), // Terracotta tile
  new THREE.Color(0x9d4434), // Deep clay tile
  new THREE.Color(0x52677a), // Corrugated blue-slate
  new THREE.Color(0x4b6e58), // Corrugated forest green
  new THREE.Color(0x7c746c), // Concrete flat roof
  new THREE.Color(0xa65c42)  // Warm rust roof
];

function utmToWorldX(x: number): number {
  return x - ORIGIN_X;
}

function utmToWorldZ(y: number): number {
  return -(y - ORIGIN_Y);
}

/**
 * Dedicated Real-World 3D Town Map Scene (`a1` + `a2` TopoExport GeoJSON datasets).
 * - Merges 1,200+ 3D buildings, road networks, rivers/waterways, and 4,500+ instanced trees
 *   into a handful of draw calls for a locked 60 FPS experience.
 * - Uses a 20m spatial hash grid for O(1) smooth sliding collision against every building.
 * - Managed by `MapSceneManager` so switching maps NEVER recreates the 3D character!
 */
export class TopoTownMapScene {
  public readonly group = new THREE.Group();
  public isLoaded = false;
  public isLoading = false;

  private loadPromise: Promise<void> | null = null;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private portalRing: THREE.Mesh;
  private portalBeacon: THREE.Mesh;
  private labels = new TopoMapLabels();
  private waterMat: THREE.MeshStandardMaterial | null = null;

  private spawnPoint = { x: 0, z: 0, yaw: 0 };
  private portalPos = { x: 4.5, z: 0 };

  private buildingGrid = new Map<string, BuildingBox[]>();
  private allBuildings: BuildingBox[] = [];

  constructor(scene: THREE.Scene) {
    this.group.name = 'TopoTownMapScene';
    this.group.visible = false;

    // Warm sunlit town lighting (toggled via setActive so 0 GPU cost when inactive)
    this.hemiLight = new THREE.HemisphereLight(0xdff3ff, 0x769f5c, 1.05);
    this.hemiLight.visible = false;
    this.group.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 1.95);
    this.sunLight.position.set(55, 88, 45);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1536, 1536);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 230;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.visible = false;
    this.group.add(this.sunLight);
    this.group.add(this.sunLight.target);

    // Base sunlit terrain ground plane covering full a1 + a2 + a3 + a4 (2.43km x 1.67km)
    const groundGeo = new THREE.PlaneGeometry(3400, 3400);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshLambertMaterial({ map: createDakLakGroundTexture() });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = 0;
    ground.receiveShadow = true;
    this.group.add(ground);
    this.group.add(this.labels.group);

    // Return-to-Lake Portal Pad (positioned next to spawnPoint once roads load)
    const portalGeo = new THREE.RingGeometry(1.05, 1.55, 32);
    portalGeo.rotateX(-Math.PI / 2);
    const portalMat = new THREE.MeshBasicMaterial({
      color: 0xffd25a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88
    });
    this.portalRing = new THREE.Mesh(portalGeo, portalMat);
    this.portalRing.position.set(this.portalPos.x, 0.14, this.portalPos.z);
    this.group.add(this.portalRing);

    const beaconGeo = new THREE.OctahedronGeometry(0.42, 0);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xffe07a,
      emissive: 0xffb830,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.2
    });
    this.portalBeacon = new THREE.Mesh(beaconGeo, beaconMat);
    this.portalBeacon.position.set(this.portalPos.x, 1.65, this.portalPos.z);
    this.group.add(this.portalBeacon);

    scene.add(this.group);
  }

  public setActive(active: boolean): void {
    this.group.visible = active;
    this.sunLight.visible = active;
    this.hemiLight.visible = active;
  }

  public getSpawnPoint(): { x: number; z: number; yaw: number } {
    return { ...this.spawnPoint };
  }

  public isAtReturnPortal(x: number, z: number): boolean {
    return Math.hypot(x - this.portalPos.x, z - this.portalPos.z) < 1.65;
  }

  public update(elapsed: number, focusPos: THREE.Vector3, cameraPos: THREE.Vector3): void {
    if (!this.group.visible) return;

    // Keep the directional shadow frustum centered smoothly around the persistent character
    const snapX = Math.round(focusPos.x / 2) * 2;
    const snapZ = Math.round(focusPos.z / 2) * 2;
    this.sunLight.position.set(snapX + 55, 88, snapZ + 45);
    this.sunLight.target.position.set(snapX, 0, snapZ);
    this.sunLight.target.updateMatrixWorld();

    // Gentle floating animation on the return portal beacon
    this.portalBeacon.position.y = 1.65 + Math.sin(elapsed * 2.6) * 0.18;
    this.portalBeacon.rotation.y = elapsed * 1.4;
    const pulse = 1 + Math.sin(elapsed * 3.0) * 0.06;
    this.portalRing.scale.set(pulse, 1, pulse);

    // Subtle sunlit shimmer on Hồ Lắk water
    if (this.waterMat) {
      this.waterMat.roughness = 0.20 + Math.sin(elapsed * 1.4) * 0.04;
    }

    // Distance-adaptive Vietnamese street signs & real Liên Sơn landmark badges
    this.labels.update(cameraPos);
  }

  public ensureLoaded(): Promise<void> {
    if (this.isLoaded) return Promise.resolve();
    if (this.loadPromise) return this.loadPromise;

    this.isLoading = true;
    this.loadPromise = this.loadGeoJsonDatasets()
      .then(() => {
        this.isLoaded = true;
        this.isLoading = false;
      })
      .catch((err) => {
        console.error('TopoTownMapScene: failed to load a1/a2 GeoJSON maps', err);
        this.isLoading = false;
        this.loadPromise = null;
      });
    return this.loadPromise;
  }

  private async fetchJson(url: string): Promise<GeoJsonCollection | null> {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      return (await res.json()) as GeoJsonCollection;
    } catch {
      return null;
    }
  }

  private async loadGeoJsonDatasets(): Promise<void> {
    const folders = ['a1', 'a2', 'a3', 'a4'];
    const [perTile, labelData] = await Promise.all([
      Promise.all(
        folders.map(async (dir) => {
          const [b, r, t, w0, w2] = await Promise.all([
            this.fetchJson(`/assets/maps/${dir}/buildings_3d_Buildings_Overture.geojson`),
            this.fetchJson(`/assets/maps/${dir}/roads_Transportation_Overture.geojson`),
            this.fetchJson(`/assets/maps/${dir}/trees_Trees_TPX.geojson`),
            this.fetchJson(`/assets/maps/${dir}/waterways_Base_Overture_0.geojson`),
            this.fetchJson(`/assets/maps/${dir}/waterways_Base_Overture_2.geojson`)
          ]);
          return { b, r, t, w0, w2 };
        })
      ),
      fetch('/assets/maps/lienson_labels.json')
        .then((res) => (res.ok ? (res.json() as Promise<{ roads: TopoRoadLabel[]; pois: TopoPoiLabel[] }>) : null))
        .catch(() => null)
    ]);

    const buildings: GeoJsonFeature[] = [];
    const roads: GeoJsonFeature[] = [];
    const trees: GeoJsonFeature[] = [];
    const waterways: GeoJsonFeature[] = [];

    for (const tile of perTile) {
      if (tile.b?.features) buildings.push(...tile.b.features);
      if (tile.r?.features) roads.push(...tile.r.features);
      if (tile.t?.features) trees.push(...tile.t.features);
      if (tile.w0?.features) waterways.push(...tile.w0.features);
      if (tile.w2?.features) waterways.push(...tile.w2.features);
    }

    this.buildWaterways(waterways);
    this.buildBuildings(buildings);
    this.buildRoadsAndPickSpawn(roads);
    this.buildTrees(trees);
    if (labelData) {
      this.labels.populate(labelData.roads ?? [], labelData.pois ?? [], utmToWorldX, utmToWorldZ);
    }
  }

  private buildWaterways(features: GeoJsonFeature[]): void {
    const seen = new Set<string>();
    const shapes: THREE.Shape[] = [];
    const streamPos: number[] = [];

    for (const f of features) {
      const geom = f.geometry;
      if (!geom) continue;

      // 1. Polygon / MultiPolygon rivers & lakes
      if (geom.type === 'MultiPolygon' || geom.type === 'Polygon') {
        const polygons: number[][][][] =
          geom.type === 'MultiPolygon'
            ? (geom.coordinates as number[][][][])
            : [geom.coordinates as number[][][]];

        for (const poly of polygons) {
          const ring = poly[0];
          if (!ring || ring.length < 3) continue;
          const fx = utmToWorldX(ring[0][0]);
          const fz = utmToWorldZ(ring[0][1]);
          const key = `poly_${Math.round(fx / 4)}_${Math.round(fz / 4)}_${ring.length}`;
          if (seen.has(key)) continue;
          seen.add(key);

          const shape = new THREE.Shape();
          for (let i = 0; i < ring.length; i++) {
            const wx = utmToWorldX(ring[i][0]);
            const wz = utmToWorldZ(ring[i][1]);
            if (i === 0) shape.moveTo(wx, -wz);
            else shape.lineTo(wx, -wz);
          }
          shapes.push(shape);
        }
        continue;
      }

      // 2. LineString / MultiLineString canals & streams (e.g. waterways_Base_Overture_2)
      if (geom.type === 'LineString' || geom.type === 'MultiLineString') {
        const lines: number[][][] =
          geom.type === 'LineString'
            ? [geom.coordinates as number[][]]
            : (geom.coordinates as number[][][]);
        const halfW = 2.4;

        for (const line of lines) {
          if (!line || line.length < 2) continue;
          for (let i = 0; i < line.length - 1; i++) {
            const ax = utmToWorldX(line[i][0]);
            const az = utmToWorldZ(line[i][1]);
            const bx = utmToWorldX(line[i + 1][0]);
            const bz = utmToWorldZ(line[i + 1][1]);
            const dx = bx - ax;
            const dz = bz - az;
            const len = Math.hypot(dx, dz);
            if (len < 0.2) continue;
            const nx = -dz / len;
            const nz = dx / len;
            const ex = (dx / len) * (halfW * 0.28);
            const ez = (dz / len) * (halfW * 0.28);
            this.pushRoadQuad(
              streamPos,
              ax - ex,
              az - ez,
              bx + ex,
              bz + ez,
              nx * halfW,
              nz * halfW,
              0.045
            );
          }
        }
      }
    }

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x2fa0ba,
      roughness: 0.22,
      metalness: 0.14
    });
    this.waterMat = waterMat;

    if (shapes.length > 0) {
      const waterGeo = new THREE.ShapeGeometry(shapes);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.y = 0.04;
      waterMesh.receiveShadow = true;
      this.group.add(waterMesh);
    }

    if (streamPos.length > 0) {
      const streamGeo = new THREE.BufferGeometry();
      streamGeo.setAttribute('position', new THREE.Float32BufferAttribute(streamPos, 3));
      streamGeo.computeVertexNormals();
      const streamMesh = new THREE.Mesh(streamGeo, waterMat);
      streamMesh.receiveShadow = true;
      this.group.add(streamMesh);
    }
  }

  private buildBuildings(features: GeoJsonFeature[]): void {
    const seen = new Set<string>();
    const wallPositions: number[] = [];
    const wallNormals: number[] = [];
    const wallColors: number[] = [];
    const wallUvs: number[] = [];

    const roofPositions: number[] = [];
    const roofNormals: number[] = [];
    const roofColors: number[] = [];
    const roofUvs: number[] = [];

    let colorSeed = 0;

    for (const f of features) {
      const geom = f.geometry;
      if (!geom) continue;
      const props = f.properties ?? {};
      const rawH = typeof props.height === 'number' ? props.height : Number(props.height) || 0;
      const minH = typeof props.min_height === 'number' ? props.min_height : 0;
      const h = THREE.MathUtils.clamp(rawH > 0.8 ? rawH : 4.2 + (colorSeed % 4) * 1.4, 3.2, 28);
      const baseH = Math.max(0, Math.min(minH, h - 2.0));

      const polygons: number[][][][] =
        geom.type === 'MultiPolygon'
          ? (geom.coordinates as number[][][][])
          : geom.type === 'Polygon'
            ? [geom.coordinates as number[][][]]
            : [];

      for (const poly of polygons) {
        const ring = poly[0];
        if (!ring || ring.length < 3) continue;

        // Convert ring to local XZ points and compute centroid + AABB
        const pts: THREE.Vector2[] = [];
        let minX = Infinity;
        let maxX = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        let sumX = 0;
        let sumZ = 0;

        // Exclude closing duplicate vertex if present
        const lastIdx =
          ring.length > 3 &&
          Math.abs(ring[0][0] - ring[ring.length - 1][0]) < 1e-4 &&
          Math.abs(ring[0][1] - ring[ring.length - 1][1]) < 1e-4
            ? ring.length - 1
            : ring.length;

        for (let i = 0; i < lastIdx; i++) {
          const wx = utmToWorldX(ring[i][0]);
          const wz = utmToWorldZ(ring[i][1]);
          pts.push(new THREE.Vector2(wx, wz));
          if (wx < minX) minX = wx;
          if (wx > maxX) maxX = wx;
          if (wz < minZ) minZ = wz;
          if (wz > maxZ) maxZ = wz;
          sumX += wx;
          sumZ += wz;
        }
        if (pts.length < 3) continue;

        const cx = sumX / pts.length;
        const cz = sumZ / pts.length;
        const key = `${Math.round(cx / 2.5)}_${Math.round(cz / 2.5)}`;
        if (seen.has(key)) continue;
        seen.add(key);

        // Register AABB in spatial hash grid for fast collision
        const box: BuildingBox = { minX, maxX, minZ, maxZ };
        this.allBuildings.push(box);
        this.insertBuildingBox(box);

        const wallCol = WALL_PALETTE[colorSeed % WALL_PALETTE.length];
        const roofCol = ROOF_PALETTE[(colorSeed * 3 + 1) % ROOF_PALETTE.length];
        colorSeed++;

        // Ensure consistent counter-clockwise winding in XZ (signed area)
        let area2 = 0;
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          area2 += a.x * b.y - b.x * a.y;
        }
        if (area2 < 0) {
          pts.reverse();
        }

        // Extrude vertical facade quads
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          const dx = b.x - a.x;
          const dz = b.y - a.y;
          const segLen = Math.hypot(dx, dz);
          if (segLen < 0.05) continue;

          // Outward normal for CCW polygon in XZ (x right, z down)
          const nx = -dz / segLen;
          const nz = dx / segLen;

          // Subtle directional shading tint per wall face for crisp architectural readability
          const shade = 0.88 + 0.12 * (nx * 0.6 + nz * 0.4);
          const wr = Math.min(1, wallCol.r * shade);
          const wg = Math.min(1, wallCol.g * shade);
          const wb = Math.min(1, wallCol.b * shade);

          // Triangle 1: a(base) -> b(base) -> b(top)
          wallPositions.push(a.x, baseH, a.y, b.x, baseH, b.y, b.x, h, b.y);
          // Triangle 2: a(base) -> b(top) -> a(top)
          wallPositions.push(a.x, baseH, a.y, b.x, h, b.y, a.x, h, a.y);

          const uSpan = Math.max(0.5, segLen / 4.4);
          const vSpan = Math.max(0.8, (h - baseH) / 3.4);
          wallUvs.push(0, 0, uSpan, 0, uSpan, vSpan, 0, 0, uSpan, vSpan, 0, vSpan);

          for (let k = 0; k < 6; k++) {
            wallNormals.push(nx, 0, nz);
            wallColors.push(wr, wg, wb);
          }
        }

        // Triangulate rooftop cap
        const tris = THREE.ShapeUtils.triangulateShape(pts, []);
        for (const tri of tris) {
          const p0 = pts[tri[0]];
          const p1 = pts[tri[1]];
          const p2 = pts[tri[2]];
          // Winding so normal points +Y
          roofPositions.push(p0.x, h, p0.y, p2.x, h, p2.y, p1.x, h, p1.y);
          roofUvs.push(p0.x / 4.2, p0.y / 4.2, p2.x / 4.2, p2.y / 4.2, p1.x / 4.2, p1.y / 4.2);
          for (let k = 0; k < 3; k++) {
            roofNormals.push(0, 1, 0);
            roofColors.push(roofCol.r, roofCol.g, roofCol.b);
          }
        }
      }
    }

    if (wallPositions.length > 0) {
      const wallGeo = new THREE.BufferGeometry();
      wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
      wallGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wallNormals, 3));
      wallGeo.setAttribute('color', new THREE.Float32BufferAttribute(wallColors, 3));
      wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));
      const wallMat = new THREE.MeshLambertMaterial({
        map: createVietnameseFacadeTexture(),
        vertexColors: true,
        side: THREE.DoubleSide
      });
      const wallMesh = new THREE.Mesh(wallGeo, wallMat);
      wallMesh.castShadow = true;
      wallMesh.receiveShadow = true;
      this.group.add(wallMesh);
    }

    if (roofPositions.length > 0) {
      const roofGeo = new THREE.BufferGeometry();
      roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofPositions, 3));
      roofGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roofNormals, 3));
      roofGeo.setAttribute('color', new THREE.Float32BufferAttribute(roofColors, 3));
      roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roofUvs, 2));
      const roofMat = new THREE.MeshLambertMaterial({
        map: createRoofTileTexture(),
        vertexColors: true,
        side: THREE.DoubleSide
      });
      const roofMesh = new THREE.Mesh(roofGeo, roofMat);
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      this.group.add(roofMesh);
    }
  }

  private buildRoadsAndPickSpawn(features: GeoJsonFeature[]): void {
    const asphaltPos: number[] = [];
    const curbPos: number[] = [];
    const dashPos: number[] = [];
    const lampSpots: { x: number; z: number }[] = [];
    const seenLamp = new Set<string>();

    let bestSpawnDist = Infinity;
    let bestSpawn = { x: 0, z: 0, yaw: 0 };

    for (const f of features) {
      const geom = f.geometry;
      if (!geom) continue;
      const props = f.properties ?? {};
      const roadType = String(props.type ?? '');
      const isMajor = roadType === 'Major' || roadType === 'Primary' || roadType === 'Highway';
      const rawW = typeof props.width === 'number' ? props.width : Number(props.width) || (isMajor ? 7.4 : 4.6);
      const roadW = THREE.MathUtils.clamp(rawW, 3.2, 12.5);
      const halfW = roadW * 0.5;
      const curbHalfW = halfW + (isMajor ? 1.05 : 0.65);

      const lines: number[][][] =
        geom.type === 'LineString'
          ? [geom.coordinates as number[][]]
          : geom.type === 'MultiLineString'
            ? (geom.coordinates as number[][][])
            : [];

      for (const line of lines) {
        if (!line || line.length < 2) continue;
        let lampAccum = 0;
        for (let i = 0; i < line.length - 1; i++) {
          const ax = utmToWorldX(line[i][0]);
          const az = utmToWorldZ(line[i][1]);
          const bx = utmToWorldX(line[i + 1][0]);
          const bz = utmToWorldZ(line[i + 1][1]);
          const dx = bx - ax;
          const dz = bz - az;
          const len = Math.hypot(dx, dz);
          if (len < 0.2) continue;

          const dirX = dx / len;
          const dirZ = dz / len;
          const nx = -dirZ;
          const nz = dirX;
          // Extend slightly at segment ends to cover elbow gaps cleanly
          const ex = dirX * (halfW * 0.32);
          const ez = dirZ * (halfW * 0.32);

          this.pushRoadQuad(
            asphaltPos,
            ax - ex,
            az - ez,
            bx + ex,
            bz + ez,
            nx * halfW,
            nz * halfW,
            0.09
          );
          this.pushRoadQuad(
            curbPos,
            ax - ex,
            az - ez,
            bx + ex,
            bz + ez,
            nx * curbHalfW,
            nz * curbHalfW,
            0.065
          );

          // Dashed yellow center lane markings + sidewalk streetlamps on Major roads
          if (isMajor || roadW >= 5.8) {
            const step = 9.0;
            const dashLen = 4.2;
            for (let d = 1.0; d + dashLen < len; d += step) {
              this.pushRoadQuad(
                dashPos,
                ax + dirX * d,
                az + dirZ * d,
                ax + dirX * (d + dashLen),
                az + dirZ * (d + dashLen),
                nx * 0.14,
                nz * 0.14,
                0.105
              );
            }

            lampAccum += len;
            if (lampAccum >= 46) {
              lampAccum = 0;
              const lx = (ax + bx) * 0.5 + nx * (halfW + 0.55);
              const lz = (az + bz) * 0.5 + nz * (halfW + 0.55);
              const lKey = `${Math.round(lx / 28)}_${Math.round(lz / 28)}`;
              if (!seenLamp.has(lKey) && !this.isInsideAnyBuilding(lx, lz, 0.5)) {
                seenLamp.add(lKey);
                lampSpots.push({ x: lx, z: lz });
              }
            }
          }

          // Check segment midpoint as a clean central spawn candidate
          const mx = (ax + bx) * 0.5;
          const mz = (az + bz) * 0.5;
          const dCenter = Math.hypot(mx, mz);
          if (dCenter < bestSpawnDist && !this.isInsideAnyBuilding(mx, mz, 1.8)) {
            bestSpawnDist = dCenter;
            bestSpawn = {
              x: mx,
              z: mz,
              yaw: Math.atan2(dx, dz)
            };
          }
        }
      }
    }

    if (curbPos.length > 0) {
      const curbGeo = new THREE.BufferGeometry();
      curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
      curbGeo.computeVertexNormals();
      const curbMat = new THREE.MeshLambertMaterial({ color: 0xd5cfc2 });
      const curbMesh = new THREE.Mesh(curbGeo, curbMat);
      curbMesh.receiveShadow = true;
      this.group.add(curbMesh);
    }

    if (asphaltPos.length > 0) {
      const asphaltGeo = new THREE.BufferGeometry();
      asphaltGeo.setAttribute('position', new THREE.Float32BufferAttribute(asphaltPos, 3));
      asphaltGeo.computeVertexNormals();
      const asphaltMat = new THREE.MeshLambertMaterial({ color: 0x414952 });
      const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
      asphaltMesh.receiveShadow = true;
      this.group.add(asphaltMesh);
    }

    if (dashPos.length > 0) {
      const dashGeo = new THREE.BufferGeometry();
      dashGeo.setAttribute('position', new THREE.Float32BufferAttribute(dashPos, 3));
      dashGeo.computeVertexNormals();
      const dashMat = new THREE.MeshBasicMaterial({ color: 0xf4c430 });
      const dashMesh = new THREE.Mesh(dashGeo, dashMat);
      this.group.add(dashMesh);
    }

    if (lampSpots.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 4.8, 6);
      poleGeo.translate(0, 2.4, 0);
      const poleMat = new THREE.MeshLambertMaterial({ color: 0x353c45 });
      const globeGeo = new THREE.SphereGeometry(0.26, 8, 6);
      const globeMat = new THREE.MeshBasicMaterial({ color: 0xfff0b3 });

      const poleMesh = new THREE.InstancedMesh(poleGeo, poleMat, lampSpots.length);
      const globeMesh = new THREE.InstancedMesh(globeGeo, globeMat, lampSpots.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < lampSpots.length; i++) {
        const s = lampSpots[i];
        dummy.position.set(s.x, 0.06, s.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleMesh.setMatrixAt(i, dummy.matrix);

        dummy.position.set(s.x, 4.95, s.z);
        dummy.updateMatrix();
        globeMesh.setMatrixAt(i, dummy.matrix);
      }
      poleMesh.instanceMatrix.needsUpdate = true;
      globeMesh.instanceMatrix.needsUpdate = true;
      this.group.add(poleMesh);
      this.group.add(globeMesh);
    }

    // Apply spawn point & position return portal right alongside the road
    this.spawnPoint = bestSpawn;
    const perpX = Math.cos(bestSpawn.yaw);
    const perpZ = -Math.sin(bestSpawn.yaw);
    let px = bestSpawn.x + perpX * 4.2;
    let pz = bestSpawn.z + perpZ * 4.2;
    if (this.isInsideAnyBuilding(px, pz, 1.5)) {
      px = bestSpawn.x - perpX * 4.2;
      pz = bestSpawn.z - perpZ * 4.2;
    }
    if (this.isInsideAnyBuilding(px, pz, 1.5)) {
      px = bestSpawn.x + Math.sin(bestSpawn.yaw) * 4.5;
      pz = bestSpawn.z + Math.cos(bestSpawn.yaw) * 4.5;
    }
    this.portalPos = { x: px, z: pz };
    this.portalRing.position.set(px, 0.14, pz);
    this.portalBeacon.position.set(px, 1.65, pz);
  }

  private pushRoadQuad(
    arr: number[],
    ax: number,
    az: number,
    bx: number,
    bz: number,
    ox: number,
    oz: number,
    y: number
  ): void {
    const a1x = ax + ox;
    const a1z = az + oz;
    const a2x = ax - ox;
    const a2z = az - oz;
    const b1x = bx + ox;
    const b1z = bz + oz;
    const b2x = bx - ox;
    const b2z = bz - oz;

    // Two CCW triangles facing +Y
    arr.push(a1x, y, a1z, b1x, y, b1z, b2x, y, b2z);
    arr.push(a1x, y, a1z, b2x, y, b2z, a2x, y, a2z);
  }

  private buildTrees(features: GeoJsonFeature[]): void {
    const seen = new Set<string>();
    const instances: { x: number; z: number; h: number; crownR: number; tint: number }[] = [];

    for (const f of features) {
      const geom = f.geometry;
      if (!geom || geom.type !== 'Point') continue;
      const coords = geom.coordinates as number[];
      if (!coords || coords.length < 2) continue;

      const wx = utmToWorldX(coords[0]);
      const wz = utmToWorldZ(coords[1]);
      const key = `${Math.round(wx / 3.2)}_${Math.round(wz / 3.2)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // Skip trees overlapping buildings or the spawn/portal area
      if (this.isInsideAnyBuilding(wx, wz, 0.6)) continue;
      if (Math.hypot(wx - this.spawnPoint.x, wz - this.spawnPoint.z) < 4.5) continue;

      const props = f.properties ?? {};
      const rawH = typeof props.height === 'number' ? props.height : 6.0;
      const rawCrown = typeof props.crown_diameter === 'number' ? props.crown_diameter : 4.2;
      const h = THREE.MathUtils.clamp(rawH * 0.72, 3.6, 10.5);
      const crownR = THREE.MathUtils.clamp(rawCrown * 0.34, 1.35, 3.4);
      const tint = (Math.abs(Math.sin(wx * 0.13 + wz * 0.17)) * 100) % 1;
      instances.push({ x: wx, z: wz, h, crownR, tint });
    }

    if (instances.length === 0) return;

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.0, 6);
    trunkGeo.translate(0, 0.5, 0);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6e4f37 });

    const crownGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });

    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, instances.length);
    const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, instances.length);
    trunkMesh.castShadow = true;
    crownMesh.castShadow = true;
    crownMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const leafA = new THREE.Color(0x498c44);
    const leafB = new THREE.Color(0x69ab4c);
    const leafC = new THREE.Color(0x3a7a42);

    for (let i = 0; i < instances.length; i++) {
      const t = instances[i];
      const trunkH = t.h * 0.46;

      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, t.tint * Math.PI * 2, 0);
      dummy.scale.set(1, trunkH, 1);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, trunkH + t.crownR * 0.65, t.z);
      dummy.scale.set(t.crownR, t.crownR * 0.92, t.crownR);
      dummy.updateMatrix();
      crownMesh.setMatrixAt(i, dummy.matrix);

      if (t.tint < 0.5) {
        col.lerpColors(leafA, leafB, t.tint * 2);
      } else {
        col.lerpColors(leafB, leafC, (t.tint - 0.5) * 2);
      }
      crownMesh.setColorAt(i, col);
    }

    trunkMesh.instanceMatrix.needsUpdate = true;
    crownMesh.instanceMatrix.needsUpdate = true;
    if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;

    this.group.add(trunkMesh);
    this.group.add(crownMesh);
  }

  private insertBuildingBox(box: BuildingBox): void {
    const cMinX = Math.floor((box.minX - 1) / GRID_CELL_SIZE);
    const cMaxX = Math.floor((box.maxX + 1) / GRID_CELL_SIZE);
    const cMinZ = Math.floor((box.minZ - 1) / GRID_CELL_SIZE);
    const cMaxZ = Math.floor((box.maxZ + 1) / GRID_CELL_SIZE);

    for (let cx = cMinX; cx <= cMaxX; cx++) {
      for (let cz = cMinZ; cz <= cMaxZ; cz++) {
        const key = `${cx}_${cz}`;
        let list = this.buildingGrid.get(key);
        if (!list) {
          list = [];
          this.buildingGrid.set(key, list);
        }
        list.push(box);
      }
    }
  }

  private isInsideAnyBuilding(x: number, z: number, pad = 0.5): boolean {
    const cx = Math.floor(x / GRID_CELL_SIZE);
    const cz = Math.floor(z / GRID_CELL_SIZE);
    const list = this.buildingGrid.get(`${cx}_${cz}`);
    if (!list) return false;
    for (const b of list) {
      if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  /**
   * Fast O(1) sliding collision against all 1,200+ real-world buildings in `a1 + a2`.
   */
  public resolveMovement(nextX: number, nextZ: number): { x: number; z: number } {
    let x = THREE.MathUtils.clamp(nextX, -MAP_BOUND, MAP_BOUND);
    let z = THREE.MathUtils.clamp(nextZ, -MAP_BOUND, MAP_BOUND);
    const radius = 0.42;

    const cx = Math.floor(x / GRID_CELL_SIZE);
    const cz = Math.floor(z / GRID_CELL_SIZE);

    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const list = this.buildingGrid.get(`${cx + ox}_${cz + oz}`);
        if (!list) continue;
        for (const b of list) {
          const minX = b.minX - radius;
          const maxX = b.maxX + radius;
          const minZ = b.minZ - radius;
          const maxZ = b.maxZ + radius;
          if (x > minX && x < maxX && z > minZ && z < maxZ) {
            const dLeft = x - minX;
            const dRight = maxX - x;
            const dTop = z - minZ;
            const dBottom = maxZ - z;
            const m = Math.min(dLeft, dRight, dTop, dBottom);
            if (m === dLeft) x = minX;
            else if (m === dRight) x = maxX;
            else if (m === dTop) z = minZ;
            else z = maxZ;
          }
        }
      }
    }

    return { x, z };
  }
}
