import * as THREE from 'three';

/**
 * Ultra-fast Direct Hardware-AA Renderer + Zero-GPU-Cost CSS Cozy Vignette.
 * Eliminates the 13-pass offscreen HalfFloat MSAA + UnrealBloomPass bottleneck
 * so laptop & integrated GPUs hold a locked, silky-smooth 60 FPS even while orbiting the camera!
 */
export class CovePostProcessor {
  private vignetteEl: HTMLDivElement;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera
  ) {
    this.vignetteEl = document.createElement('div');
    this.vignetteEl.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:2;background:radial-gradient(ellipse at center, rgba(0,0,0,0) 64%, rgba(16,22,28,0.22) 100%);';
    document.body.appendChild(this.vignetteEl);
  }

  public setSize(_width: number, _height: number, _dpr = 1): void {
    // Direct canvas rendering tracks renderer.setSize automatically
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}
