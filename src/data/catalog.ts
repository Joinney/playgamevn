import {
  LureDef,
  Rarity,
  SaveState,
  SkiffColorwayDef,
  SpeciesDef
} from '../types';

export const RARITY_META: Record<
  Rarity,
  { label: string; dotColor: string; badgeBg: string; badgeText: string }
> = {
  common: {
    label: 'COMMON',
    dotColor: '#4c8b59',
    badgeBg: '#e1eadf',
    badgeText: '#356640'
  },
  uncommon: {
    label: 'UNCOMMON',
    dotColor: '#2c9ca0',
    badgeBg: '#dcefed',
    badgeText: '#1f6f73'
  },
  rare: {
    label: 'RARE',
    dotColor: '#d98328',
    badgeBg: '#f5e6d0',
    badgeText: '#9c5612'
  },
  mythic: {
    label: 'MYTHIC',
    dotColor: '#5c58c9',
    badgeBg: '#e3e1f7',
    badgeText: '#3f3b9c'
  }
};

function fishSvg(opts: {
  bodyGrad: [string, string, string];
  finFill: string;
  stroke: string;
  stripes?: string;
  spots?: string;
  whiskers?: boolean;
  longFins?: boolean;
  slender?: boolean;
  glow?: string;
}): string {
  const ry = opts.slender ? 18 : 26;
  const tailX = opts.longFins ? 208 : 196;
  const glowFilter = opts.glow
    ? `<radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${opts.glow}" stop-opacity="0.45"/><stop offset="100%" stop-color="${opts.glow}" stop-opacity="0"/></radialGradient><ellipse cx="115" cy="64" rx="88" ry="44" fill="url(#g)"/>`
    : '';
  const stripePaths = opts.stripes
    ? `<g stroke="${opts.stripes}" stroke-width="3.2" stroke-linecap="round" opacity="0.58">
        <path d="M84 44 Q86 60 83 74"/>
        <path d="M99 40 Q101 60 98 79"/>
        <path d="M114 40 Q116 60 113 79"/>
        <path d="M129 42 Q131 60 128 76"/>
        <path d="M144 46 Q145 60 143 72"/>
      </g>`
    : '';
  const spotCircles = opts.spots
    ? `<g fill="${opts.spots}" opacity="0.75">
        <circle cx="92" cy="55" r="2.6"/><circle cx="108" cy="51" r="2.2"/>
        <circle cx="122" cy="58" r="2.8"/><circle cx="136" cy="53" r="2.2"/>
        <circle cx="103" cy="64" r="2.1"/><circle cx="128" cy="66" r="2.4"/>
      </g>`
    : '';
  const whiskerPaths = opts.whiskers
    ? `<g stroke="${opts.stroke}" stroke-width="1.8" fill="none" stroke-linecap="round">
        <path d="M54 64 Q36 68 28 79"/>
        <path d="M56 67 Q42 74 37 84"/>
      </g>`
    : '';

  return `<svg viewBox="0 0 230 124" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${opts.bodyGrad[0]}"/>
        <stop offset="58%" stop-color="${opts.bodyGrad[1]}"/>
        <stop offset="100%" stop-color="${opts.bodyGrad[2]}"/>
      </linearGradient>
    </defs>
    ${glowFilter}
    <path d="M75 102 Q118 99 162 102" stroke="#c8c2b0" stroke-width="1.2" fill="none" opacity="0.7"/>
    <path d="M92 106 Q120 105 148 106" stroke="#d5cfbe" stroke-width="1" fill="none" opacity="0.6"/>
    <!-- Dorsal fins -->
    <path d="M86 ${62 - ry + 2} Q100 ${36 - (opts.longFins ? 10 : 0)} 118 ${62 - ry + 3} Z" fill="${opts.finFill}" stroke="${opts.stroke}" stroke-width="1.5"/>
    <path d="M121 ${62 - ry + 4} Q136 ${41 - (opts.longFins ? 8 : 0)} 150 ${62 - ry + 8} Z" fill="${opts.finFill}" stroke="${opts.stroke}" stroke-width="1.5"/>
    <!-- Ventral fins -->
    <path d="M92 ${62 + ry - 3} Q101 ${84 + (opts.longFins ? 9 : 0)} 112 ${62 + ry - 2} Z" fill="${opts.finFill}" stroke="${opts.stroke}" stroke-width="1.5"/>
    <path d="M126 ${62 + ry - 4} Q137 ${82 + (opts.longFins ? 8 : 0)} 148 ${62 + ry - 8} Z" fill="${opts.finFill}" stroke="${opts.stroke}" stroke-width="1.5"/>
    <!-- Tail fin -->
    <path d="M162 62 L${tailX} ${opts.longFins ? 34 : 42} Q${tailX - 10} 62 ${tailX} ${opts.longFins ? 90 : 82} Z" fill="${opts.finFill}" stroke="${opts.stroke}" stroke-width="1.6" stroke-linejoin="round"/>
    <!-- Body -->
    <path d="M50 62 C64 ${62 - ry * 1.28}, 136 ${62 - ry * 1.24}, 166 62 C136 ${62 + ry * 1.24}, 64 ${62 + ry * 1.28}, 50 62 Z" fill="url(#b)" stroke="${opts.stroke}" stroke-width="1.8"/>
    ${stripePaths}
    ${spotCircles}
    <!-- Lateral line & gill -->
    <path d="M74 61 Q116 57 158 62" stroke="${opts.stroke}" stroke-width="1" opacity="0.32" fill="none"/>
    <path d="M74 50 Q80 62 73 74" stroke="${opts.stroke}" stroke-width="1.5" opacity="0.55" fill="none" stroke-linecap="round"/>
    <!-- Pectoral fin -->
    <path d="M78 66 Q91 74 86 81 Q75 76 78 66 Z" fill="${opts.finFill}" stroke="${opts.stroke}" stroke-width="1.3" opacity="0.9"/>
    <!-- Eye -->
    <circle cx="64" cy="59" r="4.3" fill="#f7f4ea" stroke="${opts.stroke}" stroke-width="1.3"/>
    <circle cx="64.5" cy="59" r="2.2" fill="#232a24"/>
    <circle cx="63.5" cy="58" r="0.8" fill="#ffffff"/>
    ${whiskerPaths}
  </svg>`;
}

export const SPECIES_CATALOG: SpeciesDef[] = [
  {
    id: 'reed-perch',
    name: 'Reed Perch',
    rarity: 'common',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'midday', 'golden'],
    minCm: 24,
    maxCm: 44,
    quote: 'waits under the weed',
    clue: 'Cruises calmly near lily pads and mossy submerged boulders during daylight.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Midday / Golden',
    bodyColor: 0x4f7d4c,
    bellyColor: 0xdbe0c3,
    finColor: 0xd4764c,
    stripeColor: 0x2d4a2b,
    glowStrength: 0,
    bodyScale: [1.0, 1.05, 0.95],
    fightStrength: 0.72,
    svgIllustration: fishSvg({
      bodyGrad: ['#4e7b47', '#8aad6e', '#e3e4ce'],
      finFill: '#d87a52',
      stroke: '#33482d',
      stripes: '#2c4726'
    })
  },
  {
    id: 'sunbeam-bream',
    name: 'Sunbeam Bream',
    rarity: 'common',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'midday'],
    minCm: 19,
    maxCm: 36,
    quote: 'warms its scales in shallow light',
    clue: 'Basks in bright sunbeams along the lily-fringed shallows at dawn and midday.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Midday',
    bodyColor: 0xd98a55,
    bellyColor: 0xf4dec0,
    finColor: 0xe7a75a,
    glowStrength: 0.05,
    bodyScale: [0.92, 1.18, 0.9],
    fightStrength: 0.68,
    svgIllustration: fishSvg({
      bodyGrad: ['#c97444', '#ebb071', '#f7ead2'],
      finFill: '#e59556',
      stroke: '#5b3924',
      spots: '#f6d59e'
    })
  },
  {
    id: 'pebble-darter',
    name: 'Pebble Darter',
    rarity: 'common',
    zone: 'Shallows & Reeds',
    times: ['midday', 'golden'],
    minCm: 14,
    maxCm: 28,
    quote: 'skips across sunlit gravel',
    clue: 'Darts briskly across sunlit stone shelves in clear shallow water.',
    scheduleLabel: 'Shallows & Reeds · Midday / Golden',
    bodyColor: 0x5c8fa6,
    bellyColor: 0xe3eef2,
    finColor: 0x8ab8c9,
    glowStrength: 0,
    bodyScale: [0.85, 0.75, 0.8],
    fightStrength: 0.65,
    svgIllustration: fishSvg({
      bodyGrad: ['#487991', '#84b2c4', '#edf3f5'],
      finFill: '#9cc3cf',
      stroke: '#2c4957',
      slender: true,
      spots: '#345869'
    })
  },
  {
    id: 'willow-tench',
    name: 'Willow Tench',
    rarity: 'uncommon',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'golden', 'starlight'],
    prefersRain: true,
    minCm: 32,
    maxCm: 54,
    quote: 'slips beneath drooping fronds',
    clue: 'Stirs from shaded willow margins in low light, especially during gentle rain.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Golden / Starlight · Rain',
    bodyColor: 0x3b6e63,
    bellyColor: 0xc9d8bc,
    finColor: 0x678f74,
    glowStrength: 0.08,
    bodyScale: [1.12, 1.02, 1.02],
    fightStrength: 0.92,
    svgIllustration: fishSvg({
      bodyGrad: ['#2f5e53', '#6b967c', '#dce3cb'],
      finFill: '#5d806b',
      stroke: '#233f38',
      whiskers: true
    })
  },
  {
    id: 'spring-brook-trout',
    name: 'Spring Brook Trout',
    rarity: 'uncommon',
    zone: 'Waterfall & Stones',
    times: ['dawn', 'midday'],
    prefersRain: true,
    minCm: 28,
    maxCm: 49,
    quote: 'chases the cold spring foam',
    clue: 'Hunts the aerated bubbles below the north spring waterfall at dawn and midday.',
    scheduleLabel: 'Waterfall & Stones · Dawn / Midday · Rain',
    bodyColor: 0x3e8490,
    bellyColor: 0xefe2cf,
    finColor: 0xd98068,
    glowStrength: 0.05,
    bodyScale: [1.08, 0.88, 0.92],
    fightStrength: 0.98,
    svgIllustration: fishSvg({
      bodyGrad: ['#326f7a', '#6ea4a8', '#f2e5d4'],
      finFill: '#dc856e',
      stroke: '#264952',
      slender: true,
      spots: '#e07a5f'
    })
  },
  {
    id: 'stone-ledge-loach',
    name: 'Stone Ledge Loach',
    rarity: 'uncommon',
    zone: 'Waterfall & Stones',
    times: ['dawn', 'golden', 'starlight'],
    prefersRain: true,
    minCm: 25,
    maxCm: 45,
    quote: 'clings to mossy ledge currents',
    clue: 'Weaves along the tumbling stone ledges beneath the waterfall, thriving in rain.',
    scheduleLabel: 'Waterfall & Stones · Dawn / Golden / Starlight · Rain',
    bodyColor: 0x6a7864,
    bellyColor: 0xdcd9c4,
    finColor: 0xa69872,
    stripeColor: 0x3e463a,
    glowStrength: 0.04,
    bodyScale: [1.06, 0.76, 0.86],
    fightStrength: 0.95,
    svgIllustration: fishSvg({
      bodyGrad: ['#56634f', '#8f9b7e', '#e5e1ce'],
      finFill: '#b0a07a',
      stroke: '#363e32',
      slender: true,
      stripes: '#3b4235',
      whiskers: true
    })
  },
  {
    id: 'plunge-copper-char',
    name: 'Plunge Copper Char',
    rarity: 'rare',
    zone: 'Waterfall & Stones',
    times: ['dawn', 'golden'],
    prefersRain: true,
    minCm: 44,
    maxCm: 68,
    quote: 'leaps where the whitewater breaks',
    clue: 'A proud jumper drawn to the waterfall plunge basin at dawn, golden hour, and rain.',
    scheduleLabel: 'Waterfall & Stones · Dawn / Golden · Rain',
    bodyColor: 0xc96a3b,
    bellyColor: 0xf4dcc0,
    finColor: 0xe39c4b,
    glowStrength: 0.16,
    bodyScale: [1.24, 1.0, 1.02],
    fightStrength: 1.25,
    svgIllustration: fishSvg({
      bodyGrad: ['#a84c24', '#de864e', '#f7e5cc'],
      finFill: '#e8a24e',
      stroke: '#592914',
      spots: '#fce1b6'
    })
  },
  {
    id: 'amber-lantern-koi',
    name: 'Amber Lantern Koi',
    rarity: 'rare',
    zone: 'Deep Channel',
    times: ['golden', 'starlight'],
    minCm: 46,
    maxCm: 74,
    quote: 'carries dusk along its fins',
    clue: 'Sleeps in the deep channel until Golden Hour or Starlight summons its amber glow.',
    scheduleLabel: 'Deep Channel · Golden / Starlight',
    bodyColor: 0xeab64d,
    bellyColor: 0xfbf0cf,
    finColor: 0xf6d57a,
    glowStrength: 0.55,
    bodyScale: [1.28, 1.08, 1.06],
    fightStrength: 1.3,
    svgIllustration: fishSvg({
      bodyGrad: ['#d9962b', '#f2c864', '#fcf5df'],
      finFill: '#f7da88',
      stroke: '#6e4b12',
      longFins: true,
      glow: '#f5c249'
    })
  },
  {
    id: 'amber-koi',
    name: 'Amber Koi',
    rarity: 'uncommon',
    zone: 'Deep Channel',
    times: ['midday', 'golden'],
    minCm: 38,
    maxCm: 62,
    quote: 'carries autumn brush-strokes on its back',
    clue: 'Glides gracefully through open deep water and near the Boathouse pilings.',
    scheduleLabel: 'Deep Channel · Midday / Golden',
    bodyColor: 0xe38c42,
    bellyColor: 0xf9eedb,
    finColor: 0xf2b56b,
    glowStrength: 0.12,
    bodyScale: [1.16, 1.1, 0.98],
    fightStrength: 1.05,
    svgIllustration: fishSvg({
      bodyGrad: ['#cf6f2b', '#ee9f54', '#fbf1df'],
      finFill: '#f4ba71',
      stroke: '#5e3214',
      longFins: true,
      spots: '#fff2d6'
    })
  },
  {
    id: 'velvet-catfish',
    name: 'Velvet Catfish',
    rarity: 'rare',
    zone: 'Deep Channel',
    times: ['golden', 'starlight'],
    prefersRain: true,
    minCm: 58,
    maxCm: 92,
    quote: 'listens to raindrops on the hull',
    clue: 'A whiskered deep-basin giant most active after dusk and whenever rain patters down.',
    scheduleLabel: 'Deep Channel · Golden / Starlight · Rain',
    bodyColor: 0x4c586e,
    bellyColor: 0xcfd6de,
    finColor: 0x73829c,
    glowStrength: 0.14,
    bodyScale: [1.38, 0.96, 1.15],
    fightStrength: 1.42,
    svgIllustration: fishSvg({
      bodyGrad: ['#394357', '#6a7891', '#dde2e8'],
      finFill: '#67758f',
      stroke: '#242b38',
      whiskers: true
    })
  },
  {
    id: 'spun-glass-veilfin',
    name: 'Spun-Glass Veilfin',
    rarity: 'mythic',
    zone: 'Sanctuary Depths',
    times: ['starlight', 'dawn'],
    prefersRain: true,
    minCm: 50,
    maxCm: 84,
    quote: 'shimmers like spun moon-glass',
    clue: 'Emerges in the deep pool under Starlight or early dawn mist, shimmering like spun glass.',
    scheduleLabel: 'Sanctuary Depths · Starlight / Dawn · Rain',
    bodyColor: 0x8cd7e8,
    bellyColor: 0xf2fcff,
    finColor: 0xbbeeff,
    glowStrength: 0.72,
    bodyScale: [1.32, 1.08, 1.0],
    fightStrength: 1.55,
    svgIllustration: fishSvg({
      bodyGrad: ['#5faec9', '#a8e1f0', '#f7fdff'],
      finFill: '#c7f0fc',
      stroke: '#2f657a',
      longFins: true,
      glow: '#8be8ff'
    })
  },
  {
    id: 'sanctuary-sovereign',
    name: 'Sanctuary Sovereign',
    rarity: 'mythic',
    zone: 'Sanctuary Depths',
    times: ['golden', 'starlight'],
    requiresLure: 'lantern-fly',
    minCm: 74,
    maxCm: 118,
    quote: 'keeper of the quiet cove',
    clue: "The cove's fabled guardian — drawn to the Lantern Fly in deep waters at Golden Hour or Starlight.",
    scheduleLabel: 'Sanctuary Depths · Golden / Starlight',
    bodyColor: 0xf3c65f,
    bellyColor: 0xfff8df,
    finColor: 0xffdf8e,
    stripeColor: 0xd98a3c,
    glowStrength: 0.92,
    bodyScale: [1.55, 1.15, 1.14],
    fightStrength: 1.68,
    svgIllustration: fishSvg({
      bodyGrad: ['#d17b32', '#f5cb69', '#fff9e6'],
      finFill: '#ffe094',
      stroke: '#633814',
      longFins: true,
      whiskers: true,
      spots: '#fff3c4',
      glow: '#ffd269'
    })
  }
];

export const LURE_CATALOG: LureDef[] = [
  {
    id: 'cork-bobber',
    name: 'Cork Bobber',
    description: 'Hand-painted red-and-cream cork float, balanced for every cove shelf.',
    unlockCatches: 0,
    swatchColor: '#d9483b',
    swatchBorder: '#b53428',
    biteSpeedMultiplier: 1.0,
    rareWeightBonus: 1.0
  },
  {
    id: 'willow-spinner',
    name: 'Willow Spinner',
    description: 'Hammered brass willow-leaf spoon that flashes brightly in shallows and waterfall ripples.',
    unlockCatches: 2,
    swatchColor: '#dfb469',
    swatchBorder: '#bd9046',
    biteSpeedMultiplier: 1.28,
    rareWeightBonus: 1.35
  },
  {
    id: 'lantern-fly',
    name: 'Lantern Fly',
    description: 'Gilded silk dry-fly that softly glows at dusk and calls rare & mythic fish from the depths.',
    unlockCatches: 4,
    swatchColor: '#f7dc88',
    swatchBorder: '#d9b95b',
    biteSpeedMultiplier: 1.45,
    rareWeightBonus: 1.85
  }
];

export const SKIFF_COLORWAYS: SkiffColorwayDef[] = [
  {
    id: 'classic-cedar',
    name: 'Classic Cedar',
    description: 'Custom painted hull, gunwale trim & straw-hat ribbon',
    unlockSpecies: 0,
    swatchTop: '#c94538',
    swatchMid: '#f3efe4',
    swatchBot: '#1d3342',
    hullColor: 0xb83c30,
    trimColor: 0xf2ede0,
    interiorColor: 0xc2834f,
    ribbonColor: 0x223b54,
    oarTipColor: 0xd14436
  },
  {
    id: 'sage-pine',
    name: 'Sage Pine',
    description: 'Custom painted hull, gunwale trim & straw-hat ribbon',
    unlockSpecies: 3,
    swatchTop: '#7a9483',
    swatchMid: '#f2efe6',
    swatchBot: '#a3765c',
    hullColor: 0x5c7c69,
    trimColor: 0xf2efe4,
    interiorColor: 0xb67d54,
    ribbonColor: 0x4b6b58,
    oarTipColor: 0x6f947e
  },
  {
    id: 'midnight-indigo',
    name: 'Midnight Indigo',
    description: 'Custom painted hull, gunwale trim & straw-hat ribbon',
    unlockSpecies: 5,
    swatchTop: '#53627a',
    swatchMid: '#f4d379',
    swatchBot: '#db8674',
    hullColor: 0x354663,
    trimColor: 0xf4df9e,
    interiorColor: 0xa9724d,
    ribbonColor: 0xd97d6c,
    oarTipColor: 0xe39b56
  }
];

const STORAGE_KEY = 'sanctuary_cove_fishing_save_v1';

export function loadSaveState(): SaveState {
  const fallback: SaveState = {
    totalCaught: 0,
    records: {},
    equippedLure: 'cork-bobber',
    equippedColorway: 'classic-cedar',
    muted: false
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    return {
      totalCaught: typeof parsed.totalCaught === 'number' ? parsed.totalCaught : 0,
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
      equippedLure: parsed.equippedLure ?? 'cork-bobber',
      equippedColorway: parsed.equippedColorway ?? 'classic-cedar',
      muted: Boolean(parsed.muted)
    };
  } catch {
    return fallback;
  }
}

export function persistSaveState(state: SaveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
