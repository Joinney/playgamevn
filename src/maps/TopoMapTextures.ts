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

  ctx.fillStyle = '#7db060';
  ctx.fillRect(0, 0, size, size);

  // Soft sunlit meadow & coffee-plantation patchwork tones
  const patches = [
    { x: 0, y: 0, w: 256, h: 256, c: 'rgba(104, 158, 76, 0.36)' },
    { x: 256, y: 0, w: 256, h: 256, c: 'rgba(136, 178, 92, 0.32)' },
    { x: 0, y: 256, w: 256, h: 256, c: 'rgba(116, 166, 84, 0.34)' },
    { x: 256, y: 256, w: 256, h: 256, c: 'rgba(96, 148, 72, 0.36)' }
  ];
  for (const p of patches) {
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x, p.y, p.w, p.h);
  }

  // Organic grass & earth speckles
  for (let i = 0; i < 4200; i++) {
    const x = (i * 173.3) % size;
    const y = (i * 297.7) % size;
    const r = 1.5 + (i % 5) * 1.1;
    const shade = i % 3 === 0 ? 'rgba(84,132,62,0.16)' : i % 3 === 1 ? 'rgba(166,198,108,0.15)' : 'rgba(138,118,86,0.10)';
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(38, 38);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Procedural seamless Vietnamese shophouse & townhouse facade texture (neutral light base
 * designed to multiply with building vertexColors so every house keeps its own pastel hue).
 */
export function createVietnameseFacadeTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Clean sunlit plaster base
  ctx.fillStyle = '#f8f8f6';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal floor cornice band & plaster relief
  ctx.fillStyle = '#e2e0da';
  ctx.fillRect(0, 0, w, 14);
  ctx.fillStyle = '#dcdad4';
  ctx.fillRect(0, h - 18, w, 18);

  // Two crisp window bays per 4.4m horizontal tile
  const winW = 68;
  const winH = 112;
  const winY = 66;
  const bays = [36, 152];

  for (const bx of bays) {
    // Soft shadow under lintel
    ctx.fillStyle = '#cfccc4';
    ctx.fillRect(bx - 5, winY - 8, winW + 10, 10);

    // Window frame (warm off-white)
    ctx.fillStyle = '#e9e7e2';
    ctx.fillRect(bx - 4, winY - 4, winW + 8, winH + 8);

    // Tinted glass reflection gradient
    const grad = ctx.createLinearGradient(bx, winY, bx + winW, winY + winH);
    grad.addColorStop(0, '#5a768a');
    grad.addColorStop(0.45, '#7395ac');
    grad.addColorStop(1, '#445a6b');
    ctx.fillStyle = grad;
    ctx.fillRect(bx, winY, winW, winH);

    // Window mullions
    ctx.fillStyle = '#dfe4e8';
    ctx.fillRect(bx + winW / 2 - 2, winY, 4, winH);
    ctx.fillRect(bx, winY + winH * 0.44, winW, 4);

    // Subtle sunlit windowsill
    ctx.fillStyle = '#d4d0c8';
    ctx.fillRect(bx - 6, winY + winH + 3, winW + 12, 7);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Subtle corrugated/tiled roof texture (neutral light base multiplied with roof vertexColors).
 */
export function createRoofTileTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 16) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.fillRect(0, y, size, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(0, y + 3, size, 2);
  }
  for (let x = 0; x < size; x += 16) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(x, 0, 2, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
