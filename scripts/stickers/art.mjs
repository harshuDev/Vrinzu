/*
 * Vrinzu built-in sticker artwork. Every sticker is original vector art,
 * drawn on a 200 x 200 canvas. build.mjs wraps each one with a white
 * die-cut border and a soft shadow and renders it to a transparent WebP.
 *
 * To add a sticker: add an entry below (id, name, category, keywords, svg)
 * and run `node scripts/stickers/build.mjs`.
 */

const INK = '#3b3346';
const S = `stroke="${INK}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"`;
const S3 = `stroke="${INK}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"`;

/* ---------- little helpers ---------- */
const eyes = (cx, cy, gap = 16, kind = 'dot', r = 4.2) => {
  const l = cx - gap;
  const rr = cx + gap;
  switch (kind) {
    case 'closed':
      return `<path d="M${l - 6} ${cy} q6 6 12 0 M${rr - 6} ${cy} q6 6 12 0" fill="none" ${S3}/>`;
    case 'happy':
      return `<path d="M${l - 6} ${cy + 2} q6 -8 12 0 M${rr - 6} ${cy + 2} q6 -8 12 0" fill="none" ${S3}/>`;
    case 'heart':
      return [l, rr]
        .map(
          (x) =>
            `<path d="M${x} ${cy + 6} l-6 -6 a3.6 3.6 0 1 1 6 -4.4 a3.6 3.6 0 1 1 6 4.4 z" fill="#e8505b" ${S3}/>`,
        )
        .join('');
    case 'sleepy':
      return `<path d="M${l - 6} ${cy} h12 M${rr - 6} ${cy} h12" fill="none" ${S3}/>`;
    case 'angry':
      return `<circle cx="${l}" cy="${cy + 2}" r="${r}" fill="${INK}"/><circle cx="${rr}" cy="${cy + 2}" r="${r}" fill="${INK}"/><path d="M${l - 8} ${cy - 9} l13 5 M${rr + 8} ${cy - 9} l-13 5" fill="none" ${S3}/>`;
    case 'wide':
      return `<circle cx="${l}" cy="${cy}" r="${r + 1.5}" fill="${INK}"/><circle cx="${rr}" cy="${cy}" r="${r + 1.5}" fill="${INK}"/><circle cx="${l + 1.6}" cy="${cy - 1.6}" r="1.6" fill="#fff"/><circle cx="${rr + 1.6}" cy="${cy - 1.6}" r="1.6" fill="#fff"/>`;
    default:
      return `<circle cx="${l}" cy="${cy}" r="${r}" fill="${INK}"/><circle cx="${rr}" cy="${cy}" r="${r}" fill="${INK}"/>`;
  }
};
const blush = (cx, cy, gap = 26, color = '#f59aa8') =>
  `<ellipse cx="${cx - gap}" cy="${cy}" rx="7" ry="4.5" fill="${color}" opacity=".85"/><ellipse cx="${cx + gap}" cy="${cy}" rx="7" ry="4.5" fill="${color}" opacity=".85"/>`;
const mouth = (cx, cy, kind = 'smile') => {
  switch (kind) {
    case 'open':
      return `<path d="M${cx - 9} ${cy - 2} q9 14 18 0 z" fill="#e8505b" ${S3}/>`;
    case 'big':
      return `<path d="M${cx - 13} ${cy - 3} q13 20 26 0 z" fill="#e8505b" ${S3}/>`;
    case 'frown':
      return `<path d="M${cx - 8} ${cy + 4} q8 -8 16 0" fill="none" ${S3}/>`;
    case 'o':
      return `<ellipse cx="${cx}" cy="${cy + 2}" rx="5" ry="6.5" fill="${INK}"/>`;
    case 'flat':
      return `<path d="M${cx - 6} ${cy + 1} h12" fill="none" ${S3}/>`;
    case 'cat':
      return `<path d="M${cx - 8} ${cy} q4 5 8 0 q4 5 8 0" fill="none" ${S3}/>`;
    case 'tongue':
      return `<path d="M${cx - 9} ${cy - 1} q9 9 18 0" fill="none" ${S3}/><path d="M${cx - 4} ${cy + 3} q4 9 8 0" fill="#f38fa0" ${S3}/>`;
    default:
      return `<path d="M${cx - 8} ${cy} q8 8 16 0" fill="none" ${S3}/>`;
  }
};
const face = (cx, cy, { e = 'dot', m = 'smile', b = true, gap = 16, scale = 1 } = {}) =>
  `<g transform="translate(${cx} ${cy}) scale(${scale}) translate(${-cx} ${-cy})">${eyes(cx, cy, gap, e)}${
    b ? blush(cx, cy + 9, gap + 10) : ''
  }${mouth(cx, cy + 10, m)}</g>`;
const heartPath = (cx, cy, s) =>
  `M${cx} ${cy + 30 * s} C${cx - 52 * s} ${cy - 4 * s} ${cx - 34 * s} ${cy - 48 * s} ${cx} ${cy - 22 * s} C${cx + 34 * s} ${cy - 48 * s} ${cx + 52 * s} ${cy - 4 * s} ${cx} ${cy + 30 * s} Z`;
const star = (cx, cy, R, r, n = 5, rot = -90) => {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const rad = ((rot + (i * 180) / n) * Math.PI) / 180;
    const len = i % 2 ? r : R;
    pts.push(`${(cx + len * Math.cos(rad)).toFixed(1)},${(cy + len * Math.sin(rad)).toFixed(1)}`);
  }
  return pts.join(' ');
};
const sparkle = (cx, cy, s = 1, fill = '#ffd166') =>
  `<path d="M${cx} ${cy - 14 * s} Q${cx + 2.5 * s} ${cy - 2.5 * s} ${cx + 14 * s} ${cy} Q${cx + 2.5 * s} ${cy + 2.5 * s} ${cx} ${cy + 14 * s} Q${cx - 2.5 * s} ${cy + 2.5 * s} ${cx - 14 * s} ${cy} Q${cx - 2.5 * s} ${cy - 2.5 * s} ${cx} ${cy - 14 * s} Z" fill="${fill}" ${S3}/>`;
const shine = (x, y, rot = -30, len = 14) =>
  `<path d="M${x} ${y} q${len / 2} ${-len / 3} ${len} 0" transform="rotate(${rot} ${x} ${y})" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".85"/>`;
// Long phrases are fitted to a fixed width so they never spill out of their pill.
const label = (text, { color = INK, size = 44, font = 'Fredoka', weight = 600, y = 116, fit = 0 } = {}) =>
  `<text x="100" y="${y}" text-anchor="middle" font-family="${font}" font-weight="${weight}" font-size="${size}" fill="${color}"${
    fit ? ` textLength="${fit}" lengthAdjust="spacingAndGlyphs"` : ''
  }>${text}</text>`;

/* ---------- the library ---------- */
export const CATEGORIES = [
  { id: 'cute', label: 'Cute' },
  { id: 'love', label: 'Love & Relationships' },
  { id: 'emotions', label: 'Emotions & Moods' },
  { id: 'nature', label: 'Nature & Flowers' },
  { id: 'food', label: 'Food & Coffee' },
  { id: 'travel', label: 'Travel & Adventure' },
  { id: 'celebration', label: 'Celebration' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'animals', label: 'Animals' },
  { id: 'decorative', label: 'Decorative Elements' },
  { id: 'text', label: 'Text & Quotes' },
];

export const STICKERS = [
  /* ======================= Cute ======================= */
  {
    id: 'happy-cloud',
    name: 'Happy cloud',
    category: 'cute',
    keywords: 'cloud sky smile kawaii weather',
    svg: `<path d="M48 140 a30 30 0 0 1 4 -58 a40 40 0 0 1 74 -14 a32 32 0 0 1 36 50 a24 24 0 0 1 -14 22 z" fill="#fff" ${S}/>${face(100, 108, { gap: 18 })}`,
  },
  {
    id: 'smiley-star',
    name: 'Smiley star',
    category: 'cute',
    keywords: 'star smile kawaii yellow sparkle',
    svg: `<polygon points="${star(100, 104, 78, 38)}" fill="#ffd166" ${S}/>${face(100, 108, { gap: 14 })}${shine(66, 82)}`,
  },
  {
    id: 'heart-buddy',
    name: 'Heart buddy',
    category: 'cute',
    keywords: 'heart smile kawaii pink love',
    svg: `<path d="${heartPath(100, 102, 1.55)}" fill="#f7a1b5" ${S}/>${face(100, 92, { gap: 18 })}${shine(64, 72, -40)}`,
  },
  {
    id: 'rainbow',
    name: 'Rainbow',
    category: 'cute',
    keywords: 'rainbow colours hope sky',
    svg: `<path d="M24 138 a76 76 0 0 1 152 0 h-20 a56 56 0 0 0 -112 0 z" fill="#f28b82" ${S}/><path d="M44 138 a56 56 0 0 1 112 0 h-18 a38 38 0 0 0 -76 0 z" fill="#ffd166" ${S}/><path d="M62 138 a38 38 0 0 1 76 0 h-16 a22 22 0 0 0 -44 0 z" fill="#a8e6cf" ${S}/><path d="M20 150 a16 16 0 0 1 10 -28 a20 20 0 0 1 34 6 a14 14 0 0 1 2 22 z M134 150 a14 14 0 0 1 2 -22 a20 20 0 0 1 34 -6 a16 16 0 0 1 10 28 z" fill="#fff" ${S}/>`,
  },
  {
    id: 'mushroom',
    name: 'Little mushroom',
    category: 'cute',
    keywords: 'mushroom forest cute toadstool',
    svg: `<path d="M74 118 h52 l4 40 a10 10 0 0 1 -10 10 h-40 a10 10 0 0 1 -10 -10 z" fill="#fff4e0" ${S}/>${face(100, 134, { gap: 12, b: true })}<path d="M30 112 a70 62 0 0 1 140 0 a8 8 0 0 1 -8 8 h-124 a8 8 0 0 1 -8 -8 z" fill="#f28b82" ${S}/><circle cx="72" cy="82" r="10" fill="#fff"/><circle cx="118" cy="66" r="8" fill="#fff"/><circle cx="142" cy="98" r="7" fill="#fff"/><circle cx="96" cy="102" r="6" fill="#fff"/>`,
  },
  {
    id: 'vrinzu-fish',
    name: 'Vrinzu fish',
    category: 'cute',
    keywords: 'vrinzu fish mascot logo blue',
    raster: 'fish',
  },
  {
    id: 'vrinzu-fish-winter',
    name: 'Winter fish',
    category: 'cute',
    keywords: 'vrinzu fish winter hat scarf snow mascot',
    raster: 'fishWinter',
  },

  /* ======================= Love ======================= */
  {
    id: 'heart-red',
    name: 'Red heart',
    category: 'love',
    keywords: 'heart love red romance',
    svg: `<path d="${heartPath(100, 104, 1.7)}" fill="#e8505b" ${S}/>${shine(62, 74, -40, 18)}<circle cx="58" cy="94" r="3" fill="#fff" opacity=".8"/>`,
  },
  {
    id: 'hearts-pair',
    name: 'Two hearts',
    category: 'love',
    keywords: 'hearts couple love pair pink',
    svg: `<path d="${heartPath(78, 92, 1.1)}" fill="#f7a1b5" ${S}/><path d="${heartPath(124, 116, 1.15)}" fill="#e8505b" ${S}/>${shine(56, 72, -40, 12)}${shine(104, 96, -40, 12)}`,
  },
  {
    id: 'love-letter',
    name: 'Love letter',
    category: 'love',
    keywords: 'letter envelope mail love note',
    svg: `<rect x="26" y="56" width="148" height="100" rx="10" fill="#fff4e0" ${S}/><path d="M28 62 l72 52 l72 -52" fill="none" ${S}/><path d="${heartPath(100, 116, 0.55)}" fill="#e8505b" ${S3}/>`,
  },
  {
    id: 'heart-arrow',
    name: 'Cupid arrow',
    category: 'love',
    keywords: 'heart arrow cupid crush valentine',
    svg: `<path d="M24 160 L176 44" ${S} fill="none"/><path d="M176 44 l-22 2 l8 8 z" fill="${INK}" ${S3}/><path d="M24 160 l6 -18 m-6 18 l18 -6 m-10 -4 l6 -18 m-6 18 l18 -6" fill="none" ${S3}/><path d="${heartPath(100, 104, 1.25)}" fill="#f7a1b5" ${S}/><path d="M24 160 L176 44" stroke="${INK}" stroke-width="4.5" stroke-dasharray="0 52 70 400"/>${shine(70, 82, -40)}`,
  },
  {
    id: 'rose',
    name: 'Rose',
    category: 'love',
    keywords: 'rose flower red romance love',
    svg: `<path d="M100 118 C96 140 102 158 98 180" fill="none" stroke="#5aa469" stroke-width="7" stroke-linecap="round"/><path d="M100 150 c14 -16 34 -14 40 -8 c-10 12 -26 16 -40 8 z" fill="#8fd19e" ${S3}/><path d="M100 160 c-14 -14 -32 -12 -38 -6 c10 10 24 14 38 6 z" fill="#8fd19e" ${S3}/><path d="M60 72 c0 -30 30 -44 40 -32 c10 -12 40 2 40 32 c0 28 -20 48 -40 48 c-20 0 -40 -20 -40 -48 z" fill="#e8505b" ${S}/><path d="M80 62 c8 -10 30 -10 36 4 c-4 14 -24 18 -30 6 m-10 20 c10 12 36 10 44 -6" fill="none" ${S3}/>`,
  },
  {
    id: 'heart-balloon',
    name: 'Heart balloon',
    category: 'love',
    keywords: 'heart balloon love float',
    svg: `<path d="M100 132 q-8 20 6 34 q-12 8 -4 18" fill="none" ${S3}/><path d="${heartPath(100, 90, 1.5)}" fill="#f28b82" ${S}/><path d="M94 134 h12 l-6 -8 z" fill="#f28b82" ${S3}/>${shine(64, 64, -40, 16)}`,
  },

  /* ======================= Emotions ======================= */
  ...[
    ['face-happy', 'Happy', 'happy joy smile glad good', '#ffd166', { e: 'dot', m: 'big' }],
    ['face-laughing', 'Laughing', 'laugh lol funny joy', '#ffd166', { e: 'happy', m: 'big' }],
    ['face-in-love', 'In love', 'love crush heart eyes adore', '#ffc4d0', { e: 'heart', m: 'smile' }],
    ['face-calm', 'Calm', 'calm peace relaxed content', '#bde7d6', { e: 'closed', m: 'smile' }],
    ['face-sad', 'Sad', 'sad down blue unhappy cry', '#a9c8ee', { e: 'dot', m: 'frown', tear: true }],
    ['face-angry', 'Angry', 'angry mad annoyed upset', '#f6a38a', { e: 'angry', m: 'frown', b: false }],
    ['face-sleepy', 'Sleepy', 'sleepy tired zzz rest bed', '#cfc2f3', { e: 'sleepy', m: 'o', zzz: true }],
    ['face-surprised', 'Surprised', 'surprised wow shock omg', '#ffe2a8', { e: 'wide', m: 'o' }],
    ['face-silly', 'Silly', 'silly playful tongue fun', '#ffd6a5', { e: 'happy', m: 'tongue' }],
  ].map(([id, name, keywords, fill, f]) => ({
    id,
    name,
    category: 'emotions',
    keywords,
    svg: `<circle cx="100" cy="104" r="72" fill="${fill}" ${S}/>${face(100, 96, { ...f, gap: 22, scale: 1.45 })}${
      f.tear ? `<path d="M70 112 q-8 12 0 16 q8 -4 0 -16 z" fill="#7cc0f5" ${S3}/>` : ''
    }${f.zzz ? `<text x="150" y="52" font-family="Fredoka" font-weight="600" font-size="26" fill="${INK}">z</text><text x="166" y="34" font-family="Fredoka" font-weight="600" font-size="18" fill="${INK}">z</text>` : ''}${shine(58, 66, -40)}`,
  })),

  /* ======================= Nature ======================= */
  {
    id: 'sunflower',
    name: 'Sunflower',
    category: 'nature',
    keywords: 'sunflower flower yellow summer',
    svg: `${Array.from({ length: 12 }, (_, i) => `<ellipse cx="100" cy="52" rx="13" ry="30" fill="#ffd166" ${S3} transform="rotate(${i * 30} 100 98)"/>`).join('')}<circle cx="100" cy="98" r="30" fill="#a47551" ${S}/><g fill="#7a5537">${Array.from({ length: 7 }, (_, i) => `<circle cx="${90 + (i % 3) * 10}" cy="${88 + Math.floor(i / 3) * 10}" r="2.6"/>`).join('')}</g>`,
  },
  {
    id: 'tulip',
    name: 'Tulip',
    category: 'nature',
    keywords: 'tulip flower spring pink',
    svg: `<path d="M100 110 v66" stroke="#5aa469" stroke-width="7" stroke-linecap="round"/><path d="M100 172 c-6 -30 -30 -42 -46 -38 c4 22 22 38 46 38 z" fill="#8fd19e" ${S3}/><path d="M100 160 c8 -24 28 -34 42 -30 c-6 18 -22 30 -42 30 z" fill="#8fd19e" ${S3}/><path d="M64 48 l18 18 l18 -28 l18 28 l18 -18 v40 c0 22 -16 34 -36 34 s-36 -12 -36 -34 z" fill="#f7a1b5" ${S}/>${shine(76, 80, 60, 12)}`,
  },
  {
    id: 'cherry-blossom',
    name: 'Cherry blossom',
    category: 'nature',
    keywords: 'cherry blossom sakura spring flower pink',
    svg: `${Array.from({ length: 5 }, (_, i) => `<path d="M100 100 c-22 -14 -26 -46 -10 -58 l10 8 l10 -8 c16 12 12 44 -10 58 z" fill="#ffc4d0" ${S3} transform="rotate(${i * 72} 100 100)"/>`).join('')}<circle cx="100" cy="100" r="12" fill="#ffd166" ${S3}/><g fill="#e8505b">${Array.from({ length: 5 }, (_, i) => `<circle cx="${100 + 20 * Math.cos(((i * 72 - 90) * Math.PI) / 180)}" cy="${100 + 20 * Math.sin(((i * 72 - 90) * Math.PI) / 180)}" r="2.8"/>`).join('')}</g>`,
  },
  {
    id: 'monstera',
    name: 'Leaf',
    category: 'nature',
    keywords: 'leaf monstera plant green nature',
    svg: `<path d="M100 178 v-24" stroke="#3f8a55" stroke-width="7" stroke-linecap="round"/><path d="M100 158 c-58 -6 -78 -60 -56 -112 c26 -10 48 -6 56 4 c8 -10 30 -14 56 -4 c22 52 2 106 -56 112 z" fill="#79c48c" ${S}/><path d="M100 156 V52 M100 130 l-30 -26 M100 104 l-26 -26 M100 130 l30 -26 M100 104 l26 -26 M100 78 l-14 -16 M100 78 l14 -16" fill="none" stroke="#3f8a55" stroke-width="3.5" stroke-linecap="round"/>`,
  },
  {
    id: 'cactus',
    name: 'Cactus',
    category: 'nature',
    keywords: 'cactus plant desert succulent pot',
    svg: `<path d="M84 140 V58 a16 16 0 0 1 32 0 V140 z" fill="#8fd19e" ${S}/><path d="M84 112 H64 a10 10 0 0 1 -10 -10 V84 a8 8 0 0 1 16 0 v14 h14" fill="#8fd19e" ${S}/><path d="M116 98 h20 a10 10 0 0 0 10 -10 V70 a8 8 0 0 0 -16 0 v14 h-14" fill="#8fd19e" ${S}/>${face(100, 82, { gap: 8, scale: 0.8 })}<path d="M62 136 h76 l-10 42 h-56 z" fill="#f6a38a" ${S}/><path d="M58 136 h84" ${S}/><circle cx="100" cy="44" r="7" fill="#f7a1b5" ${S3}/>`,
  },
  {
    id: 'sun',
    name: 'Sunshine',
    category: 'nature',
    keywords: 'sun sunny summer weather warm',
    svg: `${Array.from({ length: 10 }, (_, i) => `<path d="M100 18 l9 22 h-18 z" fill="#ffb24d" ${S3} transform="rotate(${i * 36} 100 100)"/>`).join('')}<circle cx="100" cy="100" r="48" fill="#ffd166" ${S}/>${face(100, 96, { gap: 16 })}`,
  },
  {
    id: 'moon-stars',
    name: 'Moon & stars',
    category: 'nature',
    keywords: 'moon night stars sleep dream',
    svg: `<path d="M118 28 a70 70 0 1 0 54 112 a56 56 0 0 1 -54 -112 z" fill="#ffe2a8" ${S}/>${face(82, 108, { e: 'closed', gap: 12 })}<polygon points="${star(152, 44, 14, 6)}" fill="#ffd166" ${S3}/><polygon points="${star(170, 86, 9, 4)}" fill="#ffd166" ${S3}/>`,
  },
  {
    id: 'rain-cloud',
    name: 'Rainy day',
    category: 'nature',
    keywords: 'rain cloud weather rainy drops',
    svg: `<path d="M50 118 a26 26 0 0 1 2 -52 a36 36 0 0 1 66 -10 a28 28 0 0 1 32 44 a20 20 0 0 1 -12 18 z" fill="#dbe4f7" ${S}/>${face(100, 92, { gap: 16, e: 'closed', m: 'flat' })}${[60, 92, 124]
      .map((x, i) => `<path d="M${x} ${136 + (i % 2) * 12} q-8 12 0 16 q8 -4 0 -16 z" fill="#7cc0f5" ${S3}/>`)
      .join('')}`,
  },

  /* ======================= Food & Coffee ======================= */
  {
    id: 'coffee-cup',
    name: 'Coffee',
    category: 'food',
    keywords: 'coffee latte cup cafe morning tea',
    svg: `<path d="M78 46 q-8 -12 0 -22 m22 22 q-8 -12 0 -22 m22 22 q-8 -12 0 -22" fill="none" ${S3}/><path d="M146 92 h10 a18 18 0 0 1 0 36 h-14" fill="none" ${S}/><path d="M46 70 h104 l-8 78 a18 18 0 0 1 -18 16 h-52 a18 18 0 0 1 -18 -16 z" fill="#fff4e0" ${S}/><path d="M50 100 h96" ${S3}/><path d="M50 100 h96 l-5 48 a16 16 0 0 1 -16 14 h-54 a16 16 0 0 1 -16 -14 z" fill="#c8956b"/><path d="M46 70 h104 l-8 78 a18 18 0 0 1 -18 16 h-52 a18 18 0 0 1 -18 -16 z" fill="none" ${S}/>${face(98, 124, { gap: 14 })}<path d="M30 168 h140" ${S}/>`,
  },
  {
    id: 'boba',
    name: 'Bubble tea',
    category: 'food',
    keywords: 'boba bubble tea milk tea drink',
    svg: `<path d="M116 22 l-10 50" stroke="#f28b82" stroke-width="10" stroke-linecap="round"/><path d="M116 22 l-10 50" fill="none" ${S3}/><path d="M56 62 h88 l-12 106 a10 10 0 0 1 -10 8 h-44 a10 10 0 0 1 -10 -8 z" fill="#f1dcc0" ${S}/><path d="M50 62 a50 18 0 0 1 100 0 z" fill="#fff" ${S}/><g fill="${INK}">${[[78, 150], [96, 158], [114, 150], [88, 140], [106, 142], [120, 162], [74, 162]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.5"/>`).join('')}</g>${face(100, 96, { gap: 14 })}`,
  },
  {
    id: 'croissant',
    name: 'Croissant',
    category: 'food',
    keywords: 'croissant bakery breakfast pastry french',
    svg: `${[
      [30, 124, 16, 24, -60],
      [170, 124, 16, 24, 60],
      [56, 102, 22, 32, -40],
      [144, 102, 22, 32, 40],
    ]
      .map(([x, y, rx, ry, r]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#f4b860" ${S} transform="rotate(${r} ${x} ${y})"/>`)
      .join('')}<ellipse cx="100" cy="94" rx="32" ry="40" fill="#f6c27a" ${S}/><path d="M86 66 q14 10 28 0 M84 118 q16 10 32 0" fill="none" stroke="#c8833c" stroke-width="3.5" stroke-linecap="round"/>${face(100, 90, { gap: 12, scale: 0.85 })}`,
  },
  {
    id: 'cake-slice',
    name: 'Cake slice',
    category: 'food',
    keywords: 'cake slice dessert sweet treat',
    svg: `<path d="M30 112 l120 -50 l20 46 v50 h-140 z" fill="#fff4e0" ${S}/><path d="M30 112 h140 v12 h-140 z" fill="#f7a1b5" ${S3}/><path d="M30 140 h140" stroke="#f7a1b5" stroke-width="8"/><path d="M30 112 l120 -50 l20 46 v50 h-140 z" fill="none" ${S}/><path d="M30 112 l120 -50 l20 46 z" fill="#ffc4d0" ${S}/><circle cx="150" cy="52" r="12" fill="#e8505b" ${S3}/><path d="M150 40 q4 -10 12 -12" fill="none" ${S3}/>`,
  },
  {
    id: 'donut',
    name: 'Donut',
    category: 'food',
    keywords: 'donut doughnut sweet sprinkles treat',
    svg: `<circle cx="100" cy="104" r="70" fill="#e0a96d" ${S}/><path d="M38 92 a64 60 0 0 1 124 0 q-8 14 -16 6 q-10 16 -20 2 q-12 14 -22 0 q-10 14 -20 0 q-12 14 -22 0 q-10 10 -16 2 q-6 8 -8 -10 z" fill="#f7a1b5" ${S3}/><circle cx="100" cy="100" r="18" fill="#fff" ${S}/>${[[70, 74, '#7cc0f5', 20], [124, 70, '#ffd166', -30], [140, 92, '#8fd19e', 60], [60, 100, '#fff', -50], [98, 62, '#c9b6f2', 10]].map(([x, y, c, r]) => `<rect x="${x - 7}" y="${y - 3}" width="14" height="6" rx="3" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`).join('')}`,
  },
  {
    id: 'strawberry',
    name: 'Strawberry',
    category: 'food',
    keywords: 'strawberry fruit berry red summer',
    svg: `<path d="M100 178 c-44 -20 -68 -60 -58 -94 c8 -24 34 -30 58 -20 c24 -10 50 -4 58 20 c10 34 -14 74 -58 94 z" fill="#e8505b" ${S}/><path d="M64 60 l20 10 l16 -22 l16 22 l20 -10 l-8 20 h-56 z" fill="#5aa469" ${S3}/>${face(100, 108, { gap: 16 })}<g fill="#ffd166">${[[72, 92], [128, 94], [70, 130], [130, 132], [100, 156], [86, 76], [116, 78]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2.4" ry="3.6"/>`).join('')}</g>`,
  },
  {
    id: 'ice-cream',
    name: 'Ice cream',
    category: 'food',
    keywords: 'ice cream cone summer dessert sweet',
    svg: `<path d="M66 100 l34 80 l34 -80 z" fill="#f4b860" ${S}/><path d="M76 112 l42 30 M84 104 l40 30 M96 146 l22 -38 M84 130 l30 -30" fill="none" stroke="#c8833c" stroke-width="3"/><circle cx="100" cy="64" r="34" fill="#f7a1b5" ${S}/><path d="M60 98 q10 -12 20 0 q10 -12 20 0 q10 -12 20 0 q10 -12 20 0 v8 h-80 z" fill="#f7a1b5" ${S3}/><circle cx="100" cy="28" r="10" fill="#e8505b" ${S3}/>${face(100, 66, { gap: 12, scale: 0.9 })}`,
  },

  /* ======================= Travel ======================= */
  {
    id: 'airplane',
    name: 'Airplane',
    category: 'travel',
    keywords: 'airplane plane flight trip travel holiday',
    svg: `<path d="M24 118 q0 -14 16 -14 h96 l26 -34 h14 l-12 34 h8 a12 12 0 0 1 0 24 h-132 q-16 0 -16 -10 z" fill="#fff" ${S}/><path d="M88 104 l-20 -38 h18 l40 38 z M90 128 l-18 32 h18 l36 -32 z" fill="#9ccff0" ${S}/>${[60, 82, 104, 126].map((x) => `<circle cx="${x}" cy="114" r="4.5" fill="#9ccff0" ${S3}/>`).join('')}<path d="M10 150 q20 -8 40 0 M140 56 q16 -6 32 0" fill="none" stroke="#9ccff0" stroke-width="4" stroke-linecap="round"/>`,
  },
  {
    id: 'suitcase',
    name: 'Suitcase',
    category: 'travel',
    keywords: 'suitcase luggage trip travel holiday packing',
    svg: `<path d="M78 60 v-14 a8 8 0 0 1 8 -8 h28 a8 8 0 0 1 8 8 v14" fill="none" ${S}/><rect x="40" y="60" width="120" height="100" rx="16" fill="#f6a38a" ${S}/><path d="M72 60 v100 M128 60 v100" ${S3}/><rect x="86" y="90" width="28" height="18" rx="4" fill="#ffd166" ${S3}/><circle cx="62" cy="168" r="7" fill="${INK}"/><circle cx="138" cy="168" r="7" fill="${INK}"/><path d="${heartPath(146, 80, 0.28)}" fill="#fff"/>`,
  },
  {
    id: 'map-pin',
    name: 'Map pin',
    category: 'travel',
    keywords: 'map pin location place travel here',
    svg: `<ellipse cx="100" cy="170" rx="44" ry="10" fill="#a8e6cf" ${S3}/><path d="M100 170 c-36 -44 -56 -72 -56 -98 a56 56 0 0 1 112 0 c0 26 -20 54 -56 98 z" fill="#e8505b" ${S}/><circle cx="100" cy="72" r="22" fill="#fff" ${S}/>${shine(64, 50, -50, 14)}`,
  },
  {
    id: 'camera',
    name: 'Camera',
    category: 'travel',
    keywords: 'camera photo picture memories travel',
    svg: `<path d="M60 62 l10 -18 h40 l10 18" fill="#c9b6f2" ${S}/><rect x="24" y="60" width="152" height="104" rx="18" fill="#c9b6f2" ${S}/><circle cx="100" cy="112" r="36" fill="#fff" ${S}/><circle cx="100" cy="112" r="22" fill="#7d8bd6" ${S3}/><circle cx="92" cy="104" r="6" fill="#fff"/><rect x="138" y="74" width="22" height="12" rx="4" fill="#ffd166" ${S3}/><circle cx="44" cy="80" r="5" fill="${INK}"/>`,
  },
  {
    id: 'mountains',
    name: 'Mountains',
    category: 'travel',
    keywords: 'mountains hiking adventure outdoors nature',
    svg: `<circle cx="144" cy="54" r="20" fill="#ffd166" ${S3}/><path d="M16 160 l58 -92 l40 60 l22 -30 l48 62 z" fill="#8fb3d9" ${S}/><path d="M74 68 l-16 26 l10 -4 l8 8 l8 -10 l8 6 z M136 98 l-10 13 l10 -2 l6 6 l6 -6 z" fill="#fff" ${S3}/><path d="M12 162 h176" ${S}/>`,
  },
  {
    id: 'compass',
    name: 'Compass',
    category: 'travel',
    keywords: 'compass explore direction adventure north',
    svg: `<circle cx="100" cy="104" r="70" fill="#ffd166" ${S}/><circle cx="100" cy="104" r="54" fill="#fff4e0" ${S}/><path d="M100 60 l14 44 h-28 z" fill="#e8505b" ${S3}/><path d="M100 148 l14 -44 h-28 z" fill="#fff" ${S3}/><circle cx="100" cy="104" r="6" fill="${INK}"/><path d="M100 26 v8 M100 174 v8 M22 104 h8 M170 104 h8" ${S3}/>`,
  },
  {
    id: 'hot-air-balloon',
    name: 'Hot air balloon',
    category: 'travel',
    keywords: 'hot air balloon sky adventure fly',
    svg: `<path d="M100 22 c-40 0 -62 30 -62 58 c0 30 32 50 46 72 h32 c14 -22 46 -42 46 -72 c0 -28 -22 -58 -62 -58 z" fill="#f28b82" ${S}/><path d="M100 22 c-16 18 -22 48 -16 130 M100 22 c16 18 22 48 16 130" fill="#ffd166" ${S3}/><path d="M100 22 c-40 0 -62 30 -62 58 c0 30 32 50 46 72 h32 c14 -22 46 -42 46 -72 c0 -28 -22 -58 -62 -58 z" fill="none" ${S}/><path d="M86 152 l-2 14 M114 152 l2 14" ${S3}/><rect x="80" y="164" width="40" height="20" rx="4" fill="#c8956b" ${S}/>`,
  },

  /* ======================= Celebration ======================= */
  {
    id: 'balloons',
    name: 'Balloons',
    category: 'celebration',
    keywords: 'balloons party birthday celebrate fun',
    svg: `<path d="M70 110 q6 30 28 60 M130 104 q-4 34 -30 66 M100 96 v74" fill="none" ${S3}/><ellipse cx="70" cy="76" rx="32" ry="38" fill="#7cc0f5" ${S}/><ellipse cx="130" cy="70" rx="32" ry="38" fill="#f7a1b5" ${S}/><ellipse cx="100" cy="58" rx="30" ry="36" fill="#ffd166" ${S}/>${shine(52, 60, -60)}${shine(112, 52, -60)}${shine(84, 40, -60)}`,
  },
  {
    id: 'gift',
    name: 'Gift',
    category: 'celebration',
    keywords: 'gift present birthday surprise party',
    svg: `<rect x="40" y="80" width="120" height="92" rx="10" fill="#c9b6f2" ${S}/><rect x="32" y="62" width="136" height="28" rx="8" fill="#a5afe6" ${S}/><path d="M100 62 v110" stroke="#f28b82" stroke-width="16"/><path d="M92 62 v110 M108 62 v110" ${S3}/><path d="M100 62 c-30 -36 -54 -12 -30 0 z M100 62 c30 -36 54 -12 30 0 z" fill="#f28b82" ${S}/>`,
  },
  {
    id: 'party-hat',
    name: 'Party hat',
    category: 'celebration',
    keywords: 'party hat birthday celebrate',
    svg: `<path d="M100 28 l52 136 h-104 z" fill="#ffd166" ${S}/><path d="M80 82 l30 22 M68 116 l50 34 M90 56 l16 12" stroke="#f28b82" stroke-width="9" stroke-linecap="round"/><path d="M100 28 l52 136 h-104 z" fill="none" ${S}/><circle cx="100" cy="26" r="12" fill="#f7a1b5" ${S3}/><path d="M40 164 q15 -10 30 0 q15 -10 30 0 q15 -10 30 0 q15 -10 30 0" fill="none" ${S}/>`,
  },
  {
    id: 'confetti',
    name: 'Confetti',
    category: 'celebration',
    keywords: 'confetti party popper celebrate yay',
    svg: `<path d="M34 170 l40 -100 l60 60 z" fill="#f6a38a" ${S}/><path d="M54 120 l40 28 M64 94 l50 40" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M34 170 l40 -100 l60 60 z" fill="none" ${S}/>${[[110, 50, '#ffd166'], [146, 40, '#7cc0f5'], [160, 82, '#f7a1b5'], [126, 90, '#8fd19e'], [92, 34, '#c9b6f2']].map(([x, y, c], i) => `<rect x="${x - 6}" y="${y - 3}" width="12" height="6" rx="3" fill="${c}" ${S3} transform="rotate(${i * 37} ${x} ${y})"/>`).join('')}${sparkle(170, 130, 0.8)}${sparkle(84, 22, 0.6, '#f7a1b5')}`,
  },
  {
    id: 'birthday-cake',
    name: 'Birthday cake',
    category: 'celebration',
    keywords: 'birthday cake candles celebrate party',
    svg: `<rect x="40" y="96" width="120" height="70" rx="10" fill="#fff4e0" ${S}/><path d="M40 110 q10 14 20 0 q10 14 20 0 q10 14 20 0 q10 14 20 0 q10 14 20 0 q10 14 20 0 v-14 h-120 z" fill="#f7a1b5" ${S3}/><path d="M30 166 h140" ${S}/>${[70, 100, 130].map((x) => `<rect x="${x - 5}" y="66" width="10" height="30" rx="3" fill="#a5afe6" ${S3}/><path d="M${x} 46 q-8 10 0 16 q8 -6 0 -16 z" fill="#ffb24d" ${S3}/>`).join('')}`,
  },
  {
    id: 'firework',
    name: 'Fireworks',
    category: 'celebration',
    keywords: 'fireworks new year celebrate sparkle night',
    svg: `${Array.from({ length: 12 }, (_, i) => `<path d="M100 100 L100 ${i % 2 ? 46 : 30}" stroke="${['#f28b82', '#ffd166', '#7cc0f5', '#c9b6f2'][i % 4]}" stroke-width="8" stroke-linecap="round" transform="rotate(${i * 30} 100 100)"/><circle cx="100" cy="${i % 2 ? 40 : 24}" r="5" fill="${['#f28b82', '#ffd166', '#7cc0f5', '#c9b6f2'][i % 4]}" transform="rotate(${i * 30} 100 100)"/>`).join('')}<circle cx="100" cy="100" r="14" fill="#fff" ${S3}/>${sparkle(166, 158, 0.7)}${sparkle(30, 160, 0.55, '#f7a1b5')}`,
  },

  /* ======================= Lifestyle ======================= */
  {
    id: 'books',
    name: 'Books',
    category: 'lifestyle',
    keywords: 'books reading study library',
    svg: `<rect x="34" y="132" width="132" height="30" rx="6" fill="#a5afe6" ${S}/><rect x="44" y="102" width="114" height="30" rx="6" fill="#f6a38a" ${S}/><rect x="38" y="72" width="120" height="30" rx="6" fill="#8fd19e" ${S}/><path d="M52 72 v30 M146 102 v30 M50 132 v30" ${S3}/><path d="M80 72 c0 -30 30 -40 46 -36 c-16 6 -26 20 -26 36 z" fill="#ffd166" ${S3}/>`,
  },
  {
    id: 'headphones',
    name: 'Headphones',
    category: 'lifestyle',
    keywords: 'headphones music listen song playlist',
    svg: `<path d="M38 118 v-20 a62 62 0 0 1 124 0 v20" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M38 118 v-20 a62 62 0 0 1 124 0 v20" fill="none" stroke="#c9b6f2" stroke-width="5" stroke-linecap="round"/><rect x="26" y="106" width="36" height="58" rx="14" fill="#f7a1b5" ${S}/><rect x="138" y="106" width="36" height="58" rx="14" fill="#f7a1b5" ${S}/><path d="M84 92 v34 a8 8 0 1 1 -6 -8 M84 92 l24 -6 v30 a8 8 0 1 1 -6 -8" fill="none" ${S3}/>`,
  },
  {
    id: 'potted-plant',
    name: 'Potted plant',
    category: 'lifestyle',
    keywords: 'plant pot home green leaves',
    svg: `<path d="M100 118 c-6 -30 -36 -50 -56 -46 c4 26 30 44 56 46 z" fill="#8fd19e" ${S}/><path d="M100 118 c6 -34 36 -58 58 -52 c-6 30 -32 50 -58 52 z" fill="#79c48c" ${S}/><path d="M100 118 c-4 -36 8 -70 0 -92 c-14 24 -14 62 0 92 z" fill="#8fd19e" ${S}/><path d="M60 118 h80 l-12 54 h-56 z" fill="#f6a38a" ${S}/>${face(100, 140, { gap: 12, scale: 0.85 })}`,
  },
  {
    id: 'candle',
    name: 'Candle',
    category: 'lifestyle',
    keywords: 'candle cozy hygge relax calm',
    svg: `<path d="M100 26 q-20 26 0 44 q20 -18 0 -44 z" fill="#ffb24d" ${S}/><path d="M100 46 q-8 10 0 18 q8 -8 0 -18 z" fill="#ffd166"/><path d="M100 70 v12" ${S3}/><rect x="62" y="82" width="76" height="90" rx="12" fill="#fff4e0" ${S}/><path d="M62 104 h76" stroke="#c9b6f2" stroke-width="10"/><rect x="62" y="82" width="76" height="90" rx="12" fill="none" ${S}/>`,
  },
  {
    id: 'laptop',
    name: 'Laptop',
    category: 'lifestyle',
    keywords: 'laptop work study computer',
    svg: `<rect x="42" y="50" width="116" height="80" rx="10" fill="#dbe4f7" ${S}/><rect x="54" y="62" width="92" height="56" rx="4" fill="#fff" ${S3}/>${face(100, 84, { gap: 14 })}<path d="M24 140 h152 l-10 18 h-132 z" fill="#a5afe6" ${S}/>`,
  },
  {
    id: 'journal-pen',
    name: 'Journal & pen',
    category: 'lifestyle',
    keywords: 'journal diary notebook pen writing',
    svg: `<rect x="44" y="30" width="100" height="140" rx="10" fill="#f7a1b5" ${S}/><path d="M60 30 v140" ${S3}/><rect x="72" y="54" width="56" height="26" rx="5" fill="#fff" ${S3}/><path d="M152 46 l16 6 l-36 106 l-14 8 l-2 -16 z" fill="#ffd166" ${S}/><path d="M118 150 l14 6" ${S3}/>`,
  },
  {
    id: 'self-care-bath',
    name: 'Bath time',
    category: 'lifestyle',
    keywords: 'bath relax self care bubbles spa',
    svg: `<path d="M24 100 h152 v18 a46 46 0 0 1 -46 46 h-60 a46 46 0 0 1 -46 -46 z" fill="#fff" ${S}/><path d="M50 164 l-6 14 M150 164 l6 14" ${S}/>${[[52, 92, 16], [80, 82, 20], [114, 86, 16], [140, 92, 14]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#dbe4f7" ${S3}/>`).join('')}<circle cx="70" cy="40" r="10" fill="#dbe4f7" ${S3}/><circle cx="96" cy="50" r="7" fill="#dbe4f7" ${S3}/><path d="M150 100 c0 -14 18 -20 22 -8 l-8 8 z" fill="#ffd166" ${S3}/>`,
  },

  /* ======================= Animals ======================= */
  {
    id: 'cat',
    name: 'Cat',
    category: 'animals',
    keywords: 'cat kitty kitten pet meow',
    svg: `<path d="M38 70 l6 -46 l36 28 M162 70 l-6 -46 l-36 28" fill="#f4b860" ${S}/><ellipse cx="100" cy="104" rx="70" ry="60" fill="#f4b860" ${S}/><path d="M48 36 l2 18 l14 -6 z M152 36 l-2 18 l-14 -6 z" fill="#f7a1b5"/>${face(100, 100, { gap: 24, m: 'cat' })}<path d="M30 104 h-18 M30 114 l-16 6 M170 104 h18 M170 114 l16 6" ${S3}/><path d="M84 52 l4 12 M100 48 v14 M116 52 l-4 12" ${S3}/>`,
  },
  {
    id: 'dog',
    name: 'Puppy',
    category: 'animals',
    keywords: 'dog puppy pet woof doggo',
    svg: `<ellipse cx="100" cy="108" rx="64" ry="58" fill="#fff4e0" ${S}/><path d="M42 70 c-24 6 -26 54 -8 66 c14 -6 20 -40 8 -66 z M158 70 c24 6 26 54 8 66 c-14 -6 -20 -40 -8 -66 z" fill="#a47551" ${S}/><ellipse cx="124" cy="90" rx="16" ry="14" fill="#d9b89a"/>${face(100, 100, { gap: 22, m: 'tongue' })}<ellipse cx="100" cy="108" rx="9" ry="6" fill="${INK}"/>`,
  },
  {
    id: 'bunny',
    name: 'Bunny',
    category: 'animals',
    keywords: 'bunny rabbit easter cute',
    svg: `<rect x="56" y="14" width="30" height="76" rx="15" fill="#fff" ${S}/><rect x="114" y="14" width="30" height="76" rx="15" fill="#fff" ${S}/><rect x="64" y="26" width="14" height="52" rx="7" fill="#f7a1b5"/><rect x="122" y="26" width="14" height="52" rx="7" fill="#f7a1b5"/><ellipse cx="100" cy="124" rx="62" ry="52" fill="#fff" ${S}/>${face(100, 120, { gap: 20 })}`,
  },
  {
    id: 'bear',
    name: 'Little bear',
    category: 'animals',
    keywords: 'bear teddy cute brown',
    svg: `<circle cx="50" cy="60" r="22" fill="#c8956b" ${S}/><circle cx="150" cy="60" r="22" fill="#c8956b" ${S}/><circle cx="50" cy="60" r="10" fill="#f7a1b5"/><circle cx="150" cy="60" r="10" fill="#f7a1b5"/><circle cx="100" cy="108" r="66" fill="#c8956b" ${S}/><ellipse cx="100" cy="124" rx="28" ry="22" fill="#f1dcc0" ${S3}/>${eyes(100, 98, 26)}<ellipse cx="100" cy="116" rx="8" ry="6" fill="${INK}"/>${mouth(100, 124, 'cat')}${blush(100, 112, 40)}`,
  },
  {
    id: 'duck',
    name: 'Duckling',
    category: 'animals',
    keywords: 'duck duckling bird yellow',
    svg: `<path d="M40 128 c0 -30 26 -36 44 -30 c-8 -50 70 -60 74 -10 c2 22 -10 30 -16 34 c26 2 30 50 -16 52 h-54 c-22 0 -32 -20 -32 -46 z" fill="#ffd166" ${S}/><path d="M152 92 c14 -2 26 4 28 10 c-10 6 -22 6 -30 2 z" fill="#ffb24d" ${S3}/>${eyes(128, 78, 0)}<ellipse cx="132" cy="94" rx="7" ry="4.5" fill="#f59aa8" opacity=".85"/><path d="M64 128 q18 18 40 0" fill="none" ${S3}/>`,
  },
  {
    id: 'frog',
    name: 'Froggy',
    category: 'animals',
    keywords: 'frog green pond cute',
    svg: `<circle cx="64" cy="64" r="24" fill="#8fd19e" ${S}/><circle cx="136" cy="64" r="24" fill="#8fd19e" ${S}/><ellipse cx="100" cy="116" rx="72" ry="54" fill="#8fd19e" ${S}/><circle cx="64" cy="62" r="11" fill="#fff" ${S3}/><circle cx="136" cy="62" r="11" fill="#fff" ${S3}/><circle cx="66" cy="62" r="5" fill="${INK}"/><circle cx="138" cy="62" r="5" fill="${INK}"/><path d="M62 118 q38 30 76 0" fill="none" ${S3}/>${blush(100, 110, 50)}`,
  },
  {
    id: 'butterfly',
    name: 'Butterfly',
    category: 'animals',
    keywords: 'butterfly spring garden wings',
    svg: `<path d="M100 96 c-20 -50 -66 -62 -76 -38 c-8 22 22 46 76 38 z M100 96 c20 -50 66 -62 76 -38 c8 22 -22 46 -76 38 z" fill="#c9b6f2" ${S}/><path d="M100 104 c-14 34 -50 46 -60 30 c-8 -14 16 -32 60 -30 z M100 104 c14 34 50 46 60 30 c8 -14 -16 -32 -60 -30 z" fill="#f7a1b5" ${S}/><ellipse cx="100" cy="102" rx="9" ry="34" fill="${INK}"/><path d="M96 70 q-8 -20 -20 -24 M104 70 q8 -20 20 -24" fill="none" ${S3}/><circle cx="54" cy="66" r="7" fill="#fff" opacity=".8"/><circle cx="146" cy="66" r="7" fill="#fff" opacity=".8"/>`,
  },
  {
    id: 'penguin',
    name: 'Penguin',
    category: 'animals',
    keywords: 'penguin winter snow cold cute',
    svg: `<ellipse cx="100" cy="108" rx="58" ry="70" fill="#4f5fb6" ${S}/><ellipse cx="100" cy="120" rx="40" ry="52" fill="#fff" ${S3}/><path d="M44 108 c-16 10 -18 30 -8 36 c10 -10 12 -22 8 -36 z M156 108 c16 10 18 30 8 36 c-10 -10 -12 -22 -8 -36 z" fill="#4f5fb6" ${S3}/>${eyes(100, 82, 16)}<path d="M92 92 l8 10 l8 -10 z" fill="#ffb24d" ${S3}/>${blush(100, 100, 28)}<path d="M76 176 l-12 4 h22 z M124 176 l12 4 h-22 z" fill="#ffb24d" ${S3}/>`,
  },

  /* ======================= Decorative ======================= */
  {
    id: 'sparkles',
    name: 'Sparkles',
    category: 'decorative',
    keywords: 'sparkle sparkles shine magic stars',
    svg: `${sparkle(88, 104, 4.2)}${sparkle(152, 54, 1.8, '#f7a1b5')}${sparkle(150, 150, 1.3, '#7cc0f5')}`,
  },
  {
    id: 'gold-star',
    name: 'Gold star',
    category: 'decorative',
    keywords: 'star gold achievement reward good',
    svg: `<polygon points="${star(100, 104, 80, 36)}" fill="#ffd166" ${S}/><polygon points="${star(100, 104, 56, 26)}" fill="#ffe2a8"/>${shine(70, 76, -30)}`,
  },
  {
    id: 'washi-pink',
    name: 'Washi tape (pink)',
    category: 'decorative',
    keywords: 'washi tape pink stripes scrapbook',
    svg: `<g transform="rotate(-12 100 100)"><path d="M14 74 l6 8 l-6 8 l6 8 l-6 8 l6 8 l-6 8 h172 l-6 -8 l6 -8 l-6 -8 l6 -8 l-6 -8 l6 -8 z" fill="#f7c6d0" ${S3}/>${Array.from({ length: 10 }, (_, i) => `<path d="M${28 + i * 16} 74 l-10 48" stroke="#fff" stroke-width="6" opacity=".7"/>`).join('')}<path d="M14 74 l6 8 l-6 8 l6 8 l-6 8 l6 8 l-6 8 h172 l-6 -8 l6 -8 l-6 -8 l6 -8 l-6 -8 l6 -8 z" fill="none" ${S3}/></g>`,
  },
  {
    id: 'washi-mint',
    name: 'Washi tape (mint)',
    category: 'decorative',
    keywords: 'washi tape mint dots scrapbook',
    svg: `<g transform="rotate(8 100 100)"><path d="M14 76 l6 8 l-6 8 l6 8 l-6 8 l6 8 h172 l-6 -8 l6 -8 l-6 -8 l6 -8 l-6 -8 z" fill="#bde7d6" ${S3}/>${Array.from({ length: 9 }, (_, i) => `<circle cx="${30 + i * 18}" cy="${i % 2 ? 90 : 104}" r="4" fill="#fff"/>`).join('')}</g>`,
  },
  {
    id: 'ribbon-bow',
    name: 'Ribbon bow',
    category: 'decorative',
    keywords: 'ribbon bow pretty gift decoration',
    svg: `<path d="M100 96 l-24 80 l-14 -12 l-12 8 l26 -78 z M100 96 l24 80 l14 -12 l12 8 l-26 -78 z" fill="#e8505b" ${S}/><path d="M100 96 c-30 -46 -82 -40 -74 -8 c6 26 50 26 74 8 z M100 96 c30 -46 82 -40 74 -8 c-6 26 -50 26 -74 8 z" fill="#f28b82" ${S}/><rect x="88" y="82" width="24" height="28" rx="8" fill="#e8505b" ${S}/>`,
  },
  {
    id: 'label-scallop',
    name: 'Blank label',
    category: 'decorative',
    keywords: 'label tag blank scallop frame note',
    svg: `<path d="${Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2;
      const r = 78;
      return `${i ? 'L' : 'M'}${(100 + r * Math.cos(a)).toFixed(1)} ${(100 + r * 0.62 * Math.sin(a)).toFixed(1)}`;
    }).join(' ')} Z" fill="#fff4e0" stroke="#fff4e0" stroke-width="22" stroke-linejoin="round"/><ellipse cx="100" cy="100" rx="80" ry="52" fill="none" stroke="#f6a38a" stroke-width="4" stroke-dasharray="6 7"/>`,
  },
  {
    id: 'paperclip',
    name: 'Paperclip',
    category: 'decorative',
    keywords: 'paperclip clip office scrapbook',
    svg: `<path d="M120 46 v94 a20 20 0 0 1 -40 0 v-104 a28 28 0 0 1 56 0 v100" fill="none" stroke="${INK}" stroke-width="14" stroke-linecap="round" transform="rotate(20 100 100)"/><path d="M120 46 v94 a20 20 0 0 1 -40 0 v-104 a28 28 0 0 1 56 0 v100" fill="none" stroke="#a5afe6" stroke-width="7" stroke-linecap="round" transform="rotate(20 100 100)"/>`,
  },
  {
    id: 'doodle-arrow',
    name: 'Doodle arrow',
    category: 'decorative',
    keywords: 'arrow doodle point hand drawn',
    svg: `<path d="M26 150 c30 -10 40 -50 70 -56 c24 -4 30 26 8 26 c-20 0 -10 -40 30 -56 c12 -4 26 -6 38 -4" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M152 46 l22 14 l-24 10" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  {
    id: 'doodle-flower',
    name: 'Doodle flower',
    category: 'decorative',
    keywords: 'flower doodle hand drawn daisy',
    svg: `${Array.from({ length: 6 }, (_, i) => `<ellipse cx="100" cy="62" rx="20" ry="32" fill="#fff" ${S} transform="rotate(${i * 60} 100 100)"/>`).join('')}<circle cx="100" cy="100" r="20" fill="#ffd166" ${S}/>`,
  },

  /* ======================= Text & Quotes ======================= */
  ...[
    ['text-today', 'Today', 'today date day', 'Today', '#ffd166', 'Fredoka', 56],
    ['text-good-vibes', 'Good vibes', 'good vibes positive happy', 'good vibes', '#bde7d6', 'Caveat', 52],
    ['text-thank-you', 'Thank you', 'thank you thanks grateful gratitude', 'thank you', '#ffc4d0', 'Caveat', 54],
    ['text-me-time', 'Me time', 'me time self care relax', 'me time', '#cfc2f3', 'Fredoka', 44],
    ['text-hello', 'Hello!', 'hello hi greeting', 'Hello!', '#9ccff0', 'Fredoka', 50],
    ['text-love-you', 'Love you', 'love you romance heart', 'love you', '#f7a1b5', 'Caveat', 56],
    ['text-self-care', 'Self care', 'self care wellness rest', 'self care', '#a8e6cf', 'Caveat', 52],
    ['text-dear-diary', 'Dear diary', 'dear diary journal writing', 'dear diary', '#fff4e0', 'Caveat', 50],
    ['text-xoxo', 'XOXO', 'xoxo hugs kisses love', 'XOXO', '#f28b82', 'Fredoka', 52],
    ['text-yay', 'Yay!', 'yay happy celebrate win', 'Yay!', '#ffd166', 'Fredoka', 58],
  ].map(([id, name, keywords, text, fill, font, size]) => ({
    id,
    name,
    category: 'text',
    keywords: `${keywords} words quote text`,
    svg: `<rect x="8" y="62" width="184" height="78" rx="39" fill="${fill}" ${S}/>${label(text, {
      font,
      size,
      weight: font === 'Caveat' ? 700 : 600,
      y: font === 'Caveat' ? 118 : 116,
      fit: text.length >= 7 ? 150 : 0,
    })}`,
  })),
];
