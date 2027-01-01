"""Reads the CC0 MakeHuman data (npm package ara3d-data, data files only) and turns it into small rigged GLB files.

Everything here works on plain arrays with numpy and Pillow. See characters.py for the beings themselves.
"""
import gzip, io, json, struct
import numpy as np
from PIL import Image

KIND = {"Uint32Array": "<u4", "Uint8Array": "u1", "Float32Array": "<f4", "Uint16Array": "<u2"}
ROOT = ""


def pack(name):
    b = gzip.decompress(open(f"{ROOT}/{name}.pack", "rb").read())
    n = struct.unpack("<I", b[4:8])[0]
    h = json.loads(b[8:8 + n])
    return h["meta"], {a["name"]: np.frombuffer(b, np.dtype(KIND[a["type"]]), a["length"], 8 + n + a["offset"]) for a in h["arrays"]}


# The bones the game moves. Every bone of the full skeleton hands its skin to one of these.
BONES = [("hips", None), ("spine", "hips"), ("chest", "spine"), ("neck", "chest"), ("head", "neck")] + [
    (b + s, p + (s if p not in ("chest", "hips") else "")) for s in ("L", "R") for b, p in (
        ("clav", "chest"), ("arm", "clav"), ("fore", "arm"), ("hand", "fore"), ("curl", "hand"), ("thigh", "hips"), ("shin", "thigh"), ("foot", "shin"), ("toe", "foot"))]
INDEX = {n: i for i, (n, _) in enumerate(BONES)}
AT = {"hips": "root____head", "spine": "spine04____head", "chest": "spine02____head", "neck": "neck01____head", "head": "head____head"}
for s in "LR":
    AT.update({f"clav{s}": f"clavicle.{s}____head", f"arm{s}": f"upperarm01.{s}____head", f"fore{s}": f"lowerarm01.{s}____head", f"hand{s}": f"wrist.{s}____head", f"curl{s}": f"finger3-1.{s}____head",
               f"thigh{s}": f"upperleg01.{s}____head", f"shin{s}": f"lowerleg01.{s}____head", f"foot{s}": f"foot.{s}____head", f"toe{s}": f"toe2-1.{s}____head"})


def home(b):
    s = b[-1] if b.endswith((".L", ".R")) else ""
    k = b[:-2] if s else b
    for key, to in (("clavicle", "clav"), ("shoulder", "clav"), ("upperarm", "arm"), ("lowerarm", "fore"), ("wrist", "hand"), ("metacarpal", "hand"), ("finger1", "hand"), ("finger", "curl"), ("upperleg", "thigh"), ("lowerleg", "shin"), ("foot", "foot"), ("toe", "toe")):
        if k.startswith(key):
            return to + s
    if k in ("root", "pelvis", "spine05"):
        return "hips"
    if k in ("spine04", "spine03"):
        return "spine"
    if k in ("spine02", "spine01", "breast"):
        return "chest"
    if k.startswith("neck"):
        return "neck"
    return "head"


class Body:
    """The base body with its shape sliders applied."""
    def __init__(self, sliders):
        self.meta, a = pack("base")
        self.v = a["positions"].reshape(-1, 3).astype(float).copy()
        self.fv, self.fu, self.uv = a["faceVerts"].reshape(-1, 4), a["faceUVs"].reshape(-1, 4), a["uvs"].reshape(-1, 2)
        self.w = np.zeros((len(self.v), len(BONES)))
        off, bone, val = a["wOff"], a["wBone"], a["wVal"]
        to = np.array([INDEX[home(b["name"])] for b in self.meta["bones"]])
        owner = np.repeat(np.arange(len(self.v)), np.diff(off))
        np.add.at(self.w, (owner, to[bone]), val)
        lost = self.w.sum(1) < 1e-6
        self.w[lost, INDEX["head"]] = 1
        self.w /= self.w.sum(1, keepdims=True)
        tm, t = pack("targets")
        for name, k in sliders.items():
            o, n, q = tm["targets"][name]
            i = t["idx"][o:o + n]
            # Every number is stored as the step from the one before, in 16 bits that wrap round.
            d = np.stack([np.cumsum(t[c + "lo"][o:o + n].astype(np.int64) | (t[c + "hi"][o:o + n].astype(np.int64) << 8)).astype(np.uint16).astype(np.int16) for c in "xyz"], 1)
            np.add.at(self.v, self._ids(i), d * q * k)
        self.settle()

    @staticmethod
    def _ids(i):
        return np.cumsum(i.astype(int))   # stored as steps from one to the next

    def settle(self):
        self.j = {b: self.v[self.meta["joints"][AT[b]]].mean(0) for b, _ in BONES}

    def fit(self, name):
        """Clothes, hair and shoes are tied to three points of the body each, so they follow its shape."""
        m, a = pack("proxies/" + name)
        r, w, o = a["refs"].reshape(-1, 3), a["weights"].reshape(-1, 3), a["offsets"].reshape(-1, 3)
        s = np.array([abs(self.v[p][k] - self.v[q][k]) / d for k, (p, q, d) in enumerate(m["scale"])])
        v = (self.v[r] * w[..., None]).sum(1) + o * s
        ww = (self.w[r] * w[..., None]).sum(1).clip(0)
        return {"v": v, "w": ww / ww.sum(1, keepdims=True), "fv": a["faceVerts"].reshape(-1, 4), "fu": a["faceUVs"].reshape(-1, 4), "uv": a["uvs"].reshape(-1, 2), "hide": a["deleteVerts"], "meta": m}


def macro(sex="male", race="caucasian", age="young", muscle=0.5, weight=0.5, height=0.5, ideal=0.5):
    out = {f"macrodetails/{r}-{sex}-{age}": k for r, k in (race.items() if isinstance(race, dict) else {race: 1}.items())}
    def mix(v, lo, mid, hi):
        return {lo: 1 - 2 * v, mid: 2 * v} if v < 0.5 else {mid: 2 - 2 * v, hi: 2 * v - 1}
    for m, a in mix(muscle, "minmuscle", "averagemuscle", "maxmuscle").items():
        for w, b in mix(weight, "minweight", "averageweight", "maxweight").items():
            if a * b < 1e-4:
                continue
            out[f"macrodetails/universal-{sex}-{age}-{m}-{w}"] = a * b
            if height != 0.5:
                out[f"macrodetails/height/{sex}-{age}-{m}-{w}-{'max' if height > 0.5 else 'min'}height"] = a * b * abs(height * 2 - 1)
            if ideal:
                out[f"macrodetails/proportions/{sex}-{age}-{m}-{w}-idealproportions"] = a * b * ideal
    return out


def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


class Rig:
    """Lets the arms hang straight down, so that in the game every joint starts from a simple pose."""
    def __init__(self, body):
        j, down = body.j, np.array([0, -1.0, 0])
        self.m = {b: (np.eye(3), np.zeros(3)) for b, _ in BONES}
        self.j = dict(j)
        for s in "LR":
            R0 = between(j["arm" + s] * 0 + j["fore" + s] - j["arm" + s], down)
            p = j["arm" + s]
            self.m["arm" + s] = (R0, p - R0 @ p)
            e = R0 @ j["fore" + s] + self.m["arm" + s][1]
            R1 = between(j["hand" + s] - j["fore" + s], down)
            self.m["fore" + s] = (R1, e - R1 @ j["fore" + s])
            h = R1 @ j["hand" + s] + self.m["fore" + s][1]
            R2 = between(j["curl" + s] - j["hand" + s], down)
            self.m["hand" + s] = self.m["curl" + s] = (R2, h - R2 @ j["hand" + s])
            for b in ("fore", "hand", "curl"):
                R, t = self.m[b + s]
                self.j[b + s] = R @ j[b + s] + t
            # Legs: straight under the hips, feet kept level.
            hip, knee, foot = j["thigh" + s], j["shin" + s], j["foot" + s]
            lean = np.array([0.045 * (1 if s == "L" else -1), -1.0, 0])
            R0 = between(knee - hip, lean)
            self.m["thigh" + s] = (R0, hip - R0 @ hip)
            e = R0 @ knee + self.m["thigh" + s][1]
            R1 = between(foot - knee, lean)
            self.m["shin" + s] = (R1, e - R1 @ knee)
            f = R1 @ foot + self.m["shin" + s][1]
            self.m["foot" + s] = self.m["toe" + s] = (np.eye(3), f - foot)
            for b in ("shin", "foot", "toe"):
                R, t = self.m[b + s]
                self.j[b + s] = R @ j[b + s] + t
        self.R = np.stack([self.m[b][0] for b, _ in BONES])
        self.t = np.stack([self.m[b][1] for b, _ in BONES])

    def pose(self, v, w):
        R, t = np.einsum("nb,bij->nij", w, self.R), w @ self.t
        return np.einsum("nij,nj->ni", R, v) + t


def raster(uv, tri_uv, tri_val, size):
    """Paints per-corner values into texture space. Returns the picture and where it was painted."""
    W, H = size
    out, hit = np.zeros((H, W, tri_val.shape[-1])), np.zeros((H, W), bool)
    P = uv[tri_uv] * [W, H]
    for p, q in zip(P, tri_val):
        x0, y0 = np.maximum(np.floor(p.min(0) - 1.5), 0).astype(int)
        x1, y1 = np.minimum(np.ceil(p.max(0) + 1.5), [W - 1, H - 1]).astype(int)
        if x1 < x0 or y1 < y0:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        d = (p[1, 0] - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (p[1, 1] - p[0, 1])
        if abs(d) < 1e-9:
            continue
        b = ((X - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (Y - p[0, 1])) / d
        c = ((p[1, 0] - p[0, 0]) * (Y - p[0, 1]) - (X - p[0, 0]) * (p[1, 1] - p[0, 1])) / d
        e = 1.5 / max(1.5, abs(d) ** 0.5)
        ok = (b >= -e) & (c >= -e) & (b + c <= 1 + e)
        val = (1 - b - c)[..., None] * q[0] + b[..., None] * q[1] + c[..., None] * q[2]
        s, m = out[y0:y1 + 1, x0:x1 + 1], hit[y0:y1 + 1, x0:x1 + 1]
        s[ok], m[ok] = val[ok], True
    return out, hit


def bumps(h, k):
    """A height picture as a normal map (OpenGL way up)."""
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n


def webp(im, q=82):
    b = io.BytesIO()
    im.save(b, "WEBP", quality=q, method=6, exact=True)
    return b.getvalue()


def glb(path, parts, joints, bones, images, extra=None):
    """One mesh, one material, one skeleton."""
    pos, nor, uv, jo, we, idx = [np.concatenate([p[k] for p in parts]) for k in ("v", "n", "uv", "jo", "we")] + [None]
    base, ii = 0, []
    for p in parts:
        ii.append(p["i"] + base)
        base += len(p["v"])
    idx = np.concatenate(ii).astype("<u4" if base > 65535 else "<u2").reshape(-1)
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
    pos = pos.astype("<f4")
    n8 = np.zeros((len(nor), 4), "i1")
    n8[:, :3] = np.round(nor * 127)
    A = {"POSITION": add(pos, 5126, "VEC3", min=pos.min(0).tolist(), max=pos.max(0).tolist()), "NORMAL": add(n8, 5120, "VEC3", True), "TEXCOORD_0": add(np.round(uv.clip(0, 1) * 65535).astype("<u2"), 5123, "VEC2", True), "JOINTS_0": add(jo.astype("u1"), 5121, "VEC4"), "WEIGHTS_0": add(we.astype("u1"), 5121, "VEC4", True)}
    ix = add(idx.reshape(-1, 1), 5125 if idx.itemsize == 4 else 5123, "SCALAR", target=34963)
    ib = np.tile(np.eye(4, dtype="<f4"), (len(bones), 1, 1))
    ib[:, 3, :3] = -np.stack([joints[b] for b, _ in bones])
    ibm = add(ib.reshape(-1, 16), 5126, "MAT4", target=None)
    names = [b for b, _ in bones]
    nodes = []
    for b, p in bones:
        at = joints[b] - (joints[p] if p else 0)
        kids = [names.index(c) for c, q in bones if q == b]
        nodes.append({"name": b, "translation": np.round(at, 5).tolist(), **({"children": kids} if kids else {})})
    nodes.append({"name": "skin", "mesh": 0, "skin": 0})
    ims = [{"bufferView": put(b), "mimeType": "image/webp"} for b in images.values()]
    tx = {k: {"index": i} for i, k in enumerate(images)}
    mat = {"pbrMetallicRoughness": {"baseColorTexture": tx["map"], "metallicRoughnessTexture": tx["orm"]}, "normalTexture": tx["normal"], "alphaMode": "MASK", "alphaCutoff": 0.42, "doubleSided": True}
    if "light" in tx:
        mat["emissiveTexture"], mat["emissiveFactor"] = tx["light"], [1, 1, 1]
    g = {"asset": {"version": "2.0", "generator": "Alienbook scripts/worlds", "copyright": "Base body, clothes and hair: MakeHuman, CC0 1.0"}, "scene": 0, "scenes": [{"nodes": [0, len(nodes) - 1]}], "nodes": nodes, "skins": [{"joints": list(range(len(bones))), "inverseBindMatrices": ibm, "skeleton": 0}],
         "meshes": [{"primitives": [{"attributes": A, "indices": ix, "material": 0}]}], "materials": [mat], "textures": [{"source": i, "sampler": 0, "extensions": {"EXT_texture_webp": {"source": i}}} for i in range(len(ims))], "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}], "images": ims, "extensionsUsed": ["EXT_texture_webp"], "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(buf)}]}
    j = json.dumps(g, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    buf += b"\0" * (-len(buf) % 4)
    open(path, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(buf)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(buf), b"BIN\0") + buf)
    return len(pos), len(idx) // 3
