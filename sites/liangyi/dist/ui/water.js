import { surface } from './glass.js';

// Reflect only the lake under the painted horizon. Keep the inscriptions,
// cards and faces stationary. The two tap ripples travel in screen space.
export const waterFragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D artwork;
uniform vec4 crop;
uniform vec3 ring0, ring1;
uniform vec2 light;
uniform float clock, ratio;
vec3 ripple(vec3 tap){
  vec2 v = (uv - tap.xy) * vec2(ratio,1.);
  float r = max(.0001,length(v));
  float d = r - tap.z * .285;
  float f = (1.-smoothstep(.0,1.55,tap.z)) * smoothstep(0.,.11,tap.z)
    * (1.-smoothstep(.005,.125,abs(d)));
  return vec3(v / r * f * sin(d*116.), f * pow(.5+.5*cos(d*116.),6.));
}
void main() {
  vec2 st = crop.zw + uv * crop.xy;
  float t = clock;
  vec3 r = ripple(ring0) + ripple(ring1);
  float lake = smoothstep(.75,.87,st.y) * (1.-smoothstep(.31,.52,st.x));
  float pool = smoothstep(.80,.93,st.y) * smoothstep(.55,.81,st.x);
  float waterfall = smoothstep(.90,.97,st.x)*smoothstep(.29,.41,st.y)*(1.-smoothstep(.48,.65,st.y));
  float f = sin(st.y*318.+t*1.65+sin(st.x*36.+t*.71)*1.4);
  float s = sin(st.y*673.-t*2.19+st.x*59.+sin(st.y*99.+t));
  float z = sin(st.x*587.+t*1.4+sin(st.y*72.-t*5.));
  vec2 offset = vec2(.00045*(s+f), .0016*f+.00065*s) * (lake+.7*pool)
              + vec2(z*.0006, .0017*sin(st.y*157.-t*7.+z)) * waterfall;
  offset += vec2(.0028,.0042)*r.xy;
  vec3 col = texture2D(artwork, st + offset).rgb;
  float moonGlow = 1.-smoothstep(.02,.23,length((st-vec2(.65,.176))*vec2(1.78,1.)));
  float li = 1.-smoothstep(0.,.29,length((uv-light)*vec2(ratio,1.)));
  float pearl = sin(st.x*11.5+st.y*8.5-t*.83)*.5+.5;
  vec3 sheen = mix(vec3(.64,.96,.92),vec3(1.,.83,.53),pearl);
  float gold = smoothstep(.44,.91,col.r) * (1.-smoothstep(.44,.91,col.b));
  col += vec3(.99,.83,.59) * moonGlow * (.018+.015*sin(t*.72));
  col += sheen * (r.z*.104 + .024*li + gold*(.035+.036*pearl)*(1.+li));
  col += vec3(.73,.92,.89) * (.024*lake+.021*pool) * pow(max(.0,s*f),3.);
  gl_FragColor = vec4(col,1.);
}`;

export function mountWater(root, painting, url) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  let reduced = true;
  let ease = null;
  let start = 0;
  let raf = 0;
  let ready = false;
  let dead = false;
  let lastFrame = -1000;
  let focus = [0.63,0.43];
  let cursor = [...focus];
  const taps = [[0,0,-8000],[0,0,-8000]];
  let canvas, gpu, img, observer;
  const canDraw = () => ready && !dead && !reduced && !doc.hidden && root.isConnected && !root.closest('[inert]') && !root.querySelector('dialog[open]');
  function schedule() {
    if (!raf && canDraw()) raf = win.requestAnimationFrame(paint);
  }
  function paint(time) {
    raf = 0;
    if (!canDraw()) return;
    schedule();
    const active = time - taps[0][2] < 1550;
    if (time - lastFrame < (active ? 15 : 32)) return;
    lastFrame = time;
    focus = focus.map((v,i)=>v+(cursor[i]-v)*.095);
    gpu.vec('clock', ((time-start)/1000)%3600);
    gpu.vec('light',...focus);
    for (let i=0; i<2; i++) gpu.vec('ring'+i,taps[i][0],taps[i][1], Math.min(10,(time-taps[i][2])/1000));
    gpu.draw();
    if (canvas.hidden) canvas.hidden = false;
  }
  function size() {
    if (!ready || !gpu) return;
    const w=painting.clientWidth, h=painting.clientHeight;
    if (!w || !h) return;
    const ratio = w/h, art = img.naturalWidth/img.naturalHeight;
    const x = Math.min(1,ratio/art), y=Math.min(1,art/ratio);
    const style = win.getComputedStyle(painting);
    const align = (s, base) => s?.endsWith('%') ? parseFloat(s)*.01 : base;
    gpu.vec('crop',x,y,(1-x)*align(style.backgroundPositionX,.48),(1-y)*align(style.backgroundPositionY,.4));
    gpu.vec('ratio',ratio);
    const dpr=Math.min(win.devicePixelRatio || 1,Math.sqrt(1670000/(w*h)));
    gpu.resize(w*dpr,h*dpr);
    schedule();
  }
  function move(event) {
    if (!canDraw()) return;
    const b = painting.getBoundingClientRect();
    cursor = [(event.clientX-b.left)/b.width,(event.clientY-b.top)/b.height];
  }
  function pulse(event) {
    if (!canDraw() || event.button > 0) return;
    move(event);
    taps[1] = taps[0]; taps[0] = [...cursor,win.performance.now()];
  }
  function stop() {
    ready = false;
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
    observer?.disconnect(); ease?.disconnect();
    root.removeEventListener('pointerdown',pulse);
    root.removeEventListener('pointermove',move);
    win.removeEventListener('resize',size);
    doc.removeEventListener('visibilitychange',schedule);
    if(img) img.onload = img.onerror = null;
    gpu?.destroy(); gpu=null;
    canvas?.remove(); canvas=null;
  }
  function begin() {
    if (dead || reduced || gpu || !win.WebGLRenderingContext) return;
    canvas = doc.createElement('canvas');
    canvas.hidden = true;
    try { gpu=surface(canvas,waterFragment,stop); } catch { return stop(); }
    if (!gpu) return stop();
    painting.append(canvas);
    img = new win.Image();
    img.onload = () => {
      if (!gpu || dead || reduced) return;
      try {
        gpu.upload('artwork',img);
        start = win.performance.now();
        ready=true;
        if (win.ResizeObserver) {
          observer=new win.ResizeObserver(size);
          observer.observe(painting);
        }
        ease = new win.MutationObserver(schedule);
        ease.observe(root.parentElement || root, {attributes:true,subtree:true,attributeFilter:['inert','open'],childList:true});
        root.addEventListener('pointerdown',pulse,{passive:true});
        root.addEventListener('pointermove',move,{passive:true});
        win.addEventListener('resize',size);
        doc.addEventListener('visibilitychange',schedule);
        size();
      } catch { stop(); }
    };
    img.onerror=stop;
    img.src=url;
  }
  return {
    update(value) {
      reduced=!!value;
      if (reduced) stop();
      else begin();
    },
    destroy(){dead=true;stop();}
  };
}
