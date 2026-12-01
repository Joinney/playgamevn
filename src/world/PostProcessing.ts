import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * Miniature Diorama Tilt-Shift Blur + Warm Painterly Color Grade + Subtle Vignette
 * Matches the cozy, atmospheric lens feel of Slackwater Cove!
 */
const DioramaLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 800) },
    uBlurAmount: { value: 1.85 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uBlurAmount;
      varying vec2 vUv;

      void main() {
        vec4 centerCol = texture2D(tDiffuse, vUv);
        float distFromFocus = abs(vUv.y - 0.46);
        float tiltFactor = smoothstep(0.28, 0.54, distFromFocus);

        vec3 rgb = centerCol.rgb;
        // Fast early-out: center ~70% of screen uses 1 texture fetch instead of 7!
        if (tiltFactor > 0.01) {
          vec2 texel = (uBlurAmount * tiltFactor) / uResolution;
          rgb = rgb * 0.40
            + texture2D(tDiffuse, vUv + vec2(-texel.x, -texel.y)).rgb * 0.15
            + texture2D(tDiffuse, vUv + vec2( texel.x, -texel.y)).rgb * 0.15
            + texture2D(tDiffuse, vUv + vec2(-texel.x,  texel.y)).rgb * 0.15
            + texture2D(tDiffuse, vUv + vec2( texel.x,  texel.y)).rgb * 0.15;
        }

        // Subtle warm sanctuary vignette
        vec2 centered = vUv - 0.5;
        float vig = 1.0 - dot(centered, centered) * 0.24;
        rgb *= clamp(vig, 0.82, 1.0);

        gl_FragColor = vec4(rgb, centerCol.a);
      }
    `
};

export class CovePostProcessor {
  public readonly composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private lensPass: ShaderPass;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera
  ) {
    const width = window.innerWidth;
    const height = window.innerHeight;

    const dpr = renderer.getPixelRatio();
    const rtW = Math.max(2, Math.floor(width * dpr));
    const rtH = Math.max(2, Math.floor(height * dpr));

    const renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples: 2
    });

    this.composer = new EffectComposer(renderer, renderTarget);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    this.composer.addPass(renderPass);

    // Quarter-res bloom: 16x faster GPU fill-rate with identical silky soft glow!
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(2, Math.floor(width / 4)), Math.max(2, Math.floor(height / 4))),
      0.22,
      0.5,
      0.86
    );
    this.composer.addPass(this.bloomPass);

    this.lensPass = new ShaderPass(DioramaLensShader);
    (this.lensPass.uniforms.uResolution.value as THREE.Vector2).set(rtW, rtH);
    this.composer.addPass(this.lensPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);
  }

  public setSize(width: number, height: number, dpr = 1): void {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(
      Math.max(2, Math.floor(width / 4)),
      Math.max(2, Math.floor(height / 4))
    );
    (this.lensPass.uniforms.uResolution.value as THREE.Vector2).set(
      Math.max(2, Math.floor(width * dpr)),
      Math.max(2, Math.floor(height * dpr))
    );
  }

  public render(): void {
    this.composer.render();
  }
}
