"""Pose + bake + subdivide the WebXR Input Profiles generic hand for the hero.

Source: @webxr-input-profiles/assets 1.0.20, dist/profiles/generic-hand/left.glb
License: MIT, Copyright (c) 2019 Amazon (see assets/models/LICENSE-generic-hand.md).

The pose (joint angles + hand orientation) is read from tools/hand-pose.json, which
tools/fit_hand.py fits to the reference image with 2D keypoints. Steps: pose the 25-joint rig,
skin on the CPU, orient (wrist at the origin), Loop-subdivide, write a GLB with the baked mesh
plus one empty node per joint ("joint_<name>") and the index tip ("index_tip").

Usage: python tools/pose_hand.py assets/models/generic-hand-left.glb assets/models/hand-v5.glb [levels=1]
(needs numpy; tools/glbio.py must sit next to it)
"""
import json, os, struct, sys
import numpy as np
from glbio import load, trs

HERE = os.path.dirname(os.path.abspath(__file__))
D = np.pi / 180
DORSAL = np.array([-1.0, 0, 0])  # back of the hand on the left model: -x; fingers point -y at rest
FINGERS = ("index", "middle", "ring", "pinky")


def load_rig(src):
    js, acc = load(src)
    nodes = js["nodes"]
    prim = js["meshes"][0]["primitives"][0]
    skin = js["skins"][0]
    rig = dict(
        nodes=nodes, name={n["name"]: i for i, n in enumerate(nodes)}, rest={i: trs(n) for i, n in enumerate(nodes)},
        V=acc(prim["attributes"]["POSITION"]).astype(float), J=acc(prim["attributes"]["JOINTS_0"]).astype(int),
        W=acc(prim["attributes"]["WEIGHTS_0"]).astype(float), F=acc(prim["indices"]).reshape(-1, 3).astype(np.int64),
        IB=acc(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1), joints=skin["joints"])
    return rig


def rot(axis, ang):
    k = axis / np.linalg.norm(axis); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    R = np.eye(4); R[:3, :3] = np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K
    return R


def T(p):
    M = np.eye(4); M[:3, 3] = p; return M


def pose_joints(rig, P):
    """P: joint angles in degrees. Flex rotates about the axis that bends the tip toward the palm.
    <finger>_meta / _mcp / _pip / _dip: flex at the metacarpal, MCP, PIP and DIP joints.
    <finger>_splay: rotation about the back-of-hand normal at the metacarpal (negative spreads away from the index).
    thumb_cmc / _mcp / _ip: flex; thumb_splay, thumb_twist: swing and roll at the CMC."""
    name, rest = rig["name"], rig["rest"]
    posed = {i: rest[i].copy() for i in rest}

    def chain(names, flex, splay=0.0, twist=0.0):
        ids = [name[n] for n in names]
        fdir = rest[ids[-1]][:3, 3] - rest[ids[1]][:3, 3]; fdir /= np.linalg.norm(fdir)
        axis = np.cross(fdir, DORSAL)
        if (rot(axis, 0.3)[:3, :3] @ fdir).dot(DORSAL) > 0: axis = -axis
        C = np.eye(4)
        for k, ang in enumerate(flex):
            j = ids[k]; pivot = (C @ np.append(rest[j][:3, 3], 1))[:3]
            R = rot(C[:3, :3] @ axis, ang * D)
            if k == 0 and splay: R = rot(C[:3, :3] @ DORSAL, splay * D) @ R
            if k == 0 and twist: R = rot(C[:3, :3] @ fdir, twist * D) @ R
            C = T(pivot) @ R @ T(-pivot) @ C
            for jj in ids[k:]: posed[jj] = C @ rest[jj]

    for n in FINGERS:
        chain([f"{n}-finger-metacarpal", f"{n}-finger-phalanx-proximal", f"{n}-finger-phalanx-intermediate", f"{n}-finger-phalanx-distal", f"{n}-finger-tip"],
              [P.get(n + "_meta", 0), P[n + "_mcp"], P[n + "_pip"], P[n + "_dip"]], splay=P[n + "_splay"] * DORSAL[0])
    chain(["thumb-metacarpal", "thumb-phalanx-proximal", "thumb-phalanx-distal", "thumb-tip"], [P["thumb_cmc"], P["thumb_mcp"], P["thumb_ip"]],
          splay=P["thumb_splay"] * DORSAL[0], twist=P["thumb_twist"])
    return posed


def orientation(P):
    """Finger direction f (azimuth from +x toward +y = screen up, elevation toward +z = camera),
    back-of-hand direction d rolled about f. Returns the local->world rotation and d."""
    az, el, roll = P["f_az"] * D, P["f_el"] * D, P["roll"] * D
    f = np.array([np.cos(el) * np.cos(az), np.cos(el) * np.sin(az), np.sin(el)])
    d = np.array([0.10, 0.42, 1.0]); d -= f * d.dot(f); d /= np.linalg.norm(d)
    d = d * np.cos(roll) + np.cross(f, d) * np.sin(roll); s = np.cross(f, d)
    Rl = np.stack([np.array([0, -1.0, 0]), DORSAL, np.cross(np.array([0, -1.0, 0]), DORSAL)])
    return np.stack([f, d, s]).T @ Rl, d


def build(rig, P, skin_mesh=True):
    posed = pose_joints(rig, P)
    names = [rig["nodes"][j]["name"] for j in rig["joints"]]
    jp = {nm: posed[j][:3, 3].copy() for nm, j in zip(names, rig["joints"])}
    R, d = orientation(P); o = jp["wrist"].copy()
    out = {"joints": {k: R @ (v - o) for k, v in jp.items()}, "dorsal": d, "R": R, "origin": o, "posed": posed}
    if skin_mesh:
        M = np.stack([posed[j] @ rig["IB"][k] for k, j in enumerate(rig["joints"])])
        Vh = np.c_[rig["V"], np.ones(len(rig["V"]))]; V = np.zeros((len(Vh), 3))
        for c in range(4): V += rig["W"][:, c:c + 1] * np.einsum("nij,nj->ni", M[rig["J"][:, c]], Vh)[:, :3]
        out["V"] = (V - o) @ R.T
    return out


def loop_subdivide(V, F):
    nV = len(V)
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), axis=1)
    edges, inv, counts = np.unique(e, axis=0, return_inverse=True, return_counts=True)
    inv = inv.ravel(); nE = len(edges)
    fe = inv.reshape(3, -1).T
    opp = np.concatenate([F[:, 2], F[:, 0], F[:, 1]])
    opp_sum = np.zeros((nE, 3)); np.add.at(opp_sum, inv, V[opp])
    boundary = counts == 1
    a, b = edges[:, 0], edges[:, 1]
    EV = np.where(boundary[:, None], 0.5 * (V[a] + V[b]), 3 / 8 * (V[a] + V[b]) + 1 / 8 * opp_sum)
    nb_sum = np.zeros((nV, 3)); val = np.zeros(nV)
    np.add.at(nb_sum, a, V[b]); np.add.at(nb_sum, b, V[a]); np.add.at(val, a, 1); np.add.at(val, b, 1)
    beta = np.where(val == 3, 3 / 16, 3 / (8 * np.maximum(val, 1)))
    NV = (1 - val * beta)[:, None] * V + beta[:, None] * nb_sum
    bv = np.zeros(nV, bool); bv[edges[boundary].ravel()] = True
    bsum = np.zeros((nV, 3)); np.add.at(bsum, edges[boundary][:, 0], V[edges[boundary][:, 1]]); np.add.at(bsum, edges[boundary][:, 1], V[edges[boundary][:, 0]])
    NV[bv] = 0.75 * V[bv] + 0.125 * bsum[bv]
    m01, m12, m20 = fe[:, 0] + nV, fe[:, 1] + nV, fe[:, 2] + nV
    v0, v1, v2 = F[:, 0], F[:, 1], F[:, 2]
    NF = np.vstack([np.c_[v0, m01, m20], np.c_[v1, m12, m01], np.c_[v2, m20, m12], np.c_[m01, m12, m20]])
    return np.vstack([NV, EV]), NF


def read_pose(path=os.path.join(HERE, "hand-pose.json")):
    cfg = json.load(open(path)); return cfg["pose"], cfg["view"]


def write_glb(out_path, V, F, joints, view=None):
    N = np.zeros_like(V); tri = V[F]; fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    for k in range(3): np.add.at(N, F[:, k], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    bin_ = bytearray(); views = []; accessors = []

    def add(arr, target, comp, typ, extra=None, minmax=False, stride=None):
        nonlocal bin_
        while len(bin_) % 4: bin_ += b"\0"
        off = len(bin_); data = arr.tobytes(); bin_ += data
        v = {"buffer": 0, "byteOffset": off, "byteLength": len(data), "target": target}
        if stride: v["byteStride"] = stride
        views.append(v)
        a = {"bufferView": len(views) - 1, "componentType": comp, "count": int(len(arr)), "type": typ}
        if minmax: a["min"] = arr.min(0).tolist(); a["max"] = arr.max(0).tolist()
        if extra: a.update(extra)
        accessors.append(a); return len(accessors) - 1

    pos = add(V.astype(np.float32), 34962, 5126, "VEC3", minmax=True)
    q = np.zeros((len(N), 4), np.int8); q[:, :3] = np.round(N * 127)
    nrm = add(q, 34962, 5120, "VEC3", {"normalized": True}, stride=4)
    idx_dtype, comp = (np.uint16, 5123) if len(V) < 65535 else (np.uint32, 5125)
    idx = add(F.reshape(-1).astype(idx_dtype), 34963, comp, "SCALAR")
    gl = {
        "asset": {"version": "2.0", "generator": "pose_hand.py", "copyright": "Hand mesh: WebXR Input Profiles generic-hand (MIT, (c) 2019 Amazon); posed and subdivided for eun346.github.io/eunha_choi"},
        "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [dict({"name": "hand", "children": [1]}, **({"extras": {"view": view}} if view else {})), {"name": "hand_mesh", "mesh": 0}],
        "meshes": [{"name": "hand_mesh", "primitives": [{"attributes": {"POSITION": pos, "NORMAL": nrm}, "indices": idx}]}],
        "accessors": accessors, "bufferViews": views,
    }
    for k, p in joints.items():
        for nm in (["joint_" + k] + (["index_tip"] if k == "index-finger-tip" else [])):
            gl["nodes"].append({"name": nm, "translation": [float(x) for x in p]}); gl["nodes"][0]["children"].append(len(gl["nodes"]) - 1)
    while len(bin_) % 4: bin_ += b"\0"
    gl["buffers"] = [{"byteLength": len(bin_)}]
    j = json.dumps(gl, separators=(",", ":")).encode()
    while len(j) % 4: j += b" "
    with open(out_path, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(bin_)))
        fh.write(struct.pack("<II", len(j), 0x4E4F534A)); fh.write(j)
        fh.write(struct.pack("<II", len(bin_), 0x004E4942)); fh.write(bytes(bin_))


if __name__ == "__main__":
    # python tools/pose_hand.py SRC OUT [levels=1] [pose.json] [candidate key]
    SRC, OUT = sys.argv[1], sys.argv[2]
    levels = int(sys.argv[3]) if len(sys.argv) > 3 else 1
    cfg_path = sys.argv[4] if len(sys.argv) > 4 else os.path.join(HERE, "hand-pose.json")
    cfg = json.load(open(cfg_path))
    if len(sys.argv) > 5: cfg = cfg[sys.argv[5]]
    P, view = cfg["pose"], cfg["view"]
    rig = load_rig(SRC)
    h = build(rig, P)
    V, F = h["V"], rig["F"]
    for _ in range(levels): V, F = loop_subdivide(V, F)
    print("verts", len(V), "tris", len(F))
    write_glb(OUT, V, F, h["joints"], view if len(sys.argv) > 5 else None)
    print(OUT, os.path.getsize(OUT) // 1024, "KB")
    print("view:", json.dumps(view))
