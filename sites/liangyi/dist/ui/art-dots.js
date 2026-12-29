// 两仪 · 同心筒。Colour order and spacing follow the supplied antique set.
// Earlier layout reference: FluffyStuff/riichi-mahjong-tiles, CC0 1.0.
const ink = '#201c17', cinnabar = '#a22325', jade = '#174c38';

// Cut the rings through to the actual tile surface so its grain shows through.
const disc = r => `M0 -${r}a${r} ${r} 0 0 1 0 ${r*2}a${r} ${r} 0 0 1 0 -${r*2}Z`;
const fine = [10,7.55,6.1,3.95,2.37].map(disc).join('');
const broad = [10,7.45,6.05,3.7,2.25].map(disc).join('');
const path = (d, color) => `<path fill="${color}" fill-rule="evenodd" d="${d}"/>`;
function wheel(x, y, r, color) {
  return `<g transform="translate(${x} ${y}) scale(${(r/10).toFixed(3)})">${path(r < 10 ? broad : fine, color)}</g>`;
}

function petals(number, outline, offset = 0) {
  let d = '';
  for (let i = 0; i < number; ++i) {
    const a = (i + offset) * 2 * Math.PI / number;
    const c = Math.cos(a), s = Math.sin(a);
    d += outline.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) =>
      +(x*c-y*s).toFixed(2) + ' ' + +(x*s+y*c).toFixed(2));
  }
  return d;
}

function medallion() {
  // An outer ink rim, twelve lotus petals and a vermilion seed.
  const lotus = petals(12, 'M0,-9.7Q-5.9,-13.3 0,-17.8Q5.9,-13.3 0,-9.7ZM0,-11.7Q1.9,-13.8 0,-15.8Q-1.9,-13.8 0,-11.7Z');
  const stamens = petals(12, 'M0,-15Q-1.95,-16.4 0,-18.5Q1.95,-16.4 0,-15Z', .5);
  const heart = petals(5, 'M0,-1.7Q-4.2,-6.6 0,-6.3Q4.2,-6.6 0,-1.7Z');
  return '<g transform="translate(32 43)">'
    + path(disc(23.7) + disc(21.1) + disc(20.1) + disc(18.9), ink)
    + path(lotus + stamens + disc(9.6) + disc(8.4), jade)
    + path(disc(8) + disc(6.7) + heart + disc(1.55), cinnabar)
    + '</g>';
}

const pair = (y, dx, radius, a, b = a) => wheel(32-dx,y,radius,a) + wheel(32+dx,y,radius,b);
const row = (y, c) => pair(y,18.3,8.43,c) + wheel(32,y,8.43,c);
const four = pair(22.4,13,10.25,jade,ink) + pair(63.6,13,10.25,ink,jade);
const redFive = pair(22.4,13,10.25,cinnabar) + wheel(32,43,10.25,cinnabar)
  + pair(63.6,13,10.25,cinnabar) + `<circle cx="10" cy="43" r="3.2" fill="${cinnabar}"/>`;
const faces = [
  '',
  medallion(),
  wheel(32,25.7,12.7,ink) + wheel(32,60.3,12.7,jade),
  wheel(17.1,20.7,10.25,ink) + wheel(32,43,10.25,cinnabar) + wheel(46.9,65.3,10.25,jade),
  four,
  four + wheel(32,43,10.25,cinnabar),
  pair(19.6,10.75,9.85,jade) + pair(45.8,10.75,9.85,cinnabar) + pair(67.1,10.75,9.85,cinnabar),
  wheel(14.9,15.4,8.62,jade) + wheel(32,25.1,8.62,jade) + wheel(49.1,34.8,8.62,jade)
    + pair(50.3,9.45,8.62,cinnabar) + pair(69.1,9.45,8.62,cinnabar),
  [14.8,33.6,52.4,71.2].map(y => pair(y,9.4,8.65,ink)).join(''),
  row(20,ink) + row(43,cinnabar) + row(66,jade)
];

export function pinArt(n, red = false) {
  return n === 5 && red ? redFive : faces[n] || '';
}
