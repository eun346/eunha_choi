// Eunha Choi — Portfolio v2 "Drawing sheet"
// Shared behaviour for every page. No framework, no build step.

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const canHover = window.matchMedia("(hover: hover) and (pointer: fine)");
const siteRoot = new URL("../", import.meta.url); // assets/ → repo root

/* ------------------------------------------------------------------ */
/* XR viewport: crosshair, live X/Y, demo video                        */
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
    const x = (px / r.width) * 2 - 1;
    const y = 1 - (py / r.height) * 2; // Y up, like a viewport
    lineX.style.top = `${py}px`;
    lineY.style.left = `${px}px`;
    coords.textContent = `X ${fmt(x)}  Y ${fmt(y)}  Z 0.00`;
  }

  function reset() {
    lineX.style.top = "50%";
    lineY.style.left = "50%";
    coords.textContent = "X +0.00  Y +0.00  Z 0.00";
  }

  // Mouse / pen: follow the pointer. Touch: probe only on tap, so scrolling is untouched.
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    probe(e.clientX, e.clientY);
  });
  stage.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "touch") reset();
  });
  stage.addEventListener("click", (e) => probe(e.clientX, e.clientY));

  const applyInputMode = () => {
    if (hint) hint.textContent = canHover.matches ? "Move cursor to probe" : "Tap to probe";
  };
  canHover.addEventListener?.("change", applyInputMode);
  applyInputMode();
  reset();

  // Demo video: falls back to the placeholder if the file is missing.
  const video = stage.querySelector("video");
  const empty = stage.querySelector(".vp-empty");
  const toggle = document.querySelector("[data-vp-toggle]");
  if (!video) return;

  const showPlaceholder = () => {
    video.hidden = true;
    if (empty) empty.hidden = false;
    if (toggle) toggle.hidden = true;
  };
  const sources = [...video.querySelectorAll("source")];
  let failed = 0;
  sources.forEach((s) =>
    s.addEventListener("error", () => {
      failed += 1;
      if (failed >= sources.length) showPlaceholder();
    }),
  );
  video.addEventListener("error", showPlaceholder);
  video.addEventListener("loadeddata", () => {
    video.hidden = false;
    if (empty) empty.hidden = true;
    if (toggle) toggle.hidden = false;
  });

  const syncToggle = () => {
    if (!toggle) return;
    toggle.textContent = video.paused ? "▶ Play" : "❚❚ Pause";
    toggle.setAttribute("aria-label", video.paused ? "Play demo video" : "Pause demo video");
  };
  const applyMotion = () => {
    if (reduceMotion.matches) {
      video.removeAttribute("autoplay");
      video.pause();
    } else {
      video.play?.().catch(() => {});
    }
    syncToggle();
  };
  toggle?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  });
  video.addEventListener("play", syncToggle);
  video.addEventListener("pause", syncToggle);
  reduceMotion.addEventListener?.("change", applyMotion);
  applyMotion();
}

/* ------------------------------------------------------------------ */
/* Work: Layers filter                                                  */
/* ------------------------------------------------------------------ */
function setupLayers() {
  const boxes = [...document.querySelectorAll("[data-layer-filter]")];
  const cards = [...document.querySelectorAll("[data-layers]")];
  if (!boxes.length || !cards.length) return;
  const status = document.querySelector("[data-layer-status]");
  const empty = document.querySelector("[data-parts-empty]");

  function apply() {
    const on = new Set(boxes.filter((b) => b.checked).map((b) => b.value));
    let shown = 0;
    cards.forEach((card) => {
      const visible = card.dataset.layers.split(" ").some((l) => on.has(l));
      card.hidden = !visible;
      if (visible) shown += 1;
    });
    if (empty) empty.hidden = shown !== 0;
    if (status) status.textContent = `${shown} of ${cards.length} parts shown`;
  }
  boxes.forEach((b) => b.addEventListener("change", apply));
  apply();
}

/* ------------------------------------------------------------------ */
/* Lightbox for figures (detail sheets)                                 */
/* ------------------------------------------------------------------ */
function setupLightbox() {
  const triggers = document.querySelectorAll("[data-lightbox]");
  if (!triggers.length || typeof HTMLDialogElement === "undefined") return;
  const dialog = document.createElement("dialog");
  dialog.className = "lightbox";
  dialog.innerHTML =
    '<div class="lb-bar"><p class="label" data-lb-title></p><button class="btn" type="button" data-lb-close>Close ✕</button></div><img alt="" />';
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
/* Notes (archive) list: search + category filter                       */
/* ------------------------------------------------------------------ */
const pad3 = (n) => String(n).padStart(3, "0");
const dotDate = (iso) => (iso ? iso.replaceAll("-", ".") : "[YYYY.MM.DD]");
const escapeHtml = (v) =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function numberPosts(archivePosts) {
  // Log 001 = oldest note. The list itself is shown newest first.
  const oldestFirst = [...archivePosts].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const numbers = new Map(oldestFirst.map((p, i) => [p.slug, i + 1]));
  return [...archivePosts]
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .map((p) => ({ ...p, no: numbers.get(p.slug) }));
}

async function setupNotes() {
  const list = document.querySelector("[data-log-list]");
  if (!list) return;
  const { archivePosts, archiveCategories } = await import(new URL("content-index.js", siteRoot).href);

  const posts = numberPosts(archivePosts);
  const search = document.querySelector("[data-log-search]");
  const chipRow = document.querySelector("[data-log-chips]");
  const status = document.querySelector("[data-log-status]");
  const params = new URLSearchParams(location.search);
  const state = { q: params.get("q") || "", category: params.get("category") || "" };
  if (state.category && !archiveCategories.includes(state.category)) state.category = "";

  const chips = ["", ...archiveCategories].map((cat) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = cat || "All";
    b.dataset.category = cat;
    b.addEventListener("click", () => {
      state.category = cat;
      render();
    });
    return b;
  });
  chipRow.replaceChildren(...chips);
  search.value = state.q;
  search.addEventListener("input", () => {
    state.q = search.value;
    render();
  });

  function render() {
    const q = state.q.trim().toLowerCase();
    const shown = posts.filter((p) => {
      if (state.category && p.category !== state.category) return false;
      if (!q) return true;
      return [p.title, p.excerpt, p.category, ...(p.tags || [])].join(" ").toLowerCase().includes(q);
    });
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.category === state.category)));

    list.innerHTML = shown
      .map(
        (p) => `<li class="log-entry"><a href="./${encodeURIComponent(p.slug)}/">
          <div><p class="log-no">Log ${pad3(p.no)}</p><p class="log-date"><time datetime="${escapeHtml(p.date || "")}">${dotDate(p.date)}</time></p></div>
          <div><h2 class="display">${escapeHtml(p.title)}</h2><p>${escapeHtml(p.excerpt || "")}</p></div>
          <p class="log-tags">${escapeHtml(p.category)}${p.tags?.[0] ? " · " + escapeHtml(p.tags[0]) : ""}</p>
        </a></li>`,
      )
      .join("");
    if (!shown.length) {
      list.innerHTML = `<li class="log-empty">No log entries match “${escapeHtml(state.q)}”${
        state.category ? ` in ${escapeHtml(state.category)}` : ""
      }.</li>`;
    }
    status.textContent = `${shown.length} of ${posts.length} entries`;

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
      /^!\[[^\]]*\]\([^)]+\)$/.test(t) || /^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line) ||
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
    const img = t.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (img) {
      out.push(`<figure><img src="${escapeHtml(sanitizeUrl(img[2]))}" alt="${escapeHtml(img[1])}" loading="lazy" /></figure>`);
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
    const path = article.dataset.postMarkdown || `./${slug}/index.md`;
    try {
      const res = await fetch(path);
      if (res.ok) md = parseFrontMatter(await res.text());
    } catch {
      md = null;
    }
  }
  if (!post && !md) {
    article.querySelector("[data-post-title]").textContent = "Note not found";
    body.innerHTML = '<p>This log entry could not be found. <a href="' + (wrapper ? "../" : "./") + '">Back to the lab notebook</a>.</p>';
    return;
  }
  const cur = { tags: [], ...post, ...md?.meta };
  document.title = `${cur.title} — Notes — Eunha Choi`;
  article.querySelector("[data-post-title]").textContent = cur.title;
  article.querySelector("[data-post-no]").textContent = post ? `Log ${pad3(post.no)}` : "Log";
  article.querySelector("[data-post-date]").textContent = dotDate(cur.date);
  article.querySelector("[data-post-date]").setAttribute("datetime", cur.date || "");
  article.querySelector("[data-post-category]").textContent = [cur.category, ...(cur.tags || [])].filter(Boolean).join(" · ");
  if (cur.readingTime) article.querySelector("[data-post-reading]").textContent = cur.readingTime;

  if (md) {
    body.innerHTML = renderMarkdown(md.markdown);
    if (!wrapper) {
      body.querySelectorAll('img[src^="./"]').forEach((im) => im.setAttribute("src", `./${slug}/${im.getAttribute("src").slice(2)}`));
    }
    // The first markdown heading repeats the page title.
    const first = body.firstElementChild;
    if (first && /^H[2-6]$/.test(first.tagName) && first.textContent.trim() === cur.title.trim()) first.remove();
  } else {
    body.innerHTML = `<p>${escapeHtml(cur.excerpt || "")}</p><p class="label">Summary only — full note forthcoming.</p>`;
  }

  const href = (s) => (wrapper ? `../${s}/` : `./post.html?slug=${encodeURIComponent(s)}`);
  const newer = numbered[index - 1];
  const older = numbered[index + 1];
  const nav = article.querySelector("[data-post-nav]");
  nav.innerHTML = [
    older ? `<a class="link-pen" href="${href(older.slug)}">← Log ${pad3(older.no)} · ${escapeHtml(older.title)}</a>` : "<span></span>",
    newer ? `<a class="link-pen" href="${href(newer.slug)}">Log ${pad3(newer.no)} · ${escapeHtml(newer.title)} →</a>` : "",
  ].join("");
}

/* ------------------------------------------------------------------ */
/* Old project URL: projects/project.html?slug=…  → projects/<slug>/   */
/* ------------------------------------------------------------------ */
function redirectLegacyProject() {
  const el = document.querySelector("[data-legacy-project]");
  if (!el) return;
  const slug = new URLSearchParams(location.search).get("slug");
  const known = ["1UGV-Lidar-SLAM", "2CourtVision", "3faceOnOff", "4gearbox"];
  location.replace(known.includes(slug) ? `./${slug}/${location.hash}` : "./");
}

/* ------------------------------------------------------------------ */
/* Old home anchors (#overview etc.) are kept as ids in the new markup. */
/* ------------------------------------------------------------------ */

redirectLegacyProject();
setupViewport();
setupLayers();
setupLightbox();
setupNotes();
setupPost();
