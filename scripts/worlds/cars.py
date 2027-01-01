"""Sculpts the cars and ships of Every World from smooth distance fields and paints their details flat, as small GLB files.

  python3 scripts/worlds/cars.py public/games/worlds [name ...]
"""
import json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from shapes import ball, tube
from mh import bumps, raster, webp

OUT = sys.argv[1] if len(sys.argv) > 1 else "."


def smax(a, b, k):
    h = np.clip(0.5 - 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h + k * h * (1 - h)


def smin(a, b, k):
    return -smax(-a, -b, k)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def curve(pts):
    """A soft line through points: no overshoot, no corners."""
    x, y = np.array(pts, float).T
    d = np.diff(y) / np.diff(x)
    m = np.concatenate([[d[0]], np.where(d[:-1] * d[1:] > 0, 2 * d[:-1] * d[1:] / np.where(d[:-1] + d[1:] == 0, 1, d[:-1] + d[1:]), 0), [d[-1]]])
    def f(q):
        q = np.clip(q, x[0], x[-1])
        i = np.clip(np.searchsorted(x, q, "right") - 1, 0, len(x) - 2)
        h = x[i + 1] - x[i]
        t = (q - x[i]) / h
        return (2 * t ** 3 - 3 * t ** 2 + 1) * y[i] + (t ** 3 - 2 * t ** 2 + t) * h * m[i] + (-2 * t ** 3 + 3 * t ** 2) * y[i + 1] + (t ** 3 - t ** 2) * h * m[i + 1]
    return f


def net(f, lo, hi, n, D=None):
    """Turns a distance field into an even mesh (surface nets), then slides every point onto the true surface."""
    ax = [np.linspace(lo[k], hi[k], n[k]) for k in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing="ij"), -1)
    D = f(P) if D is None else D
    s = D < 0
    c = [s[a:s.shape[0] - 1 + a, b:s.shape[1] - 1 + b, d:s.shape[2] - 1 + d] for a in (0, 1) for b in (0, 1) for d in (0, 1)]
    k = sum(x.astype(int) for x in c)
    on = (k > 0) & (k < 8)
    idx = np.full(on.shape, -1)
    idx[on] = np.arange(on.sum())
    acc, cnt = np.zeros((*on.shape, 3)), np.zeros(on.shape)
    for axis in range(3):
        for u in (0, 1):
            for v in (0, 1):
                o = [0, 0, 0]
                q = [i for i in range(3) if i != axis]
                o[q[0]], o[q[1]] = u, v
                a = tuple(slice(o[i], on.shape[i] + o[i]) for i in range(3))
                o2 = list(o); o2[axis] = 1
                b = tuple(slice(o2[i], on.shape[i] + o2[i]) for i in range(3))
                da, db = D[a], D[b]
                x = (da < 0) != (db < 0)
                t = np.where(x, da / np.where(da == db, 1, da - db), 0)[..., None]
                acc += np.where(x[..., None], P[a] * (1 - t) + P[b] * t, 0)
                cnt += x
    v = acc[on] / cnt[on][:, None]
    F = []
    for axis in range(3):
        q = [i for i in range(3) if i != axis]
        a = [slice(1, -1)] * 3; a[axis] = slice(0, -1)
        b = [slice(1, -1)] * 3; b[axis] = slice(1, None)
        x = s[tuple(a)] != s[tuple(b)]
        i, j, k2 = np.nonzero(x)
        base = np.stack([i, j, k2], 1)
        for w in q:
            base[:, w] += 1
        def at(du, dv):
            r = base.copy()
            r[:, q[0]] -= du; r[:, q[1]] -= dv
            return idx[r[:, 0], r[:, 1], r[:, 2]]
        quad = np.stack([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], 1)
        flip = s[tuple(a)][x] ^ (axis == 1)
        quad[~flip] = quad[~flip][:, ::-1]
        F.append(quad)
    F = np.concatenate(F)
    F = F[(F >= 0).all(1)]
    def grad(p, e=0.004):
        return np.stack([f(p + e * np.eye(3)[i]) - f(p - e * np.eye(3)[i]) for i in range(3)], 1) / (2 * e)
    for _ in range(4):
        g = grad(v)
        v = v - g * (f(v) / np.maximum((g * g).sum(1), 0.2))[:, None] * 0.9
    g = grad(v, 0.012)
    return v, g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6), F


def write(path, prims, mats, images, names, extras):
    buf, views, acc = b"", [], []
    def put(a, target=None, stride=None):
        nonlocal buf
        buf += b"\0" * (-len(buf) % 4)
        views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(a), **({"target": target} if target else {}), **({"byteStride": stride} if stride else {})})
        buf += a
        return len(views) - 1
    def add(a, ct, ty, norm=False, target=34962, **k):
        acc.append({"bufferView": put(a.tobytes(), target, a.itemsize * a.shape[1] if target == 34962 else None), "componentType": ct, "count": len(a), "type": ty, **({"normalized": True} if norm else {}), **k})
        return len(acc) - 1
    out = []
    for p in prims:
        pos = p["v"].astype("<f4"); n8 = np.zeros((len(pos), 4), "i1"); n8[:, :3] = np.round(np.where(np.linalg.norm(p["n"], axis=1, keepdims=True) < 0.5, [0.0, 1.0, 0.0], p["n"]) * 127)
        col = np.round(p["col"].clip(0, 1) * 255).astype("u1")
        A = {"POSITION": add(pos, 5126, "VEC3", min=pos.min(0).tolist(), max=pos.max(0).tolist()), "NORMAL": add(n8, 5120, "VEC3", True), "TEXCOORD_0": add(np.round(p["uv"].clip(0, 1) * 65535).astype("<u2"), 5123, "VEC2", True), "COLOR_0": add(col, 5121, "VEC4", True)}
        i = p["i"].reshape(-1, 1)
        out.append({"attributes": A, "indices": add(i.astype("<u4" if len(pos) > 65535 else "<u2"), 5125 if len(pos) > 65535 else 5123, "SCALAR", target=34963), "material": 0})
    ims = [{"bufferView": put(b), "mimeType": "image/webp"} for b in images.values()]
    tx = {k: {"index": i} for i, k in enumerate(images)}
    mat = {} if not images else {"pbrMetallicRoughness": {"baseColorTexture": tx["map"], "metallicRoughnessTexture": tx["orm"]}, "normalTexture": tx["normal"], "emissiveTexture": tx["light"], "emissiveFactor": [1, 1, 1]}
    g = {"asset": {"version": "2.0", "generator": "Alienbook scripts/worlds"}, "scene": 0, "scenes": [{"nodes": [0], "extras": extras}], "nodes": [{"children": list(range(1, len(out) + 1))}] + [{"mesh": k, "name": names[k]} for k in range(len(out))], "meshes": [{"primitives": [q], "name": names[k]} for k, q in enumerate(out)], "materials": [mat], **({} if not images else {"textures": [{"source": i, "sampler": 0, "extensions": {"EXT_texture_webp": {"source": i}}} for i in range(len(ims))], "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}], "images": ims, "extensionsUsed": ["EXT_texture_webp"]}), "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(buf)}]}
    j = json.dumps(g, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4); buf += b"\0" * (-len(buf) % 4)
    open(path, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(buf)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(buf), b"BIN\0") + buf)
    print(os.path.basename(path), "vertices", sum(len(p["v"]) for p in prims), "triangles", sum(len(p["i"]) for p in prims), "KB", os.path.getsize(path) // 1024)


# ——— cars ———
T = 2048
AREA = {"side": (4, 4, 2040, 660), "top": (4, 672, 2040, 840), "front": (4, 1520, 1010, 520), "rear": (1030, 1520, 1010, 520)}


class Paint:
    """The flat drawings of a car, in metres: colour, height for the bumps, roughness and metal, and light."""
    def __init__(self, L, W, H):
        self.L, self.W, self.H = L, W, H
        self.map, self.hgt, self.rgh, self.met, self.lit = [Image.new(m, (T, T), c) for m, c in (("RGB", (0, 0, 0)), ("L", 128), ("L", 60), ("L", 110), ("RGB", (0, 0, 0)))]
        self.coat = Image.new("L", (T, T), 255)
        self.cut = {k: [] for k in AREA}
        self.dc = ImageDraw.Draw(self.coat)
        self.d = [ImageDraw.Draw(i) for i in (self.map, self.hgt, self.rgh, self.met, self.lit)]

    def px(self, a, p):
        x, y, w, h = AREA[a]
        u, v = np.asarray(p, float).T
        if a == "side":
            U, V = (u + self.L / 2) / self.L, 1 - v / self.H
        elif a == "top":
            U, V = (u + self.L / 2) / self.L, v / (self.W / 2)
        else:
            U, V = u / (self.W / 2), 1 - v / self.H
        return [(x + a_ * w, y + b_ * h) for a_, b_ in zip(U, V)]

    def poly(self, a, p, color=None, h=None, rough=None, metal=None, light=None):
        q = self.px(a, p)
        if color is not None:
            self.dc.polygon(q, fill=0)
        for d, c in zip(self.d, (color, h, rough, metal, light)):
            if c is not None:
                d.polygon(q, fill=c)

    def line(self, a, p, w=0.011, color=(18, 18, 20), h=30, closed=False):
        q = self.px(a, list(p) + ([p[0]] if closed else []))
        k = max(2, int(round(w / self.L * AREA["side"][2])))
        self.d[1].line(q, fill=h, width=k + 1, joint="curve")
        if color:
            self.d[0].line(q, fill=color, width=k, joint="curve"); self.dc.line(q, fill=0, width=k, joint="curve"); self.d[2].line(q, fill=200, width=k, joint="curve")

    def trim(self, a, p, w=0.03):
        """The black edge round a pane."""
        c = np.mean(p, 0)
        self.poly(a, [c + (np.array(q) - c) * (1 + w / max(0.2, np.linalg.norm(np.array(q) - c))) for q in p], (12, 12, 14), 116, 70, 10)

    def glow(self, a, p, w, color):
        self.d[4].line(self.px(a, p), fill=color, width=max(2, int(round(w / self.L * AREA["side"][2]))), joint="curve")

    def letters(self, a, text, x, y, high, color):
        """Letters in the middle of the nose or the tail. Only half of it is drawn and the rest is its mirror, so the words go on a plate of their own."""
        self.words = getattr(self, "words", []) + [(a, text, y, high, color)]

    def glass(self, a, p, trim=0.03):
        """Dark glass with a black rubber edge."""
        c = np.mean(p, 0)
        grown = [c + (np.array(q) - c) * (1 + trim / max(0.2, np.linalg.norm(np.array(q) - c))) for q in p]
        self.poly(a, soft(grown), (14, 14, 16), 104, 150, 10)
        self.poly(a, soft(p), (9, 13, 17), 116, 10, 60)


def soft(p, r=0.16, n=5):
    """Rounds the corners of a drawn shape."""
    p = [np.asarray(q, float) for q in p]
    out = []
    for i in range(len(p)):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]
        s, e = b + (a - b) * min(r, 0.12 / max(1e-3, np.linalg.norm(a - b))), b + (c - b) * min(r, 0.12 / max(1e-3, np.linalg.norm(c - b)))
        for t in np.linspace(0, 1, n):
            out.append(tuple((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e))
    return out


def inside(poly, u, v):
    """Signed distance in the flat to a drawn shape: below zero is inside."""
    q = np.asarray(poly, float)
    d, s = np.full(u.shape, 1e9), np.ones(u.shape)
    j = len(q) - 1
    for i in range(len(q)):
        ex, ey = q[j] - q[i]
        wx, wy = u - q[i, 0], v - q[i, 1]
        t = np.clip((wx * ex + wy * ey) / max(ex * ex + ey * ey, 1e-12), 0, 1)
        d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
        c1, c2, c3 = v >= q[i, 1], v < q[j, 1], ex * wy > ey * wx
        s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
        j = i
    return s * np.sqrt(d)


def thin(v, i, want):
    """Fewer triangles where the shape is flat (Blender's decimate)."""
    import bpy
    m = bpy.data.meshes.new("m"); m.from_pydata(v.tolist(), [], i.tolist()); o = bpy.data.objects.new("m", m); bpy.context.scene.collection.objects.link(o)
    d = o.modifiers.new("d", "DECIMATE"); d.ratio = min(1, want / len(i)); d.use_symmetry = want > 2000; d.symmetry_axis = "X"
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
    a = np.empty(len(e.vertices) * 3); e.vertices.foreach_get("co", a); t = np.empty(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get("vertices", t)
    bpy.data.objects.remove(o); bpy.data.meshes.remove(m)
    return a.reshape(-1, 3), t.reshape(-1, 3)


def half_net(f, lo, hi, res):
    """A mirrored mesh: only one half is worked out."""
    n = np.ceil((hi - lo) / res).astype(int) + 1
    n[0] |= 1
    ax = [np.linspace(lo[k], hi[k], n[k]) for k in range(3)]
    h = n[0] // 2
    P = np.stack(np.meshgrid(ax[0][h:], ax[1], ax[2], indexing="ij"), -1)
    D = np.concatenate([f(P[i:i + 12]) for i in range(0, len(P), 12)])
    full = np.concatenate([D[:0:-1], D])
    return net(f, lo, hi, n, full)


def merge(ps):
    o, b, ii = {}, 0, []
    for k in ps[0]:
        if k != "i":
            o[k] = np.concatenate([q[k] for q in ps])
    for q in ps:
        ii.append(q["i"] + b); b += len(q["v"])
    return {**o, "i": np.concatenate(ii)}


def normals(v, i):
    n = np.zeros_like(v); c = np.cross(v[i[:, 1]] - v[i[:, 0]], v[i[:, 2]] - v[i[:, 0]])
    for k in range(3):
        np.add.at(n, i[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def part(v, i, color, rough, metal, glow=0.0, n=None):
    """A piece in one colour: colour in the vertices, roughness and metal in the picture place, light in the alpha."""
    v = np.asarray(v, float); c = np.asarray(color, float)
    return {"v": v, "n": normals(v, i) if n is None else n, "uv": np.repeat([[rough, metal]], len(v), 0), "col": np.repeat([[*c, 1 - glow]], len(v), 0), "i": np.asarray(i)}


def solid(f, lo, hi, res, color, rough, metal, glow=0.0, want=None):
    lo, hi = np.array(lo, float), np.array(hi, float)
    v, n, F = net(f, lo, hi, np.ceil((hi - lo) / res).astype(int) + 1)
    i = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    if want and want < len(i):
        v, i = thin(v, i, want)
        g = np.stack([f(v + 0.004 * np.eye(3)[k]) - f(v - 0.004 * np.eye(3)[k]) for k in range(3)], 1)
        n = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
    return part(v, i, color, rough, metal, glow, n)


def slab(P, c, h, r=0.03):
    q = np.abs(P - np.asarray(c, float)) - np.asarray(h, float) + r
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def tilt(P, c, a):
    """Turns space round the x axis about a point."""
    y, z = P[..., 1] - c[1], P[..., 2] - c[2]
    return np.stack([P[..., 0] - c[0], y * np.cos(a) + z * np.sin(a), -y * np.sin(a) + z * np.cos(a)], -1)


def cabin_things(W, seat, floor, rows, dash, sporty, driver=None):
    """Seats, dashboard, wheel and a lit screen: what you see through the glass."""
    out = []
    leather, black = ((0.05, 0.05, 0.055), (0.02, 0.02, 0.022))
    for r, z in enumerate(rows):
        for x in ((-0.37, 0.37) if r == 0 or sporty else (-0.42, 0, 0.42)):
            def f(P, x=x, z=z):
                q = P - [x, 0, 0]
                b = tilt(q, (0, seat, z - 0.2), -0.30)
                base = slab(q, (0, seat - 0.06, z + 0.06), (0.25, 0.09, 0.27), 0.07)
                back = slab(b, (0, 0.32, 0), (0.235 - 0.03 * np.clip(b[..., 1:2] * 0 + 1, 0, 1)[..., 0].mean(), 0.34, 0.065), 0.055)
                wings = slab(np.stack([np.abs(b[..., 0]), b[..., 1], b[..., 2]], -1), (0.21, 0.26, 0.05), (0.045, 0.24, 0.07), 0.035)
                rest = slab(b, (0, 0.73, 0.02), (0.13, 0.075, 0.05), 0.045) if r == 0 else 9.0
                return smin(smin(smin(base, back, 0.05), wings, 0.04), rest, 0.03)
            out.append(solid(f, (x - 0.32, seat - 0.2, z - 0.62), (x + 0.32, seat + 0.9, z + 0.4), 0.036, leather, 0.55, 0.0, 0, 620))
    zd, yd = dash
    fd = lambda P: smin(slab(P, (0, yd - 0.13, zd + 0.06), (W / 2 - 0.2, 0.12, 0.2), 0.08), slab(P, (0, seat + 0.02, zd - 0.45), (0.11, 0.1, 0.5), 0.05), 0.06)
    out.append(solid(fd, (-W / 2, seat - 0.2, zd - 1.0), (W / 2, yd + 0.05, zd + 0.35), 0.045, black, 0.6, 0.0, 0, 900))
    out.append(solid(lambda P: slab(P, (0, floor, (rows[-1] + zd) / 2), (W / 2 - 0.14, 0.03, (zd - rows[-1]) / 2 + 0.55), 0.02), (-W / 2, floor - 0.08, rows[-1] - 0.8), (W / 2, floor + 0.08, zd + 0.8), 0.07, (0.012, 0.012, 0.014), 0.95, 0.0, 0, 120))
    # the screen in the middle, and a line of light along the dashboard
    def quad(c, w, h, a, color, glow):
        y, z = np.cos(a) * h, np.sin(a) * h
        v = np.array([[c[0] - w, c[1] - y, c[2] - z], [c[0] + w, c[1] - y, c[2] - z], [c[0] + w, c[1] + y, c[2] + z], [c[0] - w, c[1] + y, c[2] + z]])
        return part(v, np.array([[0, 2, 1], [0, 3, 2]]), color, 0.2, 0, glow)
    out.append(quad((0, yd + 0.0, zd - 0.19), 0.2, 0.115, 0.25, (0.05, 0.2, 0.26), 0.55))
    out.append(quad((0.37, yd + 0.01, zd - 0.17), 0.13, 0.04, 0.2, (0.16, 0.2, 0.03), 0.7))
    out.append(quad((0, yd - 0.1, zd - 0.155), W / 2 - 0.26, 0.006, 0.1, (0.5, 0.62, 0.08), 0.9))
    # the steering wheel
    t = np.linspace(0, 2 * np.pi, 25); c = np.array([0.37, yd - 0.05, zd - 0.33]); a = 0.42
    ring = np.stack([np.cos(t) * 0.18, np.sin(t) * 0.17, np.zeros(25)], 1); ring = np.stack([ring[:, 0], ring[:, 1] * np.cos(a), ring[:, 1] * np.sin(a)], 1) + c
    out.append(part(*tube(ring, np.full(25, 0.016), 6), black, 0.5, 0.0))
    for k in (0.0, np.pi, -np.pi / 2):
        e = np.array([np.cos(k) * 0.17, np.sin(k) * 0.16 * np.cos(a), np.sin(k) * 0.16 * np.sin(a)]) + c
        out.append(part(*tube([c, e], [0.03, 0.016], 6), (0.12, 0.12, 0.13), 0.35, 0.6))
    return out


def driver(seat, z):
    """Somebody at the wheel, for cars in the street."""
    def coat(P):
        q = P - [0.37, 0, 0]; b = tilt(q, (0, seat, z - 0.12), -0.26); x = np.stack([np.abs(b[..., 0]), b[..., 1], b[..., 2]], -1)
        arm = np.minimum(seg(np.stack([np.abs(q[..., 0]), q[..., 1], q[..., 2]], -1), (0.2, seat + 0.46, z - 0.2), (0.27, seat + 0.2, z + 0.08), 0.05), seg(np.stack([np.abs(q[..., 0]), q[..., 1], q[..., 2]], -1), (0.27, seat + 0.2, z + 0.08), (0.15, seat + 0.38, z + 0.42), 0.04))
        return smin(smin(slab(x, (0, 0.28, 0), (0.17, 0.27, 0.1), 0.09), slab(x, (0.12, 0.47, 0), (0.1, 0.07, 0.07), 0.065), 0.06), arm, 0.03)
    def face(P):
        q = P - [0.37, seat + 0.70, z - 0.24]; return np.minimum((np.linalg.norm(q / [0.076, 0.112, 0.094], axis=-1) - 1) * 0.08, seg(q, (0, -0.16, -0.03), (0, -0.05, -0.01), 0.05))
    def hair(P):
        q = P - [0.37, seat + 0.725, z - 0.255]; return np.maximum((np.linalg.norm(q / [0.090, 0.106, 0.108], axis=-1) - 1) * 0.085, 0.6 * q[..., 2] - q[..., 1] - 0.02)
    lo, hi = (-0.1, seat - 0.05, z - 0.6), (0.8, seat + 0.95, z + 0.55)
    return merge([solid(coat, lo, hi, 0.032, (0.035, 0.04, 0.055), 0.85, 0, 0, 700), solid(face, (0.2, seat + 0.45, z - 0.45), (0.55, seat + 0.9, z), 0.022, (0.24, 0.12, 0.07), 0.6, 0, 0, 320), solid(hair, (0.2, seat + 0.5, z - 0.45), (0.55, seat + 0.95, z), 0.022, (0.02, 0.014, 0.01), 0.7, 0, 0, 220)])


def seg(P, a, b, r):
    a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - r


def car(name, L, W, H, axle, R, form, style, cuts, want=(15000, 4600, 1100), res=0.0165, size=1536, seat=0.5, rows=(0.0, -0.95), dash=(0.86, 0.9), mirror=(0.7, 1.03), bed=None, sporty=False, more=None, black_mirror=False, arch_color=(0.008, 0.008, 0.009)):
    """form: the curves of the body. cuts: the glass, lamps and openings that are really cut out of it."""
    g = {k: (curve(v) if isinstance(v, list) else v) for k, v in form.items()}
    belt, yt = form["belt"], g["roof"]
    def skin(P):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
        half = W / 2 * g["plan"](z)
        sec = g["side"](y)
        yc = g["crease"](z)
        fold = -g.get("fold", 0.03) * (np.sqrt((y - yc) ** 2 + 0.010 ** 2)) * step(0.34, 0.1, np.abs(y - yc))
        scoop = -g.get("scoop", 0.022) * np.exp(-(((y - 0.42) / 0.13) ** 2)) * step(axle - R + 0.05, axle - R - 0.45, np.abs(z))
        wall = half + sec + fold + scoop
        for s in (1, -1):
            r = np.hypot(y - R, z - s * axle)
            k = g["flare"] if s > 0 else g.get("haunch", g["flare"])
            wall = wall + k * np.exp(-(((z - s * axle) / (R + 0.34)) ** 4)) * np.exp(-(((y - R - 0.08) / (R + 0.16)) ** 4)) + 0.012 * step(R + 0.14, R + 0.075, r) * (y > R * 0.4)
        u = np.clip(x / np.maximum(half, 0.1), 0, 1.3)
        deck = g["deck"](z) - g.get("crown", 0.07) * u ** 2.6
        deck = deck + g["fender"](z) * np.exp(-(((u - 0.76) / 0.2) ** 2)) - g.get("hood", 0.0) * np.exp(-(((u - 0.47) / 0.1) ** 2)) * step(0.9, 1.3, z)
        d = smax(x - wall, y - deck, g.get("edge", 0.075))
        nose = g["nose"](y) - g.get("sweep", 0.34) * u ** 2.7
        tail = g["tail"](y) - g.get("sweepb", 0.2) * u ** 2.9
        d = smax(d, z - nose, 0.07)
        d = smax(d, -z - tail, 0.06)
        d = smax(d, g["low"](z) - y, 0.05)
        over = y - belt
        cw = W / 2 * g["cab"](z) - g["lean"] * np.maximum(over, -0.1) - 0.22 * np.maximum(over, 0) ** 2
        top = yt(z) - g.get("arc", 0.055) * np.clip(x / np.maximum(cw, 0.2), 0, 1.5) ** 2.3
        house = smax(x - cw, y - top, g.get("rail", 0.09))
        house = np.maximum.reduce([house, belt - 0.14 - y, np.abs(z) - L / 2 + 0.22])
        return smin(d, house, 0.03)
    AX = {"side": lambda x, y, z: (z, y), "top": lambda x, y, z: (z, x), "front": lambda x, y, z: (x, y), "rear": lambda x, y, z: (x, y)}
    def zone(c, P):
        """How far a point is from one of the cuts, seen from its side."""
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
        d = inside(c["p"], *AX[c["on"]](x, y, z))
        lim = {"side": 0.25 - x, "top": belt - 0.04 - y, "front": L / 2 - c.get("reach", 0.9) - z, "rear": z + L / 2 - c.get("reach", 0.45)}[c["on"]]
        if "start" in c:
            lim = np.maximum(lim, c["start"] - z)
        return np.maximum(d, lim)
    glass, pockets = [c for c in cuts if c["kind"] == "glass"], [c for c in cuts if c["kind"] != "glass"]
    def f(P):
        d = skin(P) * 0.82
        if bed:
            d = smax(d, -np.maximum.reduce([np.abs(P[..., 0]) - W / 2 + 0.2, bed[2] - P[..., 1], P[..., 2] - bed[1], bed[0] - P[..., 2]]), 0.02)
        return d
    lo, hi = np.array([-W / 2 - 0.12, 0.04, -L / 2 - 0.1]), np.array([W / 2 + 0.12, H + 0.08, L / 2 + 0.1])
    yt2 = lambda z: np.maximum(yt(z), g["deck"](z))
    p = Paint(L, W, H)
    style(p, yt2, g["low"])
    for c in cuts:
        if c["kind"] == "glass":
            p.poly(c["on"], c["p"], (8, 11, 14), 116, 10, 60)
        p.cut[c["on"]].append(c)
    def view(n, y):
        a = np.abs(n)
        return np.where((a[..., 0] >= a[..., 1] * 0.9) & (a[..., 0] >= a[..., 2]), 0, np.where(a[..., 1] > a[..., 2] * np.where(y > belt + 0.03, 0.4, 1.3), 1, np.where(n[..., 2] > 0, 2, 3)))
    def grad(v, e):
        q = np.stack([f(v + e * np.eye(3)[k]) - f(v - e * np.eye(3)[k]) for k in range(3)], 1)
        return q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-6)
    v0, n0, F = half_net(f, lo, hi, res)
    full = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    def dress(v, tri, nor, flag):
        """Places for the pictures, and how much light reaches every point."""
        fn = nor[tri].mean(1)
        area = view(fn, v[tri][:, :, 1].mean(1))
        uv = np.stack([np.array(p.px(k, {"side": np.stack([v[:, 2], v[:, 1]], 1), "top": np.stack([v[:, 2], np.abs(v[:, 0])], 1)}.get(k, np.stack([np.abs(v[:, 0]), v[:, 1]], 1)))) / T for k in AREA])
        below = (area == 1) & (fn[:, 1] < 0); cy = v[tri][:, :, 1].mean(1)
        under = below & (cy < form["low"][0][1] + 0.12)      # the floor of the car is plain black
        area = np.where(below & ~under, np.where(np.abs(fn[:, 0]) > np.abs(fn[:, 2]), 0, np.where(fn[:, 2] > 0, 2, 3)), area)
        uv = np.concatenate([uv, np.full((1, len(v), 2), (1022 / T, 1650 / T))]); area = np.where(under, 4, area)
        key = np.stack([tri.reshape(-1), np.repeat(area, 3)], 1)
        k, inv = np.unique(key, axis=0, return_inverse=True)
        y = v[:, 1]
        ao = np.clip(0.55 + 0.45 * step(0.05, 0.5, y), 0, 1) * np.clip(1 - 0.85 * step(0.1, -0.6, nor[:, 1]) * step(0.6, 0.2, y), 0, 1)
        if bed:
            ao = np.where((np.abs(v[:, 0]) < W / 2 - 0.13) & (v[:, 2] > bed[0] - 0.02) & (v[:, 2] < bed[1] + 0.02) & (y > bed[2] - 0.05) & (y < belt - 0.02), 0.25, ao)
        col = np.stack([ao] * 3 + [np.full(len(v), flag)], 1)
        return {"v": v[k[:, 0]], "n": nor[k[:, 0]], "uv": uv[k[:, 1], k[:, 0]], "col": col[k[:, 0]], "i": inv.reshape(-1, 3), "under": under}
    def shape(count):
        v, tri = thin(v0, full, count)
        for _ in range(4):
            v = v - grad(v, 0.004) * np.clip(f(v), -0.01, 0.01)[:, None] * 0.9
        for k in range(40):      # no triangle may lie folded over its neighbour
            fn = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); ln = np.linalg.norm(fn, axis=1); g3 = grad(v[tri].mean(1), 0.006)
            bad = (fn * g3).sum(1) < 0.45 * ln
            if not bad.any():
                break
            move = np.unique(tri[bad]); s_, c_ = np.zeros_like(v), np.zeros(len(v))
            for a_, b_ in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)):
                np.add.at(s_, tri[:, a_], v[tri[:, b_]]); np.add.at(c_, tri[:, a_], 1)
            v[move] = v[move] * 0.4 + 0.6 * (s_[move] / c_[move][:, None]); q = v[move]
            for _ in range(2):
                q = q - grad(q, 0.004) * np.clip(f(q), -0.02, 0.02)[:, None] * 0.9
            v[move] = q
        print("   folded", int(bad.sum()), "of", len(tri))
        fn = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); tri = tri[np.linalg.norm(fn, axis=1) > 1e-10]
        return dress(v, tri, grad(v, 0.008), 1.0)
    near, mid, far = [shape(w) for w in want]
    M = T
    seen = near["i"][~near["under"]]
    val, hit = raster(near["uv"], seen, np.concatenate([near["v"], near["n"]], 1)[seen], (M, M))
    for q in (near, mid, far):
        q.pop("under")
    P, Nn = val[..., :3], val[..., 3:]
    Nn = Nn / np.maximum(np.linalg.norm(Nn, axis=-1, keepdims=True), 1e-6)
    pick = view(Nn, P[..., 1])
    for c in cuts:      # lamps and panes keep their own drawing even where the surface turns away
        k = list(AREA).index(c["on"]); face = {"side": np.abs(Nn[..., 0]), "top": Nn[..., 1], "front": Nn[..., 2], "rear": -Nn[..., 2]}[c["on"]]
        pick = np.where(hit & (face > -0.05) & (zone(c, P) < 0.03), k, pick)
    xy, hole = np.zeros((M, M, 2)), np.zeros((M, M), bool)
    for k, key in enumerate(AREA):
        m = hit & (pick == k)
        q = P[m]
        c = {"side": np.stack([q[:, 2], q[:, 1]], 1), "top": np.stack([q[:, 2], np.abs(q[:, 0])], 1)}.get(key, np.stack([np.abs(q[:, 0]), q[:, 1]], 1))
        xy[m] = np.array(p.px(key, c)) if len(c) else 0
        for w in p.cut[key]:
            hole[m] |= zone(w, q) < 0
    xi, yi = np.clip(xy[..., 0].astype(int), 0, T - 1), np.clip(xy[..., 1].astype(int), 0, T - 1)
    known = hit.copy()
    for _ in range(4):
        for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)):
            k2 = np.roll(known, st, ax) & ~known
            xi, yi = np.where(k2, np.roll(xi, st, ax), xi), np.where(k2, np.roll(yi, st, ax), yi)
            hole = np.where(k2, np.roll(hole, st, ax), hole)
            known |= k2
    gy, gx = np.mgrid[0:M, 0:M]; xi, yi = np.where(known, xi, gx), np.where(known, yi, gy); known[:] = True      # the rest shows its own drawing, for what lies behind the body
    def take(im, blank):
        a = np.asarray(im)
        o = a[yi, xi]
        o = np.where(known if a.ndim == 2 else known[..., None], o, blank).astype("u1")
        o[1600:1700, 1014:1030] = 0 if im is not p.hgt else 128      # a black spot for rubber
        return Image.fromarray(o)
    small = lambda i, s: i.resize((s, s), Image.LANCZOS)
    h = np.asarray(small(take(p.hgt.filter(ImageFilter.GaussianBlur(0.9)), 128), size)) / 255.0
    nm = Image.fromarray(np.round((bumps(h, 1.6) * 0.5 + 0.5) * 255).astype("u1"))
    orm = small(Image.merge("RGB", [take(p.coat, 255), take(p.rgh, 60), take(p.met, 110)]), min(size, 1536))      # red: where the body colour goes
    base = small(take(p.map, 0), size); base.putalpha(small(Image.fromarray(np.where(hole, 0, 255).astype("u1")), size))      # alpha: where the panes and lamps are cut out
    # ——— edges: a rim round every opening, and the inside of every lamp ———
    self_miss = []
    def onto(c, q, start=None):
        """Lays flat points on the body."""
        q = np.asarray(q, float); o = np.zeros((len(q), 3)); a, b_ = {"side": (2, 1), "top": (2, 0), "front": (0, 1), "rear": (0, 1)}[c]; o[:, a], o[:, b_] = q[:, 0], q[:, 1]
        k, out, inn = {"side": (0, W, 0.2), "top": (1, H + 0.3, 0.5), "front": (2, L / 2 + 0.2, L / 2 - 1.3), "rear": (2, -L / 2 - 0.2, -L / 2 + 1.3)}[c]
        if start is not None:
            out, inn = start, start + 1.0
        far_, near_ = np.full(len(q), out, float), np.full(len(q), inn, float)
        t = np.linspace(0, 1, 90)[:, None]      # the first crossing from outside
        S = np.repeat(o[None], 90, 0); S[..., k] = out + (inn - out) * t
        ins = f(S) < 0; self_miss[:] = [~ins.any(0)]
        hitn = np.argmax(ins, 0); far_ = S[np.maximum(hitn - 1, 0), np.arange(len(q)), k]; near_ = S[hitn, np.arange(len(q)), k]
        for _ in range(22):
            m = (far_ + near_) / 2; o[:, k] = m; ins = f(o) < 0
            near_, far_ = np.where(ins, m, near_), np.where(ins, far_, m)
        return o
    def dense(q, step_=0.045, closed=True):
        q = np.asarray(q, float); o = []
        for i in range(len(q) if closed else len(q) - 1):
            a, b_ = q[i], q[(i + 1) % len(q)]; n = max(1, int(np.ceil(np.linalg.norm(b_ - a) / step_)))
            o += [a + (b_ - a) * t / n for t in range(n)]
        return np.array(o if closed else o + [q[-1]])
    def rim(c, q, wide, deep, color, rough, metal=0.0, lift=0.0025, closed=True, both=True, start=None):
        q = dense(q, 0.042, closed); a = onto(c, q, start); ok = ~self_miss[0]; q, a = q[ok], a[ok]; n = grad(a, 0.008)
        t = np.roll(a, -1, 0) - np.roll(a, 1, 0)
        if not closed:
            t[0], t[-1] = a[1] - a[0], a[-1] - a[-2]
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); o = np.cross(t, n); mid_ = q.mean(0)
        flat = {"side": (2, 1), "top": (2, 0), "front": (0, 1), "rear": (0, 1)}[c]
        if np.mean(((q - mid_) * o[:, flat]).sum(1)) < 0:
            o = -o
        rows_ = [a + o * wide - n * 0.004, a + o * wide * 0.8 + n * lift, a + o * 0.001 + n * lift, a - n * 0.004 - o * 0.002, a - n * deep - o * 0.002]
        m, k = len(a), len(rows_); v = np.concatenate(rows_); i = []
        for r in range(k - 1):
            for j in range(m if closed else m - 1):
                e = (j + 1) % m; i += [[r * m + j, r * m + e, r * m + m + j], [r * m + e, r * m + m + e, r * m + m + j]]
        i = np.array(i)
        nn = normals(v, i)
        if np.mean((nn[m:2 * m] * n).sum(1)) < 0:
            i = i[:, ::-1]
        r1 = part(v, i, color, rough, metal)
        if not both:
            return [r1]
        w = v * [-1, 1, 1]
        return [r1, part(w, i[:, ::-1], color, rough, metal)]
    things = []
    for c in cuts:
        q = soft(c["p"], 0.3, 4) if c.get("soft") else c["p"]
        half = c["on"] != "side"
        if half:      # only the half that is drawn; the other half is its mirror
            col = 1 if c["on"] == "top" else 0
            q = [tuple(x) for x in q]; keep = [x for x in q if x[col] > 1e-6]
            if len(keep) < len(q):
                i0 = next(i for i in range(len(q)) if q[i][col] <= 1e-6 and q[(i + 1) % len(q)][col] > 1e-6); q = (q[i0:] + q[:i0]); q = q[:next(i for i in range(1, len(q)) if q[i][col] <= 1e-6) + 1]
                things += rim(c["on"], q, c.get("rim", 0.012), c.get("deep", 0.022), (0.006, 0.006, 0.007), 0.45, closed=False, start=c.get("start")); continue
        things += rim(c["on"], q, c.get("rim", 0.012), c.get("deep", 0.022), (0.006, 0.006, 0.007), 0.45)
    for s in (1, -1):      # wheel arches: a thin lip and the dark well behind it
        ts = np.linspace(-0.35, np.pi + 0.35, 44); q = np.stack([s * axle + np.cos(ts) * (R + 0.05), R + np.sin(ts) * (R + 0.05)], 1); q = q[q[:, 1] > g["low"](q[:, 0]) + 0.03]
        things += rim("side", q, 0.02, 0.05, arch_color, 0.8, closed=False, lift=0.004)
        ts = np.linspace(-0.6, np.pi + 0.6, 26)
        for x in (1, -1):
            v = np.array([[x * X, R + np.sin(t) * (R + 0.056), s * axle + np.cos(t) * (R + 0.056)] for X in (W / 2 - 0.03, W / 2 - 0.37) for t in ts] + [[x * (W / 2 - 0.37), R, s * axle]])
            for _ in range(30):      # never through the body
                out_ = f(v) > -0.02; c_ = np.array([0, R, s * axle]); v[out_] = np.where([True, False, False], v[out_], c_ + (v[out_] - c_) * 0.985)
            n_, i = len(ts), []
            for j in range(n_ - 1):
                i += [[j, j + 1, n_ + j], [j + 1, n_ + j + 1, n_ + j], [n_ + j, n_ + j + 1, 2 * n_]]
            i = np.array(i); i = np.concatenate([i, i[:, ::-1] + len(v)]); v = np.concatenate([v, v])  # two skins: shared corners would have no normal
            things.append(part(v, i, (0.004, 0.004, 0.005), 0.95, 0))
    liners = []
    for c in pockets:
        deep = c.get("deep", 0.05)
        v, n, F2 = half_net(lambda P: skin(P) * 0.82 + deep, lo, hi, 0.03)
        i = np.concatenate([F2[:, [0, 1, 2]], F2[:, [0, 2, 3]]]); i = i[(zone(c, v)[i] < 0.02).any(1)]
        u, inv = np.unique(i, return_inverse=True); v, n, i = v[u], n[u], inv.reshape(-1, 3)
        uv = np.array(p.px(c["on"], np.stack(AX[c["on"]](np.abs(v[:, 0]), v[:, 1], v[:, 2]), 1))) / T
        liners.append({"v": v, "n": n, "uv": uv, "col": np.repeat([[*[0.35 if c["kind"] == "vent" else 1.0] * 3, 0.0]], len(v), 0), "i": i})
    # Mirrors, in the body colour or black.
    extra = []
    dark, white = (1022 / T, 1650 / T), np.array(p.px("side", [(-L / 2 + 0.02, H - 0.02)])[0]) / T
    def add(v, i, uv):
        v = np.asarray(v, float)
        extra.append({"v": v, "n": normals(v, i), "uv": np.repeat([uv], len(v), 0), "col": np.repeat([[1.0, 1, 1, 0]], len(v), 0), "i": i})
    mz, my = mirror
    mx = onto("side", [(mz, my - 0.07)])[0, 0] + 0.13
    for x in (1, -1):
        v, i, _ = ball(np.zeros(3), np.array([0.118, 0.07, 0.085]), None, 20, 14)
        v[:, 2] = np.where(v[:, 2] < 0, v[:, 2] * 0.28, v[:, 2]); v[:, 1] *= 1 - 0.25 * (v[:, 0] * x < 0) * np.abs(v[:, 0]) / 0.118
        add(v + [x * (mx + 0.03), my, mz], i, dark if black_mirror else white)
        v, i = tube([[x * (mx - 0.16), my - 0.085, mz + 0.03], [x * (mx - 0.09), my - 0.065, mz + 0.02], [x * mx, my - 0.03, mz + 0.015]], [[0.045, 0.014], [0.036, 0.012], [0.03, 0.012]], 8); add(v, i, dark)
        v, i, _ = ball(np.array([x * (mx + 0.033), my, mz - 0.0245]), np.array([0.1, 0.054, 0.004]), None, 18, 8); things.append(part(v, i, (0.75, 0.8, 0.85), 0.03, 1.0))
    # Glass lies a little inside the frame; lenses lie flush over the lamps.
    def pane(cs, inset, grow):
        v, n, F = half_net(lambda P: skin(P) * 0.82 + inset, lo, hi, 0.04)
        i = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
        i = i[(np.min([zone(c, v) for c in cs], 0)[i] < grow).any(1)]
        u, inv = np.unique(i, return_inverse=True)
        return v[u], n[u], inv.reshape(-1, 3)
    panes = []
    if glass:
        v, n, i = pane(glass, 0.014, 0.004); panes.append(part(v, i, (0, 0, 0), 0.03, 0, 0, n))
        things += cabin_things(W, seat, seat - 0.24, rows, dash, sporty)
    lamps = [c for c in pockets if c["kind"] == "lamp"]
    if lamps:
        v, n, i = pane(lamps, 0.005, 0.002); panes.append(part(v, i, (1, 1, 1), 0.03, 0, 0, n))
    if more:
        things += more(part, tube, ball, solid, slab, onto)
    words = []
    for a_, text, y, high, color in getattr(p, "words", []):
        q = onto(a_, [(0, y), (0, y + 0.03)]); words.append({"text": text, "at": [round(float(t), 4) for t in q[0]], "lean": round(float(np.arctan2(abs(q[1, 2]) - abs(q[0, 2]), 0.03)), 3), "high": high, "color": "#%02x%02x%02x" % color, "back": a_ == "rear"})
    shown = [merge([near, *liners, *extra]), merge(things), merge(panes), mid, far, driver(seat, rows[0])]
    spot = lambda c: [round(float(t), 3) for t in onto(c["on"], [np.mean([q for q in dense(c["p"], 0.05)], 0) * ([1, 1] if min(q[0] for q in c["p"]) > 0.05 else [1.3, 1])])[0]]
    write(f"{OUT}/{name}.glb", shown, None, {"map": webp(base, 88), "normal": webp(nm, 88), "orm": webp(orm, 82), "light": webp(small(take(p.lit.filter(ImageFilter.GaussianBlur(1)), 0), 1024), 84)}, ["body", "trim", "glass", "mid", "far", "driver"], {"lamp": spot(next(c for c in cuts if c["on"] == "front" and c["kind"] == "lamp")), "tail": spot(next(c for c in cuts if c["on"] == "rear")), "seat": [0.37, seat, rows[0]], "words": words, "wheel": [R, axle, W]})


def cut(on, kind, q, **o):
    return {"on": on, "kind": kind, "p": q, **o}


def build(name, brand, L, W, H, axle, R, form, win, screen, back, doors, lamp, tail, low, roof=None, grille=None, intake=(), hood=None, boot=None, plate=(0.44, 0.58), bars=7, drl=None, tint=(255, 250, 238), flush=False, handles=True, diffuser=0.36, pipes=None, line=None, name_y=0.78, side_vent=None, louvres=None, tail_line=True, **o):
    """Any car but the first: what it is made of is drawn the same way, the shapes are its own."""
    b = form["belt"]
    def style(p, yt, yl):
        for w in win:
            p.trim("side", w)
        for w in [screen] + ([] if isinstance(back, tuple) else [back]) + ([roof] if roof else []):
            p.trim("top", w)
        if isinstance(back, tuple):
            p.trim("rear", back[1])
        for d in doors:
            p.line("side", d, 0.010)
            a, y = min(q[0] for q in d) + 0.09, b - 0.115
            if flush:
                p.line("side", [(a, y), (a + 0.2, y), (a + 0.2, y + 0.026), (a, y + 0.026)], 0.007, (60, 62, 66), 100, True)
            elif handles:
                p.poly("side", soft([(a - 0.01, y - 0.012), (a + 0.21, y - 0.012), (a + 0.21, y + 0.04), (a - 0.01, y + 0.04)]), None, 92)
                p.poly("side", soft([(a, y + 0.006), (a + 0.2, y + 0.006), (a + 0.2, y + 0.028), (a, y + 0.028)]), (176, 180, 186), 200, 40, 240)
        p.poly("side", [(-axle + R + 0.1, 0.27), (axle - R - 0.1, 0.27), (axle - R - 0.1, 0.1), (-axle + R + 0.1, 0.1)] if not o.get("bed") and H < 1.7 else [(-axle + R + 0.1, 0.47), (axle - R - 0.1, 0.47), (axle - R - 0.1, 0.3), (-axle + R + 0.1, 0.3)], (16, 16, 18), 100, 150, 20)
        if line:
            p.line("side", line, 0.014, (150, 154, 160), 170)
        if side_vent:
            p.poly("side", side_vent, (8, 8, 9), 90, 150, 20)
        if hood:
            p.line("top", hood, 0.009)
        if boot:
            p.line("top", boot, 0.009)
        for q in louvres or []:
            p.poly("top", q, (9, 9, 10), 40, 150, 20)
        # the nose
        p.poly("front", lamp, (20, 21, 24), 110, 22, 80)
        c, lo_, hi_ = np.mean(lamp, 0), np.min(lamp, 0), np.max(lamp, 0)
        if drl is None:
            for k in (0.3, 0.68):
                x, y, r = lo_[0] + (hi_[0] - lo_[0]) * k, c[1] + (k - 0.5) * 0.02, (hi_[1] - lo_[1]) * 0.27
                t = np.linspace(0, 2 * np.pi, 22)
                p.poly("front", [(x + np.cos(u) * r * 1.35, y + np.sin(u) * r * 1.35) for u in t], (120, 124, 130), 90, 25, 230)
                p.poly("front", [(x + np.cos(u) * r, y + np.sin(u) * r) for u in t], (238, 242, 248), 180, 8, 60, tint)
            p.line("front", [(lo_[0] + 0.03, lo_[1] + 0.022), (hi_[0] - 0.02, lo_[1] + 0.03)], 0.013, (244, 246, 250), 170); p.glow("front", [(lo_[0] + 0.03, lo_[1] + 0.022), (hi_[0] - 0.02, lo_[1] + 0.03)], 0.014, (230, 240, 255))
        else:
            for q in drl:
                p.poly("front", q, (238, 242, 248), 180, 10, 60, tint)
        if grille:
            p.poly("front", grille, (9, 9, 10), 70, 140, 40)
            y0, y1, xx = min(q[1] for q in grille), max(q[1] for q in grille), max(q[0] for q in grille)
            for k in range(1, bars + 1):
                y = y0 + (y1 - y0) * k / (bars + 1); p.line("front", [(0, y), (xx, y)], 0.009, (126, 130, 136), 185)
            p.line("front", [(0, y1 + 0.008), (xx * 0.97, y1 + 0.006)], 0.014, (190, 194, 200), 190)
        for q in (low, *intake):
            p.poly("front", q, (9, 9, 10), 80, 150, 20)
            y0, y1, x0, x1 = min(u[1] for u in q), max(u[1] for u in q), min(u[0] for u in q), max(u[0] for u in q)
            for k in range(1, 5):
                p.line("front", [(x0, y0 + (y1 - y0) * k / 5), (x1, y0 + (y1 - y0) * k / 5)], 0.006, (40, 42, 46), 165)
        p.poly("front", [(0, plate[0] - 0.055), (0.26, plate[0] - 0.055), (0.26, plate[0] + 0.055), (0, plate[0] + 0.055)], (222, 224, 214), 180, 120, 0)
        # the tail
        p.poly("rear", tail, (34, 4, 8), 110, 18, 50, (30, 1, 3))
        lo_, hi_ = np.min(tail, 0), np.max(tail, 0); m = (lo_[1] + hi_[1]) / 2
        if tail_line:
            p.poly("rear", [(lo_[0] + 0.02, m - 0.016), (hi_[0] - 0.015, m - 0.012), (hi_[0] - 0.015, m + 0.022), (lo_[0] + 0.02, m + 0.016)], (210, 14, 24), 165, 14, 40, (255, 26, 38))
        else:
            q0 = np.mean(tail, 0); p.poly("rear", [q0 + (np.array(q) - q0) * [0.72, 0.84] for q in tail], (210, 14, 24), 165, 14, 40, (200, 16, 26))
        p.line("rear", [(lo_[0] + 0.02, lo_[1] + 0.012), (hi_[0] - 0.02, lo_[1] + 0.014)], 0.011, (240, 240, 240), 150)
        p.poly("rear", [(0, plate[1] - 0.055), (0.26, plate[1] - 0.055), (0.26, plate[1] + 0.055), (0, plate[1] + 0.055)], (222, 224, 214), 180, 120, 0)
        y = form["low"][0][1]
        p.poly("rear", soft([(0, 0.1), (0.40 * W, 0.1), (0.43 * W, y + 0.02), (0.36 * W, diffuser), (0, diffuser)]), (14, 14, 16), 90, 150, 20)
        for k in range(1, 5):
            p.line("rear", [(k * 0.13, 0.12), (k * 0.13, diffuser - 0.03)], 0.014, (34, 35, 38), 190)
        p.letters("front", brand[0], 0.0, plate[0], 0.05, (20, 24, 30)); p.letters("rear", brand[1], 0.0, plate[1], 0.07, (20, 24, 30)); p.letters("rear", brand[2], 0.0, name_y, 0.042, (196, 200, 206))
    cuts = [cut("side", "glass", w) for w in win] + [cut("top", "glass", screen), cut("rear", "glass", back[1], **back[0]) if isinstance(back, tuple) else cut("top", "glass", back)] + ([cut("top", "glass", roof)] if roof else [])
    cuts += [cut("front", "lamp", lamp, deep=0.05, **({"reach": 0.45} if H > 1.7 else {})), cut("rear", "lamp", tail, deep=0.03, **({"reach": 0.16} if o.get("bed") else {}))] + [cut("front", "vent", q, deep=0.06) for q in [low, *intake] + ([grille] if grille else [])]
    if side_vent:
        cuts.append(cut("side", "vent", side_vent, deep=0.06))
    def more(part, tube, ball, solid, slab, onto):
        out = []
        for x, r in pipes or []:
            y = form["low"][0][1] * 0.45 + diffuser * 0.55; z = onto("rear", [(x, y)])[0, 2]
            for s in (1, -1):
                t = np.linspace(0, 2 * np.pi, 21); ring = np.stack([s * x + np.cos(t) * r, y + np.sin(t) * r * 0.8, np.full(21, z - 0.012)], 1)
                out.append(part(*tube(ring, np.full(21, 0.009), 6), (0.42, 0.43, 0.46), 0.22, 1.0))
                v, i = tube([[s * x, y, z + 0.09], [s * x, y, z - 0.006]], [[r, r * 0.8], [r, r * 0.8]], 16); out.append(part(v, i, (0.004, 0.004, 0.004), 0.9, 0))
        if o_more:
            out += o_more(part, tube, ball, solid, slab, onto)
        return out
    o_more = o.pop("more", None)
    car(name, L, W, H, axle, R, form, style, cuts, more=more, **o)


def sedan():
    """NOVA MOTORS SIRIUS: what most people drive."""
    L, W, H, axle, R, b = 4.78, 1.86, 1.45, 1.41, 0.345, 0.94
    form = {"belt": b, "lean": 0.36, "flare": 0.028, "haunch": 0.03, "fold": 0.055, "scoop": 0.03, "crown": 0.07, "hood": 0.006, "edge": 0.08, "sweep": 0.30, "sweepb": 0.20, "arc": 0.05, "rail": 0.10,
            "plan": [(-L / 2, 0.90), (-1.9, 0.965), (-0.6, 0.985), (0.8, 0.975), (1.6, 0.97), (2.1, 0.93), (L / 2, 0.87)],
            "side": [(0.14, -0.085), (0.28, -0.04), (0.48, -0.006), (0.66, 0.0), (0.82, -0.014), (1.0, -0.055), (1.15, -0.1)],
            "crease": [(-L / 2, 0.84), (-1.4, 0.82), (0, 0.79), (1.6, 0.74), (L / 2, 0.68)],
            "deck": [(-L / 2, 0.985), (-2.15, 1.035), (-1.75, 1.04), (-0.6, 0.97), (0.8, 0.985), (1.2, 0.965), (1.65, 0.925), (2.05, 0.865), (2.28, 0.79), (L / 2, 0.72)],
            "fender": [(-L / 2, 0), (-1.4, 0.012), (0, 0), (0.9, 0.01), (1.5, 0.026), (2.0, 0.018), (L / 2, 0)],
            "nose": [(0.1, L / 2 - 0.14), (0.24, L / 2 - 0.03), (0.42, L / 2), (0.62, L / 2 - 0.02), (0.76, L / 2 - 0.05), (0.9, L / 2 - 0.2)],
            "tail": [(0.1, L / 2 - 0.2), (0.3, L / 2 - 0.05), (0.55, L / 2), (0.85, L / 2 - 0.04), (1.0, L / 2 - 0.02), (1.1, L / 2 - 0.08)],
            "low": [(-L / 2, 0.25), (-1.9, 0.2), (0, 0.17), (1.9, 0.175), (L / 2, 0.22)],
            "roof": [(-L / 2, 0.8), (-1.95, 0.96), (-1.55, 1.13), (-1.05, 1.335), (-0.45, 1.44), (0.05, 1.45), (0.45, 1.385), (0.9, 1.17), (1.32, 0.93), (1.6, 0.76)],
            "cab": [(-2.0, 0.66), (-1.5, 0.78), (-0.8, 0.865), (0.2, 0.885), (0.9, 0.85), (1.35, 0.74)]}
    build("sedan", ("NOVA", "NEB 704", "N O V A   S I R I U S"), L, W, H, axle, R, form,
          [[(0.94, b + 0.055), (0.46, 1.275), (0.05, 1.345), (-0.08, 1.348), (-0.13, b + 0.06)], [(-0.19, b + 0.06), (-0.14, 1.348), (-0.5, 1.33), (-0.92, 1.235), (-1.08, b + 0.085)], [(-1.13, b + 0.09), (-0.98, 1.215), (-1.18, 1.14), (-1.42, b + 0.105)]],
          [(1.2, 0), (1.1, 0.60), (0.50, 0.49), (0.54, 0)], [(-1.02, 0), (-1.0, 0.46), (-1.62, 0.52), (-1.72, 0)],
          [[(1.04, b), (1.0, 0.33), (-0.16, 0.33), (-0.16, b)], [(-0.16, b), (-0.16, 0.33), (-0.84, 0.33), (-1.02, 0.66), (-1.08, b)]],
          [(0.27 * W, 0.655), (0.445 * W, 0.685), (0.44 * W, 0.765), (0.36 * W, 0.765), (0.28 * W, 0.725)], [(0.20 * W, 0.80), (0.46 * W, 0.80), (0.46 * W, 0.90), (0.20 * W, 0.885)], [(0, 0.215), (0.30 * W, 0.215), (0.38 * W, 0.27), (0.35 * W, 0.34), (0, 0.335)],
          grille=[(0, 0.52), (0.19 * W, 0.53), (0.235 * W, 0.66), (0.22 * W, 0.725), (0, 0.735)], hood=[(1.34, 0), (1.3, 0.66), (1.8, 0.70), (2.1, 0.62), (2.2, 0)], boot=[(-1.84, 0), (-1.8, 0.62), (-2.2, 0.62)], plate=(0.43, 0.62), name_y=0.845, line=[(0.98, b + 0.018), (-1.45, b + 0.07)], diffuser=0.38, pipes=[(0.56, 0.05)], mirror=(0.74, 1.04), dash=(0.76, 0.92), seat=0.5, rows=(-0.05, -0.86))


def coupe():
    """KESTREL MERLIN: a long nose and a short tail."""
    L, W, H, axle, R, b = 4.56, 1.94, 1.28, 1.34, 0.355, 0.85
    form = {"belt": b, "lean": 0.46, "flare": 0.045, "haunch": 0.075, "fold": 0.06, "scoop": 0.05, "crown": 0.075, "hood": 0.014, "edge": 0.085, "sweep": 0.42, "sweepb": 0.24, "arc": 0.06, "rail": 0.10,
            "plan": [(-L / 2, 0.90), (-1.8, 0.965), (-1.2, 0.985), (-0.2, 0.935), (0.8, 0.945), (1.5, 0.97), (2.0, 0.91), (L / 2, 0.83)],
            "side": [(0.12, -0.08), (0.26, -0.035), (0.46, -0.004), (0.62, 0.0), (0.78, -0.02), (0.95, -0.07), (1.1, -0.13)],
            "crease": [(-L / 2, 0.80), (-1.3, 0.77), (0, 0.68), (1.5, 0.66), (L / 2, 0.58)],
            "deck": [(-L / 2, 0.93), (-2.05, 0.985), (-1.6, 0.985), (-0.6, 0.90), (0.5, 0.90), (1.0, 0.88), (1.5, 0.83), (1.9, 0.75), (2.12, 0.67), (L / 2, 0.58)],
            "fender": [(-L / 2, 0), (-1.35, 0.045), (-0.3, 0), (0.7, 0.01), (1.4, 0.062), (1.9, 0.035), (L / 2, 0)],
            "nose": [(0.1, L / 2 - 0.10), (0.2, L / 2), (0.36, L / 2 + 0.0), (0.52, L / 2 - 0.05), (0.64, L / 2 - 0.13), (0.8, L / 2 - 0.34)],
            "tail": [(0.1, L / 2 - 0.24), (0.3, L / 2 - 0.08), (0.55, L / 2 - 0.02), (0.8, L / 2 - 0.05), (0.94, L / 2 + 0.01), (1.05, L / 2 - 0.05)],
            "low": [(-L / 2, 0.24), (-1.8, 0.17), (0, 0.125), (1.8, 0.13), (L / 2, 0.16)],
            "roof": [(-L / 2, 0.75), (-1.95, 0.955), (-1.5, 1.08), (-0.95, 1.215), (-0.4, 1.278), (0.0, 1.27), (0.4, 1.17), (0.8, 0.99), (1.1, 0.82), (1.4, 0.65)],
            "cab": [(-2.0, 0.54), (-1.5, 0.66), (-0.8, 0.79), (0.0, 0.85), (0.6, 0.83), (1.1, 0.72)]}
    build("coupe", ("KESTREL", "FLY 22", "K E S T R E L"), L, W, H, axle, R, form,
          [[(0.66, b + 0.055), (0.24, 1.10), (-0.1, 1.175), (-0.42, 1.18), (-0.9, 1.095), (-1.22, b + 0.145), (-0.95, b + 0.10)]],
          [(0.98, 0), (0.88, 0.58), (0.18, 0.46), (0.22, 0)], [(-0.72, 0), (-0.70, 0.40), (-1.55, 0.40), (-1.62, 0)],
          [[(0.78, b - 0.01), (0.80, 0.27), (-0.48, 0.27), (-0.62, 0.56), (-0.54, b + 0.03)]],
          [(0.25 * W, 0.535), (0.42 * W, 0.575), (0.435 * W, 0.655), (0.38 * W, 0.655), (0.26 * W, 0.575)], [(0.05 * W, 0.78), (0.46 * W, 0.775), (0.46 * W, 0.845), (0.05 * W, 0.842)], [(0, 0.19), (0.30 * W, 0.19), (0.26 * W, 0.40), (0, 0.42)],
          intake=[[(0.335 * W, 0.20), (0.44 * W, 0.25), (0.43 * W, 0.38), (0.325 * W, 0.36)]], drl=[[(0.28 * W, 0.57), (0.40 * W, 0.598), (0.405 * W, 0.62), (0.28 * W, 0.588)], [(0.30 * W, 0.60), (0.345 * W, 0.612), (0.345 * W, 0.638), (0.33 * W, 0.632)]],
          hood=[(1.06, 0), (1.0, 0.62), (1.7, 0.66), (1.98, 0.54), (2.06, 0)], boot=[(-1.72, 0), (-1.7, 0.50), (-2.1, 0.62)], plate=(0.47, 0.60), name_y=0.725, flush=True, diffuser=0.42, pipes=[(0.50, 0.055), (0.64, 0.055)], side_vent=[(-0.66, 0.62), (-0.96, 0.66), (-0.92, 0.44), (-0.66, 0.46)], mirror=(0.48, 0.96), dash=(0.52, 0.80), seat=0.40, rows=(-0.25, -0.9), black_mirror=True, sporty=True, size=2048)


def hyper():
    """KESTREL TALON: low, wide and in a hurry."""
    L, W, H, axle, R, b = 4.62, 2.04, 1.14, 1.38, 0.365, 0.76
    form = {"belt": b, "lean": 0.50, "flare": 0.05, "haunch": 0.085, "fold": 0.07, "scoop": 0.085, "crown": 0.08, "hood": 0.02, "edge": 0.07, "sweep": 0.32, "sweepb": 0.20, "arc": 0.07, "rail": 0.11,
            "plan": [(-L / 2, 0.93), (-1.8, 0.985), (-1.2, 0.985), (-0.2, 0.90), (0.7, 0.945), (1.4, 0.99), (1.95, 0.965), (L / 2, 0.90)],
            "side": [(0.10, -0.07), (0.24, -0.02), (0.42, 0.0), (0.58, -0.002), (0.74, -0.03), (0.9, -0.085), (1.05, -0.15)],
            "crease": [(-L / 2, 0.78), (-1.3, 0.74), (0, 0.58), (1.5, 0.58), (L / 2, 0.50)],
            "deck": [(-L / 2, 0.90), (-2.1, 0.955), (-1.5, 0.95), (-0.7, 0.86), (0.3, 0.80), (0.9, 0.775), (1.4, 0.735), (1.85, 0.64), (2.1, 0.54), (L / 2, 0.44)],
            "fender": [(-L / 2, 0), (-1.35, 0.055), (-0.3, 0), (0.7, 0.012), (1.35, 0.125), (1.9, 0.06), (L / 2, 0)],
            "nose": [(0.08, L / 2), (0.16, L / 2 + 0.03), (0.26, L / 2 - 0.02), (0.40, L / 2 - 0.12), (0.52, L / 2 - 0.24), (0.7, L / 2 - 0.5)],
            "tail": [(0.1, L / 2 - 0.34), (0.3, L / 2 - 0.14), (0.5, L / 2 - 0.07), (0.72, L / 2 - 0.06), (0.9, L / 2 + 0.01), (1.0, L / 2 - 0.04)],
            "low": [(-L / 2, 0.24), (-1.9, 0.15), (0, 0.10), (1.9, 0.10), (L / 2, 0.11)],
            "roof": [(-L / 2, 0.6), (-1.95, 0.88), (-1.4, 1.0), (-0.85, 1.09), (-0.35, 1.138), (0.05, 1.128), (0.45, 1.03), (0.9, 0.85), (1.25, 0.69), (1.5, 0.55)],
            "cab": [(-2.0, 0.34), (-1.4, 0.50), (-0.7, 0.70), (0.0, 0.79), (0.6, 0.76), (1.25, 0.60)]}
    wingcol = (0.010, 0.010, 0.012)
    def wing(part, tube, ball, solid, slab, onto):
        out = [solid(lambda P: slab(tilt(P, (0, 1.06, -2.12), 0.10 + 0.0), (0, 0, 0), (0.86, 0.011, 0.15), 0.01), (-0.9, 0.98, -2.34), (0.9, 1.14, -1.9), 0.02, wingcol, 0.3, 0.2, 0, 900)]
        for x in (-0.5, 0.5):
            out.append(solid(lambda P, x=x: slab(P, (x, 0.98, -2.06), (0.011, 0.10, 0.08), 0.008), (x - 0.04, 0.85, -2.18), (x + 0.04, 1.1, -1.94), 0.016, wingcol, 0.3, 0.2, 0, 160))
        for x in (-0.86, 0.86):
            out.append(solid(lambda P, x=x: slab(P, (x, 1.045, -2.12), (0.009, 0.06, 0.17), 0.008), (x - 0.04, 0.96, -2.32), (x + 0.04, 1.13, -1.92), 0.016, wingcol, 0.3, 0.2, 0, 160))
        return out
    build("hyper", ("TALON", "MACH 3", "K E S T R E L   T A L O N"), L, W, H, axle, R, form,
          [[(0.80, b + 0.05), (0.42, 0.945), (0.06, 1.04), (-0.3, 1.055), (-0.62, 1.0), (-0.74, b + 0.12)]],
          [(1.14, 0), (1.0, 0.56), (0.18, 0.42), (0.20, 0)], [(-0.70, 0), (-0.70, 0.34), (-1.5, 0.26), (-1.55, 0)],
          [[(0.86, b - 0.04), (0.84, 0.25), (-0.42, 0.25), (-0.58, 0.52), (-0.46, b + 0.04)]],
          [(0.22 * W, 0.385), (0.375 * W, 0.47), (0.40 * W, 0.56), (0.37 * W, 0.55), (0.23 * W, 0.425)], [(0.06 * W, 0.71), (0.465 * W, 0.715), (0.465 * W, 0.775), (0.06 * W, 0.765)], [(0, 0.15), (0.20 * W, 0.15), (0.17 * W, 0.28), (0, 0.29)],
          intake=[[(0.25 * W, 0.16), (0.44 * W, 0.18), (0.42 * W, 0.34), (0.29 * W, 0.31)]], drl=[[(0.24 * W, 0.405), (0.37 * W, 0.48), (0.38 * W, 0.505), (0.24 * W, 0.424)], [(0.32 * W, 0.47), (0.36 * W, 0.495), (0.375 * W, 0.54), (0.355 * W, 0.53)]],
          hood=[(1.22, 0), (1.12, 0.5), (1.65, 0.50), (1.9, 0.32), (1.95, 0)], plate=(0.10, 0.56), name_y=0.645, flush=True, handles=False, diffuser=0.44, pipes=[(0.10, 0.06)], side_vent=[(-0.52, 0.60), (-1.0, 0.70), (-0.92, 0.36), (-0.56, 0.34)], louvres=[[(-1.62 - k * 0.09, 0), (-1.62 - k * 0.09, 0.36), (-1.665 - k * 0.09, 0.36), (-1.665 - k * 0.09, 0)] for k in range(5)],
          mirror=(0.60, 0.86), dash=(0.62, 0.70), seat=0.30, rows=(-0.18, -0.55), black_mirror=True, sporty=True, size=2048, more=wing)


def boxy(name, L, W, H, axle, R, b, top, deck, cab, **o):
    form = {"belt": b, "lean": 0.24, "flare": 0.045, "haunch": 0.045, "fold": 0.04, "scoop": 0.03, "crown": 0.05, "hood": 0.016, "edge": 0.07, "sweep": 0.20, "sweepb": 0.12, "arc": 0.045, "rail": 0.09,
            "plan": [(-L / 2, 0.95), (-1.9, 0.985), (0, 0.985), (1.6, 0.98), (2.2, 0.955), (L / 2, 0.91)],
            "side": [(0.3, -0.07), (0.44, -0.03), (0.6, -0.004), (0.8, 0.0), (1.0, -0.012), (1.2, -0.05), (1.35, -0.09)],
            "crease": [(-L / 2, 1.0), (0, 0.97), (L / 2, 0.92)], "deck": deck,
            "fender": [(-L / 2, 0), (-1.5, 0.006), (0, 0), (1.0, 0.01), (1.6, 0.03), (2.2, 0.02), (L / 2, 0)],
            "nose": [(0.3, L / 2 - 0.12), (0.45, L / 2), (0.62, L / 2), (0.75, L / 2 - 0.05), (1.0, L / 2 - 0.07), (1.2, L / 2 - 0.22)],
            "tail": [(0.3, L / 2 - 0.1), (0.5, L / 2), (0.7, L / 2), (0.8, L / 2 - 0.04), (1.1, L / 2 - 0.05), (1.3, L / 2 - 0.1)],
            "low": [(-L / 2, 0.46), (-2.0, 0.36), (0, 0.33), (2.0, 0.34), (L / 2, 0.42)], "roof": top, "cab": cab, **o.pop("form", {})}
    build(name, o.pop("brand"), L, W, H, axle, R, form, lamp=[(0.28 * W, b - 0.25), (0.455 * W, b - 0.24), (0.455 * W, b - 0.11), (0.28 * W, b - 0.12)], low=[(0, 0.46), (0.36 * W, 0.46), (0.38 * W, 0.56), (0, 0.56)],
          grille=[(0, b - 0.34), (0.245 * W, b - 0.33), (0.255 * W, b - 0.10), (0, b - 0.09)], bars=4, hood=[(1.3, 0), (1.26, 0.72), (2.0, 0.76), (L / 2 - 0.26, 0.70), (L / 2 - 0.2, 0)], plate=(0.66, 0.66), diffuser=0.52, mirror=(0.82, b + 0.13), dash=(0.78, b - 0.03), **o)


def rack(z0, z1, y, x, bars=()):
    def more(part, tube, ball, solid, slab, onto):
        out = []
        for s in (-1, 1):
            out.append(part(*tube([[s * x, y - 0.05, z0], [s * x, y, z0 + 0.1], [s * x, y + 0.01, (z0 + z1) / 2], [s * x, y, z1 - 0.1], [s * x, y - 0.06, z1]], np.full(5, 0.017), 8), (0.03, 0.03, 0.033), 0.4, 0.6))
        return out
    return more


def pickup():
    """IRON MESA HAULER."""
    L, b = 5.35, 1.15
    def bars(part, tube, ball, solid, slab, onto):
        arch = [[-0.74, 1.13, -0.98], [-0.72, 1.62, -1.02], [-0.58, 1.80, -1.04], [0, 1.82, -1.05], [0.58, 1.80, -1.04], [0.72, 1.62, -1.02], [0.74, 1.13, -0.98]]
        out = [part(*tube(arch, np.full(7, 0.032), 10), (0.02, 0.02, 0.022), 0.35, 0.5)]
        for x in (-0.45, -0.15, 0.15, 0.45):
            out.append(part(*tube([[x, 1.87, -1.0], [x, 1.87, -0.93]], [0.055, 0.06], 14), (0.02, 0.02, 0.02), 0.3, 0.5))
            v, i, _ = ball(np.array([x, 1.87, -0.93]), np.array([0.05, 0.05, 0.012]), None, 14, 8); out.append(part(v, i, (1.0, 0.93, 0.78), 0.2, 0, 0.8))
        return out
    boxy("pickup", L, 1.98, 1.84, 1.66, 0.42, b, [(-L / 2, 0.7), (-1.05, 0.9), (-0.92, 1.3), (-0.78, 1.74), (-0.5, 1.82), (0.1, 1.835), (0.5, 1.74), (0.95, 1.42), (1.35, 1.1), (1.6, 0.9)],
         [(-L / 2, 1.17), (-1.0, 1.18), (0.9, 1.19), (1.3, 1.18), (1.8, 1.15), (2.3, 1.09), (L / 2, 0.98)], [(-1.1, 0.90), (0.2, 0.90), (1.0, 0.87), (1.5, 0.80)],
         brand=("MESA", "DUST 9", "I R O N   M E S A"), win=[[(0.98, b + 0.065), (0.52, 1.61), (0.14, 1.70), (0.05, 1.70), (0.02, b + 0.065)], [(-0.04, b + 0.065), (-0.01, 1.70), (-0.56, 1.69), (-0.66, b + 0.065)]], screen=[(1.24, 0), (1.18, 0.70), (0.54, 0.60), (0.57, 0)], back=({"start": -1.3, "reach": 2.1}, [(0, 1.27), (0.64, 1.27), (0.56, 1.66), (0, 1.69)]),
         doors=[[(1.1, b), (1.06, 0.48), (0.0, 0.48), (0.0, b)], [(0.0, b), (0.0, 0.48), (-0.76, 0.48), (-0.76, b)]], tail=[(0.418 * 1.98, 0.78), (0.462 * 1.98, 0.78), (0.462 * 1.98, 1.08), (0.418 * 1.98, 1.08)], tail_line=False, want=(20000, 5600, 1400), name_y=0.95, bed=(-2.47, -1.1, 0.74), seat=0.78, rows=(0.0, -0.5), more=bars)


def agent():
    """IRON MESA RANGE: the one the agents drive too."""
    L, b = 5.1, 1.10
    boxy("suv", L, 2.02, 1.86, 1.52, 0.42, b, [(-L / 2, 1.0), (-2.44, 1.3), (-2.28, 1.66), (-2.0, 1.79), (-1.2, 1.85), (0.0, 1.86), (0.5, 1.76), (0.95, 1.42), (1.35, 1.07), (1.6, 0.85)],
         [(-L / 2, 1.1), (-1.0, 1.13), (0.9, 1.14), (1.3, 1.13), (1.8, 1.10), (2.2, 1.03), (L / 2, 0.92)], [(-2.5, 0.82), (-1.5, 0.88), (0.2, 0.90), (1.0, 0.87), (1.5, 0.80)],
         form={"tail": [(0.3, L / 2 - 0.1), (0.5, L / 2), (0.7, L / 2), (0.8, L / 2 - 0.04), (1.1, L / 2 - 0.05), (1.3, L / 2 - 0.1)]},
         brand=("MESA", "AREA 51", "I R O N   M E S A"), win=[[(0.98, b + 0.06), (0.52, 1.61), (0.16, 1.715), (0.06, 1.72), (0.02, b + 0.06)], [(-0.05, b + 0.06), (-0.01, 1.72), (-0.88, 1.72), (-0.93, b + 0.06)], [(-1.0, b + 0.06), (-0.96, 1.72), (-1.75, 1.685), (-2.08, b + 0.08)]], screen=[(1.24, 0), (1.18, 0.72), (0.54, 0.60), (0.57, 0)], back=({"reach": 0.6}, [(0, 1.20), (0.63, 1.20), (0.53, 1.62), (0, 1.66)]), roof=[(0.34, 0), (0.32, 0.5), (-0.62, 0.5), (-0.64, 0)],
         doors=[[(1.1, b), (1.06, 0.47), (-0.02, 0.47), (-0.02, b)], [(-0.02, b), (-0.02, 0.47), (-0.76, 0.47), (-0.96, 0.82), (-0.97, b)]], tail=[(0.36 * 2.02, 0.90), (0.475 * 2.02, 0.90), (0.475 * 2.02, 1.07), (0.36 * 2.02, 1.07)], name_y=0.92, seat=0.74, rows=(0.0, -0.95), more=rack(-1.75, 0.3, 1.855, 0.66), pipes=[(0.62, 0.05)])


def mini():
    """QUARK: a small electric car for short streets."""
    L, W, H, axle, R, b = 3.74, 1.76, 1.52, 1.22, 0.335, 0.94
    form = {"belt": b, "lean": 0.24, "flare": 0.05, "haunch": 0.055, "fold": 0.035, "scoop": 0.03, "crown": 0.09, "hood": 0.0, "edge": 0.11, "sweep": 0.26, "sweepb": 0.18, "arc": 0.05, "rail": 0.11,
            "plan": [(-L / 2, 0.90), (-1.4, 0.97), (0, 0.985), (1.0, 0.975), (1.5, 0.93), (L / 2, 0.86)],
            "side": [(0.14, -0.09), (0.28, -0.04), (0.48, -0.004), (0.66, 0.0), (0.84, -0.018), (1.0, -0.06), (1.15, -0.11)],
            "crease": [(-L / 2, 0.84), (0, 0.80), (L / 2, 0.74)], "deck": [(-L / 2, 0.97), (-1.3, 1.0), (0, 0.98), (0.8, 1.0), (1.15, 0.985), (1.5, 0.925), (1.7, 0.85), (L / 2, 0.77)],
            "fender": [(-L / 2, 0), (0.6, 0.0), (1.2, 0.035), (1.6, 0.02), (L / 2, 0)],
            "nose": [(0.1, L / 2 - 0.12), (0.26, L / 2 - 0.01), (0.5, L / 2), (0.7, L / 2 - 0.02), (0.84, L / 2 - 0.08), (1.0, L / 2 - 0.24)],
            "tail": [(0.1, L / 2 - 0.14), (0.3, L / 2), (0.6, L / 2), (0.9, L / 2 - 0.07), (1.05, L / 2 - 0.12)], "low": [(-L / 2, 0.3), (-1.4, 0.2), (0, 0.17), (1.4, 0.175), (L / 2, 0.24)],
            "roof": [(-L / 2, 0.85), (-1.76, 1.08), (-1.58, 1.35), (-1.3, 1.46), (-0.6, 1.515), (0.0, 1.515), (0.45, 1.41), (0.85, 1.16), (1.2, 0.9), (1.4, 0.75)], "cab": [(-1.8, 0.78), (-1.0, 0.875), (0.2, 0.89), (0.8, 0.86), (1.25, 0.76)]}
    t = np.linspace(0, 2 * np.pi, 27)[:-1]; ring = lambda x, y, r: [(x + np.cos(u) * r, y + np.sin(u) * r) for u in t]
    x, y = 0.345 * W, 0.705
    build("mini", ("QUARK", "UP 2 U", "Q U A R K"), L, W, H, axle, R, form, [[(0.86, b + 0.06), (0.44, 1.30), (0.1, 1.405), (-0.30, 1.42), (-0.36, b + 0.06)], [(-0.43, b + 0.06), (-0.38, 1.42), (-0.95, 1.40), (-1.30, 1.34), (-1.42, b + 0.12)]], [(1.12, 0), (1.04, 0.60), (0.46, 0.49), (0.49, 0)], ({"reach": 0.6}, [(0, 1.03), (0.54, 1.05), (0.46, 1.34), (0, 1.38)]),
          [[(0.96, b), (0.86, 0.33), (-0.40, 0.33), (-0.40, b)]], ring(x, y, 0.10), ring(0.37 * W, 0.80, 0.085), [(0, 0.23), (0.28 * W, 0.24), (0.33 * W, 0.34), (0.28 * W, 0.40), (0, 0.40)], roof=[(0.30, 0), (0.28, 0.46), (-1.1, 0.45), (-1.14, 0)],
          drl=[[(x + np.cos(u) * 0.084, y + np.sin(u) * 0.084) for u in t] + [(x + np.cos(u) * 0.062, y + np.sin(u) * 0.062) for u in t[::-1]], ring(x, y, 0.034)], hood=[(1.2, 0), (1.14, 0.62), (1.45, 0.62), (1.62, 0)], plate=(0.50, 0.58), name_y=0.74, flush=True, tail_line=False, diffuser=0.36, mirror=(0.66, 1.05), dash=(0.68, 0.92), seat=0.52, rows=(-0.1, -0.85))


def head(cx, cy, w):
    """Half of the Alienbook face; the drawings of front and top are mirrored, so it comes out whole."""
    return [(cx, cy - 1.05 * w), (cx + 0.34 * w, cy - 0.74 * w), (cx + 0.72 * w, cy - 0.1 * w), (cx + 0.8 * w, cy + 0.42 * w), (cx + 0.56 * w, cy + 0.86 * w), (cx, cy + 1.05 * w)]


def smooth_sides(p, yt, L, W, b, axle, R, win, screen, back, doors, roof):
    for w in win:
        p.glass("side", w)
    if screen:
        p.glass("top", screen); p.glass("top", back)
    if roof:
        p.poly("top", soft(roof), (9, 12, 16), 124, 12, 60)
    for d in doors:
        p.line("side", d, 0.010)
        a, y = min(q[0] for q in d) + 0.1, b - 0.12
        p.line("side", [(a, y), (a + 0.2, y), (a + 0.2, y + 0.026), (a, y + 0.026)], 0.007, (60, 62, 66), 100, True)      # flush handles
    p.poly("side", [(-axle + R + 0.1, 0.27), (axle - R - 0.1, 0.27), (axle - R - 0.1, 0.13), (-axle + R + 0.1, 0.13)], (16, 16, 18), 96, 150, 20)
    p.poly("side", [(-axle + R + 0.16, 0.285), (axle - R - 0.16, 0.285), (axle - R - 0.16, 0.272), (-axle + R + 0.16, 0.272)], (211, 248, 43), 128, 60, 0, (120, 146, 20))


def one():
    """ALIENBOOK ONE: a quiet electric car in one long line, with a roof of glass."""
    L, W, H, axle, R, b = 4.96, 1.97, 1.42, 1.48, 0.365, 0.90
    form = {
        "belt": b, "lean": 0.40, "flare": 0.030, "haunch": 0.045, "fold": 0.05, "scoop": 0.03, "crown": 0.075, "hood": 0.007, "edge": 0.085, "sweep": 0.36, "sweepb": 0.24, "arc": 0.06, "rail": 0.10,
        "plan": [(-L / 2, 0.90), (-2.0, 0.955), (-1.2, 0.985), (-0.3, 0.96), (0.7, 0.962), (1.5, 0.975), (2.1, 0.93), (L / 2, 0.86)],
        "side": [(0.14, -0.085), (0.28, -0.042), (0.48, -0.008), (0.64, 0.0), (0.78, -0.012), (0.95, -0.05), (1.1, -0.1)],
        "crease": [(-L / 2, 0.80), (-1.4, 0.775), (0, 0.72), (1.6, 0.68), (L / 2, 0.62)],
        "deck": [(-L / 2, 0.955), (-2.25, 0.985), (-1.7, 0.985), (-0.6, 0.94), (0.8, 0.955), (1.25, 0.925), (1.7, 0.855), (2.1, 0.765), (2.35, 0.685), (L / 2, 0.61)],
        "fender": [(-L / 2, 0.0), (-1.5, 0.022), (0, 0.0), (0.9, 0.012), (1.5, 0.05), (2.1, 0.028), (L / 2, 0.0)],
        "nose": [(0.1, L / 2 - 0.16), (0.24, L / 2 - 0.045), (0.42, L / 2), (0.56, L / 2 - 0.012), (0.66, L / 2 - 0.07), (0.8, L / 2 - 0.26)],
        "tail": [(0.1, L / 2 - 0.22), (0.3, L / 2 - 0.06), (0.55, L / 2), (0.8, L / 2 - 0.03), (0.93, L / 2 + 0.0), (1.05, L / 2 - 0.05)],
        "low": [(-L / 2, 0.26), (-2.0, 0.19), (0, 0.15), (2.0, 0.155), (L / 2, 0.2)],
        "roof": [(-L / 2, 0.88), (-2.25, 0.965), (-1.75, 1.115), (-1.1, 1.30), (-0.4, 1.408), (0.1, 1.418), (0.5, 1.35), (0.95, 1.14), (1.4, 0.90), (1.7, 0.72)],
        "cab": [(-2.3, 0.56), (-1.7, 0.70), (-0.9, 0.845), (0.2, 0.875), (0.9, 0.845), (1.4, 0.72)],
    }
    win = [[(1.0, b + 0.055), (0.50, 1.245), (0.05, 1.315), (-0.09, 1.318), (-0.14, b + 0.06)], [(-0.2, b + 0.06), (-0.15, 1.318), (-0.55, 1.295), (-1.05, 1.18), (-1.55, b + 0.125)]]
    screen = [(1.3, 0), (1.2, 0.62), (0.56, 0.50), (0.60, 0)]
    back = [(-0.98, 0), (-0.96, 0.47), (-1.9, 0.45), (-1.98, 0)]
    roof = [(0.46, 0), (0.42, 0.47), (-0.84, 0.46), (-0.86, 0)]
    bar = [(0, 0.578), (0.30 * W, 0.572), (0.43 * W, 0.585), (0.43 * W, 0.640), (0.30 * W, 0.628), (0, 0.622)]
    beam = [(0.24 * W, 0.47), (0.415 * W, 0.485), (0.40 * W, 0.555), (0.25 * W, 0.535)]
    tail = [(0, 0.835), (0.46 * W, 0.825), (0.465 * W, 0.90), (0, 0.895)]
    low = [(0, 0.215), (0.34 * W, 0.215), (0.40 * W, 0.27), (0.36 * W, 0.35), (0, 0.335)]
    def style(p, yt, yl):
        smooth_sides(p, yt, L, W, b, axle, R, [], None, None, [[(1.10, b - 0.005), (1.06, 0.31), (-0.17, 0.31), (-0.17, b)], [(-0.17, b), (-0.17, 0.31), (-0.9, 0.31), (-1.06, 0.62), (-1.12, b)]], None)
        for w in win:
            p.trim("side", w)
        for w in (screen, back, roof):
            p.trim("top", w)
        p.line("side", [(1.12, b + 0.022), (-1.66, b + 0.058)], 0.016, (16, 16, 18), 150)
        p.line("top", [(1.44, 0), (1.40, 0.66), (1.85, 0.69), (2.12, 0.60), (2.2, 0)], 0.009)
        p.line("top", [(-2.06, 0), (-2.04, 0.56), (-2.4, 0.66)], 0.009)
        # the nose: one thin line of light, two clusters, and the face in the middle
        p.poly("front", bar, (14, 15, 17), 110, 25, 60)
        p.poly("front", [(0.075, 0.594), (0.42 * W, 0.598), (0.42 * W, 0.614), (0.075, 0.608)], (240, 246, 250), 150, 15, 60, (240, 250, 255))
        p.poly("front", beam, (16, 17, 20), 110, 25, 70)
        for k in range(3):
            x = (0.268 + k * 0.05) * W
            p.poly("front", [(x, 0.492 + k * 0.004), (x + 0.075, 0.496 + k * 0.004), (x + 0.073, 0.536 + k * 0.004), (x, 0.53 + k * 0.004)], (232, 238, 246), 170, 12, 90, (255, 250, 238))
        p.poly("front", head(0, 0.602, 0.040), (211, 248, 43), 180, 60, 0, (200, 240, 60))
        p.poly("front", [(0.007, 0.592), (0.024, 0.606), (0.025, 0.621), (0.011, 0.614)], (10, 12, 8), 150, 60, 0)
        p.poly("front", low, (10, 10, 11), 80, 150, 20)
        for k in range(5):
            p.line("front", [(0, 0.235 + k * 0.02), (0.36 * W, 0.24 + k * 0.021)], 0.006, (44, 46, 50), 170)
        p.poly("front", [(0, 0.16), (0.42 * W, 0.17), (0.42 * W, 0.195), (0, 0.185)], (16, 16, 18), 128, 110, 30)
        p.line("front", [(0.17 * W, 0.685), (0.19 * W, 0.645)], 0.006)
        p.poly("front", [(0, 0.385), (0.26, 0.385), (0.26, 0.495), (0, 0.495)], (20, 22, 20), 180, 110, 0)
        p.letters("front", "ALIENBOOK", 0.0, 0.44, 0.046, (214, 250, 60))
        # the tail
        p.poly("rear", tail, (26, 4, 7), 110, 20, 50, (26, 1, 2))
        p.poly("rear", [(0.0, 0.855), (0.45 * W, 0.846), (0.455 * W, 0.873), (0.0, 0.872)], (200, 12, 22), 160, 14, 40, (255, 26, 38))
        for k in range(16):
            x = 0.05 + k * 0.053
            p.line("rear", [(x, 0.836), (x, 0.893)], 0.004, (30, 3, 6), 90)
        p.letters("rear", "ALIENBOOK ONE", 0.0, 0.775, 0.040, (196, 200, 206))
        p.poly("rear", [(0, 0.54), (0.26, 0.54), (0.26, 0.65), (0, 0.65)], (222, 224, 214), 180, 120, 0)
        p.letters("rear", "51 ONE", 0.0, 0.595, 0.075, (16, 18, 22))
        p.line("rear", [(0, 0.45), (0.3, 0.45), (0.46 * W, 0.50)], 0.008)
        p.poly("rear", soft([(0, 0.19), (0.37 * W, 0.19), (0.42 * W, 0.28), (0.39 * W, 0.39), (0, 0.375)]), (14, 14, 16), 90, 150, 20)
        for k in range(1, 5):
            p.line("rear", [(k * 0.14, 0.2), (k * 0.14, 0.34)], 0.014, (34, 35, 38), 190)
        p.line("side", [(-2.44, 0.862), (-2.1, 0.866)], 0.024, (200, 12, 22), 160); p.glow("side", [(-2.44, 0.862), (-2.1, 0.866)], 0.024, (255, 26, 38))
    cut = lambda on, k, q, **o: {"on": on, "kind": k, "p": q, **o}
    cuts = [cut("side", "glass", w) for w in win] + [cut("top", "glass", screen), cut("top", "glass", back), cut("top", "glass", roof), cut("front", "lamp", bar, deep=0.03), cut("front", "lamp", beam, deep=0.06), cut("rear", "lamp", tail, deep=0.025), cut("front", "vent", low, deep=0.07)]
    car("one", L, W, H, axle, R, form, style, cuts, size=2048, mirror=(0.80, 1.0), dash=(0.80, 0.88), seat=0.47, rows=(-0.05, -0.85), black_mirror=True)


ALL = {"sedan": sedan, "coupe": coupe, "pickup": pickup, "suv": agent, "one": one, "hyper": hyper, "mini": mini}
if __name__ == "__main__":
    for w in sys.argv[2:] or list(ALL):
        ALL[w]()
