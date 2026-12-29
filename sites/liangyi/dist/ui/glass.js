// 一张三角形驱动两种光学效果。静态原画或 DOM 牌面在第一帧之前始终可见。
export const planeVertex = `
attribute vec2 aPoint;
varying vec2 uv;
void main(){
  uv = aPoint * vec2(0.5,-0.5) + 0.5;
  gl_Position = vec4(aPoint, 0.0, 1.0);
}`;

export function surface(canvas, fragment, onLost) {
  const win = canvas.ownerDocument.defaultView;
  if (!win.WebGLRenderingContext) return null;
  const gl = canvas.getContext('webgl', {
    antialias: false, depth: false, stencil: false, alpha: true,
    premultipliedAlpha: false, powerPreference: 'low-power',
  });
  if (!gl) return null;
  const program = gl.createProgram();
  const textures = new Map();
  const names = new Map();
  let buffer;
  let dead = false;
  const lost = () => { if (!dead) onLost?.(); };
  function destroy() {
    if (dead) return;
    dead = true;
    canvas.removeEventListener('webglcontextlost', lost);
    if (!gl.isContextLost()) {
      for (const tex of textures.values()) gl.deleteTexture(tex);
      if (buffer) gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    textures.clear();
    names.clear();
  }
  function uniform(name) {
    if (!names.has(name)) names.set(name, gl.getUniformLocation(program, name));
    return names.get(name);
  }
  function vec(name, ...v) {
    if (dead) return;
    const loc = uniform(name);
    if (loc == null) return;
    if (v.length === 1) gl.uniform1f(loc, v[0]);
    else if (v.length === 2) gl.uniform2f(loc, ...v);
    else if (v.length === 3) gl.uniform3f(loc, ...v);
    else if (v.length === 4) gl.uniform4f(loc, ...v);
  }
  function upload(name, image, unit = 0) {
    if (dead) return;
    if (!textures.has(name)) textures.set(name, gl.createTexture());
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, textures.get(name));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.uniform1i(uniform(name), unit);
  }
  function resize(w, h) {
    if (dead) return;
    const width = Math.max(1, Math.round(w));
    const height = Math.max(1, Math.round(h));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  function draw() {
    if (!dead && !gl.isContextLost()) gl.drawArrays(gl.TRIANGLES,0,3);
  }
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, planeVertex], [gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        destroy();
        return null;
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) { destroy(); return null; }
    gl.useProgram(program);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    const coord = gl.getAttribLocation(program,'aPoint');
    gl.enableVertexAttribArray(coord);
    gl.vertexAttribPointer(coord, 2, gl.FLOAT, false, 0, 0);
    canvas.addEventListener('webglcontextlost',lost);
    return { upload, vec, resize, draw, destroy };
  } catch { destroy(); return null; }
}
