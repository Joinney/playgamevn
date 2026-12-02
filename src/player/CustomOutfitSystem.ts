import * as THREE from 'three';

export type CustomOutfitCategory = 'top' | 'bottom' | 'shoes' | 'bag' | 'hat' | 'hair' | 'eye';

export type CustomOutfitPattern =
  | 'solid'
  | 'gradient'
  | 'stripes'
  | 'plaid'
  | 'camo'
  | 'polka'
  | 'colorblock';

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
}

export const CUSTOM_PATTERN_OPTIONS: { id: CustomOutfitPattern; label: string }[] = [
  { id: 'solid', label: 'Màu trơn' },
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

export function parseCustomOutfitSpec(raw: string | null | undefined): CustomOutfitSpec | null {
  if (!raw) return null;
  const s = raw.trim();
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
      logoUrl: parsed.logoUrl ?? null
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

const materialCache = new Map<string, THREE.MeshToonMaterial>();

/**
 * Generates and caches a crisp 512x512 cel-shaded MeshToonMaterial from a CustomOutfitSpec JSON.
 * Works cleanly across every UV island of our Draco SkinnedMeshes!
 */
export function getCustomOutfitMaterial(spec: CustomOutfitSpec): THREE.MeshToonMaterial {
  const key = JSON.stringify({
    p: spec.primaryColor,
    s: spec.secondaryColor,
    a: spec.accentColor,
    pt: spec.pattern,
    sc: spec.patternScale ?? 4
  });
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

  if (spec.pattern === 'gradient') {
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

  materialCache.set(key, mat);
  return mat;
}

/**
 * Global registry of JSON-defined custom outfits loaded from Supabase `v_wardrobe_catalog`.
 * Allows the 3D character renderer to automatically recognize and wear any custom outfit JSON!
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
