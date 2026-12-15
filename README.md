# Eunha Choi — Engineering Portfolio

Personal portfolio website for **Eunha Choi**, a Mechanical Engineering student minoring in Computer Science.
The site presents projects and learning notes across XR, computer vision, robotics and mechanical design.

Live: https://eun346.github.io/eunha_choi/

![Portfolio preview](./assets/og-image.jpg)

## Pages

- **Home** (`index.html`): hero with an interactive 3D scene, Selected Work, About, Experience, Contact
- **Work** (`projects/`): project list with field filters; one page per project (`projects/<slug>/`)
- **Notes** (`archive/`): learning logs with search and categories; one page per note (`archive/<slug>/`)

No framework and no build step: static HTML, one stylesheet and two ES modules. Three.js r160 is loaded from
jsDelivr through an import map on the home page only.

## Project structure

```text
.
├── index.html                  # Home
├── projects/
│   ├── index.html              # Work list
│   ├── project.html            # Old ?slug= URLs -> redirect to projects/<slug>/
│   └── <slug>/                 # index.html (page) + index.md (write-up) + images
├── archive/
│   ├── index.html              # Notes list
│   ├── post.html               # Shared note template (?slug=)
│   └── <slug>/                 # index.html (clean URL wrapper) + index.md + images/
├── assets/
│   ├── v4.css                  # All styles
│   ├── v4.js                   # Shared behaviour: motion, filters, lightbox, Markdown, notes
│   ├── hero-scene.js           # Home hero 3D scene
│   ├── hero-v5.jpg             # Still image of the scene (shown first / without WebGL)
│   ├── og-image.jpg            # Link preview image (1200x630)
│   ├── icons/                  # favicon.svg, favicon.ico, apple-touch-icon.png, icon-512.png
│   ├── models/hand-v7.glb      # Hand model used by the hero scene
│   └── Eunha_Choi_Resume.pdf
├── content-index.js            # Generated project and note metadata (used by v4.js)
├── tools/
│   ├── update-content-index.py # Regenerates content-index.js from the index.md front matter
│   ├── capture_still.py        # Re-captures assets/hero-v5.jpg and checks it against the live scene
│   ├── og-image.html           # Template for assets/og-image.jpg
│   ├── make_hand_v7.py         # Builds assets/models/hand-v7.glb from the FUZE source file
│   └── glbio.py                # Minimal GLB reader used by make_hand_v7.py
└── CONTENT.md                  # How to add or edit projects and notes
```

Recommended viewport checks: 1440×900, 1920×1080, 1280×720, 768×1024, 390×844.

## Hero 3D scene (`assets/hero-scene.js`)

- A translucent wireframe hand touching a grid cube, a floor grid and a light bloom pass (bloom is off on touch
  devices and narrow screens). Rendering stops while the hero is off-screen and whenever the view is at rest.
- Interaction: mouse parallax inside the scene (±4° yaw, ±2.5° pitch), drag to orbit (±30° yaw, −6°…+15° pitch),
  eases back on release. Click/tap (< 5 px of travel) sends one ripple across the touched face. No zoom, pan or
  auto-rotation. With `prefers-reduced-motion`, parallax, orbit and the ripple are off.
- Cursor probe (desktop only): dashed crosshair + ring, and a read-out of the cursor ray's hit on the hand or cube
  (origin at the cube centre, in decimetres, e.g. `+0.00`). The crosshair stops at the axis gizmo and at the bottom band
  with the hint and the scroll cue.
- Framing: the composition was tuned in a 736×607 scene box. When the box is taller (full-height desktop hero, tablet,
  phone), the camera keeps the hand's scale and place across the scene width and centres it vertically.
- Still image hand-off: `assets/hero-v5.jpg` (1472×2012 = the 736×1006 scene box of 1920×1080 at 2×) is shown first and
  fades out only after the first WebGL frame is on screen. Re-capture it whenever the pose or view changes:
  `python tools/capture_still.py` (`--check` compares still and live frame at several sizes,
  `--frames DIR` films a reload). Needs `pip install playwright` and
  `python -m playwright install chromium`.
- Placement (`HAND` and `VIEW` at the top of the file): back of the hand to the camera, hand yaw −20°, fingers tipped
  15° into the screen, −45° in the screen plane, scale 1.12, cube 1.3×. The index tip touches the centre of the cube
  face that looks most toward the finger and the camera.

### Hand model

- 3D hand model by FUZE Technologies Ltd (modified)
- `assets/models/hand-v7.glb`: FUZE's static left "point1" hand (no rig), UV seams welded and Loop-subdivided twice
  (17,152 triangles), with picked surface points as `dot_*` nodes for the landmark dots.
  Built by `python tools/make_hand_v7.py <FUZE pack>/glb/plain/l_smooth_point1.glb assets/models/hand-v7.glb`;
  the FUZE source pack is not stored in this repo.

## Icons and link preview

- Icons in `assets/icons/`, linked with relative paths from every page (the site lives under `/eunha_choi/`).
- Link preview: `assets/og-image.jpg`, made from `tools/og-image.html` (open at 1200×630 and capture).
  Meta tags use the absolute URL.

## Content

See `CONTENT.md`. After adding or editing a project or note, run `python tools/update-content-index.py`.
