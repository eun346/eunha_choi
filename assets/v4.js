// Eunha Choi — Portfolio v4 "Machined"
// Shared behaviour for every page. No framework, no build step.

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const canHover = window.matchMedia("(hover: hover) and (pointer: fine)");
const siteRoot = new URL("../", import.meta.url); // assets/ → repo root

// Work order (also used for "Next" links and the legacy redirect).
const WORK_ORDER = ["1UGV-Lidar-SLAM", "2CourtVision", "4gearbox", "3faceOnOff"];

const escapeHtml = (v) =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
const pad3 = (n) => String(n).padStart(3, "0");
const dotDate = (iso) => (iso ? iso.replaceAll("-", ".") : "[YYYY.MM.DD]");

/* ------------------------------------------------------------------ */
/* Hero viewport: crosshair + coordinates only while probing            */
/* ------------------------------------------------------------------ */
function setupViewport() {
  const stage = document.querySelector("[data-viewport]");
  if (!stage) return;
  const coords = stage.querySelector("[data-vp-coords]");
  const lineX = stage.querySelector(".vp-cross-x");
  const lineY = stage.querySelector(".vp-cross-y");
  const hint = document.querySelector("[data-vp-hint]");
  const fmt = (n) => (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(2);

  function probe(clientX, clientY) {
    const r = stage.getBoundingClientRect();
    const px = Math.min(Math.max(clientX - r.left, 0), r.width);
    const py = Math.min(Math.max(clientY - r.top, 0), r.height);
    lineX.style.top = `${py}px`;
    lineY.style.left = `${px}px`;
    coords.textContent = `X ${fmt((px / r.width) * 2 - 1)}  Y ${fmt(1 - (py / r.height) * 2)}  Z 0.00`;
    stage.classList.add("is-probing");
  }
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch") probe(e.clientX, e.clientY);
  });
  stage.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "touch") stage.classList.remove("is-probing");
  });
  // Touch: crosshair only on tap; a second tap on the same spot area hides it.
  stage.addEventListener("click", (e) => {
    if (canHover.matches) return;
    probe(e.clientX, e.clientY);
  });
  document.addEventListener("pointerdown", (e) => {
    if (!stage.contains(e.target)) stage.classList.remove("is-probing");
  });
  const applyHint = () => {
    if (hint) hint.textContent = canHover.matches ? "Hover to probe" : "Tap to probe";
  };
  canHover.addEventListener?.("change", applyHint);
  applyHint();

  // Video: shown only when a file actually loads; otherwise the dark panel stays.
  const video = stage.querySelector("video");
  const empty = stage.querySelector(".vp-empty");
  const toggle = document.querySelector("[data-vp-toggle]");
  if (!video) return;
  const sources = [...video.querySelectorAll("source")];
  let failed = 0;
  sources.forEach((s) =>
    s.addEventListener("error", () => {
      failed += 1;
      if (failed >= sources.length) video.hidden = true;
    }),
  );
  video.addEventListener("loadeddata", () => {
    video.hidden = false;
    if (empty) empty.hidden = true;
    if (toggle) toggle.hidden = false;
    applyMotion();
  });
  const syncToggle = () => {
    if (!toggle) return;
    toggle.textContent = video.paused ? "Play" : "Pause";
    toggle.setAttribute("aria-label", video.paused ? "Play demo video" : "Pause demo video");
  };
  function applyMotion() {
    if (reduceMotion.matches) {
      video.removeAttribute("autoplay");
      video.pause();
    } else if (!video.hidden) {
      video.play?.().catch(() => {});
    }
    syncToggle();
  }
  if (reduceMotion.matches) {
    video.removeAttribute("autoplay");
    video.pause();
  }
  toggle?.addEventListener("click", () => (video.paused ? video.play().catch(() => {}) : video.pause()));
  video.addEventListener("play", syncToggle);
  video.addEventListener("pause", syncToggle);
  reduceMotion.addEventListener?.("change", applyMotion);
}

/* ------------------------------------------------------------------ */
/* Work: field filter tabs                                              */
/* ------------------------------------------------------------------ */
function setupWorkFilter() {
  const tabs = [...document.querySelectorAll("[data-field-filter]")];
  const cards = [...document.querySelectorAll("[data-field]")];
  if (!tabs.length || !cards.length) return;
  const status = document.querySelector("[data-work-status]");
  const params = new URLSearchParams(location.search);
  let current = params.get("field") || "";
  if (!tabs.some((t) => t.dataset.fieldFilter === current)) current = "";

  function apply() {
    let shown = 0;
    cards.forEach((c) => {
      const on = !current || c.dataset.field === current;
      c.hidden = !on;
      if (on) shown += 1;
    });
    tabs.forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.fieldFilter === current)));
    if (status) status.textContent = current ? `${shown} of ${cards.length} projects` : `${cards.length} projects`;
    const qs = current ? `?field=${current}` : "";
    history.replaceState(null, "", qs || location.pathname);
  }
  tabs.forEach((t) =>
    t.addEventListener("click", () => {
      current = t.dataset.fieldFilter;
      apply();
    }),
  );
  apply();
}

/* ------------------------------------------------------------------ */
/* Lightbox for figure images                                           */
/* ------------------------------------------------------------------ */
function setupLightbox() {
  const triggers = document.querySelectorAll("[data-lightbox]");
  if (!triggers.length || typeof HTMLDialogElement === "undefined") return;
  const dialog = document.createElement("dialog");
  dialog.className = "lightbox";
  dialog.innerHTML =
    '<div class="lb-bar"><p class="label" data-lb-title></p><button class="btn" type="button" data-lb-close>Close</button></div><img alt="" />';
  document.body.append(dialog);
  const img = dialog.querySelector("img");
  dialog.querySelector("[data-lb-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  triggers.forEach((t) =>
    t.addEventListener("click", (e) => {
      e.preventDefault();
      img.src = t.getAttribute("href");
      img.alt = t.querySelector("img")?.alt || "";
      dialog.querySelector("[data-lb-title]").textContent = t.dataset.lightbox || "Full resolution";
      dialog.showModal();
    }),
  );
}


/* ------------------------------------------------------------------ */
/* Hero light: centre the glow + grid mask on the 3D viewport           */
/* (upper part of the viewport when the hero stacks on small screens)   */
/* ------------------------------------------------------------------ */
function setupHeroLight() {
  const hero = document.querySelector(".hero");
  const vp = hero?.querySelector("[data-hero-scene], [data-viewport]");
  if (!hero || !vp) return;
  const stacked = window.matchMedia("(max-width: 64em)");
  const place = () => {
    const h = hero.getBoundingClientRect();
    const r = vp.getBoundingClientRect();
    if (!h.width || !r.width) return;
    const x = r.left - h.left + r.width / 2;
    const y = r.top - h.top + r.height * 0.45;
    hero.style.setProperty("--gx", `${((x / h.width) * 100).toFixed(2)}%`);
    hero.style.setProperty("--gy", `${((y / h.height) * 100).toFixed(2)}%`);
  };
  new ResizeObserver(place).observe(hero);
  stacked.addEventListener?.("change", place);
  place();
}

/* ------------------------------------------------------------------ */
/* Missing images: hide the hero slot; give cards the fallback design   */
/* ------------------------------------------------------------------ */
function setupImageFallbacks() {
  const onFail = (img, fn) => {
    if (img.complete && img.naturalWidth === 0 && img.currentSrc) fn();
    else img.addEventListener("error", fn, { once: true });
  };
  document.querySelectorAll("img[data-hero-img]").forEach((img) =>
    onFail(img, () => img.closest(".hero-figure")?.remove()),
  );
  document.querySelectorAll("img[data-thumb]").forEach((img) =>
    onFail(img, () => {
      const box = img.closest(".pmedia");
      if (!box) return;
      box.classList.add("no-thumb");
      box.innerHTML = `<span class="pmedia-alt" aria-hidden="true"><span class="pmedia-num">${box.dataset.n || ""}</span></span>`;
    }),
  );
}
function sanitizeUrl(value) {
  const url = String(value).trim().replace(/&amp;/g, "&");
  return /^(https?:|mailto:|\.{0,2}\/|\/|#)/i.test(url) ? url : "#";
}
function renderInline(value) {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
      const safe = escapeHtml(sanitizeUrl(href));
      const ext = /^https?:/i.test(href) ? ' target="_blank" rel="noreferrer"' : "";
      return `<a href="${safe}"${ext}>${label}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}
function parseFrontMatter(source) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  if (lines[0] !== "---") return { meta: {}, markdown: source };
  const meta = {};
  let end = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i] === "---") {
      end = i;
      break;
    }
    const m = lines[i].match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    const v = m[2].trim();
    meta[m[1]] =
      v.startsWith("[") && v.endsWith("]")
        ? v.slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean)
        : v.replace(/^["']|["']$/g, "");
  }
  if (end === -1) return { meta: {}, markdown: source };
  return { meta: { ...meta, date: meta.published || meta.date, excerpt: meta.description }, markdown: lines.slice(end + 1).join("\n") };
}
const TABLE_SEP = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/;
function renderMarkdown(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  const special = (line, next = "") => {
    const t = line.trim();
    return (
      t === "---" || t.startsWith("```") || t.startsWith("<iframe") || /^#{1,6}\s+/.test(t) || /^>\s?/.test(t) ||
      /^!\[[^\]]*\]\(.+\)$/.test(t) || /^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line) ||
      (t.includes("|") && TABLE_SEP.test(next))
    );
  };
  const cells = (l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (!t) { i += 1; continue; }
    if (t === "---") { out.push("<hr />"); i += 1; continue; }
    if (t.startsWith("```")) {
      const lang = t.slice(3).trim() || "text";
      const code = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) code.push(lines[i++]);
      i += 1;
      out.push(`<div class="code-block"><span class="label">${escapeHtml(lang)}</span><pre><code>${escapeHtml(code.join("\n"))}</code></pre></div>`);
      continue;
    }
    if (t.startsWith("<iframe")) { out.push(`<div class="media-frame">${t}</div>`); i += 1; continue; }
    if (t.includes("|") && lines[i + 1] && TABLE_SEP.test(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().includes("|")) rows.push(cells(lines[i++]));
      out.push(
        `<div class="table-scroll"><table><thead><tr>${head.map((c) => `<th>${renderInline(c)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`,
      );
      continue;
    }
    const img = t.match(/^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)$/);
    if (img) {
      const cap = img[3] ? `<figcaption>${renderInline(img[3])}</figcaption>` : "";
      out.push(`<figure><img src="${escapeHtml(sanitizeUrl(img[2]))}" alt="${escapeHtml(img[1])}" loading="lazy" />${cap}</figure>`);
      i += 1;
      continue;
    }
    const h = t.match(/^(#{1,6})\s+(.+)$/);
    if (h) {
      const lvl = Math.min(h[1].length + 1, 6);
      out.push(`<h${lvl}>${renderInline(h[2])}</h${lvl}>`);
      i += 1;
      continue;
    }
    if (/^>\s?/.test(t)) {
      const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) q.push(lines[i++].trim().replace(/^>\s?/, ""));
      out.push(`<blockquote><p>${renderInline(q.join(" "))}</p></blockquote>`);
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const start = ordered ? Number(line.match(/^\s*(\d+)/)?.[1] || 1) : 1;
      const pat = ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/;
      const items = [];
      while (i < lines.length && pat.test(lines[i])) items.push(lines[i++].replace(pat, "").trim());
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag}${ordered && start !== 1 ? ` start="${start}"` : ""}>${items.map((it) => `<li>${renderInline(it)}</li>`).join("")}</${tag}>`);
      continue;
    }
    const para = [t];
    i += 1;
    while (i < lines.length && lines[i].trim() && !special(lines[i], lines[i + 1])) para.push(lines[i++].trim());
    out.push(`<p>${renderInline(para.join(" "))}</p>`);
  }
  return out.join("");
}


/* ------------------------------------------------------------------ */
/* Motion: scroll reveal, number scramble, home intro, count-up          */
/* ------------------------------------------------------------------ */
const REVEAL = [
  ".section-head", ".about > div", ".exp-card", ".contact", ".pcard", ".page-head", ".notes-head", ".log-controls",
  ".specs > div", ".hero-media", ".pas > div", ".figs figure", ".metric", ".learned", ".detail-actions", ".writeup",
  ".next-bar", ".post-head", ".post .prose",
].join(",");
const GLYPHS = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789/#<>";

// Scramble the text of an aria-hidden element; the readable text lives elsewhere.
// The final text is stored once, so overlapping calls can never "settle" on scrambled text.
function scramble(el, duration = 600) {
  if (el.dataset.scrambling === "1") return Promise.resolve();
  el.dataset.scrambling = "1";
  const parts = el.querySelectorAll("[data-line]").length ? [...el.querySelectorAll("[data-line]")] : [el];
  parts.forEach((p) => {
    if (p.dataset.final === undefined) p.dataset.final = p.textContent;
  });
  const finals = parts.map((p) => p.dataset.final);
  const start = performance.now();
  return new Promise((resolve) => {
    function frame(now) {
      const t = Math.min(1, (now - start) / duration);
      parts.forEach((p, pi) => {
        const text = finals[pi];
        const settled = Math.floor(text.length * t);
        p.textContent = [...text]
          .map((ch, i) => (i < settled || ch === " " ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0]))
          .join("");
      });
      if (t < 1) requestAnimationFrame(frame);
      else {
        parts.forEach((p, pi) => (p.textContent = finals[pi]));
        delete el.dataset.scrambling;
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}

function countUp(el) {
  const text = el.textContent.trim();
  if (text.includes("[")) return; // placeholder such as [00]: leave as is
  const m = text.match(/^([^\d-]*)(-?\d+(?:\.\d+)?)(.*)$/);
  if (!m) return;
  const [, pre, num, post] = m;
  const target = parseFloat(num);
  const decimals = (num.split(".")[1] || "").length;
  const start = performance.now();
  const duration = 600;
  el.setAttribute("aria-label", text);
  const ease = (x) => 1 - Math.pow(1 - x, 3);
  (function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    el.textContent = `${pre}${(target * ease(t)).toFixed(decimals)}${post}`;
    if (t < 1) requestAnimationFrame(frame);
    else el.textContent = text;
  })(start);
}

function setupMotion() {
  const root = document.documentElement;
  clearTimeout(window.__ecMotionFallback);
  if (reduceMotion.matches || !("IntersectionObserver" in window)) {
    root.classList.remove("motion", "intro");
    return;
  }

  // Stagger siblings (cards in a grid, cells in a row) 60 ms apart.
  const targets = [...document.querySelectorAll(REVEAL)];
  targets.forEach((el) => {
    const siblings = [...el.parentElement.children].filter((c) => c.matches(REVEAL));
    el.style.setProperty("--i", String(Math.max(0, siblings.indexOf(el))));
  });

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.classList.add("is-in");
        io.unobserve(el); // each element animates once
        el.querySelectorAll("[data-scramble-num]").forEach((n) => scramble(n, 320));
        el.querySelectorAll(".metric .num").forEach(countUp);
        // Drop the stagger delay once in, so later hovers are not delayed.
        setTimeout(() => el.style.setProperty("--i", "0"), 700);
      });
    },
    { rootMargin: "0px 0px -2% 0px", threshold: 0 },
  );
  targets.forEach((el) => io.observe(el));

  // Home intro (once per session).
  if (root.classList.contains("intro")) {
    try {
      sessionStorage.setItem("ec-intro", "1");
    } catch {
      /* private mode: intro may replay */
    }
    const name = document.querySelector("[data-scramble]");
    if (name) scramble(name, 600);
    setTimeout(() => root.classList.remove("intro"), 1000);
  }

  reduceMotion.addEventListener?.("change", () => {
    if (reduceMotion.matches) {
      root.classList.remove("motion", "intro");
      targets.forEach((el) => el.classList.add("is-in"));
    }
  });
}

/* ------------------------------------------------------------------ */
/* Project detail: full write-up from index.md inside <details>         */
/* ------------------------------------------------------------------ */
function setupWriteup() {
  const box = document.querySelector("[data-writeup]");
  if (!box) return;
  (async () => {
    try {
      const res = await fetch(box.dataset.writeup);
      if (!res.ok) throw new Error(res.status);
      const { markdown } = parseFrontMatter(await res.text());
      box.innerHTML = renderMarkdown(markdown);
      const first = box.firstElementChild;
      if (first && /^H2$/.test(first.tagName)) first.remove(); // repeats the page title
    } catch {
      box.innerHTML = `<p>The write-up could not be loaded. <a href="${escapeHtml(box.dataset.writeup)}">Open the source file</a>.</p>`;
    }
  })();
}

/* ------------------------------------------------------------------ */
/* Notes list: search + category + "load older"                         */
/* ------------------------------------------------------------------ */
function numberPosts(archivePosts) {
  const oldestFirst = [...archivePosts].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const numbers = new Map(oldestFirst.map((p, i) => [p.slug, i + 1]));
  return [...archivePosts]
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .map((p) => ({ ...p, no: numbers.get(p.slug) }));
}

const PAGE_SIZE = 5;

async function setupNotes() {
  const list = document.querySelector("[data-log-list]");
  if (!list) return;
  const { archivePosts, archiveCategories } = await import(new URL("content-index.js", siteRoot).href);
  const posts = numberPosts(archivePosts);
  const search = document.querySelector("[data-log-search]");
  const chipRow = document.querySelector("[data-log-chips]");
  const status = document.querySelector("[data-log-status]");
  const count = document.querySelector("[data-log-count]");
  const more = document.querySelector("[data-log-more]");
  const params = new URLSearchParams(location.search);
  const state = { q: params.get("q") || "", category: params.get("category") || "", limit: PAGE_SIZE };
  if (state.category && !archiveCategories.includes(state.category)) state.category = "";
  if (count) count.textContent = `${posts.length} entries · Lab log`;

  // Category buttons in the order used by the design.
  const preferred = ["Study Notes", "Experiment", "Learning Log", "Build Log"];
  const cats = [...preferred.filter((c) => archiveCategories.includes(c)), ...archiveCategories.filter((c) => !preferred.includes(c))];
  const chips = ["", ...cats].map((cat) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = cat || "All";
    b.dataset.category = cat;
    b.addEventListener("click", () => {
      state.category = cat;
      state.limit = PAGE_SIZE;
      render();
    });
    return b;
  });
  chipRow.replaceChildren(...chips);
  search.value = state.q;
  search.addEventListener("input", () => {
    state.q = search.value;
    state.limit = PAGE_SIZE;
    render();
  });
  more?.addEventListener("click", () => {
    const firstNew = state.limit;
    state.limit = Infinity;
    render();
    list.querySelectorAll("a")[firstNew]?.focus();
  });

  function render() {
    const q = state.q.trim().toLowerCase();
    const matches = posts.filter((p) => {
      if (state.category && p.category !== state.category) return false;
      if (!q) return true;
      return [p.title, p.excerpt, p.category, ...(p.tags || [])].join(" ").toLowerCase().includes(q);
    });
    const shown = matches.slice(0, state.limit);
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.category === state.category)));
    list.innerHTML = shown.length
      ? shown
          .map(
            (p) => `<li><a class="log-row" href="./${encodeURIComponent(p.slug)}/">
              <span class="log-no">Log ${pad3(p.no)}</span>
              <span class="log-title">${escapeHtml(p.title)}</span>
              <span class="log-cat">${escapeHtml(p.category)}</span>
              <time class="log-date" datetime="${escapeHtml(p.date || "")}">${dotDate(p.date)}</time>
            </a></li>`,
          )
          .join("")
      : `<li class="log-empty">No entries match “${escapeHtml(state.q)}”${state.category ? ` in ${escapeHtml(state.category)}` : ""}.</li>`;
    if (more) more.hidden = matches.length <= shown.length;
    status.textContent = `Showing ${shown.length} of ${matches.length}`;
    const next = new URLSearchParams();
    if (state.q) next.set("q", state.q);
    if (state.category) next.set("category", state.category);
    const qs = next.toString();
    history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
  }
  render();
}

/* ------------------------------------------------------------------ */
/* Single note page (archive/<slug>/ and archive/post.html?slug=)        */
/* ------------------------------------------------------------------ */
async function setupPost() {
  const article = document.querySelector("[data-post-page]");
  if (!article) return;
  const { archivePosts } = await import(new URL("content-index.js", siteRoot).href);
  const numbered = numberPosts(archivePosts);
  const slug = article.dataset.postSlug || new URLSearchParams(location.search).get("slug");
  const wrapper = Boolean(article.dataset.postSlug);
  const index = numbered.findIndex((p) => p.slug === slug);
  const post = numbered[index];
  const body = article.querySelector("[data-post-content]");

  let md = null;
  if (slug && !("postSummary" in article.dataset)) {
    try {
      const res = await fetch(article.dataset.postMarkdown || `./${slug}/index.md`);
      if (res.ok) md = parseFrontMatter(await res.text());
    } catch {
      md = null;
    }
  }
  if (!post && !md) {
    article.querySelector("[data-post-title]").textContent = "Note not found";
    body.innerHTML = `<p>This log entry could not be found. <a href="${wrapper ? "../" : "./"}">Back to Notes</a>.</p>`;
    return;
  }
  const cur = { tags: [], ...post, ...md?.meta };
  document.title = `${cur.title} — Eunha Choi`;
  article.querySelector("[data-post-title]").textContent = cur.title;
  article.querySelector("[data-post-no]").textContent = post ? `Log ${pad3(post.no)}` : "Log";
  const dateEl = article.querySelector("[data-post-date]");
  dateEl.textContent = dotDate(cur.date);
  dateEl.setAttribute("datetime", cur.date || "");
  article.querySelector("[data-post-category]").textContent = cur.category || "";
  article.querySelector("[data-post-tags]").textContent = (cur.tags || []).join(" · ");
  if (cur.readingTime) article.querySelector("[data-post-reading]").textContent = cur.readingTime;

  if (md) {
    body.innerHTML = renderMarkdown(md.markdown);
    if (!wrapper) {
      body.querySelectorAll('img[src^="./"]').forEach((im) => im.setAttribute("src", `./${slug}/${im.getAttribute("src").slice(2)}`));
    }
    const first = body.firstElementChild;
    if (first && /^H[2-6]$/.test(first.tagName) && first.textContent.trim() === cur.title.trim()) first.remove();
  } else {
    body.innerHTML = `<p>${escapeHtml(cur.excerpt || "")}</p><p class="label">Summary only — full note forthcoming.</p>`;
  }

  const href = (s) => (wrapper ? `../${s}/` : `./post.html?slug=${encodeURIComponent(s)}`);
  const newer = numbered[index - 1];
  const older = numbered[index + 1];
  article.querySelector("[data-post-nav]").innerHTML = [
    older
      ? `<a class="post-step" href="${href(older.slug)}"><span class="label">← Log ${pad3(older.no)}</span><span>${escapeHtml(older.title)}</span></a>`
      : "<span></span>",
    newer
      ? `<a class="post-step next" href="${href(newer.slug)}"><span class="label">Log ${pad3(newer.no)} →</span><span>${escapeHtml(newer.title)}</span></a>`
      : "",
  ].join("");
}

/* ------------------------------------------------------------------ */
/* Old project URL: projects/project.html?slug=…  → projects/<slug>/   */
/* ------------------------------------------------------------------ */
function redirectLegacyProject() {
  if (!document.querySelector("[data-legacy-project]")) return;
  const slug = new URLSearchParams(location.search).get("slug");
  location.replace(WORK_ORDER.includes(slug) ? `./${slug}/${location.hash}` : "./");
}

redirectLegacyProject();
setupImageFallbacks();
setupMotion();
setupViewport();
setupHeroLight();
setupWorkFilter();
setupLightbox();
setupWriteup();
setupNotes();
setupPost();
