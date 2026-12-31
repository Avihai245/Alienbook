"""Sculpts the cars and ships of Every World from smooth distance fields and paints their details flat, as small GLB files.

  python3 scripts/worlds/cars.py public/games/worlds [name ...]
"""
import json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from shapes import ball, tube
from mh import bumps, raster, webp

OUT = sys.argv[1]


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


def net(f, lo, hi, n):
    """Turns a distance field into an even mesh (surface nets), then slides every point onto the true surface."""
    ax = [np.linspace(lo[k], hi[k], n[k]) for k in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing="ij"), -1)
    D = f(P)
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


def write(path, prims, mats, images):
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
        pos = p["v"].astype("<f4"); n8 = np.zeros((len(pos), 4), "i1"); n8[:, :3] = np.round(p["n"] * 127)
        col = np.full((len(pos), 4), 255, "u1"); col[:, :3] = np.round(p.get("ao", np.ones(len(pos))) * 255)[:, None]
        A = {"POSITION": add(pos, 5126, "VEC3", min=pos.min(0).tolist(), max=pos.max(0).tolist()), "NORMAL": add(n8, 5120, "VEC3", True), "TEXCOORD_0": add(np.round(p["uv"].clip(0, 1) * 65535).astype("<u2"), 5123, "VEC2", True), "COLOR_0": add(col, 5121, "VEC4", True)}
        i = p["i"].reshape(-1, 1)
        out.append({"attributes": A, "indices": add(i.astype("<u4" if len(pos) > 65535 else "<u2"), 5125 if len(pos) > 65535 else 5123, "SCALAR", target=34963), "material": 0})
    ims = [{"bufferView": put(b), "mimeType": "image/webp"} for b in images.values()]
    tx = {k: {"index": i} for i, k in enumerate(images)}
    mat = {"pbrMetallicRoughness": {"baseColorTexture": tx["map"], "metallicRoughnessTexture": tx["orm"]}, "normalTexture": tx["normal"], "emissiveTexture": tx["light"], "emissiveFactor": [1, 1, 1]}
    g = {"asset": {"version": "2.0", "generator": "Alienbook scripts/worlds"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": "body"}], "meshes": [{"primitives": out}], "materials": [mat], "textures": [{"source": i, "sampler": 0, "extensions": {"EXT_texture_webp": {"source": i}}} for i in range(len(ims))], "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}], "images": ims, "extensionsUsed": ["EXT_texture_webp"], "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(buf)}]}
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


def car(name, L, W, H, axle, R, top, low, belt, plan, doors, style, res=0.052, lean=0.42, flare=0.05, fender=0.015, bed=None, mirror=(0.7, 1.03)):
    yt, yl, pl = curve(top), curve(low), curve(plan)
    def f(P):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
        half = W / 2 * pl(z)
        over = np.maximum(0, y - belt)
        wall = half - 0.055 * step(0.35, 0, y - 0.1) * 1.0 - 0.02 * ((y - belt * 0.72) / 0.3) ** 2 * (y < belt) - lean * (np.sqrt(over ** 2 + 0.0025) - 0.05)
        arch = sum(np.exp(-(((z - s * axle) / (R + 0.13)) ** 4)) * np.exp(-(((y - R) / (R + 0.2)) ** 4)) for s in (1, -1))
        wall = wall + flare * arch
        crown = yt(z) - 0.10 * (x / (W / 2)) ** 2.4 - 0.012 * (x / (W / 2)) ** 2
        crown = crown + fender * sum(np.exp(-(((z - s * axle) / (R + 0.2)) ** 4)) for s in (1, -1)) * step(0.4, 0.8, x / (W / 2))
        d = smax(x - wall, y - crown, 0.13)
        d = smax(d, yl(z) - y, 0.09)
        d = smax(d, np.abs(z) - L / 2 + 0.10 * (x / (W / 2)) ** 2.2, 0.16)
        if bed:
            b = np.maximum.reduce([x - W / 2 + 0.17, bed[2] - y, z - bed[1], bed[0] - z])
            d = smax(d, -b, 0.03)
        for s in (1, -1):
            w = np.maximum(np.hypot(y - R, z - s * axle) - R - 0.06, (W / 2 - 0.34) - x)
            d = smax(d, -w, 0.018)
        return d * 0.75
    lo, hi = np.array([-W / 2 - 0.15, 0.05, -L / 2 - 0.1]), np.array([W / 2 + 0.15, H + 0.1, L / 2 + 0.1])
    p = Paint(L, W, H)
    style(p, yt, yl)
    def wall_at(y, z):
        a, b = np.zeros_like(y), np.full_like(y, W)
        for _ in range(24):
            m = (a + b) / 2
            q = m - (W / 2 * pl(z) + flare - 0.055 * step(0.35, 0, y - 0.1) - 0.02 * ((y - belt * 0.72) / 0.3) ** 2)
            a, b = np.where(q < 0, m, a), np.where(q < 0, b, m)
        return a
    def view(n, y):
        """Which drawing a point takes: 0 side, 1 top, 2 front, 3 rear. Screens count as top, noses and tails as front and rear."""
        a = np.abs(n)
        return np.where((a[..., 0] >= a[..., 1] * 0.9) & (a[..., 0] >= a[..., 2]), 0, np.where(a[..., 1] > a[..., 2] * np.where(y > belt + 0.03, 0.4, 1.3), 1, np.where(n[..., 2] > 0, 2, 3)))
    def shape(res):
        n = np.ceil((hi - lo) / res).astype(int) + 1
        n[0] |= 1
        v, nor, F = net(f, lo, hi, n)
        tri = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
        fn = nor[tri].mean(1)
        area = view(fn, v[tri][:, :, 1].mean(1))
        uv = np.stack([np.array(p.px(k, {"side": np.stack([v[:, 2], v[:, 1]], 1), "top": np.stack([v[:, 2], np.abs(v[:, 0])], 1)}.get(k, np.stack([np.abs(v[:, 0]), v[:, 1]], 1)))) / T for k in AREA])
        key = np.stack([tri.reshape(-1), np.repeat(area, 3)], 1)
        k, inv = np.unique(key, axis=0, return_inverse=True)
        y = v[:, 1]
        ao = np.clip(0.42 + 0.58 * step(0.05, 0.62, y), 0, 1) * np.clip(1 - 0.75 * step(0.1, -0.6, nor[:, 1]) * step(0.6, 0.2, y), 0, 1)
        ao = np.where((np.abs(v[:, 0]) < W / 2 - 0.16) & (y < belt * 0.8) & (np.abs(v[:, 2]) < L / 2 - 0.3) & (nor[:, 1] < 0.2), 0.05, ao)
        for s in (1, -1):
            ao = np.where((np.hypot(y - R, v[:, 2] - s * axle) < R + 0.075) & (np.abs(v[:, 0]) < W / 2 + 0.02) & (nor[:, 1] < 0.2) & (np.abs(nor[:, 0]) < 0.8), 0.04, ao)
        if bed:
            ao = np.where((np.abs(v[:, 0]) < W / 2 - 0.15) & (v[:, 2] > bed[0] - 0.02) & (v[:, 2] < bed[1] + 0.02) & (y > bed[2] - 0.05) & (y < belt + 0.2), 0.2, ao)
        return {"v": v[k[:, 0]], "n": nor[k[:, 0]], "uv": uv[k[:, 1], k[:, 0]], "ao": ao[k[:, 0]], "i": inv.reshape(-1, 3)}
    near = shape(res)
    # Which drawing shows is decided for every point of the picture by the way the surface faces, so no edge follows the triangles.
    M = T
    val, hit = raster(near["uv"] * M / M, near["i"], np.concatenate([near["v"], near["n"]], 1)[near["i"]], (M, M))
    P, Nn = val[..., :3], val[..., 3:]
    Nn = Nn / np.maximum(np.linalg.norm(Nn, axis=-1, keepdims=True), 1e-6)
    pick = view(Nn, P[..., 1])
    xy = np.zeros((M, M, 2))
    for k, key in enumerate(AREA):
        m = hit & (pick == k)
        q = P[m]
        c = {"side": np.stack([q[:, 2], q[:, 1]], 1), "top": np.stack([q[:, 2], np.abs(q[:, 0])], 1)}.get(key, np.stack([np.abs(q[:, 0]), q[:, 1]], 1))
        xy[m] = np.array(p.px(key, c)) if len(c) else 0
    xi, yi = np.clip(xy[..., 0].astype(int), 0, T - 1), np.clip(xy[..., 1].astype(int), 0, T - 1)
    # Colours run on past the edge of each piece, so no seam shows.
    known = hit.copy()
    for _ in range(14):
        for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)):
            k2 = np.roll(known, st, ax) & ~known
            xi, yi = np.where(k2, np.roll(xi, st, ax), xi), np.where(k2, np.roll(yi, st, ax), yi)
            known |= k2
    def take(im, blank):
        a = np.asarray(im)
        o = a[yi, xi]
        o = np.where(known if a.ndim == 2 else known[..., None], o, blank).astype("u1")
        o[1600:1700, 1014:1030] = 0 if im is not p.hgt else 128      # a black spot for rubber
        return Image.fromarray(o)
    small = lambda i, s: i.resize((s, s), Image.LANCZOS)
    base = small(take(p.map, 0), 1024)
    h = np.asarray(small(take(p.hgt.filter(ImageFilter.GaussianBlur(1.6)), 128), 1024)) / 255.0
    nm = Image.fromarray(np.round((bumps(h, 2.2) * 0.5 + 0.5) * 255).astype("u1"))
    rg, me = take(p.rgh, 60), take(p.met, 110)
    orm = small(Image.merge("RGB", [take(p.coat, 255), rg, me]), 1024)      # red: where the body colour goes
    # Rubber lips round the wheels, and mirrors.
    extra = []
    dark, white = (1022 / T, 1650 / T), np.array(p.px("side", [(-L / 2 + 0.02, H - 0.02)])[0]) / T
    def add(v, i, uv):
        v = np.asarray(v, float)
        nn = np.zeros_like(v); c = np.cross(v[i[:, 1]] - v[i[:, 0]], v[i[:, 2]] - v[i[:, 0]])
        for k in range(3):
            np.add.at(nn, i[:, k], c)
        extra.append({"v": v, "n": nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9), "uv": np.repeat([uv], len(v), 0), "ao": np.ones(len(v)), "i": i})
    for s in (1, -1):
        for x in (1, -1):
            t = np.linspace(-0.12, np.pi + 0.12, 22)
            y, z = R + np.sin(t) * (R + 0.072), s * axle + np.cos(t) * (R + 0.072)
            v, i = tube(np.stack([x * (wall_at(y, z) - 0.014), y, z], 1), np.stack([np.full(22, 0.034), np.full(22, 0.026)], 1), 7)
            add(v, i, dark)
    mz, my = mirror
    for x in (1, -1):
        v, i, _ = ball(np.array([x * (W / 2 + 0.10), my, mz]), np.array([0.115, 0.075, 0.07]), None, 14, 10); add(v, i, white)
        v, i = tube([[x * (W / 2 - 0.14), my - 0.075, mz + 0.02], [x * (W / 2 + 0.06), my - 0.03, mz]], [0.03, 0.024], 6); add(v, i, dark)
    def join(ps):
        o, b = {k: np.concatenate([q[k] for q in ps]) for k in ("v", "n", "uv", "ao")}, 0
        ii = []
        for q in ps:
            ii.append(q["i"] + b); b += len(q["v"])
        return {**o, "i": np.concatenate(ii)}
    write(f"{OUT}/{name}.glb", [join([near, *extra]), shape(0.125)], None, {"map": webp(base, 86), "normal": webp(nm, 86), "orm": webp(orm, 80), "light": webp(small(take(p.lit.filter(ImageFilter.GaussianBlur(2)), 0), 512), 80)})


def details(p, yt, yl, L, W, belt, axle, R, win, screen, back, doors, lampz, lamp, tail, grille, sporty=False, pillar=()):
    """What every car has: glass, doors, lights, bumpers, handles and a number plate."""
    for w in win:
        p.glass("side", w)
    for z in pillar:
        p.line("side", [(z, belt + 0.02), (z - 0.04, yt(np.array([z]))[0] - 0.09)], 0.05, (12, 12, 14), 110)
    p.glass("top", screen); p.glass("top", back)
    for d in doors:
        p.line("side", d, 0.012)
    for d in doors:                                 # a handle near the back edge of every door
        z0, z1 = min(q[0] for q in d), max(q[0] for q in d)
        a, y = z0 + 0.09, belt - 0.13
        p.poly("side", soft([(a, y), (a + 0.19, y), (a + 0.19, y + 0.03), (a, y + 0.03)]), (190, 192, 196), 225, 40, 240)
    sill = [(-axle + R + 0.1, 0.30), (axle - R - 0.1, 0.30), (axle - R - 0.1, 0.16), (-axle + R + 0.1, 0.16)]
    p.poly("side", sill, (20, 20, 22), 96, 170, 10)
    for s in (1, -1):                               # dark lip round each wheel
        t = np.linspace(-0.25, np.pi + 0.25, 30)
        q = [(s * axle + np.cos(a) * (R + 0.075), R + np.sin(a) * (R + 0.075)) for a in t]
        p.line("side", q, 0.035, (16, 16, 18), 150)
    # bonnet and boot lines
    x = W / 2 * 0.78
    front = max(q[0] for q in screen); rear = min(q[0] for q in back)
    p.line("top", [(front + 0.10, 0), (front + 0.10, x * 0.95), (L / 2 - 0.24, x * 0.9), (L / 2 - 0.16, 0)], 0.011)
    for y0 in (0.25, 0.42):
        p.line("top", [(front + 0.2, W / 2 * y0 * 1.3), (L / 2 - 0.4, W / 2 * y0)], 0.03, None, 146)
    p.line("top", [(rear - 0.08, 0), (rear - 0.08, x * 0.9), (-L / 2 + 0.12, x * 0.86), (-L / 2 + 0.08, 0)], 0.011)
    # front: grille, lamps, lower intake
    p.poly("front", soft(grille), (10, 10, 11), 70, 120, 60)
    y0, y1 = min(q[1] for q in grille), max(q[1] for q in grille); xx = max(q[0] for q in grille)
    for i in range(1, 7):
        y = y0 + (y1 - y0) * i / 7
        p.line("front", [(0, y), (xx * 0.94, y)], 0.008, (120, 122, 126), 180)
    p.poly("front", soft(lamp), (30, 32, 36), 90, 20, 60)
    c = np.mean(lamp, 0)
    p.poly("front", soft([c + (np.array(q) - c) * [0.84, 0.62] for q in lamp]), (235, 240, 246), 150, 15, 120, (255, 244, 222))
    p.poly("front", soft([(0, 0.2), (W / 2 * 0.72, 0.2), (W / 2 * 0.66, 0.36), (0, 0.36)]), (12, 12, 13), 80, 150, 20)
    p.poly("front", [(0, 0.39), (0.26, 0.39), (0.26, 0.49), (0, 0.49)], (225, 225, 215), 190, 130, 0)
    p.poly("side", soft(lampz), (235, 240, 246), 150, 15, 100, (190, 180, 160))
    # rear
    p.poly("rear", soft(tail), (60, 4, 8), 150, 18, 40, (150, 6, 14))
    c = np.mean(tail, 0)
    p.poly("rear", soft([c + (np.array(q) - c) * [0.95, 0.4] for q in tail]), (150, 10, 16), 165, 15, 40, (255, 24, 34))
    p.poly("rear", soft([(0, 0.18), (W / 2 * 0.8, 0.18), (W / 2 * 0.76, 0.36), (0, 0.36)]), (16, 16, 18), 90, 170, 20)
    p.poly("rear", [(0, 0.5), (0.26, 0.5), (0.26, 0.61), (0, 0.61)], (225, 225, 215), 190, 130, 0)
    for k in (0.55,):
        p.poly("rear", soft([(k - 0.09, 0.2), (k + 0.09, 0.2), (k + 0.09, 0.27), (k - 0.09, 0.27)]), (170, 172, 176), 60, 40, 250)


def sedan(name="sedan", L=4.75, W=1.86, H=1.44, axle=1.41, R=0.345, dark=False, up=0.0):
    b = 0.93 + up
    top = [(-L / 2, 0.82 + up), (-2.2, 0.95 + up), (-1.75, 1.03 + up), (-1.15, 1.26 + up), (-0.55, 1.42 + up), (0.1, 1.44 + up), (0.62, 1.30 + up), (1.18, 1.02 + up), (1.55, 0.95 + up), (2.1, 0.82 + up), (L / 2, 0.62 + up)]
    low = [(-L / 2, 0.36), (-1.9, 0.22), (0, 0.18), (1.9, 0.2), (L / 2, 0.3)]
    plan = [(-L / 2, 0.84), (-1.9, 0.955), (-0.6, 1.0), (1.0, 0.995), (1.9, 0.94), (L / 2, 0.76)]
    def style(p, yt, yl):
        win = [[(0.93, b + 0.05), (0.42, 1.30 + up), (0.0, 1.355 + up), (-0.13, b + 0.055)], [(-0.2, b + 0.055), (-0.08, 1.355 + up), (-0.55, 1.335 + up), (-1.02, 1.21 + up), (-1.42, b + 0.075)]]
        door = [[(1.02, b), (0.98, 0.34), (-0.17, 0.34), (-0.17, b)], [(-0.17, b), (-0.17, 0.34), (-0.92, 0.34), (-1.08, 0.66), (-1.12, b)]]
        details(p, yt, yl, L, W, b, axle, R, win, [(1.08, 0), (1.0, 0.68), (0.5, 0.56), (0.55, 0)], [(-1.03, 0), (-1.0, 0.55), (-1.62, 0.64), (-1.7, 0)], door, [(2.28, 0.6 + up), (1.86, 0.74 + up), (1.98, 0.62 + up), (2.3, 0.54 + up)], [(0.42, 0.56 + up), (0.88, 0.62 + up), (0.88, 0.74 + up), (0.48, 0.67 + up)], [(0.36, 0.72 + up), (0.9, 0.72 + up), (0.9, 0.88 + up), (0.36, 0.84 + up)], [(0, 0.42 + up), (0.42, 0.42 + up), (0.38, 0.68 + up), (0, 0.69 + up)])
    car(name, L, W, H + up, axle, R, top, low, b, plan, None, style)


def coupe():
    L, W, H, axle, R, b = 4.5, 1.98, 1.2, 1.32, 0.355, 0.82
    top = [(-L / 2, 0.84), (-2.0, 0.93), (-1.5, 0.97), (-0.9, 1.1), (-0.3, 1.19), (0.2, 1.16), (0.75, 0.95), (1.15, 0.80), (1.7, 0.70), (L / 2, 0.48)]
    low = [(-L / 2, 0.36), (-1.8, 0.16), (0, 0.12), (1.8, 0.13), (L / 2, 0.2)]
    plan = [(-L / 2, 0.88), (-1.6, 1.0), (-0.9, 0.99), (0.3, 0.945), (1.3, 0.985), (1.9, 0.9), (L / 2, 0.70)]
    def style(p, yt, yl):
        win = [[(0.62, b + 0.06), (0.16, 1.07), (-0.3, 1.105), (-0.86, 1.0), (-1.05, b + 0.1)]]
        door = [[(0.72, b - 0.02), (0.78, 0.28), (-0.46, 0.28), (-0.6, 0.6), (-0.5, b + 0.05)]]
        details(p, yt, yl, L, W, b, axle, R, win, [(0.98, 0), (0.86, 0.72), (0.2, 0.55), (0.28, 0)], [(-0.75, 0), (-0.72, 0.42), (-1.4, 0.5), (-1.45, 0)], door, [(2.1, 0.52), (1.66, 0.68), (1.72, 0.6), (2.12, 0.47)], [(0.5, 0.47), (0.92, 0.55), (0.9, 0.63), (0.52, 0.54)], [(0.12, 0.72), (0.92, 0.70), (0.92, 0.78), (0.12, 0.78)], [(0, 0.26), (0.5, 0.26), (0.42, 0.42), (0, 0.43)])
        p.poly("side", soft([(-0.62, 0.66), (-1.0, 0.72), (-0.98, 0.44), (-0.66, 0.5)]), (8, 8, 9), 40, 170, 10)
        for i in range(5):
            p.poly("top", [(-1.62 - i * 0.1, 0), (-1.62 - i * 0.1, 0.44), (-1.66 - i * 0.1, 0.44), (-1.66 - i * 0.1, 0)], (8, 8, 9), 40, 170, 10)
        p.poly("top", soft([(1.5, 0.3), (1.78, 0.36), (1.74, 0.56), (1.46, 0.52)]), (10, 10, 11), 50, 170, 10)
    car("coupe", L, W, H, axle, R, top, low, b, plan, None, style, flare=0.075, fender=0.12, lean=0.55, res=0.05, mirror=(0.42, 0.93))


def truck(name, L, W, H, axle, R, b, top, low, plan, win, screen, back, door, bed, rack=False):
    def style(p, yt, yl):
        details(p, yt, yl, L, W, b, axle, R, win, screen, back, door, [(L / 2 - 0.1, b - 0.22), (L / 2 - 0.42, b - 0.14), (L / 2 - 0.42, b - 0.28), (L / 2 - 0.08, b - 0.34)], [(0.56, b - 0.34), (0.94, b - 0.32), (0.94, b - 0.14), (0.56, b - 0.16)], [(0.76, b - 0.42), (0.94, b - 0.42), (0.94, b - 0.04), (0.78, b - 0.04)], [(0, b - 0.42), (0.52, b - 0.42), (0.52, b - 0.12), (0, b - 0.12)])
    car(name, L, W, H, axle, R, top, low, b, plan, None, style, bed=bed, mirror=(0.8, b + 0.12), lean=0.3, flare=0.07, res=0.056)


def pickup():
    L = 5.3
    truck("pickup", L, 1.98, 1.84, 1.62, 0.42, 1.18, [(-L / 2, 1.17), (-0.82, 1.18), (-0.72, 1.5), (-0.6, 1.78), (0.2, 1.84), (0.62, 1.68), (1.16, 1.24), (1.6, 1.18), (2.3, 1.10), (L / 2, 0.92)], [(-L / 2, 0.52), (0, 0.42), (L / 2, 0.42)], [(-L / 2, 0.97), (0, 1.0), (1.9, 0.98), (L / 2, 0.86)],
          [[(1.0, 1.24), (0.52, 1.66), (0.08, 1.74), (0.02, 1.24)], [(-0.05, 1.24), (0.0, 1.74), (-0.52, 1.71), (-0.6, 1.24)]], [(1.1, 0), (1.05, 0.76), (0.5, 0.66), (0.52, 0)], [(-0.66, 0), (-0.66, 0.6), (-0.76, 0.6), (-0.76, 0)], [[(1.1, 1.18), (1.05, 0.5), (0.0, 0.5), (0.0, 1.18)], [(0.0, 1.18), (0.0, 0.5), (-0.68, 0.5), (-0.68, 1.18)]], (-2.5, -0.92, 0.78))


def agent():
    L = 5.2
    truck("suv", L, 2.02, 1.86, 1.56, 0.42, 1.12, [(-L / 2, 1.1), (-2.42, 1.5), (-2.1, 1.76), (-1.2, 1.86), (0.1, 1.85), (0.62, 1.68), (1.16, 1.20), (1.6, 1.14), (2.25, 1.06), (L / 2, 0.86)], [(-L / 2, 0.46), (0, 0.36), (L / 2, 0.38)], [(-L / 2, 0.93), (-1.5, 1.0), (1.8, 0.985), (L / 2, 0.86)],
          [[(1.0, 1.18), (0.52, 1.64), (0.1, 1.74), (0.05, 1.18)], [(-0.02, 1.18), (0.02, 1.745), (-0.86, 1.75), (-0.9, 1.18)], [(-0.98, 1.18), (-0.94, 1.75), (-1.85, 1.68), (-2.05, 1.2)]], [(1.1, 0), (1.06, 0.78), (0.48, 0.66), (0.5, 0)], [(-2.2, 0), (-2.2, 0.66), (-2.46, 0.72), (-2.48, 0)], [[(1.1, 1.12), (1.05, 0.46), (0.02, 0.46), (0.02, 1.12)], [(0.02, 1.12), (0.02, 0.46), (-0.8, 0.46), (-0.96, 0.8), (-0.96, 1.12)]], None)


def head(cx, cy, w):
    """Half of the Alienbook face; the drawings of front and top are mirrored, so it comes out whole."""
    return [(cx, cy - 1.05 * w), (cx + 0.34 * w, cy - 0.74 * w), (cx + 0.72 * w, cy - 0.1 * w), (cx + 0.8 * w, cy + 0.42 * w), (cx + 0.56 * w, cy + 0.86 * w), (cx, cy + 1.05 * w)]


def electric(p, W, y, z=None, tint=(214, 255, 60)):
    """A nose without a grille: one thin line of light from side to side, and the face in the middle."""
    p.poly("front", soft([(0, y - 0.02), (0.9 * W / 2, y - 0.035), (0.9 * W / 2, y + 0.03), (0, y + 0.02)]), (22, 23, 26), 100, 20, 60)
    p.poly("front", [(0.11, y - 0.008), (0.88 * W / 2, y - 0.012), (0.88 * W / 2, y + 0.016), (0.11, y + 0.008)], (240, 246, 250), 150, 15, 60, (240, 250, 255))
    p.poly("front", soft([(0.6 * W / 2, y - 0.055), (0.86 * W / 2, y - 0.05), (0.84 * W / 2, y - 0.105), (0.62 * W / 2, y - 0.1)]), (225, 232, 240), 150, 15, 100, (255, 250, 236))
    p.poly("front", head(0, y - 0.002, 0.062), (16, 18, 14), 170, 40, 60)
    p.poly("front", head(0, y, 0.05), (211, 248, 43), 180, 60, 0, tint)
    p.poly("front", [(0.008, y - 0.012), (0.03, y + 0.004), (0.031, y + 0.022), (0.014, y + 0.014)], (10, 12, 8), 150, 60, 0)


def smooth_sides(p, yt, L, W, b, axle, R, win, screen, back, doors, roof):
    for w in win:
        p.glass("side", w)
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
    top = [(-L / 2, 0.90), (-2.3, 1.01), (-1.75, 1.13), (-1.05, 1.33), (-0.35, 1.415), (0.2, 1.405), (0.78, 1.22), (1.32, 0.97), (1.75, 0.87), (2.2, 0.74), (L / 2, 0.53)]
    low = [(-L / 2, 0.40), (-2.0, 0.2), (0, 0.15), (2.0, 0.16), (L / 2, 0.24)]
    plan = [(-L / 2, 0.83), (-2.0, 0.965), (-0.8, 1.0), (0.9, 0.985), (1.8, 0.945), (2.25, 0.85), (L / 2, 0.70)]
    def style(p, yt, yl):
        smooth_sides(p, yt, L, W, b, axle, R, [[(1.05, b + 0.05), (0.52, 1.265), (0.06, 1.335), (-0.06, b + 0.055)], [(-0.12, b + 0.055), (0.0, 1.337), (-0.5, 1.325), (-1.05, 1.21), (-1.62, b + 0.11)]],
                     [(1.24, 0), (1.12, 0.74), (0.52, 0.6), (0.58, 0)], [(-0.95, 0), (-0.93, 0.58), (-1.95, 0.6), (-2.02, 0)], [[(1.12, b), (1.05, 0.31), (-0.09, 0.31), (-0.09, b)], [(-0.09, b), (-0.09, 0.31), (-0.92, 0.31), (-1.1, 0.66), (-1.14, b)]], [(0.46, 0), (0.42, 0.52), (-0.86, 0.5), (-0.88, 0)])
        p.line("top", [(1.36, 0), (1.34, 0.72), (2.2, 0.62), (2.3, 0)], 0.010)
        electric(p, W, 0.60)
        p.poly("front", soft([(0, 0.19), (W / 2 * 0.7, 0.2), (W / 2 * 0.62, 0.3), (0, 0.3)]), (12, 12, 13), 80, 150, 20)
        p.poly("side", soft([(2.4, 0.61), (1.98, 0.70), (2.0, 0.66), (2.42, 0.56)]), (235, 240, 246), 150, 15, 60, (220, 230, 240))
        p.poly("side", soft([(-2.42, 0.92), (-2.05, 0.93), (-2.05, 0.90), (-2.42, 0.87)]), (150, 10, 16), 150, 15, 40, (255, 24, 34))
        p.poly("rear", soft([(0, 0.85), (0.95, 0.84), (0.95, 0.93), (0, 0.925)]), (40, 6, 9), 140, 18, 40, (60, 2, 5))
        p.poly("rear", [(0.12, 0.88), (0.93, 0.872), (0.93, 0.9), (0.12, 0.9)], (190, 12, 20), 160, 15, 40, (255, 26, 36))
        p.poly("rear", head(0, 0.89, 0.05), (211, 248, 43), 170, 60, 0, (150, 180, 30))
        p.poly("rear", soft([(0, 0.2), (0.78, 0.2), (0.74, 0.38), (0, 0.38)]), (14, 14, 16), 90, 170, 20)
        p.poly("rear", [(0, 0.52), (0.26, 0.52), (0.26, 0.63), (0, 0.63)], (225, 225, 215), 190, 130, 0)
    car("one", L, W, H, axle, R, top, low, b, plan, None, style, flare=0.055, fender=0.03, lean=0.47, res=0.05, mirror=(0.72, 0.99))


def hyper():
    """KESTREL TALON: low, wide and in a hurry."""
    L, W, H, axle, R, b = 4.62, 2.04, 1.13, 1.38, 0.365, 0.76
    top = [(-L / 2, 0.86), (-2.0, 0.93), (-1.5, 0.93), (-0.95, 1.0), (-0.35, 1.11), (0.05, 1.12), (0.45, 1.02), (0.95, 0.77), (1.4, 0.66), (1.9, 0.56), (L / 2, 0.38)]
    low = [(-L / 2, 0.42), (-1.9, 0.15), (0, 0.10), (1.8, 0.10), (L / 2, 0.15)]
    plan = [(-L / 2, 0.90), (-1.6, 1.0), (-0.9, 0.985), (0.2, 0.915), (1.2, 0.985), (1.9, 0.9), (L / 2, 0.64)]
    def style(p, yt, yl):
        smooth_sides(p, yt, L, W, b, axle, R, [[(0.74, b + 0.05), (0.32, 0.98), (-0.1, 1.045), (-0.55, 0.97), (-0.72, b + 0.1)]], [(1.0, 0), (0.86, 0.7), (0.24, 0.5), (0.32, 0)], [(-0.55, 0), (-0.55, 0.36), (-1.25, 0.4), (-1.3, 0)], [[(0.84, b - 0.04), (0.8, 0.27), (-0.36, 0.27), (-0.56, 0.56), (-0.42, b + 0.05)]], None)
        p.poly("side", soft([(-0.5, 0.62), (-1.02, 0.74), (-0.96, 0.4), (-0.5, 0.36)]), (7, 7, 8), 34, 170, 10)
        p.poly("side", soft([(2.2, 0.44), (1.62, 0.63), (1.6, 0.58), (2.2, 0.38)]), (235, 240, 246), 150, 15, 60, (240, 246, 255))
        p.poly("front", soft([(0.42, 0.40), (0.94, 0.52), (0.95, 0.57), (0.44, 0.44)]), (235, 240, 246), 150, 15, 60, (250, 252, 255))
        p.poly("front", soft([(0.3, 0.16), (0.88, 0.2), (0.84, 0.36), (0.36, 0.33)]), (8, 8, 9), 40, 150, 20)
        p.poly("front", soft([(0, 0.15), (0.24, 0.15), (0.2, 0.3), (0, 0.3)]), (8, 8, 9), 40, 150, 20)
        for i in range(6):
            p.poly("top", [(-1.36 - i * 0.1, 0), (-1.36 - i * 0.1, 0.4 - i * 0.02), (-1.41 - i * 0.1, 0.4 - i * 0.02), (-1.41 - i * 0.1, 0)], (7, 7, 8), 30, 170, 10)
        p.poly("top", soft([(1.34, 0.24), (1.72, 0.3), (1.66, 0.58), (1.28, 0.54)]), (9, 9, 10), 44, 170, 10)
        p.poly("top", [(2.2, 0.0), (2.2, 0.05), (0.98, 0.09), (0.98, 0.0)], (10, 10, 11), 132, 60, 40)
        p.poly("rear", soft([(0, 0.5), (0.9, 0.52), (0.94, 0.8), (0, 0.8)]), (10, 10, 11), 70, 150, 20)
        for y in (0.74, 0.665):
            p.poly("rear", [(0.3, y), (0.93, y + 0.012), (0.93, y + 0.034), (0.3, y + 0.022)], (190, 12, 20), 160, 15, 40, (255, 26, 36))
        p.poly("rear", soft([(0, 0.16), (0.9, 0.18), (0.8, 0.42), (0, 0.42)]), (12, 12, 13), 60, 170, 20)
        p.poly("rear", soft([(0.06, 0.52), (0.2, 0.52), (0.2, 0.62), (0.06, 0.62)]), (150, 152, 158), 40, 40, 250)
    car("hyper", L, W, H, axle, R, top, low, b, plan, None, style, flare=0.085, fender=0.14, lean=0.6, res=0.05, mirror=(0.5, 0.86))


def mini():
    """QUARK: a small electric car for short streets."""
    L, W, H, axle, R, b = 3.72, 1.74, 1.54, 1.2, 0.335, 0.94
    top = [(-L / 2, 1.0), (-1.72, 1.34), (-1.35, 1.48), (-0.5, 1.54), (0.1, 1.52), (0.62, 1.34), (1.08, 1.05), (1.4, 0.96), (1.7, 0.84), (L / 2, 0.66)]
    low = [(-L / 2, 0.36), (-1.5, 0.22), (0, 0.18), (1.5, 0.2), (L / 2, 0.28)]
    plan = [(-L / 2, 0.86), (-1.4, 0.97), (0, 1.0), (1.1, 0.98), (1.6, 0.89), (L / 2, 0.76)]
    def style(p, yt, yl):
        smooth_sides(p, yt, L, W, b, axle, R, [[(0.92, b + 0.05), (0.46, 1.33), (0.08, 1.42), (-0.32, 1.435), (-0.36, b + 0.05)], [(-0.44, b + 0.05), (-0.4, 1.435), (-1.0, 1.42), (-1.42, 1.34), (-1.5, b + 0.1)]], [(1.02, 0), (0.94, 0.66), (0.42, 0.56), (0.46, 0)], [(-1.5, 0), (-1.48, 0.56), (-1.72, 0.6), (-1.74, 0)], [[(0.98, b), (0.86, 0.32), (-0.4, 0.32), (-0.4, b)]], [(0.36, 0), (0.33, 0.48), (-1.2, 0.48), (-1.24, 0)])
        t = np.linspace(0, 2 * np.pi, 26)
        for r, c, l in ((0.125, (20, 21, 24), None), (0.105, (236, 241, 247), (255, 250, 236)), (0.06, (30, 32, 36), (60, 60, 58))):
            p.poly("front", [(0.58 + np.cos(a) * r, 0.76 + np.sin(a) * r) for a in t], c, 150, 15, 60, l)
        p.poly("front", soft([(0, 0.22), (0.56, 0.24), (0.5, 0.42), (0, 0.42)]), (14, 14, 16), 80, 150, 20)
        for r, c, l in ((0.1, (60, 5, 9), (120, 5, 10)), (0.07, (190, 12, 20), (255, 26, 36))):
            p.poly("rear", [(0.64 + np.cos(a) * r, 0.86 + np.sin(a) * r) for a in t], c, 150, 15, 40, l)
        p.poly("rear", soft([(0, 0.98), (0.6, 1.0), (0.5, 1.36), (0, 1.38)]), (9, 13, 17), 116, 10, 60)
        p.poly("rear", [(0, 0.5), (0.26, 0.5), (0.26, 0.61), (0, 0.61)], (225, 225, 215), 190, 130, 0)
    car("mini", L, W, H, axle, R, top, low, b, plan, None, style, flare=0.05, fender=0.02, lean=0.3, res=0.05, mirror=(0.68, 1.03))


ALL = {"sedan": sedan, "coupe": coupe, "pickup": pickup, "suv": agent, "one": one, "hyper": hyper, "mini": mini}
if __name__ == "__main__":
    for w in sys.argv[2:] or list(ALL):
        ALL[w]()
