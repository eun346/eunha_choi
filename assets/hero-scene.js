// Hero 3D viewport — a precise "scene view": hologram hand touching a grid cube.
// Three.js r160 + the official GLTFLoader addon (bloom is a small custom pass).
//
// Hand: WebXR Input Profiles "generic-hand" (left), MIT, (c) 2019 Amazon — posed with its
// 25-joint rig, baked and Loop-subdivided by tools/pose_hand.py (assets/models/hand-v5.glb).
// Landmark dots sit on the rig's real joints (fingertips excluded).
//
// Interaction: mouse parallax (±5° yaw, ±3° pitch) + drag to orbit (±35° / ±20°), eases back on
// pointer leave. No zoom, pan or auto-spin. Click (< 5 px of travel) = press pulse on the cube.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const hero = document.querySelector(".hero");
const host = hero?.querySelector("[data-hero-scene]");
const canvas = host?.querySelector("canvas");
const hint = hero?.querySelector("[data-scene-hint]");
const gizmo = hero?.querySelector("[data-scene-axes]");

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
const narrow = matchMedia("(max-width: 48em)");
// The composition was tuned in a 736x607 scene box (1440x900, R4). When the box is taller than that
// aspect (the full-height desktop hero, tablet, phone), the camera frames that reference box (same scale
// and place across the scene width) and the extra height is split above/below it (FRAME_ANCHOR 0.5).
// The hand and cube keep their size and place relative to the scene width, and one still image
// (object-fit: cover, centred) lines up with the first WebGL frame on every box up to 736x1006.
const FRAME_REF_ASPECT = 736 / 607;
const FRAME_ANCHOR = 0.5;
const isMobile = () => !finePointer.matches || narrow.matches;
// Pose candidates for review: ?hand=a|b|c loads assets/models/hand-v6<x>.glb (its base view rides in the GLB).
// ?hand=v7a|v7b loads assets/models/hand-v7.glb: FUZE Technologies' static left "point1" hand, placed by V7 below.
// Default hand: v7a. ?hand=v7b (other candidate), ?hand=a|b|c (v6 candidates) and ?hand=v5 (previous hand) stay for comparison.
const HAND_VARIANT = (() => { try { const v = new URLSearchParams(location.search).get("hand") || ""; return /^([abc]|v7[ab]|v5)$/.test(v) ? v : "v7a"; } catch { return "v7a"; } })();
const IS_V7 = HAND_VARIANT.startsWith("v7");
// v7 placement (degrees), applied in camera space at the base view: flip the back of the hand toward the camera
// (Y 180), turn about the hand's own long axis (handYaw), tip the fingers into the screen (tiltX), then turn
// in the screen plane so the index points up-right (rollZ). scale: model metres -> scene units; the wrist
// cross-section (model y = 0) becomes the origin. view: base camera + framing for this hand.
const V7_WRIST = [-0.0007, 0, 0.0044];
const V7 = {
  v7a: { handYaw: -20, tiltX: -15, rollZ: -45, scale: 1.12, cubeScale: 1.3, view: { yaw: 8, pitch: 20, fill: 1.27, shiftX: 0.19, shiftY: 0.2 } }, // chosen: back of the hand wider, hand ~1.35x, cube 1.3x
  v7b: { handYaw: -55, tiltX: -15, rollZ: -45, scale: 0.83, view: {"yaw": 8, "pitch": 20, "fill": 0.9743, "shiftX": 0.1203, "shiftY": 0.1851} },
};
const MODEL_URL = new URL(IS_V7 ? "./models/hand-v7.glb?v=2" : HAND_VARIANT === "v5" ? "./models/hand-v5.glb?v=4" : `./models/hand-v6${HAND_VARIANT}.glb?v=1`, import.meta.url).href;
// Base view, fitted together with the hand pose to the reference with 2D keypoints at 1440x900 (tools/fit_hand.py).
const VIEW_DEFAULT = { yaw: 7.4, pitch: 15.52, fill: 0.9234, shiftX: 0.1309, shiftY: 0.1718 }; // = tools/hand-pose.json "view"
let VIEW = IS_V7 ? { ...VIEW_DEFAULT, ...V7[HAND_VARIANT].view } : VIEW_DEFAULT; // v6: replaced by the GLB's own view (glTF extras)
const COORD_SCALE = 10; // probe read-out: decimetres, origin at the cube centre

// Existing tokens only: --accent #78A9FA, --hw #BBD5FF
const ACC = new THREE.Color("#78A9FA");
const HW = new THREE.Color("#BBD5FF");
const D2R = Math.PI / 180;

function setLive(on) {
  host?.classList.toggle("is-live", on);
  if (hint) hint.hidden = !on;
  gizmo?.toggleAttribute("hidden", !on); // SVG has no .hidden property
}

if (host && canvas) {
  setLive(false);
  if (hint) hint.textContent = !isMobile() ? "Drag to orbit · Click to interact" : "Swipe to orbit · Tap to interact";
  start().catch((error) => {
    console.warn("Hero 3D scene unavailable; keeping the still image.", error);
    setLive(false);
  });
}

async function start() {
  const probe = document.createElement("canvas");
  if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) throw new Error("WebGL not available");
  const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
  mount(gltf);
}

/* ------------------------------------------------------------------ */
/* Shaders                                                              */
/* ------------------------------------------------------------------ */
const HAND_VERT = /* glsl */ `
uniform vec3 uAxis;
varying vec3 vN; varying vec3 vV; varying float vAlong; varying vec3 vLocal;
void main(){
  vLocal = position;
  vAlong = dot(position, uAxis);                // distance from the wrist along the hand
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const HAND_FRAG = /* glsl */ `
uniform vec3 uColor; uniform vec3 uHi; uniform vec3 uTip; uniform float uTipGlow; uniform float uRim;
varying vec3 vN; varying vec3 vV; varying float vAlong; varying vec3 vLocal;
void main(){
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(1.0 - ndv, 2.6) * 0.75;        // ~25% softer rim than the previous version
  float fade = smoothstep(-0.005, 0.045, vAlong); // fades out toward the wrist
  float tip = exp(-pow(length(vLocal - uTip) / 0.007, 2.0)) * uTipGlow;
  float fres = pow(1.0 - ndv, 4.0) * uRim;       // fresnel edge light (v7): the outline glows in --accent
  vec3 col = uColor * (0.05 + 0.5 * rim + fres) + uHi * tip * 0.7;
  float a = (0.035 + 0.4 * rim + 0.6 * fres) * fade + tip * 0.45;
  gl_FragColor = vec4(col * fade * 0.75, a * 0.42);
}`;
const WIRE_VERT = /* glsl */ `
uniform vec3 uAxis; varying float vAlong;
void main(){ vAlong = dot(position, uAxis); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const WIRE_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; varying float vAlong;
void main(){ float fade = smoothstep(0.0, 0.05, vAlong); gl_FragColor = vec4(uColor * uOpacity * fade, uOpacity * fade * 0.5); }`;
const DOT_VERT = /* glsl */ `
uniform float uSize; uniform vec3 uAxis; varying float vFade;
void main(){ vFade = smoothstep(-0.01, 0.02, dot(position, uAxis)); gl_PointSize = uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const DOT_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; varying float vFade;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.25, d);
  gl_FragColor = vec4(uColor * a * uOpacity * vFade, a * uOpacity * vFade);
}`;
const CUBE_VERT = /* glsl */ `
uniform vec3 uContact;
varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){
  vec3 p = position;
  vP = p;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const CUBE_FRAG = /* glsl */ `
uniform float uHalf; uniform vec3 uColor; uniform vec3 uHi; uniform vec3 uContact;
uniform float uPulse; uniform float uTouch;
varying vec3 vP; varying vec3 vN; varying vec3 vV;
float gridLine(vec2 uv, float cells, float width){
  vec2 g = (uv + uHalf) / (2.0 * uHalf) * cells;
  vec2 f = abs(fract(g) - 0.5);
  float l = 0.5 - max(f.x, f.y);
  float w = fwidth(l);
  return 1.0 - smoothstep(width, width + w * 1.5, l);
}
void main(){
  vec3 a = abs(vP); vec2 uv;
  if (a.x >= a.y && a.x >= a.z) uv = vP.yz; else if (a.y >= a.z) uv = vP.xz; else uv = vP.xy;
  float main3 = gridLine(uv, 4.0, 0.018); // 4x4 per face; same cell size on every face, so lines meet at the edges
  float fine = 0.0;
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  float fres = pow(1.0 - ndv, 2.2);
  float front = gl_FrontFacing ? 1.0 : 0.4;
  float d = length(vP - uContact);
  float touch = exp(-pow(d / (uHalf * 0.3), 2.0)) * uTouch;
  float ring = 0.0, flash = 0.0;
  if (uPulse >= 0.0 && uPulse < 1.0) {
    float r = uPulse * uHalf * 1.6;                 // one ring spreading across the touched face
    ring = exp(-pow((d - r) / (uHalf * 0.06), 2.0)) * (1.0 - uPulse);
    flash = exp(-pow(d / (uHalf * 0.3), 2.0)) * (1.0 - uPulse) * 0.5; // small brightening at the contact
  }
  vec3 ringCol = mix(uHi, uColor, clamp(uPulse, 0.0, 1.0)); // --hw at the centre, fading to --accent
  vec3 col = uColor * (0.06 + 0.25 * fres + main3 * 0.5) + uHi * (touch * 0.7 + flash * 0.6) + ringCol * ring * 0.9;
  float alpha = (0.04 + 0.16 * fres + main3 * 0.4 + touch * 0.4 + ring * 0.6 + flash * 0.4) * front;
  gl_FragColor = vec4(col * front, clamp(alpha, 0.0, 1.0) * 0.75);
}`;
const FLOOR_VERT = /* glsl */ `
varying vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FLOOR_FRAG = /* glsl */ `
uniform vec3 uColor; uniform vec3 uGray; uniform vec3 uCenter; uniform float uStep; uniform float uBase;
uniform float uActive; uniform vec3 uCursor; uniform vec3 uCam;
varying vec3 vW;
void main(){
  vec2 p = vW.xz / uStep;
  vec2 g = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(1e-4)); // ~1 px lines at any distance
  float line = 1.0 - min(min(g.x, g.y), 1.0);
  float r = length(vW.xz - uCenter.xz);
  float edge = smoothstep(0.85, 0.15, r);                       // fades toward the edges
  float far = smoothstep(1.8, 0.3, length(vW - uCam));          // dimmer with distance
  float glow = exp(-pow(length(vW.xz - uCursor.xz) / (3.0 * uStep), 2.0)) * uActive; // ~3 cells
  float a = line * edge * far * (uBase + 0.02 * uActive + 0.5 * glow);
  gl_FragColor = vec4(mix(uGray, uColor, glow) * a, a);
}`;
const FS_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tDiffuse; uniform float uThreshold; varying vec2 vUv;
void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = max(c.r, max(c.g, c.b)); gl_FragColor = c * smoothstep(uThreshold, uThreshold + 0.25, l); }`;
const BLUR_FRAG = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec4 s = texture2D(tDiffuse, vUv) * 0.227;
  s += (texture2D(tDiffuse, vUv + uDir * 1.385) + texture2D(tDiffuse, vUv - uDir * 1.385)) * 0.316;
  s += (texture2D(tDiffuse, vUv + uDir * 3.231) + texture2D(tDiffuse, vUv - uDir * 3.231)) * 0.070;
  gl_FragColor = s;
}`;
const COMPOSE_FRAG = /* glsl */ `
uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uStrength; varying vec2 vUv;
void main(){
  vec4 s = texture2D(tScene, vUv); vec4 b = texture2D(tBloom, vUv) * uStrength;
  gl_FragColor = vec4(s.rgb + b.rgb, clamp(max(s.a, max(b.r, max(b.g, b.b))), 0.0, 1.0));
}`;

/* v7: bake the placement into the static mesh and its marker nodes (camera space at the base view). */
function placeV7(model, cfg) {
  const D = Math.PI / 180, y = VIEW.yaw * D, p = VIEW.pitch * D;
  const z = new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
  const x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), yv = z.clone().cross(x);
  const M = new THREE.Matrix4().makeBasis(x, yv, z)
    .multiply(new THREE.Matrix4().makeRotationZ(cfg.rollZ * D))
    .multiply(new THREE.Matrix4().makeRotationX(cfg.tiltX * D))
    .multiply(new THREE.Matrix4().makeRotationY((cfg.handYaw + 180) * D))
    .multiply(new THREE.Matrix4().makeScale(cfg.scale, cfg.scale, cfg.scale))
    .multiply(new THREE.Matrix4().makeTranslation(-V7_WRIST[0], -V7_WRIST[1], -V7_WRIST[2]));
  model.traverse((o) => {
    if (o.isMesh) { o.geometry.applyMatrix4(M); o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); }
    else if (o !== model) o.position.applyMatrix4(M);
  });
}

/* ------------------------------------------------------------------ */
/* Scene                                                                */
/* ------------------------------------------------------------------ */
function mount(gltf) {
  const touch = isMobile();
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  const maxDpr = touch ? 1.5 : 2;
  let dpr = Math.min(devicePixelRatio || 1, maxDpr);
  const minDpr = 0.75;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 10);
  const premul = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, transparent: true, depthWrite: false };

  /* Hand (baked pose; wrist at the origin) */
  const model = gltf.scene.getObjectByName("hand");
  if (model.userData?.view) VIEW = { ...VIEW_DEFAULT, ...model.userData.view };
  if (IS_V7) placeV7(model, V7[HAND_VARIANT]);
  // joint names: the rigged hands carry WebXR joints; v7 carries picked surface points (dot_*)
  const KNUCKLE = IS_V7 ? "dot_knuckle_index" : "joint_index-finger-phalanx-proximal";
  const INDEX_MID = IS_V7 ? "dot_index_pip" : "joint_index-finger-phalanx-intermediate";
  if (HAND_VARIANT !== "v7a") host.querySelector(".hero-still")?.remove(); // the still shows the default hand only
  const meshSrc = model.getObjectByName("hand_mesh");
  const tipLocal = model.getObjectByName("index_tip").position.clone();
  const knuckle = model.getObjectByName(KNUCKLE).position.clone();
  const axis = knuckle.clone().normalize();
  const joints = [];
  model.traverse((o) => { if (o.name.startsWith("joint_") || o.name.startsWith("dot_")) joints.push(o.position.x, o.position.y, o.position.z); });

  const hand = new THREE.Group();
  scene.add(hand);
  const handGeo = meshSrc.geometry;
  const handMat = new THREE.ShaderMaterial({
    vertexShader: HAND_VERT, fragmentShader: HAND_FRAG, ...premul, side: THREE.DoubleSide,
    uniforms: { uColor: { value: ACC.clone() }, uHi: { value: HW.clone() }, uTip: { value: tipLocal.clone() }, uTipGlow: { value: 0.7 }, uAxis: { value: axis }, uRim: { value: IS_V7 ? 0.9 : 0 } },
  });
  // Depth-only pre-pass: only the front-most hand surface is shaded and wired, so the
  // fill and wireframe do not stack up where the thumb and fingers overlap the palm.
  // Drawn after the cube (renderOrder 1) so the cube still shows through the hand.
  const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, depthTest: true, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const handDepth = new THREE.Mesh(handGeo, depthMat);
  handDepth.renderOrder = 1.5;
  hand.add(handDepth);
  const handMesh = new THREE.Mesh(handGeo, handMat);
  handMesh.renderOrder = 2;
  hand.add(handMesh);
  const wireGeo = new THREE.WireframeGeometry(handGeo);
  const wireMat = new THREE.ShaderMaterial({ vertexShader: WIRE_VERT, fragmentShader: WIRE_FRAG, ...premul, uniforms: { uColor: { value: ACC.clone() }, uOpacity: { value: touch ? 0.08 : 0.1 }, uAxis: { value: axis } } });
  const wire = new THREE.LineSegments(wireGeo, wireMat);
  wire.renderOrder = 3;
  hand.add(wire);
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute("position", new THREE.Float32BufferAttribute(joints, 3));
  const DOT_PX = IS_V7 ? 6 : 2.5, DOT_OPACITY = IS_V7 ? 0.9 : 0.5; // v7: landmark dots visible at 1440x900, like the reference
  const dotMat = new THREE.ShaderMaterial({ vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, ...premul, depthTest: false, uniforms: { uColor: { value: IS_V7 ? ACC.clone().lerp(HW, 0.6) : ACC.clone() }, uOpacity: { value: DOT_OPACITY }, uSize: { value: DOT_PX }, uAxis: { value: axis } } });
  const dots = new THREE.Points(dotGeo, dotMat);
  dots.renderOrder = 4;
  hand.add(dots);

  /* Cube: square at rest; dents only during a click pulse */
  const HALF = 0.019 * (IS_V7 ? V7[HAND_VARIANT].cubeScale || 1 : 1); // ~60% of round 2
  const cube = new THREE.Group();
  scene.add(cube);
  const cubeGeo = new THREE.BoxGeometry(HALF * 2, HALF * 2, HALF * 2, 18, 18, 18);
  const contactLocal = new THREE.Vector3(-HALF, -0.15 * HALF, 0.05 * HALF); // on the cube's -x face, low and centred
  const cubeMat = new THREE.ShaderMaterial({
    vertexShader: CUBE_VERT, fragmentShader: CUBE_FRAG, ...premul, side: THREE.DoubleSide, extensions: { derivatives: true },
    uniforms: { uHalf: { value: HALF }, uColor: { value: ACC.clone() }, uHi: { value: HW.clone() }, uContact: { value: contactLocal.clone() }, uPulse: { value: -1 }, uTouch: { value: 0.7 } },
  });
  const cubeMesh = new THREE.Mesh(cubeGeo, cubeMat);
  cubeMesh.renderOrder = 1;
  cube.add(cubeMesh);
  const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(HALF * 2, HALF * 2, HALF * 2));
  const edgeMat = new THREE.LineBasicMaterial({ color: ACC.clone().lerp(HW, 0.4), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
  cube.add(new THREE.LineSegments(edgeGeo, edgeMat));
  // Orientation: three faces visible, like the target (two sides + top)
  // 3/4 view: the touched face looks back along the finger (and a little toward the camera),
  // then a roll about that normal brings the top face into view.
  const pointDir = tipLocal.clone().sub(model.getObjectByName(INDEX_MID).position).normalize();
  const faceN = pointDir.clone().negate().add(new THREE.Vector3(-0.25, 0.1, 0.9).multiplyScalar(0.55)).normalize();
  cube.quaternion.setFromUnitVectors(new THREE.Vector3(-1, 0, 0), faceN);
  cube.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(faceN, -28 * D2R));
  if (IS_V7) {
    // v7: touch the centre of the face that looks most toward both the finger and the camera
    // (the cube's visible left-front face), not a point near an edge.
    const y = VIEW.yaw * D2R, p = VIEW.pitch * D2R;
    const toCam = new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
    let best = -Infinity;
    for (const n of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const w = new THREE.Vector3(...n).applyQuaternion(cube.quaternion);
      const score = -w.dot(pointDir) + w.dot(toCam);
      if (score > best) { best = score; contactLocal.set(n[0] * HALF, n[1] * HALF, n[2] * HALF); }
    }
    cubeMat.uniforms.uContact.value.copy(contactLocal);
  }
  cube.position.copy(tipLocal).sub(contactLocal.clone().applyQuaternion(cube.quaternion));

  /* Contact glow: one soft additive sprite at the fingertip (the only bloom in the scene) */
  const glowGeo = new THREE.BufferGeometry();
  glowGeo.setAttribute("position", new THREE.Float32BufferAttribute([tipLocal.x, tipLocal.y, tipLocal.z], 3));
  const glowMat = new THREE.ShaderMaterial({
    vertexShader: `uniform float uSize; void main(){ gl_PointSize = uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-d * d * 5.0) * uOpacity; gl_FragColor = vec4(uColor * a, a * 0.6); }`,
    ...premul, depthTest: false, uniforms: { uColor: { value: HW.clone() }, uOpacity: { value: 0.45 }, uSize: { value: 60 } },
  });
  const glow = new THREE.Points(glowGeo, glowMat);
  glow.renderOrder = 5;
  scene.add(glow);

  /* Floor grid, in the same space (just below the lowest point of the hand) */
  const floorY = -0.06;
  const floorGeo = new THREE.PlaneGeometry(2.0, 2.0, 1, 1);
  floorGeo.rotateX(-Math.PI / 2);
  const floorCenter = new THREE.Vector3(0.07, floorY, -0.04);
  const floorMat = new THREE.ShaderMaterial({
    vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG, ...premul, extensions: { derivatives: true },
    uniforms: {
      uColor: { value: ACC.clone() }, uCenter: { value: floorCenter }, uStep: { value: 0.035 },
      uGray: { value: new THREE.Color("#9098a6") }, uBase: { value: touch ? 0.06 : 0.015 }, uActive: { value: 0 }, uCursor: { value: new THREE.Vector3(0, floorY, 0) }, uCam: { value: new THREE.Vector3() },
    },
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.set(floorCenter.x, floorY, floorCenter.z);
  scene.add(floor);
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -floorY);

  /* Bloom (desktop only, kept light) */
  const bloomParam = (() => { try { return new URLSearchParams(location.search).get("bloom"); } catch { return null; } })();
  const useBloom = IS_V7 && !touch && bloomParam !== "0"; // v7 only, desktop only (off on touch / narrow screens); ?bloom=0 to compare
  const rtOpts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true };
  let rtScene = null, rtA = null, rtB = null;
  const fsGeo = new THREE.PlaneGeometry(2, 2);
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const brightMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: BRIGHT_FRAG, uniforms: { tDiffuse: { value: null }, uThreshold: { value: IS_V7 ? 0.2 : 0.5 } }, depthTest: false, depthWrite: false });
  const blurMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: BLUR_FRAG, uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
  const composeMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: COMPOSE_FRAG, uniforms: { tScene: { value: null }, tBloom: { value: null }, uStrength: { value: IS_V7 ? 0.7 : 0.28 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const fsQuad = new THREE.Mesh(fsGeo, brightMat);
  const fsScene = new THREE.Scene();
  fsScene.add(fsQuad);
  const pass = (mat, target) => { fsQuad.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); };
  function allocTargets(w, h) {
    [rtScene, rtA, rtB].forEach((t) => t?.dispose());
    rtScene = rtA = rtB = null;
    if (!useBloom) return;
    rtScene = new THREE.WebGLRenderTarget(w, h, rtOpts);
    const qw = Math.max(8, Math.round(w / 4)), qh = Math.max(8, Math.round(h / 4));
    rtA = new THREE.WebGLRenderTarget(qw, qh, { ...rtOpts, depthBuffer: false });
    rtB = new THREE.WebGLRenderTarget(qw, qh, { ...rtOpts, depthBuffer: false });
  }

  /* Camera rig: orbit around the scene centre. Base view looks at the back of the hand. */
  const target = new THREE.Vector3();
  const box = new THREE.Box3().setFromBufferAttribute(handGeo.attributes.position);
  box.expandByPoint(cube.position.clone().addScalar(HALF * 1.8));
  box.expandByPoint(cube.position.clone().addScalar(-HALF * 1.8));
  box.getCenter(target);
  const size = box.getSize(new THREE.Vector3());
  target.x += size.x * VIEW.shiftX; target.y += size.y * VIEW.shiftY; // places the hand like the reference
  const baseYaw = VIEW.yaw * D2R, basePitch = VIEW.pitch * D2R;
  let dist = 0.5;
  const view = { yaw: 0, pitch: 0 };        // current offsets (rad)
  const parallax = { x: 0, y: 0 };          // −1..1 from the cursor
  const orbit = { yaw: 0, pitch: 0 };       // drag offsets
  const LIM = { pYaw: 4 * D2R, pPitch: 2.5 * D2R, oYaw: 30 * D2R, oPitch: 15 * D2R, oPitchDown: 6 * D2R }; // looking up from below would expose the palm

  function frameDistance() {
    const vfov = camera.fov * D2R, fill = VIEW.fill; // > 1: the wrist runs off the lower-left edge
    const dV = (size.y * 0.5) / (Math.tan(vfov / 2) * fill);
    const dH = (size.x * 0.5) / (Math.tan(vfov / 2) * camera.aspect * fill);
    dist = Math.max(dV, dH) + size.z * 0.6;
  }
  const camPos = new THREE.Vector3();
  function placeCamera() {
    const yaw = baseYaw + view.yaw, pitch = basePitch + view.pitch;
    camPos.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(target);
    camera.position.copy(camPos);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    floorMat.uniforms.uCam.value.copy(camPos);
  }

  /* Axis gizmo (top right): live projection of the world axes */
  const gizmoLines = gizmo ? ["x", "y", "z"].map((k) => [gizmo.querySelector(`[data-axis="${k}"]`), gizmo.querySelector(`[data-axis-label="${k}"]`)]) : [];
  const unit = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const tmp = new THREE.Vector3();
  function updateGizmo() {
    if (!gizmo) return;
    gizmoLines.forEach(([line, label], i) => {
      tmp.copy(unit[i]).transformDirection(camera.matrixWorldInverse);
      const x = 22 + tmp.x * 15, y = 22 - tmp.y * 15;
      line?.setAttribute("x2", x.toFixed(1)); line?.setAttribute("y2", y.toFixed(1));
      label?.setAttribute("x", (22 + tmp.x * 20).toFixed(1)); label?.setAttribute("y", (22 - tmp.y * 20).toFixed(1));
    });
  }

  /* Cursor probe (desktop only): dashed crosshair, ring and a world-coordinate read-out.
     The read-out is the cursor ray's hit on the hand or the cube; elsewhere, its hit on the
     plane z = cube z. Origin at the cube centre, in decimetres (COORD_SCALE). */
  const probe = touch ? null : (() => {
    const wrap = document.createElement("div");
    wrap.className = "hero-probe"; wrap.setAttribute("aria-hidden", "true");
    wrap.innerHTML = '<div class="hero-probe-h"></div><div class="hero-probe-v"></div><div class="hero-probe-ring"></div>';
    const box = document.createElement("p");
    box.className = "hero-coords"; box.setAttribute("aria-hidden", "true");
    box.innerHTML = 'X <span>+0.00</span> Y <span>+0.00</span> Z <span>+0.00</span>';
    host.insertBefore(box, gizmo || null); host.insertBefore(wrap, box);
    return { wrap, box, h: wrap.children[0], v: wrap.children[1], ring: wrap.children[2], vals: Array.from(box.querySelectorAll("span")), text: ["", "", ""] };
  })();
  const probeTargets = [handMesh, cubeMesh];
  const probeHits = [];
  const probeRay = new THREE.Raycaster();
  const probeNdc = new THREE.Vector2();
  const probeHit = new THREE.Vector3();
  const probePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -cube.position.z);
  let probeX = 0, probeY = 0, probeIn = false, probeOn = false, probeDirty = false;
  const fmt = (v) => { const r = Math.round(v * 100) / 100; return (r < 0 ? "-" : "+") + Math.abs(r).toFixed(2); }; // 0 and -0 -> "+0.00"
  // Keep the crosshair off the axis gizmo, the hint and the scroll cue. The gizmo's hole runs out to the
  // nearest corner; the hint and the scroll cue share one full-width band along the bottom edge. A dashed
  // line that reaches a hole simply ends there: no gap with stubs on both sides of the text.
  const scrollCue = hero?.querySelector(".hero-scroll");
  function clipProbe() {
    if (!probe) return;
    const hr = host.getBoundingClientRect();
    let d = `M0 0H${width}V${height}H0Z`;
    const hole = (x0, y0, x1, y1) => { d += `M${x0.toFixed(1)} ${y0.toFixed(1)}H${x1.toFixed(1)}V${y1.toFixed(1)}H${x0.toFixed(1)}Z`; };
    const rect = (el) => (!el || el.hasAttribute("hidden") || !el.getClientRects().length) ? null : el.getBoundingClientRect();
    const g = rect(gizmo);
    if (g) {
      let x0 = g.left - hr.left - 8, y0 = g.top - hr.top - 6, x1 = g.right - hr.left + 8, y1 = g.bottom - hr.top + 6;
      if (x0 + x1 > width) x1 = width + 1; else x0 = -1;
      if (y0 + y1 > height) y1 = height + 1; else y0 = -1;
      hole(x0, y0, x1, y1);
    }
    const tops = [rect(hint), rect(scrollCue)].filter((r) => r && r.bottom > hr.top && r.top < hr.bottom).map((r) => r.top - hr.top - 6);
    if (tops.length) hole(-1, Math.min(...tops), width + 1, height + 1);
    probe.wrap.style.clipPath = `path(evenodd, "${d}")`;
  }
  function updateProbe() { // runs inside the rAF tick: at most one DOM update per frame
    if (!probe) return;
    // inside-test here (after resize() in the same tick): width/height can be 0 between a DPR change and the next resize
    const inside = probeIn && probeX >= 0 && probeY >= 0 && probeX <= width && probeY <= height;
    const want = inside || (dragging && drag?.type === "mouse");
    if (want !== probeOn) { probeOn = want; if (want) clipProbe(); host.classList.toggle("is-probing", want); }
    if (!want || (!probeDirty && settled)) return;
    probeDirty = false;
    const x = THREE.MathUtils.clamp(probeX, 0, width), y = THREE.MathUtils.clamp(probeY, 0, height);
    probe.h.style.transform = `translate3d(0,${y}px,0)`;
    probe.v.style.transform = `translate3d(${x}px,0,0)`;
    probe.ring.style.transform = `translate3d(${x}px,${y}px,0)`;
    probeNdc.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
    probeRay.setFromCamera(probeNdc, camera);
    probeHits.length = 0;
    probeRay.intersectObjects(probeTargets, false, probeHits);
    if (probeHits.length) probeHit.copy(probeHits[0].point);
    else if (!probeRay.ray.intersectPlane(probePlane, probeHit)) return;
    probeHit.sub(cube.position).multiplyScalar(COORD_SCALE);
    for (let i = 0; i < 3; i++) {
      const t = fmt(i === 0 ? probeHit.x : i === 1 ? probeHit.y : probeHit.z);
      if (t !== probe.text[i]) { probe.text[i] = t; probe.vals[i].textContent = t; }
    }
  }

  /* State */
  let width = 0, height = 0;
  let hover = 0, hoverTarget = 0;
  const spot = new THREE.Vector3(floorCenter.x, floorY, floorCenter.z);
  const spotTarget = spot.clone();
  let pulseStart = -10;
  let time = 0, last = 0, raf = 0, settled = false;
  let visible = true, onScreen = true, lost = false, disposed = false;
  let fpsAcc = 0, fpsN = 0, lowStreak = 0;
  let pointerInside = false;
  const calm = () => reduceMotion.matches;

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return false;
    if (w === width && h === height && renderer.getPixelRatio() === dpr) return true;
    width = w; height = h;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    const hRef = Math.min(h, w / FRAME_REF_ASPECT);
    camera.aspect = w / hRef;
    if (hRef < h) camera.setViewOffset(w, hRef, 0, -(h - hRef) * FRAME_ANCHOR, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    frameDistance();
    allocTargets(Math.round(w * dpr), Math.round(h * dpr));
    dotMat.uniforms.uSize.value = DOT_PX * dpr;
    glowMat.uniforms.uSize.value = Math.max(28, hRef * 0.075) * dpr;
    return true;
  }

  function update(dt) {
    time += dt;
    const k = 1 - Math.exp(-(pointerInside ? 7 : 5.5) * dt); // damping; ~0.6 s back to idle
    const goalYaw = calm() ? 0 : THREE.MathUtils.clamp(parallax.x * LIM.pYaw + orbit.yaw, -LIM.oYaw, LIM.oYaw);
    const goalPitch = calm() ? 0 : THREE.MathUtils.clamp(parallax.y * LIM.pPitch + orbit.pitch, -LIM.oPitchDown, LIM.oPitch);
    view.yaw += (goalYaw - view.yaw) * (dragging ? 1 : k);
    view.pitch += (goalPitch - view.pitch) * (dragging ? 1 : k);
    placeCamera();
    // grid activation: ease in ~350 ms, ease out ~500 ms
    hover += (hoverTarget - hover) * (1 - Math.exp(-dt / (hoverTarget > hover ? 0.11 : 0.16)));
    spot.lerp(spotTarget, 1 - Math.exp(-14 * dt));
    floorMat.uniforms.uActive.value = touch ? 0 : hover;
    floorMat.uniforms.uCursor.value.copy(spot);
    dotMat.uniforms.uOpacity.value = DOT_OPACITY + 0.25 * (touch ? 0 : hover);
    const p = (time - pulseStart) / 0.65;
    const active = p >= 0 && p < 1;
    cubeMat.uniforms.uPulse.value = active ? p : -1;
    glowMat.uniforms.uOpacity.value = 0.45 + (active ? (1 - p) * 0.2 : 0);
    updateGizmo();
    settled = Math.abs(goalYaw - view.yaw) < 1e-4 && Math.abs(goalPitch - view.pitch) < 1e-4 && Math.abs(hoverTarget - hover) < 1e-3 && !active && spot.distanceToSquared(spotTarget) < 1e-8;
  }

  function render() {
    if (!useBloom || !rtScene) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(scene, camera);
    brightMat.uniforms.tDiffuse.value = rtScene.texture; pass(brightMat, rtA);
    blurMat.uniforms.tDiffuse.value = rtA.texture; blurMat.uniforms.uDir.value.set(1 / rtA.width, 0); pass(blurMat, rtB);
    blurMat.uniforms.tDiffuse.value = rtB.texture; blurMat.uniforms.uDir.value.set(0, 1 / rtA.height); pass(blurMat, rtA);
    composeMat.uniforms.tScene.value = rtScene.texture; composeMat.uniforms.tBloom.value = rtA.texture;
    renderer.setRenderTarget(null); pass(composeMat, null);
  }

  let shown = false;
  function tick(now) {
    raf = 0;
    if (!visible || lost || disposed) return;
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    if (!resize()) { schedule(); return; }
    update(dt);
    render();
    // Hand-off: the still fades out only after the first WebGL frame has been presented
    // (one rAF = that frame was composited; the second leaves a frame of margin).
    if (!shown) { shown = true; requestAnimationFrame(() => requestAnimationFrame(() => { if (!disposed && !lost) setLive(true); })); }
    updateProbe();
    adapt(dt);
    // Nothing moves on its own: stop the loop once the view has settled.
    if (!settled || dragging) schedule(); else last = 0;
  }
  function schedule() { if (!raf && visible && !lost && !disposed) raf = requestAnimationFrame(tick); }
  function stop() { cancelAnimationFrame(raf); raf = 0; last = 0; }

  function adapt(dt) {
    if (!dt) return;
    fpsAcc += dt; fpsN += 1;
    if (fpsAcc < 1) return;
    const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
    if (fps < 30 && dpr > minDpr) { dpr = Math.max(minDpr, dpr * 0.8); width = 0; }
    else if (fps < 24) { if (++lowStreak >= 2) { teardown(); setLive(false); } }
    else { lowStreak = 0; if (fps > 55 && dpr < Math.min(devicePixelRatio || 1, maxDpr)) { dpr = Math.min(maxDpr, dpr * 1.1); width = 0; } }
  }

  /* Input */
  const events = new AbortController();
  const on = (t, n, f, o = {}) => t.addEventListener(n, f, { ...o, signal: events.signal });
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();

  // Parallax + hover spotlight: mouse only (no hover effects on touch).
  on(hero, "pointermove", (e) => {
    if (e.pointerType !== "mouse" || calm()) return;
    if (touch) return;
    pointerInside = true;
    const r = host.getBoundingClientRect();
    const inScene = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    // parallax only inside the viewport
    parallax.x = inScene ? THREE.MathUtils.clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2), -1, 1) : 0;
    parallax.y = inScene ? THREE.MathUtils.clamp(-(e.clientY - (r.top + r.height / 2)) / (r.height / 2), -1, 1) : 0;
    // proximity: 0 at 120 px from the viewport, 1 inside it
    const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
    hoverTarget = THREE.MathUtils.clamp(1 - Math.hypot(dx, dy) / 120, 0, 1);
    if (hoverTarget > 0) {
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(floorPlane, hit)) spotTarget.copy(hit);
    }
    schedule();
  }, { passive: true });
  const leave = () => {
    pointerInside = false;
    parallax.x = parallax.y = 0; orbit.yaw = orbit.pitch = 0; hoverTarget = 0;
    schedule();
  };
  on(hero, "pointerleave", () => { if (!dragging) leave(); });
  // After a drag that ends outside the hero (pointer capture swallows pointerleave)
  on(window, "pointermove", (e) => { if (e.pointerType === "mouse" && !dragging && pointerInside && !hero.contains(e.target)) leave(); }, { passive: true });

  // Drag = orbit (clamped so the palm never shows); < 5 px = click.
  let drag = null, dragging = false;
  on(canvas, "pointerdown", (e) => {
    if (e.button > 0) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, type: e.pointerType, moved: false };
    if (e.pointerType === "mouse") canvas.setPointerCapture(e.pointerId);
  });
  on(canvas, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id || calm()) return;
    const tx = e.clientX - drag.x0, ty = e.clientY - drag.y0;
    if (!drag.moved) {
      const ok = drag.type === "mouse" ? Math.hypot(tx, ty) >= 5 : Math.abs(tx) >= 8 && Math.abs(tx) > Math.abs(ty) * 1.3;
      if (!ok) return;
      drag.moved = true; dragging = true;
      if (drag.type !== "mouse") canvas.setPointerCapture(e.pointerId);
      host.classList.add("is-dragging");
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    orbit.yaw = THREE.MathUtils.clamp(orbit.yaw - dx * 0.006, -LIM.oYaw, LIM.oYaw);
    if (drag.type === "mouse") orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + dy * 0.004, -LIM.oPitchDown, LIM.oPitch);
    schedule();
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && e.type === "pointerup" && !calm()) pulseStart = time; // restart, never stack
    orbit.yaw = orbit.pitch = 0; // release: the view eases back to idle (~600 ms)
    const wasDrag = drag.moved, cx = e.clientX, cy = e.clientY;
    drag = null; dragging = false;
    host.classList.remove("is-dragging");
    if (wasDrag && e.pointerType === "mouse") {
      const r = hero.getBoundingClientRect();
      if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) leave();
    }
    schedule();
  };
  on(canvas, "pointerup", endDrag);
  on(canvas, "pointercancel", endDrag);

  // Probe input: mouse only, independent of reduced motion (the read-out still works there).
  if (probe) {
    const track = (e) => {
      if (e.pointerType !== "mouse") return;
      if (e.target === canvas) { probeX = e.offsetX; probeY = e.offsetY; }
      else { const r = host.getBoundingClientRect(); probeX = e.clientX - r.left; probeY = e.clientY - r.top; }
      probeIn = true; probeDirty = true; schedule();
    };
    on(host, "pointermove", track, { passive: true });
    on(host, "pointerenter", track, { passive: true });
    on(host, "pointerleave", (e) => { if (e.pointerType === "mouse" && !dragging) { probeIn = false; schedule(); } });
    on(canvas, "lostpointercapture", () => { probeDirty = true; schedule(); });
  }

  /* Visibility & lifecycle */
  const updateVisible = () => { visible = onScreen && !document.hidden; if (visible) schedule(); else stop(); };
  const io = new IntersectionObserver(([en]) => { onScreen = en.isIntersecting; updateVisible(); });
  io.observe(hero);
  on(document, "visibilitychange", updateVisible);
  const ro = new ResizeObserver(() => { width = 0; schedule(); });
  ro.observe(host);
  on(window, "resize", () => { dpr = Math.min(devicePixelRatio || 1, maxDpr); width = 0; schedule(); });
  on(reduceMotion, "change", () => { parallax.x = parallax.y = orbit.yaw = orbit.pitch = 0; schedule(); });
  on(canvas, "webglcontextlost", (e) => { e.preventDefault(); lost = true; stop(); setLive(false); });
  on(canvas, "webglcontextrestored", () => { lost = false; width = 0; schedule(); });

  function teardown() {
    disposed = true; stop(); events.abort(); io.disconnect(); ro.disconnect();
    probe?.wrap.remove(); probe?.box.remove(); host.classList.remove("is-probing");
    [handGeo, wireGeo, dotGeo, glowGeo, cubeGeo, edgeGeo, floorGeo, fsGeo].forEach((g) => g.dispose());
    [depthMat, handMat, wireMat, dotMat, glowMat, cubeMat, edgeMat, floorMat, brightMat, blurMat, composeMat].forEach((m) => m.dispose());
    [rtScene, rtA, rtB].forEach((t) => t?.dispose());
    renderer.dispose();
  }
  window.addEventListener("pagehide", (e) => { if (!e.persisted) teardown(); else stop(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted && !disposed) schedule(); });

  host.__heroScene = { get dpr() { return dpr; }, get live() { return shown && !disposed; }, get view() { return { ...view }; }, get baseView() { return { ...VIEW }; }, layout: () => { // screen-space layout check (CSS px in the scene box)
    const pr = (v) => { const q = v.clone().project(camera); return [Math.round((q.x + 1) * width / 2), Math.round((1 - q.y) * height / 2)]; };
    const P = handGeo.attributes.position, v = new THREE.Vector3(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < P.count; i += 7) { v.fromBufferAttribute(P, i); if (v.dot(axis) < 0.02) continue; const [a, b] = pr(v); x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); }
    const corners = []; for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) corners.push(pr(new THREE.Vector3(sx * HALF, sy * HALF, sz * HALF).applyQuaternion(cube.quaternion).add(cube.position)));
    return { size: [width, height], handBox: [x0, y0, x1, y1], wrist: pr(new THREE.Vector3()), tip: pr(tipLocal), contact: pr(contactLocal.clone().applyQuaternion(cube.quaternion).add(cube.position)), faceCentre: pr(contactLocal.clone().applyQuaternion(cube.quaternion).add(cube.position)), cube: corners, contactLocal: contactLocal.toArray().map((c) => +(c / HALF).toFixed(2)) };
  }, get variant() { return HAND_VARIANT; }, poseCheck: () => { // screen-space check: thumb tip relative to the index base (px, +x right, +y down)
    const px = (n) => { const v = model.getObjectByName(n).position.clone().project(camera); return [(v.x + 1) * width / 2, (1 - v.y) * height / 2]; };
    const t = px("joint_thumb-tip"), b = px("joint_index-finger-phalanx-proximal");
    return { dx: Math.round(t[0] - b[0]), dy: Math.round(t[1] - b[1]) };
  } };
  schedule();
}
