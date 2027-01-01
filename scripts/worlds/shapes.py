"""A few closed shapes as points and triangles."""
import numpy as np


def ball(c, r, rot=None, n=20, m=14):
    a, b = np.meshgrid(np.linspace(0, 2 * np.pi, n + 1), np.linspace(0, np.pi, m + 1))
    p = np.stack([np.sin(b) * np.cos(a), np.cos(b), np.sin(b) * np.sin(a)], -1).reshape(-1, 3) * r
    if rot is not None:
        p = p @ rot.T
    f = []
    for i in range(m):
        for j in range(n):
            q = i * (n + 1) + j
            f += [[q, q + 1, q + n + 1], [q + 1, q + n + 2, q + n + 1]]
    f = np.array(f)
    u = np.stack([a / (2 * np.pi), b / np.pi], -1).reshape(-1, 2)
    # weld the seam so the light runs over it without a line
    f = np.where(f % (n + 1) == n, f - n, f)
    return p + c, f, u


def rot(x=0, y=0, z=0):
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])


def tube(path, radii, n=10, over=None):
    """A bent tapering pipe: horns, feelers, tails, beaks."""
    path, radii = np.asarray(path, float), np.asarray(radii, float)
    if radii.ndim == 1:
        radii = np.stack([radii, radii], 1)
    d = np.gradient(path, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    up = np.where(np.abs(d[:, 1:2]) > 0.95, [[0, 0, 1.0]], [[0, 1.0, 0]])
    if over is not None:                # the same side stays up all the way, for pipes that turn a lot
        up = np.array([over], float)
    a = np.cross(up, d)
    a /= np.linalg.norm(a, axis=1, keepdims=True)
    c = np.cross(d, a)
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    v = (path[:, None] + a[:, None] * (np.cos(t)[None, :, None] * radii[:, None, :1]) + c[:, None] * (np.sin(t)[None, :, None] * radii[:, None, 1:])).reshape(-1, 3)
    f = []
    for i in range(len(path) - 1):
        for j in range(n):
            q, r = i * n + j, i * n + (j + 1) % n
            f += [[q, r, q + n], [r, r + n, q + n]]
    v = np.concatenate([v, path[:1], path[-1:]])
    k = len(path) * n
    for j in range(n):
        f += [[k, (j + 1) % n, j], [k + 1, k - n + j, k - n + (j + 1) % n]]
    return v, np.array(f)
