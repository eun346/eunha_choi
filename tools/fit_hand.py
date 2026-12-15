"""Fit the hero hand to the reference image with 2D keypoints (1440x900 page, idle view).

  python tools/fit_hand.py eval  [assets/models/hand-v5.glb]   # keypoint error table for the baked GLB
  python tools/fit_hand.py fit   assets/models/generic-hand-left.glb   # refit tools/hand-pose.json

The camera replicates assets/hero-scene.js exactly (auto-framing box = hand mesh + cube corners,
VIEW.shiftX/shiftY/fill, base yaw/pitch, fov 28°). Hero canvas at 1440x900: left 624, top 73, 736x607.
Checked against the real renderer in Chrome: projected joints agree to < 0.1 px.
Needs numpy (+ scipy for "fit").
"""
import json, os, sys
import numpy as np
import pose_hand as ph
from glbio import load

HERE = os.path.dirname(os.path.abspath(__file__))
D = np.pi / 180
CANVAS = dict(ox=624, oy=73, W=736, H=607)   # [data-hero-scene] rect at 1440x900
HALF = 0.019                                   # cube half size (hero-scene.js)
KP = {"wrist": "wrist", "thumb_cmc": "thumb-metacarpal", "thumb_mcp": "thumb-phalanx-proximal",
      "thumb_ip": "thumb-phalanx-distal", "thumb_tip": "thumb-tip"}
for n in ph.FINGERS:
    KP.update({n + "_mcp": n + "-finger-phalanx-proximal", n + "_pip": n + "-finger-phalanx-intermediate",
               n + "_dip": n + "-finger-phalanx-distal", n + "_tip": n + "-finger-tip"})


def target_keypoints(path=os.path.join(HERE, "hand-keypoints.json")):
    k = json.load(open(path)); m = k["map"]
    return {n: np.array([m["scale"] * v[0] + m["offsetX"], m["scale"] * v[1] + m["offsetY"]]) for n, v in k.items() if n in KP}


def _qmul(a, b):
    x1, y1, z1, w1 = a; x2, y2, z2, w2 = b
    return np.array([w1*x2 + x1*w2 + y1*z2 - z1*y2, w1*y2 - x1*z2 + y1*w2 + z1*x2, w1*z2 + x1*y2 - y1*x2 + z1*w2, w1*w2 - x1*x2 - y1*y2 - z1*z2])


def _qrot(q, v): u, w = q[:3], q[3]; return v + 2 * np.cross(u, np.cross(u, v) + w * v)


def cube_pose(joints):
    """Same placement as hero-scene.js: the cube's -x face is touched at contactLocal by the index tip."""
    tip = joints["index-finger-tip"]; pd = tip - joints["index-finger-phalanx-intermediate"]; pd /= np.linalg.norm(pd)
    fn = -pd + np.array([-0.25, 0.1, 0.9]) * 0.55; fn /= np.linalg.norm(fn)
    a = np.array([-1.0, 0, 0]); q = np.array([*np.cross(a, fn), a.dot(fn) + 1]); q /= np.linalg.norm(q)
    q = _qmul(np.array([*(fn * np.sin(-14 * D)), np.cos(-14 * D)]), q)
    return tip - _qrot(q, np.array([-HALF, -0.15 * HALF, 0.05 * HALF])), q


def camera(V, joints, view, W=CANVAS["W"], H=CANVAS["H"]):
    cpos, q = cube_pose(joints)
    lo = np.minimum(V.min(0), cpos - HALF * 1.8); hi = np.maximum(V.max(0), cpos + HALF * 1.8)
    size = hi - lo; tgt = (lo + hi) / 2 + np.array([size[0] * view["shiftX"], size[1] * view["shiftY"], 0])
    t = np.tan(14 * D); asp = W / H
    dist = max(size[1] * 0.5 / (t * view["fill"]), size[0] * 0.5 / (t * asp * view["fill"])) + size[2] * 0.6
    y, p = view["yaw"] * D, view["pitch"] * D
    eye = tgt + dist * np.array([np.sin(y) * np.cos(p), np.sin(p), np.cos(y) * np.cos(p)])
    z = (eye - tgt) / np.linalg.norm(eye - tgt); x = np.cross([0, 1, 0], z); x /= np.linalg.norm(x)
    return dict(eye=eye, x=x, y=np.cross(z, x), z=z, asp=asp, W=W, H=H, cube=(cpos, q))


def project(cam, P3, ox=CANVAS["ox"], oy=CANVAS["oy"]):
    r = np.atleast_2d(P3) - cam["eye"]; zc = r @ cam["z"]; t = np.tan(14 * D)
    nx = (r @ cam["x"]) / (-zc * t * cam["asp"]); ny = (r @ cam["y"]) / (-zc * t)
    return np.c_[ox + (nx + 1) * cam["W"] / 2, oy + (1 - ny) * cam["H"] / 2]


def errors(V, joints, view, tk):
    cam = camera(V, joints, view)
    rows = [(k, project(cam, joints[j])[0], tk[k]) for k, j in KP.items()]
    return [(k, p, t, float(np.linalg.norm(p - t))) for k, p, t in rows], cam


def load_glb(path):
    js, acc = load(path)
    V = acc(js["meshes"][0]["primitives"][0]["attributes"]["POSITION"]).astype(float)
    joints = {n["name"][6:]: np.array(n["translation"]) for n in js["nodes"] if n["name"].startswith("joint_")}
    return V, joints


def table(rows):
    e = np.array([r[3] for r in rows])
    print("| keypoint | target (x, y) | render (x, y) | error px |\n|---|---|---|---|")
    for k, p, t, d in rows: print(f"| {k} | {t[0]:.0f}, {t[1]:.0f} | {p[0]:.0f}, {p[1]:.0f} | {d:.1f} |")
    print(f"\nmean {e.mean():.1f} px, max {e.max():.1f} px ({rows[int(e.argmax())][0]})")


def fit(src):
    from scipy.optimize import least_squares
    rig = ph.load_rig(src); P0, view0 = ph.read_pose(); tk = target_keypoints()
    pnames = list(P0); vnames = list(view0)
    lo = {"f_az": -180, "f_el": -80, "roll": -180, "_mcp": -10, "_pip": 0, "_dip": 0, "_splay": -15, "_meta": -3}
    def unpack(x): return dict(zip(pnames, x[:len(pnames)])), dict(zip(vnames, x[len(pnames):]))
    def res(x):
        P, view = unpack(x); h = ph.build(rig, P); V, _ = ph.loop_subdivide(h["V"], rig["F"])
        rows, _ = errors(V, h["joints"], view, tk); r = np.array([np.r_[p - t] for _, p, t, _ in rows]).ravel()
        n = np.array([d for *_, d in rows])
        return np.r_[r, 3 * np.maximum(n - 25, 0), [(view["yaw"] - 10) * 0.06, (view["pitch"] - 14) * 0.03]]
    x0 = np.array([P0[k] for k in pnames] + [view0[k] for k in vnames])
    s = least_squares(res, x0, diff_step=1e-3, max_nfev=2000, x_scale=10)
    P, view = unpack(s.x)
    cfg = json.load(open(os.path.join(HERE, "hand-pose.json")))
    cfg["pose"] = {k: round(float(v), 2) for k, v in P.items()}; cfg["view"] = {k: round(float(v), 4) for k, v in view.items()}
    json.dump(cfg, open(os.path.join(HERE, "hand-pose.json"), "w"), indent=1)
    print("wrote tools/hand-pose.json; rebuild with pose_hand.py and copy 'view' into hero-scene.js VIEW")


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "eval"
    if mode == "fit": fit(sys.argv[2])
    else:
        V, joints = load_glb(sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "..", "assets", "models", "hand-v5.glb"))
        rows, _ = errors(V, joints, ph.read_pose()[1], target_keypoints()); table(rows)
