// The fuel map as a place: 25 x 35 columns, one for each cell of the table, drawn with WebGL2 in one
// instanced call. The page says where the camera is and how far each change has gone.
export const COLS = 25, ROWS = 35, TALL = 12;
const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);

// ---- the numbers: a made-up map in the shape of a real one ----
const value = (c, r) => {
  const u = c / (COLS - 1), v = r / (ROWS - 1);
  return 2.05 * Math.exp(-3.4 * v) * (1 - u) + 5.1 * (1 - Math.exp(-3.1 * u ** (.55 + v * .55))) * (.60 + .30 * Math.sin(v * 3.3 + .1) + .13 * Math.sin(v * 9 + u * 3)) + .35 + 1.5 * u ** 6 * v;
};
export const track = (s) => [2 + 20.5 * s ** 1.15 + 1.6 * Math.sin(s * 9), 2 + 30 * s + 2.4 * Math.sin(s * 7 + 1)];   // where the made-up ride goes
export const before = [], after = [], rideAt = [], mark = [];
export const counts = { up: 0, down: 0, good: 0 };
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const h = value(c, r);
  let near = 1e9, at = -1;
  for (let k = 0; k <= 120; k++) { const [x, y] = track(k / 120), d = ((x - c) * 1.1) ** 2 + ((y - r) * .8) ** 2; if (d < near) { near = d; at = k / 120; } }
  const ridden = near < 4.6, n = Math.sin(c * .62 + r * .21) + .7 * Math.sin(r * .43 - c * .3 + 1.3), way = !ridden ? 0 : n > .35 ? 1 : n < -.35 ? -1 : 0;
  if (ridden) counts[way > 0 ? "up" : way < 0 ? "down" : "good"]++;
  before.push(h); after.push(h * (1 + way * (.10 + .10 * Math.abs(n)))); rideAt.push(ridden ? at : -1); mark.push(way);
}
const TOP = Math.max(...before, ...after);

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 a; layout(location=1) in vec3 n; layout(location=2) in vec2 q;
layout(location=3) in vec4 cell; layout(location=4) in vec2 ai;
uniform mat4 vp; uniform vec3 eye; uniform vec2 ball; uniform float sx,lift,grow,power,fix,fill,time;
out vec2 vq; out vec3 vn; out float vh,vy,vd,vnear,vr,vm; out vec2 vcell;
void main(){
  vec2 g=cell.xy; float k=mix(cell.z,cell.w,fix);
  float d2=dot((g-ball)*vec2(1.,.85),(g-ball)*vec2(1.,.85)); vnear=exp(-d2/2.6)*power;
  float far=length((g-vec2(12.,17.))/vec2(12.,17.));
  float up=smoothstep(0.,1.,clamp(grow*2.2-far*1.1,0.,1.));
  float h=(pow(k,1.5)+vnear*.10+.018*sin(time*1.3+g.x*.5+g.y*.35)*power)*lift*up*${TALL.toFixed(1)}+.05;
  vec3 p=vec3((g.x-12.)*sx+a.x*sx*fill,a.y*h,(g.y-17.)+a.z*fill);
  vq=q; vn=n; vh=k; vy=a.y; vcell=g; vr=ai.x; vm=ai.y; vd=distance(p,eye); gl_Position=vp*vec4(p,1.);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 vq; in vec3 vn; in float vh,vy,vd,vnear,vr,vm; in vec2 vcell; out vec4 o;
uniform sampler2D ink; uniform float num,ride,marks,fix,dim,flatness; uniform vec2 fog;
vec3 ramp(float k){ k=clamp(k,0.,1.); vec3 b=vec3(.13,.36,1.),c=vec3(.25,.80,1.),v=vec3(.52,.30,1.),p=vec3(1.,.25,.78);
  return k<.33?mix(b,c,k/.33):k<.66?mix(c,v,(k-.33)/.33):mix(v,p,(k-.66)/.34); }
void main(){
  vec3 tint=ramp((vh-.06)*1.08), flatc=mix(vec3(.05,.20,.62),mix(vec3(.30,.22,.74),vec3(.62,.13,.62),smoothstep(.62,1.,vh)),smoothstep(.25,.75,vh));
  float hit=vr>=0.?smoothstep(0.,.03,ride-vr):0.;
  vec3 way=vm>.5?vec3(1.,.32,.70):vm<-.5?vec3(.25,.92,1.):vec3(.27,.95,.68);
  vec3 body=mix(tint,way,hit*marks); float on=mix(1.,mix(.26,1.25,hit),dim);
  vec2 w=fwidth(vq)*1.3; vec2 e=min(vq,1.-vq); float line=1.-min(smoothstep(0.,w.x+.012,e.x),smoothstep(0.,w.y+.012,e.y));
  vec3 c;
  if(vn.y>.5){
    c=mix(body*.42,flatc,flatness); c+=body*line*mix(1.,.0,flatness); c+=vnear*vec3(.95,.9,1.)*.75;
    float t=texture(ink,(vcell+vec2(vq.x,vq.y))/vec2(${COLS}.,${ROWS}.)).a*num; c=mix(c,vec3(1.),t);
    if(hit*marks>.01&&abs(vm)>.5){ vec2 p=(vq-.5)*vec2(1.,vm>0.?1.:-1.); float tri=step(abs(p.x),(p.y+.26)*.62)*step(p.y,.26); c=mix(c,vec3(1.),tri*hit*marks*(1.-fix)); }
  } else {
    float shade=vn.z>.5?1.:.62; c=body*shade*(.05+.62*pow(vy,3.2)); c+=body*line*.55*vy; c+=vnear*body*.7*vy;
  }
  float f=1.-smoothstep(fog.x,fog.y,vd); c*=on; o=vec4(c*f,f);
}`;
const PVS = `#version 300 es
uniform mat4 vp; uniform vec3 at; uniform float size; void main(){ gl_Position=vp*vec4(at,1.); gl_PointSize=size; }`;
const PFS = `#version 300 es
precision highp float; uniform float glow; out vec4 o;
void main(){ float d=length(gl_PointCoord-.5)*2.; float a=max(0.,1.-d); vec3 c=vec3(1.)*pow(a,9.)*2.+vec3(1.,.36,.82)*pow(a,2.6)*.8; o=vec4(c*glow,0.); }`;

export function createScene(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const main = program(VS, FS), spark = program(PVS, PFS);
  // one box without its floor: position, normal, place on the face
  const box = [], face = (o, x, y, n) => { for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) box.push(...o.map((v, k) => v + x[k] * i + y[k] * j), ...n, i, j); };
  face([-.5, 1, -.5], [1, 0, 0], [0, 0, 1], [0, 1, 0]);
  face([-.5, 0, .5], [1, 0, 0], [0, 1, 0], [0, 0, 1]); face([.5, 0, -.5], [-1, 0, 0], [0, 1, 0], [0, 0, -1]);
  face([.5, 0, .5], [0, 0, -1], [0, 1, 0], [1, 0, 0]); face([-.5, 0, -.5], [0, 0, 1], [0, 1, 0], [-1, 0, 0]);
  const inst = []; before.forEach((h, i) => inst.push(i % COLS, i / COLS | 0, h / TOP, after[i] / TOP, rideAt[i], mark[i]));
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const buffer = (data) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); };
  const at = (i, n, stride, off, div) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(i, div); };
  buffer(box); at(0, 3, 8, 0, 0); at(1, 3, 8, 3, 0); at(2, 2, 8, 6, 0);
  buffer(inst); at(3, 4, 6, 0, 1); at(4, 2, 6, 4, 1);
  const bare = gl.createVertexArray(), tex = gl.createTexture();
  function write() {                                            // the figure on each cell
    const w = 80, h = 40, c = document.createElement("canvas"); c.width = COLS * w; c.height = ROWS * h;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = '500 24px "IBM Plex Mono",Consolas,monospace';
    before.forEach((v, i) => g.fillText(v.toFixed(3), (i % COLS + .5) * w, ((i / COLS | 0) + .54) * h));
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const ext = gl.getExtension("EXT_texture_filter_anisotropic"); if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  write(); document.fonts?.load('500 24px "IBM Plex Mono"').then(write, () => {});
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0);

  let W = 1, H = 1, cam = null, fine = 1;
  const F = 1 / Math.tan(.30);                                  // a long lens: 34 degrees high
  function size(quality = fine) {
    fine = quality;
    const r = Math.min(devicePixelRatio || 1, 1.6) * fine; W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
    const w = Math.round(W * r), h = Math.round(H * r); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
  }
  function look(s) {
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), cp = Math.cos(s.pitch), sp = Math.sin(s.pitch);
    const R = [cy, 0, -sy], U = [-sy * sp, cp, -cy * sp], B = [sy * cp, sp, cy * cp], E = [s.x + B[0] * s.dist, s.y + B[1] * s.dist, s.z + B[2] * s.dist];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], fx = F * H / W, n = 1, f = 900, A = (f + n) / (n - f), C = 2 * f * n / (n - f);
    const rows = [R, U, B].map((v) => [...v, -dot(v, E)]), m = new Float32Array(16);
    for (let j = 0; j < 4; j++) {                               // projection with a shifted centre, times the view
      m[j * 4] = fx * rows[0][j] - s.ox * rows[2][j]; m[j * 4 + 1] = F * rows[1][j] - s.oy * rows[2][j];
      m[j * 4 + 2] = A * rows[2][j] + (j === 3 ? C : 0); m[j * 4 + 3] = -rows[2][j];
    }
    cam = { m, E, R, U, B, fx, ox: s.ox, oy: s.oy };
  }
  const heightAt = (c, r, s) => { const i = Math.round(clamp(r, 0, ROWS - 1)) * COLS + Math.round(clamp(c, 0, COLS - 1)); return ((before[i] + (after[i] - before[i]) * s.fix) / TOP) ** 1.5 * s.lift * TALL; };
  return {
    size,
    /** Distance and sideways stretch at which the table, seen from above, just covers a rectangle of the page. */
    cover(rect) {
      return { dist: ROWS * F * H / (2 * rect.height), sx: rect.width / rect.height * ROWS / COLS,
        ox: (rect.left + rect.width / 2 - W / 2) / (W / 2), oy: -(rect.top + rect.height / 2 - H / 2) / (H / 2) };
    },
    /** The cell under a point of the page, from the last picture. */
    pick(px, py, s) {
      if (!cam) return null;
      const nx = (px / W * 2 - 1 - cam.ox) / cam.fx, ny = (1 - py / H * 2 - cam.oy) / F, d = [0, 1, 2].map((k) => cam.R[k] * nx + cam.U[k] * ny - cam.B[k]);
      if (d[1] >= -.01) return null;
      const t = (TALL * s.lift * .36 - cam.E[1]) / d[1], c = (cam.E[0] + d[0] * t) / s.sx + 12, r = cam.E[2] + d[2] * t + 17;
      return c > -1 && c < COLS && r > -1 && r < ROWS ? [clamp(c, 0, COLS - 1), clamp(r, 0, ROWS - 1)] : null;
    },
    /** Where the top of a cell is on the page. */
    place(c, r, s) {
      const p = [(c - 12) * s.sx, heightAt(c, r, s) + 1.2 * s.power, r - 17, 1], q = [0, 1, 3].map((i) => p.reduce((a, v, j) => a + v * cam.m[j * 4 + i], 0));
      return [(q[0] / q[2] + 1) / 2 * W, (1 - q[1] / q[2]) / 2 * H];
    },
    draw(s) {
      look(s);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(main.p); gl.bindVertexArray(vao); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniformMatrix4fv(main.u.vp, false, cam.m); gl.uniform3fv(main.u.eye, cam.E); gl.uniform2f(main.u.ball, s.ball[0], s.ball[1]); gl.uniform2f(main.u.fog, s.fog[0], s.fog[1]);
      for (const k of ["sx", "lift", "grow", "power", "fix", "fill", "time", "num", "ride", "marks", "dim", "flatness"]) gl.uniform1f(main.u[k], s[k]);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, COLS * ROWS);
      if (s.power > .02) {
        gl.useProgram(spark.p); gl.bindVertexArray(bare); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
        gl.uniformMatrix4fv(spark.u.vp, false, cam.m); gl.uniform1f(spark.u.glow, s.power * Math.min(s.grow * 1.2, 1));
        gl.uniform3f(spark.u.at, (s.ball[0] - 12) * s.sx, heightAt(...s.ball, s) + 1.7, s.ball[1] - 17); gl.uniform1f(spark.u.size, Math.min(canvas.height * .16, 170));
        gl.drawArrays(gl.POINTS, 0, 1); gl.depthMask(true); gl.disable(gl.BLEND);
      }
    },
  };
}
