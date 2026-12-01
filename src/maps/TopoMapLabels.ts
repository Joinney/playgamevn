import * as THREE from 'three';

export interface TopoRoadLabel {
  name: string;
  type: string;
  utmX: number;
  utmY: number;
}

export interface TopoPoiLabel {
  name: string;
  kind: string;
  utmX: number;
  utmY: number;
}

interface ManagedLabelSprite {
  sprite: THREE.Sprite;
  worldX: number;
  worldZ: number;
  baseY: number;
  aspect: number;
  priority: 'major' | 'poi' | 'street';
}

function createBadgeTexture(
  text: string,
  bgColor: string,
  borderColor: string,
  textColor: string,
  iconPrefix = ''
): { texture: THREE.CanvasTexture; aspect: number } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const label = iconPrefix ? `${iconPrefix} ${text}` : text;

  const fontSize = 34;
  ctx.font = `700 ${fontSize}px "Segoe UI", "Inter", system-ui, sans-serif`;
  const textW = Math.ceil(ctx.measureText(label).width);

  const padX = 24;
  const padY = 14;
  const w = Math.max(96, textW + padX * 2);
  const h = fontSize + padY * 2;
  canvas.width = w;
  canvas.height = h;

  // Draw rounded pill sign
  const r = h * 0.44;
  ctx.beginPath();
  ctx.moveTo(r, 2);
  ctx.lineTo(w - r, 2);
  ctx.quadraticCurveTo(w - 2, 2, w - 2, r);
  ctx.lineTo(w - 2, h - r);
  ctx.quadraticCurveTo(w - 2, h - 2, w - r, h - 2);
  ctx.lineTo(r, h - 2);
  ctx.quadraticCurveTo(2, h - 2, 2, h - r);
  ctx.lineTo(2, r);
  ctx.quadraticCurveTo(2, 2, r, 2);
  ctx.closePath();

  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.font = `700 ${fontSize}px "Segoe UI", "Inter", system-ui, sans-serif`;
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return { texture, aspect: w / h };
}

function getPoiStyle(kind: string): { bg: string; border: string; icon: string; priority: 'major' | 'poi' } {
  switch (kind) {
    case 'water':
      return { bg: 'rgba(13, 110, 148, 0.92)', border: '#a8e6ff', icon: '🌊', priority: 'major' };
    case 'tourism':
      return { bg: 'rgba(176, 82, 24, 0.94)', border: '#ffe08a', icon: '★', priority: 'major' };
    case 'place':
      return { bg: 'rgba(36, 94, 58, 0.92)', border: '#c6f6d5', icon: '📍', priority: 'major' };
    case 'school':
      return { bg: 'rgba(92, 62, 148, 0.92)', border: '#e2d4ff', icon: '🏫', priority: 'poi' };
    case 'cafe':
    case 'restaurant':
      return { bg: 'rgba(140, 74, 38, 0.90)', border: '#ffd8b0', icon: '☕', priority: 'poi' };
    case 'shop':
    case 'pharmacy':
    case 'fuel':
    case 'post_office':
      return { bg: 'rgba(38, 86, 128, 0.90)', border: '#cfe8ff', icon: '🏪', priority: 'poi' };
    default:
      return { bg: 'rgba(42, 66, 92, 0.90)', border: '#dceeff', icon: '●', priority: 'poi' };
  }
}

/**
 * Manages crisp Vietnamese street signs and real-world landmark labels for Liên Sơn — Hồ Lắk.
 * Dynamically scales and fades labels based on camera distance so both street-level walking
 * and panoramic bird's-eye overview stay clean and legible.
 */
export class TopoMapLabels {
  public readonly group = new THREE.Group();
  private labels: ManagedLabelSprite[] = [];

  constructor() {
    this.group.name = 'TopoMapLabels';
  }

  public populate(
    roads: TopoRoadLabel[],
    pois: TopoPoiLabel[],
    utmToWorldX: (x: number) => number,
    utmToWorldZ: (y: number) => number
  ): void {
    // 1. Add prominent Hồ Lắk water label on the eastern lake bay
    const extraPois: TopoPoiLabel[] = [
      { name: 'Hồ Lắk (Đắk Lắk)', kind: 'water', utmX: 193350, utmY: 1373980 },
      ...pois
    ];

    // Normalize minor typos in OSM names (e.g. "Ầu Cơ" -> "Âu Cơ", "Juin" -> "Buôn Jun", "Lê" -> "Buôn Lê")
    const cleanRoadName = (raw: string) =>
      raw
        .replace(/^Đường Ầu Cơ$/i, 'Đường Âu Cơ')
        .replace(/^Trần Bình Trọng$/i, 'Đường Trần Bình Trọng');

    const cleanPoiName = (raw: string) => {
      if (raw === 'Juin') return 'Buôn Jun';
      if (raw === 'Lê') return 'Buôn Lê';
      if (raw === 'Liên Sơn') return 'Thị trấn Liên Sơn';
      if (raw === 'Khu Du Lịch Hồ Lăk') return 'Khu Du Lịch Hồ Lắk';
      if (raw === 'Trường THPT Lăk') return 'Trường THPT Lắk';
      if (raw.startsWith('QT Duy Hà')) return 'Nhà thuốc Duy Hà';
      return raw;
    };

    const seenRoadNames = new Set<string>();
    for (const r of roads) {
      const name = cleanRoadName(r.name);
      const isMajor =
        r.type === 'primary' ||
        r.type === 'secondary' ||
        r.type === 'trunk' ||
        name.includes('Quốc lộ') ||
        name.includes('Nguyễn Tất Thành') ||
        name.includes('Âu Cơ') ||
        name.includes('Nguyễn Huệ');

      // Keep at most 1-2 signs per street name so the map stays crisp
      const dedupKey = isMajor ? `${name}_${Math.round(r.utmX / 520)}` : name;
      if (seenRoadNames.has(dedupKey)) continue;
      seenRoadNames.add(dedupKey);

      const wx = utmToWorldX(r.utmX);
      const wz = utmToWorldZ(r.utmY);

      const { texture, aspect } = createBadgeTexture(
        name,
        isMajor ? 'rgba(14, 71, 161, 0.94)' : 'rgba(21, 92, 158, 0.88)',
        isMajor ? '#ffd54f' : '#ffffff',
        '#ffffff'
      );

      const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      const baseY = isMajor ? 14.5 : 10.5;
      sprite.position.set(wx, baseY, wz);
      sprite.renderOrder = isMajor ? 22 : 18;
      this.group.add(sprite);

      this.labels.push({
        sprite,
        worldX: wx,
        worldZ: wz,
        baseY,
        aspect,
        priority: isMajor ? 'major' : 'street'
      });
    }

    const seenPois = new Set<string>();
    for (const p of extraPois) {
      const name = cleanPoiName(p.name);
      if (seenPois.has(name)) continue;
      seenPois.add(name);

      const wx = utmToWorldX(p.utmX);
      const wz = utmToWorldZ(p.utmY);
      const style = getPoiStyle(p.kind);

      const { texture, aspect } = createBadgeTexture(
        name,
        style.bg,
        style.border,
        '#ffffff',
        style.icon
      );

      const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      const baseY = style.priority === 'major' ? 21.0 : 14.0;
      sprite.position.set(wx, baseY, wz);
      sprite.renderOrder = style.priority === 'major' ? 25 : 20;
      this.group.add(sprite);

      this.labels.push({
        sprite,
        worldX: wx,
        worldZ: wz,
        baseY,
        aspect,
        priority: style.priority
      });
    }
  }

  public update(cameraPos: THREE.Vector3): void {
    const camHeight = Math.max(12, cameraPos.y);

    for (let i = 0; i < this.labels.length; i++) {
      const item = this.labels[i];
      const dist = Math.hypot(
        cameraPos.x - item.worldX,
        cameraPos.y - item.baseY,
        cameraPos.z - item.worldZ
      );

      // Adaptive visibility:
      // - Major roads & major landmarks stay visible all the way to full 2.4km panoramic overview
      // - Local street names & shops fade cleanly when zoomed very far out to prevent overlap clutter
      let opacity = 1.0;
      if (item.priority === 'street') {
        if (camHeight > 460 || dist > 820) {
          opacity = 0;
        } else if (camHeight > 320 || dist > 620) {
          opacity = Math.min(
            THREE.MathUtils.clamp(1 - (camHeight - 320) / 140, 0, 1),
            THREE.MathUtils.clamp(1 - (dist - 620) / 200, 0, 1)
          );
        }
      } else if (item.priority === 'poi') {
        if (camHeight > 620 || dist > 1100) {
          opacity = 0;
        } else if (camHeight > 440 || dist > 820) {
          opacity = Math.min(
            THREE.MathUtils.clamp(1 - (camHeight - 440) / 180, 0, 1),
            THREE.MathUtils.clamp(1 - (dist - 820) / 280, 0, 1)
          );
        }
      }

      if (opacity <= 0.03) {
        item.sprite.visible = false;
        continue;
      }

      item.sprite.visible = true;
      item.sprite.material.opacity = opacity;

      // Keep constant readable screen size across both street-level and bird's-eye overview
      const sizeFactor = item.priority === 'major' ? 0.032 : 0.025;
      const worldH = THREE.MathUtils.clamp(dist * sizeFactor, 2.2, item.priority === 'major' ? 42 : 26);
      item.sprite.scale.set(worldH * item.aspect, worldH, 1);
      item.sprite.position.y = item.baseY + Math.min(45, camHeight * 0.06);
    }
  }
}
