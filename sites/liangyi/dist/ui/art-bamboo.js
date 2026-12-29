// 两仪 · 节竹与幺鸡。Based on the antique set in the reference photographs.
// Earlier souzu study: FluffyStuff/riichi-mahjong-tiles, CC0 1.0.
const jade = '#174c38', vermilion = '#a22325', ink = '#201c17';
const paint = (c, d) => `<path fill="${c}" d="${d}"/>`;
const cut = (c, width, d) =>
  `<path fill="none" stroke="${c}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;

// A crested, long-tailed bird on a garden rock. Fine cuts in the wing echo
// the double outlines on the nodal rings of the other eight bamboo tiles.
function bird() {
  const crest = 'M19.4 17Q19.4 11.2 15 9C13.9 7 16.9 5.7 18.6 8.6Q20.2 11.3 20 17ZM20.3 15.2Q23 10.9 22.2 7C21.1 3 25.9 3.1 25 7.2Q24 13.1 20.3 15.2ZM22 15.7Q26 13.4 28 9.7C30.4 6.7 33.1 10.4 29.1 12Q25.8 13.2 22 15.7Z';
  const bill = 'M18.5 16Q14.9 15.4 6.1 13.4L15.8 19.5L15.8 18.2L10.6 15.3L16.5 17.7Z';
  const neck = 'M15.2 17.8C15.4 12.9 23.6 12.8 25.3 17.4Q26 21.6 21.4 24.5Q16 28.6 19.7 33.9Q14.1 35.8 14.8 41.3Q9.7 33 16.5 26L19.2 22.3Q14.6 21.4 15.2 17.8Z';
  const chest = 'M17.8 31.4C11.2 37.2 14.8 47.8 22.6 50.7C26.6 52.3 29.4 51.2 32.9 49.4L27.8 42.6Q27.5 48.8 23.6 47.7Q14.9 44.3 17.8 31.4Z';
  const nape = 'M23.4 21.2Q23.8 25.7 29.6 26.4L22.5 26.5Q22 28.6 27.8 30.3Q19.5 30.1 21.4 24ZM14.5 29.9Q10.1 35.2 7 35.8Q9.2 37.7 14.3 33.3Z';
  const foot = 'M20.9 49.2L23.9 49.6L19.9 55.6L21.9 65.9L20.4 65.9L17.6 55.9ZM25.3 50.1L27.2 49Q26.1 54.4 29 56L26.7 67.4L25.2 66.1L26.7 57.6Q24.4 55 25.3 50.1Z';
  const shoulder = 'M17 35.2C19 26.7 26.7 27.6 33.8 30.3C40.1 32.8 48.2 33.7 53.1 36.2Q41.2 36.3 29.4 33.9Q43.6 39.1 56.4 40.8Q46 43.5 29.2 37.8L39.9 44.5Q25.9 41.6 19.2 46.1Q13.3 41.3 17 35.2Z';
  const rump = 'M28.1 41.7C33 42 37.1 43 40 47.4L53.7 63.7Q50.4 64.5 45.1 60C46.2 64.1 42.5 62.9 34.4 58.6Q27.9 54 28.1 41.7Z';
  const plumes = 'M26 32.7Q40.5 40.6 58.1 51.6Q48.9 50.3 34.1 40.7Q46.5 51.4 58.1 67.9Q46 60.6 35.6 49Q44.8 61.5 49.6 73.3Q32.3 61.4 26 46.7L29.6 46.4Q34.3 58.9 45.9 68.4Q39.8 57.7 29.7 43L32.1 42Q46.3 58.1 54.2 63.2Q44.2 49.5 26.9 36.4L29.7 36.2Q43 45.4 51.3 48.1Q37.5 39.6 26 34.3Z';
  const veins = 'M17.8 37.3Q18.5 32.7 23 31.9M20.4 38.2Q20.9 35.3 24.2 34.8M23.6 39.1Q24.5 37.6 27 37.1M26.7 33.3L35.5 36.4M26.4 37.2L30.6 39.5M27.5 30.8L36.4 33.3M20.1 22.2Q24.3 21.7 23.4 18M17.5 19.4Q15.9 16.7 19.4 16.5Q21.6 16.4 22.8 18.2Q20.1 20.7 17.5 19.4Z';
  const rock = 'M4.2 78.5Q9.4 75.2 10.4 70.8Q11.5 67.6 14.1 68.8L17.6 64.6L20.4 65.5Q22.8 61.1 26.4 64.6L31.7 66.9L33.2 71L37.3 71.6L41.6 76.6L47.1 78.2Q37.7 78 34.7 74.1L30.6 73.3L28.6 68.1L24.8 65.9L22.8 69L18.3 67L15 72L12.7 71.5L10.1 76.1L18.7 77.2L27.5 75.7L38.7 79.4L18.6 79.2Z';
  const blades = 'M12 76Q9 69.3 5.2 69Q9.1 69.3 10.6 73Q10.2 67 8.2 65.4Q11.5 67 12 76ZM14.5 80.8Q24 78.5 32.4 80.6L22.8 82.2ZM37 67.6Q39.3 68.1 41.6 72.7Q40.2 72.1 37 67.6Z';
  return paint(vermilion, crest)
    + paint(ink, bill + foot)
    + paint(jade, neck + nape + chest)
    + paint('#efe8d8', rump)
    + paint(ink, plumes)
    + paint(jade, shoulder)
    + cut('#f4eeda', 1.35, veins)
    + paint('#f9f5e9', 'M16.7 18.1Q20 14.6 23 18.2Q19.6 21.8 16.7 18.1Z')
    + '<g><circle cx="19.55" cy="18.05" r="1.3" fill="'+ink+'"/></g>'
    + cut(ink, 1.05, 'M16.8 33Q12.5 39.5 19.3 45Q23.2 42.9 28.8 43.1M18.6 25.5Q14.6 28.4 13.5 35M30.2 51.4Q35.6 55 42 57.1M16.6 66.8L21 65.3L23.5 66.6M22.6 67.7L26.2 66.1L28.3 68.7')
    + paint(vermilion, 'M26.3 43.5Q31.7 40.1 37.8 40.9L40.9 43.2Q33 43 27.3 46.4ZM28.7 47.7Q34 45.1 40.7 45.5Q35.8 46.9 30.9 49.7Z')
    + paint(jade, rock + blades)
    + cut(jade, .9, 'M14.5 75.6L18.9 69.8L21.9 71.4M20 74.7L23.7 69.7L27.1 72.7M25.6 68.4L29.8 74.6M7 80.9L13.2 80.9');
}

// Double-wall culms. The inner subpaths are cut out by the even-odd fill.
// Scale, rotate, and group the strokes by ink to keep the river lightweight.
function place(d, x, y, sx, sy, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const round = n => Math.round(n * 100) / 100;
  return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, u, v) =>
    `${round(x+u*sx*c-v*sy*s)} ${round(y+u*sx*s+v*sy*c)}`);
}

const culm = 'M-4.7 -15.6 Q-3.1 -17.9 0 -16.4 Q3.9 -18.2 4.7 -15.3 Q5.3 -13.9 3.1 -12.4 Q2.5 -7.2 3.1 -2.3 Q6.1 0 3.2 2.4 Q2.5 7.1 3.1 12.4 Q5.7 14.1 4.2 16 Q2.3 17.3 0 16.5 Q-3.7 17.5 -4.6 15.8 Q-5.6 14 -3.2 12.6 Q-2.5 8.6 -3.1 2.4 Q-6.7 0 -3.2 -2.2 Q-2.4 -8.2 -3.1 -12.8 Q-5.5 -14 -4.7 -15.6 Z';
const light = 'M-1.3 -14.1 L1.25 -13.5 L1.18 -2.2 L-1.2 -2.8 Z M-1.2 2.1 L1.15 2.8 L1.25 14.1 L-1.35 13.6 Z';
const node = 'M-2.4 -1 Q0 0.7 2.6 -0.5 Q0 1.8 -2.4 0.6 Z';
const inner = light + node;
function bamboo(positions, short = false) {
  let green = '', red = '';
  for (const [x,y,aka] of positions) {
    const shape = place(culm + inner, x, y, short ? .965 : 1.015, short ? .65 : .94, 0);
    if (aka) red += shape;
    else green += shape;
  }
  const stalk = (c, d) => d ? `<path fill-rule="evenodd" fill="${c}" d="${d}"/>` : '';
  return stalk(jade,green) + stalk(vermilion,red);
}

function eight() {
  // Each of the four mitres meets its upright at the lower node. Cut the
  // hollow centres independently so that the six joints read as solid knots.
  const pair = [
    [13,23,.96,.935,0],[51,23,.96,.935,0],
    [22.5,25.8,.83,.79,.756],[41.5,25.8,.83,.79,-.756]
  ];
  let stems = '', cuts = '';
  for (const [x,y,sx,sy,a] of pair) {
    for (const flip of [false,true]) {
      const cx = flip ? 64-x : x, cy = flip ? 86-y : y, theta = a+(flip ? Math.PI : 0);
      stems += place(culm, cx, cy, sx, sy, theta);
      cuts += place(inner, cx, cy, sx, sy, theta);
    }
  }
  return paint(jade, stems) + paint('#f6f2e6', cuts);
}

const fourCorners = [[14,24.4],[50,24.4],[14,61.6],[50,61.6]];
const row = (y, red = false) => [[14,y],[32,y,red],[50,y]];
const designs = [
  '',
  bird(),
  bamboo([[32,24.4],[32,61.6]]),
  bamboo([[32,24.4],[16,61.6],[48,61.6]]),
  bamboo([[18,24.4],[46,24.4],[18,61.6],[46,61.6]]),
  bamboo([...fourCorners,[32,43,true]]),
  bamboo([...row(24.4),...row(61.6)]),
  bamboo([[32,17.8,true],...row(43),...row(68.2)], true),
  eight(),
  bamboo([...row(17.8,true),...row(43,true),...row(68.2,true)], true)
];
const redFive = bamboo([...fourCorners,[32,43]].map(([x,y]) => [x,y,true]))
  + `<circle cx="32" cy="69.5" r="3.3" fill="${vermilion}"/>`;

export function souArt(n, red = false) {
  return red && n === 5 ? redFive : designs[n] || '';
}
