import * as THREE from 'three';

/**
 * Procedural sunlit Central Highlands (Đắk Lắk / Hồ Lắk) ground texture.
 * Multiplies organic meadow greens, subtle agricultural field patches, and soft basalt earth warmth.
 */
export function createDakLakGroundTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#7bb05c';
  ctx.fillRect(0, 0, size, size);

  const patches = [
    { x: 0, y: 0, w: 256, h: 256, c: 'rgba(102, 156, 74, 0.34)' },
    { x: 256, y: 0, w: 256, h: 256, c: 'rgba(136, 178, 92, 0.30)' },
    { x: 0, y: 256, w: 256, h: 256, c: 'rgba(114, 164, 82, 0.32)' },
    { x: 256, y: 256, w: 256, h: 256, c: 'rgba(94, 146, 70, 0.34)' }
  ];
  for (const p of patches) {
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x, p.y, p.w, p.h);
  }

  for (let i = 0; i < 4200; i++) {
    const x = (i * 173.3) % size;
    const y = (i * 297.7) % size;
    const r = 1.5 + (i % 5) * 1.1;
    const shade =
      i % 3 === 0
        ? 'rgba(84,132,62,0.16)'
        : i % 3 === 1
          ? 'rgba(166,198,108,0.15)'
          : 'rgba(138,118,86,0.10)';
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Procedural dark Vietnamese asphalt road texture with fine stone aggregate grain.
 */
export function createAsphaltTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3c434d';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3600; i++) {
    const x = (i * 97.3) % size;
    const y = (i * 163.7) % size;
    const v = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
    ctx.fillStyle = v;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle longitudinal tire-wear sheen
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.08)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.04)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.03)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Procedural Vietnamese terrazzo sidewalk tile texture (`vỉa hè lát gạch`).
 */
export function createSidewalkTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dad4c8';
  ctx.fillRect(0, 0, size, size);

  const step = 32;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      ctx.fillStyle = (x + y) % 64 === 0 ? '#ded8cc' : '#d2cbbd';
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
      ctx.strokeStyle = 'rgba(95, 88, 76, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, step - 1, step - 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * High-detail 512x512 Vietnamese townhouse & shophouse facade texture.
 * Neutral light base so it multiplies cleanly with each building's pastel vertexColor,
 * featuring stone base plinth, louvered windows, balcony railings, awnings, and floor cornices.
 */
export function createVietnameseFacadeTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Clean sunlit plaster base
  ctx.fillStyle = '#fafafa';
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical architectural pilasters dividing bays
  ctx.fillStyle = '#eceae4';
  ctx.fillRect(0, 0, 18, h);
  ctx.fillRect(247, 0, 18, h);
  ctx.fillRect(w - 18, 0, 18, h);

  // Top decorative cornice molding (Vietnamese townhouse ledge)
  ctx.fillStyle = '#dad6cd';
  ctx.fillRect(0, 0, w, 26);
  ctx.fillStyle = '#c4bfb5';
  ctx.fillRect(0, 26, w, 8);

  // Bottom concrete plinth / floor band
  ctx.fillStyle = '#cfcbc2';
  ctx.fillRect(0, h - 42, w, 42);
  ctx.fillStyle = '#bdb8ae';
  ctx.fillRect(0, h - 46, w, 5);

  // Two detailed window + balcony bays per horizontal tile
  const winW = 136;
  const winH = 220;
  const winY = 128;
  const bays = [64, 312];

  for (const bx of bays) {
    // Awning / lintel hood casting crisp shadow
    ctx.fillStyle = '#c6c1b7';
    ctx.fillRect(bx - 14, winY - 22, winW + 28, 16);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(bx - 10, winY - 6, winW + 20, 10);

    // Outer stucco window casing
    ctx.fillStyle = '#f2f0eb';
    ctx.fillRect(bx - 8, winY - 6, winW + 16, winH + 12);

    // Recessed window glass with sky + warm interior reflection
    const grad = ctx.createLinearGradient(bx, winY, bx + winW, winY + winH);
    grad.addColorStop(0, '#46647a');
    grad.addColorStop(0.38, '#6f96b0');
    grad.addColorStop(0.68, '#537388');
    grad.addColorStop(1, '#394f60');
    ctx.fillStyle = grad;
    ctx.fillRect(bx, winY, winW, winH);

    // Warm sunlit curtains / interior glow peek at lower half
    ctx.fillStyle = 'rgba(255, 224, 170, 0.18)';
    ctx.fillRect(bx + 10, winY + winH * 0.5, winW - 20, winH * 0.44);

    // Crisp white Vietnamese wood/aluminum window mullions
    ctx.fillStyle = '#e8ecf0';
    ctx.fillRect(bx + winW / 2 - 4, winY, 8, winH);
    ctx.fillRect(bx, winY + winH * 0.36, winW, 7);
    ctx.fillRect(bx, winY + winH * 0.72, winW, 6);

    // Classic wrought-iron mini balcony railing at window bottom
    const railY = winY + winH - 54;
    ctx.fillStyle = '#3b424a';
    ctx.fillRect(bx - 8, railY, winW + 16, 6);
    ctx.fillRect(bx - 8, winY + winH - 2, winW + 16, 6);
    for (let rx = bx - 2; rx <= bx + winW + 2; rx += 16) {
      ctx.fillRect(rx, railY, 3.5, 56);
    }

    // Thick sunlit windowsill ledge
    ctx.fillStyle = '#d4cfc5';
    ctx.fillRect(bx - 14, winY + winH + 4, winW + 28, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(bx - 12, winY + winH + 16, winW + 24, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Crisp 256x256 Vietnamese clay tile / corrugated roof texture (neutral light base multiplied with roof vertexColors).
 */
export function createRoofTileTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(0, 0, size, size);

  // Horizontal overlapping roof tile courses
  for (let y = 0; y < size; y += 24) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(0, y, size, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(0, y + 4, size, 3);
  }

  // Vertical corrugated ribs
  for (let x = 0; x < size; x += 16) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.fillRect(x, 0, 3, size);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(x + 3, 0, 2, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
