// Sample the same four stops on every table. The second is the colour of
// the playing field, the last two are the lit folds and the specular rim.
// Accent is independent of the cloth so e.g. moonlight can have jade edges.
// Last three colours are the enamel, medallion and inlaid border of the back.
const swatches = [
  // Translucent porcelain
  ['moon',     '月白','97bac6 e4eff4 f6fbff ffffff 147b71 8dbcc0 123c49 e9fff6'],
  ['dew',      '玉露','7fb2a2 d1efe3 f3fff4 fffffa 09684e 72b39c 0a3d37 dffde3'],
  ['frost',    '霜蓝','74a1bd c6e4fb eafaff ffffff 165d96 84b3d5 102e58 e8fbff'],
  ['lilac',    '藤雪','9c89ba e3d8f6 f6efff fffaff 67449c b29ecf 3d225b f8edff'],
  ['petal',    '樱雾','c38796 f7dce3 fff2ea fffcfb 9f365a d49aaa 601a3a fff1da'],
  ['silk',     '素绢','b79870 f7ead4 fff7e8 fffffd 8c5029 c6a87b 4e2c1e fff3cf'],
  // Water and sky
  ['verdant',  '苍翠','032e23 08724c 40bb5e d0ff7f d5ff98 174e40 f9dfa5 e9ca8b'],
  ['jade',     '松石','022e38 087c7b 2ed8bf a9ffda 99ffda 083e4b aaffeb 8bd9cf'],
  ['lagoon',   '碧海','001f32 045e7d 08baca 8bffed 80f9f3 072c45 b8f2fc 87c9ea'],
  ['azure',    '晴空','07336c 197cbd 62c5f6 b0fff3 c1fbff 0c4273 e1f7ff b9dfff'],
  ['lapis',    '青金','071947 2348a5 497dff 81e6ff aadaff 142558 e6edff 9ccaff'],
  ['iris',     '鸢尾','221655 534299 8f89ff f0caff ded3ff 2e245c eee2ff c6bafb'],
  // Blooms
  ['amethyst', '紫晶','260e43 6a3690 b56bf5 fcd0ff edcaff 3a1857 ffe4fd e1b5ef'],
  ['orchid',   '兰夜','341038 85366f eb66b9 ffc5de ffc8ee 501a41 ffd3ea f6a6cf'],
  ['rose',     '蔷薇','430d28 a53462 f06b98 ffd7b8 ffd4e1 661b3c ffdcdd fdbba9'],
  ['garnet',   '胭脂','360c1c 872138 e64153 ffab8f ffd7bb 4e1027 ffe2b1 efb38b'],
  ['coral',    '珊瑚','5d1f32 c95054 ff936f ffd7ac ffe0bb 862e39 fff0cc ffd0b3'],
  ['cinnabar', '朱砂','511517 ab3b21 f67836 ffcb75 ffe1a4 712417 ffe6a7 f6bc7e'],
  // Warm light and foliage
  ['peach',    '杏霞','b5604d f7b18c ffddad fff9ea 843827 ad5150 fff7df ffdaab'],
  ['amber',    '琥珀','46220a 9c5812 e9a137 ffe7a0 ffe3a0 583017 ffe8b2 eeb473'],
  ['brass',    '鎏金','3e300b 88691b d7b744 fff4b0 fff2ac 503b15 fff1bb e7c472'],
  ['willow',   '柳芽','638039 cae57d eff7a5 fffddc 375715 839e49 1e310e f8ffcc'],
  ['moss',     '苔青','193222 53742c 9dc841 effa94 edffa0 28431f e9ffb1 ceda8a'],
  ['pine',     '松烟','0a2022 21523e 63966b d9e59c e0efa4 12302e e6eac1 8ecdaf'],
  // After dark
  ['tea',      '焙茶','240e0b 5c3329 b37648 efca8a f5cd9c 391b18 f9d69d e8ac78'],
  ['mulberry', '绛紫','1f0b20 46223d 884974 f59cba ffbbdb 30152d f9cff4 dc99c3'],
  ['dusk',     '暮山','140f34 2f295f 5e5aac d99cef ccc7ff 23204a d8d6ff a399ed'],
  ['midnight', '星河','030e29 142d54 295d94 83ceef 99deff 162344 a1e7fc 78b4ec'],
  ['slate',    '烟青','101823 304451 598187 b3dedc bdeef1 1a2c3b d8faff 98c7d1'],
  ['ink',      '玄墨','06070b 20232a 444955 a1aabd e6ebf1 262730 f8e1b3 c4b298']
];

const rgb = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
const hex = channels => '#' + channels.map(c => Math.round(c).toString(16).padStart(2, '0')).join('');
function mix(a, b, fraction) {
  const target = rgb(b);
  return hex(rgb(a).map((v, i) => v + (target[i] - v) * fraction));
}
function luminance(color) {
  const [r, g, b] = rgb(color).map(c => c <= 10 ? c / 3294.6 : ((c / 255 + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}
function theme(id, name, [shade, base, light, rim, accent, enamel, seal, foil]) {
  const pale = luminance(base) > .29;
  const tint = pale ? accent : base;
  const dark = mix('#09131d', tint, .27);
  const milk = mix('#ffffff', light, .16);
  const badge = pale ? mix(base, '#ffffff', .25) : accent;
  const pool = pale ? mix('#ffffff', base, .34) : dark;
  const ink = pale ? dark : milk;
  // Keep the accent readable both as a label and over the glass.
  const focus = pale ? mix(accent, '#081c29', .18) : accent;
  const paint = {
    shade, base, light, rim, dark, milk, ink, pool, focus, accent, badge,
    enamel, seal, foil,
    lip: mix(enamel, '#060c18', .45), glint: mix(enamel, foil, .36),
    quiet: mix(ink, pool, pale ? .21 : .14),
    haze: mix(milk, base, .18),
    tint: mix(base, milk, .58),
    edge: mix(accent, base, .34)
  };
  return {id, name, pale, paint, ramp: [shade, base, light, rim].map(stop => rgb(stop).map(c => c / 255))};
}

export const tableColors = swatches.map(([id, name, values]) => theme(id, name, values.split(' ').map(c => '#' + c)));
export const originalColor = tableColors.find(item => item.id === 'verdant');
export const isColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

export function customColor(value) {
  if (!isColor(value)) return originalColor;
  const y = luminance(value);
  const pale = y > .29;
  const shade = mix(value, '#071326', pale ? .34 : .68);
  const light = mix(value, '#f4fcff', y < .025 ? .19 : .4);
  const rim = mix(value, '#fffcee', .79);
  const accent = pale ? mix(value, '#051427', .64) : mix(value, '#fbffff', .78);
  // Never let a white or black choice erase the relief of the backs.
  const enamel = pale ? mix(value, '#18334f', .34) :
    y < .04 ? mix(value, '#536782', .29) : mix(value, '#0a1023', .47);
  const seal = luminance(enamel) > .19 ? mix(enamel, '#020a14', .85) : mix(value, '#fffffa', .86);
  const foil = mix(value, '#fff6dc', .63);
  return theme('custom', '自选色', [shade, value, light, rim, accent, enamel, seal, foil]);
}
