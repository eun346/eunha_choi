"""Build assets/models/hand-v7.glb from FUZE Technologies' hand pack (left "point1", smooth, plain GLB).

  python tools/make_hand_v7.py PATH/TO/glb/plain/l_smooth_point1.glb assets/models/hand-v7.glb

Static mesh, no rig: UV seams are welded (so the surface is closed), then Loop-subdivided twice
(1,072 -> 17,152 triangles). Model space is kept (metres; +Y fingers, -Y wrist, +Z palm, -Z back of
the hand, -X thumb side); assets/hero-scene.js places it (HAND). Extra nodes: index_tip (vertex furthest
along +Y), wrist (cross-section centre at y = 0) and dot_* landmark points picked on the back of the hand
(4 knuckles, index PIP/DIP, thumb MCP/IP). The FUZE source pack itself is not part of this repo.
Credit: 3D hand model by FUZE Technologies Ltd (modified). Needs numpy and tools/glbio.py.
"""
import json, os, struct, sys
import numpy as np
from glbio import load


def loop_subdivide(V, F):
    """One Loop subdivision step of a closed or open triangle mesh (V: n x 3, F: m x 3)."""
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

# landmark targets (model x, y); the vertex furthest toward the back of the hand (-Z) near each is used
DOTS = {"knuckle_index": (-0.030, 0.117), "knuckle_middle": (-0.004, 0.120), "knuckle_ring": (0.020, 0.114),
        "knuckle_pinky": (0.040, 0.103), "index_pip": (-0.030, 0.152), "index_dip": (-0.030, 0.177),
        "thumb_mcp": (-0.058, 0.072), "thumb_ip": (-0.072, 0.100)}


def main(src, out):
    js, acc = load(src); p = js["meshes"][0]["primitives"][0]
    V = acc(p["attributes"]["POSITION"]).astype(float); F = acc(p["indices"]).reshape(-1, 3).astype(np.int64)
    uk, inv = np.unique(np.round(V / 1e-6).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel()
    Vw = np.zeros((len(uk), 3)); np.add.at(Vw, inv, V); Vw /= np.bincount(inv)[:, None]
    Fw = inv[F]; Fw = Fw[(Fw[:, 0] != Fw[:, 1]) & (Fw[:, 1] != Fw[:, 2]) & (Fw[:, 0] != Fw[:, 2])]
    V, F = loop_subdivide(*loop_subdivide(Vw, Fw))
    print("verts", len(V), "tris", len(F))
    def pick(xc, yc, dx=0.006, dy=0.008):
        idx = np.where((abs(V[:, 0] - xc) < dx) & (abs(V[:, 1] - yc) < dy))[0]; return V[idx[np.argmin(V[idx, 2])]]
    marks = {"dot_" + k: pick(*v) for k, v in DOTS.items()}
    marks["index_tip"] = V[np.argmax(V[:, 1])]
    w = V[abs(V[:, 1]) < 0.004].mean(0); w[1] = 0.0; marks["wrist"] = w
    N = np.zeros_like(V); tri = V[F]; fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    for k in range(3): np.add.at(N, F[:, k], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    bin_ = bytearray(); views = []; accs = []
    def add(arr, target, comp, typ, extra=None, minmax=False, stride=None):
        nonlocal bin_
        while len(bin_) % 4: bin_ += b"\0"
        off = len(bin_); d = arr.tobytes(); bin_ += d
        v = {"buffer": 0, "byteOffset": off, "byteLength": len(d), "target": target}
        if stride: v["byteStride"] = stride
        views.append(v); a = {"bufferView": len(views) - 1, "componentType": comp, "count": int(len(arr)), "type": typ}
        if minmax: a["min"] = arr.min(0).tolist(); a["max"] = arr.max(0).tolist()
        if extra: a.update(extra)
        accs.append(a); return len(accs) - 1
    pos = add(V.astype(np.float32), 34962, 5126, "VEC3", minmax=True)
    q = np.zeros((len(N), 4), np.int8); q[:, :3] = np.round(N * 127)
    nrm = add(q, 34962, 5120, "VEC3", {"normalized": True}, stride=4)
    idx = add(F.reshape(-1).astype(np.uint16), 34963, 5123, "SCALAR")
    nodes = [{"name": "hand", "children": [1]}, {"name": "hand_mesh", "mesh": 0}]
    for k, v in marks.items():
        nodes.append({"name": k, "translation": [round(float(x), 5) for x in v]}); nodes[0]["children"].append(len(nodes) - 1)
    gl = {"asset": {"version": "2.0", "generator": "tools/make_hand_v7.py", "copyright": "3D hand model by FUZE Technologies Ltd (modified: left point1, seams welded, Loop-subdivided x2)"},
          "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
          "scene": 0, "scenes": [{"nodes": [0]}], "nodes": nodes,
          "meshes": [{"name": "hand_mesh", "primitives": [{"attributes": {"POSITION": pos, "NORMAL": nrm}, "indices": idx}]}],
          "accessors": accs, "bufferViews": views}
    while len(bin_) % 4: bin_ += b"\0"
    gl["buffers"] = [{"byteLength": len(bin_)}]
    j = json.dumps(gl, separators=(",", ":")).encode()
    while len(j) % 4: j += b" "
    with open(out, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(bin_)))
        fh.write(struct.pack("<II", len(j), 0x4E4F534A)); fh.write(j)
        fh.write(struct.pack("<II", len(bin_), 0x004E4942)); fh.write(bytes(bin_))
    print(out, os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
