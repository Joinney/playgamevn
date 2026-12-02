import * as THREE from 'three';

export type CustomOutfitCategory = 'top' | 'bottom' | 'shoes' | 'bag' | 'hat' | 'hair' | 'eye';

export type CustomOutfitPattern =
  | 'solid'
  | 'mesh'
  | 'gradient'
  | 'stripes'
  | 'plaid'
  | 'camo'
  | 'polka'
  | 'colorblock';

export interface OutfitFrontDesign {
  topLeftText?: string;
  topRightBadge?: string;
  centerNumber?: string;
  textColor?: string;
  outlineColor?: string;
}

export interface OutfitBackDesign {
  title?: string;
  subtitle?: string;
  number?: string;
  textColor?: string;
  outlineColor?: string;
}

export interface CustomOutfitSpec {
  type: 'custom-outfit-v1';
  category: CustomOutfitCategory;
  baseIndex: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  pattern: CustomOutfitPattern;
  patternScale?: number;
  logoUrl?: string | null;
  // Detailed jersey / garment zone fields (optional — 100% backward compatible!)
  collarColor?: string;
  sleeveColor?: string;
  stripeColor?: string;
  shoulderStripes?: boolean;
  sleeveStar?: boolean;
  front?: OutfitFrontDesign;
  back?: OutfitBackDesign;
}

export const CUSTOM_PATTERN_OPTIONS: { id: CustomOutfitPattern; label: string }[] = [
  { id: 'solid', label: 'Màu trơn' },
  { id: 'mesh', label: 'Vải lưới thể thao (Jersey Mesh)' },
  { id: 'gradient', label: 'Chuyển sắc (Gradient)' },
  { id: 'stripes', label: 'Kẻ sọc ngang' },
  { id: 'plaid', label: 'Kẻ sọc Caro' },
  { id: 'camo', label: 'Rằn ri (Camo)' },
  { id: 'polka', label: 'Chấm bi' },
  { id: 'colorblock', label: 'Phối mảng thể thao' }
];

export const RICXIE_80_PRESET: CustomOutfitSpec = {
  type: 'custom-outfit-v1',
  category: 'top',
  baseIndex: 4,
  primaryColor: '#162756',
  secondaryColor: '#0f1c42',
  accentColor: '#e8a848',
  pattern: 'mesh',
  patternScale: 8,
  collarColor: '#e8a848',
  sleeveColor: '#13224a',
  stripeColor: '#e8a848',
  shoulderStripes: true,
  sleeveStar: true,
  front: {
    topLeftText: 'RICXIE STUDIO',
    topRightBadge: 'RX',
    centerNumber: '80',
    textColor: '#e8b45a',
    outlineColor: '#0e1938'
  },
  back: {
    title: 'RICXIE',
    subtitle: 'ATHLETICS',
    number: '',
    textColor: '#e8b45a',
    outlineColor: '#0e1938'
  }
};

export function encodeCustomOutfitSpec(spec: CustomOutfitSpec): string {
  return `json:${JSON.stringify(spec)}`;
}

export function buildDetailedExportJson(spec: CustomOutfitSpec, meta?: { ma_do?: string; ten?: string }): string {
  return JSON.stringify(
    {
      _huong_dan_AI:
        'Đây là file JSON thiết kế trang phục 3D cho game Sanctuary Cove Fishing 3D. Khi tạo mẫu mới từ ảnh, hãy giữ nguyên "type": "custom-outfit-v1" và trả về JSON hợp lệ theo đúng các trường bên dưới.',
      _goi_y_baseIndex_top: {
        0: 'Áo khoác dáng rộng',
        1: 'Áo khoác cổ bẻ',
        2: 'Áo Hoodie có mũ sau gáy',
        3: 'Áo sơ mi dã ngoại',
        4: 'Áo thun / Jersey thể thao',
        5: 'Áo gió thể thao'
      },
      _goi_y_pattern: ['solid', 'mesh', 'gradient', 'stripes', 'plaid', 'camo', 'polka', 'colorblock'],
      ma_do_goi_y: meta?.ma_do || 'AO_NEW',
      ten_goi_y: meta?.ten || 'Áo Thiết Kế Mới',
      ...spec
    },
    null,
    2
  );
}

export function buildAiPromptForOutfit(spec: CustomOutfitSpec): string {
  return `Hãy phân tích ảnh mẫu áo/quần tôi gửi kèm và tạo cho tôi 1 đoạn JSON chuẩn theo đúng schema bên dưới để tôi nhập trực tiếp vào game 3D.
Chỉ trả về duy nhất khối mã JSON hợp lệ (không giải thích dài dòng):

\`\`\`json
${buildDetailedExportJson(spec)}
\`\`\``;
}

export function parseCustomOutfitSpec(raw: string | null | undefined): CustomOutfitSpec | null {
  if (!raw) return null;
  let s = raw.trim();
  // Strip markdown ```json ... ``` fences if pasted directly from ChatGPT / Gemini!
  const fenceMatch = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    s = fenceMatch[1].trim();
  }
  let jsonStr = '';
  if (s.startsWith('json:')) {
    jsonStr = s.slice(5).trim();
  } else if (s.startsWith('{') && s.endsWith('}')) {
    jsonStr = s;
  } else {
    return null;
  }
  try {
    const parsed = JSON.parse(jsonStr) as Partial<CustomOutfitSpec>;
    if (parsed.type !== 'custom-outfit-v1' || !parsed.category) return null;
    return {
      type: 'custom-outfit-v1',
      category: parsed.category,
      baseIndex: Number(parsed.baseIndex ?? 0),
      primaryColor: parsed.primaryColor || '#38bdf8',
      secondaryColor: parsed.secondaryColor || '#1e3a8a',
      accentColor: parsed.accentColor || '#facc15',
      pattern: parsed.pattern || 'solid',
      patternScale: Number(parsed.patternScale ?? 4),
      logoUrl: parsed.logoUrl ?? null,
      collarColor: parsed.collarColor,
      sleeveColor: parsed.sleeveColor,
      stripeColor: parsed.stripeColor,
      shoulderStripes: Boolean(parsed.shoulderStripes),
      sleeveStar: Boolean(parsed.sleeveStar),
      front: parsed.front,
      back: parsed.back
    };
  } catch {
    return null;
  }
}

let sharedToonGrad: THREE.DataTexture | null = null;
function getToonGradient(): THREE.DataTexture {
  if (sharedToonGrad) return sharedToonGrad;
  const data = new Uint8Array([156, 218, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  sharedToonGrad = tex;
  return tex;
}

function createFrontOverlayTexture(front?: OutfitFrontDesign): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  if (front) {
    const fg = front.textColor || '#e8b45a';
    const stroke = front.outlineColor || '#0f172a';

    // Top-left chest text (e.g. "RICXIE STUDIO")
    if (front.topLeftText?.trim()) {
      const words = front.topLeftText.trim().split(/\s+/);
      ctx.fillStyle = fg;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 3;
      ctx.textAlign = 'center';
      ctx.font = '800 18px system-ui, sans-serif';
      const l1 = words[0] || '';
      const l2 = words.slice(1).join(' ');
      ctx.strokeText(l1, 168, 162);
      ctx.fillText(l1, 168, 162);
      if (l2) {
        ctx.font = '700 15px system-ui, sans-serif';
        ctx.strokeText(l2, 168, 182);
        ctx.fillText(l2, 168, 182);
      }
    }

    // Top-right crest/badge (e.g. "RX")
    if (front.topRightBadge?.trim()) {
      ctx.save();
      ctx.translate(344, 168);
      ctx.fillStyle = stroke;
      ctx.strokeStyle = fg;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-20, -19);
      ctx.lineTo(20, -19);
      ctx.lineTo(20, 3);
      ctx.quadraticCurveTo(20, 20, 0, 27);
      ctx.quadraticCurveTo(-20, 20, -20, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = fg;
      ctx.font = '900 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(front.topRightBadge.trim().slice(0, 4), 0, 2);
      ctx.restore();
    }

    // Sharp athletic jersey number in center chest (e.g. "80")
    if (front.centerNumber?.trim()) {
      const num = front.centerNumber.trim().slice(0, 4);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 158px Impact, "Arial Black", system-ui, sans-serif';
      ctx.lineJoin = 'miter';
      ctx.lineWidth = 10;
      ctx.strokeStyle = stroke;
      ctx.strokeText(num, 256, 282);
      ctx.fillStyle = fg;
      ctx.fillText(num, 256, 282);

      // Perforated athletic mesh dots inside the gold digits
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(14, 25, 56, 0.42)';
      for (let py = 195; py < 370; py += 9) {
        for (let px = 125; px < 388; px += 9) {
          ctx.beginPath();
          ctx.arc(px, py, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBackOverlayTexture(back?: OutfitBackDesign): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  if (back) {
    const fg = back.textColor || '#e8b45a';
    const stroke = back.outlineColor || '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (back.title?.trim()) {
      ctx.font = 'italic 900 50px Georgia, serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = stroke;
      ctx.strokeText(back.title.trim().slice(0, 14), 256, 152);
      ctx.fillStyle = fg;
      ctx.fillText(back.title.trim().slice(0, 14), 256, 152);
    }

    if (back.subtitle?.trim()) {
      ctx.font = 'italic 800 30px Georgia, serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = stroke;
      ctx.strokeText(back.subtitle.trim().slice(0, 18), 256, 198);
      ctx.fillStyle = fg;
      ctx.fillText(back.subtitle.trim().slice(0, 18), 256, 198);
    }

    if (back.number?.trim()) {
      ctx.font = '900 120px Impact, "Arial Black", system-ui, sans-serif';
      ctx.lineWidth = 10;
      ctx.strokeStyle = stroke;
      ctx.strokeText(back.number.trim().slice(0, 4), 256, 315);
      ctx.fillStyle = fg;
      ctx.fillText(back.number.trim().slice(0, 4), 256, 315);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const materialCache = new Map<string, THREE.MeshToonMaterial>();

/**
 * Generates and caches a crisp 512x512 cel-shaded MeshToonMaterial from a CustomOutfitSpec JSON,
 * with 3D rest-pose zone projection for jersey collars, shoulder stripes, sleeve stars,
 * front chest numbers/badges, and back lettering!
 */
export function getCustomOutfitMaterial(spec: CustomOutfitSpec): THREE.MeshToonMaterial {
  const key = JSON.stringify(spec);
  const cached = materialCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const p = spec.primaryColor || '#38bdf8';
  const s = spec.secondaryColor || '#1e3a8a';
  const a = spec.accentColor || '#facc15';
  const scale = Math.max(1, Math.min(16, Number(spec.patternScale ?? 4)));

  ctx.fillStyle = p;
  ctx.fillRect(0, 0, size, size);

  if (spec.pattern === 'mesh') {
    const step = Math.max(10, Math.round(64 / Math.max(2, scale * 0.5)));
    ctx.fillStyle = s;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const ox = ((y / step) % 2) * (step * 0.5);
        ctx.beginPath();
        ctx.arc(x + ox, y, step * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (spec.pattern === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, p);
    g.addColorStop(0.65, s);
    g.addColorStop(1, a);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  } else if (spec.pattern === 'stripes') {
    const step = size / (scale * 2);
    for (let y = 0; y < size; y += step * 2) {
      ctx.fillStyle = s;
      ctx.fillRect(0, y, size, step * 0.72);
      ctx.fillStyle = a;
      ctx.fillRect(0, y + step * 0.72, size, step * 0.16);
    }
  } else if (spec.pattern === 'plaid') {
    const step = size / scale;
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = s;
    for (let i = 0; i < size; i += step) {
      ctx.fillRect(i, 0, step * 0.36, size);
      ctx.fillRect(0, i, size, step * 0.36);
    }
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = a;
    for (let i = 0; i < size; i += step) {
      ctx.fillRect(i + step * 0.52, 0, step * 0.08, size);
      ctx.fillRect(0, i + step * 0.52, size, step * 0.08);
    }
    ctx.globalAlpha = 1;
  } else if (spec.pattern === 'camo') {
    const blobs = 28;
    for (let i = 0; i < blobs; i++) {
      const seed = i * 97.31;
      const cx = ((Math.sin(seed) * 0.5 + 0.5) * size) % size;
      const cy = ((Math.cos(seed * 1.3) * 0.5 + 0.5) * size) % size;
      const rx = (34 + (i % 5) * 16) * (4 / scale);
      const ry = (22 + (i % 4) * 14) * (4 / scale);
      ctx.fillStyle = i % 3 === 0 ? a : s;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, (i * 0.7) % Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spec.pattern === 'polka') {
    const step = size / (scale * 1.5);
    const rad = step * 0.24;
    for (let row = 0; row * step < size + step; row++) {
      for (let col = 0; col * step < size + step; col++) {
        const ox = (row % 2) * (step * 0.5);
        ctx.fillStyle = (row + col) % 3 === 0 ? a : s;
        ctx.beginPath();
        ctx.arc(col * step + ox, row * step, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (spec.pattern === 'colorblock') {
    ctx.fillStyle = p;
    ctx.fillRect(0, 0, size, size * 0.52);
    ctx.fillStyle = s;
    ctx.fillRect(0, size * 0.52, size, size * 0.36);
    ctx.fillStyle = a;
    ctx.fillRect(0, size * 0.48, size, size * 0.08);
    ctx.fillRect(0, size * 0.88, size, size * 0.12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;

  const mat = new THREE.MeshToonMaterial({
    map: tex,
    gradientMap: getToonGradient(),
    side: THREE.DoubleSide
  });

  // Enable 3D rest-pose zone & graphic projection for Tops (collar, shoulder stripes, sleeve star, front & back prints!)
  const hasTopZones =
    spec.category === 'top' &&
    Boolean(
      spec.collarColor ||
        spec.sleeveColor ||
        spec.shoulderStripes ||
        spec.sleeveStar ||
        spec.front?.centerNumber ||
        spec.front?.topLeftText ||
        spec.front?.topRightBadge ||
        spec.back?.title ||
        spec.back?.subtitle ||
        spec.back?.number
    );

  if (hasTopZones) {
    const frontTex = createFrontOverlayTexture(spec.front);
    const backTex = createBackOverlayTexture(spec.back);
    const collarCol = new THREE.Color(spec.collarColor || spec.primaryColor);
    const sleeveCol = new THREE.Color(spec.sleeveColor || spec.primaryColor);
    const stripeCol = new THREE.Color(spec.stripeColor || spec.accentColor || '#e8a848');
    const useCollar = spec.collarColor ? 1.0 : 0.0;
    const useSleeve = spec.sleeveColor ? 1.0 : 0.0;
    const useStripes = spec.shoulderStripes ? 1.0 : 0.0;
    const useStar = spec.sleeveStar ? 1.0 : 0.0;

    mat.customProgramCacheKey = () => 'custom-outfit-top-zones-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFrontMap = { value: frontTex };
      shader.uniforms.uBackMap = { value: backTex };
      shader.uniforms.uCollarColor = { value: collarCol };
      shader.uniforms.uSleeveColor = { value: sleeveCol };
      shader.uniforms.uStripeColor = { value: stripeCol };
      shader.uniforms.uUseCollar = { value: useCollar };
      shader.uniforms.uUseSleeve = { value: useSleeve };
      shader.uniforms.uUseStripes = { value: useStripes };
      shader.uniforms.uUseStar = { value: useStar };

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vOutfitRestPos;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvOutfitRestPos = position;`);

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vOutfitRestPos;
uniform sampler2D uFrontMap;
uniform sampler2D uBackMap;
uniform vec3 uCollarColor;
uniform vec3 uSleeveColor;
uniform vec3 uStripeColor;
uniform float uUseCollar;
uniform float uUseSleeve;
uniform float uUseStripes;
uniform float uUseStar;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
{
  vec3 rp = vOutfitRestPos;
  float ax = abs(rp.x);

  // 1. Sleeves subtle tint
  if (uUseSleeve > 0.5 && ax > 0.16) {
    float slBlend = smoothstep(0.16, 0.19, ax);
    diffuseColor.rgb = mix(diffuseColor.rgb, uSleeveColor, slBlend * 0.55);
  }

  // 2. Thin diagonal raglan gold piping from neck to armpit
  if (uUseStripes > 0.5 && ax > 0.068 && ax < 0.165) {
    float raglanY = 1.305 - (ax - 0.068) * 1.18;
    float rag = 1.0 - smoothstep(0.0035, 0.006, abs(rp.y - raglanY));
    diffuseColor.rgb = mix(diffuseColor.rgb, uStripeColor, rag);
  }

  // 3. Smooth twin athletic stripes following the top ridge of the shoulder
  if (uUseStripes > 0.5 && ax > 0.088 && ax < 0.215 && abs(rp.z) < 0.028) {
    float ridgeY = 1.298 - (ax - 0.088) * 0.72;
    if (rp.y > ridgeY - 0.022) {
      float az = abs(rp.z);
      float s1 = smoothstep(0.003, 0.005, az) * (1.0 - smoothstep(0.010, 0.012, az));
      float s2 = smoothstep(0.016, 0.018, az) * (1.0 - smoothstep(0.023, 0.025, az));
      diffuseColor.rgb = mix(diffuseColor.rgb, uStripeColor, max(s1, s2));
    }
  }

  // 4. Crisp 5-point geometric star emblem on outer sleeve cap (true polygon SDF)
  if (uUseStar > 0.5 && ax > 0.185 && ax < 0.285 && rp.y > 1.10 && rp.y < 1.20 && abs(rp.z) < 0.055) {
    vec2 sp = vec2(rp.z / 0.032, (rp.y - 1.148) / 0.032);
    float a5 = mod(atan(sp.x, sp.y) + 3.14159265, 1.25663706) - 0.62831853;
    vec2 q = length(sp) * vec2(abs(sin(a5)), cos(a5));
    // Sharp 5-point star half-edge line from outer tip (0, 1.0) to inner valley (0.24, 0.33)
    float edge = dot(q - vec2(0.0, 1.0), normalize(vec2(0.67, 0.24)));
    float starMask = 1.0 - smoothstep(-0.04, 0.04, edge);
    diffuseColor.rgb = mix(diffuseColor.rgb, uStripeColor, starMask);
  }

  // 5. Crisp hollow V-Neck collar ribbon (thin band following the V, NOT a solid triangle!)
  if (uUseCollar > 0.5 && ax < 0.095) {
    float vDip = step(0.01, rp.z) * 0.046 * (1.0 - clamp(ax / 0.072, 0.0, 1.0));
    float collarMid = 1.304 - vDip;
    float collarBand = 1.0 - smoothstep(0.008, 0.013, abs(rp.y - collarMid));
    diffuseColor.rgb = mix(diffuseColor.rgb, uCollarColor, collarBand);
  }

  // 6. Front chest graphic overlay (80, logo, badge)
  if (rp.z > 0.015) {
    vec2 fuv = vec2((rp.x + 0.17) / 0.34, (rp.y - 0.87) / 0.43);
    if (fuv.x > 0.0 && fuv.x < 1.0 && fuv.y > 0.0 && fuv.y < 1.0) {
      vec4 fg = texture2D(uFrontMap, fuv);
      diffuseColor.rgb = mix(diffuseColor.rgb, fg.rgb, fg.a);
    }
  }

  // 7. Back lettering & number overlay (RICXIE ATHLETICS)
  if (rp.z < -0.015) {
    vec2 buv = vec2((-rp.x + 0.17) / 0.34, (rp.y - 0.87) / 0.43);
    if (buv.x > 0.0 && buv.x < 1.0 && buv.y > 0.0 && buv.y < 1.0) {
      vec4 bg = texture2D(uBackMap, buv);
      diffuseColor.rgb = mix(diffuseColor.rgb, bg.rgb, bg.a);
    }
  }
}`
        );
    };
  }

  materialCache.set(key, mat);
  return mat;
}

/**
 * Global registry of JSON-defined custom outfits loaded from Supabase `v_wardrobe_catalog`.
 */
class CustomOutfitRegistry {
  private specs = new Map<string, CustomOutfitSpec>();
  private listeners = new Set<() => void>();

  private key(category: CustomOutfitCategory, itemIndex: number): string {
    return `${category}:${itemIndex}`;
  }

  public register(category: CustomOutfitCategory, itemIndex: number, spec: CustomOutfitSpec): void {
    this.specs.set(this.key(category, itemIndex), spec);
    this.notify();
  }

  public registerFromCatalogRows(
    rows: { ma_danh_muc: CustomOutfitCategory; item_index: number; model_url: string | null }[]
  ): void {
    let added = 0;
    for (const row of rows) {
      if (!row.model_url) continue;
      const inline = parseCustomOutfitSpec(row.model_url);
      if (inline) {
        this.specs.set(this.key(row.ma_danh_muc, Number(row.item_index)), inline);
        added++;
      } else if (row.model_url.trim().toLowerCase().endsWith('.json')) {
        const url = row.model_url.trim();
        void fetch(url)
          .then((r) => (r.ok ? r.text() : ''))
          .then((txt) => {
            const parsed = parseCustomOutfitSpec(txt);
            if (parsed) {
              this.specs.set(this.key(row.ma_danh_muc, Number(row.item_index)), parsed);
              this.notify();
            }
          })
          .catch(() => {
            // ignore broken external json URL
          });
      }
    }
    if (added > 0) this.notify();
  }

  public get(category: CustomOutfitCategory, itemIndex: number): CustomOutfitSpec | null {
    return this.specs.get(this.key(category, itemIndex)) ?? null;
  }

  public clear(category: CustomOutfitCategory, itemIndex: number): void {
    this.specs.delete(this.key(category, itemIndex));
    this.notify();
  }

  public onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    this.listeners.forEach((fn) => fn());
  }
}

export const customOutfitRegistry = new CustomOutfitRegistry();
