import * as THREE from 'three';

export type PlayerExpression = 'idle' | 'happy' | 'focused' | 'surprised';

/**
 * Dedicated controller for the character's native UV-mapped anime eye canvas texture
 * (natural periodic blinking, warm dark-brown Vietnamese eyes & 4 reactive expressions).
 */
const EYE_COLOR_STYLES: [string, string, string][] = [
  ['#1c100b', '#331c12', '#613824'], // 0: Espresso Brown (default)
  ['#0f2d4a', '#1d6fa5', '#58b4e6'], // 1: Ocean Blue
  ['#0e3826', '#1f8a5b', '#56d196'], // 2: Emerald Green
  ['#4a2806', '#b86b14', '#f2b84b'], // 3: Golden Amber
  ['#2a164a', '#6d3ea8', '#b584f0'], // 4: Sunset Violet
  ['#4a0a16', '#b81d33', '#f25c73']  // 5: Anime Ruby
];

export class PlayerEyeController {
  public readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private blinkTimer = 2.4;
  private blinkProgress = 0;
  private lastKey = '';
  private eyeIndex = 0;
  private lastExpression: PlayerExpression = 'idle';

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

  public setEyeStyle(index: number): void {
    const safe = ((Math.floor(index) % EYE_COLOR_STYLES.length) + EYE_COLOR_STYLES.length) % EYE_COLOR_STYLES.length;
    if (safe === this.eyeIndex) return;
    this.eyeIndex = safe;
    this.lastKey = '';
    this.redraw(this.lastExpression, 0);
  }

  public update(dt: number, expression: PlayerExpression): void {
    this.lastExpression = expression;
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

    const key = `${expression}_${blinkStep}_${this.eyeIndex}`;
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

      const [cTop, cMid, cBot] = EYE_COLOR_STYLES[this.eyeIndex] ?? EYE_COLOR_STYLES[0];
      const irisGrad = ctx.createLinearGradient(ix, iy - ry, ix, iy + ry);
      irisGrad.addColorStop(0, cTop);
      irisGrad.addColorStop(0.55, cMid);
      irisGrad.addColorStop(1, cBot);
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
