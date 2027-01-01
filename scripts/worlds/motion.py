"""Turns three recorded loops (idle, walk, sprint) into the small table src/features/worlds/engine/motion.ts.

The loops are from Quaternius' Universal Animation Library, released under CC0 1.0, as packed in @pmndrs/viverse.
Run: python3 -I scripts/worlds/motion.py <folder with idle.glb walk.glb run.glb> public/games/worlds/human.glb <out.ts>
"""
import base64, json, sys
import numpy as np

SRC, BODY, OUT = sys.argv[1:4]
MAP = {"hips": "hips", "spine": "spine", "chest": "upperChest", "neck": "neck", "head": "head"}
for S, s in (("L", "left"), ("R", "right")):
    MAP.update({"clav" + S: s + "Shoulder", "arm" + S: s + "UpperArm", "fore" + S: s + "LowerArm", "hand" + S: s + "Hand", "thigh" + S: s + "UpperLeg", "shin" + S: s + "LowerLeg", "foot" + S: s + "Foot", "toe" + S: s + "Toes"})
NAMES, NEXT = list(MAP), {"clav": "arm", "arm": "fore", "fore": "hand", "hand": "curl", "thigh": "shin", "shin": "foot"}


def load(path):
    b = open(path, "rb").read(); n = int.from_bytes(b[12:16], "little"); return json.loads(b[20:20 + n]), b[28 + n:]


def read(j, data, i):
    a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; k = {"SCALAR": 1, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]; o = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    assert a["componentType"] == 5126; return np.frombuffer(data, "<f4", a["count"] * k, o).reshape(a["count"], k).astype(float)


def mul(a, b):
    x, y, z, w = a; X, Y, Z, W = b; return np.array([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z])


inv = lambda q: q * [-1, -1, -1, 1]
def rot(q, v): return mul(mul(q, np.append(v, 0)), inv(q))[:3]
def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); q = np.append(np.cross(a, b), 1 + a @ b); return q / np.linalg.norm(q)
def slerp(a, b, t):
    if a @ b < 0: b = -b
    q = a + (b - a) * t; return q / np.linalg.norm(q)


class Rig:
    def __init__(self, path):
        self.j, self.d = load(path); N = self.j["nodes"]; self.names = [n.get("name") for n in N]; self.parent = {c: i for i, n in enumerate(N) for c in n.get("children", [])}; self.ix = {n: i for i, n in enumerate(self.names)}
        self.t = [np.array(n.get("translation", [0, 0, 0]), float) for n in N]; self.q = [np.array(n.get("rotation", [0, 0, 0, 1]), float) for n in N]
    def world(self, T=None, Q=None):
        T, Q = T or self.t, Q or self.q; done = {}
        def go(i):
            if i not in done:
                if i in self.parent: p, r = go(self.parent[i]); done[i] = (p + rot(r, T[i]), mul(r, Q[i]))
                else: done[i] = (T[i], Q[i])
            return done[i]
        return {n: go(i) for n, i in self.ix.items()}
    def at(self, time):
        T, Q = list(self.t), list(self.q)
        for c in (a := self.j["animations"][0])["channels"]:
            s = a["samplers"][c["sampler"]]; x = read(self.j, self.d, s["input"])[:, 0]; y = read(self.j, self.d, s["output"]); i = int(np.clip(np.searchsorted(x, time, "right") - 1, 0, len(x) - 1)); k = min(i + 1, len(x) - 1); u = 0 if k == i or s.get("interpolation") == "STEP" else np.clip((time - x[i]) / (x[k] - x[i]), 0, 1); n = c["target"]["node"]
            if c["target"]["path"] == "rotation": Q[n] = slerp(y[i], y[k], u)
            elif c["target"]["path"] == "translation": T[n] = y[i] + (y[k] - y[i]) * u
        return self.world(T, Q)
    @property
    def length(self): return max(self.j["accessors"][s["input"]]["max"][0] for s in self.j["animations"][0]["samplers"])


ours = Rig(BODY); rest = ours.world(); R = {n: rest[n][0] for n in ours.names if n in NAMES or n in ("curlL", "curlR")}; par = {n: ours.names[ours.parent[ours.ix[n]]] for n in NAMES if n != "hips"}
print("arm rest direction", R["foreL"] - R["armL"], "thigh", R["shinL"] - R["thighL"])
out, info = [], {}
for clip, frames in (("idle", 16), ("walk", 32), ("run", 24)):
    r = Rig(f"{SRC}/{clip}.glb"); base = r.world(); A = {}; legs = base["leftUpperLeg"][0][1] - base["leftFoot"][0][1]; ol = R["thighL"][1] - R["footL"][1]
    for n in NAMES:                       # from the way our bone points at rest to the way theirs does
        A[n] = np.array([0, 0, 0, 1.0]); k = n[:-1]
        if k in NEXT: m = MAP[NEXT[k] + n[-1]] if NEXT[k] + n[-1] in MAP else None; to = base[m][0] - base[MAP[n]][0] if m else base[MAP[n]][0] - base[MAP["fore" + n[-1]]][0]; A[n] = between(R[NEXT[k] + n[-1]] - R[n], to)
    rows, foot, ys = [], [], []; turns = [r.at(r.length * f / frames) for f in range(frames)]; worlds = [{n: mul(mul(w[MAP[n]][1], inv(base[MAP[n]][1])), A[n]) for n in NAMES} for w in turns]
    # The recorded back is a fighter's, bent forward. Ours stands up straight and leans only as much as the speed asks for. The arms follow the chest.
    lean = {k: np.radians(v) for k, v in zip(("hips", "spine", "chest", "neck", "head"), {"idle": (0, 0, -1, 4, 0), "walk": (2, 2, 2, 5, 1), "run": (9, 12, 14, 10, 4)}[clip])}; fix = {}
    for n in NAMES[:5]: up = [rot(W[n], np.array([0, 1.0, 0])) for W in worlds]; was = np.mean([np.arctan2(u[2], u[1]) for u in up]); a = (lean[n] - was) / 2; fix[n] = np.array([np.sin(a), 0, 0, np.cos(a)]); print(clip, n, "leaned", round(float(np.degrees(was)), 1))
    for W in worlds:
        for n in NAMES: k = fix.get(n, slerp(np.array([0, 0, 0, 1.0]), fix["chest"], 0.6 if clip == "run" else 0.25) if n[:-1] in ("arm", "fore", "hand") else fix["chest"] if n[:-1] == "clav" else None); W[n] = mul(k, W[n]) if k is not None else W[n]
    for w, W in zip(turns, worlds):
        L = {n: W[n] if n == "hips" else mul(inv(W[par[n]]), W[n]) for n in NAMES}; hip = (w["hips"][0] - base["hips"][0]) * ol / legs; P = {"hips": R["hips"] + hip}
        for n in NAMES[1:]: P[n] = P[par[n]] + rot(W[par[n]], R[n] - R[par[n]])
        low = min(min(P["toe" + s][1] - R["toe" + s][1], P["foot" + s][1] + rot(W["foot" + s], np.array([0, -R["foot" + s][1], -0.05]))[1]) for s in "LR"); rows.append((L, hip)); foot.append([P["footL"] - P["hips"], P["footR"] - P["hips"]]); ys.append(low)
    foot, ys = np.array(foot), np.array(ys); dz = np.diff(foot[:, :, 2], axis=0, append=foot[:1, :, 2]); near = foot[:, :, 1].argmin(1); down = (ys < 0.03) & (np.roll(near, -1) == near); step = -dz[np.arange(frames), near][down]; stride = np.median(step[step > 0]) * frames if clip != "idle" else 0
    print(clip, "left foot ahead at", foot[:, 0, 2].argmax() / frames, "right at", foot[:, 1, 2].argmax() / frames, r.length, "stride", stride, "speed", stride / r.length, "ground", ys.round(3).tolist())
    info[clip] = [frames, round(float(stride), 4)]
    for (L, hip), y in zip(rows, ys):
        out += [round(float(c) * 20000) for c in (hip[0], max(0.0, y) if clip == "run" else 0, hip[2])]
        for n in NAMES: q = L[n] if L[n][3] >= 0 else -L[n]; out += [round(float(c) * 32767) for c in q]
data = base64.b64encode(np.array(out, "<i2").tobytes()).decode()
open(OUT, "w").write(f'''// Made by scripts/worlds/motion.py from recorded loops (Quaternius, Universal Animation Library, CC0 1.0). Do not edit by hand.
/** The bones in every row, after three numbers for where the hips are: aside, how far the lower foot is off the ground, and ahead. */
export const BONES = {json.dumps(NAMES)} as const;
/** Each loop: how many rows, and how far one full step of both feet carries a body of 1.84 m. */
export const LOOPS = {json.dumps(info)} as const;
export const ROWS = "{data}";
'''); print(len(data))
