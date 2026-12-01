import {
  BAG_CATALOG,
  BOTTOM_CATALOG,
  EYE_CATALOG,
  HAIR_CATALOG,
  HAT_CATALOG,
  LureDef,
  Rarity,
  SaveState,
  SHOES_CATALOG,
  SkiffColorwayDef,
  SpeciesDef,
  TOP_CATALOG,
  WardrobeItemDef,
  WardrobeSelection
} from '../types';

export {
  BAG_CATALOG,
  BOTTOM_CATALOG,
  EYE_CATALOG,
  HAIR_CATALOG,
  HAT_CATALOG,
  SHOES_CATALOG,
  TOP_CATALOG
};

export type {
  WardrobeItemDef,
  WardrobeSelection
};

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
  arch:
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
  bodyGrad: [string, string, string];
  finFill: string;
  stroke: string;
  stripes?: string;
  horizStripes?: string;
  spots?: string;
  haloSpots?: string;
  koiPatches?: string;
  snakeBlotches?: string;
  marbleBlocks?: string;
  redBellyBlaze?: boolean;
  pelvicThreads?: boolean;
  axillaryMark?: boolean;
  ocellusRow?: boolean;
  earFlap?: boolean;
  gillTailSpots?: boolean;
  whiskers?: boolean;
  manyWhiskers?: boolean;
  longFins?: boolean;
  slender?: boolean;
  glow?: string;
}): string {
  const uid = `f${++svgUidCounter}`;
  const isGourami = opts.arch === 'gourami';
  const isPomfret = opts.arch === 'pomfret';
  const isSheatfish = opts.arch === 'sheatfish';
  const isSpinyEel = opts.arch === 'spiny-eel';
  const isSunfish = opts.arch === 'sunfish' || opts.arch === 'tilapia' || isGourami || isPomfret;
  const isSnakehead = opts.arch === 'snakehead';
  const isKnifefish = opts.arch === 'knifefish';
  const isEelcat = opts.arch === 'eelcat';
  const isSlender = Boolean(
    opts.slender ||
      opts.arch === 'darter' ||
      opts.arch === 'trout' ||
      isSnakehead ||
      isEelcat ||
      isSheatfish ||
      isSpinyEel
  );
  const isCatfish = opts.arch === 'catfish' || isEelcat || isSheatfish;
  const isVeil = Boolean(opts.longFins || opts.arch === 'veilfin' || opts.arch === 'sovereign');

  const dorsalY = isPomfret
    ? 20
    : isGourami
      ? 23
      : isKnifefish
        ? 24
        : isSunfish
          ? 26
          : isSpinyEel
            ? 49
            : isSlender
              ? 43
              : 34;
  const ventralY = isPomfret
    ? 101
    : isGourami
      ? 98
      : isKnifefish
        ? 92
        : isSunfish
          ? 96
          : isSpinyEel
            ? 74
            : isSlender
              ? 81
              : 89;
  const tailX = isVeil ? 214 : 199;

  // Unique anatomical body silhouette curve
  const bodyPath = isSpinyEel
    ? `M30 63 C44 57, 74 49, 128 49 C160 49, 182 54, 196 61 C182 69, 158 74, 122 74 C74 74, 45 68, 30 63 Z`
    : isSheatfish
      ? `M38 60 C48 45, 78 41, 114 44 C148 47, 174 54, 190 60 L190 66 C172 74, 140 84, 98 84 C64 84, 44 73, 38 60 Z`
      : isPomfret
        ? `M43 62 C54 42, 82 18, 112 20 C142 22, 158 46, 168 57 L168 67 C156 78, 140 102, 108 102 C74 102, 52 82, 43 62 Z`
        : isGourami
          ? `M42 61 C50 40, 70 22, 108 23 C140 24, 158 44, 167 56 L167 68 C157 80, 138 98, 104 98 C72 98, 50 80, 42 61 Z`
          : isKnifefish
            ? `M40 65 C52 54, 76 24, 114 26 C148 28, 174 48, 196 63 C176 80, 138 94, 96 90 C66 87, 48 75, 40 65 Z`
            : isSnakehead || isEelcat
              ? `M38 62 C48 49, 76 43, 122 44 C150 45, 164 50, 170 56 L170 68 C162 74, 146 79, 114 80 C76 81, 48 74, 38 62 Z`
              : isSunfish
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

  // Tail fin with realistic forked/paddle/rounded lobes + radiating fin rays
  const tailPath = isSpinyEel
    ? `M190 56 C203 55, 210 59, 211 62 C210 66, 202 69, 190 67 Z`
    : isSheatfish
      ? `M187 58 C200 50, 210 55, 210 63 C210 71, 200 75, 187 67 Z`
      : isKnifefish
        ? `M190 59 C202 57, 208 61, 208 64 C208 68, 198 71, 188 68 Z`
        : isSnakehead || isEelcat || opts.arch === 'tilapia' || isGourami || Boolean(opts.marbleBlocks)
          ? `M165 55 C185 38, 206 42, 207 62 C206 82, 185 86, 165 69 Z`
          : isCatfish
            ? `M165 57 C182 40, 202 40, 204 53 C196 60, 192 62, 204 71 C202 84, 182 84, 165 67 Z`
            : isVeil
              ? `M165 57 C184 36, 204 26, ${tailX} 32 C202 49, 194 58, 185 62 C194 66, 202 75, ${tailX} 92 C204 98, 184 88, 165 67 Z`
              : `M165 57 L${tailX} 39 Q${tailX - 13} 62 ${tailX} 85 L165 67 Z`;

  const tailRays =
    isKnifefish || isSpinyEel || isSheatfish
      ? ''
      : `<g stroke="${opts.stroke}" stroke-width="0.8" opacity="0.38" fill="none">
      <path d="M167 59 L${tailX - 6} ${isVeil ? 37 : 47}"/>
      <path d="M168 61 L${tailX - 7} ${isVeil ? 47 : 55}"/>
      <path d="M168 63 L${tailX - 7} ${isVeil ? 77 : 69}"/>
      <path d="M167 65 L${tailX - 6} ${isVeil ? 87 : 77}"/>
    </g>`;

  // Species-specific dorsal & adipose fins + fin rays
  const dorsalFins = isSpinyEel
    ? `<path d="M114 49 C144 39, 176 41, 195 57 L190 59 C170 49, 142 49, 114 51 Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.3"/>`
    : isSheatfish
      ? `<path d="M78 43 Q83 28 89 44 Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.3"/>`
      : isKnifefish
        ? `<path d="M112 27 Q119 11 126 28 Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.35"/>`
        : isPomfret
          ? `<path d="M98 22 C116 4, 144 12, 162 50 L156 53 C140 28, 118 22, 98 24 Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.45"/>`
          : isGourami
            ? `<path d="M78 25 C106 10, 148 8, 166 44 C162 50, 155 52, 150 48 L78 28 Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.45"/>`
            : isSnakehead || isEelcat
              ? `<path d="M74 ${dorsalY + 2} C102 ${dorsalY - 11}, 142 ${dorsalY - 10}, 165 ${dorsalY + 11} L165 ${dorsalY + 14} L74 ${dorsalY + 4} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.4"/>`
              : opts.arch === 'tilapia'
                ? `<path d="M74 ${dorsalY + 5} C96 ${dorsalY - 16}, 138 ${dorsalY - 18}, 158 ${dorsalY + 14} L154 ${dorsalY + 18} L74 ${dorsalY + 7} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.45"/>`
                : opts.arch === 'perch' || opts.arch === 'darter' || isSunfish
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

  const ventralFins = isSpinyEel
    ? `<path d="M120 73 C148 82, 176 79, 195 65 L190 64 C170 72, 146 73, 120 71 Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.3"/>`
    : isSheatfish
      ? `<path d="M92 83 C124 98, 164 93, 189 66 L184 65 C160 84, 124 86, 92 81 Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.35"/>`
      : isKnifefish
        ? `<path d="M92 88 C126 105, 168 98, 195 66 L186 65 C160 88, 122 92, 92 85 Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.35"/>`
        : isPomfret
          ? `<path d="M82 96 Q90 110 102 99 Z" fill="#e6452e" stroke="${opts.stroke}" stroke-width="1.25"/>
             <path d="M108 100 C128 118, 152 106, 164 70 L158 68 C144 94, 124 98, 108 97 Z" fill="#e6452e" stroke="${opts.stroke}" stroke-width="1.35"/>`
          : isGourami
            ? `<path d="M100 96 C126 114, 156 108, 166 74 L158 71 C146 94, 122 96, 100 93 Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.35"/>`
            : isSnakehead || isEelcat
              ? `<path d="M102 ${ventralY - 2} C124 ${ventralY + 10}, 150 ${ventralY + 8}, 165 ${ventralY - 10} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.35"/>`
              : `<path d="M86 ${ventralY - 3} Q96 ${ventralY + (isVeil ? 22 : 14)} 112 ${ventralY - 2} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.35"/>
         <path d="M126 ${ventralY - 4} Q139 ${ventralY + (isVeil ? 19 : 13)} 152 ${ventralY - 9} Z" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.35"/>`;

  const pelvicThreadMarkup = opts.pelvicThreads
    ? `<g stroke="${opts.finFill}" stroke-width="1.65" fill="none" stroke-linecap="round">
        <path d="M77 84 C68 104, 52 114, 34 118"/>
        <path d="M82 86 C76 106, 62 116, 46 120"/>
      </g>`
    : '';

  const redBellyMarkup = opts.redBellyBlaze
    ? `<ellipse cx="86" cy="88" rx="38" ry="18" fill="#eb3f28" opacity="0.82" clip-path="url(#cp-${uid})"/>`
    : '';

  const horizStripeMarkup = opts.horizStripes
    ? `<g stroke="${opts.horizStripes}" fill="none" stroke-linecap="round" opacity="0.72" clip-path="url(#cp-${uid})">
        <path d="M74 50 Q120 48 168 56" stroke-width="3.2"/>
        <path d="M75 61 Q120 60 168 62" stroke-width="3.6"/>
        <path d="M76 72 Q120 73 166 68" stroke-width="2.8"/>
      </g>`
    : '';

  const marbleMarkup = opts.marbleBlocks
    ? `<g fill="${opts.marbleBlocks}" opacity="0.65" clip-path="url(#cp-${uid})">
        <path d="M78 36 L96 36 L92 64 L74 60 Z"/>
        <path d="M106 35 L126 37 L122 68 L102 65 Z"/>
        <path d="M134 40 L154 44 L150 69 L131 66 Z"/>
        <ellipse cx="96" cy="73" rx="11" ry="6"/>
        <ellipse cx="128" cy="74" rx="12" ry="6"/>
      </g>`
    : '';

  const axillaryMarkup = opts.axillaryMark
    ? `<path d="M77 53 Q83 62 77 71 Q80 62 75 53 Z" fill="#1d2c3a" opacity="0.88"/>`
    : '';

  const scalePattern =
    isCatfish || isSpinyEel
      ? ''
      : `<pattern id="sc-${uid}" width="12" height="10" patternUnits="userSpaceOnUse">
           <path d="M2 1 Q8 5 2 9 M8 0 Q13 4 8 8" fill="none" stroke="${opts.stroke}" stroke-width="0.7" opacity="0.20"/>
           <path d="M1 2 Q6 5 1 8" fill="none" stroke="#ffffff" stroke-width="0.55" opacity="0.22"/>
         </pattern>
         <rect x="74" y="20" width="98" height="84" fill="url(#sc-${uid})" clip-path="url(#cp-${uid})"/>`;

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
    : opts.gillTailSpots
      ? `<circle cx="75" cy="60" r="3.8" fill="#1b261d" opacity="0.88"/>
         <circle cx="160" cy="62" r="4.0" fill="#1b261d" opacity="0.88"/>`
      : '';

  const snakeBlotchMarkup = opts.snakeBlotches
    ? `<g fill="${opts.snakeBlotches}" opacity="0.62" clip-path="url(#cp-${uid})">
        <ellipse cx="82" cy="54" rx="8" ry="6"/><ellipse cx="101" cy="53" rx="9" ry="6"/>
        <ellipse cx="121" cy="54" rx="9" ry="6"/><ellipse cx="141" cy="55" rx="8" ry="5.5"/>
        <ellipse cx="92" cy="66" rx="7" ry="5"/><ellipse cx="112" cy="67" rx="8" ry="5"/>
        <ellipse cx="132" cy="66" rx="7" ry="5"/><ellipse cx="152" cy="63" rx="6" ry="4.5"/>
      </g>`
    : '';

  const ocellusMarkup = opts.ocellusRow
    ? `<g clip-path="url(#cp-${uid})">
        ${[106, 119, 132, 145, 158, 170]
          .map(
            (ox, oi) =>
              `<circle cx="${ox}" cy="${74 - oi * 1.5}" r="4.2" fill="#ffffff" opacity="0.88"/>
               <circle cx="${ox}" cy="${74 - oi * 1.5}" r="2.4" fill="#182229"/>`
          )
          .join('')}
      </g>`
    : '';

  const whiskerPaths = opts.manyWhiskers
    ? `<g stroke="${opts.stroke}" stroke-width="1.45" fill="none" stroke-linecap="round">
        <path d="M42 58 Q25 53 14 48"/>
        <path d="M41 62 Q22 65 11 74"/>
        <path d="M45 65 Q30 73 21 84"/>
        <path d="M48 67 Q37 76 31 87"/>
      </g>`
    : opts.whiskers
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
    ${pelvicThreadMarkup}
    <path d="${tailPath}" fill="url(#fn-${uid})" stroke="${opts.stroke}" stroke-width="1.55" stroke-linejoin="round"/>
    ${tailRays}
    <!-- Main anatomical body -->
    <path d="${bodyPath}" fill="url(#bg-${uid})" stroke="${opts.stroke}" stroke-width="1.8"/>
    ${redBellyMarkup}
    <!-- Iridescent lateral sheen -->
    <ellipse cx="108" cy="61" rx="52" ry="9" fill="#ffffff" opacity="0.18" clip-path="url(#cp-${uid})"/>
    ${koiPatchMarkup}
    ${snakeBlotchMarkup}
    ${marbleMarkup}
    ${horizStripeMarkup}
    ${stripePaths}
    ${scalePattern}
    ${spotCircles}
    ${ocellusMarkup}
    ${axillaryMarkup}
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
  },
  // ============================================================================
  // 12 ICONIC VIETNAMESE FRESHWATER FISH SPECIES (from Kamereo Vietnam Guide!)
  // ============================================================================
  {
    id: 'ca-ro-dong',
    name: 'Cá Rô Đồng (Climbing Perch)',
    rarity: 'common',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'midday', 'golden'],
    prefersRain: true,
    minCm: 14,
    maxCm: 26,
    quote: 'rạch nước đầu mùa mưa rào',
    clue: 'Cá dân dã thân cứng ánh đồng xanh rêu, hay lẩn dưới bèo và búp sen sát bờ cạn.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Midday / Golden · Rain',
    bodyColor: 0x5c6e3b,
    bellyColor: 0xd9d2a9,
    finColor: 0x8f8849,
    glowStrength: 0,
    bodyScale: [0.84, 1.02, 0.88],
    fightStrength: 0.78,
    svgIllustration: fishSvg({
      arch: 'tilapia',
      bodyGrad: ['#47582c', '#828f52', '#e2dcba'],
      finFill: '#8d874b',
      stroke: '#2c361b',
      gillTailSpots: true
    })
  },
  {
    id: 'ca-ro-phi',
    name: 'Cá Rô Phi (Nile Tilapia)',
    rarity: 'common',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'midday', 'golden'],
    minCm: 24,
    maxCm: 45,
    quote: 'vây lưng xòe căng dưới nắng hồ',
    clue: 'Thân cao dẹt bên có vằn sẫm ngang hông và viền vây ánh hồng, bơi khỏe quanh bến thuyền.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Midday / Golden',
    bodyColor: 0x5a7078,
    bellyColor: 0xe3e8ea,
    finColor: 0xc27b78,
    stripeColor: 0x33444b,
    glowStrength: 0,
    bodyScale: [1.02, 1.24, 0.86],
    fightStrength: 0.86,
    svgIllustration: fishSvg({
      arch: 'tilapia',
      bodyGrad: ['#42565e', '#82969d', '#edf1f2'],
      finFill: '#c97d7a',
      stroke: '#27353b',
      stripes: '#2d3d44'
    })
  },
  {
    id: 'ca-dieu-hong',
    name: 'Cá Diêu Hồng (Red Tilapia)',
    rarity: 'uncommon',
    zone: 'Shallows & Reeds',
    times: ['midday', 'golden', 'dawn'],
    minCm: 28,
    maxCm: 50,
    quote: 'ánh hồng cam rực rỡ giữa làn nước biếc',
    clue: 'Nổi bật với sắc vảy đỏ cam ánh hồng ngọc trai, thích dạo quanh vùng nước ấm gần đầm sen.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Midday / Golden',
    bodyColor: 0xeb5e49,
    bellyColor: 0xffe5db,
    finColor: 0xf47960,
    glowStrength: 0.08,
    bodyScale: [1.06, 1.26, 0.88],
    fightStrength: 0.96,
    svgIllustration: fishSvg({
      arch: 'tilapia',
      bodyGrad: ['#d94230', '#f58468', '#ffede6'],
      finFill: '#f67e63',
      stroke: '#6e2218'
    })
  },
  {
    id: 'ca-chep-song',
    name: 'Cá Chép Sông (Vietnamese River Carp)',
    rarity: 'uncommon',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'midday', 'golden'],
    minCm: 34,
    maxCm: 64,
    quote: 'vảy lớn ánh đồng vàng, vây đuôi đỏ thắm',
    clue: 'Thân dày săn chắc, vảy lớn óng vàng đồng với đôi râu mép và vây dưới ánh cam đỏ.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Midday / Golden',
    bodyColor: 0xb88b3b,
    bellyColor: 0xf5e8c4,
    finColor: 0xd95a38,
    glowStrength: 0.06,
    bodyScale: [1.18, 1.12, 1.04],
    fightStrength: 1.12,
    svgIllustration: fishSvg({
      arch: 'koi',
      bodyGrad: ['#8a621e', '#cfa24e', '#f8eed2'],
      finFill: '#de5e3a',
      stroke: '#4b330e',
      whiskers: true
    })
  },
  {
    id: 'ca-loc-dong',
    name: 'Cá Lóc Đồng (Striped Snakehead)',
    rarity: 'uncommon',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'golden', 'starlight'],
    prefersRain: true,
    minCm: 36,
    maxCm: 68,
    quote: 'phục kích chớp nhoáng dưới tán lá sen',
    clue: 'Thân thuôn dài vằn đốm rằn ri như da trăn, thường đớp mồi mạnh dưới tán bèo và sen.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Golden / Starlight · Rain',
    bodyColor: 0x434f3c,
    bellyColor: 0xdcdac8,
    finColor: 0x5c694e,
    glowStrength: 0,
    bodyScale: [1.28, 0.82, 0.96],
    fightStrength: 1.28,
    svgIllustration: fishSvg({
      arch: 'snakehead',
      bodyGrad: ['#2d3627', '#667358', '#e5e3d3'],
      finFill: '#58664b',
      stroke: '#1e251b',
      snakeBlotches: '#1f261b'
    })
  },
  {
    id: 'ca-me-hoa',
    name: 'Cá Mè Hoa (Bighead Silver Carp)',
    rarity: 'common',
    zone: 'Deep Channel',
    times: ['dawn', 'midday'],
    minCm: 38,
    maxCm: 66,
    quote: 'lướt nhẹ tầng mặt ánh bạc lấp lánh',
    clue: 'Đầu lớn, vảy nhỏ mịn ánh bạc điểm đốm hoa xám, hay lượn thành đàn ở tầng nước mặt.',
    scheduleLabel: 'Deep Channel · Dawn / Midday',
    bodyColor: 0x7b8d99,
    bellyColor: 0xf2f6f8,
    finColor: 0x9aaab5,
    glowStrength: 0,
    bodyScale: [1.18, 1.12, 0.88],
    fightStrength: 0.94,
    svgIllustration: fishSvg({
      arch: 'koi',
      bodyGrad: ['#576975', '#9fb0ba', '#f5f8fa'],
      finFill: '#96a6b0',
      stroke: '#323f47',
      spots: '#415059'
    })
  },
  {
    id: 'ca-basa',
    name: 'Cá Basa (Mekong Basa Catfish)',
    rarity: 'uncommon',
    zone: 'Deep Channel',
    times: ['midday', 'golden', 'dawn'],
    minCm: 42,
    maxCm: 74,
    quote: 'lưng xanh đá bóng mượt, bụng trắng ngà béo tròn',
    clue: 'Cá da trơn nổi tiếng miền sông nước với phần bụng trắng phau béo ngậy, bơi ở luồng nước sâu.',
    scheduleLabel: 'Deep Channel · Dawn / Midday / Golden',
    bodyColor: 0x4f687a,
    bellyColor: 0xf6f8fa,
    finColor: 0x8ea2b0,
    glowStrength: 0,
    bodyScale: [1.24, 1.06, 1.06],
    fightStrength: 1.15,
    svgIllustration: fishSvg({
      arch: 'catfish',
      bodyGrad: ['#3a5263', '#7a93a3', '#f9fbfc'],
      finFill: '#8ca0ad',
      stroke: '#263845',
      whiskers: true
    })
  },
  {
    id: 'ca-tre-vang',
    name: 'Cá Trê Vàng (Golden Walking Catfish)',
    rarity: 'uncommon',
    zone: 'Shallows & Reeds',
    times: ['golden', 'starlight', 'dawn'],
    prefersRain: true,
    minCm: 32,
    maxCm: 58,
    quote: 'tám sợi râu quét đáy bùn đêm mưa',
    clue: 'Thân dài da trơn óng vàng nghệ với chùm 8 sợi râu mép, cực kỳ sung sức khi trời đổ mưa.',
    scheduleLabel: 'Shallows & Reeds · Golden / Starlight / Dawn · Rain',
    bodyColor: 0x9c7632,
    bellyColor: 0xf0dca8,
    finColor: 0x8c6930,
    glowStrength: 0.04,
    bodyScale: [1.22, 0.78, 0.98],
    fightStrength: 1.10,
    svgIllustration: fishSvg({
      arch: 'eelcat',
      bodyGrad: ['#6e501c', '#b88e3d', '#f5e5ba'],
      finFill: '#8f6b2f',
      stroke: '#3d2c0e',
      manyWhiskers: true
    })
  },
  {
    id: 'ca-thac-lac',
    name: 'Cá Thác Lác Cườm (Spotted Featherback)',
    rarity: 'rare',
    zone: 'Deep Channel',
    times: ['golden', 'starlight', 'dawn'],
    minCm: 44,
    maxCm: 76,
    quote: 'lưng cong ánh bạc điểm hàng cườm ngọc',
    clue: 'Thân dẹt hình lưỡi dao bạc uốn lượn mềm mại với hàng đốm cườm đen viền trắng độc đáo dọc hông.',
    scheduleLabel: 'Deep Channel · Golden / Starlight / Dawn',
    bodyColor: 0x7b8f9c,
    bellyColor: 0xeef3f6,
    finColor: 0x9ab0bd,
    glowStrength: 0.10,
    bodyScale: [1.30, 1.18, 0.68],
    fightStrength: 1.32,
    svgIllustration: fishSvg({
      arch: 'knifefish',
      bodyGrad: ['#526673', '#9db1bd', '#f4f7f9'],
      finFill: '#95aab7',
      stroke: '#2d3b45',
      ocellusRow: true
    })
  },
  {
    id: 'ca-tram-den',
    name: 'Cá Trắm Đen (Black River Carp)',
    rarity: 'rare',
    zone: 'Sanctuary Depths',
    times: ['dawn', 'golden', 'starlight'],
    minCm: 58,
    maxCm: 98,
    quote: 'thân thoi vảy lớn đen bóng, sức kéo bạt cần',
    clue: 'Ông vua họ cá chép nước sâu — vảy lớn ánh xám than đen quyền lực và những cú ghì cần dữ dội.',
    scheduleLabel: 'Sanctuary Depths · Dawn / Golden / Starlight',
    bodyColor: 0x35424a,
    bellyColor: 0xbec8cc,
    finColor: 0x45535c,
    glowStrength: 0.06,
    bodyScale: [1.44, 1.04, 1.08],
    fightStrength: 1.52,
    svgIllustration: fishSvg({
      arch: 'koi',
      bodyGrad: ['#222c33', '#52626b', '#cdd5d9'],
      finFill: '#414f57',
      stroke: '#161d22'
    })
  },
  {
    id: 'ca-lang-duoi-do',
    name: 'Cá Lăng Đuôi Đỏ (Redtail River Catfish)',
    rarity: 'rare',
    zone: 'Waterfall & Stones',
    times: ['dawn', 'golden', 'starlight'],
    prefersRain: true,
    minCm: 52,
    maxCm: 88,
    quote: 'đầu bẹt râu dài trấn giữ chân ghềnh thác',
    clue: 'Đặc sản ghềnh đá chân thác — đầu bẹt, râu dài vươn xa, da trơn xám đồng và đuôi chẻ đỏ cam.',
    scheduleLabel: 'Waterfall & Stones · Dawn / Golden / Starlight · Rain',
    bodyColor: 0x545e56,
    bellyColor: 0xe3dfd2,
    finColor: 0xd95638,
    glowStrength: 0.12,
    bodyScale: [1.36, 0.92, 1.10],
    fightStrength: 1.46,
    svgIllustration: fishSvg({
      arch: 'catfish',
      bodyGrad: ['#3c453e', '#768075', '#eae7dc'],
      finFill: '#df5c3d',
      stroke: '#262c27',
      manyWhiskers: true
    })
  },
  {
    id: 'ca-ngat-song',
    name: 'Cá Ngát Sông (Giant Eeltail Catfish)',
    rarity: 'rare',
    zone: 'Sanctuary Depths',
    times: ['golden', 'starlight'],
    prefersRain: true,
    minCm: 50,
    maxCm: 84,
    quote: 'đuôi dẹt lướt êm nơi vực sâu tĩnh mịch',
    clue: 'Loài cá da trơn cỡ lớn vùng vực sâu, có chùm râu mép nhạy bén và đuôi dẹt dài khỏe khoắn.',
    scheduleLabel: 'Sanctuary Depths · Golden / Starlight · Rain',
    bodyColor: 0x464e44,
    bellyColor: 0xd4d2c3,
    finColor: 0x5f695b,
    glowStrength: 0.08,
    bodyScale: [1.34, 0.84, 1.02],
    fightStrength: 1.38,
    svgIllustration: fishSvg({
      arch: 'eelcat',
      bodyGrad: ['#323830', '#667062', '#dfddd0'],
      finFill: '#5a6356',
      stroke: '#1f241e',
      manyWhiskers: true
    })
  },
  // ============================================================================
  // 12 ADDITIONAL VIETNAMESE FRESHWATER FISH SPECIES (from Điện Máy Xanh Guide!)
  // ============================================================================
  {
    id: 'ca-tai-tuong',
    name: 'Cá Tai Tượng (Giant Gourami)',
    rarity: 'rare',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'midday', 'golden'],
    minCm: 38,
    maxCm: 68,
    quote: 'đôi râu ngực mềm buông lơi dưới bóng sen già',
    clue: 'Đặc sản miền Tây thân dẹt cao trán gù, vảy lớn sẫm đồng và đôi sợi vây ngực dài uyển chuyển.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Midday / Golden',
    bodyColor: 0x4b5648,
    bellyColor: 0xe6cbb8,
    finColor: 0x8b6e52,
    stripeColor: 0x2a3228,
    glowStrength: 0.06,
    bodyScale: [1.18, 1.28, 0.84],
    fightStrength: 1.34,
    svgIllustration: fishSvg({
      arch: 'gourami',
      bodyGrad: ['#364034', '#6b7561', '#eed2bf'],
      finFill: '#8f7053',
      stroke: '#212820',
      stripes: '#242c22',
      pelvicThreads: true
    })
  },
  {
    id: 'ca-chim-trang',
    name: 'Cá Chim Trắng Nước Ngọt (Red-Bellied Pacu)',
    rarity: 'rare',
    zone: 'Deep Channel',
    times: ['midday', 'golden', 'dawn'],
    minCm: 36,
    maxCm: 64,
    quote: 'thân tròn ánh bạc, ức đỏ rực lửa phương Nam',
    clue: 'Thân dẹt cao hình thoi ánh bạc lấp lánh với vùng ức bụng và vây dưới đỏ cam rực rỡ, kéo cần cực khỏe.',
    scheduleLabel: 'Deep Channel · Dawn / Midday / Golden',
    bodyColor: 0x7b8b96,
    bellyColor: 0xf4f6f8,
    finColor: 0xe34830,
    glowStrength: 0.08,
    bodyScale: [1.14, 1.32, 0.80],
    fightStrength: 1.38,
    svgIllustration: fishSvg({
      arch: 'pomfret',
      bodyGrad: ['#526370', '#a9b8c2', '#f7f9fa'],
      finFill: '#6a7a85',
      stroke: '#2c3842',
      redBellyBlaze: true
    })
  },
  {
    id: 'ca-sac-ran',
    name: 'Cá Sặc Rằn (Snakeskin Gourami)',
    rarity: 'uncommon',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'midday', 'golden'],
    prefersRain: true,
    minCm: 16,
    maxCm: 28,
    quote: 'vân rằn óng ánh lẩn giữa thảm bèo mùa nước',
    clue: 'Thân dẹt điểm vằn xiên như da rắn cùng chấm đen gốc đuôi và đôi tơ ngực mảnh mai nhạy cảm.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Midday / Golden · Rain',
    bodyColor: 0x5c7564,
    bellyColor: 0xdce3d5,
    finColor: 0xc98b49,
    stripeColor: 0x2f3d33,
    glowStrength: 0.04,
    bodyScale: [0.88, 1.08, 0.80],
    fightStrength: 0.82,
    svgIllustration: fishSvg({
      arch: 'gourami',
      bodyGrad: ['#43594a', '#829c86', '#e6ece0'],
      finFill: '#cf914c',
      stroke: '#26332a',
      stripes: '#2b3a30',
      gillTailSpots: true,
      pelvicThreads: true
    })
  },
  {
    id: 'ca-tram-co',
    name: 'Cá Trắm Cỏ (Golden Grass Carp)',
    rarity: 'uncommon',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'midday', 'golden'],
    minCm: 48,
    maxCm: 86,
    quote: 'vảy lớn viền lục vàng lướt bên khóm cỏ sậy',
    clue: 'Thân thoi dài khỏe mạnh, vảy lớn ánh vàng đồng lục nhạt viền sẫm sắc nét, thích gặm lá non ven bờ.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Midday / Golden',
    bodyColor: 0x8d9452,
    bellyColor: 0xf4f0d8,
    finColor: 0x9b995c,
    glowStrength: 0.04,
    bodyScale: [1.34, 0.98, 1.02],
    fightStrength: 1.28,
    svgIllustration: fishSvg({
      arch: 'koi',
      bodyGrad: ['#666e34', '#aeb56e', '#f7f4e1'],
      finFill: '#989658',
      stroke: '#3c421d'
    })
  },
  {
    id: 'ca-troi-viet',
    name: 'Cá Trôi Việt (Vietnamese Mrigal Carp)',
    rarity: 'common',
    zone: 'Deep Channel',
    times: ['dawn', 'midday', 'golden'],
    minCm: 34,
    maxCm: 62,
    quote: 'vảy bạc óng ả điểm vệt trăng khuyết sau mang',
    clue: 'Thân thon dài vảy bạc sáng loáng, nổi bật với vệt vảy đen hình trăng khuyết sau nắp mang và vây dưới ửng đỏ.',
    scheduleLabel: 'Deep Channel · Dawn / Midday / Golden',
    bodyColor: 0x7c8f99,
    bellyColor: 0xf6f8fa,
    finColor: 0xd9684e,
    glowStrength: 0,
    bodyScale: [1.18, 0.98, 0.94],
    fightStrength: 1.02,
    svgIllustration: fishSvg({
      arch: 'koi',
      bodyGrad: ['#566973', '#b0c0c9', '#f9fbfc'],
      finFill: '#de6b50',
      stroke: '#2e3b42',
      axillaryMark: true,
      whiskers: true
    })
  },
  {
    id: 'ca-diec-dong',
    name: 'Cá Diếc Đồng (Silver-Gold Crucian Carp)',
    rarity: 'common',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'midday', 'golden'],
    minCm: 16,
    maxCm: 32,
    quote: 'lưng cong ánh bạc vàng nép dưới bóng hoa sen',
    clue: 'Loài cá đồng hiền hòa có lưng cao dẹt bên, vảy óng ánh bạc pha vàng nhạt và miệng nhỏ không râu.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Midday / Golden',
    bodyColor: 0x9aa38e,
    bellyColor: 0xf7f5e8,
    finColor: 0xb0ad94,
    glowStrength: 0,
    bodyScale: [0.90, 1.18, 0.86],
    fightStrength: 0.74,
    svgIllustration: fishSvg({
      arch: 'koi',
      bodyGrad: ['#737d68', '#c4ccb8', '#faf8ee'],
      finFill: '#b5b298',
      stroke: '#42483b'
    })
  },
  {
    id: 'ca-nheo-song',
    name: 'Cá Nheo Sông (Vietnamese River Sheatfish)',
    rarity: 'rare',
    zone: 'Sanctuary Depths',
    times: ['golden', 'starlight', 'dawn'],
    prefersRain: true,
    minCm: 48,
    maxCm: 88,
    quote: 'đầu rộng da vân mây săn mồi nơi đáy thẳm',
    clue: 'Sát thủ săn đêm da trơn vân cẩm thạch xám rêu, vây lưng nhỏ xíu phía trước và vây hậu môn dài tới tận đuôi.',
    scheduleLabel: 'Sanctuary Depths · Golden / Starlight / Dawn · Rain',
    bodyColor: 0x555e50,
    bellyColor: 0xe3e0cf,
    finColor: 0x677060,
    glowStrength: 0.08,
    bodyScale: [1.36, 0.86, 1.08],
    fightStrength: 1.44,
    svgIllustration: fishSvg({
      arch: 'sheatfish',
      bodyGrad: ['#394035', '#747f6d', '#eae7d8'],
      finFill: '#636c5c',
      stroke: '#232820',
      snakeBlotches: '#2a3026',
      manyWhiskers: true
    })
  },
  {
    id: 'ca-bong-tuong',
    name: 'Cá Bống Tượng (Marble Sleeper Goby)',
    rarity: 'uncommon',
    zone: 'Waterfall & Stones',
    times: ['dawn', 'golden', 'starlight'],
    minCm: 26,
    maxCm: 48,
    quote: 'vân cẩm thạch nâu vàng nằm phục bên kẽ đá',
    clue: 'Loài cá bống nước ngọt lớn nhất Việt Nam — thân tròn chắc khoác lớp hoa văn cẩm thạch nâu sẫm và vàng cát.',
    scheduleLabel: 'Waterfall & Stones · Dawn / Golden / Starlight',
    bodyColor: 0x8f754f,
    bellyColor: 0xeae0c8,
    finColor: 0x7c6240,
    glowStrength: 0.04,
    bodyScale: [1.10, 0.96, 1.04],
    fightStrength: 1.04,
    svgIllustration: fishSvg({
      arch: 'darter',
      bodyGrad: ['#695233', '#b89b6c', '#efe6d2'],
      finFill: '#826642',
      stroke: '#382a18',
      marbleBlocks: '#3d2c18'
    })
  },
  {
    id: 'ca-chach-lau',
    name: 'Cá Chạch Lấu (Fire-Spotted Spiny Eel)',
    rarity: 'uncommon',
    zone: 'Waterfall & Stones',
    times: ['golden', 'starlight', 'dawn'],
    prefersRain: true,
    minCm: 34,
    maxCm: 62,
    quote: 'mình thuôn đốm sao vàng luồn lách khe đá suối',
    clue: 'Thân thuôn dài mềm mại như lươn với chiếc mõm nhọn đặc trưng và hàng đốm hoa sao vàng rực trên nền lưng xanh rêu.',
    scheduleLabel: 'Waterfall & Stones · Golden / Starlight / Dawn · Rain',
    bodyColor: 0x3b4d44,
    bellyColor: 0xdfd8bd,
    finColor: 0x5c6e52,
    glowStrength: 0.08,
    bodyScale: [1.36, 0.78, 0.84],
    fightStrength: 1.16,
    svgIllustration: fishSvg({
      arch: 'spiny-eel',
      bodyGrad: ['#26342d', '#4f6659', '#e6dfc5'],
      finFill: '#5d7052',
      stroke: '#1a241f',
      spots: '#f2c968',
      haloSpots: '#b88c32'
    })
  },
  {
    id: 'ca-linh-non',
    name: 'Cá Linh Mùa Nước Nổi (Mekong Mud Carp)',
    rarity: 'common',
    zone: 'Shallows & Reeds',
    times: ['dawn', 'midday', 'golden'],
    prefersRain: true,
    minCm: 12,
    maxCm: 22,
    quote: 'ánh bạc trắng ngời báo tin con nước nổi tràn đồng',
    clue: 'Thân nhỏ nhắn thon gọn nhưng lấp lánh như gương bạc dưới nắng sớm, bơi theo đàn quanh ghềnh bèo và khóm sen.',
    scheduleLabel: 'Shallows & Reeds · Dawn / Midday / Golden · Rain',
    bodyColor: 0x8399a6,
    bellyColor: 0xf9fcff,
    finColor: 0xaec2cc,
    glowStrength: 0.05,
    bodyScale: [0.80, 0.92, 0.82],
    fightStrength: 0.64,
    svgIllustration: fishSvg({
      arch: 'koi',
      bodyGrad: ['#5b7382', '#c2d4de', '#ffffff'],
      finFill: '#b0c4cf',
      stroke: '#33444f'
    })
  },
  {
    id: 'ca-chot-soc',
    name: 'Cá Chốt Sọc (Striped Mystus Catfish)',
    rarity: 'common',
    zone: 'Waterfall & Stones',
    times: ['dawn', 'golden', 'starlight'],
    prefersRain: true,
    minCm: 15,
    maxCm: 26,
    quote: 'sọc đồng ánh xà cừ ríu rít quanh chân cầu gỗ',
    clue: 'Cá da trơn nhỏ nhanh nhẹn với ba dải sọc nâu đồng chạy dọc hông ánh xà cừ và chùm râu dài nhạy bén.',
    scheduleLabel: 'Waterfall & Stones · Dawn / Golden / Starlight · Rain',
    bodyColor: 0x8f8260,
    bellyColor: 0xf2eee2,
    finColor: 0x9e8f6b,
    glowStrength: 0,
    bodyScale: [0.86, 0.88, 0.90],
    fightStrength: 0.76,
    svgIllustration: fishSvg({
      arch: 'catfish',
      bodyGrad: ['#695e42', '#bfb495', '#f7f4eb'],
      finFill: '#a1926d',
      stroke: '#3d3523',
      horizStripes: '#473d26',
      manyWhiskers: true
    })
  },
  {
    id: 'ca-hu-mekong',
    name: 'Cá Hú (Mekong Pangasius)',
    rarity: 'uncommon',
    zone: 'Sanctuary Depths',
    times: ['dawn', 'golden', 'starlight'],
    minCm: 44,
    maxCm: 78,
    quote: 'lưng xanh ánh tím than, bụng trắng sữa béo tròn',
    clue: 'Họ hàng danh tiếng của cá basa nơi vực nước sâu — lưng xanh đen bóng mượt đối lập với phần bụng trắng ngần.',
    scheduleLabel: 'Sanctuary Depths · Dawn / Golden / Starlight',
    bodyColor: 0x3b4a5e,
    bellyColor: 0xf7f9fc,
    finColor: 0x7c8ea3,
    glowStrength: 0.04,
    bodyScale: [1.26, 1.08, 1.08],
    fightStrength: 1.22,
    svgIllustration: fishSvg({
      arch: 'catfish',
      bodyGrad: ['#283445', '#687b91', '#fafcfe'],
      finFill: '#7d8fa3',
      stroke: '#1b2430',
      whiskers: true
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
    wardrobe: {
      hairIndex: 6,
      topIndex: 0,
      bottomIndex: 0,
      shoesIndex: 0,
      hatIndex: 0,
      bagIndex: 0,
      eyeIndex: 0
    },
    muted: false
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const w = parsed.wardrobe;
    const isV3 = localStorage.getItem('wardrobe_v3') === '1';
    return {
      totalCaught: typeof parsed.totalCaught === 'number' ? parsed.totalCaught : 0,
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
      equippedLure: parsed.equippedLure ?? 'cork-bobber',
      equippedColorway: parsed.equippedColorway ?? 'classic-cedar',
      wardrobe: {
        hairIndex: typeof w?.hairIndex === 'number' && isV3 ? Math.max(0, w.hairIndex) : 6,
        topIndex: typeof w?.topIndex === 'number' ? Math.max(0, w.topIndex) : 0,
        bottomIndex: typeof w?.bottomIndex === 'number' ? Math.max(0, w.bottomIndex) : 0,
        shoesIndex: typeof w?.shoesIndex === 'number' ? Math.max(0, w.shoesIndex) : 0,
        hatIndex: typeof w?.hatIndex === 'number' ? Math.max(0, w.hatIndex) : 0,
        bagIndex: typeof w?.bagIndex === 'number' ? Math.max(0, w.bagIndex) : 0,
        eyeIndex: typeof w?.eyeIndex === 'number' ? Math.max(0, w.eyeIndex) : 0
      },
      muted: Boolean(parsed.muted)
    };
  } catch {
    return fallback;
  }
}

export function persistSaveState(state: SaveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    localStorage.setItem('wardrobe_v3', '1');
  } catch {
    // ignore storage quota errors
  }
}
