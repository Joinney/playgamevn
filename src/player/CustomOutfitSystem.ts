import * as THREE from 'three';

export type CustomOutfitCategory =
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'bag'
  | 'hat'
  | 'hair'
  | 'eye'
  | 'head_accessory'
  | 'face_accessory';

export type CustomOutfitPattern =
  | 'solid'
  | 'mesh'
  | 'gradient'
  | 'stripes'
  | 'plaid'
  | 'camo'
  | 'polka'
  | 'colorblock';

export type OutfitElementSide = 'front' | 'back' | 'sleeve';
export type OutfitElementKind = 'text' | 'star' | 'circle' | 'rect' | 'shield' | 'stripe';

export interface OutfitGraphicElement {
  side: OutfitElementSide;
  kind: OutfitElementKind;
  x: number; // 0..1 (0.5 = center)
  y: number; // 0..1 (0 = top, 1 = bottom)
  size?: number; // px in 512x512 canvas (default 48)
  width?: number; // optional px width for rect/stripe
  height?: number; // optional px height for rect/stripe
  text?: string;
  color?: string;
  stroke?: string;
  strokeWidth?: number;
  bold?: boolean;
  italic?: boolean;
  rotation?: number; // degrees
  perforated?: boolean; // athletic mesh dots inside text
}

export interface OutfitCollarSpec {
  style?: 'none' | 'crew' | 'vneck';
  color?: string;
  thickness?: number; // 0.008 .. 0.025
}

export interface OutfitSleevesSpec {
  color?: string;
  cuffColor?: string;
  stripes?: number; // 0, 1, 2, 3
  stripeColor?: string;
  raglanPiping?: boolean;
}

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
  collar?: OutfitCollarSpec;
  sleeves?: OutfitSleevesSpec;
  elements?: OutfitGraphicElement[];
  // Legacy optional shorthand fields (auto-supported for backward compatibility)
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
  { id: 'mesh', label: 'Vải lưới thể thao (Mesh)' },
  { id: 'gradient', label: 'Chuyển sắc (Gradient)' },
  { id: 'stripes', label: 'Kẻ sọc ngang' },
  { id: 'plaid', label: 'Kẻ sọc Caro' },
  { id: 'camo', label: 'Rằn ri (Camo)' },
  { id: 'polka', label: 'Chấm bi' },
  { id: 'colorblock', label: 'Phối mảng thể thao' }
];

export function encodeCustomOutfitSpec(spec: CustomOutfitSpec): string {
  return `json:${JSON.stringify(spec)}`;
}

/**
 * Exports ONLY the active outfit's exact JSON spec + clean generic schema docs
 * so any AI (ChatGPT/Gemini) can generate ANY custom garment design without being locked to a fixed shirt.
 */
export function buildDetailedExportJson(
  spec: CustomOutfitSpec,
  meta?: { ma_do?: string; ten?: string }
): string {
  return JSON.stringify(
    {
      _schema_guide: {
        mo_ta:
          'Schema JSON chuẩn cho trang phục 3D tùy chỉnh (không cố định mẫu). Giữ nguyên "type": "custom-outfit-v1".',
        categories: ['top', 'bottom', 'shoes', 'bag', 'hat', 'hair'],
        baseIndex_top: {
          0: 'Áo khoác dáng rộng',
          1: 'Áo khoác cổ bẻ',
          2: 'Áo Hoodie có mũ sau gáy',
          3: 'Áo sơ mi dã ngoại',
          4: 'Áo thun ngắn tay / Jersey',
          5: 'Áo gió thể thao'
        },
        patterns: ['solid', 'mesh', 'gradient', 'stripes', 'plaid', 'camo', 'polka', 'colorblock'],
        collar_styles: ['none', 'crew', 'vneck'],
        element_sides: ['front', 'back', 'sleeve'],
        element_kinds: ['text', 'star', 'circle', 'rect', 'shield', 'stripe'],
        element_example: {
          side: 'front',
          kind: 'text',
          x: 0.5,
          y: 0.52,
          size: 120,
          text: '99',
          color: '#ffffff',
          stroke: '#000000',
          bold: true,
          italic: false,
          perforated: false
        }
      },
      ma_do: meta?.ma_do || 'AO_CUSTOM',
      ten: meta?.ten || 'Trang Phục Tự Thiết Kế',
      ...spec
    },
    null,
    2
  );
}

export function buildAiPromptForOutfit(spec: CustomOutfitSpec, meta?: { ma_do?: string; ten?: string }): string {
  return `Hãy phân tích ảnh mẫu trang phục tôi gửi kèm và thiết kế lại dưới dạng JSON theo đúng schema tùy chỉnh bên dưới để game 3D tự động nhận diện (có thể dùng bất kỳ màu sắc, pattern, cổ áo collar, tay áo sleeves và danh sách hình/chữ elements trên front/back/sleeve).
Chỉ trả về duy nhất khối mã JSON hợp lệ:

\`\`\`json
${buildDetailedExportJson(spec, meta)}
\`\`\``;
}

export function parseCustomOutfitSpec(raw: string | null | undefined): CustomOutfitSpec | null {
  if (!raw) return null;
  let s = raw.trim();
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
    const spec: CustomOutfitSpec = {
      type: 'custom-outfit-v1',
      category: parsed.category,
      baseIndex: Number(parsed.baseIndex ?? 0),
      primaryColor: parsed.primaryColor || '#38bdf8',
      secondaryColor: parsed.secondaryColor || '#1e3a8a',
      accentColor: parsed.accentColor || '#facc15',
      pattern: parsed.pattern || 'solid',
      patternScale: Number(parsed.patternScale ?? 4),
      logoUrl: parsed.logoUrl ?? null
    };
    if (parsed.collar) spec.collar = parsed.collar;
    if (parsed.sleeves) spec.sleeves = parsed.sleeves;
    if (Array.isArray(parsed.elements)) spec.elements = parsed.elements;
    // Preserve optional legacy shorthand if present
    if (parsed.collarColor) spec.collarColor = parsed.collarColor;
    if (parsed.sleeveColor) spec.sleeveColor = parsed.sleeveColor;
    if (parsed.stripeColor) spec.stripeColor = parsed.stripeColor;
    if (parsed.shoulderStripes !== undefined) spec.shoulderStripes = Boolean(parsed.shoulderStripes);
    if (parsed.sleeveStar !== undefined) spec.sleeveStar = Boolean(parsed.sleeveStar);
    if (parsed.front) spec.front = parsed.front;
    if (parsed.back) spec.back = parsed.back;
    return spec;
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

function drawStarPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawElementOnCanvas(ctx: CanvasRenderingContext2D, el: OutfitGraphicElement): void {
  const cx = Math.max(0, Math.min(1, Number(el.x ?? 0.5))) * 512;
  const cy = Math.max(0, Math.min(1, Number(el.y ?? 0.5))) * 512;
  const size = Math.max(8, Math.min(360, Number(el.size ?? 48)));
  const color = el.color || '#ffffff';
  const stroke = el.stroke || '';
  const sw = Number(el.strokeWidth ?? Math.max(2, Math.round(size * 0.08)));

  ctx.save();
  ctx.translate(cx, cy);
  if (el.rotation) {
    ctx.rotate((el.rotation * Math.PI) / 180);
  }

  if (el.kind === 'text' && el.text) {
    const style = `${el.italic ? 'italic ' : ''}${el.bold !== false ? '900 ' : '600 '}${size}px ${
      size >= 80 ? 'Impact, "Arial Black", system-ui' : 'system-ui, sans-serif'
    }`;
    ctx.font = style;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'miter';

    if (el.perforated) {
      // Pro athletic jersey double-border (outer gold -> inner navy gap -> gold fill -> perforated mesh dots!)
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(14, Math.round(size * 0.13));
      ctx.strokeText(el.text, 0, 0);

      ctx.strokeStyle = stroke || '#0f1a4d';
      ctx.lineWidth = Math.max(8, Math.round(size * 0.075));
      ctx.strokeText(el.text, 0, 0);

      ctx.fillStyle = color;
      ctx.fillText(el.text, 0, 0);

      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(15, 26, 77, 0.45)';
      const half = size * 1.4;
      for (let py = -half; py <= half; py += 8) {
        for (let px = -half; px <= half; px += 8) {
          ctx.beginPath();
          ctx.arc(px, py, 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    } else {
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = sw;
        ctx.strokeText(el.text, 0, 0);
      }
      ctx.fillStyle = color;
      ctx.fillText(el.text, 0, 0);
    }
  } else if (el.kind === 'star') {
    drawStarPolygon(ctx, 0, 0, size * 0.5, size * 0.2);
    ctx.fillStyle = color;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw;
      ctx.stroke();
    }
  } else if (el.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw;
      ctx.stroke();
    }
  } else if (el.kind === 'rect' || el.kind === 'stripe') {
    const w = Number(el.width ?? (el.kind === 'stripe' ? 512 : size));
    const h = Number(el.height ?? (el.kind === 'stripe' ? size * 0.3 : size));
    ctx.fillStyle = color;
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw;
      ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
    }
  } else if (el.kind === 'shield') {
    const r = size * 0.5;
    // Outer golden laurel wreath arcs around the shield
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2.5, r * 0.14);
    ctx.beginPath();
    ctx.arc(0, r * 0.12, r * 1.28, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, r * 0.08, r * 1.22, Math.PI * 0.88, Math.PI * 1.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, r * 0.08, r * 1.22, -Math.PI * 0.15, Math.PI * 0.12);
    ctx.stroke();

    // Classic heraldic crest shield
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.88);
    ctx.quadraticCurveTo(0, -r * 0.68, r, -r * 0.88);
    ctx.lineTo(r, r * 0.15);
    ctx.quadraticCurveTo(r, r * 0.9, 0, r * 1.25);
    ctx.quadraticCurveTo(-r, r * 0.9, -r, r * 0.15);
    ctx.closePath();
    ctx.fillStyle = stroke || '#0f1a4d';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(3, r * 0.18);
    ctx.stroke();
    if (el.text) {
      ctx.fillStyle = color;
      ctx.font = `900 ${Math.round(r * 0.82)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(el.text.slice(0, 4), 0, r * 0.04);
      // Tiny star beneath monogram
      drawStarPolygon(ctx, 0, r * 0.65, r * 0.2, r * 0.08);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Converts legacy shorthand fields (`front`, `back`, `sleeveStar`) into standard `elements`
 * so both old and new JSON formats render through one unified pipeline.
 */
function collectElementsForSide(spec: CustomOutfitSpec, side: OutfitElementSide): OutfitGraphicElement[] {
  const list: OutfitGraphicElement[] = (spec.elements ?? []).filter((e) => e.side === side);

  if (side === 'front' && spec.front) {
    const fg = spec.front.textColor || spec.accentColor || '#ffffff';
    const st = spec.front.outlineColor || spec.secondaryColor || '#0f172a';
    if (spec.front.topLeftText?.trim()) {
      list.push({
        side: 'front',
        kind: 'text',
        x: 0.33,
        y: 0.33,
        size: 18,
        text: spec.front.topLeftText.trim(),
        color: fg,
        stroke: st,
        strokeWidth: 3,
        bold: true
      });
    }
    if (spec.front.topRightBadge?.trim()) {
      list.push({
        side: 'front',
        kind: 'shield',
        x: 0.67,
        y: 0.33,
        size: 40,
        text: spec.front.topRightBadge.trim(),
        color: fg,
        stroke: st
      });
    }
    if (spec.front.centerNumber?.trim()) {
      list.push({
        side: 'front',
        kind: 'text',
        x: 0.5,
        y: 0.55,
        size: 152,
        text: spec.front.centerNumber.trim(),
        color: fg,
        stroke: st,
        strokeWidth: 10,
        bold: true,
        perforated: true
      });
    }
  }

  if (side === 'back' && spec.back) {
    const fg = spec.back.textColor || spec.accentColor || '#ffffff';
    const st = spec.back.outlineColor || spec.secondaryColor || '#0f172a';
    if (spec.back.title?.trim()) {
      list.push({
        side: 'back',
        kind: 'text',
        x: 0.5,
        y: 0.30,
        size: 50,
        text: spec.back.title.trim(),
        color: fg,
        stroke: st,
        strokeWidth: 7,
        bold: true,
        italic: true
      });
    }
    if (spec.back.subtitle?.trim()) {
      list.push({
        side: 'back',
        kind: 'text',
        x: 0.5,
        y: 0.39,
        size: 30,
        text: spec.back.subtitle.trim(),
        color: fg,
        stroke: st,
        strokeWidth: 5,
        bold: true,
        italic: true
      });
    }
    if (spec.back.number?.trim()) {
      list.push({
        side: 'back',
        kind: 'text',
        x: 0.5,
        y: 0.62,
        size: 120,
        text: spec.back.number.trim(),
        color: fg,
        stroke: st,
        strokeWidth: 10,
        bold: true
      });
    }
  }

  if (side === 'sleeve' && spec.sleeveStar) {
    list.push({
      side: 'sleeve',
      kind: 'star',
      x: 0.5,
      y: 0.5,
      size: 240,
      color: spec.sleeves?.stripeColor || spec.stripeColor || spec.accentColor || '#e8a848'
    });
  }

  return list;
}

function createSideOverlayTexture(elements: OutfitGraphicElement[]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  for (const el of elements) {
    drawElementOnCanvas(ctx, el);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const materialCache = new Map<string, THREE.MeshToonMaterial>();

/**
 * Generates and caches a cel-shaded MeshToonMaterial purely from a generic CustomOutfitSpec JSON.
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
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  const frontEls = collectElementsForSide(spec, 'front');
  const backEls = collectElementsForSide(spec, 'back');
  const sleeveEls = collectElementsForSide(spec, 'sleeve');

  const collarStyle = spec.collar?.style ?? (spec.collarColor ? 'vneck' : 'none');
  const collarColorHex = spec.collar?.color || spec.collarColor || spec.accentColor;
  const collarThick = Number(spec.collar?.thickness ?? 0.012);

  const sleeveColorHex = spec.sleeves?.color || spec.sleeveColor;
  const stripeCount = spec.sleeves?.stripes ?? (spec.shoulderStripes ? 2 : 0);
  const stripeColorHex = spec.sleeves?.stripeColor || spec.stripeColor || spec.accentColor || '#ffffff';
  const hasRaglan = Boolean(spec.sleeves?.raglanPiping ?? spec.shoulderStripes);

  const needsTopZones =
    spec.category === 'top' &&
    (collarStyle !== 'none' ||
      Boolean(sleeveColorHex) ||
      stripeCount > 0 ||
      hasRaglan ||
      frontEls.length > 0 ||
      backEls.length > 0 ||
      sleeveEls.length > 0);

  if (needsTopZones) {
    const frontTex = createSideOverlayTexture(frontEls);
    const backTex = createSideOverlayTexture(backEls);
    const sleeveTex = createSideOverlayTexture(sleeveEls);

    const collarCol = new THREE.Color(collarColorHex || p);
    const sleeveCol = new THREE.Color(sleeveColorHex || p);
    const stripeCol = new THREE.Color(stripeColorHex);

    mat.customProgramCacheKey = () => 'custom-outfit-generic-zones-v3';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFrontMap = { value: frontTex };
      shader.uniforms.uBackMap = { value: backTex };
      shader.uniforms.uSleeveMap = { value: sleeveTex };
      shader.uniforms.uCollarColor = { value: collarCol };
      shader.uniforms.uSleeveColor = { value: sleeveCol };
      shader.uniforms.uStripeColor = { value: stripeCol };
      shader.uniforms.uCollarMode = { value: collarStyle === 'vneck' ? 2.0 : collarStyle === 'crew' ? 1.0 : 0.0 };
      shader.uniforms.uCollarThick = { value: collarThick };
      shader.uniforms.uUseSleeve = { value: sleeveColorHex ? 1.0 : 0.0 };
      shader.uniforms.uStripeCount = { value: Number(stripeCount) };
      shader.uniforms.uHasRaglan = { value: hasRaglan ? 1.0 : 0.0 };
      shader.uniforms.uHasSleeveArt = { value: sleeveEls.length > 0 ? 1.0 : 0.0 };

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vOutfitRestPos;`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vOutfitRestPos = position;
// Subtle 3.8mm outward shell offset in bind pose so underlying body skin NEVER pokes through during movement/animations!
transformed += objectNormal * 0.0038;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vOutfitRestPos;
uniform sampler2D uFrontMap;
uniform sampler2D uBackMap;
uniform sampler2D uSleeveMap;
uniform vec3 uCollarColor;
uniform vec3 uSleeveColor;
uniform vec3 uStripeColor;
uniform float uCollarMode;
uniform float uCollarThick;
uniform float uUseSleeve;
uniform float uStripeCount;
uniform float uHasRaglan;
uniform float uHasSleeveArt;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
if (gl_FrontFacing) {
  vec3 rp = vOutfitRestPos;
  float ax = abs(rp.x);

  // 1. Custom sleeve color
  if (uUseSleeve > 0.5 && ax > 0.16) {
    float slBlend = smoothstep(0.16, 0.19, ax);
    diffuseColor.rgb = mix(diffuseColor.rgb, uSleeveColor, slBlend * 0.65);
  }

  // 2. Optional raglan piping seam (cleanly bounded between collar and armpit)
  if (uHasRaglan > 0.5 && ax > 0.072 && ax < 0.162 && rp.y > 1.165 && rp.y < 1.294) {
    float raglanY = 1.305 - (ax - 0.068) * 1.18;
    float rag = 1.0 - smoothstep(0.0032, 0.0055, abs(rp.y - raglanY));
    diffuseColor.rgb = mix(diffuseColor.rgb, uStripeColor, rag);
  }

  // 3. Optional shoulder stripes (stops cleanly above sleeve art at y = 1.225)
  if (uStripeCount > 0.5 && ax > 0.092 && ax < 0.225 && rp.y > 1.225) {
    float az = abs(rp.z + 0.066);
    float ridgeY = 1.298 - (ax - 0.09) * 0.65;
    if (az < 0.026 && rp.y > ridgeY - 0.030) {
      float sm = 0.0;
      if (uStripeCount < 1.5) {
        sm = 1.0 - smoothstep(0.006, 0.008, az);
      } else if (uStripeCount < 2.5) {
        sm = smoothstep(0.004, 0.006, az) * (1.0 - smoothstep(0.013, 0.015, az));
      } else {
        float mid = 1.0 - smoothstep(0.0035, 0.005, az);
        float side = smoothstep(0.010, 0.012, az) * (1.0 - smoothstep(0.018, 0.020, az));
        sm = max(mid, side);
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, uStripeColor, sm);
    }
  }

  // 4. Generic sleeve graphic canvas projection (raised cleanly above sleeve cuff hem!)
  if (uHasSleeveArt > 0.5 && ax > 0.185 && ax < 0.295) {
    vec2 suv = vec2((rp.z + 0.066 + 0.048) / 0.096, (rp.y - 1.158) / 0.096);
    if (suv.x > 0.01 && suv.x < 0.99 && suv.y > 0.01 && suv.y < 0.99) {
      vec4 sg = texture2D(uSleeveMap, suv);
      diffuseColor.rgb = mix(diffuseColor.rgb, sg.rgb, sg.a);
    }
  }

  // 5. Collar band (crew or hollow V-neck)
  if (uCollarMode > 0.5 && ax < 0.095) {
    float vDip = (uCollarMode > 1.5 ? 1.0 : 0.0) * step(0.01, rp.z) * 0.046 * (1.0 - clamp(ax / 0.072, 0.0, 1.0));
    float collarMid = 1.304 - vDip;
    float collarBand = 1.0 - smoothstep(uCollarThick * 0.65, uCollarThick, abs(rp.y - collarMid));
    diffuseColor.rgb = mix(diffuseColor.rgb, uCollarColor, collarBand);
  }

  // 6. Generic front graphic canvas projection
  if (rp.z > 0.018) {
    vec2 fuv = vec2((rp.x + 0.168) / 0.336, (rp.y - 0.875) / 0.425);
    if (fuv.x > 0.01 && fuv.x < 0.99 && fuv.y > 0.01 && fuv.y < 0.99) {
      vec4 fg = texture2D(uFrontMap, fuv);
      diffuseColor.rgb = mix(diffuseColor.rgb, fg.rgb, fg.a);
    }
  }

  // 7. Generic back graphic canvas projection
  if (rp.z < -0.018) {
    vec2 buv = vec2((-rp.x + 0.168) / 0.336, (rp.y - 0.875) / 0.425);
    if (buv.x > 0.01 && buv.x < 0.99 && buv.y > 0.01 && buv.y < 0.99) {
      vec4 bg = texture2D(uBackMap, buv);
      diffuseColor.rgb = mix(diffuseColor.rgb, bg.rgb, bg.a);
    }
  }
}`
        );
    };
  } else if (spec.category === 'top' || spec.category === 'bottom' || spec.category === 'shoes') {
    // Also apply subtle 3.5mm anti-clipping shell offset to non-zone custom tops, bottoms & shoes!
    mat.customProgramCacheKey = () => 'custom-outfit-shell-offset-v1';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\ntransformed += objectNormal * 0.0035;`
      );
    };
  }

  materialCache.set(key, mat);
  return mat;
}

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
    const nextKeys = new Set<string>();
    let changed = false;

    for (const row of rows) {
      if (!row.model_url) continue;
      const k = this.key(row.ma_danh_muc, Number(row.item_index));
      const inline = parseCustomOutfitSpec(row.model_url);
      if (inline) {
        nextKeys.add(k);
        const prev = this.specs.get(k);
        if (!prev || JSON.stringify(prev) !== JSON.stringify(inline)) {
          this.specs.set(k, inline);
          changed = true;
        }
      } else if (row.model_url.trim().toLowerCase().endsWith('.json')) {
        nextKeys.add(k);
        const url = row.model_url.trim();
        void fetch(url)
          .then((r) => (r.ok ? r.text() : ''))
          .then((txt) => {
            const parsed = parseCustomOutfitSpec(txt);
            if (parsed) {
              const prev = this.specs.get(k);
              if (!prev || JSON.stringify(prev) !== JSON.stringify(parsed)) {
                this.specs.set(k, parsed);
                this.notify();
              }
            }
          })
          .catch(() => {
            // ignore broken external json URL
          });
      }
    }

    // Remove any specs whose items were deleted or disabled (`dang_mo = false`) in Admin
    for (const existingKey of Array.from(this.specs.keys())) {
      if (!nextKeys.has(existingKey)) {
        this.specs.delete(existingKey);
        changed = true;
      }
    }

    if (changed) this.notify();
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
