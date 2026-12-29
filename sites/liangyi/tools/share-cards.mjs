/**
 * Render the two Liangyi social cards from the game's own art and tile faces.
 * Requires Inkscape, ImageMagick, and the Noto CJK SC Serif and Sans fonts.
 * Pass an output directory and, optionally, a preview directory.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { tile } from '../dist/ui/tiles.js';

const width = 1440;
const height = 1920;
const output = resolve(process.argv[2] ?? '../../output/cards');
const preview = process.argv[3] && resolve(process.argv[3]);
const run = promisify(execFile);
const art = new URL('../dist/art/', import.meta.url);
const dataUri = (mime, bytes) => `data:${mime};base64,${bytes.toString('base64')}`;

async function webpArtwork(name) {
  // Use a lossless raster inside the SVG since Inkscape cannot embed WebP.
  const source = fileURLToPath(new URL(name, art));
  const { stdout } = await run('magick', [source, '-strip', 'png24:-'], {
    encoding: 'buffer', maxBuffer: 20 * 1024 * 1024,
  });
  return dataUri('image/png', stdout);
}

const [moon, cover, crest] = await Promise.all([
  webpArtwork('moon.webp'),
  webpArtwork('cover.webp'),
  readFile(new URL('crest.svg', art)).then(bytes => dataUri('image/svg+xml', bytes)),
]);

const ivory = '#faedcd';
const gold = '#efd6a0';
const jade = '#c3d8cd';
const serif = 'Noto Serif CJK SC';
const sans = 'Noto Sans CJK SC';

const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
function text(value, x, y, size, {
  fill = ivory, font = sans, weight = 400, anchor = 'start', spacing = 0,
} = {}) {
  return `<text x="${x}" y="${y}" fill="${fill}" font-family="${font}"
    font-size="${size}" font-weight="${weight}" text-anchor="${anchor}"
    letter-spacing="${spacing}">${escape(value)}</text>`;
}

function graphic(source, x, y, w, h, fit = 'xMidYMid meet') {
  return `<image x="${x}" y="${y}" width="${w}" height="${h}"
    xlink:href="${source}" preserveAspectRatio="${fit}"/>`;
}

const definitions = `
  <linearGradient id="lake" x2="1" y2="1">
    <stop stop-color="#0b2728"/><stop offset=".48" stop-color="#0d2626"/>
    <stop offset="1" stop-color="#051b20"/>
  </linearGradient>
  <radialGradient id="light" cx=".88" cy=".02" r=".73">
    <stop stop-color="#3c6b61" stop-opacity=".52"/>
    <stop offset="1" stop-color="#3c6b61" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="porcelain" x2=".45" y2="1">
    <stop stop-color="#fffae9"/><stop offset="1" stop-color="#ecd8ae"/>
  </linearGradient>
  <linearGradient id="gold-paper" x2="1" y2="1">
    <stop stop-color="#f4dfad"/><stop offset=".64" stop-color="#e9c784"/>
    <stop offset="1" stop-color="#ce9c5c"/>
  </linearGradient>
  <linearGradient id="low-score" x2="1" y2="1">
    <stop stop-color="#173e3b"/><stop offset="1" stop-color="#102b2c"/>
  </linearGradient>
  <linearGradient id="art-frame" x2="1" y2="1">
    <stop stop-color="#ccaa70"/><stop offset=".55" stop-color="#729389"/>
    <stop offset="1" stop-color="#b4915d"/>
  </linearGradient>
  <linearGradient id="closing-fade" x2="1" y2="0">
    <stop offset=".38" stop-color="#123835"/><stop offset=".72" stop-color="#123835" stop-opacity=".89"/>
    <stop offset="1" stop-color="#123835" stop-opacity="0"/>
  </linearGradient>
  <pattern id="paper" width="59" height="43" patternUnits="userSpaceOnUse">
    <path d="M2 4h1m15 13h1m24 10h1m-12-9h1m-1 20h1m19-27h1m4 24h1m-51-6h1"
      stroke="#f4d5a0" stroke-width="1.6" opacity=".31"/>
    <path d="M7 19h1m18-9h1m21 26h1m-7-24h1m10 7h1m-21 12h1"
      stroke="#0b2728" stroke-width="1.3" opacity=".34"/>
  </pattern>
  <clipPath id="question-art"><rect x="80" y="419" width="1280" height="589" rx="12"/></clipPath>
  <clipPath id="closing-art"><rect x="80" y="1556" width="1280" height="258" rx="12"/></clipPath>
`;

function card(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
    width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xml:lang="zh-CN">
    <defs>${definitions}</defs>
    <rect width="${width}" height="${height}" fill="url(#lake)"/>
    <rect width="${width}" height="${height}" fill="url(#light)"/>
    <rect width="${width}" height="${height}" fill="url(#paper)" opacity=".26"/>
    ${body}
  </svg>`;
}

function brand(page) {
  return `
    ${text('两仪立直', 80, 120, 63, { fill: gold, font: serif, weight: 700, spacing: 3 })}
    ${graphic(crest, 358, 60, 38, 61)}
    ${text('一手牌学新规', 1118, 105, 30, { fill: gold, weight: 700, anchor: 'end', spacing: 2 })}
    <path d="M1152 73v47" stroke="#a99d70" opacity=".58" stroke-width="2"/>
    ${text(`${page} / 02`, 1360, 105, 31, { fill: ivory, weight: 700, anchor: 'end', spacing: 4 })}
    <path d="M80 160h1280" stroke="url(#art-frame)" opacity=".74" stroke-width="2"/>
  `;
}

function tileFace(kind, x, y, w, highlight = false) {
  // Physical copy 1 is a standard tile, including the suit fives.
  const face = tile(kind * 4 + 1).match(/<svg\b[^>]*>(.*?)<\/svg>/s)?.[1];
  if (!face) throw new Error(`Missing face for tile kind ${kind}`);
  const scale = w / 64;
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <rect x="2" y="7" width="64" height="87" rx="8" fill="#020e11" opacity=".42"/>
    <rect y="6" width="64" height="86" rx="8" fill="${highlight ? '#ab6d39' : '#426858'}"/>
    <rect y="1" width="64" height="86" rx="8" fill="#b59b6d"/>
    <rect x="1" y="0" width="62" height="84" rx="7" fill="url(#porcelain)"
      stroke="${highlight ? '#fff0b8' : '#fff7e0'}" stroke-width="1.2"/>
    <rect x="3.2" y="2.3" width="57.6" height="79" rx="5.5"
      fill="none" stroke="#a1814c" stroke-opacity=".34" stroke-width=".6"/>
    <g transform="translate(3 1.8) scale(.91)" text-anchor="middle"
      font-family="${serif}" font-weight="700">${face}</g>
  </g>`;
}

const handGroups = [
  [0, 1, 2],       // 123万
  [6, 7],          // 78万
  [21, 22, 23],    // 456索
  [21, 22, 23],    // 456索
  [13, 13],        // 55筒
];

function hand(y, { annotation = false } = {}) {
  const tileWidth = 83;
  const spacing = 7;
  const groupSpacing = 23;
  const handWidth = 13 * tileWidth + 8 * spacing + 4 * groupSpacing;
  let x = (width - handWidth) / 2;
  return handGroups.map((group, groupIndex) => {
    const firstX = x;
    const faces = group.map(kind => {
      const face = tileFace(kind, x, y, tileWidth);
      x += tileWidth + spacing;
      return face;
    }).join('');
    const lastX = x - spacing;
    x += groupSpacing - spacing;
    if (!annotation) return faces;
    const stroke = groupIndex < 2 ? '#efcc88' : groupIndex < 4 ? '#9bbfaf' : '#769d8e';
    return faces + `<path d="M${firstX + 2} ${y + 133}v5h${lastX - firstX - 4}v-5"
      fill="none" stroke="${stroke}" stroke-width="2" opacity=".9"/>`;
  }).join('');
}

function diamond(x, y, size, fill = gold) {
  return `<path d="M${x} ${y - size}l${size} ${size} -${size} ${size} -${size} -${size}z" fill="${fill}"/>`;
}

function ripples(x, y, color) {
  return [73, 113, 156, 202, 253].map((rx, i) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${rx * .315}"
      stroke="${color}" stroke-width="${i === 1 ? 2.2 : 1.3}"
      fill="none" opacity="${.5 - i * .077}"/>`
  ).join('');
}

const question = card(`
  ${brand('01')}
  ${text('六万，还是九万？', 80, 307, 118, { font: serif, weight: 700 })}
  ${text('同一手牌，换一张和牌张，能差多少点？', 88, 382, 43, { fill: jade })}
  <g clip-path="url(#question-art)">${graphic(moon, 80, 419, 1280, 589, 'xMidYMid slice')}</g>
  <rect x="80" y="419" width="1280" height="589" rx="12" fill="none" stroke="url(#art-frame)" stroke-width="2"/>
  ${diamond(80, 1076, 5)}
  ${text('闲家荣和 · 门前未立直 · 无宝牌、本场和供托', 104, 1090, 39, { fill: jade })}
  ${hand(1127)}
  <path d="M80 1300h1280" stroke="#6f9788" stroke-width="1.5" opacity=".6"/>
  ${text('两张都能和。哪一张更值钱？', 720, 1393, 55,
    { fill: gold, font: serif, weight: 700, anchor: 'middle' })}
  ${ripples(422, 1632, '#d5bd7e')}
  ${ripples(1018, 1632, '#a0ccae')}
  ${tileFace(5, 349, 1439, 146)}
  ${tileFace(8, 945, 1439, 146)}
  <path d="M720 1484v45m0 25v45" stroke="#aa9969" stroke-width="1.5" opacity=".74"/>
  ${diamond(720, 1542, 6)}
  <path d="M80 1745h1280" stroke="#759287" stroke-width="1.5" opacity=".7"/>
  ${text('翻到下一张看答案', 695, 1840, 43, { fill: gold, weight: 700, anchor: 'middle', spacing: 3 })}
  <path d="M907 1824h43m-14-13 14 13-14 13" fill="none" stroke="${gold}"
    stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
`);

function score({ x, winner, kind, name, points, rule }) {
  const ink = winner ? '#17342e' : ivory;
  const noteInk = winner ? '#244238' : jade;
  const panel = winner ? 'gold-paper' : 'low-score';
  const center = x + 310;
  return `
    <rect x="${x}" y="394" width="620" height="578" rx="14" fill="url(#${panel})"/>
    <rect x="${x}" y="394" width="620" height="578" rx="14" fill="url(#paper)" opacity=".54"/>
    <rect x="${x}" y="394" width="620" height="578" rx="14" fill="none"
      stroke="${winner ? '#f3d49b' : '#658b7d'}" stroke-width="2"/>
    ${ripples(center, 643, winner ? '#7e5832' : '#a4c1a9')}
    ${tileFace(kind, center - 71, 439, 142, winner)}
    ${text(name, center, 718, 43, { fill: ink, weight: 700, anchor: 'middle', spacing: 4 })}
    <text x="${center}" y="840" fill="${ink}" font-family="${sans}" font-size="108"
      font-weight="700" text-anchor="middle">${points}<tspan font-size="39" dx="13">点</tspan></text>
    <path d="M${x + 44} 871h532" stroke="${winner ? '#88643a' : '#7b9c8c'}" stroke-width="1.5" opacity=".65"/>
    ${text(rule, center, 931, 37, { fill: noteInk, weight: 700, anchor: 'middle' })}
  `;
}

const answer = card(`
  ${brand('02')}
  <text x="80" y="307" fill="${ivory}" font-family="${serif}" font-size="111" font-weight="700"
    >一张九万，<tspan fill="${gold}">多一万点</tspan></text>
  ${score({ x: 80, winner: false, kind: 5, name: '六万', points: '2,000', rule: '平和 1 翻 ＋ 一般高 1 翻' })}
  ${score({ x: 740, winner: true, kind: 8, name: '九万', points: '12,000', rule: '再加两仪和 4 翻，升至跳满' })}
  ${hand(1057, { annotation: true })}
  ${diamond(80, 1272, 6)}
  ${text('一万对九万，二万对八万，三万对七万。', 106, 1287, 45,
    { fill: gold, font: serif, weight: 700 })}
  ${text('四索与六索也一样多，五筒和五索自由入牌。', 106, 1361, 43, { fill: jade })}
  <path d="M80 1453h1280" stroke="#759287" stroke-width="1.5" opacity=".7"/>
  <g clip-path="url(#closing-art)">
    <rect x="80" y="1556" width="1280" height="258" fill="#123835"/>
    ${graphic(cover, 880, 1556, 480, 258, 'xMidYMax slice')}
    <rect x="80" y="1556" width="1280" height="258" fill="url(#closing-fade)"/>
  </g>
  <rect x="80" y="1556" width="1280" height="258" rx="12" fill="none"
    stroke="url(#art-frame)" stroke-width="1.5"/>
  ${text('先吃过一副四五六索呢？', 121, 1658, 56, { fill: gold, font: serif, weight: 700 })}
  ${text('六万无役，九万还能和 5,200 点。', 121, 1749, 47, { weight: 700 })}
`);

const work = await mkdtemp(join(tmpdir(), 'liangyi-share-'));
try {
  await mkdir(output, { recursive: true });
  if (preview) await mkdir(preview, { recursive: true });
  for (const [name, document] of [
    ['Liangyi-01-question', question], ['Liangyi-02-answer', answer],
  ]) {
    const svg = join(work, `${name}.svg`);
    await writeFile(svg, document);
    const targets = [[output, width], ...(preview ? [[preview, 600]] : [])];
    for (const [directory, targetWidth] of targets) {
      await run('inkscape', [
        svg, '--export-area-page', '--export-type=png', `--export-width=${targetWidth}`,
        `--export-filename=${join(directory, `${name}.png`)}`,
      ], { env: { ...process.env, INKSCAPE_PROFILE_DIR: work } });
    }
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
