"""Street Rebel skin: SDF-sculpted, jointed GLB matching the game's rig (faces +Z, +X is his left)."""
import numpy as np, trimesh, fast_simplification as fs
from skimage.measure import marching_cubes

OUT = 'public/models/street_rebel.glb'
rgb = lambda h: np.array([int(h[i:i+2], 16) for i in (0, 2, 4)]) / 255
SKIN, SKIN_D, LIP = rgb('d69466'), rgb('b4744d'), rgb('9c523e')
HAIR, HAIR_L, HAIR_D = rgb('c99236'), rgb('e3b04a'), rgb('8c5f26')
JACKET, JRIB = rgb('d6d2c5'), rgb('bdb9ac')
SHIRT, BLUE, BLUE_D = rgb('f7f7f5'), rgb('145fe8'), rgb('0d3f9e')
DENIM, DENIM_D, DENIM_L = rgb('4a79a8'), rgb('2f547c'), rgb('6794bf')
LEATHER, LEATHER_D = rgb('a86c34'), rgb('7a4a20')
STEEL, STEEL_D = rgb('b9c0c9'), rgb('6d757f')
SHOE_W, SHOE_G, BLACK = rgb('e9ebee'), rgb('a9b0ba'), rgb('25272c')

# ---------- signed distance helpers ----------
def V(*a): return np.array(a, float)
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)
def ell(c, r):
    c, r = V(*c), V(*r)
    def f(p):
        q = p - c
        k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / (r * r), axis=1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    return f
def cone(a, b, r1, r2):
    a, b = V(*a), V(*b); ab = b - a
    def f(p):
        t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
        return np.linalg.norm(p - a - t[:, None] * ab, axis=1) - (r1 + (r2 - r1) * t)
    return f
def rbox(c, h, r, yaw=0, roll=0):
    c, h = V(*c), V(*h)
    R = trimesh.transformations.euler_matrix(0, yaw, roll, 'rxyz')[:3, :3]
    def f(p):
        q = np.abs((p - c) @ R) - (h - r)
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    return f
def union(k, *fs_):
    def f(p):
        d = fs_[0](p)
        for g in fs_[1:]:
            d = smin(d, g(p), k) if k > 0 else np.minimum(d, g(p))
        return d
    return f
def sub(a, b): return lambda p: np.maximum(a(p), -b(p))
def inter(a, b): return lambda p: np.maximum(a(p), b(p))

def mesh(f, lo, hi, res=.008):
    lo, hi = V(*lo) - res * 2, V(*hi) + res * 2
    ax = [np.arange(lo[i], hi[i], res) for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    D = np.concatenate([f(G[i:i+400000]) for i in range(0, len(G), 400000)]).reshape([len(a) for a in ax])
    v, fc, _, _ = marching_cubes(D, 0, spacing=(res,) * 3)
    m = trimesh.Trimesh(v + lo, fc, process=True)
    if m.volume < 0: m.invert()
    m.update_faces(m.nondegenerate_faces()); m.remove_unreferenced_vertices()
    e = m.edges_unique; n = len(m.vertices); p = np.array(m.vertices)
    deg = np.maximum(np.bincount(e.ravel(), minlength=n), 1)[:, None]
    for i in range(12):
        acc = np.zeros_like(p); np.add.at(acc, e[:, 0], p[e[:, 1]]); np.add.at(acc, e[:, 1], p[e[:, 0]])
        p += (.5 if i % 2 == 0 else -.52) * (acc / deg - p)
    m.vertices = p
    return m

# ---------- part collection ----------
parts = {}   # (node, bucket) -> list of (v, f, colour-per-vertex)
def cut(v, f, field):
    d = field(v); d[np.abs(d) < 1e-6] = 1e-6
    V_ = list(v); mid = {}; out = []
    def at(i, j):
        k = (min(i, j), max(i, j))
        if k not in mid:
            a, b = k; t = d[a] / (d[a] - d[b]); mid[k] = len(V_); V_.append(v[a] + (v[b] - v[a]) * t)
        return mid[k]
    side = d[f] > 0; cross = side.any(1) & ~side.all(1)
    for tri, s_ in zip(f[cross], side[cross]):
        lone = int(np.where(s_ != (s_.sum() > 1.5))[0][0]); a, b, c = np.roll(tri, -lone)
        p, q = at(a, b), at(a, c); out += [[a, p, q], [p, b, c], [p, c, q]]
    return np.array(V_), np.vstack([f[~cross], np.array(out, int).reshape(-1, 3)])

def add(node, m, color, tris=None, bucket='main', cuts=()):
    v, f = np.asarray(m.vertices, float), np.asarray(m.faces)
    tris = int(tris * .52) if tris else None
    if tris and len(f) > tris:
        v, f = fs.simplify(v.astype(np.float32), f, 1 - tris / len(f)); v = v.astype(float)
    for field in cuts: v, f = cut(v, f, field)
    if len(f) == 0: return
    base = trimesh.Trimesh(v, f, process=False)
    sm = trimesh.graph.smooth_shade(base, angle=np.radians(80 if node == 'head' and getattr(color, 'per_vertex', False) else 52))
    v, f, n = np.asarray(sm.vertices, float), np.asarray(sm.faces), np.array(sm.vertex_normals, float)
    if callable(color):
        if getattr(color, 'per_vertex', False): c = color(v)
        else:                                  # per-face painting keeps edges crisp
            fc = color(v[f].mean(1)); idx = f.reshape(-1); v, n = v[idx], n[idx]; f = np.arange(len(v)).reshape(-1, 3); c = np.repeat(fc, 3, 0)
    else:
        c = np.tile(color, (len(v), 1))
    parts.setdefault((node, bucket), []).append((v, f, c, n))
def shade(base, amount=.06, freq=23):
    f = lambda p: np.clip(base * (1 + amount * np.sin(p[:, 0] * freq) * np.sin(p[:, 1] * freq * 1.3) * np.sin(p[:, 2] * freq * .8))[:, None], 0, 1)
    f.per_vertex = True
    return f
def tube(points, r, sides=8, closed=False):
    sides = max(4, round(sides * .7))
    if len(points) > 30: points = points[::2] if closed else list(points[::2]) + [points[-1]]
    P = np.array(points, float); n = len(P); vs = []
    for i in range(n):
        t = P[(i + 1) % n if closed else min(i + 1, n - 1)] - P[(i - 1) % n if closed else max(i - 1, 0)]
        t /= np.linalg.norm(t)
        a = np.cross(t, [0, 1, 0] if abs(t[1]) < .9 else [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(t, a)
        rr = r[i] if np.ndim(r) else r
        vs += [P[i] + rr * (np.cos(q) * a + np.sin(q) * b) for q in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
    f = []
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for s in range(sides):
            a, b, c, d = i*sides+s, i*sides+(s+1)%sides, j*sides+(s+1)%sides, j*sides+s
            f += [[a, b, c], [a, c, d]]
    if not closed:
        for s in range(1, sides - 1):
            f += [[0, s+1, s], [(n-1)*sides, (n-1)*sides+s, (n-1)*sides+s+1]]
    return trimesh.Trimesh(np.array(vs), np.array(f), process=False)
def band(centre, axis, rx, rz, height, bulge, ribs, a0=0.0, a1=2*np.pi):
    """A rounded knit band with real ribs, open or closed."""
    axis = V(*axis) / np.linalg.norm(axis); e1 = V(1, 0, 0) - axis * axis[0]; e1 /= np.linalg.norm(e1); e2 = np.cross(e1, axis)
    closed = a1 - a0 >= 2*np.pi - 1e-6; n = ribs * 4 if closed else int(ribs * 4 * (a1 - a0) / (2*np.pi))
    ang = np.linspace(a0, a1, n, endpoint=not closed)
    prof = [(-.5, -.35), (-.42, .55), (-.2, .95), (0, 1.0), (.2, .95), (.42, .55), (.5, -.35)]
    vs = []
    for i, q in enumerate(ang):
        rib = 1.0 if i % 4 in (1, 2) else .25
        for h, o in prof:
            extra = bulge * (o if o < 0 else o * (.72 + .28 * rib))
            vs.append(V(*centre) + axis * h * height + e1 * np.sin(q) * (rx + extra) + e2 * np.cos(q) * (rz + extra))
    k = len(prof); f = []
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for s_ in range(k - 1):
            a, b, c, d = i*k+s_, i*k+s_+1, j*k+s_+1, j*k+s_; f += [[a, b, c], [a, c, d]]
    if not closed:
        for s_ in range(1, k - 1): f += [[0, s_+1, s_], [(n-1)*k, (n-1)*k+s_, (n-1)*k+s_+1]]
    m = trimesh.Trimesh(np.array(vs), np.array(f), process=False); m.fix_normals()
    return m
def bez(a, b, c, n=12): return [(1-t)**2*V(*a) + 2*(1-t)*t*V(*b) + t*t*V(*c) for t in np.linspace(0, 1, n)]
def chain(node, pts, r=.012):
    """Alternating oval links along a path."""
    P = np.array(pts); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = int(L[-1] / (r * 2.1))
    for i in range(n):
        s = (i + .5) / n * L[-1]; p = np.array([np.interp(s, L, P[:, k]) for k in range(3)])
        t = np.array([np.interp(s + .005, L, P[:, k]) - np.interp(s - .005, L, P[:, k]) for k in range(3)]); t /= np.linalg.norm(t)
        side = np.cross(t, [0, 0, 1] if i % 2 else [1, 0, 0]); side /= max(np.linalg.norm(side), 1e-6)
        loop = [p + t * r * 1.5 * np.cos(q) + side * r * np.sin(q) for q in np.linspace(0, 2*np.pi, 7, endpoint=False)]
        add(node, tube(loop, r * .34, 4, True), STEEL if i % 2 else STEEL_D)

# =============== HEAD ===============
def head():
    skull = ell((0, 1.855, -.01), (.128, .15, .14))
    jaw = union(.045, rbox((0, 1.772, .024), (.104, .058, .094), .042), rbox((0, 1.738, .082), (.058, .032, .042), .028))
    cheeks = union(0, ell((.062, 1.8, .083), (.04, .038, .038)), ell((-.062, 1.8, .083), (.04, .038, .038)))
    nose = union(.022, cone((0, 1.868, .118), (0, 1.82, .143), .011, .017), ell((.015, 1.815, .132), (.014, .011, .014)), ell((-.015, 1.815, .132), (.014, .011, .014)))
    brow = cone((-.07, 1.884, .098), (.07, 1.884, .098), .025, .025)
    neck = cone((0, 1.56, -.014), (0, 1.76, -.006), .103, .086)
    ears = union(0, sub(ell((.128, 1.833, -.018), (.026, .042, .029)), ell((.15, 1.836, -.007), (.014, .025, .016))),
                    sub(ell((-.128, 1.833, -.018), (.026, .042, .029)), ell((-.15, 1.836, -.007), (.014, .025, .016))))
    f = union(.035, skull, jaw, cheeks, neck)
    f = union(.02, f, brow)
    for sx in (-1, 1): f = sub(f, ell((sx * .05, 1.854, .135), (.031, .019, .026)))
    f = union(.012, f, nose); f = union(.008, f, ears)
    def hairline(p):
        x, z = p[:, 0], p[:, 2]
        return np.where(z > .075, 1.946 - np.clip(np.abs(x) - .08, 0, .03) * 1.5, np.where(z > -.02, 1.875 + (z + .02) * .75, 1.805 + (z + .02) * .5))
    def skin(c):
        x, y, z = c[:, 0], c[:, 1], c[:, 2]
        out = np.tile(SKIN, (len(c), 1))
        blush = np.exp(-(((np.abs(x) - .068) / .03) ** 2 + ((y - 1.8) / .025) ** 2)) * (z > .06)
        out += blush[:, None] * np.array([.03, -.04, -.04])
        ear = (np.abs(x) > .122) & (y < 1.89) & (z > -.06) & (z < .03)
        fade = np.clip((y - hairline(c)) / .045 + .5, 0, 1) * (~ear)
        # skin fade: short stubble low down, darker toward the top
        depth = np.clip((y - hairline(c)) / .11, 0, 1)[:, None]
        stubble = (SKIN * .45 + HAIR_D * .55) * (1 - depth) + HAIR * .82 * depth
        jawline = np.exp(-(((y - 1.745) / .035) ** 2)) * (z > -.01) * (y < 1.775)
        out -= jawline[:, None] * np.array([.015, .02, .02])
        return np.clip(out * (1 - fade[:, None]) + stubble * fade[:, None], 0, 1)
    skin.per_vertex = True
    add('head', mesh(f, (-.17, 1.53, -.16), (.17, 2.01, .18), .005), skin, 11000)
    for sx in (-1, 1):  # eyes: white, iris, pupil, glint, lids and brows
        add('head', trimesh.creation.icosphere(2, 1).apply_scale([.025, .0145, .016]).apply_translation([sx*.049, 1.852, .112]), rgb('f2eee6'))
        add('head', trimesh.creation.icosphere(2, 1).apply_scale([.0118, .0122, .007]).apply_translation([sx*.047, 1.852, .126]), rgb('6b4324'))
        add('head', trimesh.creation.icosphere(1, 1).apply_scale([.006, .0064, .004]).apply_translation([sx*.047, 1.852, .1322]), BLACK)
        add('head', trimesh.creation.icosphere(1, .0028).apply_translation([sx*.047+.0045, 1.857, .1355]), rgb('ffffff'))
        add('head', tube(bez((sx*.022, 1.857, .127), (sx*.049, 1.875, .14), (sx*.077, 1.859, .119)), .0042, 8), rgb('8a5236'))
        add('head', tube(bez((sx*.02, 1.853, .122), (sx*.049, 1.835, .131), (sx*.074, 1.853, .116)), .0026, 6), SKIN_D)
        lift = .004 if sx > 0 else 0   # one brow raised a little
        add('head', tube(bez((sx*.018, 1.884, .137), (sx*.052, 1.902 + lift, .142), (sx*.093, 1.892 + lift, .11)), np.linspace(.0092, .0048, 12), 8), rgb('7d501f'))
    # confident half smile: a soft mouth line with a lower lip under it
    add('head', tube(bez((-.035, 1.774, .128), (.002, 1.764, .1455), (.042, 1.783, .123)), [.0022,.003,.0036,.004,.0042,.0042,.0042,.004,.0038,.0034,.0028,.002], 8), rgb('7c3f33'))
    add('head', tube(bez((-.022, 1.762, .134), (.003, 1.754, .143), (.028, 1.766, .132)), [.002,.0035,.0046,.0052,.0055,.0056,.0056,.0054,.005,.0042,.0032,.002], 8), rgb('b56a55'))
    # ---- textured crop: overlapping leaf-shaped locks swept forward ----
    rng = np.random.default_rng(8)
    C, R = V(0, 1.872, -.012), V(.137, .15, .15)
    top = ell(tuple(C), tuple(R))
    edge = lambda p: np.where(p[:, 2] > .03, 1.944, np.where(p[:, 2] > -.06, 1.932, 1.9 + (p[:, 2] + .06) * .25))
    cap = mesh(sub(top, lambda p: p[:, 1] - edge(p)), (-.15, 1.85, -.18), (.15, 2.04, .16), .0055)
    add('head', cap, shade(HAIR * .93, .1, 150), 1800)
    def lock(root, along, up, length, width, color):
        d = along / np.linalg.norm(along); up = up - d * (up @ d); up /= np.linalg.norm(up); a = np.cross(d, up)
        rows = []
        for t, w, th, lift in ((0, .55, .25, -.1), (.3, 1.0, .5, .12), (.66, .74, .36, .2)):
            c = root + d * length * t + up * width * lift
            rows += [c + a * width * w, c + up * width * th, c - a * width * w, c - up * width * th * .5]
        vs = rows + [root + d * length + up * width * .12, root - d * length * .06]
        fc = []
        for k in (0, 4):
            for s_ in range(4):
                p, q = k + s_, k + (s_ + 1) % 4; fc += [[p, q, q + 4], [p, q + 4, p + 4]]
        for s_ in range(4): fc += [[8 + s_, 8 + (s_ + 1) % 4, 12], [(s_ + 1) % 4, s_, 13]]
        m = trimesh.Trimesh(np.array(vs), np.array(fc), process=False); m.fix_normals()
        add('head', m, color)
    def on_top(lat, lon):   # lat: angle from the crown toward the front (+) or back (-), lon: side angle
        n = V(np.sin(lon), np.cos(lon) * np.cos(lat), np.cos(lon) * np.sin(lat))
        t = 1 / np.linalg.norm(n / R)
        g = (n * t) / R ** 2
        return C + n * t, g / np.linalg.norm(g)
    for lat, count, spread, ln, lift in ((-1.25, 6, .7, .062, .02), (-.92, 7, .82, .07, .06), (-.6, 8, .9, .076, .1), (-.28, 8, .9, .08, .15),
                                         (.04, 8, .9, .082, .2), (.36, 8, .86, .082, .25), (.66, 8, .8, .072, .2), (.9, 9, .72, .048, -.05)):
        for i in range(count):
            u = (i + .5 + (rng.uniform(-.3, .3))) / count * 2 - 1
            root, n = on_top(lat + rng.uniform(-.06, .06), u * spread)
            back = lat < -.8
            fwd = V(.3 + u * .2 + rng.uniform(-.14, .14), 0, -1 if back else 1)
            if back: fwd = V(u * .2, -1, -.35)
            along = fwd - n * (fwd @ n); along /= np.linalg.norm(along); along = along + n * (lift + rng.uniform(-.04, .1))
            shade_ = [HAIR, HAIR_L, HAIR, HAIR_L * .96, HAIR * .9][int(rng.integers(5))] * rng.uniform(.96, 1.04)
            lock(root - n * .006, along, n, ln * rng.uniform(.88, 1.15), .021 * rng.uniform(.9, 1.1), np.clip(shade_, 0, 1))

# =============== TORSO ===============
def torso():
    body = union(.09, ell((0, 1.44, .0), (.265, .2, .165)), ell((0, 1.5, -.02), (.315, .125, .148)),
                 cone((0, 1.1, 0), (0, 1.38, 0), .168, .2), cone((-.16, 1.53, -.02), (.16, 1.53, -.02), .085, .085))
    trunk = lambda p: body(p * np.array([1, 1, 1.06]))
    # white tee underneath
    def shirt(c):
        out = np.tile(SHIRT, (len(c), 1))
        neckline = (c[:, 1] > 1.568 + (c[:, 0] / .1) ** 2 * .05) & (c[:, 2] > .02)
        out[neckline] = SKIN
        return out
    add('torso', mesh(inter(trunk, rbox((0, 1.33, 0), (.4, .29, .3), .02)), (-.38, 1.04, -.2), (.38, 1.62, .2), .009), shirt, 2400, cuts=[lambda p: p[:, 1] - 1.568 - (p[:, 0] / .1) ** 2 * .05])
    opening = lambda p: np.maximum(np.abs(p[:, 0]) - (.055 + np.clip(p[:, 1] - 1.12, 0, .5) * .14), .02 - p[:, 2])
    shell = lambda p: trunk(p) - .024
    jacket = sub(sub(shell, opening), rbox((0, .9, 0), (.6, .245, .5), .01))
    jacket = sub(jacket, cone((0, 1.55, .01), (0, 1.8, .01), .1, .12))
    jm = mesh(jacket, (-.42, 1.14, -.24), (.42, 1.66, .24), .0065)
    def jcol(c):
        out = np.ones((len(c), 3))
        x, y, z = c[:, 0], c[:, 1], c[:, 2]
        seam = (np.abs(y - 1.505) < .0045) & (z < 0)
        
        out[seam] = .84
        return out
    add('torso', jm, jcol, 4200, 'tint', cuts=[lambda p: p[:, 1] - 1.5005, lambda p: p[:, 1] - 1.5095])
    # ribbed hem, open at the front
    add('torso', band((0, 1.146, 0), (0, 1, 0), .188, .176, .074, .026, 40, .34, 2*np.pi - .34), np.ones(3) * .93, bucket='tint')
    # standing collar with two folded points
    for sx in (-1, 1):
        pts = [V(sx*.012 + sx*np.sin(a)*.128, 1.6 + .022*np.cos(a*.5), -.012 - np.cos(a)*(.118)) for a in np.linspace(0, 2.45, 16)]
        rows = []
        for i, p in enumerate(pts):
            t = i / 15; out = V(p[0], 0, p[2] + .012); out /= np.linalg.norm(out)
            h = .085 + .02 * np.sin(t * np.pi) - max(0, t - .8) * .2
            rows.append([p - out*.005, p + V(0, h*.65, 0) + out*.02, p + V(0, h, 0) + out*(.045 + t*.02), p + V(0, h*.8, 0) + out*(.062 + t*.03), p + out*.024])
        k = 5; vs = np.array(rows).reshape(-1, 3); f = []
        for i in range(15):
            for s in range(k):
                a, b, c, d = i*k+s, i*k+(s+1)%k, (i+1)*k+(s+1)%k, (i+1)*k+s
                f += [[a, b, c], [a, c, d]]
        for s in range(1, k-1): f += [[0, s+1, s], [15*k, 15*k+s, 15*k+s+1]]
        m = trimesh.Trimesh(vs, np.array(f), process=False); m.fix_normals()
        add('torso', m, lambda c: np.ones((len(c), 3)), bucket='tint')
        add('torso', trimesh.creation.icosphere(1, .012).apply_translation(pts[-4] + V(0, .045, .06)), STEEL)
    def surface(x, y, pad=.0, front=1):
        z = np.linspace(.32, 0, 400); p = np.c_[np.full(400, x), np.full(400, y), z * front]
        d = shell(p); i = np.argmax(d < 0)
        return V(x, y, z[i] * front + pad * front)
    # blue zipper tracks along the open edges
    for sx in (-1, 1):
        pts = [surface(sx * (.062 + max(0, y - 1.12) * .14), y, .004) for y in np.linspace(1.15, 1.56, 18)]
        add('torso', tube(pts, .0085, 6), BLUE if sx > 0 else STEEL_D)
        for p in pts[::2]: add('torso', trimesh.creation.box((.012, .006, .006)).apply_translation(p + V(0, 0, .008)), STEEL)
    add('torso', trimesh.creation.box((.016, .05, .012)).apply_translation(surface(-.066, 1.16, .014)), STEEL)
    # chest pocket flap on his right, snap button
    flap = [surface(x, 1.415, .002) for x in np.linspace(-.215, -.11, 8)]
    add('torso', tube(flap, .009, 6), np.ones(3) * .9, bucket='tint')
    add('torso', tube([surface(-.163, y, .002) for y in np.linspace(1.29, 1.405, 8)], .0042, 6), np.ones(3) * .78, bucket='tint')
    add('torso', trimesh.creation.icosphere(1, .01).apply_translation(surface(-.162, 1.417, .012)), STEEL)
    splat('torso', jm, surface(.175, 1.43), V(0, 0, 1), .082, 11, offset=.004)
    # dog tag necklace
    for sx in (-1, 1):
        chain('torso', [V(sx*x, y, z) for x, y, z in ((.084, 1.645, .045), (.082, 1.61, .11), (.07, 1.55, .17), (.052, 1.49, .192), (.03, 1.43, .198), (.0, 1.385, .197))], .0095)
    add('torso', mesh(rbox((.004, 1.33, .197), (.028, .045, .007), .006, roll=.12), (-.04, 1.27, .17), (.05, 1.39, .2), .004), STEEL, 240)
    add('torso', tube([V(.0, 1.35, .207), V(.008, 1.312, .207)], .004, 5), STEEL_D)
    # belt, buckle and loops
    def belt_ring(y, r): return [V(np.sin(a) * r, y, np.cos(a) * r * .92) for a in np.linspace(0, 2*np.pi, 72, endpoint=False)]
    for dy in (-.017, 0, .017):
        add('torso', tube(belt_ring(1.078 + dy, .176), .013, 8, True), LEATHER if dy == 0 else LEATHER * .93)
    for a in (-2.6, -1.35, -.55, .55, 1.35, 2.6, np.pi):
        add('torso', tube([V(np.sin(a)*.192, y, np.cos(a)*.177) for y in (1.045, 1.11)], .0095, 6), DENIM_D)
    add('torso', tube([V(x, y, .184) for x, y in ((-.038, 1.108), (.038, 1.108), (.038, 1.05), (-.038, 1.05))], .0085, 6, True), STEEL)
    add('torso', tube([V(0, 1.079, .19), V(.042, 1.079, .188)], .005, 5), STEEL_D)
    add('torso', mesh(inter(union(.03, cone((0, .98, 0), (0, 1.07, 0), .17, .165)), rbox((0, 1.02, 0), (.3, .055, .3), .01)), (-.2, .95, -.19), (.2, 1.09, .19), .008), DENIM, 700)
    add('torso', tube([V(0, y, .172) for y in (.965, 1.05)], .004, 5), DENIM_D)
    # wallet chain at his right hip
    chain('torso', bez((-.095, 1.05, .17), (-.14, .82, .235), (-.2, .93, .08), 18), .0105)

def splat(node, m, centre, facing, size, seed, offset=.004, bucket='main'):
    """A ragged paint-slash decal cut from the dense surface under it."""
    rng = np.random.default_rng(seed)
    f = facing / np.linalg.norm(facing); u = np.cross([0, 1, 0], f); u /= np.linalg.norm(u); w = np.cross(f, u)
    strokes = []
    ang = .95
    for i in range(6):
        a = ang + rng.uniform(-.28, .28); d = V(np.cos(a), np.sin(a)); off = V(rng.uniform(-.55, .55), rng.uniform(-.4, .4))
        strokes.append((off - d * rng.uniform(.4, .95), off + d * rng.uniform(.4, .95), rng.uniform(.09, .2)))
    strokes += [(V(-.65, rng.uniform(-.1, .1)), V(.55, rng.uniform(0, .3)), .13)]
    s = m.copy()
    for _ in range(1): s = s.subdivide()
    c = s.triangles_center; q = c - centre
    uv = np.c_[q @ u, q @ w] / size; depth = q @ f
    inside = np.zeros(len(c), bool)
    for a, b, r in strokes:
        ab = b - a; t = np.clip((uv - a) @ ab / (ab @ ab), 0, 1)
        inside |= np.linalg.norm(uv - a - t[:, None] * ab, axis=1) < r * (1 - np.abs(t - .5) * 1.55)
    for k in range(9):
        o = rng.uniform(-1, 1, 2); inside |= np.linalg.norm(uv - o, axis=1) < rng.uniform(.035, .09)
    inside &= (np.abs(depth) < size * .8) & (s.face_normals @ f > .15)
    if not inside.any(): return
    d = s.submesh([np.where(inside)[0]], append=True)
    d.vertices = d.vertices + d.vertex_normals * offset
    add(node, d, BLUE, 700, bucket)

# =============== ARMS ===============
def arms():
    for sx, side in ((1, 'L'), (-1, 'R')):
        S, E, W = (sx*.285, 1.49, -.01), (sx*.365, 1.2, -.015), (sx*.39, .965, .01)
        upper = union(.04, ell((sx*.287, 1.475, -.01), (.108, .118, .112)), cone(S, E, .105, .092))
        upm = mesh(upper, (min(sx*.14, sx*.5), 1.09, -.15), (max(sx*.14, sx*.5), 1.62, .14), .0065)
        def folds(c):
            v = np.ones((len(c), 3))
            v[(np.abs(c[:, 1] - 1.255 - (c[:, 2]) * .25) < .006) | (np.abs(c[:, 1] - 1.44 + np.abs(c[:, 0]) * .1 - .02) < .0035)] = .84
            return v
        add('arm_' + side, upm, folds, 1400, 'tint', cuts=[lambda p: p[:, 1] - 1.249 - p[:, 2] * .25, lambda p: p[:, 1] - 1.261 - p[:, 2] * .25])
        fore = union(.035, cone(E, (sx*.384, 1.04, .005), .1, .093), ell((sx*.377, 1.085, 0), (.1, .085, .1)))
        fom = mesh(fore, (min(sx*.25, sx*.52), .9, -.14), (max(sx*.25, sx*.52), 1.32, .14), .0065)
        add('fore_' + side, fom, folds, 1100, 'tint')
        axis = V(*W) - V(*E); axis /= np.linalg.norm(axis)
        add('fore_' + side, band(tuple(V(*W) + axis * .004), tuple(axis), .072, .072, .074, .022, 18), np.ones(3) * .91, bucket='tint')
        # fist: palm block, four curled fingers facing inward, thumb across the front
        palm = union(.022, cone(W, (sx*.393, .90, .012), .05, .056), rbox((sx*.397, .865, .012), (.047, .07, .072), .034))
        fingers = [cone((sx*.385, .835, z), (sx*.353, .83, z), .022, .019) for z in (.062, .028, -.006, -.04)]
        knuckles = [ell((sx*.425, .842, z), (.022, .026, .019)) for z in (.062, .028, -.006, -.04)]
        hand = union(.006, palm, *fingers, *knuckles)
        hand = union(.008, hand, cone((sx*.375, .925, .065), (sx*.352, .862, .083), .027, .019))
        add('fore_' + side, mesh(hand, (min(sx*.3, sx*.49), .77, -.09), (max(sx*.3, sx*.49), 1.0, .13), .0055), shade(SKIN, .03), 1100)
        if side == 'L':
            splat('arm_L', upm, V(.395, 1.40, .0), V(1, .1, .1), .098, 5)
            splat('arm_L', upm, V(.33, 1.43, .1), V(.35, 0, 1), .05, 9)
            splat('fore_L', fom, V(.47, 1.085, .0), V(1, 0, .15), .075, 21)
        else:  # shield patch on his right shoulder
            def shield(scale, depth, col):
                pts = [(-.055, .06), (0, .08), (.055, .06), (.048, -.025), (0, -.075), (-.048, -.025)]
                n = V(-1, .16, .8); n /= np.linalg.norm(n); u = np.cross(n, [0, 1, 0]); u /= np.linalg.norm(u); w = np.cross(u, n)
                c = V(-.287, 1.41, -.005) + n * .1
                vs = [c + (u*x + w*y) * scale + n * d for d in (0, depth) for x, y in pts] + [c + n * (depth + .004)]
                f = [[12, 6 + i, 6 + (i+1) % 6] for i in range(6)]
                for i in range(6): j = (i+1) % 6; f += [[i, j, 6+j], [i, 6+j, 6+i]]
                m = trimesh.Trimesh(np.array(vs), np.array(f), process=False); m.fix_normals()
                add('arm_R', m, col)
            shield(1.3, .012, SHOE_W); shield(1.08, .017, BLUE_D);
            for pts in (((0, .045), (0, -.045)), ((-.025, .025), (.02, -.02)), ((.028, .03), (-.008, -.005))):
                n = V(-1, .16, .8); n /= np.linalg.norm(n); u = np.cross(n, [0, 1, 0]); u /= np.linalg.norm(u); w = np.cross(u, n)
                c = V(-.287, 1.41, -.005) + n * .125
                add('arm_R', tube([c + u*x + w*y for x, y in pts], .0065, 6), SHOE_W)

# =============== LEGS ===============
def legs():
    for sx, side in ((1, 'L'), (-1, 'R')):
        H, K, A = (sx*.1, .97, 0), (sx*.17, .56, .005), (sx*.225, .23, -.01)
        clipx = lambda p: -sx * p[:, 0] + .004
        thigh = union(.04, cone(H, K, .112, .093), ell((sx*.098, .945, -.02), (.105, .11, .118)))
        thigh_c = lambda p: np.maximum(thigh(p), clipx(p))
        def denim(c):
            out = shade(DENIM, .05, 31)(c)
            out[np.abs(c[:, 2] - .005) < .0045] = DENIM_D
            out[(np.abs(c[:, 1] - .80) < .004) & (c[:, 2] > 0)] = DENIM_D
            return out
        lo, hi = (min(0, sx*.33), .44, -.16), (max(0, sx*.33), 1.08, .16)
        add('leg_' + side, mesh(thigh_c, lo, hi, .007), denim, 1500, cuts=[lambda p: p[:, 2] - .0005, lambda p: p[:, 2] - .0095, lambda p: p[:, 1] - .796, lambda p: p[:, 1] - .804])
        shin = union(.03, cone(K, (sx*.208, .32, -.008), .095, .088), ell((sx*.205, .36, -.008), (.098, .085, .098)), ell((sx*.213, .30, -.008), (.09, .06, .092)))
        def shinc(c):
            out = shade(DENIM, .05, 31)(c)
            out[np.abs(c[:, 2]) < .0045] = DENIM_D
            
            out[(c[:, 2] > .045) & (np.abs(c[:, 1] - .475) < .055)] = DENIM_L
            return out
        add('shin_' + side, mesh(shin, (min(sx*.05, sx*.34), .2, -.13), (max(sx*.05, sx*.34), .66, .12), .007), shinc, 1300, cuts=[lambda p: p[:, 2] - .0045, lambda p: p[:, 2] + .0045, lambda p: p[:, 1] - .42, lambda p: p[:, 1] - .53, lambda p: p[:, 2] - .045])
        # knee panel stitching and ankle cuff
        add('shin_' + side, tube([V(sx*.217 + np.cos(q)*.078, .255, -.008 + np.sin(q)*.082) for q in np.linspace(0, 2*np.pi, 48, endpoint=False)], .022, 8, True), DENIM_D)
        add('shin_' + side, mesh(cone((sx*.222, .17, -.012), (sx*.217, .25, -.01), .058, .062), (min(sx*.14, sx*.3), .1, -.09), (max(sx*.14, sx*.3), .32, .07), .007), SKIN, 300)
        # cargo pocket with flap, snaps and strap
        px = sx * .247
        add('leg_' + side, mesh(rbox((px, .715, .0), (.04, .09, .072), .018, roll=sx*.15), (px-.08, .6, -.1), (px+.08, .83, .1), .006), shade(DENIM, .05), 700)
        add('leg_' + side, mesh(rbox((sx*.262, .787, .0), (.04, .025, .08), .012, roll=sx*.15), (sx*.262-.07, .74, -.1), (sx*.262+.07, .83, .1), .005), DENIM_D, 400)
        for z in (-.04, .04): add('leg_' + side, trimesh.creation.icosphere(1, .0095).apply_translation((sx*.302, .781, z)), STEEL)
        add('leg_' + side, tube([V(sx*.165, .875, .098), V(sx*.215, .80, .092), V(sx*.232, .68, .085)], .013, 6), STEEL_D)
        add('leg_' + side, mesh(rbox((sx*.212, .79, .103), (.02, .03, .012), .006, roll=sx*.35), (sx*.212-.05, .74, .08), (sx*.212+.05, .84, .13), .004), STEEL, 200)
        add('leg_' + side, tube([V(sx*.11 + np.cos(q)*.104 + sx*.035, .755 - np.cos(q)*sx*.012, np.sin(q)*.108) for q in np.linspace(0, 2*np.pi, 48, endpoint=False)], .0085, 6, True), DENIM_D)
        sneaker(sx, 'shin_' + side)

def sneaker(sx, node):
    cx = sx * .235; yaw = sx * .18
    R = trimesh.transformations.rotation_matrix(yaw, [0, 1, 0], (cx, 0, 0))[:3]
    def place(m): m.apply_transform(np.vstack([R, [0, 0, 0, 1]])); return m
    def put(f, lo, hi, col, tris, res=.0065): add(node, place(mesh(f, lo, hi, res)), col, tris)
    lo, hi = (cx-.15, 0, -.18), (cx+.15, .27, .29)
    MID, TRIM = rgb('2f6fd0'), rgb('8fb8ea')
    sole_shape = union(.035, rbox((cx, .05, -.05), (.108, .052, .098), .034), rbox((cx, .04, .105), (.118, .042, .128), .04), rbox((cx, .03, .025), (.09, .03, .08), .02))
    def solec(c):
        x = c[:, 0] - cx; y = c[:, 1]; z = c[:, 2]
        out = np.tile(SHOE_W, (len(c), 1))
        out[np.abs(y - .048) < .009] = MID
        out[y < .026] = BLACK
        out[(y > .07)] = SHOE_G
        return out
    add(node, place(mesh(sole_shape, lo, hi, .0055)), solec, 2000, cuts=[lambda p, h=h: p[:, 1] - h for h in (.026, .039, .057, .07)])
    for k in range(7):
        add(node, place(trimesh.creation.box((.19, .014, .02)).apply_translation((cx, .004, -.12 + k * .05))), BLACK)
    upper = union(.04, ell((cx, .108, .108), (.098, .06, .126)), ell((cx, .14, -.025), (.094, .092, .102)), cone((cx, .15, -.022), (cx, .215, -.018), .08, .072),
                  rbox((cx, .15, .055), (.052, .045, .07), .03))
    upper = sub(upper, cone((cx, .17, -.015), (cx, .32, -.015), .056, .066))
    up = inter(upper, rbox((cx, .2, .04), (.2, .12, .3), .005))
    def upc(c):
        x = c[:, 0] - cx; y = c[:, 1]; z = c[:, 2]
        out = np.tile(SHOE_W, (len(c), 1))
        mesh_side = (np.abs(x) > .04) & (y < .15) & (z > -.01) & (z < .13)
        out[mesh_side] = SHOE_G
        out[(np.abs(x) > .046) & (np.abs(y - .122 - (z - .02) * .55) < .019)] = MID
        out[(z < -.062) & (y > .082) & (y < .19)] = MID
        out[(z < -.095) & (np.abs(y - .14) < .018)] = TRIM
        out[(z > .175) & (y < .128)] = TRIM
        out[(np.abs(x) < .03) & (z > .02) & (y > .17)] = TRIM
        out[y > .206] = rgb('34405a')
        return out
    C_ = lambda axis, val: (lambda p: p[:, axis] - val)
    add(node, place(mesh(up, lo, hi, .0048)), upc, 2600, cuts=[C_(1, .15), C_(1, .206), C_(1, .082), C_(1, .19), C_(1, .128), C_(1, .17), C_(1, .122), C_(1, .158),
        C_(2, -.062), C_(2, -.095), C_(2, .175), C_(2, -.01), C_(2, .13), C_(2, .02),
        lambda p: p[:, 1] - .103 - (p[:, 2] - .02) * .55, lambda p: p[:, 1] - .141 - (p[:, 2] - .02) * .55])
    for i, (z, y) in enumerate(((.125, .158), (.092, .182), (.06, .205))):
        for d in (-1, 1):
            add(node, place(tube(bez((cx - .042, y - .016, z + d*.014), (cx, y + .018, z), (cx + .042, y - .016, z - d*.014), 8), .0068, 6)), BLACK)
    add(node, place(tube(bez((cx-.026, .21, -.103), (cx, .262, -.12), (cx+.026, .21, -.103), 8), .008, 6)), STEEL_D)

head(); torso(); arms(); legs()

# =============== assemble GLB ===============
PIV = {'torso': (0, 1.04, 0), 'head': (0, 1.68, 0), 'arm_L': (.27, 1.48, 0), 'arm_R': (-.27, 1.48, 0),
       'fore_L': (.365, 1.2, 0), 'fore_R': (-.365, 1.2, 0), 'leg_L': (.1, .97, 0), 'leg_R': (-.1, .97, 0),
       'shin_L': (.17, .54, 0), 'shin_R': (-.17, .54, 0)}
PARENT = {'torso': None, 'head': 'torso', 'arm_L': 'torso', 'arm_R': 'torso', 'fore_L': 'arm_L', 'fore_R': 'arm_R',
          'leg_L': None, 'leg_R': None, 'shin_L': 'leg_L', 'shin_R': 'leg_R'}
sc = trimesh.Scene(base_frame='root')
def T(v): M = np.eye(4); M[:3, 3] = v; return M
for n in ['torso', 'leg_L', 'leg_R', 'head', 'arm_L', 'arm_R', 'fore_L', 'fore_R', 'shin_L', 'shin_R']:
    p = PARENT[n]
    sc.graph.update(frame_from=p or 'root', frame_to=n, matrix=T(V(*PIV[n]) - (V(*PIV[p]) if p else 0)))
total = 0
for (node, bucket), L in parts.items():
    off = 0; VS = []; F = []; C = []; N = []
    for v, f, c, n in L:
        VS.append(v); F.append(f + off); C.append(c); N.append(n); off += len(v)
    v = np.vstack(VS) - V(*PIV[node]); f = np.vstack(F); c = np.clip(np.vstack(C), 0, 1); total += len(f)
    nr = np.vstack(N)
    key = np.round(np.c_[v, c, nr], 3); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v, c, nr, f = v[first], c[first], nr[first], inv.ravel()[f]
    m = trimesh.Trimesh(v, f, vertex_normals=nr, process=False)
    base = JACKET if bucket == 'tint' else np.ones(3)
    m.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(
        name=bucket, baseColorFactor=[*np.round(255 * base ** 2.2).astype(int), 255], roughnessFactor=.82, metallicFactor=0, doubleSided=True))
    m.visual.vertex_attributes['color'] = np.c_[np.round(c ** 2.2 * 255), np.full(len(v), 255)].astype(np.uint8)
    sc.add_geometry(m, node_name=node + '__' + bucket, geom_name=node + '__' + bucket, parent_node_name=node)
sc.export(OUT, include_normals=True)
import os
print('triangles', total, 'bytes', os.path.getsize(OUT), sc.bounds.round(2).tolist())
