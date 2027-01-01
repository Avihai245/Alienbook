"""The lineages of Alienbook that look like people: one face maker, and what makes every people different.

  python3 scripts/worlds/kin.py package/assets public/games/worlds [name ...]
"""
import sys, warnings
import numpy as np
from PIL import Image, ImageFilter
import mh, heads
from heads import A, STEP, add, cells, egg, noise3, onto, smooth_normals
from shapes import ball, rot, tube
from characters import BOX, CROP, H, N, Being, alien, alive, dye, face, gem, grey, iris, look_out, macro, person, skull, swatch, tex, to_box, tris, tris_like

KIN = {}
def kin(f):
    KIN[f.__name__] = f
    return f


def both(**k):
    """Sliders for the two sides of a face at once."""
    return {f"{a}/{s}-{b}": v for n, v in k.items() for a, b in [n.replace("__", "/").replace("_", "-").split("/")] for s in "lr"}


# A face people like to look at: open eyes, a straight small nose, full lips and clear cheek bones.
HER = {"head/head-oval": 0.7, "head/head-age-decr": 0.5, "eyebrows/eyebrows-trans-up": 0.1, "eyebrows/eyebrows-angle-up": 0.25, "forehead/forehead-scale-vert-decr": 0.3, "nose/nose-scale-horiz-decr": 0.45, "nose/nose-volume-decr": 0.35, "nose/nose-point-up": 0.25, "nose/nose-width3-decr": 0.3, "nose/nose-hump-decr": 0.3,
       "mouth/mouth-upperlip-volume-incr": 0.25, "mouth/mouth-lowerlip-volume-incr": 0.25, "mouth/mouth-upperlip-height-incr": 0.15, "mouth/mouth-scale-horiz-incr": 0.2, "mouth/mouth-angles-up": 0.8, "mouth/mouth-cupidsbow-incr": 0.4, "chin/chin-width-decr": 0.7, "chin/chin-bones-decr": 0.5, "head/head-scale-horiz-decr": 0.25, "neck/neck-scale-horiz-decr": 0.3,
       **both(eyes__eye_scale_incr=0.8, eyes__eye_height2_decr=0.25, eyes__eye_height1_decr=0.15, eyes__eye_corner2_up=0.5, eyes__eye_bag_decr=0.5, cheek__cheek_bones_incr=0.45, cheek__cheek_inner_decr=0.2)}
HIM = {"head/head-square": 0.25, "head/head-oval": 0.35, "eyebrows/eyebrows-trans-up": 0.15, "chin/chin-width-incr": 0.2, "chin/chin-prominent-incr": 0.35, "chin/chin-bones-incr": 0.35, "chin/chin-cleft-incr": 0.25, "nose/nose-scale-horiz-decr": 0.3, "nose/nose-hump-decr": 0.2, "nose/nose-volume-decr": 0.25, "mouth/mouth-angles-up": 0.35, "mouth/mouth-lowerlip-volume-incr": 0.3, "mouth/mouth-upperlip-volume-incr": 0.25,
       **both(eyes__eye_scale_incr=0.3, eyes__eye_height2_incr=0.2, eyes__eye_bag_decr=0.5, cheek__cheek_bones_incr=0.45, cheek__cheek_inner_decr=0.4)}


def soul(b, sex, hair, haircolor, eyes, skin=None, lips=None, brow="eyebrow001", browcolor=None, beard=0.0, marks=None, liner=0.5, loose=90, gain=1.0, flow="down", cards=900, long=(0.5, 1.2), pupil=0.3, glow=0.0, dark=False, line=0.7, browk=1.0):
    """Gives a body its face: eyes, hair, skin of any colour, and the marks of its people. eyes is (rim, middle) in colours."""
    B = b.b
    p = B.fit("eyes_high-poly"); x, y, w, h = BOX["eyes"]
    eyeball(b, *eyes, pupil=pupil, glow=glow, dark=dark); b.mesh(p["v"], p["w"], p["fv"], to_box(p["uv"], "eyes"), p["fu"])
    if sex == "female":
        b.wear("eyelashes_eyelashes01", "lash", alpha=1.5, tint=lambda a: a * 0.25); q = b.parts[-1]; q["thin"] = True; e = B.v[B.meta["joints"]["eye.L____head"]].mean(0); d = q["v"][:, 1] - e[1] + 0.03; q["v"][:, 1] -= np.where(d < 0, d * 0.45, d * 0.12)
    if hair:
        g0 = lambda a: grey(a).clip(0.02, 1)
        b.wear("hair_" + hair, "hair", "hair_" + hair + "_dye" if tex("hair_" + hair + "_dye") else None, tint=lambda a: (g0(a) / max(0.05, float(np.median(g0(a)[g0(a) > 0.05])))) ** 0.75 * H(haircolor) * gain, alpha=1.25, rough=0.5)
    b.browk = browk; alive(b, sex, hair, browcolor or haircolor or "#15100d", brow, beard, loose)
    if hair and cards:
        strands(b, haircolor, gain); locks(b, hair, flow, cards, long, line=line)
    colour(b, skin, lips, marks, liner if sex == "female" else liner * 0.35, sex)


def eyeball(b, rim, mid, pupil=0.3, white="#c9bdb6", glow=0.0, dark=False, big=1.12):
    """Both eyes, painted: threads of colour, a dark edge, a white that is never white, and small veins. dark: no white at all."""
    x, y, w, h = BOX["eyes"]; Y, X_ = np.mgrid[0:h, 0:w]; r, a = None, None
    for c in EYE:
        u, v = (X_ + 0.5) / w - c[0], (Y + 0.5) / h - c[1]; q, k = np.hypot(u, v) / IRIS / big, np.arctan2(v, u)
        r, a = (q, k) if r is None else (np.minimum(r, q), np.where(q < r, k, a))
    ring = lambda k, f, sd: noise3(np.stack([np.cos(a) * k, np.sin(a) * k, r * f], -1), sd)
    th = ring(10, 1.5, 0) * 0.55 + ring(26, 2, 4) * 0.45
    ir = H(mid) * (0.5 + 1.1 * th)[..., None] * (1 - STEP(0.5, 0.95, r))[..., None] + H(rim) * (0.45 + 0.7 * th)[..., None] * STEP(0.5, 0.95, r)[..., None]
    ir = ir * (1 - 0.75 * STEP(0.84, 1.0, r))[..., None] * STEP(pupil * 0.92, pupil * 1.1, r)[..., None]
    wh = H(white) * (1 - 0.35 * STEP(1.5, 2.4, r))[..., None]
    vein = np.exp(-(np.abs(ring(5, 1.2, 9) - 0.5) / 0.012) ** 2) * STEP(1.4, 2.2, r); wh = wh + (A(0.55, 0.2, 0.16) - wh) * (0.3 * vein)[..., None]
    if dark:
        wh = H(rim) * 0.25 * np.ones_like(wh)
    clear = np.asarray(tex("eyes_brown").convert("RGBA").resize((w, h), Image.LANCZOS))[..., 3] / 255.0      # the wet shell over an eye is cut away
    k = STEP(0.96, 1.05, r)[..., None]; out = ir * (1 - k) + wh * k
    b.s.map[y:y + h, x:x + w] = np.dstack([np.clip(out, 0, 1), clear]); b.s.orm[y:y + h, x:x + w] = [1, 0.05, 0]
    if glow:
        b.s.light[y:y + h, x:x + w] = np.clip(ir, 0, 1) * (1 - k) * glow; b.glows = True


EYE = ((0.707, 0.297), (0.290, 0.710)); IRIS = 0.117      # where the two eyes are in their picture


def facing(m):
    """Turns every strip so that its front is the side its light comes from."""
    i = m["i"].reshape(-1, 3); v = m["v"]; g = np.cross(v[i[:, 1]] - v[i[:, 0]], v[i[:, 2]] - v[i[:, 0]]); back = (g * m["n"][i].sum(1)).sum(1) < 0; i = i.copy(); i[back] = i[back][:, ::-1]; m["i"] = i.reshape(-1)


def strands(b, color, gain=1.0):
    """Four locks of hair drawn hair by hair, for the strips that lie over the hair."""
    from PIL import ImageDraw
    x, y, w, h = BOX["brow"]; K = 4; r = np.random.default_rng(11); W, Q = w * K, h * K; a = Image.new("L", (W, Q), 0); t = Image.new("L", (W, Q), 120); da, dt = ImageDraw.Draw(a), ImageDraw.Draw(t); q = W // 4
    for c in range(4):
        for _ in range(32):
            s = r.normal(0, 0.2); x0 = q * (c + 0.5 + np.clip(s, -0.36, 0.36)); x1 = q * (c + 0.5 + np.clip(s * 0.55 + r.normal(0, 0.06), -0.4, 0.4)); end = Q * r.uniform(0.4, 0.99); m = r.normal(0, q * 0.05); top = Q * r.uniform(0, 0.16); v = int(np.clip(r.normal(125, 42), 30, 240))
            pts = [((x0 + (x1 - x0) * z + m * np.sin(np.pi * z)), top + (end - top) * z) for z in np.linspace(0, 1, 9)]
            for i in range(8):
                wd = max(2, int(round((10 - c) * (1 - 0.75 * i / 8)))); da.line([pts[i], pts[i + 1]], fill=255, width=wd); dt.line([pts[i], pts[i + 1]], fill=v, width=wd)
    a, t = (np.asarray(i.resize((w, h), Image.LANCZOS)) / 255.0 for i in (a, t)); vv = np.linspace(0, 1, h)[:, None]
    col = H(color) * gain * (0.35 + 1.35 * t * (0.72 + 0.4 * np.minimum(1, vv * 2.5)))[..., None]
    b.s.map[y:y + h, x:x + w] = np.dstack([np.clip(col, 0, 1), np.clip(a * 1.5, 0, 1)]); b.s.orm[y:y + h, x:x + w] = [1, 0.46, 0]; b.s.nor[y:y + h, x:x + w] = mh.bumps(t * a, 1.2)


def locks(b, name, flow="down", n=900, long=(0.5, 1.2), wide=(0.05, 0.11), rise=0.035, knot=(0, 0.15, -2.1), line=0.7):
    """Strips of hair that follow the combed direction of a hair style, and a row of them along the forehead, rooted in the skin."""
    import bpy  # noqa: F401
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    B = b.b; h = B.fit("hair_" + name); T = tris(h["fv"]); U = tris_like(h["fv"], h["fu"]); v = h["v"]; near = BVHTree.FromPolygons(v.tolist(), T.tolist()); r = np.random.default_rng(3)
    E = B.v[B.meta["joints"]["eye.L____head"]].mean(0) * [0, 1, 1]; mid = E + [0, 0.25, -0.95]
    e1, e2, d1, d2 = v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]], h["uv"][U[:, 1]] - h["uv"][U[:, 0]], h["uv"][U[:, 2]] - h["uv"][U[:, 0]]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-12, 1e-12, det); comb = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det[:, None]; comb /= np.maximum(np.linalg.norm(comb, axis=1, keepdims=True), 1e-9)
    area = np.linalg.norm(np.cross(e1, e2), axis=1); cen = v[T].mean(1); area = area * (0.25 + STEP(-0.6, 0.6, cen[:, 2] - mid[2] + 0.5) + 0.6 * STEP(0.3, 1.0, cen[:, 1] - mid[1]))
    def ref(p):
        if flow == "down":
            return A(np.sign(p[0] or 1) * 0.55 * np.exp(-((p[1] - mid[1] - 0.9) / 0.5) ** 2), -1, -0.15)
        q = E + A(*knot) - p; return q / (np.linalg.norm(q) + 1e-9)
    V, F, UVs, Wt = [], [], [], []
    def strip(p, d0, w0, L, W_, root=None):
        col = r.integers(0, 4); j = len(V); q = p.copy(); d = d0
        for z in range(6):
            hit = near.find_nearest(Vector(q)); s, no, fi = np.array(hit[0]), np.array(hit[1]), hit[2]; no = no * (1 if no @ (s - mid) > 0 else -1)
            c = comb[fi] * (1 if comb[fi] @ ref(s) > 0 else -1); g = c * 0.55 + ref(s) * 0.45; g -= no * (g @ no); g /= np.linalg.norm(g) + 1e-9; d = d * 0.35 + g * 0.65; d /= np.linalg.norm(d) + 1e-9
            o = s + no * rise * (0.55 + 0.9 * np.sin(np.pi * z / 5)) * w0 if root is None or z > 1 else root + (s + no * rise - root) * (z / 2.0) ** 0.8
            side = np.cross(d, no); side /= np.linalg.norm(side) + 1e-9; k = W_ * (1 - 0.35 * z / 5)
            V.extend([o - side * k, o + side * k]); UVs.extend([[(col + 0.06) / 4, 0.02 + 0.96 * z / 5], [(col + 0.94) / 4, 0.02 + 0.96 * z / 5]]); ww = h["w"][T[fi]].mean(0); Wt.extend([ww, ww]); q = s + d * L / 5
        F.extend([[j + 2 * z + a_, j + 2 * z + b_, j + 2 * z + c_] for z in range(5) for a_, b_, c_ in ((0, 1, 2), (1, 3, 2))])
    for t in r.choice(len(T), n, p=area / area.sum()):
        p = (v[T[t]] * r.dirichlet([1, 1, 1])[:, None]).sum(0); strip(p, ref(p), r.uniform(0.4, 1.6), r.uniform(*long), r.uniform(*wide))
    S, _, fv, _, _ = b.front; sk = np.unique(tris(fv)); near2 = np.array([near.find_nearest(Vector(S[i]))[3] for i in sk]); q = sk[(near2 > 0.02) & (near2 < 0.1) & (S[sk, 1] > E[1] + (0.1 if flow == "back" else 0.5)) & (S[sk, 2] > mid[2] - 0.2)]
    for i in (r.choice(q, n // 5) if len(q) else []):
        p = S[i] + r.normal(0, 0.02, 3); to = np.array(near.find_nearest(Vector(p))[0]); strip(to, ref(to), 1.0, r.uniform(*long) * line, r.uniform(*wide) * 0.6, p - (to - p) * 0.15)
    V, UVs, Wt, F = np.array(V), np.array(UVs), np.array(Wt), np.array(F); x, y, w, hh = BOX["brow"]
    b.mesh(V, Wt, F, (UVs * [w, hh] + [x, y]) / N, F); m = b.parts[-1]; out = m["v"] - mid; out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9); k = np.sign((m["n"] * out).sum(1, keepdims=True)); m["n"] = m["n"] * np.where(k == 0, 1, k) * 0.6 + out * 0.4; m["n"] /= np.linalg.norm(m["n"], axis=1, keepdims=True); facing(m)


def colour(b, skin, lips, marks, liner, sex):
    """Gives the painted face its own colour and keeps its shade, its blood and its hairs. marks adds what is drawn on the skin of a people."""
    V, W, fv, UV, fu = b.front; T, U = tris(fv), tris_like(fv, fu); nor = smooth_normals(V, T)
    x, y, w, h = BOX["head"]; val, hit = mh.raster((UV * N - [x, y]) / [w, h], U, np.concatenate([V, nor], 1)[T], (w, h))
    P = val[hit][:, :3]; E = b.b.v[b.b.meta["joints"]["eye.L____head"]].mean(0); Q = P - E * [0, 1, 1]; X_, Y, Z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
    a = b.s.area("head"); c = b.s.map[a][hit][:, :3]; front0 = STEP(-0.3, 0.3, Z); neck = (Y < -0.2) & (Y > -1.25) & (front0 > 0.5) & (X_ < 0.6); lum = lambda q: (q @ [0.3, 0.59, 0.11])
    m = np.median(lum(c[neck])); hue_ = np.median(c[neck] / np.maximum(lum(c[neck]), 0.02)[:, None], 0)
    def paint(q):
        l = lum(q); r = l / m; d = q / np.maximum(l, 0.02)[:, None] / hue_ - 1
        o = H(skin) * (r ** 0.8)[:, None] * (1 + np.clip(d, -0.5, 0.5) * 0.9)
        k = STEP(0.34, 0.16, r)[:, None]; return o * (1 - k) + np.minimum(o, q * 1.1) * k
    front = STEP(-0.3, 0.3, Z); n = paint(c) if skin else c
    lip = np.clip((c[:, 0] - c[:, 1]) / np.maximum(c.sum(1), 0.05) * 9 - (1.3 if m > 0.35 else 1.7), 0, 1) * np.exp(-(((Y + 0.72) / 0.15) ** 2 + (X_ / 0.3) ** 4)) * front
    if lips:
        n = n + (H(lips) * (0.35 + 0.65 * (lum(c) / m))[:, None] - n) * (0.72 * lip)[:, None]
    ex = np.abs(E[0]) or 0.33; line = np.exp(-((np.hypot((X_ - ex) / 1.35, (Y - 0.02)) - 0.118) / 0.03) ** 2) * STEP(-0.09, 0.03, Y) * front * (X_ > ex - 0.17)
    n = n * (1 - liner * line)[:, None]
    light = np.zeros((len(P), 3))
    if marks:
        n, light = marks(Q, n, light)
    o = np.zeros((h, w, 3)); o[hit] = np.clip(n, 0, 1); b.s.map[a][..., :3] = heads.fill(o, hit, 8)
    if light.any():
        o = np.zeros((h, w, 3)); o[hit] = np.clip(light, 0, 1); b.s.light[a] = o; b.glows = True
    if skin:
        for k in ("hand", "skin"):
            q = b.s.map[b.s.area(k)]
            if k == "skin" and not b.bare: continue
            q[..., :3] = np.clip(paint(q[..., :3].reshape(-1, 3)).reshape(q[..., :3].shape), 0, 1)


def own(name, sex):
    """Small differences, so that no two peoples share one face."""
    import zlib
    r = np.random.default_rng(zlib.crc32(name.encode())); out = {}
    for n, lo, hi, k in (("nose/nose-scale-vert", "decr", "incr", 0.45), ("nose/nose-scale-depth", "decr", "incr", 0.4), ("nose/nose-curve", "concave", "convex", 0.4), ("mouth/mouth-scale-horiz", "decr", "incr", 0.4), ("mouth/mouth-lowerlip-height", "decr", "incr", 0.4), ("mouth/mouth-trans", "down", "up", 0.25), ("chin/chin-height", "decr", "incr", 0.4), ("chin/chin-jaw-drop", "decr", "incr", 0.35),
                         ("head/head-scale-horiz", "decr", "incr", 0.3), ("forehead/forehead-scale-vert", "decr", "incr", 0.3), ("eyebrows/eyebrows-angle", "down", "up", 0.3), ("nose/nose-width2", "decr", "incr", 0.4)):
        v = r.uniform(-1, 1) * k; out[f"{n}-{hi if v > 0 else lo}"] = abs(v)
    for n, lo, hi, k in (("eyes__eye_trans", "in", "out", 0.25), ("cheek__cheek_volume", "decr", "incr", 0.4), ("eyes__eye_height2", "decr", "incr", 0.3)):
        v = r.uniform(-1, 1) * k; out.update(both(**{f"{n}_{hi if v > 0 else lo}": abs(v)}))
    return out


def folk(name, sex, height, skin, eyes, hair=None, haircolor="#15100d", race=None, photo=None, outfit=None, shoes=None, clothes=None, muscle=0.55, weight=0.42, extra=None, before=None, grow=None, **k):
    """One of a people in clothes."""
    race = race or {"caucasian": 1.0}; b = Being({**macro(sex, race, "young", muscle, weight, height=min(1, max(0, 0.5 + (height - (1.76 if sex == "male" else 1.64)) * 1.6))), **(HER if sex == "female" else HIM), **own(name, sex), **(extra or {})}, height)
    B = b.b; eye = lambda: B.v[B.meta["joints"]["eye.L____head"]].mean(0) * [0, 1, 1]
    B.v *= (9.3003 - 8.22) / (B.v[:B.fv.max() + 1, 1].max() - eye()[1]); B.v += np.array([0, 8.22, 1.3]) - eye(); B.settle()
    if before:
        before(B); B.settle()
    hidden = [b.wear("outfit_" + outfit, "cloth", None, clothes)]
    if shoes:
        hidden.append(b.wear("shoes_" + shoes, "shoe"))
    b.skin(photo or f"skin_young_{max(race, key=race.get)}_{sex}_bare", np.concatenate(hidden)); b.bare = True
    soul(b, sex, hair, haircolor, eyes, skin, **k)
    if grow:
        grow(b, B)
    b.finish(name, 1536)


def suit(name, sex, height_m, skin, eyes, hair, haircolor, look, muscle=0.55, weight=0.42, height=0.6, race=None, extra=None, grow=None, before=None, **k):
    """One of a people in a suit of plates."""
    race = race or {"caucasian": 1.0}; photo = f"skin_young_{max(race, key=race.get)}_{sex}_bare"
    def build(b, B):
        b.bare = False; b.s.put("head", tex(photo), CROP["head"], 0.5); b.s.put("hand", tex(photo), CROP["hand"], 0.5)
        soul(b, sex, hair, haircolor, eyes, skin, **k)
        if grow:
            grow(b, B)
    alien(name, {**macro(sex, race, muscle=muscle, weight=weight, height=height), **(HER if sex == "female" else HIM), **own(name, sex), **(extra or {})}, height_m, {"skinrough": 0.5, "collar": 6.95, **look}, None, (skin, None), photo=photo, before=before, build=build, size=1536)


@kin
def human_f():
    folk("human_f", "female", 1.72, "#c98a6c", ("#2a2a18", "#66632f"), "ponytail01", "#3a2112", {"caucasian": 0.55, "african": 0.2, "asian": 0.25}, None, "female_casualsuit02", "shoes05", lips="#a84a48", flow="back", clothes=dye("#4a5a3c", 0.2))


@kin
def human():
    folk("human", "male", 1.84, "#c08a68", ("#26323a", "#5f7480"), "short02", "#33200f", {"caucasian": 0.75, "asian": 0.1, "african": 0.15}, None, "male_casualsuit05", "shoes02", muscle=0.74, weight=0.5, beard=0.9, flow="down", cards=800, long=(0.3, 0.6), line=0.3, lips="#a05a50")


@kin
def nordic():
    suit("nordic", "male", 2.0, "#d8a080", ("#1f4a7a", "#7fb2dc"), "long01", "#a8935f", muscle=0.72, height=0.75, look={"suit": "#23262e", "plate": "#c9ced6", "trim": "#9a7630", "dark": "#14161c", "glow": "#ffd889", "lit": (1, 2), "rough": 0.28, "metal": 0.35}, browcolor="#8a7048", beard=0.2, lips="#b06a5c", cards=1100, long=(0.8, 1.9))


# ——— marks on the skin: Q is the place on the face, seen from between the eyes ———
def stars(color, n=7.0, much=0.7, glow=0.8, where=None):
    """Freckles of light."""
    def f(Q, c, L):
        d1, d2, who = cells(Q * n, 77); k = (who > much) * np.exp(-(d1 / (0.06 + 0.1 * (who - much))) ** 2) * (where(Q) if where else 1)
        return c + (H(color) - c) * (0.85 * k)[:, None], L + H(color) * (k * glow)[:, None]
    return f


def threads(color, glow=0.7, n=2.4, wide=0.014, deep=0.8, where=None, seed=61):
    """Fine lines that wander over the skin and shine."""
    def f(Q, c, L):
        X3 = np.stack([np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]], 1); v = noise3(X3 * n + noise3(X3 * 5, seed + 1)[:, None] * 0.5, seed)
        k = np.exp(-(np.abs(v - 0.5) / wide) ** 2) * (where(Q) if where else 1); return c + (H(color) - c) * (deep * k)[:, None], L + H(color) * (k * glow)[:, None]
    return f


def patches(color, n=2.2, much=0.6, where=None, seed=71):
    def f(Q, c, L):
        k = STEP(0.5, 0.72, noise3(np.stack([np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]], 1) * n, seed) * 0.7 + noise3(Q * n * 3, seed + 1) * 0.3) * much * (where(Q) if where else 1); return c * (1 - k)[:, None] + c * H(color) * 2.0 * k[:, None], L
    return f


def painted(f_):
    return lambda Q, c, L: f_(Q, c, L)


def many(*fs):
    def f(Q, c, L):
        for g in fs:
            c, L = g(Q, c, L)
        return c, L
    return f


CHEEK = lambda Q: np.exp(-(((np.abs(Q[:, 0]) - 0.5) / 0.28) ** 2 + ((Q[:, 1] + 0.3) / 0.28) ** 2)) * STEP(-0.4, 0.1, Q[:, 2])
BROW = lambda Q: STEP(0.25, 0.6, Q[:, 1]) * STEP(-0.5, 0.1, Q[:, 2])
SIDE = lambda Q: np.clip(STEP(0.35, 0.65, np.abs(Q[:, 0])) + BROW(Q), 0, 1)
FACE = lambda Q: STEP(-0.7, 0.0, Q[:, 2])


# ——— things people wear or grow, in the space of the suit: the eyes are at height 8.22 ———
def put(b, sw, v, f, bone="head"):
    b.solid(v, f, bone, "gem", np.repeat(gem(sw), len(v), 0))


def skin_at(b, d, lift=0.0, frm=(0, 8.45, 0.35)):
    """The point of the head a line from inside leaves last, hair not counted."""
    import bpy  # noqa: F401
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    if not hasattr(b, "hull"):
        V, _, fv, _, _ = b.front; b.hull = BVHTree.FromPolygons(V.tolist(), tris(fv).tolist())
    o = Vector(frm); d = Vector(np.asarray(d, float) / np.linalg.norm(d)); far = o + d * 4; h = b.hull.ray_cast(far, -d)
    return np.array(h[0] if h[0] is not None else o + d) + np.array(d) * lift


def band(b, sw, height, thick=(0.03, 0.05), lift=0.05, dip=0.25, arc=np.pi, n=48):
    """A circlet round the head. dip lowers it at the back."""
    t = np.linspace(-arc, arc, n); pts = []
    for a in t:
        y = height - dip * (1 - np.cos(a)) / 2; pts.append(skin_at(b, (np.sin(a), 0, np.cos(a)), lift, (0, y, 0.25)))
    v, f = tube(pts, np.repeat([thick], n, 0), 8); put(b, sw, v, f); return pts


def cone_ears(b, skin_sw, inner_sw, at=(0.5, 8.95, 0.15), tip=(0.95, 9.95, -0.05), wide=0.36, flat=0.12):
    for s in (-1, 1):
        a, c = A(at[0] * s, *at[1:]), A(tip[0] * s, *tip[1:]); t = np.linspace(0, 1, 9)
        for sw, k, fo in ((skin_sw, 1.0, 0.0), (inner_sw, 0.72, 0.075)):
            path = [a + (c - a) * (0.02 + z * (0.98 if k == 1 else 0.86)) + A(0, 0, fo + 0.05 * np.sin(z * 3)) for z in t]; r = [[wide * k * (1 - z) ** 0.75 * (1 + 0.15 * np.sin(z * 3.1)) + 0.01, flat * k * (1 - z * 0.8) + 0.008] for z in t]; v, f = tube(path, r, 14); put(b, sw, v, f)


def fin_ears(b, sw, rim, spikes=6, size=0.9):
    for s in (-1, 1):
        o = A(s * 0.78, 8.2, 0.1); pts = [o + size * A(s * np.cos(a) * r, np.sin(a) * r, -0.55 * r) for a, r in zip(np.linspace(-0.75, 1.15, spikes), np.interp(np.linspace(0, 1, spikes), [0, 0.7, 1], [0.45, 1.0, 1.15]))]
        v, f = [o + A(0, -0.12, 0), o + A(0, 0.15, 0)], []
        for i, p in enumerate(pts):
            v.append(p)
            if i:
                m = (pts[i - 1] + p) / 2 * 0.86 + o * 0.14; v.append(m); k = len(v); f += [[0, k - 3 if i > 1 else 2, k - 1], [0, k - 1, k - 2]]
        v = np.array(v); f = np.array(f); put(b, sw, v, f)
        for p in pts:
            w, g = tube([o, (o + p) / 2 + A(0, 0, 0.03), p * 1.0 + (p - o) * 0.06], [0.05, 0.032, 0.006], 6); put(b, rim, w, g)


def beard(b, color, n=420, long=(0.5, 1.1), full=1.0, gold=None):
    """A beard of strips that hang from the jaw."""
    V, W, fv, _, _ = b.front; r = np.random.default_rng(21); E = A(0, 8.22, 1.3); i = np.unique(tris(fv)); q = V[i] - E; x = np.abs(q[:, 0])
    jaw = (q[:, 1] + 0.55 * STEP(0.35, 0.75, x) < -0.78) & (q[:, 1] > -1.35) & (q[:, 2] > -0.75) | ((x < 0.34) & (np.abs(q[:, 1] + 0.575) < 0.05) & (q[:, 2] > -0.05) & (x > 0.03))
    at = V[i][jaw]; pv, pf, pu = [], [], []
    for p in at[r.integers(0, len(at), n)] + r.normal(0, 0.03, (n, 3)):
        lip = p[1] > 8.22 - 0.66; L = r.uniform(*long) * (0.28 if lip else 1.0) * full; j = len(pv); col = r.integers(0, 4); o = (p - A(0, 7.6, 0.55)) * [1, 0, 1]; o /= np.linalg.norm(o) + 1e-9; side = np.cross([0, 1, 0], o); w0 = r.uniform(0.04, 0.075) * (0.6 if lip else 1); ph = r.uniform(0, 6)
        for z in np.linspace(0, 1, 6):
            c = p + A(0, -L * z, 0) + o * (0.05 + 0.16 * np.sin(z * 2.2) * L) + side * (0.03 * np.sin(z * 9 + ph) + (np.sign(p[0]) * 0.16 * z if lip else 0)) - A(p[0] * 0.3 * z, 0, 0)
            pv += [c - side * w0 * (1 - 0.5 * z), c + side * w0 * (1 - 0.5 * z)]; pu += [[(col + 0.06) / 4, 0.02 + 0.96 * z], [(col + 0.94) / 4, 0.02 + 0.96 * z]]
        pf += [[j + 2 * z + a_, j + 2 * z + b_, j + 2 * z + c_] for z in range(5) for a_, b_, c_ in ((0, 1, 2), (1, 3, 2))]
    pv, pu, pf = np.array(pv), np.array(pu), np.array(pf); w = np.zeros((len(pv), len(b.bones))); w[:, 4] = 1; bx, by, bw, bh = BOX["brow"]; b.mesh(pv, w, pf, (pu * [bw, bh] + [bx, by]) / N, pf)
    m = b.parts[-1]; out = m["v"] - A(0, 7.9, 0.2); out /= np.linalg.norm(out, axis=1, keepdims=True); m["n"] = out; facing(m)


def cranium(up=0.0, wide=0.0, back=0.0, chin=0.0, neck=0.0):
    """Changes the form of a skull above the eyes, and the jaw below them."""
    def f(B):
        n = B.fv.max() + 1; v = B.v[:n]; w = B.w[:n, 4]; k = STEP(8.25, 9.3, v[:, 1]) * w
        v[:, 1] += up * k; v[:, 0] *= 1 + wide * k; v[:, 2] += back * np.minimum(0, v[:, 2] - 0.4) * STEP(8.0, 8.9, v[:, 1]) * w
        j = STEP(8.05, 7.0, v[:, 1]) * w; v[:, 0] *= 1 - chin * j
        if neck:
            q = B.w[:n, 3]; v[:, 0] *= 1 - neck * q; v[:, 2] = 0.35 + (v[:, 2] - 0.35) * (1 - neck * q)
    return f


POINTED = lambda k=1.0, big=0.6: both(ears__ear_shape_pointed=k, ears__ear_scale_vert_incr=big, ears__ear_rot_backward=0.3)
SLIM = {"head/head-scale-horiz-decr": 0.5, "neck/neck-scale-horiz-decr": 0.8, "neck/neck-scale-vert-incr": 0.6}
BIG = both(eyes__eye_scale_incr=1.6, eyes__eye_corner2_up=0.9)
SUIT = lambda suit_, plate, trim, dark, glow, lit=(1,), rough=0.3, metal=0.6: {"suit": suit_, "plate": plate, "trim": trim, "dark": dark, "glow": glow, "lit": lit, "rough": rough, "metal": metal}


@kin
def agarthan():
    folk("agarthan", "female", 1.84, "#547d73", ("#1d5a44", "#7fe0b8"), "culturalibre_hair_01", "#15120f", outfit="mindfront_kimono", shoes="shoes02", clothes=dye("#24463c", 0.0, 0.8), race={"african": 0.3, "asian": 0.35, "caucasian": 0.35}, extra=POINTED(0.5, 0.2), browcolor="#0e0c0a", lips="#8a5a5c", long=(0.8, 1.6), marks=many(patches("#3c7a6a", 2.4, 0.5), stars("#c8fff0", 11, 0.72, 0.5, CHEEK)))


@kin
def andromedan():
    folk("andromedan", "female", 2.0, "#b4aed2", ("#6f74b0", "#d4d8ff"), "long01", "#c9c6da", outfit="mindfront_kimono", shoes="shoes02", clothes=dye("#8f86b4", 0.0, 0.8), extra={**POINTED(0.8), **SLIM}, browcolor="#8f8bab", lips="#a07a9c", cards=1100, long=(0.8, 1.9), glow=0.15, marks=stars("#f2eeff", 9, 0.86, 0.5, SIDE))


@kin
def pleiadian():
    folk("pleiadian", "female", 1.9, "#e6c3b2", ("#3a6a9a", "#a8d8f4"), "long01", "#d6cfc0", outfit="mindfront_kimono", shoes="shoes02", clothes=dye("#b9c0cc", 0.0, 0.8), extra=SLIM, browcolor="#a8947a", lips="#c07a78", cards=1100, long=(0.8, 1.9), marks=stars("#ffffff", 10, 0.9, 0.35, CHEEK))


@kin
def sirian():
    def gills(Q, c, L):
        k = np.exp(-(((Q[:, 1] * 9 + np.abs(Q[:, 0]) * 2) % 1 - 0.5) / 0.14) ** 2) * STEP(-1.5, -1.7, Q[:, 1]) * STEP(-2.6, -2.4, Q[:, 1]) * STEP(0.35, 0.55, np.abs(Q[:, 0])); return c * (1 - 0.55 * k)[:, None], L
    folk("sirian", "female", 1.88, "#4c7f99", ("#123a5a", "#4fa8d8"), "rehmanpolanski_hair_bun_brown", "#c4c0b4", outfit="mindfront_kimono", shoes="shoes02", clothes=dye("#56788c", 0.0, 0.8), race={"caucasian": 0.6, "asian": 0.4}, browcolor="#8a9498", lips="#7a6f9a", flow="back", marks=many(gills, patches("#3f7fae", 2.0, 0.5), threads("#a8ecff", 0.35, 2.2, 0.012, 0.35, BROW)))


@kin
def atlantean():
    def crown(b, B):
        swatch(b.s, 0, "#8fb4c4", 0.22, 1.0); swatch(b.s, 1, "#39e0e8", 0.1, 0, 0.9)
        p = band(b, 0, 8.98, (0.03, 0.045), 0.09, -0.1); c = p[len(p) // 2]
        v, f, _ = ball(c + A(0, 0.2, 0.06), A(0.11, 0.2, 0.07)); put(b, 1, v, f)
        for s in (-1, 1):
            v, f = tube([c + A(s * 0.5, 0.02, -0.12), c + A(s * 0.25, 0.14, 0.02), c + A(s * 0.1, 0.36, 0.05), c + A(0, 0.5, 0.03)], [0.03, 0.035, 0.03, 0.012], 8); put(b, 0, v, f)
            v, f, _ = ball(skin_at(b, (s, 0, 0), 0.05, (0, 7.95, 0.2)) + A(0, -0.25, 0), A(0.05, 0.14, 0.05)); put(b, 1, v, f)
    suit("atlantean", "female", 1.94, "#2e517d", ("#0f6a70", "#5ff0e8"), "culturalibre_hair_01", "#0f1118", SUIT("#1b2c44", "#3f6f9a", "#9fb8c4", "#101a2a", "#39f0e8", (1, 2)), height=0.7, race={"african": 0.45, "caucasian": 0.35, "asian": 0.2}, extra=POINTED(0.9), browcolor="#0a0c14", lips="#34508a", long=(0.8, 1.6), glow=0.35, grow=crown, marks=many(patches("#1f4a8a", 2.4, 0.6), threads("#7ff6ff", 0.7, 1.5, 0.008, 0.8, SIDE)))


@kin
def aquatic():
    def fins(b, B):
        swatch(b.s, 0, "#2f7f9c", 0.3); swatch(b.s, 1, "#8fe8ff", 0.25, 0, 0.25); fin_ears(b, 0, 1)
    suit("aquatic", "female", 1.82, "#3e6f88", ("#04141e", "#1f4f66"), "braid01", "#0d1216", SUIT("#12303c", "#2f6f86", "#58a8b8", "#0a1a22", "#5ff0ff"), race={"asian": 0.55, "african": 0.25, "caucasian": 0.2}, extra={**BIG, **both(ears__ear_scale_decr=1.0)}, browcolor="#0b2430", lips="#2f5f86", flow="back", pupil=0.55, grow=fins, marks=many(patches("#22607f", 2.6, 0.7), stars("#b8fff4", 8, 0.6, 0.8, FACE)))


@kin
def venusian():
    def circlet(b, B):
        swatch(b.s, 0, "#e0b060", 0.2, 1.0); swatch(b.s, 1, "#fff0f4", 0.1, 0.1, 0.5)
        p = band(b, 0, 8.92, (0.018, 0.022), 0.05, -0.15); c = p[len(p) // 2]
        for i in range(-4, 5):
            a = skin_at(b, (np.sin(i * 0.17), 0, np.cos(i * 0.17)), 0.06, (0, 8.92 - 0.09 * np.cos(i * 0.7), 0.25)); v, f, _ = ball(a, A(0.035, 0.035, 0.03) * (1.7 if i == 0 else 1), None, 10, 8); put(b, 1, v, f)
    folk("venusian", "female", 1.86, "#c2695c", ("#4a3018", "#c99a5a"), "rehmanpolanski_hair_bun_brown", "#b89a62", outfit="mindfront_kimono", shoes="shoes02", clothes=dye("#c98e5a", 0.0, 0.8), browcolor="#7a4a2a", lips="#a83a40", flow="back", grow=circlet, marks=stars("#ffe2d0", 10, 0.88, 0.3, CHEEK))


@kin
def lemurian():
    def flowers(b, B):
        swatch(b.s, 0, "#f6dcd0", 0.5); swatch(b.s, 1, "#e0787a", 0.5); swatch(b.s, 2, "#f2c04a", 0.5); swatch(b.s, 3, "#3f7a46", 0.55); r = np.random.default_rng(2)
        for s, a, y, k in ((1, 0.95, 9.05, 1.1), (1, 1.35, 8.75, 0.8), (1, 1.25, 8.35, 0.65), (-1, 1.3, 8.45, 0.7), (1, 0.6, 9.3, 0.7)):
            d = A(s * np.sin(a), 0.1, np.cos(a)); c = skin_at(b, d, 0.16, (0, y, 0.25)); k *= 0.72; d /= np.linalg.norm(d); u = np.cross([0, 1, 0], d); u /= np.linalg.norm(u); w = np.cross(d, u)
            for i in range(6):
                t = i / 6 * 2 * np.pi + r.uniform(0, 0.3); q = u * np.cos(t) + w * np.sin(t); e = [c, c + q * 0.13 * k + d * 0.07 * k, c + q * 0.27 * k + d * 0.1 * k, c + q * 0.38 * k + d * 0.05 * k]; v, f = tube(e, [[0.02, 0.012], [0.075 * k, 0.014], [0.07 * k, 0.012], [0.008, 0.006]], 8); put(b, 0 if k != 0.8 else 1, v, f)
            v, f, _ = ball(c + d * 0.09 * k, A(0.05, 0.05, 0.05) * k, None, 10, 8); put(b, 2, v, f)
            for t in (0.6, 2.4):
                q = u * np.cos(t) - w * abs(np.sin(t)); v, f = tube([c, c + q * 0.3 * k, c + q * 0.55 * k - d * 0.08], [[0.02, 0.01], [0.09 * k, 0.012], [0.006, 0.006]], 8); put(b, 3, v, f)
    folk("lemurian", "female", 1.83, "#759779", ("#1f5a5a", "#7fd0d0"), "culturalibre_hair_01", "#3a2a1c", outfit="mindfront_kimono", shoes="shoes02", clothes=dye("#66744a", 0.0, 0.8), race={"asian": 0.5, "caucasian": 0.3, "african": 0.2}, browcolor="#2a2218", lips="#a8706c", long=(0.8, 1.6), grow=flowers, marks=many(patches("#6fa078", 2.0, 0.4), threads("#e8ffe0", 0.35, 2.6, 0.012, 0.55, BROW)))


@kin
def hybrid():
    suit("hybrid", "female", 1.76, "#d0a79a", ("#2f5a4a", "#9fd8b0"), "culturalibre_hair_01", "#14110f", SUIT("#191a20", "#34323c", "#6a5f86", "#0e0f13", "#c9a8ff"), extra={**BIG, **POINTED(0.8, 0.4), "head/head-scale-horiz-decr": 0.3}, browcolor="#14100e", lips="#a86a6a", long=(0.8, 1.6), pupil=0.38, marks=many(stars("#d8f0ff", 13, 0.7, 0.45, CHEEK), lambda Q, c, L: (c * (1 + (0.35 * CHEEK(Q) * (noise3(Q * 7, 5) - 0.35))[:, None] * A(-0.3, 0.2, 1.0)), L)))


@kin
def starseed():
    suit("starseed", "female", 1.74, "#a8755a", ("#3a2a14", "#b0863f"), "ponytail01", "#1a120d", SUIT("#20222c", "#4a4f6a", "#8a7a4a", "#12131a", "#f8ffcc"), race={"african": 0.4, "asian": 0.3, "caucasian": 0.3}, browcolor="#140e0a", lips="#8f4f48", flow="back", marks=stars("#fff6d8", 6.5, 0.66, 1.0, lambda Q: np.clip(CHEEK(Q) * 1.4 + 0.7 * BROW(Q), 0, 1)))


@kin
def interdimensional():
    suit("interdimensional", "female", 1.92, "#574785", ("#3a1f8a", "#b090ff"), "rehmanpolanski_hair_bun_brown", "#8f8aa4", SUIT("#2a2248", "#5a4a9a", "#a890e0", "#171230", "#c8a8ff", (1, 2)), height=0.7, browcolor="#3a3260", lips="#7a4a8a", flow="back", glow=0.5, extra=SLIM, marks=many(patches("#4a3a8f", 2.2, 0.7), threads("#d8c0ff", 0.8, 2.0, 0.009, 0.8), threads("#ffd8a8", 0.5, 3.4, 0.006, 0.6, None, 91), stars("#ffffff", 12, 0.84, 1.0)))


@kin
def yahyel():
    folk("yahyel", "female", 1.8, "#8d7f9e", ("#050308", "#1f1630"), "long01", "#a8a4b0", outfit="mindfront_kimono", shoes="shoes02", clothes=dye("#33303c", 0.0, 0.8), extra={**both(eyes__eye_scale_incr=2.4, eyes__eye_corner2_up=1.3), "head/head-invertedtriangular": 0.4, "nose/nose-scale-vert-decr": 0.3}, before=cranium(0.12, 0.05, 0.1, 0.12), browcolor="#77708a", lips="#6f5570", dark=True, pupil=0.7, cards=1100, long=(0.8, 1.9), marks=patches("#6a5f80", 2.4, 0.4))


@kin
def essassani():
    def tails(b, B):
        swatch(b.s, 0, "#d9988c", 0.42); swatch(b.s, 1, "#c07a78", 0.45)
        for s in (-1, 1):
            k = np.array([[0.3, 8.95, -0.45, 0.2], [0.4, 8.75, -1.0, 0.24], [0.44, 8.2, -1.3, 0.22], [0.46, 7.5, -1.25, 0.19], [0.5, 6.9, -0.95, 0.15], [0.62, 6.45, -0.45, 0.1], [0.78, 6.15, 0.1, 0.02]]); t = np.linspace(0, 6, 22); q = np.stack([np.interp(t, range(7), np.convolve(np.pad(k[:, c], 1, "edge"), [0.2, 0.6, 0.2], "valid")) for c in range(4)], 1); q[-1, 3] = 0.01
            v, f = tube(q[:, :3] * [s, 1, 1], q[:, 3], 14, (1, 0, 0)); put(b, 0, v, f)
        for x in (-0.44, -0.22, 0, 0.22, 0.44):
            pts = [skin_at(b, (x * (1 + 0.25 * np.sin(t)), np.sin(t), np.cos(t)), 0.005, (0, 8.45, 0.1)) for t in np.linspace(0.62, 2.5, 14)]; v, f = tube(pts, [[0.055 * np.sin(z * np.pi) ** 0.5 + 0.008, 0.045 * np.sin(z * np.pi) ** 0.5 + 0.006] for z in np.linspace(0.02, 0.98, 14)], 8); put(b, 0, v, f)
    suit("essassani", "female", 1.78, "#dca094", ("#0a0508", "#4a2a2c"), None, "#8a5a52", SUIT("#4a3f4a", "#8a7480", "#c09a8a", "#2a242c", "#ffc8d8"), extra={**both(eyes__eye_scale_incr=2.0, eyes__eye_corner2_up=1.0), **SLIM}, before=cranium(0.25, 0.06, 0.3, 0.14), browcolor="#b07a70", lips="#b85f62", pupil=0.62, browk=0.12, grow=tails, marks=patches("#c98278", 2.2, 0.4))


@kin
def arcturian():
    folk("arcturian", "female", 2.05, "#8f92c8", ("#06060f", "#1f2350"), None, "#5a5c8c", outfit="mindfront_kimono", shoes="shoes02", clothes=dye("#a8a294", 0.0, 0.8), muscle=0.3, weight=0.2, extra={**both(eyes__eye_scale_incr=3.2, eyes__eye_corner2_up=1.9, ears__ear_scale_decr=1.6), "nose/nose-scale-horiz-decr": 1.0, "nose/nose-volume-decr": 0.8, "nose/nose-scale-depth-decr": 0.6, "mouth/mouth-scale-horiz-decr": 0.8, "neck/neck-scale-horiz-decr": 1.0, "neck/neck-scale-vert-incr": 1.0, "head/head-invertedtriangular": 0.6}, before=cranium(0.32, 0.17, 0.35, 0.24, 0.12), browk=0.0, browcolor="#8f92c8", lips="#7a76a8", liner=0.3, dark=True, pupil=0.75, marks=many(patches("#9a9ab8", 2.2, 0.2), stars("#dfe6ff", 12, 0.86, 0.3, BROW)))


@kin
def tall_white():
    folk("tall_white", "male", 2.3, "#dcd6d6", ("#7a86b8", "#c8d2f4"), "long01", "#c9c8cc", outfit="mindfront_kimono", shoes="shoes02", clothes=dye("#b4b7c2", 0.0, 0.8), muscle=0.3, weight=0.15, extra={"head/head-scale-vert-incr": 0.9, "head/head-scale-horiz-decr": 0.9, "chin/chin-width-decr": 0.6, "neck/neck-scale-vert-incr": 1.0, "neck/neck-scale-horiz-decr": 0.8, **both(eyes__eye_scale_incr=0.7, eyes__eye_corner2_up=0.7, cheek__cheek_bones_incr=0.8)}, before=cranium(0.18, 0, 0.1, 0.1), browcolor="#b8b6bc", lips="#c09a9c", beard=0.0, cards=1100, long=(0.8, 1.9), marks=patches("#c8c4d0", 2.0, 0.25))


@kin
def orion():
    def dots(Q, c, L):
        k = sum(np.exp(-((Q[:, 0] - x) ** 2 + (Q[:, 1] - y) ** 2) / 0.0011) for x, y in ((-0.2, 0.44), (0, 0.48), (0.2, 0.53))) * (Q[:, 2] > 0); k = np.clip(k, 0, 1); return c + (H("#fff0d0") - c) * k[:, None], L + H("#ffe0b0") * k[:, None]
    suit("orion", "male", 2.02, "#863e33", ("#5a3a10", "#e8c070"), "ponytail01", "#14100f", SUIT("#1c1a1c", "#3a3030", "#a8743a", "#101012", "#ff8a4a"), muscle=0.85, weight=0.48, height=0.8, race={"caucasian": 0.55, "african": 0.25, "asian": 0.2}, extra={**POINTED(0.9), "chin/chin-bones-incr": 0.6}, browcolor="#120c0a", lips="#8a3028", flow="back", beard=0.25, glow=0.2, marks=many(patches("#8a2a22", 2.2, 0.5), dots))


@kin
def anunnaki():
    def king(b, B):
        swatch(b.s, 0, "#d8a440", 0.24, 1.0); swatch(b.s, 1, "#1f4a9a", 0.2, 0.2); swatch(b.s, 2, "#8a6420", 0.35, 1.0); beard(b, "#0c0908", 460, (0.6, 1.5))
        h, c = 9.0, A(0, 0, 0.12); t = np.linspace(0, 2 * np.pi, 41)
        ring_ = lambda y, r, th, sw: put(b, sw, *tube(np.stack([c[0] + np.sin(t) * r * 0.84, np.full(41, y) - 0.12 * (1 - np.cos(t)) / 2, c[2] + np.cos(t) * r * 0.98], 1), np.repeat([th], 41, 0), 8))
        ys = np.linspace(h - 0.15, h + 1.15, 9); v, f = tube([A(0, y, c[2]) + A(0, 0, -0.1 * (y < 9.2)) for y in ys], [[(0.9 + 0.12 * (y - h)) * 1.0, (0.9 + 0.12 * (y - h)) * 0.87] for y in ys], 40); put(b, 2, v, f)
        for y, th, sw in ((h - 0.12, (0.06, 0.1), 0), (h + 0.14, (0.03, 0.03), 0), (h + 0.55, (0.03, 0.03), 0), (h + 1.1, (0.07, 0.1), 0)):
            ring_(y, 0.98 + 0.12 * (y - h), th, sw)
        for i in range(22):
            a = i / 22 * 2 * np.pi; o = lambda y, r: A(np.sin(a) * r * 0.89, y - 0.12 * (1 - np.cos(a)) / 2, c[2] + np.cos(a) * r * 1.03)
            v, f, _ = ball(o(h + 0.34, 1.02), A(0.07, 0.1, 0.07), None, 10, 8); put(b, 1 if i % 2 else 0, v, f)
            v, f = tube([o(h + 0.62, 1.04), o(h + 0.85, 1.1), o(h + 1.05, 1.1)], [[0.07, 0.03], [0.1, 0.035], [0.02, 0.02]], 8); put(b, 0, v, f)
    suit("anunnaki", "male", 2.35, "#7d4c30", ("#3a200a", "#a8702c"), "culturalibre_hair_01", "#120d0b", SUIT("#2a2038", "#b98a36", "#1f4a9a", "#15101c", "#ffd070"), muscle=0.95, weight=0.6, height=1.0, race={"african": 0.6, "caucasian": 0.4}, extra={"nose/nose-hump-incr": 0.3}, browcolor="#0e0a08", lips="#6a3a30", beard=1.3, long=(0.8, 1.6), glow=0.15, grow=king)


@kin
def hathor():
    def crown(b, B):
        swatch(b.s, 0, "#e0ac48", 0.2, 1.0); swatch(b.s, 1, "#ffcf70", 0.18, 0.7, 0.35); swatch(b.s, 2, "#8a5636", 0.55); swatch(b.s, 3, "#c48a72", 0.6)
        p = band(b, 0, 8.98, (0.03, 0.05), 0.1, -0.1); c = p[len(p) // 2] + A(0, 0.1, 0.02)
        v, f, _ = ball(c + A(0, 0.42, -0.1), A(0.3, 0.3, 0.07), None, 30, 18); put(b, 1, v, f)
        for s in (-1, 1):
            v, f = tube([c + A(s * 0.06, 0.05, 0), c + A(s * 0.36, 0.2, -0.05), c + A(s * 0.5, 0.52, -0.1), c + A(s * 0.42, 0.95, -0.14)], [0.055, 0.06, 0.045, 0.01], 10); put(b, 0, v, f)
            o = A(s * 0.8, 8.35, 0.1)           # the ears of a cow
            for sw, k, fo in ((2, 1.0, 0.0), (3, 0.74, 0.07)):
                v, f = tube([o + A(s * x, y, z + fo) for x, y, z in ((0, 0, 0), (0.25, 0.04, 0.05), (0.55, -0.02, 0.06), (0.8, -0.14, 0.03), (0.95, -0.26, 0))], [[0.05, 0.07], [0.07, 0.2 * k], [0.06, 0.26 * k], [0.045, 0.18 * k], [0.02, 0.02]], 14); put(b, sw, v, f)
    folk("hathor", "female", 1.9, "#9c643e", ("#4a2a10", "#b07a3a"), "culturalibre_hair_01", "#1a110d", outfit="mindfront_kimono", shoes="shoes02", clothes=dye("#a06a22", 0.0, 0.8), race={"african": 0.7, "asian": 0.15, "caucasian": 0.15}, extra=both(ears__ear_scale_decr=1.0), browcolor="#140d0a", lips="#8f4a3c", long=(0.8, 1.6), grow=crown)


@kin
def felinoid():
    def cat(Q, c, L):
        x = np.abs(Q[:, 0]); st = STEP(0.1, 0.5, np.sin((Q[:, 1] * 1.0 + x * 0.55 + 0.12 * noise3(Q * 4, 3)) * 21)) * np.clip(STEP(0.42, 0.62, x) + 0.8 * STEP(0.5, 0.75, Q[:, 1]), 0, 1) * STEP(-1.2, -0.9, Q[:, 1]); d1, d2, who = cells(Q * 7.5, 9); sp = (who > 0.45) * np.exp(-(d1 / 0.3) ** 4) * SIDE(Q) * 0.6
        pale = np.exp(-((x / 0.26) ** 2 + ((Q[:, 1] + 0.75) / 0.25) ** 2)) * STEP(0, 0.3, Q[:, 2]); c = c + (H("#ecd2b0") - c) * (0.45 * pale)[:, None]
        nose = np.exp(-((x / 0.1) ** 2 + ((Q[:, 1] + 0.42) / 0.07) ** 2) ** 2) * (Q[:, 2] > 0.25); c = c + (H("#8a4a44") - c) * (0.75 * nose)[:, None]; fur = noise3(Q * A(40, 12, 40), 8); return c * (0.9 + 0.22 * fur)[:, None] * (1 - 0.72 * np.clip(st + sp, 0, 1))[:, None], L
    def ears(b, B):
        swatch(b.s, 0, "#9a6a44", 0.75); swatch(b.s, 1, "#e0b098", 0.7); cone_ears(b, 0, 1)
    suit("felinoid", "female", 1.78, "#c08a60", ("#2f5a1c", "#a8d860"), "ponytail01", "#1c120d", SUIT("#2a2022", "#5a3f38", "#a8743a", "#171214", "#c8ff8a"), muscle=0.7, race={"asian": 0.4, "african": 0.3, "caucasian": 0.3}, extra={**both(ears__ear_scale_decr=1.8, eyes__eye_scale_incr=1.3, eyes__eye_corner2_up=1.1), "nose/nose-width3-incr": 0.5, "nose/nose-compression-compress": 0.4}, browcolor="#2a1a10", lips="#7a3f38", flow="back", glow=0.2, pupil=0.2, grow=ears, marks=cat)


@kin
def time_traveler():
    def clock(Q, c, L):
        w = lambda q: STEP(-0.05, 0.25, -q[:, 0]) * STEP(0.15, -0.2, q[:, 1]) * STEP(-0.2, 0.1, q[:, 2]); return threads("#ffd8a0", 0.9, 3.0, 0.012, 0.9, w)(Q, c, L)
    folk("time_traveler", "male", 1.84, "#b4805e", ("#1f4a50", "#58c8c8"), "short04", "#17110e", {"caucasian": 0.7, "african": 0.15, "asian": 0.15}, None, "toigo_male_double-breasted_suit", "shoes02", clothes=lambda a: grey(a) * H("#3c4250") * 1.1, muscle=0.66, beard=1.5, lips="#96564a", flow="back", line=0.5, cards=900, long=(0.3, 0.7), glow=0.3, marks=clock)


@kin
def lyran():
    """The lion: the cat's head from characters.py with a mane."""
    import characters as C
    real = Being.finish
    def done(b, name, size=2048, light=None):
        strands(b, "#a8602a", 1.0); r = np.random.default_rng(6); V, F, U = [], [], []
        for i in range(1500):
            a, t = r.uniform(0, 2 * np.pi), r.random(); ring = A(np.sin(a), np.cos(a), 0)                # a wreath round the face that falls back and down
            p = A(0, 8.35, 0.62 - 1.5 * t) + ring * A(0.84, 0.86 + 0.1 * np.cos(a), 1) * (1 - 0.2 * t * t) + r.normal(0, 0.04, 3); d = ring * 0.9 + A(0, 0.1, -0.45 + 0.25 * (t < 0.2)); d /= np.linalg.norm(d); L = r.uniform(0.7, 1.25) * (1 + 0.5 * STEP(0.2, -0.9, np.cos(a))); W_ = r.uniform(0.07, 0.14); q = p; j = len(V); col = r.integers(0, 4)
            for z in range(6):
                side = np.cross(d, A(0, 0, 1) + ring * 0.2); side /= np.linalg.norm(side) + 1e-9; V += [q - side * W_ * (1 - 0.08 * z), q + side * W_ * (1 - 0.08 * z)]; U += [[(col + 0.06) / 4, 0.02 + 0.96 * z / 5], [(col + 0.94) / 4, 0.02 + 0.96 * z / 5]]; d = d + A(0, -0.26, -0.03); d /= np.linalg.norm(d); q = q + d * L / 5
            F += [[j + 2 * z + a_, j + 2 * z + b_, j + 2 * z + c_] for z in range(5) for a_, b_, c_ in ((0, 1, 2), (1, 3, 2))]
        V, U, F = np.array(V), np.array(U), np.array(F); w = np.zeros((len(V), len(b.bones))); k = STEP(7.6, 6.6, V[:, 1]); w[:, 4] = 1 - k; w[:, 3] = k; x, y, ww, hh = BOX["brow"]; b.mesh(V, w, F, (U * [ww, hh] + [x, y]) / N, F); m = b.parts[-1]; o = m["v"] - A(0, 8.3, 0.1); o /= np.linalg.norm(o, axis=1, keepdims=True); m["n"] = o; facing(m)
        real(b, "lyran", size, light)
    Being.finish = done
    try: C.feline()
    finally: Being.finish = real


def twin(name, make_, tone, height, more=None):
    """A people that shares its bones with another one."""
    real = Being.finish
    def done(b, _, size=2048, light=None):
        if more: more(b)
        keep = b.s.map[BOX["eyes"][1]:BOX["eyes"][1] + BOX["eyes"][3], BOX["eyes"][0]:BOX["eyes"][0] + BOX["eyes"][2]].copy(); b.s.map[..., :3] = np.clip(tone(b.s.map[..., :3]), 0, 1); b.s.map[BOX["eyes"][1]:BOX["eyes"][1] + BOX["eyes"][3], BOX["eyes"][0]:BOX["eyes"][0] + BOX["eyes"][2]] = keep; b.height = height; real(b, name, size, light)
    Being.finish = done
    try: make_()
    finally: Being.finish = real


def turn(color, much=0.85, gain=1.0):
    """Gives green skin another colour and leaves bone and metal as they are."""
    def f(a):
        g = grey(a); green = STEP(-0.02, 0.05, a[..., 1:2] - a[..., 0:1]) ; return a * (1 - green * much) + g / 0.33 * H(color) * gain * green * much
    return f


@kin
def draconian():
    import characters as C
    def horns(b):
        swatch(b.s, 7, "#1e1412", 0.4)
        for s in (-1, 1):
            for x, y, z, L, t in ((0.5, 9.0, -0.1, 1.5, 0.2), (0.68, 8.6, -0.3, 1.0, 0.14), (0.66, 8.15, -0.35, 0.7, 0.1)):
                o = A(s * x, y, z); v, f = tube([o, o + A(s * 0.16, 0.2, -0.35) * L, o + A(s * 0.22, 0.42, -0.75) * L, o + A(s * 0.12, 0.75, -1.05) * L], [t, t * 0.8, t * 0.5, 0.01], 10); put(b, 7, v, f)
    twin("draconian", C.reptilian, turn("#8a2a20", 0.92, 1.0), 2.35, horns)


@kin
def insectoid():
    import characters as C
    twin("insectoid", C.mantis, turn("#b06a20", 0.92, 1.0), 1.95)



if __name__ == "__main__":
    warnings.filterwarnings("ignore")
    for w in sys.argv[3:] or list(KIN):
        KIN[w]()
