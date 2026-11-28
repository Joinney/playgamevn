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
      // Focal sweet-spot centered slightly below middle where the skiff & bobber sit
      float distFromFocus = abs(vUv.y - 0.46);
      float tiltFactor = smoothstep(0.24, 0.54, distFromFocus);
      vec2 texel = (uBlurAmount * tiltFactor) / uResolution;

      vec4 sum = texture2D(tDiffuse, vUv) * 0.28;
      sum += texture2D(tDiffuse, vUv + vec2(-texel.x, -texel.y)) * 0.12;
      sum += texture2D(tDiffuse, vUv + vec2( texel.x, -texel.y)) * 0.12;
      sum += texture2D(tDiffuse, vUv + vec2(-texel.x,  texel.y)) * 0.12;
      sum += texture2D(tDiffuse, vUv + vec2( texel.x,  texel.y)) * 0.12;
      sum += texture2D(tDiffuse, vUv + vec2(0.0, -texel.y * 1.5)) * 0.12;
      sum += texture2D(tDiffuse, vUv + vec2(0.0,  texel.y * 1.5)) * 0.12;

      // Subtle warm sanctuary vignette
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * 0.24;
      sum.rgb *= clamp(vig, 0.82, 1.0);

      gl_FragColor = sum;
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

    const renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: 4
    });

    this.composer = new EffectComposer(renderer, renderTarget);

    const renderPass = new RenderPass(scene, camera);
    this.composer.addPass(renderPass);

    // Soft bloom on lantern halos, water sun-sparkles, fireflies & glowing bite rings
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.24, // subtle strength
      0.55, // soft radius
      0.86  // high threshold so UI/bright boats don't blow out
    );
    this.composer.addPass(this.bloomPass);

    this.lensPass = new ShaderPass(DioramaLensShader);
    (this.lensPass.uniforms.uResolution.value as THREE.Vector2).set(width, height);
    this.composer.addPass(this.lensPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);
  }

  public setSize(width: number, height: number): void {
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(width, height);
    (this.lensPass.uniforms.uResolution.value as THREE.Vector2).set(width, height);
  }

  public render(): void {
    this.composer.render();
  }
}
