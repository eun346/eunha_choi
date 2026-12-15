"""Re-capture the hero still (assets/hero-v5.jpg) from the live WebGL scene, check it, and film a refresh.

The still is the first idle WebGL frame of the hero scene at 1920x1080 (scene box 736x1006 CSS px, the
tallest desktop box), rendered at 2x device pixels (1472x2012). On desktop the camera keeps the hand's
scale and place across the scene width and centres it vertically, so `object-fit: cover` (centred) shows
the still 1:1 on every desktop box up to that height (1440x900: 736x826, 1280x720: 736x646).
It is captured without the canvas edge mask; the page applies the same mask to the still, so the
masked still and the masked canvas match pixel for pixel.

Usage (from the repo root; needs `pip install playwright` and `python -m playwright install chromium`):
  python tools/capture_still.py                 # write assets/hero-v5.jpg from the default hand
  python tools/capture_still.py --hand b        # still for a pose candidate (?hand=b), written to --out
  python tools/capture_still.py --check         # compare still vs first WebGL frame (1440x900, 1920x1080, 1280x720, 390x844; no write)
  python tools/capture_still.py --frames DIR    # reload and save frames at 0.0 / 0.3 / 1.0 s after navigation
Options: --out PATH, --vendor DIR (serve three.js / fonts from local copies instead of the CDN),
         --chrome PATH (use an installed Chrome instead of Playwright's Chromium).
"""
import argparse, base64, functools, http.server, os, re, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
W, H = 1440, 900           # page viewport for --frames
CAPTURE = (1920, 1080)     # viewport for the still
CHECKS = [((1440, 900), 1), ((1440, 900), 2), ((1920, 1080), 1), ((1280, 720), 1), ((390, 844), 2)]
HIDE_UI = """
.hero .hero-gizmo, .hero .hero-hint, .hero .hero-coords, .hero .hero-probe { visibility: hidden !important; }
"""
RAW_CANVAS = """
.hero .hero-scene > .hero-still { display: none !important; }
.hero .hero-scene > .hero-canvas { -webkit-mask-image: none !important; mask-image: none !important; transition: none !important; }
"""
VMAP = {"three@0.160.0/build/three.module.min.js": "three.module.min.js", "loaders/GLTFLoader.js": "GLTFLoader.js",
        "utils/BufferGeometryUtils.js": "BufferGeometryUtils.js"}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()


def serve(root):
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=root))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


def router(vendor, block_webgl=False):
    def route(r):
        u = r.request.url
        if block_webgl and ("three" in u and "cdn.jsdelivr.net" in u):
            return r.abort()  # no three.js -> the page keeps the still image
        if vendor:
            m = re.search(r"/(font-[^/]+\.woff2)", u)
            if m: return r.fulfill(path=os.path.join(vendor, m.group(1)), content_type="font/woff2", headers={"access-control-allow-origin": "*"})
            if "fonts.googleapis.com" in u and os.path.exists(os.path.join(vendor, "fonts.css")):
                return r.fulfill(path=os.path.join(vendor, "fonts.css"), content_type="text/css", headers={"access-control-allow-origin": "*"})
            for k, v in VMAP.items():
                if u.endswith(k): return r.fulfill(path=os.path.join(vendor, v), content_type="text/javascript", headers={"access-control-allow-origin": "*"})
        return r.continue_()
    return route


def new_page(browser, base, qs, scale, vendor, block_webgl=False, css="", size=(W, H)):
    mobile = size[0] < 700
    ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, device_scale_factor=scale, is_mobile=mobile, has_touch=mobile)
    ctx.add_init_script("try{sessionStorage.setItem('ec-intro','1')}catch(e){}")  # skip the once-per-session intro
    pg = ctx.new_page()
    pg.route("**/*", router(vendor, block_webgl))
    pg.goto(f"{base}/index.html{qs}")
    if css: pg.add_style_tag(content=css)
    if not mobile: pg.mouse.move(5, size[1] - 5)  # pointer away from the hero: idle view, no parallax / grid glow / probe
    return pg


def wait_live(pg):
    pg.wait_for_function("document.querySelector('[data-hero-scene]')?.__heroScene?.live === true", timeout=60000)
    pg.wait_for_timeout(1200)  # canvas fade-in (500 ms) done, view settled


def capture(browser, base, qs, vendor, out):
    pg = new_page(browser, base, qs, 2, vendor, css=HIDE_UI + RAW_CANVAS, size=CAPTURE)
    wait_live(pg)
    pg.locator("[data-hero-scene]").screenshot(path=out, type="jpeg", quality=90)
    pg.context.close()
    print("wrote", out)


def check(browser, base, qs, vendor, scale=1, size=(W, H)):
    import numpy as np
    from PIL import Image
    import io
    clip = None
    live = new_page(browser, base, qs, scale, vendor, css=HIDE_UI, size=size)
    wait_live(live)
    clip = live.locator("[data-hero-scene]").bounding_box()
    a = np.asarray(Image.open(io.BytesIO(live.screenshot(clip=clip))).convert("RGB")).astype(int)
    live.context.close()
    still = new_page(browser, base, qs, scale, vendor, block_webgl=True, css=HIDE_UI, size=size)
    still.wait_for_function("document.querySelector('.hero-still').complete")
    still.wait_for_timeout(800)
    b = np.asarray(Image.open(io.BytesIO(still.screenshot(clip=clip))).convert("RGB")).astype(int)
    still.context.close()
    d = np.abs(a - b).max(axis=2)
    print(f"{size[0]}x{size[1]} DPR {scale}, scene box {clip['width']:.0f}x{clip['height']:.0f} CSS px: mean |diff| {d.mean():.2f}, 99th pct {np.percentile(d, 99):.0f}, "
          f"max {d.max()}, pixels > 8: {100 * (d > 8).mean():.2f}%")
    return a, b, d


def frames(browser, base, qs, vendor, outdir, times=(0.0, 0.3, 1.0), save_all=False):
    os.makedirs(outdir, exist_ok=True)
    pg = new_page(browser, base, qs, 1, vendor)
    wait_live(pg)
    cdp = pg.context.new_cdp_session(pg)
    shots = []
    def on_frame(ev):
        shots.append((ev["metadata"]["timestamp"], ev["data"]))
        cdp.send("Page.screencastFrameAck", {"sessionId": ev["sessionId"]})
    cdp.on("Page.screencastFrame", on_frame)
    cdp.send("Page.startScreencast", {"format": "png", "maxWidth": W, "maxHeight": H, "everyNthFrame": 1})
    time.sleep(0.3); shots.clear()
    pg.reload(wait_until="commit")
    t0 = pg.evaluate("performance.timeOrigin") / 1000.0  # navigation start, epoch seconds
    deadline = time.time() + max(times) + 1.5
    while time.time() < deadline: pg.wait_for_timeout(50)
    cdp.send("Page.stopScreencast")
    out = []
    for t in times:
        after_nav = [s for s in shots if s[0] >= t0]
        before = [s for s in after_nav if s[0] - t0 <= t]
        ts, data = (before[-1] if before else after_nav[0])  # the frame on screen at t (or the first one after navigation)
        path = os.path.join(outdir, f"refresh-{t:.1f}s.png")
        open(path, "wb").write(base64.b64decode(data))
        out.append((t, ts - t0, path))
        print(f"{t:.1f}s -> frame at {ts - t0:+.3f}s: {path}")
    if save_all:
        for i, (ts, data) in enumerate(s for s in shots if s[0] >= t0):
            open(os.path.join(outdir, f"all-{i:02d}-{ts - t0:.2f}s.png"), "wb").write(base64.b64decode(data))
    print("all frames after navigation (s):", " ".join(f"{s[0] - t0:.2f}" for s in shots if s[0] >= t0))
    pg.context.close()
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--hand", default="")
    ap.add_argument("--out", default=os.path.join(ROOT, "assets", "hero-v5.jpg"))
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--frames", default="")
    ap.add_argument("--vendor", default="")
    ap.add_argument("--chrome", default="")
    ap.add_argument("--root", default=ROOT)
    a = ap.parse_args()
    qs = f"?hand={a.hand}" if a.hand else ""
    srv, base = serve(a.root)
    with sync_playwright() as p:
        args = ["--ignore-gpu-blocklist"]
        browser = p.chromium.launch(executable_path=a.chrome or None, args=args + (["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if a.vendor else []))
        if a.check:
            for size, sc in CHECKS: check(browser, base, qs, a.vendor, sc, size)
        elif a.frames: frames(browser, base, qs, a.vendor, a.frames)
        else: capture(browser, base, qs, a.vendor, a.out)
        browser.close()
    srv.shutdown()
