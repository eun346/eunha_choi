// Eunha Choi — Home behaviour (index.html only).
// Everything here is an enhancement: the page is complete and visible without JavaScript.

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const narrow = matchMedia("(max-width: 48em)"); // 768px

/* ------------------------------------------------------------------ */
/* 3D hero: desktop without reduced motion only. Elsewhere the still   */
/* image stays (Three.js and the hand model are never fetched).        */
/* ------------------------------------------------------------------ */
const scene = document.querySelector("[data-hero-scene]");
function canRun3D() {
  if (narrow.matches || reduce.matches) return false;
  const c = document.createElement("canvas");
  return !!(c.getContext("webgl2") || c.getContext("webgl"));
}
if (scene && canRun3D()) {
  import("./hero-scene.js?v=9").catch((e) => console.warn("Hero 3D scene unavailable; keeping the still image.", e));
}

/* ------------------------------------------------------------------ */
/* Figure crosshair + X/Y read-out (pixels from the panel's top-left)  */
/* Follows the mouse; returns to its resting point on leave.           */
/* ------------------------------------------------------------------ */
const cross = scene?.querySelector("[data-fig-cross]");
const read = scene?.querySelectorAll("[data-fig-read] b");
if (scene && cross && read?.length === 2) {
  const REST = { x: 0.62, y: 0.33 }; // matches the CSS defaults
  const fmt = (v) => v.toFixed(2).padStart(7, "0");
  let raf = 0, px = 0, py = 0;
  const paint = () => {
    raf = 0;
    const w = scene.clientWidth, h = scene.clientHeight;
    cross.style.setProperty("--x", `${px}px`);
    cross.style.setProperty("--y", `${py}px`);
    cross.classList.toggle("flip-x", px < w * 0.35);
    cross.classList.toggle("flip-y", py > h * 0.82);
    read[0].textContent = fmt(px);
    read[1].textContent = fmt(py);
  };
  const set = (x, y) => { px = x; py = y; if (!raf) raf = requestAnimationFrame(paint); };
  const rest = () => set(scene.clientWidth * REST.x, scene.clientHeight * REST.y);
  scene.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const r = scene.getBoundingClientRect();
    set(Math.min(Math.max(e.clientX - r.left, 0), r.width), Math.min(Math.max(e.clientY - r.top, 0), r.height));
  }, { passive: true });
  scene.addEventListener("pointerleave", rest);
  new ResizeObserver(rest).observe(scene);
  rest();
}

/* ------------------------------------------------------------------ */
/* Name scramble: the real name is in the HTML. With JS and motion     */
/* allowed, letters settle left to right. Only letters of the same     */
/* case are used while scrambling — never digits or symbols.          */
/* ------------------------------------------------------------------ */
const nameEls = [...document.querySelectorAll("[data-scramble]")];
if (nameEls.length && !reduce.matches) {
  const UP = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", LO = "abcdefghijklmnopqrstuvwxyz";
  const pick = (ch) => {
    if (UP.includes(ch)) return UP[(Math.random() * 26) | 0];
    if (LO.includes(ch)) return LO[(Math.random() * 26) | 0];
    return ch; // spaces and anything else stay as they are
  };
  const DURATION = 700, STAGGER = 45;
  const t0 = performance.now();
  let offset = 0; // letters settle left to right across both lines
  const lines = nameEls.map((el) => { const l = { el, final: el.textContent, start: offset }; offset += l.final.length; return l; });
  const step = (now) => {
    const t = now - t0;
    let allDone = true;
    for (const { el, final, start } of lines) {
      let out = "";
      for (let i = 0; i < final.length; i++) {
        if (t >= DURATION * 0.35 + (start + i) * STAGGER) out += final[i];
        else { out += pick(final[i]); allDone = false; }
      }
      el.textContent = out;
    }
    if (!allDone) requestAnimationFrame(step);
    else lines.forEach(({ el, final }) => { el.textContent = final; });
  };
  requestAnimationFrame(step);
}

/* ------------------------------------------------------------------ */
/* Scroll reveal: only items that start below the fold are hidden, and */
/* only once JS runs; reduced motion skips it entirely.                */
/* ------------------------------------------------------------------ */
if (!reduce.matches && "IntersectionObserver" in window) {
  const items = [...document.querySelectorAll("[data-reveal]")].filter((el) => el.getBoundingClientRect().top > innerHeight);
  if (items.length) {
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        const el = en.target;
        io.unobserve(el);
        el.classList.add("is-shown");
        requestAnimationFrame(() => el.classList.remove("is-pending"));
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    items.forEach((el) => { el.classList.add("is-pending"); io.observe(el); });
    // Safety: never leave anything hidden (e.g. when printing or jumping via an anchor).
    addEventListener("beforeprint", () => items.forEach((el) => el.classList.remove("is-pending")));
  }
}

/* Mobile menu: close after choosing a link. */
const menu = document.querySelector(".nav-mobile");
menu?.addEventListener("click", (e) => { if (e.target.closest("a")) menu.open = false; });
