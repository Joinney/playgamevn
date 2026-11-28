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

let svgUidCounter = 0;

function fishSvg(opts: {
  arch: 'perch' | 'sunfish' | 'darter' | 'trout' | 'koi' | 'catfish' | 'veilfin' | 'sovereign';
  bodyGrad: [string, string, string];
  finFill: string;
  stroke: string;
  stripes?: string;
  spots?: string;
  haloSpots?: string;
  koiPatches?: string;
  earFlap?: boolean;
  whiskers?: boolean;
  longFins?: boolean;
  slender?: boolean;
  glow?: string;
}): string {
  const uid = `f${++svgUidCounter}`;
  const isSunfish = opts.arch === 'sunfish';
  const isSlender = Boolean(opts.slender || opts.arch === 'darter' || opts.arch === 'trout');
  const isCatfish = opts.arch === 'catfish';
  const isVeil = Boolean(opts.longFins || opts.arch === 'veilfin' || opts.arch === 'sovereign');

  const dorsalY = isSunfish ? 26 : isSlender ? 42 : 34;
  const ventralY = isSunfish ? 96 : isSlender ? 82 : 89;
  const tailX = isVeil ? 214 : 199;

  // Unique anatomical body silhouette curve
  const bodyPath = isSunfish
    ? `M44 63 C54 44, 78 ${dorsalY}, 112 ${dorsalY} C140 ${dorsalY}, 156 48, 166 57 L166 67 C156 76, 138 ${ventralY}, 108 ${ventralY} C76 ${ventralY}, 54 80, 44 63 Z`
    : isCatfish
      ? `M40 64 C48 48, 76 38, 114 40 C142 42, 158 51, 168 57 L168 67 C156 73, 138 84, 106 85 C72 86, 46 77, 40 64 Z`
      : `M42 62 C56 ${dorsalY + 6}, 88 ${dorsalY}, 122 ${dorsalY + 2} C146 ${dorsalY + 5}, 158 53, 167 58 L167 66 C157 71, 142 ${ventralY - 4}, 112 ${ventralY} C80 ${ventralY + 2}, 55 75, 42 62 Z`;

  const glowMarkup = opts.glow
    ? `<radialGradient id="gl-${uid}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${opts.glow}" stop-opacity="0.48"/>
        <stop offset="100%" stop-color="${opts.glow}" stop-opacity="0"/>
      </radialGradient>
      <ellipse cx="118" cy="62" rx="94" ry="48" fill="url(#gl-${uid})"/>`
    : '';

  // Tail fin with realistic forked/paddle lobes + radiating fin rays
  const tailPath = isCatfish
    ? `M165 57 C182 44, 200 44, 202 55 C203 62, 195 62, 202 69 C200 80, 182 80, 165 67 Z`
    : isVeil
      ? `M165 57 C184 36, 204 26, ${tailX} 32 C202 49, 194 58, 185 62 C194 66, 202 75, ${tailX} 92 C204 98, 184 88, 165 67 Z`
      : `M165 57 L${tailX} 39 Q${tailX - 13} 62 ${tailX} 85 L165 67 Z`;

  const tailRays = `
    <g stroke="${opts.stroke}" stroke-width="0.8" opacity="0.38" fill="none">
      <path d="M167 59 L${tailX - 6} ${isVeil ? 37 : 44}"/>
      <path d="M168 61 L${tailX - 9} ${isVeil ? 47 : 52}"/>
      <path d="M168 63 L${tailX - 9} ${isVeil ? 77 : 72}"/>
      <path d="M167 65 L${tailX - 6} ${isVeil ? 87 : 80}"/>
    </g>`;

  // Species-specific dorsal & adipose fins + fin rays
  const dorsalFins =
    opts.arch === 'perch' || opts.arch === 'darter' || isSunfish
      ? `<path d="M78 ${dorsalY + 4} Q94 ${dorsalY - 17} 116 ${dorsalY + 2} L118 ${dorsalY + 5} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.4"/>
         <g stroke="${opts.stroke}" stroke-width="0.9" opacity="0.45">
           <line x1="86" y1="${dorsalY + 3}" x2="89" y2="${dorsalY - 10}"/>
           <line x1="95" y1="${dorsalY + 2}" x2="99" y2="${dorsalY - 12}"/>
           <line x1="105" y1="${dorsalY + 2}" x2="109" y2="${dorsalY - 9}"/>
         </g>
         <path d="M119 ${dorsalY + 3} Q136 ${dorsalY - 14} 151 ${dorsalY + 11} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.4"/>`
      : opts.arch === 'trout' || isCatfish
        ? `<path d="M88 ${dorsalY + 2} Q104 ${dorsalY - 19} 124 ${dorsalY + 5} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.4"/>
           <g stroke="${opts.stroke}" stroke-width="0.85" opacity="0.42">
             <line x1="96" y1="${dorsalY + 2}" x2="101" y2="${dorsalY - 12}"/>
             <line x1="106" y1="${dorsalY + 3}" x2="111" y2="${dorsalY - 10}"/>
           </g>
           <path d="M144 ${dorsalY + 9} Q151 ${dorsalY + 1} 156 ${dorsalY + 13} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.2"/>`
        : `<path d="M80 ${dorsalY + 3} C98 ${dorsalY - (isVeil ? 26 : 18)}, 128 ${dorsalY - (isVeil ? 22 : 12)}, 152 ${dorsalY + 11} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.45"/>
           <g stroke="${opts.stroke}" stroke-width="0.85" opacity="0.38">
             <line x1="92" y1="${dorsalY + 2}" x2="98" y2="${dorsalY - (isVeil ? 17 : 11)}"/>
             <line x1="108" y1="${dorsalY + 3}" x2="116" y2="${dorsalY - (isVeil ? 16 : 10)}"/>
             <line x1="125" y1="${dorsalY + 6}" x2="134" y2="${dorsalY - (isVeil ? 11 : 6)}"/>
           </g>`;

  const ventralFins = `
    <path d="M86 ${ventralY - 3} Q96 ${ventralY + (isVeil ? 22 : 14)} 112 ${ventralY - 2} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.35"/>
    <path d="M126 ${ventralY - 4} Q139 ${ventralY + (isVeil ? 19 : 13)} 152 ${ventralY - 9} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.35"/>`;

  const scalePattern =
    isCatfish
      ? ''
      : `<pattern id="sc-${uid}" width="12" height="10" patternUnits="userSpaceOnUse">
           <path d="M2 1 Q8 5 2 9 M8 0 Q13 4 8 8" fill="none" stroke="${opts.stroke}" stroke-width="0.7" opacity="0.20"/>
           <path d="M1 2 Q6 5 1 8" fill="none" stroke="#ffffff" stroke-width="0.55" opacity="0.22"/>
         </pattern>
         <rect x="74" y="24" width="96" height="76" fill="url(#sc-${uid})" clip-path="url(#cp-${uid})"/>`;

  const stripePaths = opts.stripes
    ? `<g fill="${opts.stripes}" opacity="0.56" clip-path="url(#cp-${uid})">
        <path d="M80 26 Q86 55 82 78 Q88 55 87 26 Z"/>
        <path d="M96 24 Q103 56 98 82 Q105 56 104 24 Z"/>
        <path d="M113 25 Q119 56 115 80 Q122 56 121 25 Z"/>
        <path d="M130 28 Q135 56 131 76 Q138 56 137 28 Z"/>
        <path d="M146 34 Q150 56 147 72 Q153 56 152 34 Z"/>
      </g>`
    : '';

  const koiPatchMarkup = opts.koiPatches
    ? `<g fill="${opts.koiPatches}" opacity="0.82" clip-path="url(#cp-${uid})">
        <ellipse cx="86" cy="40" rx="18" ry="14" transform="rotate(-8 86 40)"/>
        <ellipse cx="122" cy="38" rx="22" ry="16" transform="rotate(6 122 38)"/>
        <ellipse cx="150" cy="48" rx="13" ry="11"/>
      </g>`
    : '';

  const spotCircles = opts.spots
    ? `<g clip-path="url(#cp-${uid})">
        ${
          opts.haloSpots
            ? `<g fill="${opts.haloSpots}" opacity="0.55">
                <circle cx="90" cy="54" r="4.1"/><circle cx="107" cy="49" r="3.8"/>
                <circle cx="123" cy="57" r="4.2"/><circle cx="139" cy="52" r="3.6"/>
                <circle cx="101" cy="64" r="3.6"/><circle cx="130" cy="65" r="3.9"/>
              </g>`
            : ''
        }
        <g fill="${opts.spots}" opacity="0.88">
          <circle cx="90" cy="54" r="2.2"/><circle cx="107" cy="49" r="2.0"/>
          <circle cx="123" cy="57" r="2.4"/><circle cx="139" cy="52" r="1.9"/>
          <circle cx="101" cy="64" r="1.9"/><circle cx="130" cy="65" r="2.1"/>
          <circle cx="115" cy="45" r="1.8"/><circle cx="148" cy="59" r="1.8"/>
        </g>
      </g>`
    : '';

  const earFlapMarkup = opts.earFlap
    ? `<ellipse cx="75" cy="61" rx="4.4" ry="5.6" fill="#1d2c3f"/>
       <path d="M77 56.5 A4.5 5 0 0 1 77 65.5 Z" fill="#e64833"/>`
    : '';

  const whiskerPaths = opts.whiskers
    ? `<g stroke="${opts.stroke}" stroke-width="1.6" fill="none" stroke-linecap="round">
        <path d="M46 64 Q30 69 21 81"/>
        <path d="M49 67 Q36 75 30 86"/>
      </g>`
    : '';

  return `<svg viewBox="0 0 232 124" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg-${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${opts.bodyGrad[0]}"/>
        <stop offset="52%" stop-color="${opts.bodyGrad[1]}"/>
        <stop offset="100%" stop-color="${opts.bodyGrad[2]}"/>
      </linearGradient>
      <linearGradient id="fn-${uid}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${opts.finFill}" stop-opacity="0.96"/>
        <stop offset="100%" stop-color="${opts.finFill}" stop-opacity="0.62"/>
      </linearGradient>
      <clipPath id="cp-${uid}">
        <path d="${bodyPath}"/>
      </clipPath>
    </defs>
    ${glowMarkup}
    <path d="M72 105 Q118 101 166 105" stroke="#c8c2b0" stroke-width="1.2" fill="none" opacity="0.7"/>
    <path d="M90 109 Q120 107 150 109" stroke="#d5cfbe" stroke-width="1" fill="none" opacity="0.58"/>
    ${dorsalFins}
    ${ventralFins}
    <path d="${tailPath}" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.55" stroke-linejoin="round"/>
    ${tailRays}
    <!-- Main anatomical body -->
    <path d="${bodyPath}" fill="url(#bg-${uid})" stroke="${opts.stroke}" stroke-width="1.8"/>
    <!-- Iridescent lateral sheen -->
    <ellipse cx="108" cy="61" rx="52" ry="9" fill="#ffffff" opacity="0.18" clip-path="url(#cp-${uid})"/>
    ${koiPatchMarkup}
    ${stripePaths}
    ${scalePattern}
    ${spotCircles}
    <!-- Lateral sensory line & sculpted operculum gill plates -->
    <path d="M75 58 Q118 55 164 61" stroke="${opts.stroke}" stroke-width="0.95" stroke-dasharray="2.2 1.8" opacity="0.34" fill="none"/>
    <path d="M68 48 Q76 61 67 75" stroke="${opts.stroke}" stroke-width="1.3" opacity="0.42" fill="none" stroke-linecap="round"/>
    <path d="M73 46 Q81 61 72 77" stroke="${opts.stroke}" stroke-width="1.65" opacity="0.65" fill="none" stroke-linecap="round"/>
    ${earFlapMarkup}
    <!-- Sculpted mouth cleft -->
    <path d="M42 62 Q48 64 52 62.5" stroke="${opts.stroke}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <!-- Swept rayed pectoral fin -->
    <path d="M76 66 C88 68, 95 76, 88 83 C80 82, 75 74, 76 66 Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.25"/>
    <path d="M78 68 L87 78 M77 70 L84 80" stroke="${opts.stroke}" stroke-width="0.7" opacity="0.38"/>
    <!-- Multi-layered glossy eye (gold iris + dark pupil + specular catchlight) -->
    <circle cx="58" cy="57.5" r="4.8" fill="#f6dfa4" stroke="${opts.stroke}" stroke-width="1.25"/>
    <circle cx="58.4" cy="57.6" r="2.7" fill="#18201e"/>
    <circle cx="57.2" cy="56.4" r="1.05" fill="#ffffff"/>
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
      arch: 'perch',
      bodyGrad: ['#45733f', '#89ae6b', '#e7e8d2'],
      finFill: '#dc7449',
      stroke: '#2e4328',
      stripes: '#284422'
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
      arch: 'sunfish',
      bodyGrad: ['#c46c3b', '#edb26e', '#f9ecd6'],
      finFill: '#e89652',
      stroke: '#593722',
      spots: '#72cfd4',
      earFlap: true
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
      arch: 'darter',
      bodyGrad: ['#467891', '#86b5c7', '#eff5f7'],
      finFill: '#9cc4d1',
      stroke: '#2a4756',
      slender: true,
      spots: '#325668'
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
      arch: 'koi',
      bodyGrad: ['#2d5d51', '#6b977d', '#dfe6ce'],
      finFill: '#5d826c',
      stroke: '#223e36',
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
      arch: 'trout',
      bodyGrad: ['#2f6e7a', '#6fa6aa', '#f4e7d6'],
      finFill: '#df846c',
      stroke: '#244750',
      slender: true,
      spots: '#e24f42',
      haloSpots: '#94dcf5'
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
      arch: 'darter',
      bodyGrad: ['#55624e', '#8f9c7f', '#e7e3d0'],
      finFill: '#b2a27b',
      stroke: '#353d31',
      slender: true,
      stripes: '#3a4234',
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
      arch: 'trout',
      bodyGrad: ['#a64a22', '#df864d', '#f8e6ce'],
      finFill: '#eaa34f',
      stroke: '#582813',
      spots: '#fde4ba'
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
      arch: 'koi',
      bodyGrad: ['#eab445', '#f8dc8c', '#fdf7e6'],
      finFill: '#f9de8e',
      stroke: '#6c4911',
      koiPatches: '#df7d24',
      whiskers: true,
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
      arch: 'koi',
      bodyGrad: ['#f4dec2', '#f9ecda', '#fffaf0'],
      finFill: '#f4ba71',
      stroke: '#5e3214',
      koiPatches: '#d95826',
      whiskers: true,
      longFins: true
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
      arch: 'catfish',
      bodyGrad: ['#374256', '#697892', '#dfe4ea'],
      finFill: '#667590',
      stroke: '#232a37',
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
      arch: 'veilfin',
      bodyGrad: ['#5badc9', '#a6e2f2', '#f8fdff'],
      finFill: '#c7f1fc',
      stroke: '#2d647a',
      spots: '#e8fcff',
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
      arch: 'sovereign',
      bodyGrad: ['#d0792f', '#f6cc68', '#fffae8'],
      finFill: '#ffe196',
      stroke: '#613612',
      stripes: '#d47f2a',
      longFins: true,
      whiskers: true,
      spots: '#fff5ca',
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
