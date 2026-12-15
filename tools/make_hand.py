"""Build the hero hand mesh (GLB) from the capsule hand in tools/holo.c.

Signed distance field: capsules joined with smooth-min (same numbers as holo.c),
meshed with marching cubes, Taubin-smoothed, written as a binary glTF with
  - hand_surface : the shaded surface (position + normal, uint32 indices)
  - hand_wire    : a coarser re-mesh used only for the faint triangle wireframe
  - joint_*      : empty nodes at the knuckles / finger joints (glowing nodes)
  - index_tip    : empty node at the index fingertip (cube contact point)
Units: metres, hand-local frame (x across, thumb +x; y toward the fingers; z back of hand).
Author: made for this site (no third-party model).
"""
import json, struct, sys
import numpy as np
from skimage import measure
import scipy.sparse as sp

D2R = np.pi / 180


def rot_z(v, a):
    c, s = np.cos(a), np.sin(a)
    return np.array([c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]])


def axis_angle(k, a, v):
    k = k / np.linalg.norm(k)
    return v * np.cos(a) + np.cross(k, v) * np.sin(a) + k * np.dot(k, v) * (1 - np.cos(a))


caps = []   # (a, b, ra, rb, group)
joints = []  # (name, position)


def cap(a, b, ra, rb, g):
    caps.append((np.array(a, float), np.array(b, float), ra, rb, g))


def finger(name, base, splay, flex, L, r0, r1):
    d = rot_z(np.array([0, 1, 0.0]), splay * D2R)
    axis = np.cross(d, [0, 0, 1.0]); axis /= np.linalg.norm(axis)
    p = np.array(base, float); r = r0; acc = 0; total = sum(L)
    joints.append((f"joint_{name}_0", p.copy()))
    for i in range(3):
        d = axis_angle(axis, -flex[i] * D2R, d)
        q = p + d * L[i]; acc += L[i]
        rn = r0 + (r1 - r0) * acc / total
        cap(p, q, r, rn, 1)
        p = q; r = rn
        joints.append((f"joint_{name}_{i + 1}", p.copy()))
    return p


K = [(0.028, 0.084, 0), (0.007, 0.089, 0.001), (-0.014, 0.085, 0), (-0.032, 0.075, -0.002)]
W = [(0.016, 0.004, 0), (0.005, 0, 0.002), (-0.008, 0, 0.002), (-0.018, 0.006, 0)]
pr = [0.0125, 0.0125, 0.012, 0.0115]
for i in range(4):
    cap(W[i], K[i], pr[i] * 1.05, pr[i], 0)
cap((0, -0.11, -0.002), (0, 0.005, 0), 0.025, 0.021, 0)  # forearm (fades out in the shader)
tip = finger("index", K[0], -10, [8, 6, 4], [0.044, 0.026, 0.021], 0.0098, 0.0074)
finger("middle", K[1], -2, [28, 34, 22], [0.048, 0.029, 0.022], 0.0102, 0.0076)
finger("ring", K[2], 6, [40, 46, 28], [0.045, 0.027, 0.021], 0.0097, 0.0072)
finger("pinky", K[3], 14, [46, 50, 30], [0.034, 0.020, 0.018], 0.0086, 0.0064)
t0, t1 = np.array([0.020, 0.012, -0.004]), np.array([0.047, 0.040, -0.014])
cap(t0, t1, 0.0145, 0.0118, 0)
t2 = t1 + 0.033 * np.array([0.55, 0.80, -0.12]) / np.linalg.norm([0.55, 0.80, -0.12])
cap(t1, t2, 0.0115, 0.0100, 1)
t3 = t2 + 0.027 * np.array([0.35, 0.92, -0.18]) / np.linalg.norm([0.35, 0.92, -0.18])
cap(t2, t3, 0.0100, 0.0086, 1)
joints += [("joint_thumb_1", t1), ("joint_thumb_2", t2), ("joint_thumb_3", t3), ("joint_wrist", np.array([0, 0.004, 0.0]))]


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def sdf(P):
    dp = np.full(P.shape[0], 1e9); df = np.full(P.shape[0], 1e9)
    for a, b, ra, rb, g in caps:
        pa = P - a; ba = b - a
        h = np.clip(pa @ ba / ba.dot(ba), 0, 1)
        d = np.linalg.norm(pa - h[:, None] * ba, axis=1) - (ra + (rb - ra) * h)
        if g == 0: dp = smin(dp, d, 0.014)
        else: df = smin(df, d, 0.0035)
    return smin(dp, df, 0.007)


def mesh(step, smooth_iters):
    lo = np.array([-0.06, -0.112, -0.06]); hi = np.array([0.115, 0.215, 0.045])
    xs = [np.arange(lo[i], hi[i] + step, step) for i in range(3)]
    G = np.stack(np.meshgrid(*xs, indexing="ij"), -1).reshape(-1, 3)
    vals = np.concatenate([sdf(G[i:i + 400000]) for i in range(0, len(G), 400000)])
    vol = vals.reshape(len(xs[0]), len(xs[1]), len(xs[2]))
    v, f, _, _ = measure.marching_cubes(vol, 0.0, spacing=(step, step, step))
    v += lo
    f = f[:, ::-1].copy()  # outward winding for three.js
    # Taubin smoothing (keeps volume)
    n = len(v)
    i = np.concatenate([f[:, 0], f[:, 1], f[:, 2], f[:, 1], f[:, 2], f[:, 0]])
    j = np.concatenate([f[:, 1], f[:, 2], f[:, 0], f[:, 0], f[:, 1], f[:, 2]])
    A = sp.coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr()
    A.data[:] = 1
    deg = np.asarray(A.sum(1)).ravel(); deg[deg == 0] = 1
    Lm = sp.diags(1 / deg) @ A
    for _ in range(smooth_iters):
        v = v + 0.5 * (Lm @ v - v)
        v = v - 0.53 * (Lm @ v - v)
    # cut the forearm well below the wrist (the shader fades it anyway)
    keep_v = v[:, 1] > -0.105
    keep_f = keep_v[f].all(1)
    f = f[keep_f]
    used = np.unique(f); remap = -np.ones(n, int); remap[used] = np.arange(len(used))
    v = v[used]; f = remap[f]
    # normals
    nrm = np.zeros_like(v)
    tri = v[f]; fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    for k in range(3): np.add.at(nrm, f[:, k], fn)
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12
    return v.astype(np.float32), nrm.astype(np.float32), f.astype(np.uint32)


def write_glb(path, surface, wire, nodes_extra):
    bin_ = bytearray(); views = []; accessors = []

    def add(arr, target, comp, typ, minmax=False):
        nonlocal bin_
        while len(bin_) % 4: bin_ += b"\0"
        off = len(bin_); data = arr.tobytes(); bin_ += data
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(data), "target": target})
        acc = {"bufferView": len(views) - 1, "componentType": comp, "count": int(arr.shape[0] if arr.ndim > 1 else arr.size), "type": typ}
        if minmax: acc["min"] = arr.min(0).tolist(); acc["max"] = arr.max(0).tolist()
        accessors.append(acc); return len(accessors) - 1

    meshes = []
    for name, (v, n, f) in (("hand_surface", surface), ("hand_wire", wire)):
        attrs = {"POSITION": add(v, 34962, 5126, "VEC3", True)}
        if n is not None and name == "hand_surface":
            q = np.zeros((len(n), 4), np.int8); q[:, :3] = np.round(n * 127).astype(np.int8)
            # int8 normals (KHR_mesh_quantization); stride 4 keeps them aligned
            nonlocal_bin_view = add(q, 34962, 5120, "VEC4")
            views[-1]["byteStride"] = 4
            accessors[-1]["type"] = "VEC3"; accessors[-1]["normalized"] = True
            attrs["NORMAL"] = nonlocal_bin_view
        idx = add(f.reshape(-1).astype(np.uint16), 34963, 5123, "SCALAR")
        meshes.append({"name": name, "primitives": [{"attributes": attrs, "indices": idx, "mode": 4}]})
    nodes = [{"name": "hand", "children": []}]
    for mi, m in enumerate(meshes):
        nodes.append({"name": m["name"], "mesh": mi}); nodes[0]["children"].append(len(nodes) - 1)
    for name, p in nodes_extra:
        nodes.append({"name": name, "translation": [float(x) for x in p]}); nodes[0]["children"].append(len(nodes) - 1)
    gltf = {
        "asset": {"version": "2.0", "generator": "make_hand.py (Eunha Choi portfolio)", "copyright": "Made for eun346.github.io/eunha_choi"},
        "scene": 0, "scenes": [{"nodes": [0]}], "nodes": nodes, "meshes": meshes,
        "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
        "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(bin_)}],
    }
    js = json.dumps(gltf, separators=(",", ":")).encode()
    while len(js) % 4: js += b" "
    while len(bin_) % 4: bin_ += b"\0"
    total = 12 + 8 + len(js) + 8 + len(bin_)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, total))
        fh.write(struct.pack("<II", len(js), 0x4E4F534A)); fh.write(js)
        fh.write(struct.pack("<II", len(bin_), 0x004E4942)); fh.write(bytes(bin_))


if __name__ == "__main__":
    out = sys.argv[1]
    surf = mesh(0.0023, 12)
    wire = mesh(0.0058, 6)
    print("surface verts/tris", len(surf[0]), len(surf[2]), " wire verts/tris", len(wire[0]), len(wire[2]))
    write_glb(out, surf, wire, joints + [("index_tip", tip)])
    import os; print(out, os.path.getsize(out) // 1024, "KB")
