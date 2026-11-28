import * as THREE from 'three';

const SIM_RES = 384;
export const WAVE_DOMAIN_SIZE = 96.0; // World [-48 .. +48] in X and Z across expanded multi-bay lake
const MAX_DROPS_PER_STEP = 16;

/**
 * Real-Time GPU 2D Shallow-Water Wave Equation Simulation (Ping-Pong FBO).
 * Stores:
 *   R = current height h(t)
 *   G = previous height h(t - dt)
 *   B = normal.x (dh/dx)
 *   A = normal.z (dh/dz)
 *
 * Every oar dip, moving skiff hull, swimming otter, bobber splash, fish thrash,
 * waterfall plunge, and raindrop physically disturbs the cove water surface!
 */
export class WaveSimulation {
  private rtA: THREE.WebGLRenderTarget;
  private rtB: THREE.WebGLRenderTarget;
  private currentRT: THREE.WebGLRenderTarget;
  private nextRT: THREE.WebGLRenderTarget;

  private simScene = new THREE.Scene();
  private simCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private simMat: THREE.ShaderMaterial;
  private normalMat: THREE.ShaderMaterial;
  private quad: THREE.Mesh;

  // Queued impulses for this frame: vec4(uvX, uvY, radiusUV, strength)
  private dropQueue: THREE.Vector4[] = [];
  private dropCount = 0;
  private stepAccum = 0;

  constructor() {
    const opts: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping
    };

    this.rtA = new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, opts);
    this.rtB = new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, opts);
    this.currentRT = this.rtA;
    this.nextRT = this.rtB;

    for (let i = 0; i < MAX_DROPS_PER_STEP; i++) {
      this.dropQueue.push(new THREE.Vector4(0, 0, 0, 0));
    }

    this.simMat = new THREE.ShaderMaterial({
      uniforms: {
        uState: { value: null },
        uTexel: { value: new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES) },
        uDamping: { value: 0.986 },
        uDrops: { value: this.dropQueue },
        uDropCount: { value: 0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D uState;
        uniform vec2 uTexel;
        uniform float uDamping;
        uniform vec4 uDrops[${MAX_DROPS_PER_STEP}];
        uniform int uDropCount;

        void main() {
          vec4 cur = texture2D(uState, vUv);
          float h = cur.r;
          float hPrev = cur.g;

          float hL = texture2D(uState, vUv - vec2(uTexel.x, 0.0)).r;
          float hR = texture2D(uState, vUv + vec2(uTexel.x, 0.0)).r;
          float hD = texture2D(uState, vUv - vec2(0.0, uTexel.y)).r;
          float hU = texture2D(uState, vUv + vec2(0.0, uTexel.y)).r;

          // 2D wave PDE integration (Courant-stable c^2 = 0.23)
          float laplacian = (hL + hR + hD + hU) - 4.0 * h;
          float hNext = (2.0 * h - hPrev + 0.23 * laplacian) * uDamping;

          // Inject queued physical water impulses (hull bow/stern, oars, bobber, otter, waterfall, rain)
          for (int i = 0; i < ${MAX_DROPS_PER_STEP}; i++) {
            if (i < uDropCount) {
              vec4 d = uDrops[i];
              float dist = length(vUv - d.xy);
              if (dist < d.z) {
                float dropProfile = cos((dist / d.z) * 1.570796);
                hNext += dropProfile * dropProfile * d.w;
              }
            }
          }

          // Softly absorb waves at simulation domain border to prevent box reflections
          float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
          float borderMask = smoothstep(0.0, 0.06, edge);
          hNext = clamp(hNext * borderMask, -1.5, 1.5);

          gl_FragColor = vec4(hNext, h * borderMask, cur.b, cur.a);
        }
      `
    });

    this.normalMat = new THREE.ShaderMaterial({
      uniforms: {
        uState: { value: null },
        uTexel: { value: new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES) }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D uState;
        uniform vec2 uTexel;

        void main() {
          vec4 cur = texture2D(uState, vUv);
          float hL = texture2D(uState, vUv - vec2(uTexel.x, 0.0)).r;
          float hR = texture2D(uState, vUv + vec2(uTexel.x, 0.0)).r;
          float hD = texture2D(uState, vUv - vec2(0.0, uTexel.y)).r;
          float hU = texture2D(uState, vUv + vec2(0.0, uTexel.y)).r;

          float dhdx = (hR - hL) * 2.2;
          float dhdz = (hU - hD) * 2.2;
          gl_FragColor = vec4(cur.r, cur.g, dhdx, dhdz);
        }
      `
    });

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.simMat);
    this.simScene.add(this.quad);
  }

  public get texture(): THREE.Texture {
    return this.currentRT.texture;
  }

  public addWorldImpulse(worldX: number, worldZ: number, worldRadius: number, strength: number): void {
    if (this.dropCount >= MAX_DROPS_PER_STEP) return;
    const uvX = worldX / WAVE_DOMAIN_SIZE + 0.5;
    const uvY = worldZ / WAVE_DOMAIN_SIZE + 0.5;
    if (uvX < 0.02 || uvX > 0.98 || uvY < 0.02 || uvY > 0.98) return;

    const radUV = Math.max(0.008, worldRadius / WAVE_DOMAIN_SIZE);
    this.dropQueue[this.dropCount].set(uvX, uvY, radUV, strength);
    this.dropCount++;
  }

  public step(renderer: THREE.WebGLRenderer, dt: number): void {
    this.stepAccum += Math.min(dt, 0.05);
    const fixedDt = 1 / 60;
    if (this.stepAccum < fixedDt && this.dropCount === 0) return;

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;

    const subSteps = Math.min(2, Math.max(1, Math.floor(this.stepAccum / fixedDt)));
    this.stepAccum = 0;

    for (let s = 0; s < subSteps; s++) {
      // 1. Integrate heightfield PDE + apply impulses on first substep
      this.quad.material = this.simMat;
      this.simMat.uniforms.uState.value = this.currentRT.texture;
      this.simMat.uniforms.uDropCount.value = s === 0 ? this.dropCount : 0;

      renderer.setRenderTarget(this.nextRT);
      renderer.render(this.simScene, this.simCam);

      const tmp = this.currentRT;
      this.currentRT = this.nextRT;
      this.nextRT = tmp;
    }

    this.dropCount = 0;

    // 2. Compute smooth central-difference wave slopes into BA channels
    this.quad.material = this.normalMat;
    this.normalMat.uniforms.uState.value = this.currentRT.texture;
    renderer.setRenderTarget(this.nextRT);
    renderer.render(this.simScene, this.simCam);

    const tmp = this.currentRT;
    this.currentRT = this.nextRT;
    this.nextRT = tmp;

    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
  }
}
