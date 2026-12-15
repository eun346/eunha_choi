# Eunha Choi — Engineering Portfolio

Personal portfolio website for **Eunha Choi**, a Mechanical Engineering student minoring in Computer Science. The site presents projects and learning notes across VR/XR, computer vision, robotics, interactive 3D systems, and hardware–software prototyping.

![Portfolio preview](./assets/og-image.jpg)

## Pages

- **Home** — Personal introduction, interactive 3D workspace, interests, tools, and contact links
- **Work** — Selected robotics, WebAR, and computer-vision projects
- **Note** — Learning logs, experiments, setup notes, and small technical builds

## Features

- Gravity-inspired layout with a procedural Three.js field of ten mechanical part types
- Original scatter entrance, pointer repulsion, gravity drop, heart formation, and camera release
- Restrained angular momentum and spherical collision proxies; shared geometry with mobile simplification
- Responsive desktop, tablet, and mobile layouts
- Bright gradients and glass cards with a direct light/dark toggle saved in `localStorage`
- Markdown-based project and archive content
- Project image lightbox
- Archive search, category filters, and topic filters
- Keyboard navigation, focus states, reduced-motion support, and semantic page structure
- No framework build step required

## Technology

- HTML5
- CSS3
- JavaScript ES modules
- Three.js
- Markdown with front matter
- Python content-index generator

## Project Structure

```text
.
├── index.html                 # Home page
├── projects/
│   ├── index.html             # Work page
│   └── */index.md             # Project content
├── archive/
│   ├── index.html             # Archive listing
│   ├── post.html              # Shared archive post template
│   └── */
│       ├── index.html         # Clean URL wrapper
│       ├── index.md           # Archive note
│       └── images/            # Note assets
├── styles.css                 # Shared design and responsive styles
├── site.js                    # Navigation, themes, cards, filters, and Markdown rendering
├── main.js                    # Interactive Three.js scene
├── mechanical-parts.js        # Shared part geometry, materials, and angular tuning
├── hero3d.js                  # Scroll progress, pointer input, and light/dark controls
├── site-data.js               # Contact information and technology groups
├── content-index.js           # Generated project and archive metadata
├── tools/
│   └── update-content-index.py
└── CONTENT.md                 # Detailed content-authoring guide
```

Recommended viewport checks:

- Desktop: `1440 × 900`
- Tablet: `768 × 1024`
- Mobile: `390 × 844`

Mechanical field tuning lives in `mechanical-parts.js`: `PART_TYPES` controls the mixture,
`ANGULAR` controls damping and impulses, and `FIELD_STYLE` controls scale and text protection.
Desktop uses 96 bodies; mobile uses 54 with simpler gears, bearings, springs, and fewer glass pieces.

## Hero 3D scene

- Files: `assets/hero-scene.js` (Three.js r160 + official `GLTFLoader` addon, loaded from jsDelivr via an import map),
  `assets/models/hand-v5.glb` (posed hand mesh + joint landmarks), `assets/hero-v5.jpg` (still image shown first and
  used as the fallback when WebGL is unavailable).
- Bloom is a small custom pass inside `hero-scene.js` (no extra addon). It is turned off on touch devices.
- Interaction: mouse parallax inside the viewport (±4° yaw, ±2.5° pitch), drag to orbit (±30° yaw, -6°…+15° pitch so the palm never faces
  the camera; axis gizmo and hint are SVG/HTML overlays, not part of the 3D scene), eases back on pointer leave/up/cancel. Click/tap (< 5 px of travel) sends one ripple across the touched face.
  The floor grid fades in as the cursor comes within 120 px of the viewport and brightens around the cursor.
  No zoom, pan or auto-rotation. Rendering stops while the hero is off-screen and whenever the view is at rest.

- Cursor probe (desktop only, hidden under 48em and on touch): dashed crosshair + ring across the scene, and a read-out
  (top left) of the cursor ray's hit on the hand or cube, else on the plane z = cube z. Origin at the cube centre, in decimetres.
  Fades in 200 ms / out 300 ms (instant with reduced motion); stays on while dragging. DOM updates run once per frame in the rAF loop.
- Still image hand-off: `assets/hero-v5.jpg` is captured from the idle scene by `tools/capture_still.py` (1472×2012 = the
  736×1006 scene box of 1920×1080 at 2×, no edge mask; the page masks it like the canvas). The camera keeps the
  composition tuned in the 736×607 box (scale and place across the scene width, centred vertically), so the centred
  `object-fit: cover` still lines up with the live frame on every scene box up to that height. The still fades out only after the first WebGL
  frame is on screen. Re-run the script whenever the pose or view changes; `--check` compares still and first frame,
  `--frames DIR` films a reload (0.0 / 0.3 / 1.0 s).
- Pose candidates: `index.html?hand=a|b|c` loads `assets/models/hand-v6<x>.glb` (pose + base view in `tools/hand-pose-v6.json`;
  the view rides in the GLB as glTF extras). Without the parameter the page uses `hand-v5.glb`.

### Hand model v7 (default)

- 3D hand model by FUZE Technologies Ltd (modified)
- `assets/models/hand-v7.glb`: FUZE's static left "point1" hand (no rig), UV seams welded and Loop-subdivided twice
  (17,152 triangles). Built by `python tools/make_hand_v7.py <FUZE pack>/glb/plain/l_smooth_point1.glb assets/models/hand-v7.glb`;
  the FUZE source pack is not stored in this repo. The pose is the model's own: no joint posing or keypoint fitting.
- Default placement `v7a` (`V7` in `assets/hero-scene.js`): back of the hand to the camera (Y 180°), hand Y -20°,
  fingers tipped 15° into the screen, -45° in the screen plane; scale 1.12; cube 1.3x; wrist at the origin so the wrist fade
  and the lower-left edge of the scene hide the cut forearm. The index tip touches the centre of the cube face that looks
  most toward the finger and the camera (the left-front face). `?hand=v7b` (Y -55°, earlier size) and `?hand=v5` (previous hand)
  remain for comparison.
- Rendering with v7: fresnel edge light in --accent, landmark dots (4 knuckles, index PIP/DIP, thumb MCP/IP; picked vertices
  on the back of the hand) at 6 px, and the bloom pass (desktop only, off on touch and narrow screens; `?bloom=0` turns it off).
- `assets/hero-v5.jpg` was re-captured from this scene with `tools/capture_still.py`.

### Hand model — source and license

- **Source:** WebXR Input Profiles `generic-hand` (left hand), from
  https://github.com/immersive-web/webxr-input-profiles —
  file https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0.20/dist/profiles/generic-hand/left.glb
- **License:** MIT, Copyright (c) 2019 Amazon. Full text: `assets/models/LICENSE-generic-hand.md`.
- **Changes:** posed with the model's own 25-joint rig (index straight and pointing; middle/ring/pinky curled,
  MCP 16–26° / PIP 45–63° / DIP 90°; thumb along the index), baked, Loop-subdivided once (about 9k triangles), and
  re-exported with the real joint positions as `joint_*` nodes (used for the landmark dots). The left model is used as-is (no mirroring).
- **Pose fitting:** the pose and the base camera view were fitted to the reference image with 21 hand-picked 2D keypoints
  at 1440×900 (idle view): mean error 10.5 px, max 28.7 px. Keypoints: `tools/hand-keypoints.json`; pose and view:
  `tools/hand-pose.json` (the `view` block is mirrored in `VIEW` in `assets/hero-scene.js`).
  Error table: `python tools/fit_hand.py eval`; refit: `python tools/fit_hand.py fit assets/models/generic-hand-left.glb` (needs scipy).
- **Rendering:** a depth-only pre-pass draws the hand mesh first (no colour), so only the front-most surface gets the fill
  and the wireframe; overlapping parts (thumb over palm, curled fingers) no longer stack up brighter.
- **Compression:** not Draco-compressed. Normals are int8 (`KHR_mesh_quantization`), indices 16-bit (about 140 KB).
- Rebuild: `python tools/pose_hand.py assets/models/generic-hand-left.glb assets/models/hand-v5.glb 1`
  (reads `tools/hand-pose.json`; needs numpy; `tools/glbio.py` must sit next to it).
- The previous self-made hand (`assets/models/hand.glb`, `tools/make_hand.py`) is kept but no longer loaded.

## Hero layout, icons and link preview

- Desktop hero: `min-height: calc(100svh - header)`, content centred vertically; Selected Work starts below the
  fold (gap `clamp(4.5rem, 10vw, 9rem)`). A "Scroll ↓" cue sits at the bottom centre (static with reduced motion).
- Icons: `assets/icons/` (favicon.svg, favicon.ico, apple-touch-icon.png, icon-512.png), linked with relative paths
  from every page (the site lives under `/eunha_choi/`).
- Link preview: `assets/og-image.jpg` (1200×630), made from `tools/og-image.html` (open at 1200×630 and capture;
  it uses `assets/hero-v5.jpg`). Meta tags use the absolute URL.
