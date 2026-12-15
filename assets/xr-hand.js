// Hero viewport: a wireframe XR hand-tracking hand (21 joints) that follows the cursor
// and pinches on press. Procedural — no model, texture or animation assets.
//
// Reused from the earlier xr-robot.js: the three@0.160.0 CDN build, the try/catch
// fallback, renderer setup (low-power, pixel ratio capped at 2), the requestAnimationFrame
// scheduler with exponential damping, the reduced-motion / fine-pointer media queries,
// WebGL context-loss handling, ResizeObserver sizing and pagehide disposal.

const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js";
const COLORS = { joint: 0x78a9fa, bone: 0x9098a6, ray: 0x78a9fa, grid: 0x262b33, gridCenter: 0x3a4250, bg: 0x14171c };

const stage = document.querySelector("[data-viewport]");
const canvas = stage?.querySelector("canvas[data-hand]");
if (stage && canvas) {
  if (!hasWebGL()) {
    fallback();
  } else {
    import(THREE_URL)
      .then((THREE) => mount(THREE))
      .catch((error) => {
        console.warn("Hand-tracking scene unavailable; showing the still image.", error);
        fallback();
      });
  }
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

function fallback() {
  stage.dataset.scene = "fallback";
  canvas.hidden = true;
  const img = stage.querySelector("[data-hand-still]");
  if (img) img.hidden = false;
}

/* ------------------------------------------------------------------ */
/* Hand skeleton (right hand, palm toward the viewer, units ≈ 1 hand)    */
/* Joint order follows the common 21-point layout:                       */
/* 0 wrist · 1–4 thumb · 5–8 index · 9–12 middle · 13–16 ring · 17–20 pinky */
/* ------------------------------------------------------------------ */
const FINGERS = [
  // base: first joint; dir: in-plane direction (x, y); len: bone lengths; open/closed: bend per joint (rad)
  { name: "thumb", base: [0.3, 0.22, 0.06], dir: [0.74, 0.62, 0.28], bend: [-0.55, 0.15, 0.82], len: [0.36, 0.3, 0.24], open: [0.06, 0.12, 0.1], closed: [0.35, 0.45, 0.35] },
  { name: "index", base: [0.31, 0.95, 0], dir: [0.1, 1, 0], len: [0.42, 0.25, 0.2], open: [0.06, 0.1, 0.06], closed: [0.85, 0.85, 0.5] },
  { name: "middle", base: [0.09, 1.0, 0], dir: [0, 1, 0], len: [0.47, 0.28, 0.21], open: [0.05, 0.09, 0.06], closed: [0.75, 0.95, 0.6] },
  { name: "ring", base: [-0.13, 0.95, 0], dir: [-0.08, 1, 0], len: [0.43, 0.26, 0.2], open: [0.06, 0.1, 0.06], closed: [0.95, 1.05, 0.6] },
  { name: "pinky", base: [-0.33, 0.84, 0], dir: [-0.18, 1, 0], len: [0.33, 0.2, 0.18], open: [0.08, 0.1, 0.06], closed: [1.05, 1.1, 0.6] },
];
// Bones: wrist → first joint of each finger, along each finger, and across the knuckles.
const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17], [1, 5],
];

function pose(THREE, pinch, out) {
  // Forward kinematics in a palm frame: each finger bends from its in-plane
  // direction toward the bend vector (the palm normal for fingers).
  const n = new THREE.Vector3(0, 0, 1);
  const d = new THREE.Vector3();
  const b = new THREE.Vector3();
  const p = new THREE.Vector3();
  out[0].set(0, 0, 0);
  FINGERS.forEach((f, fi) => {
    const start = fi * 4 + 1;
    p.set(...f.base);
    out[start].copy(p);
    d.set(...f.dir).normalize();
    b.copy(f.bend ? new THREE.Vector3(...f.bend).normalize() : n);
    let phi = 0;
    for (let k = 0; k < 3; k += 1) {
      phi += f.open[k] + (f.closed[k] - f.open[k]) * pinch;
      const seg = d.clone().multiplyScalar(Math.cos(phi)).addScaledVector(b, Math.sin(phi)).normalize();
      p.addScaledVector(seg, f.len[k]);
      out[start + k + 1].copy(p);
    }
  });
  // Pinch: bring the thumb tip onto the index tip (and the index tip slightly toward it).
  if (pinch > 0) {
    const meet = out[8].clone().lerp(out[4], 0.25);
    const toThumb = meet.clone().sub(out[4]);
    const toIndex = meet.clone().sub(out[8]);
    [0, 0.25, 0.6, 1].forEach((w, k) => out[1 + k].addScaledVector(toThumb, w * pinch));
    [0, 0, 0.4, 1].forEach((w, k) => out[5 + k].addScaledVector(toIndex, w * pinch));
  }
  return out;
}

function mount(THREE) {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const isStill = () => reduceMotion.matches || !finePointer.matches;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  renderer.setClearColor(COLORS.bg, 1);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 4 / 3, 0.1, 50);
  camera.position.set(0, 1.0, 5.9);
  camera.lookAt(0, 0.45, 0);

  // Hand rig: a group that follows the cursor; the skeleton sits inside, tilted for a 3/4 view.
  const rig = new THREE.Group();
  const hand = new THREE.Group();
  hand.rotation.set(-0.25, -0.55, 0.12);
  hand.position.set(0, -0.55, 0);
  rig.add(hand);
  scene.add(rig);

  const joints = Array.from({ length: 21 }, () => new THREE.Vector3());
  const restPose = pose(THREE, 0, Array.from({ length: 21 }, () => new THREE.Vector3()));

  const dotGeo = new THREE.SphereGeometry(0.035, 12, 8);
  const tipGeo = new THREE.SphereGeometry(0.05, 12, 8);
  const jointMat = new THREE.MeshBasicMaterial({ color: COLORS.joint });
  const dots = new THREE.InstancedMesh(dotGeo, jointMat, 21);
  const tipDot = new THREE.Mesh(tipGeo, jointMat); // index tip, slightly larger (ray origin)
  hand.add(dots, tipDot);

  const bonePos = new Float32Array(BONES.length * 6);
  const boneGeo = new THREE.BufferGeometry();
  boneGeo.setAttribute("position", new THREE.BufferAttribute(bonePos, 3));
  const boneMat = new THREE.LineBasicMaterial({ color: COLORS.bone, transparent: true, opacity: 0.9 });
  hand.add(new THREE.LineSegments(boneGeo, boneMat));

  // Polar grid floor under the palm.
  const grid = new THREE.PolarGridHelper(1.9, 16, 6, 64, COLORS.gridCenter, COLORS.grid);
  grid.material.transparent = true;
  grid.material.opacity = 0.55;
  grid.position.set(0, -1.15, 0);
  scene.add(grid);

  // Ray from the index tip toward the cursor.
  const rayPos = new Float32Array(6);
  const rayGeo = new THREE.BufferGeometry();
  rayGeo.setAttribute("position", new THREE.BufferAttribute(rayPos, 3));
  const rayMat = new THREE.LineBasicMaterial({ color: COLORS.ray, transparent: true, opacity: 0.75 });
  const ray = new THREE.Line(rayGeo, rayMat);
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.075, 24), new THREE.MeshBasicMaterial({ color: COLORS.ray, transparent: true, opacity: 0.85 }));
  scene.add(ray, reticle);

  // State
  const target = new THREE.Vector2(0, 0); // cursor in NDC
  const smooth = new THREE.Vector2(0, 0);
  let pinch = 0;
  let pinchTarget = 0;
  let holdUntil = 0;
  let pressed = false;
  let inside = false;
  let visible = true;
  let frame = 0;
  let last = 0;
  let elapsed = 0;
  let lost = false;
  let disposed = false;

  const m = new THREE.Matrix4();
  const tmp = new THREE.Vector3();
  const tipWorld = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const farPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 2.5); // z = -2.5

  function writeSkeleton() {
    joints.forEach((j, i) => {
      m.makeTranslation(j.x, j.y, j.z);
      dots.setMatrixAt(i, m);
    });
    dots.instanceMatrix.needsUpdate = true;
    tipDot.position.copy(joints[8]);
    BONES.forEach(([a, b], i) => {
      bonePos.set([joints[a].x, joints[a].y, joints[a].z, joints[b].x, joints[b].y, joints[b].z], i * 6);
    });
    boneGeo.attributes.position.needsUpdate = true;
    boneGeo.computeBoundingSphere();
  }

  function writeRay(cursor) {
    hand.updateMatrixWorld(true);
    tipWorld.copy(joints[8]).applyMatrix4(hand.matrixWorld);
    raycaster.setFromCamera(cursor, camera);
    if (!raycaster.ray.intersectPlane(farPlane, aim)) aim.copy(tipWorld).add(tmp.set(0, 0, -3));
    // Keep the ray pointing away from the viewer even when the cursor sits on the hand.
    if (aim.z > tipWorld.z - 0.5) aim.z = tipWorld.z - 0.5;
    rayPos.set([tipWorld.x, tipWorld.y, tipWorld.z, aim.x, aim.y, aim.z]);
    rayGeo.attributes.position.needsUpdate = true;
    rayGeo.computeBoundingSphere();
    reticle.position.copy(aim);
    reticle.lookAt(camera.position);
    const s = 1 - pinch * 0.35;
    reticle.scale.set(s, s, s);
  }

  function place(cursor, dt) {
    // Map the cursor to a comfortable range of hand positions in the scene.
    rig.position.x = cursor.x * 1.7;
    rig.position.y = cursor.y * 0.8;
    grid.position.x = rig.position.x * 0.6;
    const sway = dt ? (target.x - smooth.x) : 0;
    rig.rotation.z = THREE.MathUtils.clamp(-sway * 0.9, -0.25, 0.25);
    rig.rotation.x = cursor.y * -0.12;
  }

  function renderStill() {
    joints.forEach((j, i) => j.copy(restPose[i]));
    rig.position.set(0, 0, 0);
    rig.rotation.set(0, 0, 0);
    grid.position.x = 0;
    writeSkeleton();
    writeRay(new THREE.Vector2(0.35, 0.25));
    renderer.render(scene, camera);
  }

  function tick(now) {
    frame = 0;
    if (!visible || lost || disposed) return;
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    elapsed += dt;
    const follow = 1 - Math.exp(-6 * dt);
    const goal = inside ? target : new THREE.Vector2(Math.sin(elapsed * 0.5) * 0.08, Math.sin(elapsed * 0.8) * 0.05);
    smooth.lerp(goal, follow);
    if (!pressed && now >= holdUntil) pinchTarget = 0;
    pinch += (pinchTarget - pinch) * (1 - Math.exp(-14 * dt));

    pose(THREE, pinch, joints);
    place(smooth, dt);
    writeSkeleton();
    writeRay(inside ? target : smooth);
    renderer.render(scene, camera);
    stage.dataset.scene = "ready";
    schedule();
  }

  function schedule() {
    if (frame || disposed || lost || !visible) return;
    if (isStill()) {
      last = 0;
      renderStill();
      stage.dataset.scene = "still";
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }

  function measure() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (isStill()) renderStill();
    else schedule();
  }

  const events = new AbortController();
  const on = (t, name, fn, opts = {}) => t.addEventListener(name, fn, { ...opts, signal: events.signal });

  on(stage, "pointermove", (e) => {
    if (e.pointerType === "touch" || isStill()) return;
    const r = stage.getBoundingClientRect();
    target.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    inside = true;
  }, { passive: true });
  on(stage, "pointerenter", (e) => { if (e.pointerType !== "touch") inside = true; });
  on(stage, "pointerleave", () => { inside = false; pressed = false; });
  on(stage, "pointerdown", (e) => {
    if (isStill() || e.button > 0) return;
    pressed = true;
    pinchTarget = 1;
    holdUntil = performance.now() + 220; // a quick click still shows a full pinch
  });
  on(window, "pointerup", () => { pressed = false; });
  on(window, "pointercancel", () => { pressed = false; });
  on(window, "blur", () => { pressed = false; inside = false; });

  // Render only while on screen and the tab is visible.
  let onScreen = true;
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

  const onModeChange = () => {
    stop();
    pinch = pinchTarget = 0;
    inside = pressed = false;
    measure();
  };
  on(reduceMotion, "change", onModeChange);
  on(finePointer, "change", onModeChange);

  on(canvas, "webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    stop();
    fallback();
  });
  on(canvas, "webglcontextrestored", () => {
    lost = false;
    canvas.hidden = false;
    stage.querySelector("[data-hand-still]")?.setAttribute("hidden", "");
    measure();
  });

  // Browser zoom changes devicePixelRatio; re-measure so the canvas stays sharp.
  on(window, "resize", measure);
  const ro = new ResizeObserver(measure);
  ro.observe(stage);
  on(window, "pagehide", (e) => {
    stop();
    if (e.persisted) return;
    disposed = true;
    ro.disconnect();
    io.disconnect();
    events.abort();
    [dotGeo, tipGeo, boneGeo, rayGeo, reticle.geometry, grid.geometry].forEach((g) => g.dispose());
    [jointMat, boneMat, rayMat, reticle.material, grid.material].forEach((mat) => mat.dispose());
    dots.dispose();
    renderer.dispose();
  });
  on(window, "pageshow", (e) => { if (e.persisted) schedule(); });

  canvas.hidden = false;
  stage.dataset.scene = "ready";
  measure();
}
