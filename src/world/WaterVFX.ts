import * as THREE from 'three';

interface SplashShard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScaleY: number;
  baseScaleXZ: number;
}

interface BubbleParticle {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  driftPhase: number;
}

interface DashedRing {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  age: number;
  maxAge: number;
  startRadius: number;
  endRadius: number;
  strength: number;
}

interface WakePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
}

/**
 * Dedicated 3D Water VFX System matching https://fishing-3d.pages.dev/:
 * - Crisp angular white 3D splash shards (cast plop, reel struggle, and 16-shard 100% catch crown eruption!)
 * - Expanding segmented/dashed concentric white water rings (oar dips, boat wake, otter, nibbles, bite waves)
 * - Soft feathered stern wake trail puffs
 * - Rising translucent air bubbles around bite/reeling bobber
 */
export class WaterVFX {
  public readonly group = new THREE.Group();

  private shards: SplashShard[] = [];
  private bubbles: BubbleParticle[] = [];
  private rings: DashedRing[] = [];
  private wakePuffs: WakePuff[] = [];

  private wakeTexture: THREE.CanvasTexture;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.wakeTexture = this.createSoftPlumeTexture();
    this.initPools();
  }

  private createSoftPlumeTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    g.addColorStop(0, 'rgba(248, 253, 255, 0.65)');
    g.addColorStop(0.5, 'rgba(235, 248, 252, 0.28)');
    g.addColorStop(1, 'rgba(235, 248, 252, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  private initPools(): void {
    // 1. Angular elongated diamond 3D white splash shards (matching step_90_shot_5.png!)
    const shardGeo = new THREE.OctahedronGeometry(0.1, 0);
    shardGeo.scale(0.65, 3.4, 0.65);
    const shardMat = new THREE.MeshBasicMaterial({
      color: 0xf7fcff,
      transparent: true,
      opacity: 0.94
    });

    for (let i = 0; i < 64; i++) {
      const mesh = new THREE.Mesh(shardGeo, shardMat.clone());
      mesh.visible = false;
      mesh.renderOrder = 11;
      this.group.add(mesh);
      this.shards.push({
        mesh,
        vel: new THREE.Vector3(),
        age: 99,
        maxAge: 1,
        baseScaleY: 1,
        baseScaleXZ: 1
      });
    }

    // 2. Rising translucent air bubbles
    const bubGeo = new THREE.SphereGeometry(0.065, 8, 8);
    bubGeo.scale(1, 0.75, 1);
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(
        bubGeo,
        new THREE.MeshBasicMaterial({
          color: 0xe8fbff,
          transparent: true,
          opacity: 0.72,
          depthWrite: false
        })
      );
      mesh.visible = false;
      mesh.renderOrder = 10;
      this.group.add(mesh);
      this.bubbles.push({ mesh, age: 99, maxAge: 1, driftPhase: i * 1.1 });
    }

    // 3. Crisp segmented/dashed concentric white water rings (matching step_45_shot_4.png!)
    const ringGeo = new THREE.PlaneGeometry(2, 2);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uAlpha: { value: 0 },
          uDashFreq: { value: 18.0 },
          uSeed: { value: i * 1.7 }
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
          uniform float uAlpha;
          uniform float uDashFreq;
          uniform float uSeed;
          void main() {
            vec2 c = (vUv - 0.5) * 2.0;
            float r = length(c);
            float ang = atan(c.y, c.x);
            float outer = exp(-pow((r - 0.90) * 18.0, 2.0));
            float inner = exp(-pow((r - 0.66) * 20.0, 2.0)) * 0.58;
            float dash1 = smoothstep(-0.25, 0.25, sin(ang * uDashFreq + uSeed));
            float dash2 = smoothstep(-0.15, 0.35, cos(ang * (uDashFreq - 4.0) - uSeed));
            float a = (outer * (0.42 + 0.58 * dash1) + inner * (0.35 + 0.65 * dash2)) * uAlpha;
            if (a < 0.01) discard;
            gl_FragColor = vec4(0.95, 0.99, 1.0, clamp(a, 0.0, 0.92));
          }
        `
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.position.y = 0.028;
      mesh.renderOrder = 6;
      this.group.add(mesh);
      this.rings.push({
        mesh,
        mat,
        age: 99,
        maxAge: 1.5,
        startRadius: 0.3,
        endRadius: 1.8,
        strength: 0.8
      });
    }

    // 4. Feathered boat stern wake plumes
    const wakeGeo = new THREE.PlaneGeometry(1, 1);
    wakeGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.wakeTexture,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(wakeGeo, mat);
      mesh.visible = false;
      mesh.position.y = 0.022;
      mesh.renderOrder = 5;
      this.group.add(mesh);
      this.wakePuffs.push({
        mesh,
        mat,
        age: 99,
        maxAge: 1.4,
        startScale: 0.8,
        endScale: 2.3
      });
    }
  }

  public spawnDashedRing(
    x: number,
    z: number,
    startRadius = 0.28,
    endRadius = 1.65,
    maxAge = 1.55,
    strength = 0.8,
    dashFreq = 18
  ): void {
    let best = this.rings[0];
    let bestRatio = -1;
    for (const r of this.rings) {
      const ratio = r.age / r.maxAge;
      if (ratio > bestRatio) {
        bestRatio = ratio;
        best = r;
      }
    }
    best.age = 0;
    best.maxAge = maxAge;
    best.startRadius = startRadius;
    best.endRadius = endRadius;
    best.strength = strength;
    best.mat.uniforms.uDashFreq.value = dashFreq;
    best.mesh.position.set(x, 0.028, z);
    best.mesh.scale.setScalar(startRadius);
    best.mesh.visible = true;
  }

  public spawnWakePlume(x: number, z: number, heading: number, strength = 0.55): void {
    let best = this.wakePuffs[0];
    let bestRatio = -1;
    for (const p of this.wakePuffs) {
      const ratio = p.age / p.maxAge;
      if (ratio > bestRatio) {
        bestRatio = ratio;
        best = p;
      }
    }
    best.age = 0;
    best.maxAge = 1.35;
    best.startScale = 0.85;
    best.endScale = 2.45;
    best.mesh.position.set(x, 0.022, z);
    best.mesh.rotation.y = heading;
    best.mat.opacity = strength;
    best.mesh.visible = true;
  }

  public spawnSplashShards(
    x: number,
    z: number,
    count: number,
    outwardSpeed: number,
    upwardSpeed: number,
    scaleMultiplier = 1.0
  ): void {
    let spawned = 0;
    for (const s of this.shards) {
      if (s.age >= s.maxAge) {
        const ang = (spawned / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const out = outwardSpeed * (0.75 + Math.random() * 0.5);
        const up = upwardSpeed * (0.8 + Math.random() * 0.45);
        s.vel.set(Math.cos(ang) * out, up, Math.sin(ang) * out);
        s.mesh.position.set(
          x + Math.cos(ang) * 0.18 * scaleMultiplier,
          0.08,
          z + Math.sin(ang) * 0.18 * scaleMultiplier
        );
        s.age = 0;
        s.maxAge = 0.38 + Math.random() * 0.22;
        s.baseScaleXZ = (0.75 + Math.random() * 0.45) * scaleMultiplier;
        s.baseScaleY = (0.85 + Math.random() * 0.6) * scaleMultiplier;
        s.mesh.visible = true;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  /**
   * Iconic 100% Reel Completion Crown Splash Eruption (matching step_90_shot_5.png!)
   */
  public spawnCatchCrownBurst(x: number, z: number): void {
    this.spawnSplashShards(x, z, 18, 2.5, 5.4, 1.55);
    this.spawnDashedRing(x, z, 0.55, 3.2, 1.4, 1.0, 12);
    this.spawnDashedRing(x, z, 0.35, 2.1, 1.15, 0.95, 8);
  }

  public spawnBubble(x: number, z: number): void {
    for (const b of this.bubbles) {
      if (b.age >= b.maxAge) {
        b.age = 0;
        b.maxAge = 0.75 + Math.random() * 0.45;
        b.mesh.position.set(
          x + (Math.random() - 0.5) * 0.65,
          0.04,
          z + (Math.random() - 0.5) * 0.65
        );
        b.mesh.visible = true;
        break;
      }
    }
  }

  public update(dt: number, elapsed: number): void {
    const upAxis = new THREE.Vector3(0, 1, 0);

    // 1. Update 3D angular splash shards with gravity & velocity-aligned tilt
    for (const s of this.shards) {
      if (s.age < s.maxAge) {
        s.age += dt;
        if (s.age >= s.maxAge || s.mesh.position.y < -0.05) {
          s.age = s.maxAge;
          s.mesh.visible = false;
          continue;
        }
        s.vel.y -= 13.8 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);

        const life = 1 - s.age / s.maxAge;
        s.mesh.scale.set(s.baseScaleXZ * life, s.baseScaleY * (0.5 + 0.5 * life), s.baseScaleXZ * life);
        if (s.vel.lengthSq() > 0.001) {
          s.mesh.quaternion.setFromUnitVectors(upAxis, s.vel.clone().normalize());
        }
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, life * 1.4);
      }
    }

    // 2. Update rising translucent bubbles
    for (const b of this.bubbles) {
      if (b.age < b.maxAge) {
        b.age += dt;
        if (b.age >= b.maxAge) {
          b.mesh.visible = false;
          continue;
        }
        const t = b.age / b.maxAge;
        b.mesh.position.y += dt * 0.75;
        b.mesh.position.x += Math.sin(elapsed * 6 + b.driftPhase) * dt * 0.18;
        const sc = 0.7 + Math.sin(t * Math.PI) * 0.6;
        b.mesh.scale.setScalar(sc);
        (b.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.75;
      }
    }

    // 3. Update expanding dashed water rings
    for (const r of this.rings) {
      if (r.age < r.maxAge) {
        r.age += dt;
        if (r.age >= r.maxAge) {
          r.mesh.visible = false;
          continue;
        }
        const t = r.age / r.maxAge;
        const easeOut = 1 - Math.pow(1 - t, 2.1);
        const curRad = THREE.MathUtils.lerp(r.startRadius, r.endRadius, easeOut);
        r.mesh.scale.setScalar(curRad);
        r.mat.uniforms.uAlpha.value = Math.pow(1 - t, 1.5) * r.strength;
      }
    }

    // 4. Update stern wake plumes
    for (const p of this.wakePuffs) {
      if (p.age < p.maxAge) {
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.mesh.visible = false;
          continue;
        }
        const t = p.age / p.maxAge;
        const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, t);
        p.mesh.scale.set(sc * 0.95, 1, sc * 1.35);
        p.mat.opacity = Math.pow(1 - t, 1.8) * 0.48;
      }
    }
  }
}
