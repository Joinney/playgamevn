import * as THREE from 'three';

export function hash3(x: number, y: number, z: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}

export function noise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;

  return nxy0 + (nxy1 - nxy0) * uz;
}

export function fbm3D(x: number, y: number, z: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * noise3D(x * freq, y * freq, z * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

export interface UnderwaterShaderUniforms {
  uTime: { value: number };
  uWaterTint: { value: THREE.Color };
  uDeepTint: { value: THREE.Color };
  uCausticIntensity: { value: number };
  uBoatLightPos: { value: THREE.Vector3 };
  uBoatLightStrength: { value: number };
}

let cachedCausticTex: THREE.DataTexture | null = null;

/**
 * Pre-baked 256x256 Seamless Periodic Worley/Voronoi Caustic Texture:
 * Replaces 18 expensive per-pixel Voronoi sin/length loops with 2 single-cycle GPU texture fetches!
 */
function getTileableCausticTexture(): THREE.DataTexture {
  if (cachedCausticTex) return cachedCausticTex;

  const size = 256;
  const cells = 7;
  const ptsX = new Float32Array(cells * cells);
  const ptsY = new Float32Array(cells * cells);
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const idx = cy * cells + cx;
      ptsX[idx] = 0.14 + hash3(cx * 3.1 + 1.7, cy * 5.3 + 2.9, 11.4) * 0.72;
      ptsY[idx] = 0.14 + hash3(cx * 7.7 + 4.1, cy * 2.3 + 8.5, 23.1) * 0.72;
    }
  }

  const data = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    const y = (py / size) * cells;
    const ny = Math.floor(y);
    const fy = y - ny;
    for (let px = 0; px < size; px++) {
      const x = (px / size) * cells;
      const nx = Math.floor(x);
      const fx = x - nx;

      let md = 8.0;
      let md2 = 8.0;
      for (let j = -1; j <= 1; j++) {
        const wy = (((ny + j) % cells) + cells) % cells;
        for (let i = -1; i <= 1; i++) {
          const wx = (((nx + i) % cells) + cells) % cells;
          const idx = wy * cells + wx;
          const rx = i + ptsX[idx] - fx;
          const ry = j + ptsY[idx] - fy;
          const d = Math.hypot(rx, ry);
          if (d < md) {
            md2 = md;
            md = d;
          } else if (d < md2) {
            md2 = d;
          }
        }
      }
      const edge = Math.max(0, Math.min(1, (md2 - md) / 0.34));
      const smooth = edge * edge * (3 - 2 * edge);
      const web = Math.pow(1.0 - smooth, 1.75);
      const byteVal = Math.max(0, Math.min(255, Math.round(web * 255)));
      const pIdx = (py * size + px) * 4;
      data[pIdx] = byteVal;
      data[pIdx + 1] = byteVal;
      data[pIdx + 2] = byteVal;
      data[pIdx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedCausticTex = tex;
  return tex;
}

/**
 * Fast Texture-Accelerated Cellular Caustics + Parallel Submerged Bedrock Striation Shader!
 */
export function applyUnderwaterCaustics(
  material: THREE.MeshStandardMaterial,
  shared: UnderwaterShaderUniforms,
  inkOutlineStrength = 0.0,
  parallelRockStripes = 0.0
): void {
  const causticTex = getTileableCausticTexture();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uUwTime = shared.uTime;
    shader.uniforms.uWaterTint = shared.uWaterTint;
    shader.uniforms.uDeepTint = shared.uDeepTint;
    shader.uniforms.uCausticIntensity = shared.uCausticIntensity;
    shader.uniforms.uBoatLightPos = shared.uBoatLightPos;
    shader.uniforms.uBoatLightStrength = shared.uBoatLightStrength;
    shader.uniforms.uInkOutline = { value: inkOutlineStrength };
    shader.uniforms.uParallelStripes = { value: parallelRockStripes };
    shader.uniforms.uCausticMap = { value: causticTex };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vUwWorldPos;
         varying vec3 vUwWorldNormal;
         varying vec3 vUwLocalPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vUwLocalPos = transformed;
         vec4 uwWp = modelMatrix * vec4(transformed, 1.0);
         vUwWorldPos = uwWp.xyz;
         vUwWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vUwWorldPos;
         varying vec3 vUwWorldNormal;
         varying vec3 vUwLocalPos;
         uniform float uUwTime;
         uniform vec3 uWaterTint;
         uniform vec3 uDeepTint;
         uniform float uCausticIntensity;
         uniform vec3 uBoatLightPos;
         uniform float uBoatLightStrength;
         uniform float uInkOutline;
         uniform float uParallelStripes;
         uniform sampler2D uCausticMap;`
      )
      .replace(
        '#include <dithering_fragment>',
        `
         // Parallel wavy river-bedrock striations running diagonally across boulders
         if (uParallelStripes > 0.001) {
           float coord = vUwLocalPos.x * 5.2 + vUwLocalPos.z * 2.1 + sin(vUwLocalPos.z * 3.2 + vUwLocalPos.y * 2.5) * 0.85;
           float band = sin(coord);
           vec3 lightBand = gl_FragColor.rgb * 1.24;
           vec3 darkGroove = gl_FragColor.rgb * 0.68;
           gl_FragColor.rgb = mix(darkGroove, lightBand, smoothstep(-0.55, 0.55, band) * uParallelStripes + (1.0 - uParallelStripes) * 0.5);
         }

         if (uInkOutline > 0.001) {
           vec3 viewDir = normalize(cameraPosition - vUwWorldPos);
           float ndv = abs(dot(normalize(vUwWorldNormal), viewDir));
           float rim = smoothstep(0.28, 0.08, ndv);
           gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.38, rim * uInkOutline);
         }

         float uwMask = smoothstep(0.05, -0.14, vUwWorldPos.y);
         if (uwMask > 0.001) {
           float subDepth = clamp(-vUwWorldPos.y, 0.0, 5.5);
           float upFacing = clamp(vUwWorldNormal.y * 0.72 + 0.35, 0.0, 1.0);

           vec2 warp = vec2(
             sin(vUwWorldPos.z * 0.38 + uUwTime * 0.62),
             cos(vUwWorldPos.x * 0.38 - uUwTime * 0.54)
           ) * 0.18;
           vec2 cUv = vUwWorldPos.xz * 0.30 + warp + vUwWorldPos.y * 0.12;
           float c1 = texture2D(uCausticMap, cUv * 0.142 + vec2(uUwTime * 0.016, uUwTime * 0.011)).r;
           float c2 = texture2D(uCausticMap, cUv * 0.205 + vec2(-uUwTime * 0.013, uUwTime * 0.017) + 0.37).r;
           float caust = (c1 * 0.78 + c2 * 0.36) * upFacing * exp(-subDepth * 0.22);

           gl_FragColor.rgb += vec3(0.55, 0.92, 0.96) * caust * uCausticIntensity * uwMask;

           float dLantern = length(vUwWorldPos.xz - uBoatLightPos.xz);
           float lanternPool = exp(-(dLantern * dLantern) / 6.5) * uBoatLightStrength * exp(-subDepth * 0.35);
           gl_FragColor.rgb += vec3(1.0, 0.72, 0.36) * lanternPool * 0.075 * uwMask;
         }
         #include <dithering_fragment>`
      );
  };
}

export function createWoodPlankTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#9c8364';
  ctx.fillRect(0, 0, 512, 512);

  const planks = 10;
  const ph = 512 / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * ph;
    const hueShift = ((p * 37) % 26) - 13;
    ctx.fillStyle = `rgb(${162 + hueShift}, ${136 + Math.round(hueShift * 0.7)}, ${104 + Math.round(hueShift * 0.5)})`;
    ctx.fillRect(0, y0 + 3, 512, ph - 4);

    for (let g = 0; g < 14; g++) {
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(68, 48, 32, 0.18)' : 'rgba(218, 192, 156, 0.14)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const gy = y0 + 5 + (g / 14) * (ph - 10);
      ctx.moveTo(0, gy);
      for (let x = 0; x <= 512; x += 32) {
        ctx.lineTo(x, gy + Math.sin(x * 0.025 + p * 1.9 + g) * 2.0);
      }
      ctx.stroke();
    }

    // Crisp dark horizontal board seam!
    ctx.fillStyle = 'rgba(38, 28, 18, 0.78)';
    ctx.fillRect(0, y0, 512, 3.2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createRoofShingleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8b624d';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 10;
  const cols = 12;
  const rh = 512 / rows;
  const cw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + offset;
      const y = r * rh;
      const v = ((r * 17 + col * 31) % 24) - 12;
      ctx.fillStyle = `rgb(${154 + v}, ${108 + Math.round(v * 0.7)}, ${86 + Math.round(v * 0.5)})`;
      ctx.fillRect(x + 1, y + 2, cw - 2, rh - 3);
      ctx.fillStyle = 'rgba(42, 26, 18, 0.42)';
      ctx.fillRect(x, y + rh - 3, cw, 3);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createPainterlyRockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#6d8d94';
  ctx.fillRect(0, 0, 512, 512);

  const bands = 16;
  for (let i = 0; i < bands; i++) {
    const yBase = (i / bands) * 512;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(168, 196, 198, 0.52)' : 'rgba(48, 72, 80, 0.50)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 12) {
      const wy = yBase + Math.sin(x * 0.024 + i * 0.6) * 9 + Math.cos(x * 0.055 - i * 0.9) * 3.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(26, 42, 48, 0.52)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.3, 1.3);
  return tex;
}

/**
 * Broad translucent olive-to-chartreuse hanging willow ribbon strip (matching final_step_137.png!)
 */
export function createWillowFrondTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 256);

  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(52, 0);
  ctx.quadraticCurveTo(58, 165, 32, 255);
  ctx.quadraticCurveTo(6, 165, 12, 0);
  ctx.closePath();

  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(104, 166, 84, 0.90)');
  g.addColorStop(0.55, 'rgba(138, 196, 98, 0.86)');
  g.addColorStop(1, 'rgba(182, 224, 114, 0.78)');
  ctx.fillStyle = g;
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWatercolorLilyPadTexture(hueShift = 0): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;
  const R = 116;

  ctx.save();
  ctx.beginPath();
  const cleftHalf = 0.17;
  ctx.moveTo(cx + 6, cy);
  const steps = 96;
  for (let i = 0; i <= steps; i++) {
    const a = cleftHalf + (i / steps) * (Math.PI * 2 - cleftHalf * 2);
    const cleftRound = Math.min(1, Math.min(i, steps - i) / 5);
    const rWobble = R * (0.94 + 0.06 * cleftRound + 0.018 * Math.sin(a * 7 + hueShift));
    ctx.lineTo(cx + Math.cos(a) * rWobble, cy + Math.sin(a) * rWobble);
  }
  ctx.closePath();
  ctx.clip();

  const g = ctx.createRadialGradient(cx - 8, cy - 8, 6, cx, cy, R);
  g.addColorStop(0, `hsl(${74 + hueShift}, 56%, 68%)`);
  g.addColorStop(0.62, `hsl(${80 + hueShift}, 48%, 57%)`);
  g.addColorStop(0.9, `hsl(${84 + hueShift}, 42%, 48%)`);
  g.addColorStop(1, `hsl(${70 + hueShift}, 38%, 39%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(228, 242, 168, 0.42)';
  ctx.lineWidth = 1.6;
  for (let v = 0; v < 14; v++) {
    const va = cleftHalf + 0.14 + (v / 13) * (Math.PI * 2 - (cleftHalf + 0.14) * 2);
    ctx.beginPath();
    ctx.moveTo(cx + 5, cy);
    ctx.quadraticCurveTo(
      cx + Math.cos(va + 0.06) * R * 0.52,
      cy + Math.sin(va + 0.06) * R * 0.52,
      cx + Math.cos(va) * R * 0.9,
      cy + Math.sin(va) * R * 0.9
    );
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(62, 88, 44, 0.5)';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWovenStrawTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  grad.addColorStop(0, '#efe0a8');
  grad.addColorStop(0.7, '#e4cf8e');
  grad.addColorStop(1, '#d2b874');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(150, 120, 62, 0.22)';
  ctx.lineWidth = 1.5;
  for (let r = 10; r < 126; r += 6) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
