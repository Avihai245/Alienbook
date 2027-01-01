"""Builds the beings of Every World as small rigged GLB files.

  npm pack ara3d-data && tar xzf ara3d-data-*.tgz
  python3 scripts/worlds/characters.py package/assets public/games/worlds [name ...]

The base body, skin, clothes and hair are MakeHuman's, released under CC0 1.0. The aliens are shaped and painted here.
"""
import sys, warnings
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import mh
import heads
from heads import A, STEP, add, cells, chain, cut, egg, noise3, onto, rod, smooth_normals, X
from shapes import ball, rot, tube
from mh import BONES, INDEX, Body, Rig, between, bumps, glb, macro, pack, raster, webp

mh.ROOT, OUT = sys.argv[1], sys.argv[2]
N = 2048
# Where each thing lives in the one picture of a character: x, y, width, height.
BOX = {"head": (0, 0, 620, 1180), "cloth": (628, 0, 1196, 1196), "eyes": (1832, 0, 212, 212), "brow": (1832, 220, 212, 212), "lash": (1832, 440, 212, 212), "gem": (1832, 660, 212, 530), "hair": (0, 1206, 838, 838), "shoe": (846, 1206, 418, 418), "skin": (846, 1630, 418, 414), "hand": (1272, 1206, 772, 392), "extra": (1272, 1606, 772, 438)}
CROP = {"head": (0.632, 0.165, 0.368, 0.70), "hand": (0.355, 0.78, 0.415, 0.215), "cloth": (0, 0, 1, 1), "skin": (0, 0, 1, 1)}
H = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0


class Sheet:
    """The pictures of one character: colour, bumps, how rough and metal it is, and what glows."""
    def __init__(self):
        self.map = np.zeros((N, N, 4))
        self.nor = np.zeros((N, N, 3)); self.nor[..., 2] = 1
        self.orm = np.zeros((N, N, 3)); self.orm[..., 0] = 1; self.orm[..., 1] = 0.7
        self.light = np.zeros((N, N, 3))

    def put(self, where, im, crop=(0, 0, 1, 1), rough=0.7, normal=None, metal=0, tint=None, alpha=None, wipe=()):
        x, y, w, h = BOX[where]
        def cut(i, mode):
            W, Q = i.size
            return np.asarray(i.convert(mode).resize((w, h), Image.LANCZOS, (crop[0] * W, crop[1] * Q, (crop[0] + crop[2]) * W, (crop[1] + crop[3]) * Q))) / 255.0
        a = cut(im, "RGBA").copy()
        if tint is not None:
            a[..., :3] = np.clip(tint(a[..., :3]), 0, 1)
        for cx, cy, r in wipe:          # prints on shirts go, the cloth stays
            q = np.s_[max(0, int((cy - r) * h)):int((cy + r) * h), max(0, int((cx - r) * w)):int((cx + r) * w)]
            rim = np.concatenate([a[q][0, :, :3], a[q][-1, :, :3]])
            g = np.random.default_rng(1).normal(0, 0.012, a[q].shape[:2])[..., None]
            a[q][..., :3] = np.clip(np.median(rim, 0) + g, 0, 1)

        a[..., 3] = 1 if alpha is None else np.clip(a[..., 3] * alpha, 0, 1)
        self.map[y:y + h, x:x + w] = a
        self.orm[y:y + h, x:x + w] = [1, rough, metal]
        if normal is not None:
            n = cut(normal, "RGB") * 2 - 1
            self.nor[y:y + h, x:x + w] = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)

    def area(self, where):
        x, y, w, h = BOX[where]
        return np.s_[y:y + h, x:x + w]

    def save(self, size, light):
        def im(a, s, q):
            return webp(Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype("u1")).resize((s, s), Image.LANCZOS), q)
        # Colour bleeds out under the cut hair, so no dark rim shows at its edge.
        m = self.map.copy()
        solid = m[..., 3] > 0.5
        x, y, w, h = BOX["hair"]
        s = np.s_[y:y + h, x:x + w]
        if solid[s].any():
            c = m[s][..., :3] * solid[s][..., None]
            k = Image.fromarray((np.dstack([c, solid[s]]) * 255).astype("u1")).filter(ImageFilter.GaussianBlur(14))
            k = np.asarray(k) / 255.0
            m[s][..., :3] = np.where(solid[s][..., None], m[s][..., :3], k[..., :3] / np.maximum(k[..., 3:], 0.02))
        r = {"map": im(m, size, 84), "normal": im(self.nor * 0.5 + 0.5, size * 3 // 4 if size > 1024 else size // 2, 86), "orm": im(self.orm, size // 4, 70)}
        if light:
            r["light"] = im(self.light, size // 4, 82)
        return r


def tex(name):
    for e in ("png", "jpg"):
        try:
            return Image.open(f"{mh.ROOT}/textures/{name}.{e}")
        except FileNotFoundError:
            pass
    return None


def to_box(uv, where, crop=(0, 0, 1, 1)):
    x, y, w, h = BOX[where]
    u = np.stack([uv[..., 0], 1 - uv[..., 1]], -1)
    u = (u - crop[:2]) / crop[2:]
    return (u.clip(0.001, 0.999) * [w, h] + [x, y]) / N


def tris(q):
    t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


class Being:
    def __init__(self, sliders, height, sheet=None):
        self.b, self.s, self.height, self.parts, self.tail, self.glows = Body(sliders), sheet or Sheet(), height, [], [], False
        self.bones = list(BONES)

    def mesh(self, v, w, fv, uv, fu):
        """Adds faces. fv points into v, fu into uv, which is already in the picture's space."""
        T, U = tris(fv) if fv.shape[1] == 4 else fv, tris_like(fv, fu)
        n = smooth_normals(v, T)
        key = np.stack([T.reshape(-1), U.reshape(-1)], 1)
        k, inv = np.unique(key, axis=0, return_inverse=True)
        self.parts.append({"v": v[k[:, 0]], "w": w[k[:, 0]], "n": n[k[:, 0]], "uv": uv[k[:, 1]], "i": inv.reshape(-1)})

    def skin(self, texture, hidden, rough=0.5, tint=None, suit=False, keep=None, detail=0.35, light=None):
        """The body itself: the head and hands in high detail, and the rest as skin or as a tight suit."""
        b = self.b
        V, W, fv, fu, UV = b.v, b.w, b.fv, b.fu, b.uv
        gone = np.zeros(len(V), bool)
        gone[np.asarray(hidden, int)] = True
        if light:                       # a lighter body for people you only pass by
            q = b.fit("body_" + light)
            _, a = pack("proxies/body_" + light)
            V, W, fv, fu, UV, gone = q["v"], q["w"], q["fv"], q["fu"], q["uv"], gone[a["refs"].reshape(-1, 3)].all(1)
        ok = ~gone[fv].all(1)
        if keep is not None:
            ok &= keep(V[fv].mean(1))
        c = UV[fu].mean(1)
        c[:, 1] = 1 - c[:, 1]
        g = W[fv].mean(1)
        top, paw = g[:, [INDEX["head"], INDEX["neck"]]].sum(1) > 0.3, g[:, [INDEX[k] for k in ("handL", "handR", "curlL", "curlR", "foreL", "foreR")]].sum(1) > 0.5
        where = np.where(top & (c[:, 0] > 0.632) & (c[:, 1] > 0.165) & (c[:, 1] < 0.865), 0, np.where(paw & (c[:, 1] > 0.78) & (c[:, 0] > 0.355) & (c[:, 0] < 0.77), 1, 2))
        if suit:                        # gums and lids of a face that is gone take the colour of the skin
            where[g[:, INDEX["head"]] > 0.85] = 0
        names = ["head", "hand", "cloth" if suit else "skin"]
        uvs = [to_box(UV, n, CROP[n]) for n in names]
        self.mesh_split(V, W, fv[ok], uvs, fu[ok], where[ok])
        im = tex(texture)
        for n in names:
            if n == "cloth":
                continue
            self.s.put(n, im, CROP[n], rough, tint=tint)
        # Pores: tiny bumps taken from the photo itself.
        for n in names:
            if n == "cloth":
                continue
            a = self.s.area(n)
            g = self.s.map[a][..., :3].mean(-1)
            soft = np.asarray(Image.fromarray((g * 255).astype("u1")).filter(ImageFilter.GaussianBlur(5))) / 255.0
            r = np.random.default_rng(3).random(g.shape)
            r = np.asarray(Image.fromarray((r * 255).astype("u1")).filter(ImageFilter.GaussianBlur(0.8))) / 255.0
            self.s.nor[a] = bumps((g - soft) * 3 + (r - 0.5) * 0.5, detail * 2)
        return dict(zip(names, uvs)), ok, where

    def mesh_split(self, v, w, fv, uvs, fu, where):
        self.front = (v, w, fv[where == 0], uvs[0], fu[where == 0])
        base = np.concatenate(uvs)
        n = len(uvs[0])
        self.mesh(v, w, fv, base, fu + where[:, None] * n)

    def wear(self, name, where, texture=None, tint=None, rough=None, alpha=None, normal=True, grow=0, wipe=()):
        p = self.b.fit(name)
        m = p["meta"].get("material", {})
        im = tex(texture or m["diffuse"].rsplit(".", 1)[0])
        nm = tex(m["normal"].rsplit(".", 1)[0]) if normal and m.get("normal") else None
        self.s.put(where, im, rough=rough if rough is not None else m.get("roughness", 0.8), normal=nm, tint=tint, alpha=alpha, wipe=wipe)
        v = p["v"]
        if grow:
            v = v + smooth_normals(v, tris(p["fv"])) * grow
        self.mesh(v, p["w"], p["fv"], to_box(p["uv"], where), p["fu"])
        return p["hide"]

    def solid(self, v, f, bone, where, uv=None, w=None):
        """A made shape, held by one bone, with its texture taken from a plain area of the picture."""
        f = np.asarray(f)
        if uv is None:
            uv = np.full((len(v), 2), 0.5)
        if w is None:
            w = np.zeros((len(v), len(self.bones)))
            w[:, [n for n, _ in self.bones].index(bone)] = 1
        x, y, ww, hh = BOX[where]
        U = (np.asarray(uv).clip(0.02, 0.98) * [ww, hh] + [x, y]) / N
        self.mesh(np.asarray(v, float), w, f, U, f)

    def finish(self, name, size=2048, light=None):
        rig = Rig(self.b)
        joints = dict(rig.j)
        extra = [b for b in self.bones if b not in BONES]
        for b, at in self.tail:
            joints[b] = np.asarray(at, float)
        parts = []
        for p in self.parts:
            w = p["w"]
            core = w[:, :len(BONES)]
            rest = w[:, len(BONES):].sum(1, keepdims=True) if w.shape[1] > len(BONES) else 0
            cw = core.copy()
            if w.shape[1] > len(BONES):
                cw[:, 0] += rest[:, 0]
            v = rig.pose(p["v"], cw)
            R = np.einsum("nb,bij->nij", cw, rig.R)
            n = np.einsum("nij,nj->ni", R, p["n"])
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            o = np.argsort(-w, axis=1)[:, :4]
            ww = np.take_along_axis(w, o, 1)
            ww = ww / ww.sum(1, keepdims=True)
            q = np.round(ww * 255)
            q[:, 0] += 255 - q.sum(1)
            parts.append({"v": v, "n": n, "uv": p["uv"], "jo": np.where(q > 0, o, 0), "we": q, "i": p["i"]})
        lo = min(p["v"][:, 1].min() for p in parts)
        top = max(p["v"][:, 1].max() for p in parts) if self.height < 0 else self.b.v[self.b.fv].reshape(-1, 3)[:, 1].max()
        k = abs(self.height) / (top - lo)
        off = np.array([joints["hips"][0], lo, joints["hips"][2]])
        for p in parts:
            p["v"] = (p["v"] - off) * k
        joints = {b: (a - off) * k for b, a in joints.items()}
        r = glb(f"{OUT}/{name}.glb", parts, joints, self.bones, self.s.save(size, light if light is not None else self.glows))
        import os
        print(name, "vertices", r[0], "triangles", r[1], "KB", os.path.getsize(f"{OUT}/{name}.glb") // 1024)


def tris_like(fv, fu):
    if fv.shape[1] != 4:
        return fu
    t, u = np.concatenate([fv[:, [0, 1, 2]], fv[:, [0, 2, 3]]]), np.concatenate([fu[:, [0, 1, 2]], fu[:, [0, 2, 3]]])
    return u[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


# ——— colour helpers ———
def grey(a):
    return (a @ [0.3, 0.59, 0.11])[..., None]


def dye(color, keep=0.0, gain=1.0):
    c = H(color)
    return lambda a: (grey(a) / max(0.05, float(np.median(grey(a)[grey(a) > 0.03])))) * c * gain * (1 - keep) + a * keep


def hue(old, new, tol=0.16, gain=1.0):
    """Changes only the parts that have one colour, such as a blue shirt above jeans that should stay."""
    o, n = H(old), H(new)
    od = o / np.linalg.norm(o)
    def f(a):
        l = np.linalg.norm(a, axis=-1, keepdims=True)
        k = np.clip((a / np.maximum(l, 1e-4) * od).sum(-1, keepdims=True) - (1 - tol * 0.3), 0, 1) / (tol * 0.3)
        k = np.clip(k * 1.6, 0, 1)
        return a * (1 - k) + (grey(a) / grey(o[None])[0]) * n * gain * k
    return f


def shirt(color, gain=1.0):
    """Dyes the shirt and leaves the jeans, which sit in the lower left of every one of these pictures."""
    def f(a):
        h, w = a.shape[:2]
        y, x = np.mgrid[0:h, 0:w]
        k = ~((y > 0.41 * h) & (x < 0.735 * w))
        g = grey(a)
        out = g / np.median(g[k][g[k] > 0.05]) * H(color) * gain
        return np.where(k[..., None], out, a)
    return f


# ——— people ———
def person(name, sex, race, skin, outfit, shoes, hair, height, muscle=0.5, weight=0.5, age="young", size=1024, clothes=None, haircolor=None, eyes="brown", extra=None, outfit_tex=None, brow="eyebrow001", shoe_tint=None, wipe=(), grow=0, beard=0.5):
    b = Being({**macro(sex, race, "old" if age == "old" else "young", muscle, weight, height=min(1, max(0, 0.5 + (height - (1.76 if sex == "male" else 1.64)) * 1.6))), **(extra or {})}, height)
    hidden = [b.wear("outfit_" + outfit, "cloth", outfit_tex, clothes, wipe=wipe, grow=grow)]
    if shoes:
        hidden.append(b.wear("shoes_" + shoes, "shoe", tint=shoe_tint))
    b.skin(f"skin_{age}_{skin}_{sex}" + ("" if tex(f"skin_{age}_{skin}_{sex}_bare") is None else "_bare"), np.concatenate(hidden), light=None if size > 1024 else "male1591" if sex == "male" else "female1605")
    face(b, sex, eyes, brow, haircolor)
    if hair:
        b.wear("hair_" + hair, "hair", tint=dye(haircolor, 0.1) if haircolor else None, alpha=1.25, rough=0.62)
    alive(b, sex, hair, haircolor or "#15100d", brow, beard, 340 if size > 1536 else 130)
    b.finish(name, size)
    return b


def face(b, sex, eyes, brow, haircolor):
    p = b.b.fit("eyes_high-poly")
    def calm(a):                    # the white of an eye is never white, and its colour is never pure
        g = grey(a); sat = a.max(-1, keepdims=True) - a.min(-1, keepdims=True)
        white = STEP(0.55, 0.8, g) * (1 - STEP(0.1, 0.25, sat))
        return (a * 0.62 + g * 0.38) * (1 - white) * 0.92 + H("#b9aaa2") * g * white
    b.s.put("eyes", tex("eyes_" + eyes), rough=0.07, alpha=1, tint=calm)
    b.mesh(p["v"], p["w"], p["fv"], to_box(p["uv"], "eyes"), p["fu"])
    if sex == "female":
        b.wear("eyelashes_eyelashes01", "lash", alpha=1.3); b.parts[-1]["thin"] = True


def strokes(seed, W=1100, Q=260, n=620):
    """An eyebrow drawn hair by hair. Left is the side near the nose."""
    r = np.random.default_rng(seed); im = Image.new("L", (W * 2, Q * 2), 0); d = ImageDraw.Draw(im)
    for _ in range(n):
        s = r.random(); t = r.normal(0, 0.36); wide = 0.55 + 0.45 * np.sin(np.pi * min(1, 0.25 + s * 0.8)); thin = 1 - STEP(0.7, 1.05, s) * 0.75
        x, y = s * W * 1.9 + 40, Q + t * Q * 0.62 * wide * thin
        a = np.interp(s, [0, 0.25, 0.6, 1], [1.25, 0.75, 0.25, -0.15]) + r.normal(0, 0.14) - t * 0.5
        L = r.uniform(70, 150) * (1 - 0.35 * s); pts = []
        for k in np.linspace(0, 1, 7):
            pts.append((x + np.cos(a - k * 0.5) * L * k, y - np.sin(a - k * 0.5) * L * k))
        for i in range(6):
            d.line([pts[i], pts[i + 1]], fill=int(r.uniform(150, 255)), width=max(1, int(round(7 * (1 - i / 7)))))
    return np.asarray(im.resize((W, Q), Image.LANCZOS)) / 255.0


def pick(im, u, v):
    Q, W = im.shape
    x, y = np.clip(u, 0, 1) * (W - 1), np.clip(v, 0, 1) * (Q - 1)
    i, j = np.minimum(x.astype(int), W - 2), np.minimum(y.astype(int), Q - 2); fx, fy = x - i, y - j
    return (im[j, i] * (1 - fx) + im[j, i + 1] * fx) * (1 - fy) + (im[j + 1, i] * (1 - fx) + im[j + 1, i + 1] * fx) * fy


MOLES = {"male": 0.9, "female": 0.965}


def alive(b, sex, hair, haircolor, brow, beard, loose):
    """What makes a face a face: shade in the folds, blood under the skin, pores, brows and stubble hair by hair, and a soft hairline."""
    import bpy  # noqa: F401  (brings mathutils)
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    V, W, fv, UV, fu = b.front
    T, U = tris(fv), tris_like(fv, fu)
    used = np.unique(T); nor = smooth_normals(V, T)
    off, vs, fs = 0, [], []
    for p in b.parts:
        if p.get("thin"):
            continue
        vs.append(p["v"]); fs.append(p["i"].reshape(-1, 3) + off); off += len(p["v"])
    tree = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(fs).tolist())
    r = np.random.default_rng(5); dirs = r.normal(size=(56, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    def open_(P, n, reach):
        q = np.where((dirs @ n)[:, None] < 0, -dirs, dirs); o = Vector(P + n * 0.012); k = 0
        w = q @ n
        for a, c in zip(q, w):
            hit = tree.ray_cast(o, Vector(a), reach)
            k += c * (1 if hit[0] is None else 0.5 * hit[3] / reach)
        return k / w.sum()
    ao = np.ones(len(V))
    for i in used:
        ao[i] = open_(V[i], nor[i], 1.1)
    ao = np.clip(ao / np.percentile(ao[used], 80), 0, 1)
    scalp = np.full(len(V), 9.0); strands = None
    if hair:
        h = b.b.fit("hair_" + hair); ht = tris(h["fv"]); hn = smooth_normals(h["v"], ht)
        near = BVHTree.FromPolygons(h["v"].tolist(), ht.tolist())
        for i in used:
            scalp[i] = near.find_nearest(Vector(V[i]))[3]
        strands = (h, ht, hn)
    x, y, w, q = BOX["head"]
    val, hit = mh.raster((UV * N - [x, y]) / [w, q], U, np.concatenate([V, ao[:, None], scalp[:, None], nor], 1)[T], (w, q))
    k = val[hit]; P, shade, dist, n = k[:, :3], k[:, 3], k[:, 4], k[:, 5:]
    J = b.b.meta["joints"]; eye = b.b.v[J["eye.L____head"]].mean(0); E = eye[1]
    Y, X_, Z = P[:, 1] - E, np.abs(P[:, 0]), P[:, 2] - eye[2]
    area = b.s.area("head"); m = b.s.map[area]; c = m[hit][:, :3]; c0 = c.copy()
    lum = (c @ [0.3, 0.59, 0.11]); typical = np.median(lum); dark = typical < 0.4
    front = STEP(-0.3, 0.3, Z)
    # blood near the surface: cheeks, nose, ears, chin; thinner and yellower on the forehead
    red = np.exp(-(((X_ - 0.42) / 0.24) ** 2 + ((Y + 0.42) / 0.26) ** 2)) * front + 0.9 * np.exp(-((X_ / 0.17) ** 2 + ((Y + 0.4) / 0.2) ** 2)) * front + 0.8 * STEP(0.72, 0.84, X_) * np.exp(-((Y + 0.15) / 0.4) ** 2) + 0.4 * np.exp(-((X_ / 0.25) ** 2 + ((Y + 1.05) / 0.16) ** 2)) * front
    blot = noise3(P * 5.5, 41) * 0.6 + noise3(P * 13, 42) * 0.4
    red = red * (0.55 + 0.9 * blot)
    c = c * (1 + red[:, None] * (A(0.03, -0.085, -0.09) if not dark else A(0.03, -0.02, -0.03)))
    c = c * (1 + 0.05 * STEP(0.3, 0.7, Y)[:, None] * A(0.3, 0.2, -1.2)) * (0.9 + 0.2 * blot)[:, None]
    under = np.exp(-(((X_ - 0.32) / 0.2) ** 2 + ((Y + 0.17) / 0.07) ** 2)) * front          # tired eyes, a little
    c = c * (1 - under[:, None] * A(0.1, 0.15, 0.1))
    d1, d2, who = cells(P * 21, 44); mole = (who > MOLES[sex]) * np.exp(-(d1 / (0.13 + 0.12 * (who - 0.82) / 0.18)) ** 2)
    c = c * (1 - (0.3 if not dark else 0.18) * mole[:, None] * A(0.6, 1, 1.15))
    d1, d2, who = cells(P * 62, 45); pore = np.exp(-(d1 / 0.28) ** 2) * (0.4 + 0.6 * np.exp(-((X_ / 0.5) ** 2)) * front)
    c = c * (1 - 0.1 * pore)[:, None]
    rough = np.full(len(P), 0.56) + 0.1 * (blot - 0.5) - 0.13 * np.exp(-((X_ / 0.16) ** 2)) * front * (Y > -0.55) + 0.06 * red
    lip = np.clip((c0[:, 0] - c0[:, 1]) / np.maximum(c0.sum(1), 0.05) * 9 - (1.35 if not dark else 1.75), 0, 1) * np.exp(-((Y + 0.72) / 0.13) ** 2) * (X_ < 0.3) * front
    rough -= 0.16 * lip
    line = np.exp(-(np.abs(noise3(P * A(1.3, 9, 1.3), 46) - 0.5) / 0.035) ** 2) * STEP(0.38, 0.55, Y) * front * 0.5
    fine = -pore * 0.35 - line * 0.5 + noise3(P * 34, 47) * 0.3 + noise3(P * 70, 48) * 0.3 - lip * np.abs(np.sin(P[:, 0] * 120 + noise3(P * 20) * 3)) * 0.35
    H0 = H(haircolor)
    if sex == "male" and beard > 0:
        jaw = STEP(-0.52, -0.66, Y + 0.25 * STEP(0.45, 0.8, X_)) * STEP(-1.75, -1.3, Y) * STEP(-0.62, -0.25, Z) * (1 - np.exp(-(((X_) / 0.27) ** 2 + ((Y + 0.72) / 0.085) ** 2) ** 2))
        d1, d2, who = cells(P * A(84, 60, 84), 49); dot = np.exp(-(d1 / 0.34) ** 2) * (who > 0.2)
        k = jaw * beard * (0.6 + 0.6 * noise3(P * 4, 50))
        c = c * (1 - 0.3 * k)[:, None] + H("#3b4148") * (0.07 * k * (0 if dark else 1))[:, None]
        c = c + (H0 * 0.7 - c) * (0.6 * k * dot)[:, None]; fine += 0.5 * k * dot; rough += 0.1 * k
    # brows
    e = b.b.fit("eyebrows_" + brow)["v"]; e = e[e[:, 0] > 0]; lo, hi = e[:, 0].min(), e[:, 0].max(); mid = np.polyfit(e[:, 0], e[:, 1], 3)
    half = np.percentile(np.abs(e[:, 1] - np.polyval(mid, e[:, 0])), 95) * (1.25 if sex == "male" else 1.1)
    s, t = (X_ - lo) / (hi - lo), (P[:, 1] - np.polyval(mid, np.clip(X_, lo, hi))) / (half * 2)
    on = (s > -0.03) & (s < 1.05) & (np.abs(t) < 0.9) & (Z > -0.6)
    hairs = np.where(on, np.where(P[:, 0] > 0, pick(strokes(7), (s + 0.02) / 1.05, 0.5 - t * 0.75), pick(strokes(8), (s + 0.02) / 1.05, 0.5 - t * 0.75)), 0)
    hairs = hairs * np.where(on, STEP(0.9, 0.62, np.abs(t)), 0)
    c = c + (H0 * 0.55 * (0.8 + 0.5 * blot)[:, None] - c) * ((0.95 if sex == "male" else 0.88) * getattr(b, "browk", 1.0) * hairs)[:, None]; fine += hairs * 0.8; rough = rough + (0.7 - rough) * hairs
    # the scalp under the hair, and a hairline that thins out
    if hair:
        edge = STEP(0.11, -0.02, dist + 0.07 * (noise3(P * A(34, 7, 34), 51) - 0.5)) * STEP(-0.5, 0.2, Y + 0.6 * STEP(0.2, -0.4, Z))
        c = c + (H0 * 0.5 - c) * (0.82 * edge)[:, None]; rough = rough + (0.8 - rough) * edge
    deep = np.clip(shade, 0, 1) ** 1.25
    c = c * (A(0.34, 0.2, 0.17) + (1 - A(0.34, 0.2, 0.17)) * deep[:, None])
    c = c0 * 0.97 + (c - c0 * 0.97) * STEP(-1.5, -1.12, Y + 0.25 * STEP(0.1, -0.5, Z))[:, None]      # the neck below is plain skin
    o = np.zeros((q, w, 3)); o[hit] = np.clip(c, 0, 1); b.s.map[area][..., :3] = heads.fill(o, hit, 8)
    o = np.zeros((q, w, 1)); o[hit] = fine[:, None]; f = heads.fill(o, hit, 8)[..., 0]
    b.s.nor[area] = bumps(f, 0.75)
    o = np.zeros((q, w, 1)); o[hit] = rough[:, None]
    b.s.orm[area] = np.dstack([np.zeros((q, w)), np.clip(heads.fill(o, hit, 8)[..., 0], 0.2, 1), np.zeros((q, w))])   # red off: this is skin
    a = b.s.area("hand"); b.s.orm[a][..., 0] = 0
    # the lids throw a shade on the eyes
    x, y, w, q = BOX["eyes"]
    if hair:
        a = b.s.area("hair"); g = grey(b.s.map[a][..., :3])[..., 0]; blur = np.asarray(Image.fromarray((g * 255).clip(0, 255).astype("u1")).filter(ImageFilter.GaussianBlur(5))) / 255.0
        d = np.clip((g - blur) / (blur + 0.04), -0.8, 0.9)
        b.s.map[a][..., :3] = np.clip(b.s.map[a][..., :3] * (1 + 0.55 * d)[..., None], 0, 1); b.s.nor[a] = bumps(d * 1.6, 1.3)
        b.s.orm[a][..., 1] = np.clip(0.6 - 0.25 * d, 0.35, 0.9)
        h, ht, hn = strands; r = np.random.default_rng(9); solid = b.s.map[a][..., 3] > 0.5; tint = np.median(b.s.map[a][solid][:, :3], 0); swatch(b.s, 5, "#%02x%02x%02x" % tuple((tint * 255).astype(int)), 0.6)
        tri = ht[r.integers(0, len(ht), loose)]; bc = r.dirichlet([1, 1, 1], loose); at = (h["v"][tri] * bc[..., None]).sum(1); no = (hn[tri] * bc[..., None]).sum(1); ww = (h["w"][tri] * bc[..., None]).sum(1)
        no /= np.maximum(np.linalg.norm(no, axis=1, keepdims=True), 1e-9); no *= np.sign((no * (at - b.b.j["head"] - [0, 0.9, 0])).sum(1, keepdims=True))
        crown = np.array([0, at[:, 1].max() - 0.15, at[:, 2].mean() - 0.35])
        v, fa = [], []
        for i in range(loose):
            d = at[i] - crown + [0, -0.5, 0]; d -= no[i] * (d @ no[i]); d /= np.linalg.norm(d) + 1e-9; d += r.normal(0, 0.16, 3)
            side = np.cross(d, no[i]); side /= np.linalg.norm(side) + 1e-9; L = r.uniform(0.2, 0.5); th = r.uniform(0.004, 0.009); lift = r.uniform(0.008, 0.035); bend = r.uniform(-0.05, 0.3); j = len(v)
            for z in (0, 0.33, 0.66, 1):
                c_ = at[i] + d * L * z + side * bend * 0.3 * z * z
                hit_ = near.find_nearest(Vector(c_)); c_ = np.array(hit_[0]) * 0.8 + c_ * 0.2 + no[i] * lift * (0.3 + z)
                v += [c_ - side * th * (1 - 0.8 * z), c_ + side * th * (1 - 0.8 * z)]
            fa += [[j + 2 * z + a_, j + 2 * z + b_, j + 2 * z + c_] for z in range(3) for a_, b_, c_ in ((0, 1, 2), (1, 3, 2))]
        b.solid(np.array(v), np.array(fa), "head", "gem", np.repeat(gem(5), len(v), 0), np.repeat(ww, 8, 0))


ALL = {}
def make(f):
    ALL[f.__name__] = f
    return f


@make
def human():
    person("human", "male", "caucasian", "caucasian", "male_casualsuit05", "shoes02", "short02", 1.84, 0.74, 0.5, size=2048, haircolor="#3a2415", eyes="green", extra={"chin/chin-width-incr": 0.25, "head/head-square": 0.3, "chin/chin-prominent-incr": 0.35, "cheek/l-cheek-inner-decr": 0.5, "cheek/r-cheek-inner-decr": 0.5, "eyebrows/eyebrows-trans-down": 0.3, "chin/chin-cleft-incr": 0.5, "mouth/mouth-angles-up": 0.25}, beard=0.9)


# The people of Las Vegas. Everyone is made up.
@make
def p1():
    person("p1", "female", "african", "african", "female_casualsuit02", "shoes05", "afro01", 1.70, 0.5, 0.45, clothes=shirt("#d9a52c"), wipe=[(0.81, 0.24, 0.11)], eyes="brown")


@make
def p2():
    person("p2", "male", "asian", "asian", "male_casualsuit04", "shoes05", "short01", 1.75, 0.55, 0.45, clothes=shirt("#b9b4a8"), wipe=[(0.557, 0.165, 0.075)], eyes="darkbrown", haircolor="#120d0b")


@make
def p3():
    person("p3", "female", "caucasian", "caucasian", "toigo_halter_dress_midi", "shoes04", "long01", 1.72, 0.48, 0.42, eyes="blue", haircolor="#6e3b1e")


@make
def p4():
    person("p4", "male", "african", "african", "male_casualsuit06", "shoes02", "short04", 1.83, 0.7, 0.55, clothes=lambda a: a * [0.80, 0.82, 0.84], wipe=[(0.25, 0.14, 0.05), (0.53, 0.155, 0.1)], grow=0.035, eyes="brown", haircolor="#0d0a09")


@make
def p5():
    person("p5", "female", "asian", "asian", "female_casualsuit01", "shoes05", "bob02", 1.63, 0.45, 0.42, clothes=shirt("#a02c3c"), wipe=[(0.79, 0.23, 0.11)], eyes="darkbrown", haircolor="#15100e")


@make
def p6():
    person("p6", "male", "caucasian", "caucasian", "male_worksuit01", "shoes01", "short03", 1.78, 0.55, 0.72, age="middleage", eyes="blue", haircolor="#6b5a48")


@make
def p7():
    person("p7", "female", "caucasian", "caucasian", "female_sportsuit01", "shoes05", "ponytail01", 1.69, 0.66, 0.4, clothes=shirt("#2a9c86"), eyes="green", haircolor="#c29a5c")


@make
def p8():
    person("p8", "male", "caucasian", "caucasian", "male_casualsuit03", "shoes03", "short01", 1.74, 0.42, 0.6, age="old", eyes="grey", haircolor="#a8a49e")


# ——— aliens: the same anatomy, with another skull, another skin and a suit ———
def ell(p, c, r):
    q = (p - c) / r
    k = np.linalg.norm(q, axis=-1)
    return k * (k - 1) / np.maximum(np.linalg.norm(q / r, axis=-1), 1e-6)


def melt(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


C = np.array([0, 8.1, 0.55])         # the middle of the head, in tenths of a metre


def skull(b, shape, keep=1.0, blend=1.0, flat=None):
    """Pushes the head out or in to a new form. Lips, lids and folds stay, because only the broad shape changes."""
    n = b.fv.max() + 1
    w = b.w[:n, INDEX["head"]]
    i = np.where(w > 0.02)[0]
    p = b.v[i] - C
    r = np.linalg.norm(p, axis=1)
    d = p / r[:, None]
    base = np.array([np.percentile(r[(d @ q) > 0.985], 88) for q in d])
    lo, hi = np.full(len(d), 0.02), np.full(len(d), 6.0)
    for _ in range(26):
        m = (lo + hi) / 2
        inside = shape(C + d * m[:, None]) < 0
        lo, hi = np.where(inside, m, lo), np.where(inside, hi, m)
    ratio = np.clip(r / base, 0.2, 1.25)
    if flat is not None:             # no lids, nose or lips here at all
        ratio = np.where(flat(b.v[i]), np.where(ratio > 0.93, 1.0, 0.955), ratio)   # what was inside stays just under the skin
    new = lo * np.where(ratio > 0.9, np.where(ratio > 1, 1 + (ratio - 1) * keep, 1 - (1 - ratio) * max(keep, 1.0 if flat is not None else keep)), ratio)
    k = (w[i] * blend).clip(0, 1)[:, None]
    b.v[i] = C + d * (r[:, None] * (1 - k) + new[:, None] * k)


def narrow(b, waist=0.0, limbs=0.0):
    """Pulls the skin towards the bones."""
    n = b.fv.max() + 1
    v = b.v[:n]
    k = waist * np.exp(-((v[:, 1] - 2.0) / 0.9) ** 2) * (b.w[:n, 0] + b.w[:n, 1] + b.w[:n, 2])
    v[:, 0] *= 1 - k
    v[:, 2] -= (v[:, 2] - 0.1) * k * 0.7
    for a, c in (("arm", "fore"), ("fore", "hand"), ("thigh", "shin"), ("shin", "foot")):
        for s in "LR":
            A, B = b.j[a + s], b.j[c + s]
            d = (B - A) / np.linalg.norm(B - A)
            q = v - A
            q = q - (q @ d)[:, None] * d
            v -= q * (limbs * b.w[:n, INDEX[a + s]])[:, None]


def paint(t, where, tri_uv, P, extra, fn):
    """Runs fn on the place in space behind every point of the picture."""
    x, y, w, h = BOX[where]
    uv = t * N
    uv = (uv - [x, y]) / [w, h]
    val, hit = mh.raster(uv, tri_uv, np.concatenate([P, extra], -1), (w, h))
    return val, hit, t


SW = {}
def swatch(sheet, i, color, rough=0.3, metal=0.0, light=0.0):
    """One of eight plain colours for made parts: eyes, horns, spikes."""
    x, y, w, h = BOX["gem"]
    q = h // 8
    s = np.s_[y + i * q:y + (i + 1) * q, x:x + w]
    sheet.map[s] = [*H(color), 1]
    sheet.orm[s] = [1, rough, metal]
    sheet.light[s] = H(color) * light


def gem(i):
    return np.array([[0.5, (i + 0.5) / 8]])




def armour(P, G, j, style):
    """Where the suit is thick, which part it is, and where it glows. P is the place, G how much of torso, arm, forearm, thigh, shin."""
    # the torso is measured from the hips to the neck, and across the shoulders
    y = 0.564 + (P[..., 1] - j["hips"][1]) / (j["neck"][1] - j["hips"][1]) * 6.3
    x, z = np.abs(P[..., 0]) * 1.677 / abs(j["armL"][0]), P[..., 2] - j["chest"][2] + 0.1
    torso, arm, fore, thigh, shin = [G[..., i] for i in range(5)]
    def along(a, b):
        A, B = j[a] * [1, 1, 1], j[b]
        q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1) - np.array([abs(A[0]), A[1], A[2]])
        d = np.array([abs(B[0]) - abs(A[0]), B[1] - A[1], B[2] - A[2]])
        return (q @ d) / (d @ d)
    def plate(k, edge=0.05):
        return STEP(-edge, edge, k)
    chest = np.minimum.reduce([5.75 - y - 0.3 * x, y - 3.45 - 0.4 * x, 1.7 - x])
    split = np.abs(x) - 0.05
    chest = np.minimum(chest, split)
    ribs = np.minimum(0.26 - np.abs((y - 1.45) % 0.58 - 0.29) + 0.0, np.minimum(y - 1.45, 3.35 - y))
    ribs = np.minimum(ribs, 0.95 - x)
    belt = 0.2 - np.abs(y - 0.95 + 0.12 * np.cos(x * 1.4))
    sa, sf, st, ss = along("armL", "foreL"), along("foreL", "handL"), along("thighL", "shinL"), along("shinL", "footL")
    pad = np.minimum(np.minimum(0.46 - sa, sa + 0.4), (arm - 0.5) * 1.2)
    brace = np.minimum(0.86 - sf, sf - 0.2)
    quad = np.minimum(np.minimum(0.72 - st, st - 0.18), 9)
    knee = 0.12 - np.abs(st - 1.0)
    boot = ss - 0.42
    h = np.zeros(P.shape[:-1])
    who = np.zeros(P.shape[:-1])
    lit = np.zeros(P.shape[:-1])
    for m, k, kind, high in ((torso, chest, 1, 1.0), (torso, ribs, 1, 0.45), (torso, belt, 2, 0.8), (arm, pad * 2.2, 2, 1.2), (fore, brace * 2.2, 1, 0.9), (thigh, quad * 3, 1, 0.7), (thigh, knee * 3, 2, 0.9), (shin, knee * 3, 2, 0.9), (shin, boot * 3.4, 3, 0.9)):
        on = m > 0.5
        q = plate(k) * on
        who = np.where(q > 0.5, kind, who)
        h = np.maximum(h, q * high)
        lit = np.maximum(lit, on * np.exp(-((k + 0.055) / 0.022) ** 2) * (1 if kind in style["lit"] else 0))
    spine = np.exp(-(x / 0.045) ** 2) * (z < 0.1) * torso * STEP(1.3, 1.6, y) * STEP(6.2, 5.9, y)
    lit = np.maximum(lit, spine)
    core = np.hypot(x, y - 4.75)
    front = (z > 0.6) * torso
    lit = np.maximum(lit, front * np.exp(-((core - 0.2) / 0.035) ** 2))
    return h, who, lit


def alien(name, body, height, look, shape=None, skin=("#8a9aa0", None), keep=0.8, before=None, build=None, bones=(), boots=True, size=2048, weave=9.0, photo="skin_young_caucasian_male_bare", headblend=1.0, flat=None, plain=False, head=None):
    b = Being(body, height)
    b.bones += list(bones)
    B = b.b
    # Everything below is drawn for a head of one size in one place, so bring this head there first.
    eye = lambda: B.v[B.meta["joints"]["eye.L____head"]].mean(0) * [0, 1, 1]
    k = (9.3003 - 8.22) / (B.v[:B.fv.max() + 1, 1].max() - eye()[1])
    B.v *= k
    B.v += np.array([0, 8.22, 1.3]) - eye()
    B.settle()
    if before:
        before(B)
    if shape:
        skull(B, shape, keep, headblend, flat)
    B.settle()
    n = B.fv.max() + 1
    G = np.stack([B.w[:n, [INDEX[k] for k in ks]].sum(1) for ks in (("hips", "spine", "chest", "clavL", "clavR"), ("armL", "armR"), ("foreL", "foreR"), ("thighL", "thighR"), ("shinL", "shinR"))], 1)
    keepv = B.v[:n].copy()
    if look.get("suit"):
        # Real thickness, so the outline changes and not only the light on it.
        h, _, _ = armour(B.v[:n], G, B.j, look)
        nor = smooth_normals(B.v[:n], tris(B.fv))
        off = np.clip(1 - B.w[:n, [INDEX[k] for k in ("head", "neck", "handL", "handR", "curlL", "curlR")]].sum(1) * 2, 0, 1)
        B.v[:n] += nor * ((h * 0.1 + 0.03) * off)[:, None]
    hidden = np.zeros(0, int)
    if boots:
        hidden = b.wear("shoes_shoes01", "shoe", tint=lambda a: grey(a) * H(look["dark"]) * 2.6, rough=0.45, grow=0.02)
    uvs, ok, where = b.skin(photo, hidden, rough=look.get("skinrough", 0.5), suit=True, detail=0.3, keep=(lambda c: c[:, 1] < head["neck"] - 0.06) if head else None)
    rest = np.concatenate([keepv, G], 1)
    col, pattern = H(skin[0]), skin[1]
    # the body as a suit, or as bare skin with its own pattern
    for k, part in enumerate(("head", "hand", "cloth")):
        x, y, w, h = BOX[part]
        q = where == k
        T, U = tris(B.fv[q]), tris_like(B.fv[q], B.fu[q])
        uv = (uvs[part] * N - [x, y]) / [w, h]
        val, hit = mh.raster(uv, U, rest[T], (w, h))
        P, a = val[..., :3], b.s.area(part)
        if part == "cloth" and look.get("suit"):
            hh, who, lit = armour(P, val[..., 3:], B.j, look)
            cloth = H(look["suit"])
            c = np.choose(who.astype(int)[..., None], [cloth, H(look["plate"]), H(look["trim"]), H(look["dark"])])
            u, v = np.mgrid[0:h, 0:w]
            fine = (np.sin(u * 1.3) * np.sin(v * 1.3)) * (who == 0) * 0.1
            grime = noise3(P * 2.2) * 0.6 + noise3(P * 7) * 0.4
            wear = np.clip(np.abs(hh.clip(0, 1) - np.asarray(Image.fromarray((hh.clip(0, 1) * 255).astype("u1")).filter(ImageFilter.GaussianBlur(4))) / 255.0) * 2.4 * (noise3(P * 9, 4) > 0.45), 0, 0.5)
            c = c * (0.82 + 0.3 * grime)[..., None] + wear[..., None] * 0.35
            bare = STEP(0, 0.02, P[..., 1] - look["collar"] + 0.22 * STEP(0.2, 0.9, P[..., 2])) * STEP(0.9, 0.8, np.abs(P[..., 0])) if "collar" in look else np.zeros(hh.shape)
            hem = np.exp(-((P[..., 1] - look.get("collar", -9) + 0.05 + 0.22 * STEP(0.2, 0.9, P[..., 2])) / 0.035) ** 2) * (np.abs(P[..., 0]) < 0.95)
            c = c + (H(look["trim"]) - c) * hem[..., None]; c = c + (col * (0.9 + 0.16 * noise3(P * 5))[..., None] - c) * bare[..., None]; lit = lit * (1 - bare); hh = hh * (1 - bare)
            b.s.map[a] = np.dstack([np.clip(c * (1 - lit[..., None] * 0.6), 0, 1), np.ones((h, w))])
            b.s.orm[a] = np.dstack([1 - bare, np.where(who == 0, 0.78, look.get("rough", 0.34)) + 0.18 * grime - 0.1, np.where(who == 0, 0.0, look.get("metal", 0.75)) * (1 - bare)])
            b.s.light[a] = lit[..., None] * H(look["glow"])
            b.s.nor[a] = bumps(hh * 1.0 + fine + noise3(P * 26) * 0.03, 1.5)
            b.glows = True
        else:
            g = grey(b.s.map[a][..., :3]) if part != "cloth" else np.full((h, w, 1), 0.7)
            g = g / np.median(g)
            if plain and part == "head":
                g = np.ones_like(g)
                b.s.nor[a] = [0, 0, 1]
            c = np.clip(g ** 0.9, 0.25, 1.5) * col
            if pattern:
                pc, ph, pr = pattern(P, c)
                b.s.map[a][..., :3] = np.clip(pc, 0, 1)
                b.s.map[a][..., 3] = 1
                b.s.orm[a] = np.dstack([np.ones((h, w)), pr, np.zeros((h, w))])
                if part == "head":
                    b.s.map[a][~hit, :3] = np.median(b.s.map[a][hit][:, :3], 0)
                    ph = np.where(hit, ph, np.median(ph[hit]))
                m = bumps(ph, 1.6) + b.s.nor[a] * [1, 1, 0] * 0.5
                b.s.nor[a] = m / np.linalg.norm(m, axis=-1, keepdims=True)
            else:
                b.s.map[a][..., :3] = np.clip(c, 0, 1)
                b.s.map[a][..., 3] = 1
    if head:
        on_neck(b, B, head, look)
    if build:
        build(b, B)
    b.finish(name, size)


def on_neck(b, B, head, look):
    """A sculpted head, and the collar of the suit it comes out of."""
    y0, y1 = B.j["neck"][1], B.j["head"][1]
    def weigh(v):
        w = np.zeros((len(v), len(b.bones)))
        k = STEP(y0 + 0.2, y1 - 0.15, v[:, 1] + 0.8 * np.maximum(0, v[:, 2] - 0.6))
        w[:, INDEX["head"]], w[:, INDEX["neck"]] = k, 1 - k
        return w
    n = B.fv.max() + 1
    ring = B.v[:n][(np.abs(B.v[:n, 1] - head["neck"]) < 0.13) & (B.w[:n, INDEX["neck"]] + B.w[:n, INDEX["head"]] + B.w[:n, INDEX["chest"]] > 0.6)]
    ring = ring[np.abs(ring[:, 0]) < 1.1]
    c, r = (ring.min(0) + ring.max(0)) / 2, (ring.max(0) - ring.min(0)) / 2
    print("neck", c.round(2), r.round(2))
    heads.sculpt(b, "head", BOX["hair"], head["form"], head["tone"], head["lo"], head["hi"], weigh, want=head.get("want", 9000), res=head.get("res", 0.03))
    swatch(b.s, 6, look["plate"], 0.3, 0.8); swatch(b.s, 7, look["glow"], 0.4, 0, 1.0)
    w = lambda v: np.where(np.arange(len(b.bones)) == INDEX["neck"], 0.6, np.where(np.arange(len(b.bones)) == INDEX["chest"], 0.4, 0.0))[None].repeat(len(v), 0)
    for dy, grow, thick, sw in ((-0.05, 0.05, (0.07, 0.15), 6), (0.1, 0.05, (0.022, 0.022), 7)):
        t = np.linspace(0, 2 * np.pi, 41)
        v, f = tube(np.stack([c[0] + np.sin(t) * (r[0] + grow), head["neck"] + dy + head.get("tilt", 0.12) * -np.cos(t), c[2] + np.cos(t) * (r[2] + grow)], 1), np.repeat([thick], 41, 0), 8)
        b.solid(v, f, "neck", "gem", np.repeat(gem(sw), len(v), 0), w(v))


def iris(b, i, rim, mid, pupil, slit=1.0, white=None):
    """One of two painted eyes: threads of colour round a pupil, and a dark edge."""
    x, y, w, h = BOX["eyes"]; h //= 2
    Y, X_ = np.mgrid[0:h, 0:w]; u, v = (X_ + 0.5) / w * 2 - 1, (Y + 0.5) / h * 2 - 1
    r, a = np.hypot(u, v), np.arctan2(v, u)
    th = noise3(np.stack([np.cos(a) * 9, np.sin(a) * 9, r * 1.5], -1)) * 0.6 + noise3(np.stack([np.cos(a) * 22, np.sin(a) * 22, r * 2], -1), 4) * 0.4
    c = H(mid) * (0.45 + 1.0 * th)[..., None] * (1 - STEP(0.45, 0.8, r))[..., None] + H(rim) * (0.5 + 0.8 * th)[..., None] * STEP(0.45, 0.8, r)[..., None]
    c = c * (1 - 0.85 * STEP(0.78, 0.9, r))[..., None]
    c = c * STEP(pupil * 0.9, pupil * 1.15, np.hypot(u / slit, v))[..., None]
    s = np.s_[y + i * h:y + (i + 1) * h, x:x + w]
    b.s.map[s] = np.dstack([np.clip(c, 0, 1), np.ones((h, w))]); b.s.orm[s] = [1, 0.06, 0]


def look_out(b, c, r, R, i, name="head"):
    """A wet eyeball with a painted iris on the side that looks out."""
    v, f, _ = ball(c, np.array(r), R, 26, 18)
    q = (v - c) @ R / r
    u = np.stack([q[:, 0] * 0.5 + 0.5, (-q[:, 1] * 0.5 + 0.5 + i) / 2], 1)
    back = q[:, 2] < 0
    u[back] = [0.5, (0.97 + i) / 2]
    x, y, w, h = BOX["eyes"]
    W = np.zeros((len(v), len(b.bones))); W[:, INDEX[name]] = 1
    b.mesh(v, W, f, (u.clip(0.004, 0.996) * [w, h] + [x, y]) / N, f)


def spots(dark, light, scale=1.0, amount=0.5):
    def f(P, c):
        n = noise3(P * 2.1 * scale) * 0.6 + noise3(P * 5.3 * scale, 2) * 0.4
        fine = noise3(P * 22, 5)
        k = STEP(0.5, 0.75, n)[..., None] * amount
        c = c * (1 - k) + c * H(dark) * k * 1.4
        up = STEP(0.62, 0.85, noise3(P * 3.7, 9))[..., None] * amount
        c = c * (1 - up * 0.5) + H(light) * up * 0.5
        return c * (0.94 + 0.12 * fine[..., None]), fine * 0.12 + n * 0.1, 0.42 + 0.2 * fine
    return f


@make
def grey_():
    eye, size, R = A(0.47, 8.2, 1.08), A(0.34, 0.55, 0.26), rot(-0.16, 0.6, -0.62)
    def form(p):
        q = X(p)
        d = egg(q, A(0, 8.86, 0.3), A(1.1, 0.98, 1.3))
        d = add(d, egg(q, A(0, 7.98, 0.76), A(0.66, 0.86, 0.66)), 0.42)
        d = add(d, egg(q, A(0, 7.3, 1.08), A(0.2, 0.16, 0.22)), 0.26)                       # chin
        d = add(d, egg(q, A(0.5, 7.86, 1.0), A(0.2, 0.16, 0.28)), 0.2)                      # cheek bones
        d = add(d, rod(q, A(0.1, 8.5, 1.45), A(0.86, 8.86, 0.95), 0.07, 0.05), 0.24)        # brow
        d = add(d, egg(q, eye, size + 0.06, R), 0.17)                                      # lids
        d = cut(d, egg(q, eye + R @ A(0, 0, 0.1), size + A(-0.015, -0.015, 0.06), R), 0.05)
        d = add(d, chain(q, [(0, 8.3, 1.3, 0.05), (0, 8.0, 1.4, 0.055), (0, 7.84, 1.44, 0.07)]), 0.16)
        d = cut(d, egg(q, A(0.06, 7.78, 1.5), A(0.02, 0.045, 0.07), rot(0, 0, 0.35)), 0.03)
        w = 7.53 - 0.18 * q[..., 0] ** 2
        d = add(d, egg(q - np.stack([0 * w, w - 0.035, 0 * w], -1), A(0, 0, 1.31), A(0.23, 0.05, 0.09)), 0.07)
        d = add(d, egg(q - np.stack([0 * w, w + 0.035, 0 * w], -1), A(0, 0, 1.315), A(0.22, 0.04, 0.085)), 0.07)
        d = cut(d, egg(q - np.stack([0 * w, w, 0 * w], -1), A(0, 0, 1.4), A(0.25, 0.013, 0.12)), 0.018)
        d = cut(d, rod(q, A(0.3, 7.72, 1.35), A(0.33, 7.4, 1.2), 0.03, 0.02), 0.14)         # folds beside the mouth
        d = cut(d, egg(q, A(0.72, 7.98, 0.12), A(0.12, 0.05, 0.03)), 0.06)                  # where an ear would be
        n = rod(q, A(0, 7.7, 0.42), A(0, 6.35, 0.25), 0.33, 0.4)
        n = add(n, rod(q, A(0.42, 7.55, 0.25), A(0.1, 6.5, 0.62), 0.05, 0.07), 0.14)
        n = add(n, rod(q, A(0, 7.3, 0.72), A(0, 6.5, 0.62), 0.07, 0.09), 0.1)
        return add(d, n, 0.2)
    def tone(P, g, shade):
        n = noise3(P * 1.6) * 0.5 + noise3(P * 4.2, 2) * 0.3 + noise3(P * 11, 3) * 0.2
        c = H("#8c9a9e") * (0.72 + 0.5 * n)[:, None]
        c = c + (H("#a98d8c") - c) * (0.34 * np.exp(-((P[:, 1] - 7.75) / 0.5) ** 2) * STEP(0.9, 1.5, P[:, 2]))[:, None]
        q = X(P); ring = egg(q, eye, size + 0.05, R)
        c = c * (1 - 0.62 * np.exp(-np.maximum(ring, 0) / 0.11))[:, None]
        vein = np.abs(noise3(P * A(2.4, 2.0, 2.4) + noise3(P * 5, 8)[:, None] * 0.5, 12) - 0.5)
        v = np.exp(-(vein / 0.012) ** 2) * STEP(8.5, 9.0, P[:, 1])
        c = c * (1 - 0.13 * v)[:, None] + H("#5b7486") * (0.07 * v)[:, None]
        spot = STEP(0.66, 0.9, noise3(P * 7.5, 21) + 0.1 * noise3(P * 24, 22)) * STEP(8.4, 9.0, P[:, 1])
        c = c * (1 - 0.2 * spot)[:, None]
        d1, d2, who = cells(P * 30, 5)
        pore = STEP(0.0, 0.35, d2 - d1)
        line = np.abs(noise3(P * A(1.6, 11, 1.6), 14) - 0.5)
        crease = np.exp(-(line / 0.03) ** 2) * STEP(0.3, 0.7, noise3(P * 3.1, 19)) * (STEP(8.55, 8.8, P[:, 1]) * STEP(0.8, 1.2, P[:, 2]) * 0.8 + 0.5 * STEP(7.3, 7.0, P[:, 1]))
        crease = crease + np.exp(-(np.abs(noise3(P * 6, 17) - 0.5) / 0.03) ** 2) * np.exp(-np.maximum(ring, 0) / 0.12) * 0.8
        c = c * (1 - 0.13 * crease)[:, None] * (0.93 + 0.1 * pore)[:, None]
        return c, pore * 0.0035 - crease * 0.011 + v * 0.008 + noise3(P * 9, 6) * 0.01, 0.43 + 0.2 * (1 - pore) + 0.12 * n - 0.1 * np.exp(-np.maximum(ring, 0) / 0.05)
    def build(b, B):
        swatch(b.s, 0, "#030305", 0.045)
        for s in (-1, 1):
            v, f, _ = ball(eye * [s, 1, 1], size + 0.025, rot(-0.16, s * 0.6, s * -0.62), 34, 24)
            b.solid(v, f, "head", "gem", np.repeat(gem(0), len(v), 0))
    alien("grey", {**macro(muscle=0.22, weight=0.12, height=0.3), "neck/neck-scale-horiz-decr": 1.0, "neck/neck-scale-depth-decr": 1.0, "neck/neck-scale-vert-incr": 0.8}, 1.5,
          {"suit": "#23292f", "plate": "#5b6873", "trim": "#39434c", "dark": "#14181c", "glow": "#7fd0ff", "lit": (1,), "skinrough": 0.42}, None, ("#8c9a9e", spots("#6f7f88", "#c3cccb", 1.2, 0.45)), before=lambda B: narrow(B, 0.2, 0.25), build=build,
          head={"form": form, "tone": tone, "neck": 6.75, "lo": A(0, 6.5, -1.2), "hi": A(1.3, 10.0, 1.9), "res": 0.024, "want": 11000})


@make
def nordic():
    b_extra = {"chin/chin-prominent-incr": 0.3, "head/head-oval": 0.6, "cheek/l-cheek-bones-incr": 0.6, "cheek/r-cheek-bones-incr": 0.6, "head/head-scale-vert-incr": 0.25, "eyes/l-eye-corner2-up": 0.5, "eyes/r-eye-corner2-up": 0.5, "nose/nose-base-up": 0.2, "mouth/mouth-scale-horiz-decr": 0.3, "chin/chin-height-incr": 0.3}
    def build(b, B):
        face(b, "male", "ice", "eyebrow001", "#d9c08a")
        b.wear("hair_long01", "hair", tint=lambda a: (grey(a).clip(0.02, 1) / 0.3) ** 0.45 * H("#c9a868") * 0.95, alpha=1.25, rough=0.5)
        b.s.put("head", tex("skin_young_caucasian_male_bare"), CROP["head"], 0.5)
        alive(b, "male", "long01", "#a98a50", "eyebrow001", 0.15, 260)
    alien("nordic", {**macro(muscle=0.72, weight=0.42, height=0.75), **b_extra}, 2.0, {"suit": "#8d95a3", "plate": "#c9ced6", "trim": "#9a7630", "dark": "#343a46", "glow": "#ffd889", "lit": (1, 2), "rough": 0.28, "metal": 0.35, "skinrough": 0.5}, None, ("#d9a583", None), build=build)


def scales(P, c):
    big = STEP(0.3, 0.75, noise3(P * 1.1, 3))
    k = 7.5 + 4 * 0
    d1, d2, who = cells(P * k, 2)
    edge = STEP(0.02, 0.24, d2 - d1)
    belly = STEP(0.75, 1.25, P[..., 2]) * (P[..., 1] < 7.75) * STEP(1.0, 0.4, np.abs(P[..., 0]))
    band = STEP(0.46, 0.66, noise3(P * np.array([1.2, 3.2, 1.6]), 7))
    c = c * (0.62 + 0.55 * who)[..., None] * (0.45 + 0.55 * edge)[..., None]
    c = c * (1 - band * 0.45)[..., None] + H("#c9b56a") * (belly * 0.4)[..., None] * (0.5 + 0.5 * edge)[..., None]
    return c, edge * 0.9 + who * 0.3 + big * 0.1, 0.36 + 0.3 * (1 - edge) + 0.12 * who


@make
def reptilian():
    eye, R = A(0.53, 8.34, 1.02), rot(0, 0.95, 0)
    lip = lambda q: 7.79 - 0.06 * np.cos((q[..., 2] - 0.9) * 3.2) + 0.16 * STEP(1.2, 0.55, q[..., 2])
    def form(p):
        q = X(p)
        d = egg(q, A(0, 8.5, 0.2), A(0.8, 0.72, 1.05))
        d = add(d, egg(q, A(0, 8.02, 1.4), A(0.5, 0.34, 0.98)), 0.28)                       # snout
        d = add(d, egg(q, A(0.16, 8.03, 2.16), A(0.24, 0.2, 0.28)), 0.16)
        d = add(d, rod(q, A(0, 8.5, 1.2), A(0, 8.26, 2.15), 0.1, 0.07), 0.16)               # ridge
        d = add(d, egg(q, A(0, 7.6, 1.25), A(0.46, 0.2, 1.02)), 0.12)                       # lower jaw
        d = add(d, egg(q, A(0.58, 7.88, 0.5), A(0.32, 0.46, 0.5)), 0.22)                    # jaw muscle
        d = add(d, rod(q, A(0.2, 8.5, 1.5), A(0.66, 8.66, 0.72), 0.09, 0.15), 0.13)         # brow
        d = add(d, rod(q, A(0.34, 8.1, 1.5), A(0.72, 8.12, 0.7), 0.05, 0.1), 0.14)
        d = add(d, egg(q, eye, A(0.25, 0.22, 0.2), R), 0.07)
        d = cut(d, egg(q, eye + R @ A(0, 0, 0.12), A(0.17, 0.125, 0.2), R), 0.04)
        d = cut(d, egg(q, A(0.19, 8.12, 2.36), A(0.045, 0.05, 0.1), rot(0.3, 0.5, 0.5)), 0.05)
        m = np.maximum(np.abs(q[..., 1] - lip(q)) - 0.012, np.maximum(0.5 - q[..., 2], -d - 0.16))
        ridge = np.exp(-((np.abs(q[..., 1] - lip(q)) - 0.06) / 0.035) ** 2) * STEP(0.5, 0.9, q[..., 2])
        d = cut(d - 0.022 * ridge, m, 0.03)
        d = cut(d, egg(q, A(0.84, 8.2, 0.2), A(0.08, 0.13, 0.1)), 0.07)
        n = rod(q, A(0, 7.9, 0.1), A(0, 6.6, 0.3), 0.7, 0.92)
        n = add(n, rod(q, A(0.62, 7.6, 0.2), A(0.3, 6.6, 0.75), 0.1, 0.14), 0.25)
        n = add(n, egg(q, A(0, 7.2, 0.95), A(0.24, 0.5, 0.2)), 0.25)
        return add(d, n, 0.3)
    def tone(P, g, shade):
        q = X(P); e = egg(q, eye, A(0.2, 0.17, 0.2), R); mouth = np.abs(P[:, 1] - lip(q)) + 9 * (P[:, 2] < 0.6)
        small = np.maximum(np.exp(-np.maximum(e, 0) / 0.16), np.maximum(STEP(7.5, 7.0, P[:, 1]) * STEP(0.5, 0.8, P[:, 2]) * 0.4, 0))
        fine = small > 0.42
        b1, b2, w1 = cells(P * 7.5, 2); c1, c2, w2 = cells(P * 17, 3)
        edge = np.where(fine, STEP(0.02, 0.3, c2 - c1), STEP(0.02, 0.2, b2 - b1)); who = np.where(fine, w2, w1)
        dome = np.where(fine, 0.012, 0.03) * edge * (1 - 0.5 * np.where(fine, c1, b1))
        plates = np.exp(-((mouth - 0.06) / 0.03) ** 2)
        seg = STEP(0.0, 0.12, np.abs(((P[:, 2] + 0.35 * q[:, 0]) * 7.5) % 1 - 0.5))
        edge = edge * (1 - plates) + seg * plates; dome = dome * (1 - plates) + 0.025 * seg * plates
        under = STEP(0.15, -0.5, g[:, 1]) * STEP(0.3, 0.9, P[:, 2])
        band = STEP(0.5, 0.64, noise3(P * A(1.3, 1.6, 3.4), 7)); n = noise3(P * 2.2, 9)
        c = H("#566f36") * (0.5 + 0.55 * who + 0.35 * n)[:, None]
        c = c * (1 - 0.5 * band * (1 - under))[:, None]
        c = c + (H("#b7a676") * (0.7 + 0.35 * who)[:, None] - c) * (0.85 * np.maximum(under, 0.55 * plates))[:, None]
        c = c + (H("#8a4a22") - c) * (0.5 * np.exp(-np.maximum(e, 0) / 0.09))[:, None]
        c = c * (0.3 + 0.7 * edge)[:, None]
        grit = noise3(P * 42, 11)
        return c * (0.9 + 0.2 * grit)[:, None], dome + grit * 0.0025, 0.3 + 0.35 * (1 - edge) + 0.15 * grit
    tail = [("tail%d" % i, "hips" if i == 0 else "tail%d" % (i - 1)) for i in range(5)]
    def build(b, B):
        swatch(b.s, 2, "#4a3f26", 0.42); swatch(b.s, 3, "#d9cfae", 0.28)
        iris(b, 0, "#7a2c08", "#f2a51e", 0.62, 0.2); iris(b, 1, "#7a2c08", "#f2a51e", 0.62, 0.2)
        for s in (-1, 1):
            m = A(s, 1, 1); look_out(b, eye * m, (0.19, 0.19, 0.19), rot(0, s * 0.95, 0), 0)
            for i in range(4):                      # spikes along the back of the jaw and the brow
                a = onto(form, [0, 8.1, 0.1], [s * 1.0, 0.55 - i * 0.3, -0.35 - 0.12 * i]); o = np.array([s * 0.75, 0.25 - i * 0.1, -0.75]); k = 0.42 - 0.05 * i
                v, f = tube([a - o * 0.1, a + o * k * 0.5, a + o * k + [0, 0.05, 0]], [0.1, 0.06, 0.006], 10); b.solid(v, f, "head", "gem", np.repeat(gem(2), len(v), 0))
            a = onto(form, [0, 8.5, 0.1], [s * 0.55, 1.0, -0.15])      # horns
            t = np.linspace(0, 1, 12)[:, None]; way = a + t * A(s * 0.35, 0.55, -0.75) * 1.25 + t * t * A(-s * 0.1, 0.1, -0.35)
            ringed = 0.17 * (1 - t[:, 0]) ** 0.8 * (1 + 0.05 * np.sin(t[:, 0] * 40)) + 0.008
            v, f = tube(way - A(s * 0.03, 0.08, -0.05), ringed, 14); b.solid(v, f, "head", "gem", np.repeat(gem(2), len(v), 0))
            for i, z_ in enumerate((2.18, 2.0, 1.82, 1.62, 1.42, 1.24)):    # teeth
                y_ = lip(A(0, 0, z_)) + 0.02; a = onto(form, [0, y_ + 0.05, z_ - 0.1 * (i == 0)], [s, 0, 0.15 * (i < 2)]) + A(-s * 0.035, 0, 0); k = (0.17, 0.1, 0.13, 0.08, 0.1, 0.07)[i]
                v, f = tube([a, a + [s * 0.012, -k * 0.6, 0.01], a + [0, -k, 0]], [0.03, 0.022, 0.003], 7); b.solid(v, f, "head", "gem", np.repeat(gem(3), len(v), 0))
        for i in range(9):
            ang = 0.15 + i * 0.27; a = onto(form, [0, 8.3 if i < 7 else 7.6, 0.1], [0, np.cos(ang), -np.sin(ang)]); k = 0.24 + 0.2 * np.sin(min(i, 6) / 6 * np.pi)
            o = A(0, np.cos(ang + 0.5), -np.sin(ang + 0.5))
            v, f = tube([a - o * 0.08, a + o * k * 0.55, a + o * k + [0, 0, -0.06]], [[0.045, 0.14], [0.03, 0.08], [0.005, 0.008]], 8); b.solid(v, f, "head" if i < 7 else "neck", "gem", np.repeat(gem(2), len(v), 0))
        # the tail follows five bones of its own
        at = B.j["hips"] + [0, 0.35, -0.75]
        P = [at + np.array([0, -t * 3.1 + 0.9 * t * t * 1.9, -t * 6.4]) for t in np.linspace(0, 1, 26)]
        rad = [0.62 * (1 - t) ** 0.8 + 0.03 for t in np.linspace(0, 1, 26)]
        v, f = tube(P, rad, 18)
        w = np.zeros((len(v), len(b.bones)))
        ids = [n for n, _ in b.bones]
        t = np.clip(-(v[:, 2] - at[2]) / 6.4, 0, 0.9999) * 5
        for i in range(5):
            w[:, ids.index("tail%d" % i)] = np.clip(1 - np.abs(t - i - 0.5), 0, 1)
        w[:, 0] = np.clip(0.5 - t, 0, 1)
        w /= w.sum(1, keepdims=True)
        x, y, ww, hh = BOX["extra"]
        n = 18
        uv = np.zeros((len(v), 2))
        k = np.arange(26 * n)
        uv[:26 * n, 0], uv[:26 * n, 1] = (k // n) / 25, np.abs((k % n) / n * 2 - 1)
        uv[-2:, 0] = [0, 1]
        Y, X = np.mgrid[0:hh, 0:ww]
        T = X / ww
        Q = np.stack([np.sin(Y / hh * np.pi) * 0.6 * (1.1 - T), np.cos(Y / hh * np.pi) * 0.6 * (1.1 - T), -T * 6.4], -1)
        c, h, r = scales(Q + [0, 5, 0], np.ones((hh, ww, 1)) * H("#5f7f3c"))
        a = b.s.area("extra")
        b.s.map[a] = np.dstack([np.clip(c, 0, 1), np.ones((hh, ww))]); b.s.nor[a] = bumps(h, 1.6); b.s.orm[a] = np.dstack([np.ones((hh, ww)), r, np.zeros((hh, ww))])
        b.solid(v, f, "hips", "extra", uv, w)
        b.tail += [("tail%d" % i, P[int(i * 5)]) for i in range(5)]
    alien("reptilian", {**macro(muscle=1.0, weight=0.62, height=0.9), "neck/neck-scale-horiz-incr": 1.0, "neck/neck-scale-depth-incr": 0.7}, 2.15, {"suit": "#1d211b", "plate": "#3a3d33", "trim": "#75591f", "dark": "#15160f", "glow": "#ff9a2a", "lit": (1,), "skinrough": 0.4}, None, ("#5f7f3c", scales), build=build, bones=tail,
          head={"form": form, "tone": tone, "neck": 7.0, "lo": A(0, 6.75, -1.2), "hi": A(1.25, 9.5, 2.7), "res": 0.026, "want": 12000})


def chitin(P, c):
    n = noise3(P * 1.7) * 0.6 + noise3(P * 6, 2) * 0.4
    ring = np.abs(np.sin(P[..., 1] * 5.5 + np.sin(P[..., 0] * 1.5)))
    line = STEP(0.0, 0.16, ring)
    speck = STEP(0.72, 0.8, noise3(P * 15, 8))
    c = c * (0.6 + 0.75 * n)[..., None] * (0.35 + 0.65 * line)[..., None]
    c = c * (1 - speck[..., None] * 0.55) + H("#d8d060") * (STEP(0.66, 0.9, noise3(P * 2.4, 4)) * 0.22)[..., None]
    return c, line * 1.0 + noise3(P * 12, 3) * 0.12, 0.24 + 0.22 * n


@make
def mantis():
    def form(p):
        q = X(p)
        d = egg(q, A(0, 8.62, 0.66), A(0.78, 0.36, 0.44))
        d = add(d, egg(q, A(0, 8.2, 0.9), A(0.42, 0.56, 0.36)), 0.3)
        d = add(d, egg(q, A(0.8, 8.7, 0.74), A(0.4, 0.5, 0.36), rot(-0.15, 0, -0.42)), 0.12)    # the bowls the eyes sit in
        d = add(d, egg(q, A(0, 8.4, 1.16), A(0.24, 0.22, 0.1)), 0.05)                          # shield
        d = add(d, egg(q, A(0, 7.86, 1.1), A(0.28, 0.22, 0.2)), 0.05)
        d = add(d, egg(q, A(0, 7.52, 1.12), A(0.2, 0.2, 0.15)), 0.035)
        d = add(d, rod(q, A(0.27, 7.86, 0.92), A(0.25, 7.36, 1.06), 0.14, 0.09), 0.04)         # jaws
        d = add(d, rod(q, A(0.25, 7.36, 1.06), A(0.05, 7.12, 1.2), 0.09, 0.02), 0.04)
        d = add(d, egg(q, A(0.24, 8.66, 1.06), A(0.09, 0.09, 0.08)), 0.06)                     # roots of the feelers
        d = add(d, rod(q, A(0.3, 9.0, 0.7), A(0.42, 9.12, 0.5), 0.1, 0.05), 0.1)
        n = rod(q, A(0, 7.9, 0.5), A(0, 6.5, 0.3), 0.24, 0.3) - 0.025 * np.abs(np.sin(q[..., 1] * 13))
        return add(d, n, 0.14)
    def tone(P, g, shade):
        q = X(P); n = noise3(P * 1.9) * 0.6 + noise3(P * 6, 2) * 0.4
        c = H("#86a035") * (0.62 + 0.6 * n)[:, None]
        c = c + (H("#c9c56a") - c) * (0.55 * STEP(8.1, 7.3, P[:, 1]))[:, None]
        c = c + (H("#5a3b1c") - c) * (0.55 * STEP(7.35, 7.1, P[:, 1]) + 0.3 * STEP(0.55, 0.75, noise3(P * A(3, 2, 3), 5)))[:, None]
        v = np.exp(-(np.abs(noise3(P * 5, 12) - 0.5) / 0.02) ** 2)
        c = c * (1 - 0.3 * v)[:, None]
        d1, d2, who = cells(P * 26, 5); bump = np.exp(-(d1 / 0.3) ** 2) * (who > 0.45)
        hair = STEP(0.6, 0.75, noise3(P * A(30, 8, 30), 6)) * STEP(7.9, 7.3, P[:, 1])
        mid = np.exp(-(P[:, 0] / 0.02) ** 2) * STEP(8.3, 8.6, P[:, 1])
        c = c * (1 - 0.45 * mid)[:, None] * (1 + 0.25 * bump)[:, None]
        return c, bump * 0.008 - v * 0.006 - mid * 0.02 + hair * 0.006, 0.2 + 0.2 * n + 0.2 * hair
    def build(b, B):
        swatch(b.s, 0, "#2a3a0a", 0.06); swatch(b.s, 1, "#b9c84a", 0.3); swatch(b.s, 2, "#7d9130", 0.32); swatch(b.s, 3, "#e8ff7a", 0.3, 0, 1.0); swatch(b.s, 4, "#3f4a16", 0.3)
        # eyes with thousands of tiny lenses
        x, y, ww, hh = BOX["extra"]
        Y, X = np.mgrid[0:hh, 0:ww]
        hexa = np.cos(X * 0.72) + np.cos(X * 0.36 + Y * 0.6235) + np.cos(X * 0.36 - Y * 0.6235)
        a = b.s.area("extra")
        t = (Y / hh)[..., None]
        b.s.map[a] = np.dstack([H("#6f7f1c") * (0.35 + 0.5 * np.sin(t * 3.1)) + (hexa[..., None] > 1.2) * 0.05, np.ones((hh, ww))]); b.s.nor[a] = bumps(hexa * 0.25, 1.0); b.s.orm[a] = np.dstack([np.ones((hh, ww)), np.full((hh, ww), 0.1), np.full((hh, ww), 0.15)])
        for s in (-1, 1):
            v, f, u = ball(np.array([s * 0.86, 8.72, 0.86]), np.array([0.44, 0.58, 0.47]), rot(-0.15, 0, -s * 0.42), 32, 24)
            b.solid(v, f, "head", "extra", u)
            v, f, _ = ball(np.array([s * 1.02, 8.76, 1.24]), np.array([0.07, 0.09, 0.06])); b.solid(v, f, "head", "gem", np.repeat(gem(0), len(v), 0))
            P = [np.array([s * (0.24 + 0.95 * t ** 1.3), 8.66 + 2.6 * t - 0.75 * t * t, 1.1 + 0.6 * np.sin(t * 2.6) - 1.3 * t * t]) for t in np.linspace(0, 1, 18)]
            v, f = tube(P, [0.055 * (1 - t) + 0.012 for t in np.linspace(0, 1, 18)], 7); b.solid(v, f, "head", "gem", np.repeat(gem(1), len(v), 0))
            v, f = tube([[s * 0.16, 7.5, 1.12], [s * 0.24, 7.2, 1.3], [s * 0.2, 7.0, 1.28], [s * 0.15, 6.88, 1.34]], [0.035, 0.045, 0.03, 0.022], 8); b.solid(v, f, "head", "gem", np.repeat(gem(4), len(v), 0))
            for i, (dx, dz) in enumerate(((0, 0), (0.12, 0.05))):
                v, f, _ = ball(np.array([s * (0.1 + dx * 0.6), 8.92 + dz, 1.12 - dz]), np.array([0.05, 0.05, 0.05]), None, 10, 8); b.solid(v, f, "head", "gem", np.repeat(gem(3), len(v), 0))
            A, D = B.j["fore" + ("L" if s > 0 else "R")], B.j["hand" + ("L" if s > 0 else "R")]
            d = (D - A) / np.linalg.norm(D - A)
            side = np.cross(d, [s * 1.0, 0, 0]); side /= np.linalg.norm(side)
            for i in range(6):
                a0 = A + (D - A) * (0.2 + i * 0.13) + side * 0.3
                v, f = tube([a0 - side * 0.12, a0 + side * 0.16, a0 + side * 0.42 + d * 0.22], [0.09, 0.06, 0.01], 7); b.solid(v, f, "fore" + ("L" if s > 0 else "R"), "gem", np.repeat(gem(1), len(v), 0))
    alien("mantis", {**macro(muscle=0.45, weight=0.05, height=1.0), "neck/neck-scale-horiz-decr": 1.0, "neck/neck-scale-depth-decr": 1.0, "neck/neck-scale-vert-incr": 1.0}, 2.2, {"suit": "#2a3114", "plate": "#4e5c26", "trim": "#7c8a34", "dark": "#2c3312", "glow": "#d3f82b", "lit": (2,), "metal": 0.25, "rough": 0.26, "skinrough": 0.3}, None, ("#7f9a34", chitin), before=lambda B: narrow(B, 0.42, 0.42), build=build,
          head={"form": form, "tone": tone, "neck": 6.8, "lo": A(0, 6.55, -0.2), "hi": A(1.4, 9.5, 1.5), "res": 0.022, "want": 10000})


def feathers(P, c):
    """Rows of small overlapping feathers."""
    a = np.arctan2(P[..., 0], P[..., 2] - 0.2)
    rows = P[..., 1] * 4.6
    k = np.floor(rows)
    r = np.maximum(np.hypot(P[..., 0], P[..., 2] - 0.2), 0.3)
    m = np.round(r.clip(0.3, 3) * 2.2) * 6
    u = (a / (2 * np.pi) * m + 0.5 * (k % 2)) % 1 - 0.5
    v = rows - k
    tip = STEP(0.0, 0.2, v - 1.6 * u * u * 1.4 + 0.12)
    shaft = np.exp(-(u / 0.035) ** 2) * 0.35
    barb = np.sin((np.abs(u) * 26 + v * 9)) * 0.08
    n = noise3(P * 2.2, 3)
    white = STEP(0.9, 1.35, P[..., 2]) * (P[..., 1] < 8.0) * STEP(0.55, 0.2, np.abs(P[..., 0]))
    c = c * (0.6 + 0.7 * n)[..., None] * (0.38 + 0.62 * tip)[..., None] * (1 + barb + shaft)[..., None]
    c = c * (1 - white * 0.75)[..., None] + H("#e6eef5") * (white * 0.75 * (0.5 + 0.5 * tip))[..., None]
    c = c + H("#3ad0d8") * (STEP(0.55, 0.85, noise3(P * 1.4, 6)) * 0.2 * tip)[..., None]
    return c, tip * (0.7 + 0.3 * v) + shaft * 0.5 + barb * 0.5, 0.5 + 0.15 * n


@make
def blue_avian():
    eye, R = A(0.46, 8.48, 0.98), rot(0, 1.0, 0)
    gape = lambda q: 8.06 - 0.1 * STEP(1.3, 2.1, q[..., 2]) + 0.02 * np.sin(q[..., 2] * 5)
    def beak(q):
        u = chain(q * [1.15, 1, 1], [(0, 8.3, 1.2, 0.3), (0, 8.3, 1.55, 0.26), (0, 8.2, 1.88, 0.19), (0, 8.02, 2.12, 0.115), (0, 7.78, 2.2, 0.03)], k=0.12)
        u = cut(u, q[..., 1] - gape(q) - 0.01 + 9.0 * STEP(1.96, 2.04, q[..., 2]), 0.02)
        l = chain(q * [1.1, 1, 1], [(0, 8.02, 1.1, 0.22), (0, 7.97, 1.5, 0.16), (0, 7.93, 1.95, 0.04)], k=0.08)
        return np.minimum(u, cut(l, gape(q) - 0.014 - q[..., 1], 0.015))
    def form(p, whole=True):
        q = X(p)
        d = egg(q, A(0, 8.62, 0.35), A(0.7, 0.68, 0.9))
        d = add(d, egg(q, A(0, 8.3, 0.9), A(0.47, 0.44, 0.5)), 0.24)
        d = add(d, egg(q, A(0.3, 8.0, 0.75), A(0.3, 0.26, 0.4)), 0.2)
        d = add(d, rod(q, A(0.2, 8.66, 1.3), A(0.62, 8.8, 0.66), 0.06, 0.1), 0.1)             # the stern brow
        d = add(d, egg(q, eye, A(0.24, 0.22, 0.15), R), 0.06)
        d = cut(d, egg(q, eye + R @ A(0, 0, 0.13), A(0.17, 0.155, 0.16), R), 0.03)
        n = rod(q, A(0, 8.2, 0.2), A(0, 6.6, 0.3), 0.58, 0.66)
        d = add(d, n, 0.35)
        if not whole:
            return d
        k = cut(add(d, beak(q), 0.05), egg(q, A(0.17, 8.36, 1.45), A(0.06, 0.028, 0.05), rot(0, 0, 0.3)), 0.025)
        return k
    def tone(P, g, shade):
        q = X(P); k = STEP(0.045, 0.0, beak(q)) * STEP(1.0, 1.12, P[:, 2]); e = egg(q, eye, A(0.19, 0.175, 0.15), R)
        skin = np.maximum(np.exp(-np.maximum(e, 0) / 0.045), 0)
        # small feathers lie back from the beak and grow towards the neck
        far = np.linalg.norm((P - A(0, 8.3, 1.25)) * A(1, 1, 1), axis=1)
        rows = 21 * np.log1p(far * 1.1) + 1.5 * noise3(P * 3.5, 15) + 0.35 * noise3(P * 16, 16); i = np.floor(rows); v = rows - i
        a = np.arctan2(P[:, 0], P[:, 1] - 8.25 + 0.0001) + 0.05 * noise3(P * 7, 17)
        m = np.round(9 + 46 * np.sin(np.clip(i / 21 * 0.9, 0, 1.45)))
        u = (a / (2 * np.pi) * m * 2 + 0.5 * (i % 2)) % 1 - 0.5
        tip = STEP(0.0, 0.28, (1 - v) - 2.0 * u * u + 0.1); shaft = np.exp(-(u / 0.05) ** 2); barb = np.sin(np.abs(u) * 46 + v * 15)
        n = noise3(P * 2.1, 3); own = noise3(np.stack([i, np.floor(a * m / np.pi + 0.5 * (i % 2)), 0 * i], 1) * 1.7, 5)
        c = H("#2a62c8") * (0.45 + 0.5 * n + 0.22 * own)[:, None]
        pale = np.maximum(STEP(8.15, 7.8, P[:, 1]) * STEP(0.35, 0.8, P[:, 2]), 0)
        c = c + (H("#dfe8ee") - c) * (0.8 * pale)[:, None]
        dark = np.exp(-((np.abs(P[:, 1] - 8.46 + 0.3 * (0.9 - P[:, 2])) / 0.11) ** 2)) * STEP(1.05, 0.8, P[:, 2]) * STEP(-0.5, 0.1, P[:, 2])
        c = c + (H("#0c1838") - c) * (0.85 * dark)[:, None]
        c = c + H("#35c8d8") * (0.35 * STEP(0.6, 0.85, own) * STEP(8.7, 9.0, P[:, 1]))[:, None]
        c = c * (0.58 + 0.42 * tip)[:, None] * (1 + 0.1 * barb + 0.14 * shaft)[:, None]
        fine = tip * 0.009 * (0.5 + 0.5 * v) + shaft * 0.004 + barb * 0.0016
        horn = H("#e09a1e") * (0.75 + 0.45 * noise3(P * A(8, 8, 2.2), 8))[:, None]
        horn = horn + (H("#1b1712") - horn) * (0.92 * STEP(1.72, 2.1, P[:, 2] + 0.35 * (8.1 - P[:, 1])))[:, None]
        horn = horn + (H("#f0c23c") - horn) * (0.7 * STEP(1.5, 1.38, P[:, 2]))[:, None]
        c = c + (horn - c) * k[:, None]
        c = c + (H("#d8b23a") - c) * (STEP(0.45, 0.8, skin))[:, None]
        grow = np.abs(np.sin(P[:, 2] * 32 + noise3(P * 6) * 3)) * 0.0016 + noise3(P * 30, 4) * 0.003
        return c, fine * (1 - k) * (1 - STEP(0.4, 0.8, skin)) + grow * k + noise3(P * 24, 7) * 0.006 * skin, (0.56 + 0.12 * n) * (1 - k) + 0.24 * k
    def leaf(a, d, up, L, W, curl):
        """One long feather, as a thin bent leaf."""
        d, up = np.asarray(d, float) / np.linalg.norm(d), np.asarray(up, float)
        s = np.cross(d, up); s /= np.linalg.norm(s)
        nn = np.cross(s, d)
        v, f, u = [], [], []
        for i in range(9):
            t = i / 8
            w = W * np.sin(np.pi * min(1, 0.12 + t * 0.95) ** 0.8) * (1 if t < 0.95 else 0.4)
            c = np.asarray(a) + d * L * t + nn * curl * t * t
            for k in (-1, 0, 1):
                v.append(c + s * w * k + nn * (0.03 if k == 0 else 0)); u.append([t, 0.5 + 0.5 * k])
        for i in range(8):
            for k in (0, 1):
                q = i * 3 + k
                f += [[q, q + 1, q + 3], [q + 1, q + 4, q + 3]]
        return np.array(v), np.array(f), np.array(u)
    def build(b, B):
        x, y, ww, hh = BOX["extra"]
        Y, X = np.mgrid[0:hh, 0:ww]
        T, S = X / ww, np.abs(Y / hh * 2 - 1)
        c = H("#1c56c8") * (0.7 + 0.5 * T[..., None]) + H("#48d6e6") * (np.exp(-((T - 0.82) / 0.07) ** 2 - (S / 0.5) ** 2))[..., None] * 0.8
        barb = np.sin(X * 0.35 - S * 90) * 0.5 + 0.5
        shaft = np.exp(-(S / 0.045) ** 2)
        a = b.s.area("extra")
        b.s.map[a] = np.dstack([np.clip(c * (0.72 + 0.28 * barb)[..., None] + shaft[..., None] * 0.4, 0, 1), np.ones((hh, ww))]); b.s.nor[a] = bumps(barb * 0.25 + shaft, 1.2); b.s.orm[a] = np.dstack([np.ones((hh, ww)), np.full((hh, ww), 0.42), np.zeros((hh, ww))])
        iris(b, 0, "#8a3a06", "#ffb41e", 0.46); iris(b, 1, "#8a3a06", "#ffb41e", 0.46)
        for s in (-1, 1):
            look_out(b, eye * A(s, 1, 1), (0.185, 0.185, 0.16), rot(0, s * 1.0, 0), 0)
        for i in range(9):
            k = (i - 4) / 4
            v, f, u = leaf([k * 0.42, 9.18 - abs(k) * 0.12, 0.35], [k * 0.75, 1.25 - abs(k) * 0.35, -0.75], [0, 0.4, 1], 1.55 - abs(k) * 0.45, 0.17, -0.5); b.solid(v, f, "head", "extra", u)
        for i in range(14):
            t = (i + 0.5) / 14 * np.pi - np.pi / 2
            v, f, u = leaf([np.sin(t) * 0.55, 7.35, 0.25 - np.cos(t) * 0.55], [np.sin(t) * 0.75, -1.0, -np.cos(t) * 0.7], [np.sin(t), 0.6, -np.cos(t)], 1.35, 0.24, 0.1); b.solid(v, f, "neck", "extra", u)
        for s, n in ((1, "L"), (-1, "R")):
            F, D = B.j["fore" + n], B.j["hand" + n]; d = (D - F) / np.linalg.norm(D - F)
            out = np.cross(d, [0, 0, 1.0]) * s; out = -np.cross(d, [s * 1.0, 0, 0]); out /= np.linalg.norm(out)
            for i in range(8):
                a0 = F + (D - F) * (0.02 + i * 0.12) - out * -0.22
                v, f, u = leaf(a0, out * 0.9 - d * (0.55 + 0.05 * i), [s, 0.2, 0], 1.5 - i * 0.09, 0.2, 0.15); b.solid(v, f, "fore" + n, "extra", u)
    alien("blue_avian", {**macro(muscle=0.5, weight=0.2, height=0.85), "neck/neck-scale-vert-incr": 0.6}, 2.05, {"suit": "#14233f", "plate": "#27406f", "trim": "#9c772e", "dark": "#101a2c", "glow": "#7fe0ff", "lit": (1, 2), "rough": 0.3, "metal": 0.6}, None, ("#2f6fd0", feathers), build=build,
          head={"form": form, "tone": tone, "neck": 6.85, "lo": A(0, 6.6, -0.8), "hi": A(1.1, 9.6, 2.4), "res": 0.024, "want": 11000})


@make
def officer():
    """An officer of the Galactic Federation: white plates over navy, and a helmet with one dark pane."""
    def pane(q):      # how far inside the edge of the visor
        side = np.abs(q[..., 0]); top = 8.86 - 0.16 * side ** 2; low = 8.02 + 0.34 * np.clip(side - 0.35, 0, 1) - 0.1 * np.clip(0.35 - side, 0, 1)
        return np.minimum(np.minimum(top - q[..., 1], q[..., 1] - low), (q[..., 2] - 0.42 + 0.25 * (q[..., 1] - 8.4)) * 0.8)
    def form(p):
        q = X(p)
        d = egg(q, A(0, 8.56, 0.26), A(0.96, 1.0, 1.16))
        d = add(d, egg(q, A(0, 7.98, 0.62), A(0.7, 0.56, 0.84)), 0.3)                    # jaw guard
        d = add(d, rod(q, A(0, 9.52, 0.75), A(0, 9.1, -0.75), 0.07, 0.1), 0.1)           # crest
        d = add(d, egg(q, A(0.93, 8.36, 0.2), A(0.15, 0.34, 0.34)), 0.05)                # ear cups
        d = cut(d, egg(q, A(1.07, 8.36, 0.2), A(0.07, 0.2, 0.2)), 0.03)
        k = pane(q)
        d = d + 0.035 * STEP(0.0, 0.03, k)                                               # the pane sits a little deep
        d = d - 0.03 * np.exp(-((k + 0.05) / 0.035) ** 2) * (q[..., 2] > 0.3)
        d = cut(d, egg(q, A(0.3, 7.7, 1.36), A(0.13, 0.035, 0.1), rot(0, 0.3, 0.2)), 0.02)   # vents
        d = cut(d, egg(q, A(0.27, 7.58, 1.28), A(0.11, 0.03, 0.1), rot(0, 0.3, 0.2)), 0.02)
        return add(d, rod(q, A(0, 7.6, 0.25), A(0, 6.35, 0.28), 0.56, 0.62), 0.03)
    def tone(P, g, shade):
        q = X(P); k = pane(q); glass = STEP(0.0, 0.02, k); neck = STEP(0.05, 0.02, rod(q, A(0, 7.72, 0.25), A(0, 6.35, 0.28), 0.56, 0.62))
        n = noise3(P * 2.4) * 0.6 + noise3(P * 8, 2) * 0.4
        c = H("#dfe5ec") * (0.86 + 0.2 * n)[:, None]
        seam = np.exp(-((np.abs(q[:, 0]) - 0.3) / 0.012) ** 2) * (P[:, 1] > 8.95) + np.exp(-((P[:, 2] + 0.1) / 0.012) ** 2) * (P[:, 1] < 8.9)
        band = STEP(0.2, 0.17, q[:, 0]) * (P[:, 1] > 8.9)
        c = c + (H("#1f56e0") - c) * band[:, None]
        rim = np.exp(-((k + 0.03) / 0.03) ** 2) * (P[:, 2] > 0.3)
        c = c + (H("#1a2130") - c) * (0.9 * np.maximum(rim, np.clip(seam, 0, 1)))[:, None]
        wear = STEP(0.6, 0.9, noise3(P * A(3, 9, 3), 6)) * STEP(0.5, 0.8, noise3(P * 40, 7)) * 0.3
        c = c * (1 - 0.35 * wear)[:, None]
        c = c + (H("#05080f") - c) * glass[:, None]
        ribs = 0.5 + 0.5 * np.sin(P[:, 1] * 46)
        c = c + (H("#141a26") * (0.6 + 0.6 * ribs)[:, None] - c) * neck[:, None]
        fine = -0.012 * np.clip(seam, 0, 1) * (1 - glass) + 0.02 * ribs * neck + noise3(P * 30, 4) * 0.002 * (1 - glass)
        return c, fine, (0.26 + 0.2 * n + 0.2 * wear) * (1 - glass) * (1 - neck) + 0.03 * glass + 0.7 * neck
    def build(b, B):
        swatch(b.s, 0, "#8fdcff", 0.3, 0, 1.0)
        for s in (-1, 1):
            t = np.linspace(0, 2 * np.pi, 25); v, f = tube(np.stack([np.full(25, s * 1.055), 8.36 + np.sin(t) * 0.23, 0.2 + np.cos(t) * 0.23], 1), np.repeat([[0.022, 0.022]], 25, 0), 8)
            b.solid(v, f, "head", "gem", np.repeat(gem(0), len(v), 0))
    alien("officer", {**macro(muscle=0.82, weight=0.5, height=0.8)}, 1.94, {"suit": "#141d33", "plate": "#dfe5ec", "trim": "#173f9e", "dark": "#0d1220", "glow": "#8fdcff", "lit": (1, 2), "rough": 0.3, "metal": 0.25}, None, ("#141a26", None), build=build,
          head={"form": form, "tone": tone, "neck": 7.0, "lo": A(0, 6.6, -1.2), "hi": A(1.3, 9.9, 1.9), "res": 0.024, "want": 9000}, size=1024)


@make
def feline():
    """One of the cat people: a short muzzle, a fringe of mane and ears that stand up."""
    eye, R = A(0.37, 8.46, 1.03), rot(-0.1, 0.36, 0.28)
    def form(p):
        q = X(p)
        d = egg(q, A(0, 8.62, 0.25), A(0.86, 0.8, 1.02))
        d = add(d, egg(q, A(0, 8.0, 1.05), A(0.5, 0.38, 0.52)), 0.26)                      # muzzle
        d = add(d, egg(q, A(0.2, 7.99, 1.44), A(0.25, 0.21, 0.2)), 0.08)                   # whisker pads
        d = add(d, rod(q, A(0, 8.62, 1.16), A(0, 8.24, 1.58), 0.15, 0.13), 0.14)          # bridge
        d = add(d, egg(q, A(0, 8.2, 1.66), A(0.15, 0.08, 0.08)), 0.03)                    # nose
        d = add(d, egg(q, A(0, 7.68, 1.22), A(0.25, 0.17, 0.27)), 0.1)                    # chin
        d = add(d, egg(q, A(0.55, 8.0, 0.62), A(0.34, 0.42, 0.42)), 0.24)                 # cheeks
        d = add(d, rod(q, A(0.12, 8.64, 1.2), A(0.66, 8.84, 0.8), 0.09, 0.1), 0.12)
        d = add(d, egg(q, eye, A(0.25, 0.2, 0.2), R), 0.07)
        d = cut(d, egg(q, eye + R @ A(0, 0, 0.14), A(0.18, 0.105, 0.17), R), 0.03)
        d = cut(d, egg(q, A(0.075, 8.17, 1.75), A(0.035, 0.028, 0.06), rot(0, 0, 0.5)), 0.02)
        w = 7.87 + 0.05 * np.cos(np.clip(q[..., 0], 0, 0.4) * 7)
        d = cut(d, np.maximum(np.maximum(np.abs(q[..., 1] - w) - 0.008, 0.9 - q[..., 2]), np.maximum(q[..., 0] - 0.34, -d - 0.12)), 0.02)
        d = cut(d, egg(q, A(0, 8.0, 1.72), A(0.01, 0.12, 0.08)), 0.02)
        ear = rod(q, A(0.55, 9.1, 0.18), A(0.82, 9.98, 0.1), 0.34, 0.05)
        ear = cut(ear, egg(q, A(0.68, 9.5, 0.44), A(0.17, 0.42, 0.22), rot(0, 0, -0.3)), 0.05)
        d = add(d, ear, 0.1)
        n = rod(q, A(0, 7.95, 0.1), A(0, 6.6, 0.3), 0.66, 0.84)
        return add(d, n, 0.34)
    def tone(P, g, shade):
        q = X(P); e = egg(q, eye, A(0.2, 0.15, 0.17), R); n = noise3(P * 1.9, 3)
        # short hair, combed back from the nose
        way = P - A(0, 8.15, 1.9); far = np.linalg.norm(way, axis=1); a = np.arctan2(way[:, 0], way[:, 1]); b_ = np.arctan2(way[:, 2], np.hypot(way[:, 0], way[:, 1]))
        hair = noise3(np.stack([a * 46, b_ * 46, far * 5.0], 1), 11) * 0.6 + noise3(np.stack([a * 90, b_ * 90, far * 9.0], 1), 12) * 0.4
        c = H("#b98346") * (0.62 + 0.45 * n + 0.45 * (hair - 0.5))[:, None]
        pale = np.maximum(STEP(8.12, 7.9, P[:, 1]) * STEP(0.7, 1.2, P[:, 2]), 0.8 * np.exp(-((egg(q, eye + A(0, -0.24, 0), A(0.2, 0.08, 0.2), R)) / 0.08).clip(0) ** 2))
        pale = np.maximum(pale, STEP(7.7, 7.2, P[:, 1]) * STEP(0.3, 0.8, P[:, 2]))
        c = c + (H("#eadcc0") * (0.8 + 0.4 * (hair - 0.3))[:, None] - c) * (0.85 * np.clip(pale, 0, 1))[:, None]
        bars = STEP(0.15, 0.55, np.sin((q[:, 0] + 0.1 * noise3(P * 3, 5)) * 24)) * STEP(8.85, 9.05, P[:, 1]) * STEP(1.0, 0.6, q[:, 0]) * STEP(-0.6, 0.2, P[:, 2])
        tear = np.exp(-((q[:, 0] - 0.24 - 0.12 * (8.3 - P[:, 1])) / 0.035) ** 2) * STEP(8.42, 8.3, P[:, 1]) * STEP(7.95, 8.1, P[:, 1]) * STEP(0.9, 1.1, P[:, 2])
        spot = STEP(0.6, 0.72, noise3(P * 9, 22)) * STEP(0.3, -0.3, P[:, 2]) * (1 - pale.clip(0, 1))
        c = c + (H("#3a2414") - c) * (0.75 * np.clip(bars * 0.7 + tear + 0.6 * spot, 0, 1))[:, None]
        c = c + (H("#140d0a") - c) * (0.95 * np.exp(-np.maximum(e, 0) / 0.035))[:, None]
        nose = STEP(0.04, 0.0, egg(q, A(0, 8.2, 1.68), A(0.14, 0.075, 0.1)))
        c = c + (H("#6b3a34") * (0.8 + 0.3 * noise3(P * 40, 8))[:, None] - c) * nose[:, None]
        inner = STEP(0.05, 0.0, egg(q, A(0.68, 9.5, 0.44), A(0.17, 0.42, 0.24), rot(0, 0, -0.3)))
        c = c + (H("#c99a86") - c) * (0.7 * inner)[:, None]
        dots = STEP(0.25, 0.1, np.hypot((P[:, 1] * 14) % 1 - 0.5, (P[:, 2] * 12 + np.floor(P[:, 1] * 14) * 0.5) % 1 - 0.5)) * np.exp(-((egg(q, A(0.2, 8.0, 1.52), A(0.18, 0.13, 0.2))) / 0.04).clip(0) ** 2)
        c = c * (1 - 0.55 * dots)[:, None]
        return c, (hair - 0.5) * 0.02 * (1 - nose) + noise3(P * 45, 9) * 0.004 * nose, 0.68 - 0.1 * hair - 0.4 * nose
    def build(b, B):
        iris(b, 0, "#4a3008", "#e8b52a", 0.5, 0.45); iris(b, 1, "#4a3008", "#e8b52a", 0.5, 0.45)
        swatch(b.s, 2, "#8a5a2c", 0.8); swatch(b.s, 3, "#efe6d4", 0.5)
        r = np.random.default_rng(4)
        for s in (-1, 1):
            look_out(b, eye * A(s, 1, 1), (0.18, 0.18, 0.17), rot(-0.06, s * 0.36, 0), 0)
            for i in range(7):      # whiskers
                a = onto(form, [0, 8.02, 1.45], [s * 1.0, -0.25 + i * 0.1, 0.35]); o = A(s * (0.55 + 0.25 * r.random()), -0.18 + i * 0.07, -0.16)
                v, f = tube([a, a + o * 0.5 + [0, 0.03, 0], a + o], [0.006, 0.0045, 0.001], 5); b.solid(v, f, "head", "gem", np.repeat(gem(3), len(v), 0))
    alien("feline", {**macro(muscle=0.85, weight=0.4, height=0.75)}, 2.02, {"suit": "#2a2420", "plate": "#7d6138", "trim": "#c79a45", "dark": "#191512", "glow": "#ffc65a", "lit": (1,), "skinrough": 0.6}, None, ("#a87840", spots("#5a3a1c", "#d8b078", 1.6, 0.5)), build=build,
          head={"form": form, "tone": tone, "neck": 6.95, "lo": A(0, 6.6, -1.2), "hi": A(1.35, 10.3, 2.0), "res": 0.024, "want": 12000})


if __name__ == "__main__":
    warnings.filterwarnings("ignore")
    want = sys.argv[3:] or list(ALL)
    for w in want:
        ALL[w]()
