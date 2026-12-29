import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { tile, tileBack, tileLabel } from '../dist/ui/tiles.js';

const redFives = [16, 52, 88];
const ink = '#201c17', cinnabar = '#a22325', jade = '#174c38';
const kinds = Array.from({length: 34}, (_, kind) => kind * 4 + 1);

test('all 136 physical IDs resolve to 34 kinds plus three distinct red fives', () => {
  const faces = new Set();
  const labels = [
    ...['万', '筒', '索'].flatMap(suit => [...'一二三四五六七八九'].map(rank => rank + suit)),
    '东风', '南风', '西风', '北风', '白板', '发财', '红中'
  ];
  for (let id = 0; id < 136; id++) {
    const html = tile(id);
    const kind = Math.floor(id / 4);
    const red = redFives.includes(id);
    assert.equal(tileLabel(id), (red ? '赤' : '') + labels[kind]);
    assert.match(html, new RegExp(`data-kind="${kind}"`));
    assert.ok(html.includes(`role="img" aria-label="${tileLabel(id)}"`));
    if (!red) assert.equal(html, tile(kinds[kind]));
    faces.add(html.slice(html.indexOf('<svg'), html.indexOf('</svg>') + 6));
  }
  assert.equal(faces.size, 37);
});

test('every face and back is a self-contained, repeatable inline SVG', () => {
  for (const id of [...kinds, ...redFives, null]) {
    const root = JSDOM.fragment(tile(id));
    const art = root.querySelector('.ly-tile > .ly-tile-face > svg.ly-tile-art');
    assert.ok(art);
    assert.equal(art.getAttribute('viewBox'), '0 0 64 86');
    assert.equal(art.getAttribute('preserveAspectRatio'), 'xMidYMid meet');
    assert.equal(art.getAttribute('aria-hidden'), 'true');
    assert.equal(art.getAttribute('focusable'), 'false');
    assert.equal(art.textContent.trim(), '');
    assert.doesNotMatch(art.outerHTML, /\s(?:id|(?:xlink:)?href|src|style|on\w+)=|url\s*\(|NaN|Infinity/i);
    for (const shape of art.querySelectorAll('*')) {
      assert.ok(['g', 'path', 'circle', 'rect'].includes(shape.localName));
    }
    assert.ok(art.querySelector('path'), tileLabel(id));
  }
});

test('only the red fives carry a single red identification dot beside the main artwork', () => {
  for (const id of redFives) {
    const face = JSDOM.fragment(tile(id)).querySelector('svg');
    const plain = JSDOM.fragment(tile(id + 1)).querySelector('svg');
    const dots = face.querySelectorAll(':scope > circle');
    assert.equal(dots.length, 1);
    assert.equal(dots[0].getAttribute('fill'), cinnabar);
    assert.equal(plain.querySelector(':scope > circle'), null);
    assert.notEqual(face.innerHTML, plain.innerHTML);
  }
});

function faceForKind(kind) {
  return JSDOM.fragment(tile(kinds[kind])).querySelector('svg');
}

test('the antique white dragon has an open double frame with four carved corners', () => {
  const frame = faceForKind(31).querySelector('g[fill="none"]');
  assert.ok(frame);
  assert.equal(frame.getAttribute('stroke'), ink);
  const border = frame.querySelector('path:not([transform])');
  assert.equal(border.getAttribute('d').match(/Z/g).length, 2);
  const corners = [...frame.querySelectorAll('path[transform]')];
  assert.equal(corners.length, 4);
  assert.equal(new Set(corners.map(corner => corner.getAttribute('transform'))).size, 4);
  assert.equal(new Set(corners.map(corner => corner.getAttribute('d'))).size, 1);
});

test('the brush tiles keep a common red 萬, black wind script and green and red dragons', () => {
  const bottoms = new Set();
  for (let kind = 0; kind < 9; kind++) {
    const [numeral, wan] = faceForKind(kind).querySelectorAll('path');
    assert.equal(numeral.getAttribute('fill'), ink);
    assert.equal(wan.getAttribute('fill'), cinnabar);
    bottoms.add(wan.getAttribute('d'));
  }
  assert.equal(bottoms.size, 1);
  for (const [kind, color] of [[27,ink],[28,ink],[29,ink],[30,ink],[32,jade],[33,cinnabar]]) {
    assert.equal(faceForKind(kind).querySelector('path').getAttribute('fill'), color);
  }
});

test('physical pinzu pips follow the three ink colours and stay separate at every rank', () => {
  const colors = { b: ink, g: jade, r: cinnabar };
  const order = ['', '', 'bg', 'brg', 'gbbg', 'gbbgr', 'ggrrrr', 'gggrrrr', 'bbbbbbbb', 'bbbrrrggg'];
  for (let n = 2; n <= 9; n++) {
    const wheels = [...faceForKind(n + 8).querySelectorAll(':scope > g')];
    assert.equal(wheels.length, n);
    const centres = [];
    wheels.forEach((wheel, i) => {
      const letter = order[n][i];
      const rings = wheel.querySelector('path[fill-rule="evenodd"]');
      assert.equal(rings.getAttribute('fill'), colors[letter]);
      assert.equal(rings.getAttribute('d').match(/M/g).length, 5);
      const [x,y,s] = wheel.getAttribute('transform').match(/[\d.]+/g).map(Number);
      assert.ok(centres.every(([u,v,t]) => Math.hypot(x-u, y-v) >= 10*(s+t)), n + '筒');
      centres.push([x,y,s]);
    });
  }
});

test('bamboo counts and red stalks agree with the face value', () => {
  for (let n = 2; n <= 9; n++) {
    const stems = [...faceForKind(n + 17).querySelectorAll('path')];
    // One outline, two hollow sections and one cut at the node per stem.
    const count = paths => paths.reduce((sum, path) => sum + path.getAttribute('d').match(/M/g).length, 0) / 4;
    assert.equal(count(stems), n);
    assert.equal(count(stems.filter(path => path.getAttribute('fill') === cinnabar)), ({5:1,7:1,9:3})[n] || 0);
  }
});

test('hidden tiles expose neither a face nor identifying data', () => {
  const back = tileBack({decorative:true});
  assert.match(back, /aria-hidden="true"/);
  assert.doesNotMatch(back, /data-kind|aria-label/);
  assert.match(tileBack(), /role="img" aria-label="盖着的牌"/);
  for (const invalid of [null, undefined, NaN, -1, 136, 132.5, '0', Infinity]) {
    assert.equal(tileLabel(invalid), '');
    assert.equal(tile(invalid), tileBack());
    assert.equal(tile(invalid, {decorative:true}), back);
  }
  assert.doesNotMatch(tile(0, {decorative:true}), /aria-label/);
});

test('custom classes and dimensions stay confined to the wrapper on either side', () => {
  for (const render of [options => tile(4, options), tileBack]) {
    for (const width of [13, 23, 51]) {
      const root = JSDOM.fragment(render({width, className:'drawn seat_1'})).firstElementChild;
      assert.ok(root.matches('.ly-tile.drawn.seat_1'));
      assert.equal(root.style.getPropertyValue('--tile-w'), `${width}px`);
      assert.equal(root.querySelector('[style], .drawn, .seat_1'), null);
    }
    for (const width of [0, -2, NaN, Infinity, '13px']) {
      assert.doesNotMatch(render({width, className:'"><img src=x>'}), /style=|<img|src=/);
    }
  }
});
