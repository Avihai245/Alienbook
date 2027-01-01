"""Makes the wheels of Every World: tyres, rims, brakes. One file holds every kind, each in two versions, in units of its own radius.

  python3 scripts/worlds/wheels.py public/games/worlds
"""
import sys
import numpy as np
import cars
from cars import merge, part, slab, smax, smin, solid, step

OUT = sys.argv[1]
RUBBER, DARK, SILVER, STEEL = (0.0125, 0.0125, 0.0135), (0.014, 0.014, 0.016), (0.46, 0.48, 0.51), (0.34, 0.35, 0.37)


def lathe(line, n, color, rough, metal=0.0):
    """Turns a line of (radius, x) points round the axle."""
    line = np.asarray(line, float); t = np.linspace(0, 2 * np.pi, n, endpoint=False); m = len(line)
    v = np.stack([np.repeat(line[:, 1:], n, 1), line[:, :1] * np.cos(t), line[:, :1] * np.sin(t)], -1).reshape(-1, 3); i = []
    for a in range(m - 1):
        for b in range(n):
            c = (b + 1) % n; i += [[a * n + b, (a + 1) * n + b, a * n + c], [a * n + c, (a + 1) * n + b, (a + 1) * n + c]]
    return part(v, np.array(i), color, rough, metal)


def rounded(p, k=3):
    """Softens the corners of a line."""
    p = np.asarray(p, float)
    for _ in range(k):
        q = np.stack([p[:-1] * 0.75 + p[1:] * 0.25, p[:-1] * 0.25 + p[1:] * 0.75], 1).reshape(-1, 2); p = np.concatenate([p[:1], q[1:-1], p[-1:]])
    return p


def tyre(rim, w, n, blocks, chunky):
    """The outside of the wheel looks along +x."""
    side = rounded([(rim * 0.985, w * 0.86), (rim * 1.03, w * 0.99), ((rim + 1) / 2, w * 1.07), (0.94, w * 1.0), (0.985, w * 0.86)], 1)
    tread = [(0.995, w * 0.8)]
    if n > 40:
        for x in (0.45, 0.0, -0.45):
            tread += [(1.0, (x + 0.1) * w), (0.972, (x + 0.085) * w), (0.972, (x - 0.085) * w), (1.0, (x - 0.1) * w)]
    line = np.concatenate([side, tread, [(0.995, -w * 0.8)], side[::-1] * [1, -1]])
    out = [lathe(line, n, RUBBER, 0.86)]
    if n > 40:      # a raised ring and small ribs on the side, and blocks on the shoulder
        for r in (rim + (1 - rim) * 0.3, rim + (1 - rim) * 0.74):
            x = w * (1.045 if r < 0.9 else 1.03); out.append(lathe([(r - 0.007, x - 0.01), (r - 0.005, x + 0.009), (r + 0.005, x + 0.009), (r + 0.007, x - 0.01)][::-1], n, (0.02, 0.02, 0.021), 0.7))
        vs, fs = [], []
        for s in (1, -1):
            for k in range(blocks):
                a = k / blocks * 2 * np.pi; b = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * [w * (0.2 if chunky else 0.15), 0.03 if chunky else 0.012, np.pi / blocks * 0.62] + [s * w * 0.78, 0.99 if chunky else 0.985, 0]
                c_, s_ = np.cos(a), np.sin(a); b = np.stack([b[:, 0], b[:, 1] * c_ - b[:, 2] * s_, b[:, 1] * s_ + b[:, 2] * c_], 1)
                f = np.array([[0, 1, 3], [0, 3, 2], [4, 7, 5], [4, 6, 7], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
                fs.append(f + len(vs) * 8); vs.append(b)
        out.append(part(np.concatenate(vs), np.concatenate(fs), RUBBER, 0.9, 0))
    return out


def spokes(kind, rim, w):
    """The face of the rim as one solid."""
    n = {"aero": 7, "sport": 5, "five": 5, "off": 6}[kind]
    def f(P):
        x, r, a = P[..., 0], np.hypot(P[..., 1], P[..., 2]), np.arctan2(P[..., 2], P[..., 1])
        q = r / rim
        dish = w * (0.50 + 0.36 * step(0.1, 1.0, q)) if kind != "off" else w * (0.34 + 0.4 * step(0.35, 0.95, q))
        if kind == "aero":      # blades that lean with the turn
            a = a + 0.5 * (q - 0.2)
        k = 2 * np.pi / n
        b = (a + k / 2) % k - k / 2
        if kind == "sport":      # every spoke splits in two
            b = np.abs(b) - (0.05 + 0.27 * step(0.2, 1.0, q)) * 0.9; half = 0.040 - 0.008 * q
        elif kind == "aero":
            half = 0.05 + 0.185 * step(0.15, 1.0, q)
        elif kind == "five":
            half = 0.105 - 0.045 * step(0.25, 0.8, q) + 0.05 * step(0.8, 1.0, q)
        else:
            half = 0.10 - 0.02 * q + 0.09 * step(0.72, 1.0, q)
        across = np.abs(b) * np.maximum(r, 0.05) - half * 0.95
        face = np.maximum(x - dish + 0.9 * np.maximum(0, across + 0.02) ** 1.0 * 0.4, dish - w * 0.34 - x)
        if kind == "sport":
            face = np.maximum(face, x - dish + 0.02 * np.abs(b) * 0)
        d = smax(across, face, 0.02)
        d = smax(d, r - rim * 0.955, 0.01)
        hub = smax(r - rim * 0.21, np.abs(x - w * 0.42) - w * 0.16, 0.02)
        ring = np.maximum(np.abs(r - rim * 0.945) - rim * 0.045, np.abs(x - w * 0.84) - w * 0.085) - 0.004
        d = smin(smin(d, hub, 0.035), ring, 0.02)
        for j in range(5):      # holes for the nuts
            t = j / 5 * 2 * np.pi + 0.3; d = smax(d, -np.maximum(np.hypot(P[..., 1] - np.cos(t) * rim * 0.145, P[..., 2] - np.sin(t) * rim * 0.145) - rim * 0.028, w * 0.5 - x), 0.006)
        return d * 0.85
    return f


def wheel(kind, rim, w, look, caliper):
    color, rough, metal = look; f = spokes(kind, rim, w); lim = rim * 1.0
    face = solid(f, (0.0, -lim, -lim), (w * 1.05, lim, lim), 0.021, color, rough, metal, 0, 2500)
    barrel = lathe(rounded([(rim * 0.97, w * 0.93), (rim * 1.0, w * 0.9), (rim * 0.95, w * 0.8), (rim * 0.91, w * 0.4), (rim * 0.91, -w * 0.9)], 1), 32, DARK, 0.35, 0.6)
    lip = lathe([(rim * 1.005, w * 0.84), (rim * 1.01, w * 0.94), (rim * 0.985, w * 0.965), (rim * 0.965, w * 0.93)], 44, color if kind != "off" else STEEL, rough, metal)
    disc = [lathe([(rim * 0.74, w * 0.12), (rim * 0.74, w * 0.2), (rim * 0.3, w * 0.2)], 32, (0.30, 0.31, 0.33), 0.28, 1.0), lathe([(rim * 0.34, w * 0.2), (rim * 0.33, w * 0.34), (0.001, w * 0.34)], 24, DARK, 0.5, 0.5)]
    def grip(P):
        r, a = np.hypot(P[..., 1], P[..., 2]), np.arctan2(P[..., 1], P[..., 2]) - 0.35
        return slab(np.stack([P[..., 0], r, a * rim * 0.66], -1), (w * 0.2, rim * 0.66, 0), (w * 0.15, rim * 0.13, rim * 0.28), 0.03)
    cal = solid(grip, (0, -lim, -lim), (w * 0.5, lim, lim), 0.03, caliper, 0.3, 0.1, 0, 260)
    cap = lathe([(rim * 0.10, w * 0.5), (rim * 0.095, w * 0.62), (rim * 0.07, w * 0.64), (0.001, w * 0.645)], 24, (0.62, 0.95, 0.03) if kind == "aero" else DARK, 0.3, 0.1)
    near = merge([*tyre(rim, w, 44, 26 if kind == "off" else 36, kind == "off"), face, barrel, lip, *disc, cal, cap])
    f2 = solid(f, (0.0, -lim, -lim), (w * 1.05, lim, lim), 0.04, color, rough, metal, 0, 420)
    mid = merge([*tyre(rim, w, 20, 0, False), f2, lathe([(rim * 0.97, w * 0.9), (rim * 0.9, w * 0.3), (0.001, w * 0.25)], 20, DARK, 0.6, 0.2)])
    return near, mid


if __name__ == "__main__":
    lime, red, grey = (0.62, 0.95, 0.03), (0.55, 0.01, 0.015), (0.12, 0.12, 0.13)
    kinds = {"aero": (0.755, 0.355, ((0.10, 0.105, 0.115), 0.26, 0.95), lime), "sport": (0.79, 0.40, ((0.035, 0.036, 0.04), 0.24, 0.9), red), "five": (0.735, 0.34, (SILVER, 0.22, 1.0), grey), "off": (0.60, 0.36, ((0.05, 0.051, 0.055), 0.4, 0.8), grey)}
    prims, names = [], []
    for k, v in kinds.items():
        for p, q in zip(wheel(k, *v), ("", "-mid")):
            prims.append(p); names.append(k + q)
    cars.write(f"{OUT}/wheels.glb", prims, None, {}, names, {})
