"""Sculpts the heads of the aliens from distance fields, thins them in Blender, and bakes every fold, scale and feather into pictures.

One half is worked out and mirrored. characters.py puts the result on a body.
"""
import numpy as np
import mh

N = 2048

X = lambda p: np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
A = lambda *v: np.array(v, float)
STEP = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))


def noise3(p, seed=0):
    """Smooth noise in space, so patterns run across the seams of the texture."""
    i = np.floor(p).astype(np.int64)
    f = p - i
    u = f * f * (3 - 2 * f)
    def h(o):
        q = i + o
        n = (q[..., 0] * 374761393 + q[..., 1] * 668265263 + q[..., 2] * 1440662683 + seed * 974711) & 0xFFFFFFFF
        n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0
    r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                r = r + h(np.array([a, b, c])) * (u[..., 0] if a else 1 - u[..., 0]) * (u[..., 1] if b else 1 - u[..., 1]) * (u[..., 2] if c else 1 - u[..., 2])
    return r


def cells(p, seed=0):
    """Distance to the nearest and second nearest scale, and which scale it is."""
    i = np.floor(p).astype(np.int64)
    d1, d2, who = np.full(p.shape[:-1], 9.0), np.full(p.shape[:-1], 9.0), np.zeros(p.shape[:-1])
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                q = i + np.array([a, b, c])
                n = (q[..., 0] * 73856093 ^ q[..., 1] * 19349663 ^ q[..., 2] * 83492791 ^ seed * 7919) & 0xFFFFFFFF
                r = [(((n * k) & 0xFFFFFFFF) >> 8 & 0xFFFF) / 65535.0 for k in (2654435761, 1597334677, 3812015801)]
                d = np.linalg.norm(q + np.stack(r, -1) * 0.8 + 0.1 - p, axis=-1)
                near = d < d1
                d2 = np.where(near, d1, np.minimum(d2, d))
                who = np.where(near, r[0], who)
                d1 = np.where(near, d, d1)
    return d1, d2, who


def smooth_normals(v, f):
    n = np.zeros_like(v)
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def egg(p, c, r, R=None):
    q = p - c
    if R is not None:
        q = q @ R
    q = q / r
    k = np.linalg.norm(q, axis=-1)
    return k * (k - 1) / np.maximum(np.linalg.norm(q / r, axis=-1), 1e-6)


def rod(p, a, b, ra, rb, flat=1.0):
    """A rod that tapers, and may be flatter from side to side."""
    d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    q = (p - a - t[..., None] * d) * [1 / flat, 1, 1]
    return (np.linalg.norm(q, axis=-1) - (ra + (rb - ra) * t)) * min(1, flat)


def add(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def cut(a, b, k):
    return -add(-a, b, k)


def chain(p, pts, flat=1.0, k=0.06):
    d = None
    for a, b in zip(pts[:-1], pts[1:]):
        q = rod(p, A(*a[:3]), A(*b[:3]), a[3], b[3], flat)
        d = q if d is None else add(d, q, k)
    return d


def half(f, lo, hi, res, want):
    """The right half as a mesh whose middle edge lies exactly on the mirror, and its picture places from Blender."""
    import bpy
    from cars import net
    lo = np.array([-res * 1.5, *lo[1:]]); n = np.ceil((np.array(hi) - lo) / res).astype(int) + 1
    hi = lo + (n - 1) * res
    ax = [np.linspace(lo[k], hi[k], n[k]) for k in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing="ij"), -1)
    D = np.concatenate([f(P[i:i + 10]) for i in range(0, len(P), 10)])
    v, _, F = net(f, lo, hi, n, D)
    v[:, 0] = np.maximum(v[:, 0], 0)
    F = F[(v[F][:, :, 0] > 1e-6).any(1)]
    i = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    u, inv = np.unique(i, return_inverse=True)
    v, i = v[u], inv.reshape(-1, 3)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m = bpy.data.meshes.new("h"); m.from_pydata(v.tolist(), [], i.tolist()); m.update()
    o = bpy.data.objects.new("h", m); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    d = o.modifiers.new("d", "DECIMATE"); d.ratio = min(1, want / 2 / len(i)); d.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier="d")
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0.012, area_weight=0.6, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    m = o.data; m.calc_loop_triangles()
    v = np.empty(len(m.vertices) * 3); m.vertices.foreach_get("co", v); v = v.reshape(-1, 3)
    t = np.empty(len(m.loop_triangles) * 3, int); m.loop_triangles.foreach_get("vertices", t); t = t.reshape(-1, 3)
    l = np.empty(len(m.loop_triangles) * 3, int); m.loop_triangles.foreach_get("loops", l)
    uv = np.empty(len(m.loops) * 2); m.uv_layers.active.data.foreach_get("uv", uv); uv = uv.reshape(-1, 2)[l]
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
    q, c = np.unique(e, axis=0, return_counts=True)
    rim = np.unique(q[c == 1]); rim = rim[v[rim, 0] < 0.05]
    v[rim, 0] = 0
    return v, t, uv


def grad(f, P, e=0.006):
    g = np.stack([f(P + e * np.eye(3)[k]) - f(P - e * np.eye(3)[k]) for k in range(3)], -1)
    return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)


def fill(a, hit, n=12):
    """Colour runs out a little over the edge of every piece, so no seam shows."""
    a, h = a.copy(), hit.copy()
    for _ in range(n):
        s, c = np.zeros_like(a), np.zeros(h.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            q = np.roll(h, (dy, dx), (0, 1)); s += np.roll(a, (dy, dx), (0, 1)) * q[..., None]; c += q
        m = ~h & (c > 0)
        a[m] = s[m] / c[m][:, None]; h |= m
    a[~h] = np.median(a[hit], 0)
    return a


def sculpt(b, where, box, f, tone, lo, hi, weigh, res=0.03, want=9000, bend=0.012, deep=1.0):
    """Adds a head to a being. tone gives colour, fine height (in tenths of a metre) and roughness for points of the skin."""
    v, t, uv = half(f, lo, hi, res, want)
    n0 = len(v)
    mid = v[:, 0] < 1e-9
    twin = np.where(mid, np.arange(n0), n0 + np.arange(n0))
    V = np.concatenate([v, v * [-1, 1, 1]])
    T = np.concatenate([t, twin[t][:, ::-1]])
    nor = smooth_normals(V, T)
    x, y, w, h = box
    U = np.stack([uv[..., 0], 1 - uv[..., 1]], -1) * (1 - 8 / w) + 4 / w
    U, ut = np.unique(np.round(U.reshape(-1, 2) * 8192) / 8192, axis=0, return_inverse=True); ut = ut.reshape(-1, 3)
    # what every point of the picture shows
    p, q = V[t], U[ut]
    e1, e2, d1, d2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0], q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    det = np.where(np.abs(det) < 1e-12, 1e-12, det)
    Tu, Tv = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det[:, None], (e2 * d1[:, :1] - e1 * d2[:, :1]) / det[:, None]
    val = np.concatenate([p, nor[t], np.repeat(Tu[:, None], 3, 1), np.repeat(Tv[:, None], 3, 1)], -1)
    R, hit = mh.raster(U, ut, val, (w, h))
    k = R[hit]
    P, n, tu, tv = k[:, :3], k[:, 3:6], k[:, 6:9], k[:, 9:]
    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    for _ in range(2):                  # from the thinned mesh onto the true shape
        P = P - n * np.clip(f(P), -0.06, 0.06)[:, None]
    g = grad(f, P)
    shade = np.ones(len(P))
    for d, s in ((0.05, 0.35), (0.14, 0.4), (0.34, 0.35)):
        shade -= s * np.clip(1 - f(P + g * d) / d, 0, 1)
    shade = np.clip(shade, 0, 1)
    col, fine, rough = tone(P, g, shade)
    H_ = np.zeros((h, w)); H_[hit] = fine
    H_ = fill(H_[..., None], hit, 3)[..., 0]
    px = 1 / np.maximum(np.linalg.norm(tu, axis=1), 1e-6) * w, 1 / np.maximum(np.linalg.norm(tv, axis=1), 1e-6) * h   # points of the picture per unit
    dx, dy = ((np.roll(H_, -1, 1) - np.roll(H_, 1, 1)) / 2)[hit] * px[0], ((np.roll(H_, -1, 0) - np.roll(H_, 1, 0)) / 2)[hit] * px[1]
    flat = lambda a: (lambda q: q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9))(a - (a * n).sum(1, keepdims=True) * n)
    a, c = flat(tu), flat(tv)
    m = np.stack([(g * a).sum(1) * deep - np.clip(dx, -1.2, 1.2), -(g * c).sum(1) * deep + np.clip(dy, -1.2, 1.2), np.maximum((g * n).sum(1), 0.25)], 1)
    m /= np.linalg.norm(m, axis=1, keepdims=True)
    s = np.s_[y:y + h, x:x + w]
    def lay(vals, d):
        o = np.zeros((h, w, d)); o[hit] = vals
        return fill(o, hit)
    b.s.map[s] = np.dstack([np.clip(lay(col * (0.3 + 0.7 * shade)[:, None], 3), 0, 1), np.ones((h, w))])
    b.s.nor[s] = lay(m, 3)
    b.s.orm[s] = np.dstack([np.ones((h, w)), np.clip(lay(rough[:, None], 1)[..., 0], 0.04, 1), np.zeros((h, w))])
    # nobody is the same on both sides
    V = V + np.stack([noise3(V * 0.9, 31) - 0.5, noise3(V * 0.9, 32) - 0.5, noise3(V * 0.9, 33) - 0.5], -1) * bend * 2
    W = weigh(V)
    used = np.unique(T); at = np.zeros(len(V), int); at[used] = np.arange(len(used))
    b.mesh(V[used], W[used], at[T], (U * [w, h] + [x, y]) / N, np.concatenate([ut, ut[:, ::-1]]))
    return f


def onto(f, a, d, far=3.0):
    """The point of the skin that a line from inside first leaves."""
    a, d = np.asarray(a, float), np.asarray(d, float) / np.linalg.norm(d)
    t = np.linspace(0, far, 400); s = f(a + d * t[:, None])
    i = int(np.argmax(s > 0))
    return a + d * t[i]
