// Hero viewport: 3D hologram hand touching a glowing grid cube.
// A WebGL2 port of holo.c (SDF raymarcher): capsules joined with smooth-min for the hand,
// a rounded box for the cube, a ring floor, then a light quarter-resolution bloom.
//
// Pure WebGL2, no Three.js. The lifecycle pieces come from the earlier xr-hand.js / xr-robot.js:
// IntersectionObserver pause, reduced-motion / fine-pointer queries, context-loss fallback,
// ResizeObserver sizing and pagehide clean-up.

const stage = document.querySelector("[data-viewport]");
const canvas = stage?.querySelector("canvas[data-holo]");
const still = stage?.querySelector("[data-holo-still]");

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
const D2R = Math.PI / 180;

function showStill() {
  if (!stage) return;
  stage.dataset.scene = "still";
  if (canvas) canvas.hidden = true;
  if (still) still.hidden = false;
}

/* ------------------------------------------------------------------ */
/* Small vector / matrix helpers (row-major 3×3)                         */
/* ------------------------------------------------------------------ */
const v = (x, y, z) => [x, y, z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a) => mul(a, 1 / len(a));
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const rx = (a) => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const ry = (a) => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
const rz = (a) => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
const mm = (A, B) => A.map((row) => [0, 1, 2].map((c) => row[0] * B[0][c] + row[1] * B[1][c] + row[2] * B[2][c]));
const mv = (M, p) => [dot(M[0], p), dot(M[1], p), dot(M[2], p)];
const tr = (M) => [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]];
const flat = (M) => [...M[0], ...M[1], ...M[2]];
function axisAngle(k, a) {
  const [x, y, z] = k, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}
function orthonormalize(M) {
  const a = nrm(M[0]);
  const b = nrm(sub(M[1], mul(a, dot(a, M[1]))));
  return [a, b, cross(a, b)];
}

/* ------------------------------------------------------------------ */
/* Hand geometry — same numbers as holo.c build()                        */
/* Local frame: x across (thumb +x), y toward the fingers, z = back of hand */
/* ------------------------------------------------------------------ */
function buildHand() {
  const caps = []; // [a, b, ra, rb, group]
  const cap = (a, b, ra, rb, g) => caps.push([a, b, ra, rb, g]);
  let tip = null;
  function finger(base, splay, flex, L, r0, r1, g) {
    const dir = mv(rz(splay * D2R), v(0, 1, 0));
    const axis = nrm(cross(dir, v(0, 0, 1)));
    let p = base, d = dir, r = r0, acc = 0;
    const total = L[0] + L[1] + L[2];
    for (let i = 0; i < 3; i += 1) {
      d = mv(axisAngle(axis, -flex[i] * D2R), d);
      const q = add(p, mul(d, L[i]));
      acc += L[i];
      const rn = mix(r0, r1, acc / total);
      cap(p, q, r, rn, g);
      p = q;
      r = rn;
    }
    return p;
  }
  const K = [v(0.028, 0.084, 0), v(0.007, 0.089, 0.001), v(-0.014, 0.085, 0), v(-0.032, 0.075, -0.002)];
  const W = [v(0.016, 0.004, 0), v(0.005, 0, 0.002), v(-0.008, 0, 0.002), v(-0.018, 0.006, 0)];
  const pr = [0.0125, 0.0125, 0.012, 0.0115];
  for (let i = 0; i < 4; i += 1) cap(W[i], K[i], pr[i] * 1.05, pr[i], 0);
  cap(v(0, -0.09, -0.002), v(0, 0.005, 0), 0.024, 0.021, 0); // forearm
  tip = finger(K[0], -10, [8, 6, 4], [0.044, 0.026, 0.021], 0.0098, 0.0074, 1);
  finger(K[1], -2, [28, 34, 22], [0.048, 0.029, 0.022], 0.0102, 0.0076, 1);
  finger(K[2], 6, [40, 46, 28], [0.045, 0.027, 0.021], 0.0097, 0.0072, 1);
  finger(K[3], 14, [46, 50, 30], [0.034, 0.02, 0.018], 0.0086, 0.0064, 1);
  const t0 = v(0.02, 0.012, -0.004), t1 = v(0.047, 0.04, -0.014);
  cap(t0, t1, 0.0145, 0.0118, 0);
  const t2 = add(t1, mul(nrm(v(0.55, 0.8, -0.12)), 0.033));
  cap(t1, t2, 0.0115, 0.01, 1);
  const t3 = add(t2, mul(nrm(v(0.35, 0.92, -0.18)), 0.027));
  cap(t2, t3, 0.01, 0.0086, 1);
  return { caps, tip };
}

const HAND_BASE = { rx: -22 * D2R, ry: -28 * D2R, rz: -34 * D2R, pos: v(-0.045, -0.035, 0) };
const CUBE_BASE = { rx: 28 * D2R, ry: 38 * D2R, rz: 8 * D2R, half: 0.032, round: 0.0025 };
const handMatrix = (a, b, c) => mm(rz(c), mm(ry(b), rx(a))); // world = Rz·Ry·Rx·local + pos

function sdBox(p, h, r) {
  const q = p.map((x) => Math.abs(x) - h + r);
  return len(q.map((x) => Math.max(x, 0))) + Math.min(Math.max(q[0], Math.max(q[1], q[2])), 0) - r;
}

/* ------------------------------------------------------------------ */
/* Shaders                                                              */
/* ------------------------------------------------------------------ */
const VERT = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const SCENE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform vec2 uRes;
uniform vec3 uRo, uFw, uRt, uUp; uniform float uFov;
uniform vec4 uCapA[20]; uniform vec4 uCapB[20];
uniform mat3 uHandInv; uniform vec3 uHandPos; uniform vec3 uHandBound;
uniform mat3 uCubeInv; uniform vec3 uCubePos;
uniform vec3 uTip; uniform float uContact; uniform float uTime; uniform float uPulse;
const float CH = 0.032;
const vec3 ACC = vec3(0.47, 0.66, 0.98);

float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5*(b-a)/k, 0.0, 1.0); return mix(b, a, h) - k*h*(1.0-h); }
float sdCap(vec3 p, vec3 a, vec3 b, float ra, float rb){
  vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa,ba)/dot(ba,ba), 0.0, 1.0);
  return length(pa - ba*h) - mix(ra, rb, h);
}
float sdHand(vec3 pw){
  vec3 p = uHandInv * (pw - uHandPos);
  float bs = length(p - vec3(0.0, 0.06, 0.0));
  if (bs > 0.16) return bs - 0.15;
  float dp = 1e9, df = 1e9;
  for (int i = 0; i < 20; i++){
    vec4 A = uCapA[i]; vec4 B = uCapB[i];
    float g = step(5.0, B.w); float rb = B.w - 10.0*g;
    float d = sdCap(p, A.xyz, B.xyz, A.w, rb);
    if (g < 0.5) dp = smin(dp, d, 0.014); else df = smin(df, d, 0.0035);
  }
  return smin(dp, df, 0.007);
}
float sdBox(vec3 p, float h, float r){ vec3 q = abs(p) - h + r; return length(max(q,0.0)) + min(max(q.x,max(q.y,q.z)),0.0) - r; }
float sdCube(vec3 pw){ return sdBox(uCubeInv * (pw - uCubePos), CH, 0.0025); }
vec3 gradH(vec3 p){ const vec2 k = vec2(1.0,-1.0); float e = 0.0004;
  return normalize(k.xyy*sdHand(p+k.xyy*e) + k.yyx*sdHand(p+k.yyx*e) + k.yxy*sdHand(p+k.yxy*e) + k.xxx*sdHand(p+k.xxx*e)); }
vec3 gradC(vec3 p){ const vec2 k = vec2(1.0,-1.0); float e = 0.0003;
  return normalize(k.xyy*sdCube(p+k.xyy*e) + k.yyx*sdCube(p+k.yyx*e) + k.yxy*sdCube(p+k.yxy*e) + k.xxx*sdCube(p+k.xxx*e)); }
float hash(vec3 c){ return fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec2 sphere(vec3 ro, vec3 rd, vec3 c, float r){ vec3 oc = ro - c; float b = dot(oc, rd); float h = b*b - dot(oc,oc) + r*r;
  if (h < 0.0) return vec2(1e9, -1.0); h = sqrt(h); return vec2(-b - h, -b + h); }

void main(){
  vec2 frag = vUv * 2.0 - 1.0;
  float aspect = uRes.x / uRes.y;
  float u = frag.x * uFov * aspect, w = frag.y * uFov;
  vec3 ro = uRo; vec3 rd = normalize(uFw + uRt*u + uUp*w);
  float vg = 1.0 - 0.55*(u*u + w*w)/(uFov*uFov*1.6);
  vec3 col = vec3(0.075, 0.085, 0.105) * clamp(vg, 0.35, 1.0);

  // floor rings
  if (rd.y < 0.0){
    float t = (-0.085 - ro.y)/rd.y; vec3 p = ro + rd*t; float rr = length(p.xz);
    float ring = abs(mod(rr + 100.0, 0.035) - 0.0175); float lw = 0.0006*t/0.3 * (640.0/uRes.x);
    float line = 1.0 - smoothstep(lw*0.5, lw*1.6, 0.0175 - ring);
    float ang = atan(p.z, p.x); float rad = abs(mod(ang/6.28318*16.0 + 100.0, 1.0) - 0.5)*rr*6.28/16.0;
    float rl = 1.0 - smoothstep(lw*0.4, lw*1.4, rad);
    float fade = exp(-rr*7.0)*smoothstep(0.6, 0.25, t);
    col += ACC * max(1.0 - line, rl) * fade * 0.35 * 0.35;
  }

  // cube (skipped outside its bounding sphere)
  float pxk = 2.0*uFov/uRes.y; // world size of one pixel per unit distance
  float tC = 1e9, covC = 0.0;
  vec2 bc = sphere(ro, rd, uCubePos, CH*1.75);
  if (bc.y > 0.0){
    float t = max(bc.x, 0.05); float dm = 1e9, tm = t;
    for (int s = 0; s < 64; s++){ float d = sdCube(ro + rd*t); if (d < dm){ dm = d; tm = t; } if (d < 0.00005*t*8.0){ break; } t += d; if (t > bc.y) break; }
    covC = 1.0 - smoothstep(0.0, pxk*tm, dm);
    if (covC > 0.0) tC = tm;
  }
  if (tC < 1e8){
    vec3 bgc = col;
    vec3 p = ro + rd*tC; vec3 n = gradC(p); vec3 q = uCubeInv * (p - uCubePos);
    vec3 aq = abs(q); vec2 ab; float face;
    if (aq.x >= aq.y && aq.x >= aq.z){ ab = q.yz; face = q.x > 0.0 ? 0.0 : 1.0; }
    else if (aq.y >= aq.z){ ab = q.xz; face = q.y > 0.0 ? 2.0 : 3.0; }
    else { ab = q.xy; face = q.z > 0.0 ? 4.0 : 5.0; }
    vec2 uv = (ab + CH)/(2.0*CH)*3.0;
    vec2 cellId = clamp(floor(uv), 0.0, 2.0); vec2 f = fract(uv);
    float gl = min(min(f.x, 1.0-f.x), min(f.y, 1.0-f.y));
    float aa = max(fwidth(gl), 0.02);
    float grid = 1.0 - smoothstep(0.04 - aa, 0.04 + aa, gl);
    float ndl = 0.55 + 0.45*max(dot(n, normalize(vec3(-0.3, 0.8, 0.5))), 0.0);
    float cell = 0.78 + 0.22*hash(vec3(cellId, face));
    float dc = length(p - uTip);
    float cg = exp(-dc*dc/(0.012*0.012)) * uContact;
    float x = dc/0.006 - uTime*1.6;
    float rings = pow(0.5 + 0.5*cos(x*6.2832), 6.0) * exp(-dc/0.02) * uContact;
    float pulse = 0.0;
    if (uPulse >= 0.0 && uPulse < 1.0){ float pr = uPulse*0.07; pulse = exp(-pow((dc - pr)/0.0035, 2.0)) * (1.0 - uPulse) * 1.4; }
    vec3 panel = vec3(0.40, 0.70, 1.0) * cell * ndl * 0.98;
    vec3 c = panel*(1.0-grid) + vec3(1.25)*grid;
    vec3 e = CH - aq;
    float lo = min(e.x, min(e.y, e.z)), hi = max(e.x, max(e.y, e.z)); float mid = e.x + e.y + e.z - lo - hi;
    float isCorner = 1.0 - smoothstep(0.008, 0.010, hi);
    float th = mix(0.0011, 0.0030, isCorner);
    float onEdge = 1.0 - smoothstep(th, th + 0.0007 + fwidth(mid), mid);
    c = c*(1.0 - onEdge) + vec3(1.0)*onEdge*(0.85 + 0.6*isCorner);
    c += vec3(0.85, 0.92, 1.0) * (cg*0.55 + rings*0.28 + pulse);
    col = mix(bgc, c, covC);
  }

  // hand (skipped outside its bounding sphere)
  vec2 bh = sphere(ro, rd, uHandBound, 0.16);
  if (bh.y > 0.0){
    float t = max(bh.x, 0.05); float tH = 1e9; float dm = 1e9, tm = t;
    for (int s = 0; s < 96; s++){ float d = sdHand(ro + rd*t); if (d < dm){ dm = d; tm = t; } if (d < 0.00006*t*8.0){ break; } t += d*0.9; if (t > min(bh.y, tC)) break; }
    float covH = 1.0 - smoothstep(0.0, pxk*tm*1.2, dm);
    if (covH > 0.0 && tm < tC + 0.001) tH = tm;
    if (tH < 1e8){
      vec3 p = ro + rd*tH; vec3 n = gradH(p); vec3 pl = uHandInv * (p - uHandPos);
      float ndv = abs(dot(n, rd)); float fr = pow(1.0 - ndv, 2.6);
      float key = max(dot(n, normalize(vec3(-0.4, 0.6, 0.7))), 0.0);
      float scan = 0.88 + 0.12*(0.5 + 0.5*cos(pl.y*900.0));
      float alpha = (0.12 + 0.85*fr + 0.08*key)*scan;
      alpha *= smoothstep(-0.055, 0.0, pl.y);
      vec3 hc = ACC*(0.42 + 1.7*fr + 0.30*key) + vec3(pow(fr, 5.0)*0.5);
      float dt = length(p - uTip); float tipGlow = exp(-dt*dt/(0.007*0.007)) * mix(0.15, 1.0, uContact);
      hc += vec3(tipGlow*1.2);
      alpha = clamp(alpha + tipGlow*0.5, 0.0, 1.0) * covH;
      col = col*(1.0 - alpha) + hc*alpha;
    }
  }
  col = col/(1.0 + 0.15*col);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0/1.1));
  outColor = vec4(col, 1.0);
}`;

const BRIGHT = `#version 300 es
precision mediump float;
in vec2 vUv; out vec4 outColor; uniform sampler2D uTex; uniform vec2 uTexel;
void main(){
  vec3 c = 0.25*(texture(uTex, vUv + uTexel*vec2(-1.0,-1.0)).rgb + texture(uTex, vUv + uTexel*vec2(1.0,-1.0)).rgb
               + texture(uTex, vUv + uTexel*vec2(-1.0,1.0)).rgb + texture(uTex, vUv + uTexel*vec2(1.0,1.0)).rgb);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  outColor = vec4(c * smoothstep(0.40, 0.46, l), 1.0);
}`;

const BLUR = `#version 300 es
precision mediump float;
in vec2 vUv; out vec4 outColor; uniform sampler2D uTex; uniform vec2 uDir; uniform float uSigma;
void main(){
  vec3 acc = vec3(0.0); float wsum = 0.0;
  for (int i = -6; i <= 6; i++){
    float off = float(i) * max(uSigma/3.0, 1.0); float w = exp(-off*off/(2.0*uSigma*uSigma));
    acc += texture(uTex, vUv + uDir*off).rgb * w; wsum += w;
  }
  outColor = vec4(acc/wsum, 1.0);
}`;

const COMPOSE = `#version 300 es
precision mediump float;
in vec2 vUv; out vec4 outColor; uniform sampler2D uScene, uBloomA, uBloomB;
void main(){
  vec3 c = texture(uScene, vUv).rgb + 0.8*(0.8*texture(uBloomA, vUv).rgb + 0.7*texture(uBloomB, vUv).rgb);
  outColor = vec4(min(c, vec3(1.0)), 1.0);
}`;

/* ------------------------------------------------------------------ */
/* Mount                                                                */
/* ------------------------------------------------------------------ */
if (stage && canvas) {
  const allowLive = () => !reduceMotion.matches && finePointer.matches;
  if (!allowLive()) showStill();
  else {
    try {
      if (!mount()) showStill();
    } catch (error) {
      console.warn("Hologram scene unavailable; showing the still image.", error);
      showStill();
    }
  }
  // If the user's setting changes to reduced motion or touch, fall back to the still image.
  const onMode = () => {
    if (!allowLive()) {
      stage.dispatchEvent(new CustomEvent("holo:stop"));
      showStill();
    }
  };
  reduceMotion.addEventListener?.("change", onMode);
  finePointer.addEventListener?.("change", onMode);
}

function mount() {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
  if (!gl) return false;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const vs = compile(gl.VERTEX_SHADER, VERT);
  function program(fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i += 1) {
      const info = gl.getActiveUniform(p, i);
      const name = info.name.replace(/\[0\]$/, "");
      u[name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }
  const P = { scene: program(SCENE), bright: program(BRIGHT), blur: program(BLUR), compose: program(COMPOSE) };

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function target(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }
  let T = null;
  function freeTargets() {
    if (!T) return;
    Object.values(T).forEach((t) => {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fb);
    });
    T = null;
  }

  // Static geometry
  const hand = buildHand();
  const capA = new Float32Array(80), capB = new Float32Array(80);
  hand.caps.forEach(([a, b, ra, rb, g], i) => {
    capA.set([...a, ra], i * 4);
    capB.set([...b, rb + 10 * g], i * 4);
  });
  // Place the cube so the index tip just touches it (holo.c main()).
  const M0 = handMatrix(HAND_BASE.rx, HAND_BASE.ry, HAND_BASE.rz);
  const tip0 = add(mv(M0, hand.tip), HAND_BASE.pos);
  const Rc0 = mm(rz(CUBE_BASE.rz), mm(ry(CUBE_BASE.ry), rx(CUBE_BASE.rx)));
  const placeDir = nrm(v(0.55, 0.62, -0.25));
  let lo = 0, hi = 0.2;
  for (let it = 0; it < 60; it += 1) {
    const m = (lo + hi) / 2;
    const c = add(tip0, mul(placeDir, m));
    if (sdBox(mv(tr(Rc0), sub(tip0, c)), CUBE_BASE.half, CUBE_BASE.round) < 0.0012) lo = m;
    else hi = m;
  }
  const cubeBase = add(tip0, mul(placeDir, lo));

  // Camera (holo.c)
  const ro = v(0.03, 0.05, 0.4), ta = v(0.045, 0.035, 0);
  const fw = nrm(sub(ta, ro)), rt = nrm(cross(fw, v(0, 1, 0))), up = cross(rt, fw);
  const fov = Math.tan(19 * D2R);

  // State
  const cursor = { x: 0, y: 0, inside: false };
  const handS = { x: 0, y: 0 };
  let userRot = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const spin = { x: 0, y: 0 };
  let drag = null;
  let pulseStart = -10;
  let contact = 0;
  let scale = 0.6; // render resolution relative to CSS pixels (devicePixelRatio ignored)
  let fpsAcc = 0, fpsFrames = 0;
  let frame = 0, last = 0, time = 0, visible = true, onScreen = true, lost = false, stopped = false;

  function resize() {
    const w = Math.max(64, Math.round(stage.clientWidth * scale));
    const h = Math.max(48, Math.round(stage.clientHeight * scale));
    if (T && canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    freeTargets();
    const qw = Math.max(8, Math.round(w / 4)), qh = Math.max(6, Math.round(h / 4));
    T = { scene: target(w, h), a: target(qw, qh), b: target(qw, qh), c: target(qw, qh) };
  }

  function draw(prog, fb, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.p);
    return prog.u;
  }
  function bindTex(unit, tex, loc) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(loc, unit);
  }

  function render(dt) {
    resize();
    // Hand follows the cursor: only the whole-hand transform changes.
    const goalX = cursor.inside ? cursor.x : Math.sin(time * 0.5) * 0.06;
    const goalY = cursor.inside ? cursor.y : Math.sin(time * 0.8) * 0.05;
    const k = 1 - Math.exp(-5 * dt);
    handS.x += (goalX - handS.x) * k;
    handS.y += (goalY - handS.y) * k;
    const M = handMatrix(HAND_BASE.rx - handS.y * 10 * D2R, HAND_BASE.ry + handS.x * 10 * D2R, HAND_BASE.rz);
    const hpos = add(HAND_BASE.pos, v(handS.x * 0.035, handS.y * 0.025, 0));
    const tipW = add(mv(M, hand.tip), hpos);
    const bound = add(mv(M, v(0, 0.06, 0)), hpos);

    // Cube: slow float + drag rotation with inertia.
    if (!drag) {
      const damp = Math.exp(-2.5 * dt);
      spin.x *= damp;
      spin.y *= damp;
    }
    if (Math.abs(spin.x) + Math.abs(spin.y) > 1e-5) {
      userRot = orthonormalize(mm(mm(ry(spin.y * dt), rx(spin.x * dt)), userRot));
    }
    const Rc = mm(userRot, mm(Rc0, ry(time * 0.06)));
    const cpos = add(cubeBase, v(0, Math.sin(time * 0.9) * 0.0035, 0));
    const cubeInv = tr(Rc);

    // Contact: SDF distance from the index tip to the cube surface.
    const dTip = sdBox(mv(cubeInv, sub(tipW, cpos)), CUBE_BASE.half, CUBE_BASE.round);
    const goalContact = 1 - smoothstep(0.0015, 0.02, dTip);
    contact += (goalContact - contact) * (1 - Math.exp(-8 * dt));
    const pulse = (time - pulseStart) / 1.1;

    let u = draw(P.scene, T.scene.fb, T.scene.w, T.scene.h);
    gl.uniform2f(u.uRes, T.scene.w, T.scene.h);
    gl.uniform3fv(u.uRo, ro);
    gl.uniform3fv(u.uFw, fw);
    gl.uniform3fv(u.uRt, rt);
    gl.uniform3fv(u.uUp, up);
    gl.uniform1f(u.uFov, fov);
    gl.uniform4fv(u.uCapA, capA);
    gl.uniform4fv(u.uCapB, capB);
    gl.uniformMatrix3fv(u.uHandInv, true, flat(tr(M)));
    gl.uniform3fv(u.uHandPos, hpos);
    gl.uniform3fv(u.uHandBound, bound);
    gl.uniformMatrix3fv(u.uCubeInv, true, flat(cubeInv));
    gl.uniform3fv(u.uCubePos, cpos);
    gl.uniform3fv(u.uTip, tipW);
    gl.uniform1f(u.uContact, contact);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uPulse, pulse >= 0 && pulse < 1 ? pulse : -1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Bloom at quarter resolution: bright pass → blur (narrow) → blur again (wide).
    const q = T.a;
    u = draw(P.bright, T.a.fb, q.w, q.h);
    bindTex(0, T.scene.tex, u.uTex);
    gl.uniform2f(u.uTexel, 1 / T.scene.w, 1 / T.scene.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const s1 = Math.max(0.8, q.w * 0.0104); // ≈ holo.c sigma 5 @ 480 px
    const s2 = Math.max(1.5, q.w * 0.033);            // ≈ holo.c sigma 16 @ 480 px
    const blur = (src, dst, dx, dy, sigma) => {
      const bu = draw(P.blur, dst.fb, dst.w, dst.h);
      bindTex(0, src.tex, bu.uTex);
      gl.uniform2f(bu.uDir, dx / q.w, dy / q.h);
      gl.uniform1f(bu.uSigma, sigma);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    blur(T.a, T.b, 1, 0, s1);
    blur(T.b, T.c, 0, 1, s1); // c = narrow bloom
    blur(T.c, T.a, 1, 0, s2);
    blur(T.a, T.b, 0, 1, s2); // b = wide bloom

    u = draw(P.compose, null, canvas.width, canvas.height);
    bindTex(0, T.scene.tex, u.uScene);
    bindTex(1, T.c.tex, u.uBloomA);
    bindTex(2, T.b.tex, u.uBloomB);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function tick(now) {
    frame = 0;
    if (!visible || lost || stopped) return;
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    time += dt;
    render(dt);
    // Adaptive resolution: below 30 fps → lower; comfortably above → raise (0.35–0.75).
    if (dt > 0) {
      fpsAcc += dt;
      fpsFrames += 1;
      if (fpsAcc > 1) {
        const fps = fpsFrames / fpsAcc;
        if (fps < 30 && scale > 0.35) scale = Math.max(0.35, scale * 0.8);
        else if (fps > 55 && scale < 0.75) scale = Math.min(0.75, scale * 1.1);
        fpsAcc = 0;
        fpsFrames = 0;
      }
    }
    stage.dataset.scene = "ready";
    stage.dataset.renderScale = scale.toFixed(2);
    schedule();
  }
  function schedule() {
    if (!frame && visible && !lost && !stopped) frame = requestAnimationFrame(tick);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }

  const events = new AbortController();
  const on = (t, n, f, o = {}) => t.addEventListener(n, f, { ...o, signal: events.signal });
  const toNdc = (e) => {
    const r = stage.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
  };
  on(stage, "pointermove", (e) => {
    const [x, y] = toNdc(e);
    cursor.x = x;
    cursor.y = y;
    cursor.inside = true;
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      const dtp = Math.max(1 / 240, (e.timeStamp - drag.t) / 1000);
      drag.t = e.timeStamp;
      spin.y = clamp((dx * 0.012) / dtp, -12, 12);
      spin.x = clamp((dy * 0.012) / dtp, -12, 12);
      userRot = orthonormalize(mm(mm(ry(dx * 0.012), rx(dy * 0.012)), userRot));
    }
  }, { passive: true });
  on(stage, "pointerleave", () => { cursor.inside = false; });
  on(stage, "pointerdown", (e) => {
    if (e.button > 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0 };
    spin.x = spin.y = 0;
    stage.setPointerCapture?.(e.pointerId);
    stage.classList.add("is-dragging");
  });
  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (drag.moved < 5) pulseStart = time; // a click: one big contact wave
    if (e && e.timeStamp - drag.t > 80) spin.x = spin.y = 0; // released while still
    drag = null;
    stage.classList.remove("is-dragging");
  };
  on(stage, "pointerup", endDrag);
  on(stage, "pointercancel", endDrag);

  const updateVisible = () => {
    visible = onScreen && !document.hidden;
    if (visible) schedule();
    else stop();
  };
  const io = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    updateVisible();
  });
  io.observe(stage);
  on(document, "visibilitychange", updateVisible);
  const ro2 = new ResizeObserver(() => schedule());
  ro2.observe(stage);

  on(canvas, "webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    stop();
    showStill();
  });
  on(stage, "holo:stop", () => {
    stopped = true;
    stop();
  });
  on(window, "pagehide", (e) => {
    stop();
    if (e.persisted) return;
    events.abort();
    io.disconnect();
    ro2.disconnect();
    freeTargets();
    Object.values(P).forEach(({ p }) => gl.deleteProgram(p));
    gl.deleteBuffer(buf);
    gl.deleteVertexArray(vao);
  });
  on(window, "pageshow", (e) => { if (e.persisted) schedule(); });

  const hint = document.querySelector("[data-vp-hint]");
  if (hint) hint.textContent = "Drag to rotate · Click to pulse";

  canvas.hidden = false;
  if (still) still.hidden = true;
  resize();
  schedule();
  return true;
}
