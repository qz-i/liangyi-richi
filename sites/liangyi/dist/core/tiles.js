const NUMERALS = '一二三四五六七八九';
const SUITS = '万筒索';
const HONORS = '东南西北白发中';

export function kind(id) {
  return Math.floor(id / 4);
}

export function red(id) {
  return id === 16 || id === 52 || id === 88;
}

export function label(id) {
  const tile = kind(id);
  if (tile >= 27) return HONORS[tile - 27];
  return `${red(id) ? '赤' : ''}${NUMERALS[tile % 9]}${SUITS[Math.floor(tile / 9)]}`;
}

export function short(id) {
  const tile = kind(id);
  if (tile >= 27) return `${tile - 26}z`;
  return `${red(id) ? 0 : tile % 9 + 1}${'mps'[Math.floor(tile / 9)]}`;
}

export function doraKind(indicatorId) {
  const tile = kind(indicatorId);
  if (tile < 27) return tile % 9 === 8 ? tile - 8 : tile + 1;
  if (tile <= 30) return tile === 30 ? 27 : tile + 1;
  return tile === 33 ? 31 : tile + 1;
}
