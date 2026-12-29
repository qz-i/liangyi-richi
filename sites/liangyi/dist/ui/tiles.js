import { manArt, honorArt } from './art-brush.js';
import { pinArt } from './art-dots.js';
import { souArt } from './art-bamboo.js';

const numerals = ['一','二','三','四','五','六','七','八','九'];
const honorLabels = ['东风','南风','西风','北风','白板','发财','红中'];

function svg(content) {
  return `<svg viewBox="0 0 64 86" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" class="ly-tile-art">${content}</svg>`;
}

// Cache by kind, except for the three red fives which have distinct physical IDs.
const suits = [manArt, pinArt, souArt];
const faceArt = Array.from({length: 34}, (_, kind) =>
  svg(kind < 27 ? suits[Math.floor(kind / 9)](kind % 9 + 1) : honorArt(kind)));
const redArt = new Map([[16, svg(manArt(5, true))], [52, svg(pinArt(5, true))], [88, svg(souArt(5, true))]]);

// Every hidden tile shares this two-fish medallion and four curled corners.
const backOrnament = svg(`
  <g fill="none" stroke="currentColor" stroke-linejoin="round">
    <rect x="5" y="5" width="54" height="76" rx="4.5" stroke-width="1.55" stroke-opacity=".61"/>
    <path d="M25 9h-6v4a5 5 0 0 1-5 5H9v6m30-15h6v4a5 5 0 0 0 5 5h5v6M25 77h-6v-4a5 5 0 0 0-5-5H9v-6m30 15h6v-4a5 5 0 0 1 5-5h5v-6" stroke-width="1.55" stroke-opacity=".66"/>
    <path d="m32 13 4 6-4 4-4-4zm0 50 4 4-4 6-4-6zM13 38l4 5-4 5-3-5zm38 0 3 5-3 5-4-5z" stroke-width="1.1" opacity=".45"/>
    <circle cx="32" cy="43" r="15.6" stroke-width="1.55" stroke-opacity=".76"/>
  </g>
  <g fill="currentColor" opacity=".86">
    <path fill-rule="evenodd" d="M32 30a13 13 0 0 1 0 26 6.5 6.5 0 0 1 0-13 6.5 6.5 0 0 0 0-13ZM32 47a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5Z"/>
    <circle cx="32" cy="36.5" r="2.5"/>
  </g>`);

export function tileLabel(id) {
  if (!Number.isInteger(id) || id < 0 || id >= 136) return '';
  const kind = Math.floor(id / 4);
  if (kind >= 27) return honorLabels[kind - 27];
  return (redArt.has(id) ? '赤' : '') + numerals[kind % 9] + ['万','筒','索'][Math.floor(kind / 9)];
}

const classes = (base, options) => {
  const extra = String(options.className || '').trim().replace(/[^a-zA-Z0-9_ -]/g, '');
  return extra ? `${base} ${extra}` : base;
};
const dimension = options => {
  if (typeof options.width === 'number' && Number.isFinite(options.width) && options.width > 0) {
    return ` style="--tile-w:${options.width}px"`;
  }
  return '';
};

export function tile(id, options = {}) {
  const label = tileLabel(id);
  if (!label) return tileBack(options);
  const kind = Math.floor(id / 4);
  const accessibility = options.decorative ? ' aria-hidden="true"' : ` role="img" aria-label="${label}"`;
  return `<span class="${classes('ly-tile', options)}" data-kind="${kind}"${accessibility}${dimension(options)}><span class="ly-tile-face">${redArt.get(id) || faceArt[kind]}</span></span>`;
}

export function tileBack(options = {}) {
  const accessibility = options.decorative ? ' aria-hidden="true"' : ' role="img" aria-label="盖着的牌"';
  return `<span class="${classes('ly-tile ly-tile-back', options)}"${accessibility}${dimension(options)}><span class="ly-tile-face">${backOrnament}</span></span>`;
}
