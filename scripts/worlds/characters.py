"""Builds the beings of Every World as small rigged GLB files.

  npm pack ara3d-data && tar xzf ara3d-data-*.tgz
  python3 scripts/worlds/characters.py package/assets public/games/worlds [name ...]

The base body, skin, clothes and hair are MakeHuman's, released under CC0 1.0. The aliens are shaped and painted here.
"""
import sys, warnings
import numpy as np
from PIL import Image, ImageFilter
import mh
from shapes import ball, rot, tube
from mh import BONES, INDEX, Body, Rig, between, bumps, glb, macro, pack, raster, webp

mh.ROOT, OUT = sys.argv[1], sys.argv[2]
N = 2048
# Where each thing lives in the one picture of a character: x, y, width, height.
BOX = {"head": (0, 0, 620, 1180), "cloth": (628, 0, 1196, 1196), "eyes": (1832, 0, 212, 212), "brow": (1832, 220, 212, 212), "lash": (1832, 440, 212, 212), "gem": (1832, 660, 212, 530), "hair": (0, 1206, 838, 838), "shoe": (846, 1206, 418, 418), "skin": (846, 1630, 418, 414), "hand": (1272, 1206, 772, 392), "extra": (1272, 1606, 772, 438)}
CROP = {"head": (0.632, 0.165, 0.368, 0.70), "hand": (0.355, 0.78, 0.415, 0.215), "cloth": (0, 0, 1, 1), "skin": (0, 0, 1, 1)}
H = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0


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
        r = {"map": im(m, size, 84), "normal": im(self.nor * 0.5 + 0.5, size // 2, 86), "orm": im(self.orm, size // 4, 70)}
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


def smooth_normals(v, f):
    n = np.zeros_like(v)
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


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
def person(name, sex, race, skin, outfit, shoes, hair, height, muscle=0.5, weight=0.5, age="young", size=1024, clothes=None, haircolor=None, eyes="brown", extra=None, outfit_tex=None, brow="eyebrow001", shoe_tint=None, wipe=(), grow=0):
    b = Being({**macro(sex, race, "old" if age == "old" else "young", muscle, weight, height=min(1, max(0, 0.5 + (height - (1.76 if sex == "male" else 1.64)) * 1.6))), **(extra or {})}, height)
    hidden = [b.wear("outfit_" + outfit, "cloth", outfit_tex, clothes, wipe=wipe, grow=grow)]
    if shoes:
        hidden.append(b.wear("shoes_" + shoes, "shoe", tint=shoe_tint))
    b.skin(f"skin_{age}_{skin}_{sex}" + ("" if tex(f"skin_{age}_{skin}_{sex}_bare") is None else "_bare"), np.concatenate(hidden), light=None if size > 1024 else "male1591" if sex == "male" else "female1605")
    face(b, sex, eyes, brow, haircolor)
    if hair:
        b.wear("hair_" + hair, "hair", tint=dye(haircolor, 0.1) if haircolor else None, alpha=1.25, rough=0.5)
    b.finish(name, size)
    return b


def face(b, sex, eyes, brow, haircolor):
    p = b.b.fit("eyes_high-poly")
    b.s.put("eyes", tex("eyes_" + eyes), rough=0.08, alpha=1)
    b.mesh(p["v"], p["w"], p["fv"], to_box(p["uv"], "eyes"), p["fu"])
    b.wear("eyebrows_" + brow, "brow", tint=dye(haircolor, 0.1, 0.7) if haircolor else None, alpha=1.5)
    if sex == "female":
        b.wear("eyelashes_eyelashes01", "lash", alpha=1.5)


ALL = {}
def make(f):
    ALL[f.__name__] = f
    return f


@make
def human():
    person("human", "male", "caucasian", "caucasian", "male_casualsuit05", "shoes02", "short02", 1.84, 0.74, 0.5, size=2048, haircolor="#3a2415", eyes="green", extra={"chin/chin-width-incr": 0.35, "head/head-square": 0.4, "chin/chin-prominent-incr": 0.3})


# The people of Halo City. Everyone is made up.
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


@make
def agent():
    person("agent", "male", "caucasian", "caucasian", "toigo_male_double-breasted_suit", "shoes06", "short02", 1.88, 0.72, 0.55, clothes=lambda a: a * 0.75, shoe_tint=dye("#0b0b0d"), eyes="grey", haircolor="#17120f", extra={"head/head-square": 0.7, "chin/chin-width-incr": 0.5})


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


STEP = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))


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


def alien(name, body, height, look, shape=None, skin=("#8a9aa0", None), keep=0.8, before=None, build=None, bones=(), boots=True, size=2048, weave=9.0, photo="skin_young_caucasian_male_bare", headblend=1.0, flat=None, plain=False):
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
    uvs, ok, where = b.skin(photo, hidden, rough=look.get("skinrough", 0.5), suit=True, detail=0.3)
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
            b.s.map[a] = np.dstack([np.clip(c * (1 - lit[..., None] * 0.6), 0, 1), np.ones((h, w))])
            b.s.orm[a] = np.dstack([np.ones((h, w)), np.where(who == 0, 0.78, look.get("rough", 0.34)) + 0.18 * grime - 0.1, np.where(who == 0, 0.0, look.get("metal", 0.75))])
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
    if build:
        build(b, B)
    b.finish(name, size)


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
    shape = lambda p: melt(ell(p, np.array([0, 8.78, 0.42]), np.array([1.12, 1.02, 1.32])), ell(p, np.array([0, 7.75, 0.95]), np.array([0.52, 0.86, 0.62])), 0.55)
    def build(b, B):
        swatch(b.s, 0, "#020204", 0.05)
        for s in (-1, 1):
            v, f, _ = ball(np.array([s * 0.4, 8.2, 1.26]), np.array([0.34, 0.56, 0.24]), rot(-0.3, s * 0.55, s * 0.55), 28, 20)
            b.solid(v, f, "head", "gem", np.repeat(gem(0), len(v), 0))
    alien("grey", {**macro(muscle=0.22, weight=0.12, height=0.3), "neck/neck-scale-horiz-decr": 1.0, "neck/neck-scale-depth-decr": 1.0, "neck/neck-scale-vert-incr": 0.8}, 1.5,
          {"suit": "#23292f", "plate": "#5b6873", "trim": "#39434c", "dark": "#14181c", "glow": "#7fd0ff", "lit": (1,), "skinrough": 0.42}, shape, ("#98a5a8", spots("#6f7f88", "#c3cccb", 1.2, 0.45)), keep=0.35, before=lambda B: narrow(B, 0.2, 0.25), build=build, flat=lambda v: v[:, 1] > 7.86)


@make
def nordic():
    b_extra = {"chin/chin-prominent-incr": 0.3, "head/head-oval": 0.6, "cheek/l-cheek-bones-incr": 0.6, "cheek/r-cheek-bones-incr": 0.6}
    def build(b, B):
        face(b, "male", "ice", "eyebrow001", "#d9c08a")
        b.wear("hair_long01", "hair", tint=lambda a: (grey(a).clip(0.02, 1) / 0.3) ** 0.45 * H("#c9a868") * 0.95, alpha=1.25, rough=0.42)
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
    def shape(p):
        q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
        d = ell(q, np.array([0, 8.42, 0.38]), np.array([0.86, 0.88, 1.12]))
        d = melt(d, ell(q, np.array([0, 7.86, 1.5]), np.array([0.6, 0.44, 0.98])), 0.4)
        d = melt(d, ell(q, np.array([0, 7.55, 1.2]), np.array([0.58, 0.36, 0.95])), 0.25)
        d = melt(d, ell(q, np.array([0.46, 8.52, 1.12]), np.array([0.3, 0.2, 0.46])), 0.2)
        return melt(d, ell(q, np.array([0.62, 7.7, 0.62]), np.array([0.34, 0.5, 0.5])), 0.3)
    tail = [("tail%d" % i, "hips" if i == 0 else "tail%d" % (i - 1)) for i in range(5)]
    def build(b, B):
        swatch(b.s, 0, "#e8a81c", 0.08, 0, 0.35); swatch(b.s, 1, "#050403", 0.1); swatch(b.s, 2, "#6b5a2c", 0.4); swatch(b.s, 3, "#e9dfc4", 0.3)
        for s in (-1, 1):
            c = np.array([s * 0.52, 8.3, 1.3]); R = rot(0, s * 0.85, 0)
            v, f, _ = ball(c, np.array([0.17, 0.155, 0.13]), R); b.solid(v, f, "head", "gem", np.repeat(gem(0), len(v), 0))
            v, f, _ = ball(c + R @ np.array([0, 0, 0.075]), np.array([0.035, 0.12, 0.07]), R); b.solid(v, f, "head", "gem", np.repeat(gem(1), len(v), 0))
            for i in range(3):
                a = np.array([s * (0.62 + i * 0.05), 8.62 - i * 0.24, 0.35 - i * 0.12]); v, f = tube([a, a + [s * 0.16, 0.12, -0.22], a + [s * 0.24, 0.2, -0.5]], [0.13, 0.08, 0.01], 8); b.solid(v, f, "head", "gem", np.repeat(gem(2), len(v), 0))
        for i in range(7):
            t = i / 6
            a = np.array([0, 9.2 - 1.9 * t ** 1.6, 0.75 - 1.75 * np.sin(t * 1.9)]); k = 0.34 - 0.12 * abs(t - 0.35)
            v, f = tube([a, a + [0, k * 0.7, -k * 0.5], a + [0, k * 1.2, -k * 1.4]], [[0.06, 0.17], [0.045, 0.1], [0.008, 0.01]], 8); b.solid(v, f, "head", "gem", np.repeat(gem(2), len(v), 0))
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
    alien("reptilian", {**macro(muscle=1.0, weight=0.62, height=0.9), "neck/neck-scale-horiz-incr": 1.0, "neck/neck-scale-depth-incr": 0.7}, 2.15, {"suit": "#1d211b", "plate": "#3a3d33", "trim": "#75591f", "dark": "#15160f", "glow": "#ff9a2a", "lit": (1,), "skinrough": 0.4}, shape, ("#5f7f3c", scales), keep=0.7, build=build, bones=tail)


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
    def shape(p):
        q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
        d = ell(q, np.array([0, 8.55, 0.65]), np.array([0.92, 0.5, 0.62]))
        d = melt(d, ell(q, np.array([0.55, 8.72, 0.72]), np.array([0.42, 0.42, 0.44])), 0.3)
        return melt(d, ell(q, np.array([0, 7.75, 0.98]), np.array([0.34, 0.85, 0.36])), 0.42)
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
            v, f, u = ball(np.array([s * 0.86, 8.72, 0.86]), np.array([0.46, 0.6, 0.5]), rot(-0.15, 0, -s * 0.42), 30, 22)
            b.solid(v, f, "head", "extra", u)
            v, f, _ = ball(np.array([s * 1.02, 8.76, 1.24]), np.array([0.07, 0.09, 0.06])); b.solid(v, f, "head", "gem", np.repeat(gem(0), len(v), 0))
            P = [np.array([s * (0.24 + 0.95 * t ** 1.3), 9.0 + 2.3 * t - 0.75 * t * t, 0.95 + 0.75 * np.sin(t * 2.6) - 1.3 * t * t]) for t in np.linspace(0, 1, 18)]
            v, f = tube(P, [0.055 * (1 - t) + 0.012 for t in np.linspace(0, 1, 18)], 7); b.solid(v, f, "head", "gem", np.repeat(gem(1), len(v), 0))
            v, f = tube([[s * 0.2, 7.2, 1.22], [s * 0.3, 6.98, 1.36], [s * 0.1, 6.72, 1.4]], [0.09, 0.07, 0.012], 8); b.solid(v, f, "head", "gem", np.repeat(gem(4), len(v), 0))
            for i, (dx, dz) in enumerate(((0, 0), (0.12, 0.05))):
                v, f, _ = ball(np.array([s * (0.1 + dx * 0.6), 8.92 + dz, 1.12 - dz]), np.array([0.05, 0.05, 0.05]), None, 10, 8); b.solid(v, f, "head", "gem", np.repeat(gem(3), len(v), 0))
            A, D = B.j["fore" + ("L" if s > 0 else "R")], B.j["hand" + ("L" if s > 0 else "R")]
            d = (D - A) / np.linalg.norm(D - A)
            side = np.cross(d, [s * 1.0, 0, 0]); side /= np.linalg.norm(side)
            for i in range(6):
                a0 = A + (D - A) * (0.2 + i * 0.13) + side * 0.3
                v, f = tube([a0 - side * 0.12, a0 + side * 0.16, a0 + side * 0.42 + d * 0.22], [0.09, 0.06, 0.01], 7); b.solid(v, f, "fore" + ("L" if s > 0 else "R"), "gem", np.repeat(gem(1), len(v), 0))
    alien("mantis", {**macro(muscle=0.45, weight=0.05, height=1.0), "neck/neck-scale-horiz-decr": 1.0, "neck/neck-scale-depth-decr": 1.0, "neck/neck-scale-vert-incr": 1.0}, 2.2, {"suit": "#2a3114", "plate": "#4e5c26", "trim": "#7c8a34", "dark": "#2c3312", "glow": "#d3f82b", "lit": (2,), "metal": 0.25, "rough": 0.26, "skinrough": 0.3}, shape, ("#7f9a34", chitin), keep=0.25, before=lambda B: narrow(B, 0.42, 0.42), build=build, flat=lambda v: v[:, 1] > 0, plain=True)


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
    def shape(p):
        q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
        d = ell(q, np.array([0, 8.5, 0.5]), np.array([0.82, 0.86, 1.05]))
        d = melt(d, ell(q, np.array([0, 8.18, 1.25]), np.array([0.46, 0.44, 0.52])), 0.4)
        return melt(d, ell(q, np.array([0, 7.45, 0.45]), np.array([0.62, 0.7, 0.62])), 0.4)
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
        swatch(b.s, 0, "#0a0a10", 0.05); swatch(b.s, 1, "#e3a22a", 0.28); swatch(b.s, 2, "#ffc53a", 0.12, 0, 0.25); swatch(b.s, 3, "#8f5f14", 0.3)
        x, y, ww, hh = BOX["extra"]
        Y, X = np.mgrid[0:hh, 0:ww]
        T, S = X / ww, np.abs(Y / hh * 2 - 1)
        c = H("#1c56c8") * (0.7 + 0.5 * T[..., None]) + H("#48d6e6") * (np.exp(-((T - 0.82) / 0.07) ** 2 - (S / 0.5) ** 2))[..., None] * 0.8
        barb = np.sin(X * 0.35 - S * 90) * 0.5 + 0.5
        shaft = np.exp(-(S / 0.045) ** 2)
        a = b.s.area("extra")
        b.s.map[a] = np.dstack([np.clip(c * (0.72 + 0.28 * barb)[..., None] + shaft[..., None] * 0.4, 0, 1), np.ones((hh, ww))]); b.s.nor[a] = bumps(barb * 0.25 + shaft, 1.2); b.s.orm[a] = np.dstack([np.ones((hh, ww)), np.full((hh, ww), 0.42), np.zeros((hh, ww))])
        # beak: the upper half hooks over the lower one
        up = [[0, 8.24, 1.45], [0, 8.27, 1.85], [0, 8.16, 2.2], [0, 7.9, 2.42], [0, 7.7, 2.42]]
        v, f = tube(up, [[0.36, 0.27], [0.27, 0.21], [0.17, 0.15], [0.08, 0.09], [0.01, 0.01]], 16); b.solid(v, f, "head", "gem", np.repeat(gem(1), len(v), 0))
        v, f = tube([[0, 7.98, 1.4], [0, 7.93, 1.8], [0, 7.9, 2.12]], [[0.3, 0.13], [0.19, 0.09], [0.02, 0.02]], 14); b.solid(v, f, "head", "gem", np.repeat(gem(3), len(v), 0))
        for s in (-1, 1):
            R = rot(0, s * 0.95, 0); c = np.array([s * 0.56, 8.45, 1.12])
            v, f, _ = ball(c, np.array([0.19, 0.19, 0.12]), R); b.solid(v, f, "head", "gem", np.repeat(gem(2), len(v), 0))
            v, f, _ = ball(c + R @ np.array([0, 0, 0.07]), np.array([0.11, 0.11, 0.075]), R); b.solid(v, f, "head", "gem", np.repeat(gem(0), len(v), 0))
        for i in range(9):
            k = (i - 4) / 4
            v, f, u = leaf([k * 0.42, 9.18 - abs(k) * 0.12, 0.35], [k * 0.75, 1.25 - abs(k) * 0.35, -0.75], [0, 0.4, 1], 1.55 - abs(k) * 0.45, 0.17, -0.5); b.solid(v, f, "head", "extra", u)
        for i in range(14):
            t = (i + 0.5) / 14 * np.pi - np.pi / 2
            v, f, u = leaf([np.sin(t) * 0.55, 7.35, 0.25 - np.cos(t) * 0.55], [np.sin(t) * 0.75, -1.0, -np.cos(t) * 0.7], [np.sin(t), 0.6, -np.cos(t)], 1.35, 0.24, 0.1); b.solid(v, f, "neck", "extra", u)
        for s, n in ((1, "L"), (-1, "R")):
            A, D = B.j["fore" + n], B.j["hand" + n]; d = (D - A) / np.linalg.norm(D - A)
            out = np.cross(d, [0, 0, 1.0]) * s; out = -np.cross(d, [s * 1.0, 0, 0]); out /= np.linalg.norm(out)
            for i in range(8):
                a0 = A + (D - A) * (0.02 + i * 0.12) - out * -0.22
                v, f, u = leaf(a0, out * 0.9 - d * (0.55 + 0.05 * i), [s, 0.2, 0], 1.5 - i * 0.09, 0.2, 0.15); b.solid(v, f, "fore" + n, "extra", u)
    alien("blue_avian", {**macro(muscle=0.5, weight=0.2, height=0.85), "neck/neck-scale-vert-incr": 0.6}, 2.05, {"suit": "#14233f", "plate": "#27406f", "trim": "#9c772e", "dark": "#101a2c", "glow": "#7fe0ff", "lit": (1, 2), "rough": 0.3, "metal": 0.6}, shape, ("#2f6fd0", feathers), keep=0.2, build=build, flat=lambda v: v[:, 1] > 0, plain=True)


if __name__ == "__main__":
    warnings.filterwarnings("ignore")
    want = sys.argv[3:] or list(ALL)
    for w in want:
        ALL[w]()
