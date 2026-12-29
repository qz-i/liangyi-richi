import { surface } from './glass.js';

// Only the garden is refracted. Real tiles, numeric readouts and input hit
// boxes stay in the DOM and never go through a full-screen post-process.
export const lensFragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D leaves;
uniform vec2 viewport;
uniform vec2 light;
uniform vec3 pulse;
uniform float time;
uniform vec4 dial, player0, player1, player2, player3;
uniform float zoom;
uniform vec3 cloth0, cloth1, cloth2, cloth3;
uniform float dyed;

// Keep the light and wave displacement in the source texture. Grade just
// its pigments, before applying the optical rim on top of the fabric.
vec3 dye(vec3 source) {
  float t=clamp((dot(source,vec3(.2126,.7152,.0722))-.11)/.24,0.,3.);
  vec3 shade=mix(cloth0,cloth1,min(t,1.));
  shade=mix(shade,cloth2,clamp(t-1.,0.,1.));
  return mix(shade,cloth3,max(0.,t-2.));
}

vec2 bend=vec2(0.);
vec3 shine=vec3(0.);
float bell(float t){return exp(-t*t);}

// SDF of a rounded pane in CSS px. Its normal tilts near the edge as on
// a ground glass lens. Split the strongest grazing reflection into two tints.
void lens(vec2 p,vec4 box,float corner) {
  vec2 delta=p-box.xy;
  vec2 edge=abs(delta)-box.zw;
  if(max(edge.x,edge.y)>6. || box.z<1.)return;
  float r=min(corner,min(box.z,box.w)*.86);
  vec2 q=edge+r;
  vec2 o=max(q,0.);
  float d=length(o)+min(max(q.x,q.y),0.)-r;
  if(d>5. || d< -18.)return;
  vec2 axis=q.x>q.y ? vec2(1.,0.) : vec2(0.,1.);
  vec2 normal=sign(delta)*(dot(o,o)>.0001 ? normalize(o) : axis);
  float rim=bell((d+2.6)*.18);
  vec2 lamp=normalize((light-.5)*1.25+vec2(-.44,-.84));
  float f=dot(normal,lamp);
  float facing=.19+.68*max(f,0.)+.2*max(-f,0.);
  bend+=normal*(7.*rim-2.75*bell((d-1.65)*.62));
  vec3 prism=mix(vec3(.38,.98,.93),vec3(.92,1.,.57),.5+.5*sin(f*4.3+time*.35));
  shine+=prism*(.32*bell((d+.35)*.87)+.085*rim)*facing
          -vec3(.01,.053,.033)*bell((d-2.15)*.76);
}

void main(){
  vec2 p=uv*viewport;
  vec2 diff=uv-.5;
  float edge=smoothstep(.16,.65,length(diff));
  vec2 flow=vec2(sin(uv.y*7.+time*.27+uv.x*3.),cos(uv.x*6.4-time*.22+uv.y*1.7));
  vec2 st=.5+diff*vec2(zoom,1.)*.977;
  st+=((light-.5)*.011+.0048*flow)*edge;
  float t=max(.0,pulse.z);
  if(t<.86){
    vec2 outwards=p-pulse.xy;
    float l=length(outwards);
    float wave=(l-t*(277.-80.*t)-8.)*.063;
    float k=bell(wave*.7)*(1.-smoothstep(.03,.86,t));
    bend+=outwards/(l+.01)*sin(wave*2.)*k*4.6;
    shine+=vec3(.091,.14,.083)*k*(.5+.5*cos(wave*3.6));
  }
  lens(p,dial,clamp(viewport.x*.0175,16.,27.));
  float r=clamp(viewport.x*.0172,14.,27.);
  lens(p,player0,r);lens(p,player1,r);lens(p,player2,r);lens(p,player3,r);
  vec3 col=texture2D(leaves,st+bend/viewport).rgb;
  vec2 throwLight=(uv-light)*vec2(viewport.x/viewport.y,1.);
  float glow=exp(-dot(throwLight,throwLight)*14.);
  float ray=sin(st.x*15.+st.y*5.4+.56*sin(3.2*st.y+time*.21)+time*.20);
  col+=vec3(.038,.048,.024)*glow+vec3(.025,.031,.013)*edge*ray;
  if(dyed>0.) {
    vec3 mapped=dye(col);
    // A narrow dark caustic stays visible even on the white glass.
    float pearl=smoothstep(.6,.94,dot(cloth1,vec3(.2126,.7152,.0722)));
    col=mix(col,mapped,dyed);
    shine=mix(shine,shine.g*mix(vec3(1.),cloth3,.32),dyed*.85);
    shine-=dyed*pearl*vec3(.065,.052,.04)*clamp(length(bend)/7.,0.,1.);
  }
  gl_FragColor=vec4(col+shine,1.);
}`;

const panes = ['dial','player0','player1','player2','player3'];
const limit = n => Math.min(1,Math.max(0,n));
const noop = () => {};

// The active frame loop is reserved for playing, not the guide, modal or
// settlement. No canvas readback and no DOM measurements on idle frames.
export function mountRefraction(state) {
  const {table,compass,seats} = state.elements;
  const doc=table.ownerDocument, win=doc.defaultView;
  if (!win.requestAnimationFrame) return {paint:noop,setPalette:noop,destroy:noop};
  const prefs=win.matchMedia?.('(prefers-reduced-transparency: reduce), (prefers-contrast: more)');
  const control=new win.AbortController();
  const listen=(el,name,fn)=>el?.addEventListener?.(name,fn,{passive:true,signal:control.signal});
  const items=[compass,...seats.map(seat=>seat.identity)];
  const canvas=doc.createElement('canvas');
  canvas.className='ly-refraction';
  canvas.setAttribute('aria-hidden','true');
  const image=new win.Image();
  let context=null, halted=false, dead=false, raf=0, bounds, dirty=true, ready=false;
  let active=false, hot=null, cx=0,cy=0, pointerFrame=0;
  let last=0, at=0, tick=0, fade=-3000, tapX=0, tapY=0;
  let lx=.38,ly=.28,tx=lx,ty=ly;
  const budget=win.matchMedia?.('(pointer: coarse)')?.matches ? 640000 : 1170000;
  let scale=1, late=0;
  let stops=null, previous=null, changedAt=0, transitioning=false;
  function setPalette(ramp) {
    previous=stops;
    stops=ramp;
    changedAt=win.performance.now();
    transitioning=true;
    if(!active||!context)previous=stops;
    if(!active)canvas.removeAttribute('data-ready');
  }
  function dyeFrame(now) {
    if(!transitioning)return;
    const t=previous===stops?1:1-(1-limit((now-changedAt)/230))**3;
    context.vec('dyed',stops ? previous ? 1 : t : previous ? 1-t : 0);
    const colors=stops||previous;
    if(colors)for(let i=0;i<4;i++) {
      const to=colors[i], from=previous?.[i]||to;
      context.vec('cloth'+i,...to.map((c,j)=>from[j]+(c-from[j])*t));
    }
    transitioning=t<1;
  }
  function stopPass() {
    if(raf)win.cancelAnimationFrame(raf);
    raf=0;last=0;late=0;
  }
  function release() {
    stopPass();
    canvas.removeAttribute('data-ready');
    canvas.remove();
    context?.destroy();
    context=null;
  }
  function fallback(){halted=true;release();}
  function measure() {
    bounds=table.getBoundingClientRect();
    const {width:w,height:h}=bounds;
    if(w<=1||h<=1)return false;
    if(context){
      const dpr=Math.min(1.5,win.devicePixelRatio||1,Math.sqrt(budget/(w*h)))*scale;
      context.resize(w*dpr,h*dpr);
      context.vec('viewport',w,h);
      context.vec('zoom',w<=700 && w<h ? 1/1.18 : 1);
      for(const [n,node] of items.entries()){
        const rect=node.getBoundingClientRect();
        context.vec(panes[n],rect.left-bounds.left+rect.width*.5,rect.top-bounds.top+rect.height*.5,rect.width*.5,rect.height*.5);
      }
    }
    dirty=false;
    return true;
  }
  function mark(){dirty=true;}
  function glFrame(now) {
    raf=0;
    if(dead||!context||!active)return;
    const engaged=transitioning||now-at<1000||now-fade<900;
    const gap=now-last;
    if(!last||gap>=(engaged?30:63)){
      if(dirty&&!measure())return;
      // Drop the wallpaper resolution first when the GPU is overloaded.
      if(last && gap>105 && gap<460 && ++late>=6 && scale>.58){
        scale*=.78;dirty=true;late=0;
      }
      const span=last?Math.min(100,gap):16;
      last=now;
      tick=(tick+span*.001)%3600;
      const follow=1-Math.exp(-span/140);
      lx+=(tx-lx)*follow;ly+=(ty-ly)*follow;
      dyeFrame(now);
      context.vec('time',tick);
      context.vec('light',lx,ly);
      context.vec('pulse',tapX,tapY,(now-fade)*.001);
      context.draw();
      if(!canvas.hasAttribute('data-ready'))canvas.setAttribute('data-ready','');
    }
    raf=win.requestAnimationFrame(glFrame);
  }
  function start() {
    if(!active||halted||dead||!ready||raf)return;
    if(!context){
      try {
        context=surface(canvas,lensFragment,fallback);
        if(!context)return fallback();
        context.upload('leaves',image);
        table.prepend(canvas);
        dirty=true;
      } catch {fallback();return;}
    }
    raf=win.requestAnimationFrame(glFrame);
  }
  function paint() {
    if(dead)return;
    const phase=state.view?.stage;
    active=Boolean(state.motion && !prefs?.matches && !doc.hidden && !table.closest('[inert],[hidden]') &&
      (phase==='turn'||phase==='claim'));
    dirty=true;
    if(!active) {
      stopPass();
      if(!state.motion||prefs?.matches)canvas.removeAttribute('data-ready');
      return;
    }
    if(!win.WebGLRenderingContext||halted)return;
    if(!image.hasAttribute('src')){
      image.decoding='async';
      image.onload=()=>{ready=true;start();};
      image.onerror=fallback;
      image.src=globalThis.__LY_FILES__?.['art/verdant.webp'] || './art/verdant.webp';
    }
    start();
  }
  function point(e) {
    if(!active||e.isPrimary===false)return;
    const target=e.target.closest?.('.ly-command,.ly-action,.ly-compass-inner');
    if(hot!==target){
      hot?.style.removeProperty('--shine-x');hot?.style.removeProperty('--shine-y');
      hot=target;
    }
    cx=e.clientX;cy=e.clientY;
    at=win.performance.now();
    if(bounds?.width>0){
      tx=limit((cx-bounds.left)/bounds.width);ty=limit((cy-bounds.top)/bounds.height);
    }
    if(!hot||pointerFrame)return;
    pointerFrame=win.requestAnimationFrame(()=>{
      pointerFrame=0;
      if(!hot?.isConnected||!active)return;
      const box=hot.getBoundingClientRect();
      hot.style.setProperty('--shine-x',Math.round(100*limit((cx-box.left)/(box.width||1)))+'%');
      hot.style.setProperty('--shine-y',Math.round(100*limit((cy-box.top)/(box.height||1)))+'%');
    });
  }
  function tap(e) {
    if(!active||e.isPrimary===false||e.button>0)return;
    point(e);
    if(!bounds)return;
    tapX=e.clientX-bounds.left;tapY=e.clientY-bounds.top;
    fade=win.performance.now();
  }
  listen(table,'pointermove',point);listen(table,'pointerdown',tap);
  listen(table,'pointerleave',()=>{tx=.38;ty=.28;hot=null;});
  listen(doc,'visibilitychange',paint);listen(prefs,'change',paint);
  listen(win,'resize',()=>{mark();start();});
  const resize=win.ResizeObserver?new win.ResizeObserver(()=>{mark();start();}):null;
  if(resize)for(const el of [table,...items])resize.observe(el);
  const gating=win.MutationObserver?new win.MutationObserver(paint):null;
  for(let node=table;node;node=node.parentElement)
    gating?.observe(node,{attributes:true,attributeFilter:['hidden','inert']});
  return {paint,setPalette,destroy(){
    dead=true;control.abort();resize?.disconnect();gating?.disconnect();
    image.onload=null;image.onerror=null;
    if(pointerFrame)win.cancelAnimationFrame(pointerFrame);
    release();
  }};
}
