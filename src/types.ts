export type TimeOfDay = 'midday' | 'golden' | 'starlight' | 'dawn';
export type WeatherMode = 'clear' | 'rain';
export type GameMode = 'play' | 'replay';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic';
export type CoveZone =
  | 'Shallows & Reeds'
  | 'Waterfall & Stones'
  | 'Deep Channel'
  | 'Sanctuary Depths';

export type LureId = 'cork-bobber' | 'willow-spinner' | 'lantern-fly';
export type SkiffColorwayId = 'classic-cedar' | 'sage-pine' | 'midnight-indigo' | 'outboard-motorboat';

export interface SpeciesDef {
  id: string;
  name: string;
  rarity: Rarity;
  zone: CoveZone;
  times: TimeOfDay[];
  prefersRain?: boolean;
  requiresLure?: LureId;
  minCm: number;
  maxCm: number;
  quote: string;
  clue: string;
  scheduleLabel: string;
  // 3D visual profile
  bodyColor: number;
  bellyColor: number;
  finColor: number;
  stripeColor?: number;
  glowStrength: number;
  bodyScale: [number, number, number]; // length, height, width multipliers
  fightStrength: number; // 0.6 .. 1.8
  svgIllustration: string;
}

export interface LureDef {
  id: LureId;
  name: string;
  description: string;
  unlockCatches: number;
  swatchColor: string;
  swatchBorder: string;
  biteSpeedMultiplier: number;
  rareWeightBonus: number;
}

export interface SkiffColorwayDef {
  id: SkiffColorwayId;
  name: string;
  description: string;
  unlockSpecies: number;
  swatchTop: string;
  swatchMid: string;
  swatchBot: string;
  hullColor: number;
  trimColor: number;
  interiorColor: number;
  ribbonColor: number;
  oarTipColor: number;
}

export interface SpeciesRecord {
  count: number;
  bestCm: number;
}

export interface WardrobeItemDef {
  id: string;
  name: string;
  description?: string;
}

export interface WardrobeSelection {
  hairIndex: number;
  topIndex: number;
  bottomIndex: number;
  shoesIndex: number;
  hatIndex?: number;
  bagIndex?: number;
  eyeIndex?: number;
  headAccessoryIndex?: number;
  faceAccessoryIndex?: number;
}

/**
 * Default outfit for new / unauthenticated guest players:
 * - Black backward snapback cap (`hatIndex: 2`)
 * - Trimmed black boy hair (`hairIndex: 6`) & classic dark eyes (`eyeIndex: 0`)
 * - White long-sleeve crewneck shirt (`topIndex: 5`) + red crossbody sling bag (`bagIndex: 0`)
 * - Olive green cargo shorts (`bottomIndex: 5`)
 * - Black low-top shoes with white crew socks (`shoesIndex: 4`)
 */
export const DEFAULT_GUEST_WARDROBE: Readonly<Required<WardrobeSelection>> = {
  hairIndex: 6,
  topIndex: 5,
  bottomIndex: 5,
  shoesIndex: 4,
  hatIndex: 2,
  bagIndex: 0,
  eyeIndex: 0,
  headAccessoryIndex: 0,
  faceAccessoryIndex: 0
};

export const HEAD_ACCESSORY_CATALOG: WardrobeItemDef[] = [
  { id: 'no-head-accessory', name: 'Không Đeo Phụ Kiện Đầu' },
  { id: 'white-headphones', name: 'Tai Nghe Chụp Tai Trắng' }
];

export const FACE_ACCESSORY_CATALOG: WardrobeItemDef[] = [
  { id: 'no-face-accessory', name: 'Không Đeo Phụ Kiện Mặt' },
  { id: 'white-mask', name: 'Khẩu Trang Trắng' }
];

export const HAT_CATALOG: WardrobeItemDef[] = [
  { id: 'backward-red-cap', name: 'Mũ Lưỡi Trai Đỏ Ngược' },
  { id: 'no-hat', name: 'Không Đội Mũ' },
  { id: 'backward-black-cap', name: 'Mũ Lưỡi Trai Đen Ngược' },
  { id: 'backward-navy-cap', name: 'Mũ Lưỡi Trai Xanh Navy' },
  { id: 'angler-bucket-hat', name: 'Nón Tai Bèo Câu Cá' }
];

export const BAG_CATALOG: WardrobeItemDef[] = [
  { id: 'classic-vdt-bag', name: 'Túi Đeo Chéo VDT Đỏ' },
  { id: 'no-bag', name: 'Không Đeo Túi' },
  { id: 'draco-bag-2', name: 'Túi Đeo Chéo Đen' },
  { id: 'draco-bag-3', name: 'Balo Thể Thao Đỏ' },
  { id: 'draco-bag-4', name: 'Túi Đeo Chéo Xám' },
  { id: 'draco-bag-5', name: 'Balo Trắng Dây Rút' },
  { id: 'draco-bag-6', name: 'Túi Vải Xanh Than' },
  { id: 'forest-backpack', name: 'Balo Dã Ngoại Xanh Rêu' },
  { id: 'black-gold-pack', name: 'Balo Câu Cá Đen Vàng' },
  { id: 'ocean-backpack', name: 'Balo Thám Hiểm Xanh Biển' }
];

export const EYE_CATALOG: WardrobeItemDef[] = [
  { id: 'espresso-brown', name: 'Nâu Đen Tự Nhiên' },
  { id: 'ocean-blue', name: 'Xanh Đại Dương' },
  { id: 'emerald-green', name: 'Xanh Ngọc Lục Bảo' },
  { id: 'golden-amber', name: 'Hổ Phách Vàng' },
  { id: 'sunset-violet', name: 'Tím Hoàng Hôn' },
  { id: 'anime-ruby', name: 'Đỏ Ruby Anime' }
];

export const HAIR_CATALOG: WardrobeItemDef[] = [
  { id: 'twin-buns', name: 'Twin Space Buns' },
  { id: 'short-pixie', name: 'Tousled Short Pixie' },
  { id: 'baseball-cap', name: 'Street Snapback Cap' },
  { id: 'winter-beanie', name: 'Knit Beanie' },
  { id: 'rounded-bob', name: 'Chic Jawline Bob' },
  { id: 'dj-headphones', name: 'White Studio Headphones (Tai Nghe Trắng)' },
  { id: 'backward-red-cap', name: 'Tóc Đen & Mũ Lưỡi Trai Đỏ Đội Ngược' },
  { id: 'long-wavy-chestnut', name: 'Tóc Dài Uốn Sóng Nâu' },
  { id: 'high-wavy-ponytail', name: 'Tóc Đuôi Ngựa Cao Sóng Nâu' }
];

export const TOP_CATALOG: WardrobeItemDef[] = [
  { id: 'diagonal-skate-tee', name: 'Cyan Diagonal Tee & Yellow Bag' },
  { id: 'track-jacket-cream', name: 'Cream Track Jacket' },
  { id: 'oversized-hoodie', name: 'Charcoal Street Hoodie' },
  { id: 'sage-camp-shirt', name: 'Sage Adventure Shirt' },
  { id: 'sunset-striped-tee', name: 'Sunset Striped Tee & Pouch' },
  { id: 'brick-windbreaker', name: 'Brick Windbreaker' }
];

export const BOTTOM_CATALOG: WardrobeItemDef[] = [
  { id: 'cargo-shorts-olive', name: 'Olive Pleated Cargo Shorts' },
  { id: 'baggy-jeans-indigo', name: 'Indigo Baggy Denim' },
  { id: 'charcoal-joggers', name: 'Sporty Charcoal Joggers' },
  { id: 'brick-shorts', name: 'Brick Red Wide Shorts' },
  { id: 'sandy-chinos', name: 'Sandy Beige Cuffed Chinos' },
  { id: 'slate-culottes', name: 'Slate Blue Culotte Skirt' }
];

export const SHOES_CATALOG: WardrobeItemDef[] = [
  { id: 'chunky-skate-teal', name: 'Chunky Skate Sneakers (Teal Sole)' },
  { id: 'retro-red-hightops', name: 'Retro Red High-Tops' },
  { id: 'stealth-black-lows', name: 'Stealth Black Low-Tops' },
  { id: 'street-yellow-trainers', name: 'Yellow Street High-Tops' },
  { id: 'tan-hiking-boots', name: 'Trail Outdoor Boots' },
  { id: 'mint-clean-runners', name: 'Clean Mint White Runners' }
];

export interface SaveState {
  totalCaught: number;
  records: Record<string, SpeciesRecord>;
  equippedLure: LureId;
  equippedColorway: SkiffColorwayId;
  wardrobe: WardrobeSelection;
  muted: boolean;
}

export interface CatchResult {
  species: SpeciesDef;
  lengthCm: number;
  isNewEntry: boolean;
  isRecord: boolean;
}

export type FishingPhase =
  | 'idle'
  | 'casting'
  | 'waiting'
  | 'bite'
  | 'reeling'
  | 'leaping'
  | 'caught';

export type LocomotionMode = 'boating' | 'onFoot' | 'wading' | 'swimming';
export type WalkSurfaceKind = 'wood' | 'grass' | 'sand' | 'rock' | 'water';

export interface ReplayFrame {
  t: number;
  boatX: number;
  boatZ: number;
  boatRot: number;
  oarPhase: number;
  oarActive: number;
  locomotionMode: LocomotionMode;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  locoPhase: number;
  locoSpeed: number;
  fishingState: FishingPhase;
  bobberX: number;
  bobberY: number;
  bobberZ: number;
  reelProgress: number;
  rodBend: number;
}
