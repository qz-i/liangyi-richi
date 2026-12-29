// Bake one pair of surface maps, then composite the pointer light with CSS.
// The maps contain no tile markings or game state. Headless/print clients
// and browsers that disallow canvas readback use the matching CSS finishes.
const lacquer = new WeakMap();
const unit = value => Math.min(1, Math.max(0, value));
const sq = x => x * x;

function ceramic(data, width, height, jade) {
  // Height field in clay; the fine grain also changes microfacet roughness.
  const field = new Float32Array(width * height);
  let seed = 908341;
  function grain() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296 - .5;
  }
  for (let j = 0; j < height; ++j) {
    for (let i = 0; i < width; ++i) {
      const k = j * width + i;
      const vein = Math.sin(i * .137 + j * .035 + 1.2 * Math.sin(j * .15 + i * .073));
      field[k] = grain() * .48 + vein * .24 + Math.cos(j * .089 - i * .044 + vein) * .35;
    }
  }

  const radius = width * .104, roll = width * .055;
  // A half-grey glaze lights any back pigment through overlay blending.
  // Bake it once, retaining the same grain and relief across palette changes.
  const base = jade ? [.25, .25, .25] : [.945, .918, .825];
  const roughness = jade ? .33 : .40;
  const smithK = sq(roughness + 1) / 8;
  for (let j = 0; j < height; ++j) {
    const y = j + .5 - height * .5;
    for (let i = 0; i < width; ++i) {
      const x = i + .5 - width * .5, k = j * width + i;
      const h = field[k];
      const ax = Math.max(0, Math.abs(x) - width * .5 + radius);
      const ay = Math.max(0, Math.abs(y) - height * .5 + radius);
      const r = Math.sqrt(ax * ax + ay * ay) || 1;
      const bevel = unit((r + h * .28 - radius + roll) / roll);
      const slope = bevel * bevel * .96;
      const nx = Math.sign(x) * slope * ax / r + (h - field[i ? k - 1 : k]) * .055;
      const ny = Math.sign(y) * slope * ay / r + (h - field[j ? k - width : k]) * .055;
      const nz = Math.sqrt(Math.max(.0025, 1 - nx * nx - ny * ny));
      // Top-left window and orthographic view. GGX distribution, Smith
      // masking and Schlick dielectric Fresnel at a fixed half-vector.
      const nl = unit(-.48 * nx - .60 * ny + .64 * nz);
      const nh = unit(-.265 * nx - .331 * ny + .906 * nz);
      const a2 = sq(sq(roughness + h * .014));
      const distribution = a2 / (Math.PI * sq(1 + (a2 - 1) * nh * nh));
      const masking = nl / ((nl * (1 - smithK) + smithK) * (nz * (1 - smithK) + smithK));
      const specular = (.04 + .96 * Math.pow(1 - .906, 5)) * distribution * masking * .25;
      // Broad diffuse wrap simulates light diffusing through the rim.
      const wrap = unit((nl + .41) / 1.41);
      const occlusion = 1 - .12 * bevel * bevel - .045 * unit(y / height + .25);
      const illumination = (.53 + .597 * wrap - .095 * x / width - .066 * y / height +
        h * (jade ? .23 : .021)) * occlusion;
      const rim = (1 - nz) * (.75 + .25 * wrap);
      const phase = 2.8 * nx + 3.5 * ny + h * .23;
      for (let c = 0; c < 3; c++) {
        const diffusion = rim * (jade ? .094 : [.067,.046,.021][c]);
        const nacre = rim * (.009 + .008 * Math.cos(phase + c * 2.094));
        data[k * 4 + c] = 255 * Math.sqrt(unit(base[c] * illumination + diffusion + specular + nacre));
      }
      data[k * 4 + 3] = 255;
    }
  }
}

function setMaterials(table, win) {
  if (!win.CanvasRenderingContext2D) return;
  const doc = table.ownerDocument;
  let pair = lacquer.get(doc);
  if (!pair) {
    const sample = doc.createElement('canvas');
    sample.width = 128;
    sample.height = 162;
    try {
      const ctx = sample.getContext('2d', {alpha:false});
      if (!ctx) return;
      const image = ctx.createImageData(sample.width, sample.height);
      pair = [false, true].map(jade => {
        ceramic(image.data, sample.width, sample.height, jade);
        ctx.putImageData(image, 0, 0);
        return 'url("' + sample.toDataURL('image/png') + '")';
      });
      lacquer.set(doc, pair);
    } catch {
      return;
    }
  }
  table.style.setProperty('--ly-porcelain', pair[0]);
  table.style.setProperty('--ly-enamel', pair[1]);
}

const sheenProperties = ['--ly-shine-x','--ly-shine-y','--ly-pitch','--ly-yaw'];
const clearSheen = button => {
  if (button) for (const key of sheenProperties) button.style.removeProperty(key);
};

// Only the movable spot and the one lifted tile change on a pointer frame.
export function tableLight(stage) {
  const table = stage.parentElement;
  const win = stage.ownerDocument.defaultView;
  setMaterials(table, win);
  const gleam = stage.querySelector('.ly-table-gleam');
  let active, point, frame;
  function paint() {
    frame = null;
    if (!point || !stage.isConnected) return;
    const {x,y,button} = point;
    const bounds = stage.getBoundingClientRect();
    const rect = button?.getBoundingClientRect();
    if (active !== button) clearSheen(active);
    active = button;
    gleam.style.transform = 'translate3d(' + Math.round(x - bounds.left) + 'px,' +
      Math.round(y - bounds.top) + 'px,0) translate(-50%,-50%)';
    gleam.style.opacity = '1';
    if (!rect?.width || !rect.height) return;
    const u = unit((x - rect.left) / rect.width);
    const v = unit((y - rect.top) / rect.height);
    button.style.setProperty('--ly-shine-x', Math.round(10 + u * 80) + '%');
    button.style.setProperty('--ly-shine-y', Math.round(4 + v * 60) + '%');
    button.style.setProperty('--ly-pitch', ((.5 - v) * 6).toFixed(1) + 'deg');
    button.style.setProperty('--ly-yaw', ((u - .5) * 8).toFixed(1) + 'deg');
  }
  return {
    move(event) {
      if (!win.requestAnimationFrame) return;
      point = {x:event.clientX, y:event.clientY, button:event.target.closest('.ly-hand-tile.ly-playable')};
      if (frame == null) frame = win.requestAnimationFrame(paint);
    },
    reset() {
      if (frame != null) win.cancelAnimationFrame?.(frame);
      frame = null;
      point = null;
      clearSheen(active);
      active = null;
      gleam.style.opacity = '0';
    }
  };
}

// The wave is attached to the river tile, not to the top-level document.
// Both the mark and its small grains vanish if the river is replaced early.
export function land(destination, duration) {
  const wave = destination.ownerDocument.createElement('span');
  wave.className = 'ly-impact';
  wave.setAttribute('aria-hidden', 'true');
  wave.style.setProperty('--wave', Math.round(duration * 1.58) + 'ms');
  wave.innerHTML = '<i></i><i></i><i></i><i></i>';
  destination.append(wave);
  wave.addEventListener('animationend', event => {
    if (event.animationName === 'ly-wave') wave.remove();
  });
  destination.animate?.([
    {transform:'translateY(-2px) scale(1.055)'},
    {transform:'translateY(.8px) scale(.975)', offset:.32},
    {transform:'translateY(0) scale(1)'}
  ], {duration:Math.round(duration * .53), easing:'ease-out'});
}
