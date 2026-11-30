import * as THREE from 'three';

export type PlayerExpression = 'idle' | 'happy' | 'focused' | 'surprised';

/**
 * Dedicated controller for the character's native UV-mapped anime eye canvas texture
 * (natural periodic blinking, warm dark-brown Vietnamese eyes & 4 reactive expressions).
 */
export class PlayerEyeController {
  public readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private blinkTimer = 2.4;
  private blinkProgress = 0;
  private lastKey = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 128;
    this.canvas.height = 128;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D context for PlayerEyeController');
    }
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;

    this.redraw('idle', 0);
  }

  public update(dt: number, expression: PlayerExpression): void {
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkProgress += dt * 16.0;
      if (this.blinkProgress >= Math.PI) {
        this.blinkProgress = 0;
        this.blinkTimer = 2.2 + Math.random() * 2.2;
      }
    }

    const blinkStep =
      expression === 'happy' || expression === 'surprised'
        ? 0
        : Math.round(Math.sin(this.blinkProgress) * 4);

    const key = `${expression}_${blinkStep}`;
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.redraw(expression, blinkStep);
    }
  }

  private redraw(expression: PlayerExpression, blinkStep: number): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const skinTone = '#e8bd96';
    const lashInk = '#20130e';

    ctx.fillStyle = '#fdfbfa';
    ctx.fillRect(0, 0, w, h);

    const scleraGrad = ctx.createLinearGradient(0, 14, 0, 52);
    scleraGrad.addColorStop(0, 'rgba(140, 130, 145, 0.28)');
    scleraGrad.addColorStop(1, 'rgba(140, 130, 145, 0)');
    ctx.fillStyle = scleraGrad;
    ctx.fillRect(0, 0, w, 52);

    if (expression === 'happy') {
      ctx.fillStyle = skinTone;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = lashInk;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(w * 0.50, h * 0.62, 34, Math.PI * 1.16, Math.PI * 1.84);
      ctx.stroke();
    } else {
      const ix = w * 0.44;
      const iy = h * 0.48;
      const rx = expression === 'surprised' ? 23 : 27;
      const ry = expression === 'surprised' ? 27 : 31;

      const irisGrad = ctx.createLinearGradient(ix, iy - ry, ix, iy + ry);
      irisGrad.addColorStop(0, '#1c100b');
      irisGrad.addColorStop(0.55, '#331c12');
      irisGrad.addColorStop(1, '#613824');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(ix, iy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#120a07';
      ctx.beginPath();
      ctx.ellipse(ix, iy, rx * 0.50, ry * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ix - 8, iy - 11, 7.5, 9, -0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ix + 10, iy + 12, 4.2, 0, Math.PI * 2);
      ctx.fill();

      if (expression === 'surprised') {
        ctx.beginPath();
        ctx.arc(ix + 9, iy - 12, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      const lidRatio =
        blinkStep > 0
          ? blinkStep / 4
          : expression === 'focused'
            ? 0.28
            : 0;

      if (lidRatio > 0.01) {
        const lidBottomY = 16 + lidRatio * 88;
        ctx.fillStyle = skinTone;
        ctx.fillRect(0, 0, w, lidBottomY);

        ctx.strokeStyle = lashInk;
        ctx.lineWidth = 8.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(8, lidBottomY - 3);
        ctx.quadraticCurveTo(w * 0.50, lidBottomY + (blinkStep >= 4 ? 10 : -4), w - 8, lidBottomY - 2);
        ctx.stroke();
      }
    }

    this.texture.needsUpdate = true;
  }
}
