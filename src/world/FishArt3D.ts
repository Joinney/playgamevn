import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SpeciesDef } from '../types';
import { UnderwaterShaderUniforms, applyUnderwaterCaustics } from './ProceduralArt';

export interface DetailedFishRig {
  root: THREE.Group;
  skinnedBody: THREE.SkinnedMesh;
  bones: [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone];
  tailFinMesh: THREE.Mesh;
}

type FishArchetype =
  | 'perch'
  | 'sunfish'
  | 'darter'
  | 'trout'
  | 'koi'
  | 'catfish'
  | 'veilfin'
  | 'sovereign'
  | 'tilapia'
  | 'snakehead'
  | 'knifefish'
  | 'eelcat'
  | 'gourami'
  | 'pomfret'
  | 'sheatfish'
  | 'spiny-eel';

function getArchetype(id: string): FishArchetype {
  switch (id) {
    case 'reed-perch':
      return 'perch';
    case 'sunbeam-bream':
      return 'sunfish';
    case 'ca-ro-phi':
    case 'ca-dieu-hong':
    case 'ca-ro-dong':
      return 'tilapia';
    case 'ca-tai-tuong':
    case 'ca-sac-ran':
      return 'gourami';
    case 'ca-chim-trang':
      return 'pomfret';
    case 'ca-nheo-song':
      return 'sheatfish';
    case 'ca-chach-lau':
      return 'spiny-eel';
    case 'ca-loc-dong':
      return 'snakehead';
    case 'ca-thac-lac':
      return 'knifefish';
    case 'ca-tre-vang':
    case 'ca-ngat-song':
      return 'eelcat';
    case 'pebble-darter':
    case 'stone-ledge-loach':
    case 'ca-bong-tuong':
      return 'darter';
    case 'spring-brook-trout':
    case 'plunge-copper-char':
      return 'trout';
    case 'amber-koi':
    case 'amber-lantern-koi':
    case 'willow-tench':
    case 'ca-chep-song':
    case 'ca-tram-den':
    case 'ca-tram-co':
    case 'ca-troi-viet':
    case 'ca-diec-dong':
    case 'ca-linh-non':
    case 'ca-me-hoa':
      return 'koi';
    case 'velvet-catfish':
    case 'ca-basa':
    case 'ca-hu-mekong':
    case 'ca-chot-soc':
    case 'ca-lang-duoi-do':
      return 'catfish';
    case 'spun-glass-veilfin':
      return 'veilfin';
    case 'sanctuary-sovereign':
      return 'sovereign';
    default:
      return 'trout';
  }
}

function hasBarbels(id: string): boolean {
  return (
    id === 'willow-tench' ||
    id === 'stone-ledge-loach' ||
    id === 'amber-koi' ||
    id === 'amber-lantern-koi' ||
    id === 'ca-chep-song' ||
    id === 'ca-troi-viet' ||
    id === 'velvet-catfish' ||
    id === 'ca-basa' ||
    id === 'ca-hu-mekong' ||
    id === 'ca-chot-soc' ||
    id === 'ca-nheo-song' ||
    id === 'ca-lang-duoi-do' ||
    id === 'ca-tre-vang' ||
    id === 'ca-ngat-song' ||
    id === 'sanctuary-sovereign'
  );
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function rgbCss(r: number, g: number, b: number, a = 1): string {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return a >= 0.999 ? `rgb(${cr},${cg},${cb})` : `rgba(${cr},${cg},${cb},${a.toFixed(3)})`;
}

const bodyTexCache = new Map<string, THREE.CanvasTexture>();
const finTexCache = new Map<string, THREE.CanvasTexture>();
const bodyGeoCache = new Map<string, THREE.BufferGeometry>();
const bodyMatCache = new Map<string, THREE.MeshStandardMaterial>();
const finMatCache = new Map<string, THREE.MeshStandardMaterial>();
const headDetailsGeoCache = new Map<string, THREE.BufferGeometry>();
const bodyFinsGeoCache = new Map<string, THREE.BufferGeometry>();
const tailFinGeoCache = new Map<string, THREE.BufferGeometry>();
const sharedEyeVertexColorMat = new THREE.MeshBasicMaterial({ vertexColors: true });

function paintVertexColor(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  nonIdx.deleteAttribute('uv');
  const count = nonIdx.attributes.position.count;
  const col = new THREE.Color(hex);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIdx;
}

/**
 * High-Resolution 256x256 Hand-Painted Iridescent Fish Body Texture:
 * UV mapping:
 *   u = 0.0 (snout +Z) -> 1.0 (tail peduncle -Z)
 *   v = 0.0 (ventral belly -Y) -> 1.0 (dorsal spine +Y)
 * Note: Canvas y = 0 corresponds to UV v = 1 (dorsal back), y = 256 corresponds to v = 0 (belly).
 */
export function getDetailedFishBodyTexture(sp: SpeciesDef): THREE.CanvasTexture {
  const cached = bodyTexCache.get(sp.id);
  if (cached) return cached;

  const W = 256;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const [br, bg, bb] = hexToRgb(sp.bodyColor);
  const [vr, vg, vb] = hexToRgb(sp.bellyColor);
  const arch = getArchetype(sp.id);

  // 1. Rich 4-stop anatomical dorsal-to-ventral counter-shading gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0.0, rgbCss(br * 0.68, bg * 0.68, bb * 0.72)); // Deep rich dorsal spine
  baseGrad.addColorStop(0.32, rgbCss(br, bg, bb)); // Vibrant upper flank
  baseGrad.addColorStop(
    0.66,
    rgbCss(br * 0.58 + vr * 0.42, bg * 0.58 + vg * 0.42, bb * 0.58 + vb * 0.42)
  ); // Iridescent lower flank transition
  baseGrad.addColorStop(1.0, rgbCss(vr, vg, vb)); // Pearlescent cream/silver belly
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Pearlescent mid-flank lateral sheen
  const sheenGrad = ctx.createLinearGradient(0, H * 0.25, 0, H * 0.78);
  sheenGrad.addColorStop(0, 'rgba(255,255,255,0)');
  sheenGrad.addColorStop(0.48, 'rgba(255,252,240,0.22)');
  sheenGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Species-specific authentic natural markings (painted under/integrated with scales!)
  if (sp.id === 'amber-koi' || sp.id === 'amber-lantern-koi') {
    // Authentic Kohaku / Yamabuki Koi bold vermilion-amber dorsal saddles over pearl-gold body!
    ctx.fillStyle = rgbCss(vr, vg, vb, 0.82);
    ctx.fillRect(0, 0, W, H);
    const patchCol = sp.id === 'amber-lantern-koi' ? 'rgba(238, 152, 34, 0.92)' : 'rgba(224, 96, 38, 0.92)';
    const patches: [number, number, number, number][] = [
      [56, 22, 36, 68],
      [118, 12, 46, 86],
      [186, 26, 32, 64],
      [85, 8, 26, 48]
    ];
    ctx.fillStyle = patchCol;
    patches.forEach(([px, py, rx, ry]) => {
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0.15, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (sp.stripeColor !== undefined) {
    // Tapered organic tiger-bars (Reed Perch, Stone Ledge Loach, Sanctuary Sovereign)
    const [sr, sg, sb] = hexToRgb(sp.stripeColor);
    const barCount = sp.id === 'reed-perch' ? 6 : 7;
    for (let b = 0; b < barCount; b++) {
      const bx = 68 + b * ((W - 92) / (barCount - 1));
      const barGrad = ctx.createLinearGradient(bx, 6, bx, H * 0.78);
      barGrad.addColorStop(0, rgbCss(sr, sg, sb, sp.id === 'sanctuary-sovereign' ? 0.55 : 0.78));
      barGrad.addColorStop(0.65, rgbCss(sr, sg, sb, 0.38));
      barGrad.addColorStop(1, rgbCss(sr, sg, sb, 0));
      ctx.fillStyle = barGrad;
      ctx.beginPath();
      ctx.moveTo(bx - 9, 0);
      ctx.quadraticCurveTo(bx + 4, H * 0.38, bx - 2, H * 0.78);
      ctx.quadraticCurveTo(bx + 10, H * 0.38, bx + 9, 0);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (sp.id === 'spring-brook-trout' || sp.id === 'plunge-copper-char') {
    // Classic salmonid dorsal vermiculations + haloed crimson/cream spots!
    ctx.strokeStyle = 'rgba(235, 248, 225, 0.28)';
    ctx.lineWidth = 2.4;
    for (let w = 0; w < 18; w++) {
      const wx = 58 + w * 10;
      ctx.beginPath();
      ctx.moveTo(wx, 8 + (w % 3) * 10);
      ctx.bezierCurveTo(wx + 6, 22, wx - 5, 38, wx + 4, 52);
      ctx.stroke();
    }
    for (let s = 0; s < 22; s++) {
      const sx = 66 + ((s * 29) % 168);
      const sy = 56 + ((s * 37) % 112);
      if (sp.id === 'spring-brook-trout') {
        // Sky-blue halo + crimson center!
        ctx.fillStyle = 'rgba(145, 218, 245, 0.55)';
        ctx.beginPath();
        ctx.arc(sx, sy, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(228, 78, 62, 0.9)';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 232, 192, 0.78)';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (sp.id === 'sunbeam-bream') {
    // Pumpkinseed sunfish turquoise/gold speckles + iconic dark opercular ear-flap with scarlet tip!
    for (let s = 0; s < 28; s++) {
      const sx = 64 + ((s * 23) % 168);
      const sy = 44 + ((s * 31) % 134);
      ctx.fillStyle = s % 2 === 0 ? 'rgba(92, 208, 214, 0.45)' : 'rgba(255, 216, 132, 0.55)';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Opercular ear-flap spot around u = 0.23
    ctx.fillStyle = 'rgba(24, 38, 56, 0.92)';
    ctx.beginPath();
    ctx.ellipse(58, 108, 9, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(232, 68, 52, 0.95)';
    ctx.beginPath();
    ctx.arc(64, 108, 4.8, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.fill();
  } else if (sp.id === 'pebble-darter') {
    // Stream darter dark gravel tessellations
    ctx.fillStyle = 'rgba(36, 68, 84, 0.48)';
    for (let s = 0; s < 14; s++) {
      const sx = 65 + s * 13;
      const sy = 78 + (s % 2) * 24;
      ctx.fillRect(sx, sy, 7, 12);
    }
  } else if (sp.id === 'spun-glass-veilfin') {
    // Bioluminescent starlight pearl constellations along lateral line
    for (let s = 0; s < 18; s++) {
      const sx = 62 + s * 10;
      const sy = 102 + Math.sin(s * 0.9) * 18;
      ctx.fillStyle = 'rgba(225, 252, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.6 + (s % 2) * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.id === 'ca-loc-dong') {
    // Authentic Striped Snakehead (`Cá Lóc Đồng`) dark python chevron blotches along flanks!
    ctx.fillStyle = 'rgba(22, 30, 18, 0.68)';
    for (let s = 0; s < 9; s++) {
      const sx = 62 + s * 20;
      ctx.beginPath();
      ctx.ellipse(sx, 78 + (s % 2) * 14, 9, 24, 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(sx + 9, 146 + (s % 2) * 10, 8, 18, -0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.id === 'ca-thac-lac') {
    // Authentic Clown Featherback (`Cá Thác Lác Cườm`) row of white-haloed black ocellus spots!
    for (let o = 0; o < 7; o++) {
      const ox = 98 + o * 21;
      const oy = 158 - o * 2.5;
      ctx.fillStyle = 'rgba(250, 253, 255, 0.90)';
      ctx.beginPath();
      ctx.arc(ox, oy, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(18, 26, 32, 0.95)';
      ctx.beginPath();
      ctx.arc(ox, oy, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.id === 'ca-ro-dong') {
    // Climbing Perch (`Cá Rô Đồng`) signature dark gill-cover spot + caudal peduncle spot!
    ctx.fillStyle = 'rgba(20, 28, 18, 0.88)';
    ctx.beginPath();
    ctx.arc(58, 112, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(236, 124, 9.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (sp.id === 'ca-dieu-hong') {
    // Red Tilapia (`Cá Diêu Hồng`) warm pearlescent rose-coral highlights & subtle ruby speckles
    for (let s = 0; s < 22; s++) {
      const sx = 64 + ((s * 29) % 172);
      const sy = 42 + ((s * 37) % 130);
      ctx.fillStyle = s % 2 === 0 ? 'rgba(255, 224, 210, 0.36)' : 'rgba(212, 52, 38, 0.34)';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.id === 'ca-me-hoa') {
    // Bighead Silver Carp (`Cá Mè Hoa`) dark mottled cloud-blossoms on upper silver flank
    ctx.fillStyle = 'rgba(46, 58, 68, 0.36)';
    for (let m = 0; m < 18; m++) {
      ctx.beginPath();
      ctx.ellipse(65 + ((m * 31) % 170), 30 + ((m * 23) % 88), 9, 6, m * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.id === 'ca-tai-tuong') {
    // Giant Gourami (`Cá Tai Tượng`) warm rosy-cream throat/jaw flush + dusky bronze-charcoal flank shading
    const jawGlow = ctx.createRadialGradient(36, H * 0.78, 6, 48, H * 0.76, 68);
    jawGlow.addColorStop(0, 'rgba(244, 194, 174, 0.85)');
    jawGlow.addColorStop(1, 'rgba(244, 194, 174, 0)');
    ctx.fillStyle = jawGlow;
    ctx.fillRect(0, H * 0.45, 120, H * 0.55);
  } else if (sp.id === 'ca-chim-trang') {
    // Red-Bellied Pacu / Pomfret (`Cá Chim Trắng Nước Ngọt`) gleaming silver flank + fiery crimson-orange chest & belly blaze!
    const blaze = ctx.createRadialGradient(88, H * 0.92, 10, 102, H * 0.84, 96);
    blaze.addColorStop(0.0, 'rgba(236, 52, 28, 0.95)');
    blaze.addColorStop(0.55, 'rgba(242, 96, 42, 0.72)');
    blaze.addColorStop(1.0, 'rgba(242, 96, 42, 0)');
    ctx.fillStyle = blaze;
    ctx.fillRect(18, H * 0.46, 190, H * 0.54);
  } else if (sp.id === 'ca-sac-ran') {
    // Snakeskin Gourami (`Cá Sặc Rằn`) turquoise-amber mosaic speckles + signature black caudal-peduncle ocellus!
    for (let s = 0; s < 26; s++) {
      const sx = 64 + ((s * 23) % 172);
      const sy = 38 + ((s * 31) % 146);
      ctx.fillStyle = s % 2 === 0 ? 'rgba(132, 214, 186, 0.34)' : 'rgba(228, 174, 88, 0.32)';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(18, 26, 20, 0.92)';
    ctx.beginPath();
    ctx.arc(236, 126, 9.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (sp.id === 'ca-troi-viet') {
    // Vietnamese Mrigal Carp (`Cá Trôi Việt`) signature dark blue-black crescent mark right behind gill cover!
    ctx.fillStyle = 'rgba(20, 34, 46, 0.88)';
    ctx.beginPath();
    ctx.ellipse(66, H * 0.48, 6.5, 22, 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (sp.id === 'ca-nheo-song') {
    // Vietnamese River Sheatfish (`Cá Nheo Sông`) cloud-marbled olive-slate & cream camouflage blotches!
    for (let m = 0; m < 22; m++) {
      const mx = 52 + ((m * 29) % 192);
      const my = 26 + ((m * 37) % 156);
      ctx.fillStyle = m % 3 === 0 ? 'rgba(228, 226, 204, 0.34)' : 'rgba(32, 40, 28, 0.52)';
      ctx.beginPath();
      ctx.ellipse(mx, my, 15, 9, m * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.id === 'ca-bong-tuong') {
    // Marble Sleeper Goby (`Cá Bống Tượng`) bold dark chocolate-brown & warm sandy-ochre saddle blocks!
    const blocks: [number, number, number, number][] = [
      [74, 58, 20, 42],
      [118, 64, 24, 48],
      [166, 68, 22, 44],
      [210, 82, 18, 36],
      [96, 142, 18, 24],
      [144, 146, 20, 26],
      [190, 140, 16, 22]
    ];
    ctx.fillStyle = 'rgba(48, 32, 16, 0.76)';
    blocks.forEach(([bx, by, rx, ry], idx) => {
      ctx.beginPath();
      ctx.ellipse(bx, by, rx, ry, (idx % 2 === 0 ? 1 : -1) * 0.18, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (sp.id === 'ca-chach-lau') {
    // Fire-Spotted Spiny Eel (`Cá Chạch Lấu`) glowing golden-ringed star spots & reticulated lace along dark olive-indigo back!
    for (let s = 0; s < 24; s++) {
      const sx = 58 + ((s * 19) % 188);
      const sy = 28 + ((s * 29) % 116);
      ctx.fillStyle = 'rgba(218, 156, 44, 0.55)';
      ctx.beginPath();
      ctx.arc(sx, sy, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 226, 118, 0.94)';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.id === 'ca-linh-non') {
    // Mekong Flood-Season Mud Carp (`Cá Linh Mùa Nước Nổi`) mirror-silver gleam + tiny dusky shoulder dot!
    const chrome = ctx.createLinearGradient(0, H * 0.18, 0, H * 0.86);
    chrome.addColorStop(0, 'rgba(92, 128, 148, 0.35)');
    chrome.addColorStop(0.45, 'rgba(255, 255, 255, 0.52)');
    chrome.addColorStop(1, 'rgba(245, 250, 255, 0.35)');
    ctx.fillStyle = chrome;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(34, 52, 64, 0.72)';
    ctx.beginPath();
    ctx.arc(66, H * 0.45, 5.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (sp.id === 'ca-chot-soc') {
    // Striped Mystus Catfish (`Cá Chốt Sọc`) 3 crisp horizontal dark-bronze & pearlescent-gold longitudinal bands!
    const bandYs = [H * 0.32, H * 0.50, H * 0.68];
    bandYs.forEach((by, bi) => {
      ctx.fillStyle = bi === 1 ? 'rgba(58, 46, 24, 0.82)' : 'rgba(72, 58, 32, 0.68)';
      ctx.fillRect(54, by - 7, W - 60, 14);
      ctx.fillStyle = 'rgba(255, 246, 214, 0.42)';
      ctx.fillRect(54, by + 7, W - 60, 6);
    });
  } else if (sp.id === 'ca-hu-mekong') {
    // Mekong Pangasius (`Cá Hú`) crisp contrast between deep indigo-violet dorsal sheen and snow-white belly!
    const huBack = ctx.createLinearGradient(0, 0, 0, H * 0.58);
    huBack.addColorStop(0, 'rgba(28, 38, 58, 0.78)');
    huBack.addColorStop(0.75, 'rgba(58, 76, 102, 0.45)');
    huBack.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = huBack;
    ctx.fillRect(0, 0, W, H * 0.6);
  }

  // 3. Overlapping Crescent Fish Scales across trunk (u > 0.22, skipped for scaleless catfish/sheatfish/spiny-eel/loach)
  if (
    arch !== 'catfish' &&
    arch !== 'eelcat' &&
    arch !== 'sheatfish' &&
    arch !== 'spiny-eel' &&
    sp.id !== 'stone-ledge-loach'
  ) {
    const isLargeScales =
      arch === 'koi' ||
      arch === 'sovereign' ||
      sp.id === 'ca-ro-dong' ||
      sp.id === 'ca-tai-tuong';
    const cols = isLargeScales ? 16 : 24;
    const rows = isLargeScales ? 10 : 15;
    const startX = 56;
    const cellW = (W - startX - 8) / cols;
    const cellH = H / rows;

    ctx.lineWidth = sp.id === 'ca-tram-co' || sp.id === 'ca-tai-tuong' ? 1.85 : isLargeScales ? 1.55 : 1.05;
    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows; row++) {
        const cx = startX + col * cellW + (row % 2) * (cellW * 0.5);
        const cy = row * cellH + cellH * 0.5;
        const vNorm = cy / H; // 0 dorsal -> 1 belly

        // Dark scale pocket shadow + iridescent rim glint (extra bold diamond rim for Grass Carp & Giant Gourami!)
        ctx.strokeStyle =
          sp.id === 'sanctuary-sovereign'
            ? `rgba(255, 244, 182, ${(0.45 - vNorm * 0.2).toFixed(2)})`
            : sp.id === 'ca-tram-co' || sp.id === 'ca-tai-tuong'
              ? `rgba(24, 34, 18, ${(0.38 - vNorm * 0.2).toFixed(2)})`
              : `rgba(18, 30, 34, ${(0.22 - vNorm * 0.12).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, cellH * 0.54, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();

        if (isLargeScales || (col + row) % 2 === 0) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${(0.18 - vNorm * 0.08).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(cx - 1.0, cy, cellH * 0.48, -Math.PI * 0.34, Math.PI * 0.34);
          ctx.stroke();
        }
      }
    }
  } else {
    // Smooth velvet mottling for Catfish & Loach
    ctx.fillStyle = 'rgba(22, 28, 40, 0.18)';
    for (let m = 0; m < 24; m++) {
      ctx.beginPath();
      ctx.ellipse(60 + ((m * 31) % 175), 24 + ((m * 43) % 150), 14, 7, m * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Anatomical Operculum Gill Cover Arc, Smooth Head Shading & Lateral Sensory Line
  ctx.strokeStyle = 'rgba(20, 28, 32, 0.52)';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(48, H * 0.22);
  ctx.quadraticCurveTo(64, H * 0.52, 46, H * 0.82);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(45, H * 0.23);
  ctx.quadraticCurveTo(61, H * 0.52, 43, H * 0.81);
  ctx.stroke();

  // Subtle curved lateral sensory line running from gill to tail peduncle
  ctx.strokeStyle = 'rgba(255, 252, 235, 0.26)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(58, H * 0.44);
  ctx.quadraticCurveTo(W * 0.55, H * 0.49, W - 8, H * 0.5);
  ctx.stroke();

  // Snout & mouth lip contour at u -> 0
  ctx.fillStyle = 'rgba(24, 30, 32, 0.35)';
  ctx.beginPath();
  ctx.ellipse(6, H * 0.54, 10, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  bodyTexCache.set(sp.id, tex);
  return tex;
}

/**
 * 256x256 Striated Translucent Rayed Fin Texture
 */
export function getDetailedFishFinTexture(sp: SpeciesDef): THREE.CanvasTexture {
  const cached = finTexCache.get(sp.id);
  if (cached) return cached;

  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const [fr, fg, fb] = hexToRgb(sp.finColor);
  const grad = ctx.createLinearGradient(0, 0, S, 0);
  grad.addColorStop(0.0, rgbCss(fr * 0.85, fg * 0.85, fb * 0.85, 0.96));
  grad.addColorStop(0.55, rgbCss(fr, fg, fb, 0.82));
  grad.addColorStop(1.0, rgbCss(fr * 1.12, fg * 1.12, fb * 1.12, 0.52));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Delicate radiating cartilaginous fin rays
  for (let r = 0; r < 26; r++) {
    const y = (r / 25) * S;
    ctx.strokeStyle = r % 2 === 0 ? 'rgba(255,255,255,0.34)' : 'rgba(25,30,35,0.24)';
    ctx.lineWidth = r % 2 === 0 ? 2.0 : 1.2;
    ctx.beginPath();
    ctx.moveTo(0, S * 0.5 + (y - S * 0.5) * 0.45);
    ctx.lineTo(S, y);
    ctx.stroke();
  }

  // Crisp white salmonid/char leading fin edge highlight
  if (
    sp.id === 'spring-brook-trout' ||
    sp.id === 'plunge-copper-char' ||
    sp.id === 'spun-glass-veilfin'
  ) {
    ctx.fillStyle = 'rgba(255, 253, 248, 0.85)';
    ctx.fillRect(0, 0, S, 14);
    ctx.fillRect(0, S - 14, S, 14);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  finTexCache.set(sp.id, tex);
  return tex;
}

/**
 * Seamless Parametric Fusiform 3D Fish Body Geometry with 4-Bone Hardware Skinning Weights!
 * Snout = +0.52 Z, Caudal Peduncle = -0.52 Z, Dorsal = +Y, Ventral = -Y.
 */
function getSculptedFishBodyGeometry(arch: FishArchetype): THREE.BufferGeometry {
  const cached = bodyGeoCache.get(arch);
  if (cached) return cached;

  const rings = 28;
  const radialSegs = 20;
  const length = 1.04; // z from +0.52 down to -0.52

  const depthMul =
    arch === 'pomfret'
      ? 1.48
      : arch === 'gourami'
        ? 1.38
        : arch === 'sunfish' || arch === 'tilapia'
          ? 1.34
          : arch === 'knifefish'
            ? 1.26
            : arch === 'perch'
              ? 1.12
              : arch === 'koi' || arch === 'sovereign'
                ? 1.08
                : arch === 'spiny-eel'
                  ? 0.54
                  : arch === 'darter' || arch === 'snakehead' || arch === 'eelcat' || arch === 'sheatfish'
                    ? 0.76
                    : arch === 'catfish'
                      ? 0.86
                      : 0.94;

  const widthMul =
    arch === 'catfish' || arch === 'eelcat' || arch === 'sheatfish'
      ? 1.28
      : arch === 'snakehead'
        ? 1.04
        : arch === 'koi' || arch === 'sovereign'
          ? 1.08
          : arch === 'knifefish'
            ? 0.58
            : arch === 'pomfret' || arch === 'spiny-eel'
              ? 0.66
              : arch === 'gourami'
                ? 0.72
                : arch === 'sunfish' || arch === 'tilapia'
                  ? 0.78
                  : 0.92;

  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  // Bone Z positions in fish root space:
  // Bone 0 (Head): z = +0.20 (child of root)
  // Bone 1 (Mid):  z =  0.00 (-0.20 from Bone 0)
  // Bone 2 (Rear): z = -0.24 (-0.24 from Bone 1)
  // Bone 3 (Tail): z = -0.48 (-0.24 from Bone 2)
  const computeSkin = (u: number): [number, number, number, number] => {
    // u = 0 at snout (+0.52), u = 1 at tail base (-0.52)
    const bonePos = Math.max(0, Math.min(3, (u - 0.22) * 3.85));
    const b0 = Math.min(2, Math.floor(bonePos));
    const b1 = b0 + 1;
    const f = bonePos - b0;
    const smoothF = f * f * (3 - 2 * f);
    const w = [0, 0, 0, 0];
    w[b0] = 1 - smoothF;
    w[b1] = smoothF;
    return [w[0], w[1], w[2], w[3]];
  };

  for (let i = 0; i <= rings; i++) {
    const u = i / rings; // 0 = snout (+Z), 1 = tail peduncle (-Z)
    const z = (0.5 - u) * length;

    // Anatomical dorsal & ventral silhouette curves
    let dorsalH: number;
    let ventralH: number;
    if (u < 0.28) {
      // Smooth rounded snout rising to cranial brow & shoulder (pointed rostrum for Spiny Eel, nuchal hump for Gourami!)
      const t = u / 0.28;
      const snoutSin = Math.max(0, Math.sin(t * Math.PI * 0.5));
      const snoutPow = arch === 'spiny-eel' ? 1.35 : 0.72;
      const snoutCurve = Math.pow(snoutSin, snoutPow);
      const gouramiBrow =
        arch === 'gourami' ? 1.0 + Math.exp(-Math.pow((u - 0.17) * 14.0, 2.0)) * 0.16 : 1.0;
      dorsalH = 0.23 * depthMul * snoutCurve * gouramiBrow;
      ventralH = 0.19 * depthMul * Math.pow(snoutSin, arch === 'spiny-eel' ? 1.25 : 0.82);
    } else {
      // Fusiform body tapering into muscular narrow caudal peduncle, then slight tail-base flare
      const t = (u - 0.28) / 0.72;
      const taper = Math.max(0, Math.cos(t * Math.PI * 0.46));
      const peduncleMin =
        (arch === 'spiny-eel' || arch === 'sheatfish' ? 0.036 : 0.055) +
        (t > 0.88 ? (t - 0.88) * 0.14 : 0);
      dorsalH = Math.max(peduncleMin, 0.23 * depthMul * Math.pow(taper, 1.05));
      ventralH = Math.max(peduncleMin * 0.92, 0.19 * depthMul * Math.pow(taper, 1.22));
    }

    // Subtle 3D operculum gill flare around u = 0.21
    const gillFlare = 1.0 + Math.exp(-Math.pow((u - 0.21) * 16.0, 2.0)) * 0.09;
    const rearRibbonPinch = arch === 'sheatfish' && u > 0.42 ? 1.0 - (u - 0.42) * 0.52 : 1.0;
    const halfWidth =
      Math.max(
        0.02,
        0.145 *
          widthMul *
          rearRibbonPinch *
          Math.sin(Math.pow(Math.max(0, u), 0.68) * Math.PI) *
          gillFlare
      ) + (u > 0.92 ? 0.012 : 0);

    const [w0, w1, w2, w3] = computeSkin(u);

    for (let j = 0; j <= radialSegs; j++) {
      const vFrac = j / radialSegs;
      // theta = 0 at top dorsal (+Y), PI at bottom ventral (-Y), 2*PI back to top dorsal
      const theta = vFrac * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const yRadius = cosT >= 0 ? dorsalH : ventralH;
      // Slight lateral compression near dorsal keel for hydrodynamic sharpness
      const keelPinch = cosT > 0.5 ? 1.0 - (cosT - 0.5) * 0.22 : 1.0;
      const x = sinT * halfWidth * keelPinch;
      let y = cosT * yRadius;

      // Subtle mouth cleft indentation right at the snout tip (u < 0.05)
      let zMod = z;
      if (u < 0.05 && Math.abs(cosT + 0.12) < 0.28) {
        zMod -= (1 - u / 0.05) * 0.018;
      }
      // Broaden catfish, sheatfish & snakehead head horizontally near snout; arch knifefish back!
      if (
        (arch === 'catfish' ||
          arch === 'eelcat' ||
          arch === 'sheatfish' ||
          arch === 'snakehead') &&
        u < 0.28
      ) {
        y *= 0.74;
      } else if (arch === 'knifefish' && u > 0.20) {
        // Arched humped dorsal back of Featherback (`Cá Thác Lác`)!
        y += Math.sin(((u - 0.20) / 0.80) * Math.PI) * 0.045;
      }

      positions.push(x, y, zMod);

      // Symmetric lateral UV v: 1.0 at dorsal spine (cosT = +1), 0.0 at ventral belly (cosT = -1)
      const uvV = cosT * 0.5 + 0.5;
      uvs.push(u, uvV);

      skinIndices.push(0, 1, 2, 3);
      skinWeights.push(w0, w1, w2, w3);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      // Counter-clockwise outward winding: (d - a) x (b - a) = (+X) x (-Z) = +Y outward normal!
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  bodyGeoCache.set(arch, geo);
  return geo;
}

function assignPlanarFinUVs(geo: THREE.BufferGeometry): void {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  const dx = Math.max(0.001, bb.max.x - bb.min.x);
  const dy = Math.max(0.001, bb.max.y - bb.min.y);
  const dz = Math.max(0.001, bb.max.z - bb.min.z);

  for (let i = 0; i < pos.count; i++) {
    const spanA = dx >= dz ? (pos.getX(i) - bb.min.x) / dx : (pos.getZ(i) - bb.min.z) / dz;
    const spanB = dy > 0.02 ? (pos.getY(i) - bb.min.y) / dy : (pos.getZ(i) - bb.min.z) / dz;
    uvs[i * 2] = spanA;
    uvs[i * 2 + 1] = spanB;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Builds a complete, anatomically detailed 4-Bone Skinned 3D Fish Rig for either
 * underwater swimming (`underwaterUniforms` provided) or close-up leaping/catch holding!
 */
export function createDetailedFishRig(
  sp: SpeciesDef,
  underwaterUniforms?: UnderwaterShaderUniforms
): DetailedFishRig {
  const root = new THREE.Group();
  const arch = getArchetype(sp.id);
  const isGlowing = sp.glowStrength > 0.22;
  const isLongVeil =
    arch === 'veilfin' ||
    arch === 'sovereign' ||
    sp.id === 'amber-lantern-koi' ||
    sp.id === 'amber-koi';

  const [sx, sy, sz] = sp.bodyScale;
  const matKey = `${sp.id}_${underwaterUniforms ? 'uw' : 'air'}`;

  let bodyMat = bodyMatCache.get(matKey);
  if (!bodyMat) {
    const isMirrorChrome = sp.id === 'ca-linh-non' || sp.id === 'ca-chim-trang' || sp.id === 'ca-troi-viet';
    bodyMat = new THREE.MeshStandardMaterial({
      map: getDetailedFishBodyTexture(sp),
      emissive: sp.bodyColor,
      emissiveIntensity: isGlowing ? 0.24 + sp.glowStrength * 0.42 : 0.03,
      roughness: isMirrorChrome ? 0.22 : 0.34,
      metalness: isMirrorChrome ? 0.32 : 0.14
    });
    if (underwaterUniforms && !isGlowing) {
      applyUnderwaterCaustics(bodyMat, underwaterUniforms);
    }
    bodyMatCache.set(matKey, bodyMat);
  }

  let finMat = finMatCache.get(sp.id);
  if (!finMat) {
    finMat = new THREE.MeshStandardMaterial({
      map: getDetailedFishFinTexture(sp),
      emissive: sp.finColor,
      emissiveIntensity: isGlowing ? 0.22 + sp.glowStrength * 0.38 : 0.04,
      roughness: 0.42,
      transparent: true,
      opacity: isLongVeil ? 0.86 : 0.82,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    finMatCache.set(sp.id, finMat);
  }

  // 1. 4-Bone Spine Skeleton (Head -> Mid -> Rear -> Tail)
  const headBone = new THREE.Bone();
  headBone.position.set(0, 0, 0.2 * sx);

  const midBone = new THREE.Bone();
  midBone.position.set(0, 0, -0.2 * sx);
  headBone.add(midBone);

  const rearBone = new THREE.Bone();
  rearBone.position.set(0, 0, -0.24 * sx);
  midBone.add(rearBone);

  const tailBone = new THREE.Bone();
  tailBone.position.set(0, 0, -0.24 * sx);
  rearBone.add(tailBone);

  const speciesBodyKey = `${sp.id}_bodyGeo`;
  let speciesBodyGeo = bodyGeoCache.get(speciesBodyKey);
  if (!speciesBodyGeo) {
    speciesBodyGeo = getSculptedFishBodyGeometry(arch).clone();
    speciesBodyGeo.scale(sz, sy, sx);
    bodyGeoCache.set(speciesBodyKey, speciesBodyGeo);
  }

  const skinnedBody = new THREE.SkinnedMesh(speciesBodyGeo, bodyMat);
  skinnedBody.frustumCulled = false;
  skinnedBody.castShadow = !underwaterUniforms;
  skinnedBody.receiveShadow = false;
  skinnedBody.add(headBone);
  root.add(skinnedBody);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([headBone, midBone, rearBone, tailBone]);
  skinnedBody.bind(skeleton);

  // 2. Merged Single-Draw-Call Head Details (2 Layered Glossy Eyes + Barbels!)
  let headGeo = headDetailsGeoCache.get(sp.id);
  if (!headGeo) {
    const parts: THREE.BufferGeometry[] = [];
    const irisHex = arch === 'veilfin' ? 0xbef6ff : 0xf4cf72;
    const eyeY =
      (arch === 'catfish' || arch === 'sheatfish'
        ? 0.055
        : arch === 'spiny-eel'
          ? 0.042
          : 0.068) * sy;
    const eyeZ = (arch === 'spiny-eel' ? 0.195 : 0.165) * sx;
    const eyeX =
      (arch === 'catfish' || arch === 'sheatfish'
        ? 0.125
        : arch === 'spiny-eel'
          ? 0.062
          : arch === 'sunfish' || arch === 'pomfret' || arch === 'gourami'
            ? 0.078
            : 0.098) * sz;

    [-1, 1].forEach((side) => {
      const m = new THREE.Matrix4()
        .makeRotationY(side * 0.28)
        .setPosition(side * eyeX, eyeY, eyeZ);

      const irisG = paintVertexColor(new THREE.SphereGeometry(0.038, 8, 8), irisHex);
      irisG.scale(0.55, 1, 1);
      irisG.applyMatrix4(m);
      parts.push(irisG);

      const pupG = paintVertexColor(new THREE.SphereGeometry(0.025, 7, 7), 0x101619);
      pupG.scale(0.6, 1, 1);
      pupG.translate(side * 0.011, 0, 0.004);
      pupG.applyMatrix4(m);
      parts.push(pupG);

      const glG = paintVertexColor(new THREE.SphereGeometry(0.01, 5, 5), 0xffffff);
      glG.translate(side * 0.018, 0.012, 0.012);
      glG.applyMatrix4(m);
      parts.push(glG);
    });

    if (hasBarbels(sp.id)) {
      const isLongWhiskers =
        sp.id === 'velvet-catfish' ||
        sp.id === 'ca-lang-duoi-do' ||
        sp.id === 'ca-nheo-song' ||
        sp.id === 'ca-chot-soc' ||
        sp.id === 'ca-tre-vang' ||
        sp.id === 'ca-ngat-song' ||
        sp.id === 'sanctuary-sovereign';
      const isMultiWhiskers =
        sp.id === 'ca-tre-vang' ||
        sp.id === 'ca-ngat-song' ||
        sp.id === 'ca-nheo-song' ||
        sp.id === 'ca-chot-soc' ||
        sp.id === 'ca-lang-duoi-do';
      const bLen =
        (sp.id === 'ca-lang-duoi-do' || sp.id === 'ca-nheo-song'
          ? 0.34
          : isLongWhiskers
            ? 0.26
            : 0.13) * sx;
      [-1, 1].forEach((side) => {
        const pairs = isMultiWhiskers ? [0, 1, 2] : isLongWhiskers ? [0, 1] : [0];
        pairs.forEach((pIdx) => {
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(side * 0.055 * sz, (0.01 - pIdx * 0.022) * sy, 0.28 * sx),
            new THREE.Vector3(
              side * (0.14 + pIdx * 0.04) * sz,
              (-0.03 - pIdx * 0.035) * sy,
              (0.24 - bLen * 0.3) * sx
            ),
            new THREE.Vector3(
              side * (0.18 + pIdx * 0.055) * sz,
              (-0.09 - pIdx * 0.045) * sy,
              (0.28 - bLen) * sx
            )
          );
          const tubeG = paintVertexColor(
            new THREE.TubeGeometry(curve, 6, isLongWhiskers ? 0.010 : 0.008, 5, false),
            sp.finColor
          );
          parts.push(tubeG);
        });
      });
    }
    headGeo = mergeGeometries(parts, false);
    headDetailsGeoCache.set(sp.id, headGeo);
  }
  headBone.add(new THREE.Mesh(headGeo, sharedEyeVertexColorMat));

  // 3. Merged Single-Draw-Call Body Fins (Pectorals + Dorsal Sail + Secondary/Adipose + Pelvics + Anal!)
  let bodyFinsGeo = bodyFinsGeoCache.get(sp.id);
  if (!bodyFinsGeo) {
    const finParts: THREE.BufferGeometry[] = [];
    const toNonIdx = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

    // Swept Pectorals (positioned relative to midBone, which is -0.20*sx behind headBone -> z = +0.22*sx!)
    const pecMul = isLongVeil ? 1.02 : arch === 'catfish' ? 0.88 : 0.76;
    const pecShape = new THREE.Shape();
    pecShape.moveTo(0, 0);
    pecShape.bezierCurveTo(
      0.09 * sx * pecMul,
      0.02 * sx,
      0.17 * sx * pecMul,
      -0.04 * sx * pecMul,
      0.16 * sx * pecMul,
      -0.13 * sx * pecMul
    );
    pecShape.quadraticCurveTo(0.07 * sx * pecMul, -0.14 * sx * pecMul, 0, -0.06 * sx);
    pecShape.closePath();
    const pecBase = new THREE.ShapeGeometry(pecShape, 6);
    pecBase.rotateX(-Math.PI / 2);
    assignPlanarFinUVs(pecBase);

    [-1, 1].forEach((side) => {
      const pg = toNonIdx(pecBase.clone());
      if (side < 0) pg.scale(-1, 1, 1);
      pg.rotateZ(-side * 0.28);
      pg.rotateY(-side * 0.26);
      pg.translate(side * 0.088 * sz, -0.045 * sy, 0.22 * sx);
      finParts.push(pg);
    });

    // Primary Dorsal Sail / Ribbon / Feather Fin
    const isLongRibbonDorsal =
      arch === 'snakehead' ||
      arch === 'eelcat' ||
      arch === 'tilapia' ||
      arch === 'gourami' ||
      arch === 'spiny-eel';
    const isTinyFeatherDorsal = arch === 'knifefish' || arch === 'sheatfish';
    const dHeight = (
      isTinyFeatherDorsal
        ? 0.12
        : isLongVeil
          ? 0.28
          : arch === 'pomfret'
            ? 0.25
            : arch === 'sunfish' || arch === 'tilapia' || arch === 'gourami' || arch === 'perch'
              ? 0.22
              : arch === 'spiny-eel'
                ? 0.08
                : isLongRibbonDorsal
                  ? 0.14
                  : 0.18
    ) * sy;
    const dLen = (
      isTinyFeatherDorsal
        ? 0.11
        : arch === 'spiny-eel'
          ? 0.44
          : isLongRibbonDorsal
            ? 0.56
            : arch === 'koi' || arch === 'sovereign'
              ? 0.42
              : 0.3
    ) * sx;
    const dorsalShape = new THREE.Shape();
    dorsalShape.moveTo(0, (isTinyFeatherDorsal ? 0.02 : 0.14) * sx);
    dorsalShape.bezierCurveTo(
      dHeight * 0.85,
      0.08 * sx,
      dHeight * 1.12,
      -dLen * 0.45,
      dHeight * 0.78,
      -dLen
    );
    dorsalShape.quadraticCurveTo(dHeight * 0.25, -dLen * 0.88, 0, -dLen * 0.82);
    dorsalShape.closePath();
    const dorsalG = toNonIdx(new THREE.ShapeGeometry(dorsalShape, 6));
    dorsalG.rotateZ(Math.PI / 2);
    dorsalG.rotateY(Math.PI / 2);
    assignPlanarFinUVs(dorsalG);
    const topY = (
      arch === 'pomfret'
        ? 0.27
        : arch === 'gourami'
          ? 0.25
          : arch === 'sunfish' || arch === 'tilapia'
            ? 0.24
            : arch === 'knifefish'
              ? 0.25
              : arch === 'perch'
                ? 0.21
                : arch === 'spiny-eel'
                  ? 0.10
                  : arch === 'snakehead' || arch === 'eelcat' || arch === 'sheatfish'
                    ? 0.15
                    : 0.18
    ) * sy;
    dorsalG.translate(
      0,
      topY,
      (arch === 'sheatfish'
        ? 0.12
        : arch === 'knifefish'
          ? -0.04
          : arch === 'spiny-eel'
            ? -0.08
            : 0.08) * sx
    );
    finParts.push(dorsalG);

    // Secondary dorsal / adipose fin
    if (arch === 'perch' || arch === 'darter' || arch === 'trout' || arch === 'catfish') {
      const isAdipose = arch === 'trout' || arch === 'catfish';
      const secH = (isAdipose ? 0.065 : 0.14) * sy;
      const secL = (isAdipose ? 0.09 : 0.18) * sx;
      const secShape = new THREE.Shape();
      secShape.moveTo(0, 0);
      secShape.quadraticCurveTo(secH, -secL * 0.35, secH * 0.65, -secL);
      secShape.lineTo(0, -secL * 0.85);
      secShape.closePath();
      const secG = toNonIdx(new THREE.ShapeGeometry(secShape, 5));
      secG.rotateZ(Math.PI / 2);
      secG.rotateY(Math.PI / 2);
      assignPlanarFinUVs(secG);
      secG.translate(0, topY * 0.62, -0.26 * sx);
      finParts.push(secG);
    }

    // Paired Pelvic & Anal Fins (plus signature Gourami 3D sweeping feeler threads!)
    const pelShape = new THREE.Shape();
    const pelH = (isLongVeil ? 0.18 : 0.11) * sy;
    pelShape.moveTo(0, 0);
    pelShape.quadraticCurveTo(-pelH, -0.05 * sx, -pelH * 0.85, -0.15 * sx);
    pelShape.lineTo(0, -0.1 * sx);
    pelShape.closePath();
    const pelBase = toNonIdx(new THREE.ShapeGeometry(pelShape, 4));
    pelBase.rotateZ(Math.PI / 2);
    pelBase.rotateY(Math.PI / 2);
    assignPlanarFinUVs(pelBase);

    if (arch === 'gourami') {
      // Iconic long sweeping pelvic feeler filaments of `Cá Tai Tượng` & `Cá Sặc Rằn`!
      [-1, 1].forEach((side) => {
        const feelerCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(side * 0.03 * sz, -topY * 0.82, 0.14 * sx),
          new THREE.Vector3(side * 0.09 * sz, -topY * 1.48, -0.06 * sx),
          new THREE.Vector3(side * 0.06 * sz, -topY * 1.72, -0.36 * sx)
        );
        const feelerG = toNonIdx(new THREE.TubeGeometry(feelerCurve, 8, 0.0065, 5, false));
        finParts.push(feelerG);
      });
    } else if (arch !== 'knifefish' && arch !== 'spiny-eel') {
      [-1, 1].forEach((side) => {
        const pg = pelBase.clone();
        pg.rotateZ(side * 0.32);
        pg.translate(side * 0.032 * sz, -topY * 0.78, 0.02 * sx);
        finParts.push(pg);
      });
    }

    if (
      arch === 'knifefish' ||
      arch === 'sheatfish' ||
      arch === 'spiny-eel' ||
      arch === 'gourami' ||
      arch === 'pomfret' ||
      arch === 'snakehead' ||
      arch === 'eelcat'
    ) {
      const ribShape = new THREE.Shape();
      const ribH = (
        arch === 'pomfret' || arch === 'gourami'
          ? 0.19
          : arch === 'knifefish' || arch === 'sheatfish'
            ? 0.15
            : arch === 'spiny-eel'
              ? 0.075
              : 0.11
      ) * sy;
      const ribL = (
        arch === 'knifefish' || arch === 'sheatfish'
          ? 0.54
          : arch === 'gourami' || arch === 'snakehead' || arch === 'eelcat'
            ? 0.42
            : 0.36
      ) * sx;
      ribShape.moveTo(0, 0.04 * sx);
      ribShape.bezierCurveTo(-ribH, -ribL * 0.25, -ribH * 0.95, -ribL * 0.75, -ribH * 0.4, -ribL);
      ribShape.lineTo(0, -ribL * 0.92);
      ribShape.closePath();
      const ribG = toNonIdx(new THREE.ShapeGeometry(ribShape, 6));
      ribG.rotateZ(Math.PI / 2);
      ribG.rotateY(Math.PI / 2);
      assignPlanarFinUVs(ribG);
      ribG.translate(
        0,
        -topY * 0.62,
        (arch === 'knifefish' || arch === 'sheatfish' ? 0.03 : -0.08) * sx
      );
      finParts.push(ribG);
    } else {
      const analG = pelBase.clone();
      analG.translate(0, -topY * 0.58, -0.27 * sx);
      finParts.push(analG);
    }

    bodyFinsGeo = mergeGeometries(finParts, false);
    bodyFinsGeo.computeVertexNormals();
    bodyFinsGeoCache.set(sp.id, bodyFinsGeo);
  }
  midBone.add(new THREE.Mesh(bodyFinsGeo, finMat));

  // 4. Merged Single-Draw-Call 3D Forked / Veil Caudal Tail Fin on tailBone
  let tailMergedGeo = tailFinGeoCache.get(sp.id);
  if (!tailMergedGeo) {
    const toNonIdx = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
    const isRoundedPaddleTail =
      arch === 'snakehead' ||
      arch === 'eelcat' ||
      arch === 'tilapia' ||
      arch === 'gourami' ||
      arch === 'sheatfish' ||
      sp.id === 'ca-bong-tuong';
    const isSmallKnifeTail = arch === 'knifefish' || arch === 'spiny-eel';
    const tailLen = (
      isSmallKnifeTail
        ? 0.18
        : isLongVeil
          ? 0.56
          : arch === 'trout' || arch === 'koi' || arch === 'catfish'
            ? 0.38
            : 0.32
    ) * sx;
    const tailSpan = (isSmallKnifeTail ? 0.11 : isLongVeil ? 0.34 : 0.24) * sy;
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    if (isRoundedPaddleTail || isSmallKnifeTail) {
      // Authentic rounded fan paddle tail (`Cá Lóc, Cá Trê, Cá Rô Phi, Cá Diêu Hồng`)!
      tailShape.bezierCurveTo(
        tailSpan * 0.85,
        -tailLen * 0.22,
        tailSpan * 1.05,
        -tailLen * 0.78,
        0,
        -tailLen
      );
      tailShape.bezierCurveTo(
        -tailSpan * 1.05,
        -tailLen * 0.78,
        -tailSpan * 0.85,
        -tailLen * 0.22,
        0,
        0
      );
    } else {
      tailShape.bezierCurveTo(
        tailSpan * 0.55,
        -tailLen * 0.25,
        tailSpan * 1.08,
        -tailLen * 0.68,
        tailSpan,
        -tailLen
      );
      const notchDepth = isLongVeil ? 0.52 : arch === 'darter' ? 0.82 : 0.60;
      tailShape.quadraticCurveTo(0, -tailLen * notchDepth, -tailSpan, -tailLen);
      tailShape.bezierCurveTo(
        -tailSpan * 1.08,
        -tailLen * 0.68,
        -tailSpan * 0.55,
        -tailLen * 0.25,
        0,
        0
      );
    }
    tailShape.closePath();

    const tailBase = new THREE.ShapeGeometry(tailShape, 8);
    const tailVert = toNonIdx(tailBase.clone());
    tailVert.rotateZ(Math.PI / 2);
    tailVert.rotateY(Math.PI / 2);
    assignPlanarFinUVs(tailVert);

    const tailHoriz = toNonIdx(tailBase.clone());
    tailHoriz.rotateX(-Math.PI / 2);
    assignPlanarFinUVs(tailHoriz);

    const splayL = tailHoriz.clone();
    splayL.scale(0.72, 1, 1);
    splayL.rotateZ(-0.28);

    const splayR = tailHoriz.clone();
    splayR.scale(0.72, 1, 1);
    splayR.rotateZ(0.28);

    tailMergedGeo = mergeGeometries([tailVert, splayL, splayR], false);
    tailMergedGeo.computeVertexNormals();
    tailFinGeoCache.set(sp.id, tailMergedGeo);
  }

  const tailFinMesh = new THREE.Mesh(tailMergedGeo, finMat);
  tailFinMesh.position.set(0, 0, -0.03 * sx);
  tailBone.add(tailFinMesh);

  return {
    root,
    skinnedBody,
    bones: [headBone, midBone, rearBone, tailBone],
    tailFinMesh
  };
}

/**
 * Animates the 4-bone skinned fish rig smoothly at runtime with natural traveling S-wave!
 */
export function animateDetailedFishRig(
  rig: DetailedFishRig,
  swimPhase: number,
  amp: number
): void {
  const [b0, b1, b2, b3] = rig.bones;
  b0.rotation.y = Math.sin(swimPhase) * amp * 0.18;
  b1.rotation.y = Math.sin(swimPhase - 0.85) * amp * 0.48;
  b2.rotation.y = Math.sin(swimPhase - 1.75) * amp * 0.72;
  b3.rotation.y = Math.sin(swimPhase - 2.55) * amp * 0.95;
  rig.tailFinMesh.rotation.y = Math.sin(swimPhase - 3.1) * amp * 0.55;
}
