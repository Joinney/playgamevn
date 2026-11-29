export type TimeOfDay = 'midday' | 'golden' | 'starlight' | 'dawn';
export type WeatherMode = 'clear' | 'rain';
export type GameMode = 'showcase' | 'play' | 'replay';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic';
export type CoveZone =
  | 'Shallows & Reeds'
  | 'Waterfall & Stones'
  | 'Deep Channel'
  | 'Sanctuary Depths';

export type LureId = 'cork-bobber' | 'willow-spinner' | 'lantern-fly';
export type SkiffColorwayId = 'classic-cedar' | 'sage-pine' | 'midnight-indigo';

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

export interface SaveState {
  totalCaught: number;
  records: Record<string, SpeciesRecord>;
  equippedLure: LureId;
  equippedColorway: SkiffColorwayId;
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
