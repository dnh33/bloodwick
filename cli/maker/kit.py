"""The modelling kit of orc make. A script in models/ says `from kit import *` and builds a model out of parts.
It needs numpy alone. Metres, Z up, the front looks to -Y. docs/models.md is its guide."""
import math, zlib
import numpy as np

PARTS, MATERIALS, JOINTS, CLIPS = [], {}, [], {}
MOST, ALL = 60000, 1500000            # corners one sculpted part may have, and all together; finer than that the browser gets slow


class Part:
    def __init__(self, name, P, F, mat, smooth=35):
        taken = {p.name for p in PARTS}
        base, k = str(name), 2
        while name in taken:
            name, k = f'{base}.{k}', k + 1
        self.name, self.mat, self.smooth = str(name), mat, smooth
        self.P, self.F = np.asarray(P, 'f8').reshape(-1, 3), np.asarray(F, 'i8').reshape(-1, 3)
        self.location, self.rotation_euler, self.scale, self.masks, self.round = (0, 0, 0), (0, 0, 0), (1, 1, 1), {}, {40: 5, 50: 50}.get(smooth, 40)
        self.joint = None
        if mat is None or not isinstance(mat, Material):
            raise TypeError(f'part "{name}" needs a material made with material(...), got {mat!r}')
        if not np.isfinite(self.P).all():
            raise ValueError(f'part "{name}" has corners that are not numbers (a division by zero?)')
        PARTS.append(self)

    def world(self):
        return (self.P * np.asarray(self.scale, 'f8')) @ _turn(self.rotation_euler).T + np.asarray(self.location, 'f8')


class Material:
    def __init__(self, **kw): self.__dict__.update(kw)


def _turn(r):
    (a, b, c) = r; ca, sa, cb, sb, cc, sc = math.cos(a), math.sin(a), math.cos(b), math.sin(b), math.cos(c), math.sin(c)
    return np.array([[cc*cb, cc*sb*sa-sc*ca, cc*sb*ca+sc*sa], [sc*cb, sc*sb*sa+cc*ca, sc*sb*ca-cc*sa], [-sb, cb*sa, cb*ca]])


# ---------- materials
FINE = ('grain', 'cracks', 'pits', 'broken', 'weave', 'chisel', 'hammered')      # finer than triangles: worked out for every point of the picture


def rgb(h):
    """'#8A5A2B' as one sees it, to the linear numbers a material takes"""
    h = h.lstrip('#'); h = ''.join(c*2 for c in h) if len(h) == 3 else h
    return tuple((c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2], 16)/255 for i in (0, 2, 4)))


def _col(c): return None if c is None else rgb(c) if isinstance(c, str) else tuple(float(x) for x in c[:3])


def material(name, base, kind='plain', rough=.5, metal=None, base2=None, edge=None, grime=(.02, .014, .009), dirt=.8, dust=.0, var=.3,
             scale=8., bump=1., mask=None, emit=None, emit_mask=None, strength=0., fine=(), **more):
    if kind not in ('plain', 'wood', 'metal', 'paint', 'stone', 'leather'):
        raise ValueError(f"material kind {kind!r}: use plain, wood, metal, paint, stone or leather")
    masks = {k: _col(c) for k, c in (mask or {}).items()}
    if len(masks) > 3: raise ValueError(f'material "{name}": three masks at most')
    if emit_mask and emit_mask not in masks and len(masks) == 3: raise ValueError(f'material "{name}": its glow needs a mask of its own, "{emit_mask}", beside two colours at most')
    details = []
    for f in fine:
        f = tuple(f)
        if len(f) not in (3, 4) or f[0] not in FINE: raise ValueError(f'material "{name}": a fine detail is (one of {", ".join(FINE)}, how many a metre, how deep in metres), and may have how much of the surface has it, 0 to 1. Got {f!r}')
        if not (float(f[1]) > 0 and np.isfinite(float(f[2]))): raise ValueError(f'material "{name}": {f[0]} needs more than 0 a metre and a depth in metres')
        details.append([f[0], float(f[1]), float(f[2]), float(f[3]) if len(f) > 3 else (.5 if f[0] == 'cracks' else 1.)])
    if len(details) > 4: raise ValueError(f'material "{name}": four fine details at most')
    m = Material(name=str(name), fine=details, base=_col(base), kind=kind, rough=float(rough), metal=float(kind == 'metal') if metal is None else float(metal),
                 base2=_col(base2), edge=_col(edge), grime=_col(grime), dirt=float(dirt), dust=float(dust), var=float(var), scale=float(scale),
                 bump=float(bump), mask=masks, emit=_col(emit), emit_mask=emit_mask, strength=float(strength),
                 more={k: v for k, v in more.items() if isinstance(v, (int, float))})
    MATERIALS[m.name] = m
    return m


# ---------- shapes
def _tris(faces):
    out = []
    for f in faces:
        f = [int(i) for i in f]
        out += [(f[0], f[k], f[k+1]) for k in range(1, len(f)-1)]
    return np.array(out, 'i8').reshape(-1, 3)


def mesh(name, verts, faces, mat, smooth=35):
    """seen from outside, the corners of a face run counter-clockwise"""
    F = np.asarray(faces) if isinstance(faces, np.ndarray) and faces.ndim == 2 and faces.shape[1] == 3 else _tris(faces)
    return Part(name, verts, F, mat, smooth)


def box(name, size, loc, mat, bevel=.004, rot=(0, 0, 0), seg=2):
    h = np.asarray(size, 'f8')/2; b = min(max(bevel, 1e-6), h.min()*.98); seg = max(1, seg)
    s = np.tan(np.linspace(0, 1, seg+1)*math.pi/4)      # steps that come out even on the round edge
    line = lambda k: np.r_[-h[k], (-(h[k]-b)-b*s[::-1])[1:], (h[k]-b)+b*s]
    V, F, n = [], [], 0
    for k in range(3):
        u, v = (k+1) % 3, (k+2) % 3; A, B = np.meshgrid(line(u), line(v), indexing='ij'); a, c = A.shape
        for side in (1, -1):
            q = np.empty((a*c, 3)); q[:, k] = side*h[k]; q[:, u] = A.ravel(); q[:, v] = B.ravel(); V.append(q)
            i = (np.arange(a-1)[:, None]*c+np.arange(c-1)).ravel()+n; Q = np.stack([i, i+c, i+c+1, i+1], 1); Q = Q if side > 0 else Q[:, ::-1]
            F.append(np.r_[Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); n += a*c
    P = np.concatenate(V); c = np.clip(P, -(h-b), h-b); d = P-c; P = c+d/np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-12)*b
    P, F = _weld(P, np.concatenate(F), b*1e-4)
    o = Part(name, P, F, mat, 40); o.location, o.rotation_euler = tuple(loc), tuple(rot); return o


def lathe(name, prof, mat, n=48, loc=(0, 0, 0), rot=(0, 0, 0)):
    """prof = [(radius, z), ...] from bottom to top along the outside; start and end at radius 0 for a closed solid"""
    a = np.arange(n)*2*math.pi/n; V, rows, at = [], [], 0
    for r, z in prof:
        k = n if r > 1e-6 else 1
        V.append(np.stack([r*np.cos(a[:k]), r*np.sin(a[:k]), np.full(k, float(z))], 1)); rows.append((at, k)); at += k
    F, j = [], np.arange(n); jj = (j+1) % n
    for (p, a_), (q, b_) in zip(rows, rows[1:]):
        if a_ > 1: F.append(np.stack([p+j, p+jj, q+(jj if b_ > 1 else 0*j)], 1))
        if b_ > 1: F.append(np.stack([p+(j if a_ > 1 else 0*j), q+jj, q+j], 1))
    o = Part(name, np.concatenate(V), np.concatenate(F), mat); o.location, o.rotation_euler = tuple(loc), tuple(rot); return o


def tube(name, pts, r, mat, n=10, closed=False):
    """a round bar along points; r is one number, or one radius for each point"""
    P = np.asarray(pts, 'f8').reshape(-1, 3); N = len(P)
    r = np.full(N, float(r)) if np.isscalar(r) else np.asarray(r, 'f8')
    if len(r) != N: raise ValueError(f'tube "{name}": {N} points but {len(r)} radii')
    a = np.arange(n)*2*math.pi/n; V, x = [], None
    for i in range(N):
        t = (P[(i+1) % N]-P[i-1]) if closed else (P[min(i+1, N-1)]-P[max(i-1, 0)]); t = t/max(np.linalg.norm(t), 1e-12)
        if x is None: x = np.cross(t, (0, 0, 1) if abs(t[2]) < .9 else (1, 0, 0))
        x = x-t*(x @ t); x = x/max(np.linalg.norm(x), 1e-12); y = np.cross(t, x)
        V.append(P[i]+(np.cos(a)[:, None]*x+np.sin(a)[:, None]*y)*r[i])
    j = np.arange(n); jj = (j+1) % n; F = []
    for i in range(N if closed else N-1):
        p, q = i*n, ((i+1) % N)*n; F += [np.stack([p+j, p+jj, q+jj], 1), np.stack([p+j, q+jj, q+j], 1)]
    if not closed:
        V += [P[:1], P[-1:]]; F += [np.stack([0*j+N*n, jj, j], 1), np.stack([0*j+N*n+1, (N-1)*n+j, (N-1)*n+jj], 1)]
    return Part(name, np.concatenate(V), np.concatenate(F), mat, 50)


def grid(name, P, mat, closed=False, smooth=35):
    """a surface through points P[rows][cols]. Seen from outside, columns run to the right and rows run up"""
    P = np.asarray(P, 'f8'); a, b = P.shape[:2]; j = np.arange(b if closed else b-1); jj = (j+1) % b; F = []
    for i in range(a-1): F += [np.stack([i*b+j, i*b+jj, (i+1)*b+jj], 1), np.stack([i*b+j, (i+1)*b+jj, (i+1)*b+j], 1)]
    return Part(name, P.reshape(-1, 3), np.concatenate(F), mat, smooth)


def extrude(name, outline, thick, mat, loc=(0, 0, 0), rot=(0, 0, 0), holes=()):
    """a flat outline [(x, y), ...], thick metres high along Z around its middle: blades, brackets, hinges, plates"""
    P, F = (np.array(x).reshape(-1, 3) for x in _js_extrude([[(float(x), float(y)) for x, y in ring] for ring in [outline, *holes]], float(thick)))
    o = Part(name, P, F, mat, 35); o.location, o.rotation_euler = tuple(loc), tuple(rot); return o


def from_sdf(name, fn, lo, hi, res, mat, tris=None):
    """an organic solid: fn(P[..., 3]) gives the distance to it, negative inside. It must close inside the box lo to hi"""
    lo, hi = np.asarray(lo, 'f8'), np.asarray(hi, 'f8'); res = max(res, float((np.prod(hi-lo)/2.2e6)**(1/3)))
    ax = [np.arange(a, b+res, res) for a, b in zip(lo, hi)]
    d = np.asarray(fn(np.stack(np.meshgrid(*ax, indexing='ij'), -1).astype('f')), 'f')
    if d.shape != tuple(map(len, ax)): raise ValueError(f'from_sdf "{name}": the function must give one number for each point')
    d[[0, -1]] = np.maximum(d[[0, -1]], res*.3); d[:, [0, -1]] = np.maximum(d[:, [0, -1]], res*.3); d[:, :, [0, -1]] = np.maximum(d[:, :, [0, -1]], res*.3)
    s = d < 0
    if not s.any(): raise ValueError(f'from_sdf "{name}": nothing is inside. Is the distance negative inside, and the box right?')
    cells = tuple(n-1 for n in d.shape); total, count = np.zeros((*cells, 3), 'f'), np.zeros(cells, 'f'); quads = []
    for k in range(3):
        u, v = (k+1) % 3, (k+2) % 3; a = [slice(None)]*3; b = [slice(None)]*3; a[k], b[k] = slice(None, -1), slice(1, None)
        i = np.argwhere(s[tuple(a)] != s[tuple(b)]); e = i.copy(); e[:, k] += 1; da, db = d[tuple(i.T)], d[tuple(e.T)]
        p = i.astype('f'); p[:, k] += da/(da-db); ring = []
        for du, dv in ((0, 0), (-1, 0), (-1, -1), (0, -1)):
            c = i.copy(); c[:, u] += du; c[:, v] += dv; np.add.at(total, tuple(c.T), p); np.add.at(count, tuple(c.T), 1); ring.append(np.ravel_multi_index(c.T, cells))
        q = np.stack(ring, 1); f = ~s[tuple(i.T)]; q[f] = q[f][:, ::-1]; quads.append(q)
    q = np.concatenate(quads); use, q = np.unique(q, return_inverse=True); q = q.reshape(-1, 4)
    P = (total.reshape(-1, 3)[use]/count.ravel()[use][:, None])*res+lo
    return Part(name, P, np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]], mat, 180)


# ---------- placing and joining
def place(o, loc=None, rot=None, scale=None):
    if loc is not None: o.location = tuple(loc)
    if rot is not None: o.rotation_euler = tuple(rot)
    if scale is not None: o.scale = (scale,)*3 if np.isscalar(scale) else tuple(scale)
    return o


def aim(o, axis, loc=None):
    """turn the part so that its own Z points along axis"""
    x, y, z = np.asarray(axis, 'f8')/np.linalg.norm(axis); o.rotation_euler = (0, math.acos(max(-1, min(1, z))), math.atan2(y, x))
    return place(o, loc)


def turn(o, angle, about=(0, 0, 0), axis='z'):
    """turn a part, wherever it stands, by an angle about a line through a point: a door on its hinge, a lid ajar"""
    k = 'xyz'.index(axis); M = _turn([angle if i == k else 0 for i in range(3)]); c = np.asarray(about, 'f8')
    o.P = (o.world()-c) @ M.T+c; o.location, o.rotation_euler, o.scale = (0, 0, 0), (0, 0, 0), (1, 1, 1); return o


def copy(o, name, loc=None, rot=None, scale=None):
    c = Part(name, o.P.copy(), o.F.copy(), o.mat, o.smooth); c.location, c.rotation_euler, c.scale = o.location, o.rotation_euler, o.scale
    c.masks = {k: v.copy() for k, v in o.masks.items()}; return place(c, loc, rot, scale)


def mirror(o, name, axis='x'):
    """a mirrored copy on the other side of the middle"""
    k = 'xyz'.index(axis); P = o.world(); P[:, k] *= -1; c = Part(name, P, o.F[:, ::-1].copy(), o.mat, o.smooth)
    c.masks = {k: v.copy() for k, v in o.masks.items()}; return c


def _flat(P, F): return np.ascontiguousarray(P, 'f4').ravel(), np.ascontiguousarray(F, 'u4').ravel()
def _bool(op, o, others):
    P, F = o.world(), o.F
    for t in others: P, F = (np.array(x) for x in _js_bool(op, *_flat(P, F), *_flat(t.world(), t.F))); P, F = P.reshape(-1, 3), F.reshape(-1, 3); PARTS.remove(t)
    if not len(F): raise ValueError(f'nothing is left of "{o.name}" after {op}')
    o.P, o.F, o.masks = P, F, {}; o.location, o.rotation_euler, o.scale = (0, 0, 0), (0, 0, 0), (1, 1, 1); return o


def cut(o, *tools): return _bool('subtract', o, tools)            # the tools are used up. Cut before sculpt
def fuse(o, *others): return _bool('add', o, others)
def keep_common(o, *others): return _bool('intersect', o, others)


# ---------- numbers for your own surfaces
def noise(P, freq=1., octaves=4, seed=0):
    """smooth noise, about -1..1, for points P[..., 3]; freq = features per metre"""
    g = np.random.default_rng(seed).uniform(-1, 1, (32,)*3).astype('f'); P = np.asarray(P, 'f'); out = np.zeros(P.shape[:-1], 'f'); amp = 1.
    for k in range(int(octaves)):
        q = P*freq*2**k+k*7.3; i = np.floor(q); w = q-i; w = w*w*(3-2*w); i = i.astype('i4') & 31; j = (i+1) & 31
        x, y, z, X, Y, Z = i[..., 0], i[..., 1], i[..., 2], j[..., 0], j[..., 1], j[..., 2]; a, b, c = w[..., 0], w[..., 1], w[..., 2]
        r = lambda yy, zz: g[x, yy, zz]*(1-a)+g[X, yy, zz]*a
        out += amp*((r(y, z)*(1-b)+r(Y, z)*b)*(1-c)+(r(y, Z)*(1-b)+r(Y, Z)*b)*c); amp *= .5
    return out


def smin(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b*(1-h)+a*h-k*h*(1-h)
def capsule(P, a, b, ra, rb=None):
    a, b = np.array(a, 'f'), np.array(b, 'f'); rb = ra if rb is None else rb; h = np.clip(((P-a) @ (b-a))/((b-a) @ (b-a)), 0, 1)
    return np.linalg.norm(P-a-h[..., None]*(b-a), axis=-1)-(ra+(rb-ra)*h)
def smax(a, b, k): return -smin(-np.asarray(a), -np.asarray(b), k)          # only where both are, with a soft edge; smax(a, -b, k) cuts b out of a
def _at(P, c): return P-np.array(c, 'f')
def ball(P, c, r): return np.linalg.norm(_at(P, c), axis=-1)-r
def egg(P, c, half):
    q = _at(P, c); h = np.array(half, 'f'); a = np.linalg.norm(q/h, axis=-1); b = np.linalg.norm(q/(h*h), axis=-1)
    return np.where(b < 1e-6, -h.min(), a*(a-1)/np.maximum(b, 1e-6))
def block(P, c, half, r=0.):
    """a box with these half lengths and round edges in them"""
    q = np.abs(_at(P, c))-np.array(half, 'f')+r; return np.linalg.norm(np.maximum(q, 0), axis=-1)+np.minimum(q.max(-1), 0)-r
def hoop(P, c, wide, r, axis='z'):
    """a round ring that lies about an axis"""
    q = _at(P, c); k = 'xyz'.index(axis); return np.hypot(np.hypot(q[..., k-2], q[..., k-1])-wide, q[..., k])-r
def rod(P, a, b, r):
    """like capsule, with flat ends"""
    a, b = np.array(a, 'f'), np.array(b, 'f'); d = b-a; l = np.linalg.norm(d); d = d/l; q = P-(a+b)/2; h = q @ d
    x, y = np.linalg.norm(q-h[..., None]*d, axis=-1)-r, np.abs(h)-l/2; return np.minimum(np.maximum(x, y), 0)+np.hypot(np.maximum(x, 0), np.maximum(y, 0))
def turning(P, side, c=(0, 0, 0)):
    """a thing from the lathe about the upright axis: side = [(radius, z), ...] from bottom to top, from radius 0 to radius 0"""
    q = _at(P, c); r, z = np.hypot(q[..., 0], q[..., 1]), q[..., 2]; near, inside = np.full(r.shape, 1e30, 'f'), np.zeros(r.shape, bool)
    for i, a in enumerate(side):
        b = side[(i+1) % len(side)]; ex, ez = b[0]-a[0], b[1]-a[1]; wx, wz = r-a[0], z-a[1]; long = ex*ex+ez*ez
        if i+1 != len(side) or a[0] > 0 or b[0] > 0:      # the axis itself is no surface
            t = np.clip((wx*ex+wz*ez)/long, 0, 1) if long > 0 else 0; near = np.minimum(near, (wx-ex*t)**2+(wz-ez*t)**2)
        if ez: inside ^= ((a[1] > z) != (b[1] > z)) & (r < ex*(z-a[1])/ez+a[0])
    d = np.sqrt(near); return np.where(inside, -d, d)
def ring(P, many):
    """many of the same round the upright axis: make the one at +x and give it ring(P, 12) instead of P"""
    one = 2*math.pi/many; a = np.arctan2(P[..., 1], P[..., 0]); a = a-one*np.floor(a/one+.5); r = np.hypot(P[..., 0], P[..., 1]); return np.stack([r*np.cos(a), r*np.sin(a), P[..., 2]], -1)
def row(P, every):
    """the same again and again, every so many metres along x, y and z; 0 = not that way. Make the one at the origin"""
    e = np.array(every, 'f'); w = np.where(e > 0, e, 1); return np.where(e > 0, P-w*np.floor(P/w+.5), P)
def shell(d, thick): return np.abs(d)-thick/2          # a hollow skin so thick, half of it on each side of the surface
def _strewn(P, freq, seed):
    q = np.asarray(P, 'f')*freq; c = np.floor(q).astype('i4'); g = np.random.default_rng(seed).uniform(-1, 1, (32, 32, 32, 6)).astype('f'); near, own = np.full(q.shape[:-1], 9., 'f'), np.zeros((*q.shape[:-1], 6), 'f'); to = np.zeros(q.shape, 'f')
    for i in range(27):
        k = c+np.array((i % 3-1, i//3 % 3-1, i//9-1)); o = g[tuple((k & 31)[..., j] for j in range(3))]; d = q-(k+.5+.45*o[..., :3]); r = (d*d).sum(-1); m = r < near
        near[m], own[m], to[m] = r[m], o[m], d[m]
    return np.sqrt(near), own, to
def cells(P, freq=1., seed=0): return _strewn(P, freq, seed)[0]          # 0 at points strewn about, about .5 between them: step(cells(P, 50), .3, .1) makes pits
def flakes(P, freq=1., seed=0, tilt=.6):
    """broken stone: flat faces at angles, about -.5 to .5; times .02 it breaks 1 cm deep"""
    _, own, to = _strewn(P, freq, seed); return own[..., 3]*.35+tilt*(to*own[..., 3:]).sum(-1)
def step(x, a, b): x = np.clip((x-a)/(b-a), 0, 1); return x*x*(3-2*x)
def seed_of(name): return zlib.crc32(str(name).encode())
def points(o): return o.P.astype('f')
def normals(o): return _normals(o.P, o.F)
def set_points(o, P): o.P = np.asarray(P, 'f8').reshape(-1, 3); return o
def paint(o, name, values): o.masks[name] = np.clip(np.broadcast_to(np.asarray(values, 'f').ravel(), len(o.P)), 0, 1).copy(); return o


# ---------- figures: joints and clips
def joint(name, a, b, r, up=None):
    """one bone: it turns about a and reaches to b, as thick as r; up is the name of the one it hangs on. Skin goes with the bones it is nearest to"""
    name = str(name)
    if any(j['name'] == name for j in JOINTS): raise ValueError(f'there are two joints "{name}"')
    if up is None and JOINTS: raise ValueError(f'joint "{name}": say with up= which joint it hangs on. Only the first one hangs on nothing')
    if up is not None and not any(j['name'] == up for j in JOINTS): raise ValueError(f'joint "{name}" hangs on "{up}", which has to be made before it')
    if len(JOINTS) > 120: raise ValueError('120 joints at most')
    if not float(r) > 0: raise ValueError(f'joint "{name}" needs a thickness r above 0')
    JOINTS.append(dict(name=name, a=[float(x) for x in a], b=[float(x) for x in b], r=float(r), up=up)); return name


def hold(o, name):
    """the whole part goes stiffly with one joint: a helmet, a sword, a hoof"""
    o.joint = str(name); return o


def clip(name, seconds, turns=None, moves=None):
    """a movement. turns: {joint: f(t)} with t from 0 to 1 gives degrees (leaning ahead, turning to its left, tipping to its right); moves: {joint: f(t)} gives metres (x, y, z)"""
    def rows(k, f):
        if not any(j['name'] == k for j in JOINTS): raise ValueError(f'clip "{name}": there is no joint "{k}"')
        q = [[float(x) for x in f(i/48)] for i in range(49)]
        if any(len(x) != 3 for x in q) or not np.isfinite(q).all(): raise ValueError(f'clip "{name}": "{k}" has to give three numbers for every t')
        return q
    if not turns and not moves: raise ValueError(f'clip "{name}" moves nothing')
    if not float(seconds) > 0: raise ValueError(f'clip "{name}" has to last longer than 0 seconds')
    CLIPS[str(name)] = dict(seconds=float(seconds), turns={k: rows(k, f) for k, f in (turns or {}).items()}, moves={k: rows(k, f) for k, f in (moves or {}).items()})


# ---------- worn surfaces
def _weld(P, F, eps):
    _, i, k = np.unique(np.round(P/eps).astype('i8'), axis=0, return_index=True, return_inverse=True); F = k.ravel().astype('i8')[F]
    return P[i], F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]


def _normals(P, F):
    c = np.cross(P[F[:, 1]]-P[F[:, 0]], P[F[:, 2]]-P[F[:, 0]]); f = F.ravel(); n = len(P)
    N = np.stack([np.bincount(f, np.repeat(c[:, k], 3), n) for k in range(3)], 1); return N/np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-20)


def _even(P, F, res, angle):
    """even triangles about as long as res, round where edges are flatter than angle"""
    for soft in (angle, 5):        # long thin faces can make the smoothing swell: then keep the shape as drawn
        try: A, B = (np.array(x).reshape(-1, 3) for x in _js_refine(*_flat(P, F), float(res*1.25), float(soft)))
        except Exception: break
        if len(B) and np.isfinite(A).all():
            u, B = np.unique(B, return_inverse=True); A = A[u].astype('f8')
            if (abs(A.min(0)-P.min(0)).max() < res+np.ptp(P, 0).max()*.04) and (abs(A.max(0)-P.max(0)).max() < res+np.ptp(P, 0).max()*.04): return A, B.reshape(-1, 3).astype('i8')
    return _refine(P, F, res)


def _refine(P, F, res):
    """the same without Manifold, for shapes that are not quite closed"""
    for _ in range(12):
        F = F.astype('i8'); n = len(P); a, b = F.ravel(), F[:, [1, 2, 0]].ravel(); key = np.minimum(a, b)*n+np.maximum(a, b)
        k, at = np.unique(key, return_inverse=True); at = at.reshape(-1, 3); i, j = k//n, k % n
        long = np.linalg.norm(P[i]-P[j], axis=1) > res*1.5
        if not long.any() or len(P)+long.sum() > MOST*1.6: break
        N = _normals(P, F); i, j = i[long], j[long]; m = (P[i]+P[j])/2; soft = (N[i]*N[j]).sum(1) > .82
        bow = -(((m-P[i])*N[i]).sum(1)[:, None]*N[i]+((m-P[j])*N[j]).sum(1)[:, None]*N[j])/2*.75
        mid = np.full(len(k), -1); mid[long] = n+np.arange(len(i)); P = np.r_[P, m+bow*soft[:, None]]; M = mid[at]; c = (M >= 0).sum(1); out = [F[c == 0]]
        f, e = F[c == 3], M[c == 3]; out += [np.stack(x, 1) for x in ((f[:, 0], e[:, 0], e[:, 2]), (e[:, 0], f[:, 1], e[:, 1]), (e[:, 2], e[:, 1], f[:, 2]), (e[:, 0], e[:, 1], e[:, 2]))]
        f, e = F[c == 1], M[c == 1]; t = (e >= 0).argmax(1); r = np.arange(len(f)); A, B, C, D = f[r, t], f[r, (t+1) % 3], f[r, (t+2) % 3], e[r, t]; out += [np.stack(x, 1) for x in ((A, D, C), (D, B, C))]
        f, e = F[c == 2], M[c == 2]; t = (e < 0).argmax(1); r = np.arange(len(f)); A, B, C, X, Y = f[r, t], f[r, (t+1) % 3], f[r, (t+2) % 3], e[r, (t+1) % 3], e[r, (t+2) % 3]; out += [np.stack(x, 1) for x in ((X, C, Y), (A, B, X), (A, X, Y))]
        F = np.concatenate(out)
    return P, F.astype('i8')


def grain(P, name):
    k = np.argsort(-np.ptp(P, 0), kind='stable'); return P[:, k]+np.random.default_rng(seed_of(name)).uniform(-9, 9, 3)


def sculpt(o, style, res=.004, wear=1., depth=1., wide=0.):
    """wear and chip the edges and give the solid a real surface: wood, forged, cast, stone, smooth, or your own function(points, normals) -> metres.
    wide: so many metres round an edge its wear is felt. For soft shapes out of from_sdf, whose edges are round already: about three times res"""
    if isinstance(style, str): style = {'metal': 'forged', 'iron': 'forged', 'hammered': 'forged', 'brass': 'cast', 'bronze': 'cast', 'gold': 'cast', 'silver': 'cast', 'plain': 'smooth', 'leather': 'cloth', 'fabric': 'cloth', 'paint': 'smooth', 'rock': 'stone', 'clay': 'stone', 'bone': 'smooth', 'wax': 'smooth'}.get(style, style)
    if isinstance(style, str) and style not in ('wood', 'forged', 'cast', 'stone', 'smooth', 'cloth'): raise ValueError(f'sculpt style {style!r}: use wood, forged, cast, stone, cloth or smooth')
    P = o.P*np.asarray(o.scale, 'f8'); o.scale = (1, 1, 1); q = np.cross(P[o.F[:, 1]]-P[o.F[:, 0]], P[o.F[:, 2]]-P[o.F[:, 0]])
    room = max(3000, min(MOST, (ALL-sum(len(p.P) for p in PARTS if p is not o))/12))
    res = max(res, math.sqrt(np.linalg.norm(q, axis=1).sum()/2/room)); P, F = _weld(P, o.F, max(np.ptp(P, 0).max()*1e-6, 1e-9)); v, F = _even(P, F, res, o.round); n = len(v)
    a, b = F.ravel(), F[:, [1, 2, 0]].ravel(); k = np.unique(np.r_[a*n+b, b*n+a]); a, b = k//n, k % n; d = np.bincount(a, minlength=n); used = d > 0; at = np.r_[0, np.cumsum(d[used])[:-1]]
    def blur(x, k):
        x = x.copy()
        for _ in range(k): x[used] = np.add.reduceat(x[b], at, axis=0)/(d[used] if x.ndim == 1 else d[used][:, None])
        return x
    size = np.bincount(a, np.linalg.norm(v[a]-v[b], axis=1), n)/np.maximum(d, 1); size = np.maximum(size, res*.25)
    N = blur(_normals(v, F), 2); N /= np.linalg.norm(N, axis=1, keepdims=True)+1e-9; S = blur(v, 6)
    conv = ((v-S)*N).sum(1)/size; edge = step(conv, .22, .9)
    if wide: far = max(2, min(200, int((wide/res)**2))); C = ((v-blur(v, far))*N).sum(1)/wide; edge = np.maximum(edge, step(C, .06, .26))
    L = grain(v, o.name); nz = lambda f, o_=3, sd=0, st=(1, 1, 1): noise(L*np.array(st), f, o_, sd)
    chip = step(nz(28, 3, 5), .15, .5); D = -edge*wear*min(res, .004)*(.35+2.2*chip*step(nz(9, 2, 6), -.2, .4))
    if style == 'wood':
        g = nz(70, 3, 1, (.05, 1, 1)); crack = 1-step(np.abs(nz(17, 3, 2, (.07, 1, 1))), 0, .045); crack = crack*step(nz(5, 2, 3, (.4, 1, 1)), .05, .4)
        D += depth*(.0007*g+.0005*nz(5, 2, 4, (.3, 1, 1))-.0030*crack)
    elif style == 'forged': h = nz(42, 1, 1); D += depth*(.0011*np.minimum(h, .12)+.0003*nz(130, 2, 2)-.0007*step(nz(95, 2, 3), .55, .8))
    elif style == 'cloth': D += depth*(.0006*nz(35, 3, 1)+.0002*nz(300, 2, 2))
    elif style == 'cast': D += depth*(.0003*nz(60, 2, 1)-.0004*step(nz(160, 2, 3), .6, .85))
    elif style == 'stone': D += depth*(.006*nz(9, 5, 1)+.0016*nz(90, 3, 2)-.004*(1-step(np.abs(nz(7, 3, 3)), 0, .03)))
    if callable(style): D = D+depth*np.asarray(style(v.astype('f'), N), 'f8').ravel()
    thin = min(np.ptp(v, 0))*.22; D = np.clip(D, -thin, thin); v = v+N*D[:, None]; c2 = ((v-blur(v, 5))*N).sum(1)/size
    o.P, o.F, o.masks, o.smooth = v, F, {}, 180; paint(o, 'edge', np.clip(edge*.75+step(c2, .15, .6)*.5, 0, 1)); paint(o, 'cavity', np.maximum(step(-c2, .08, .5), step(-C, .06, .3)*.8) if wide else step(-c2, .08, .5)); return o


# ---------- running a script, for the page
def _shade(P, F, angle):
    """corners that share a normal stay one, the others are split at sharp edges"""
    if angle >= 179: return np.arange(len(P)), F, _normals(P, F)
    c = np.cross(P[F[:, 1]]-P[F[:, 0]], P[F[:, 2]]-P[F[:, 0]]); u = c/np.maximum(np.linalg.norm(c, axis=1, keepdims=True), 1e-20)
    f = F.ravel(); face = np.repeat(np.arange(len(F)), 3); order = np.argsort(f, kind='stable'); fs = f[order]; start = np.searchsorted(fs, np.arange(len(P))); num = np.bincount(f, minlength=len(P))
    m = num[f]; i = np.repeat(np.arange(len(f)), m); off = np.arange(len(i))-np.repeat(np.r_[0, np.cumsum(m)[:-1]], m); j = order[start[f[i]]+off]
    ok = (u[face[i]]*u[face[j]]).sum(1) > math.cos(math.radians(angle)); i, j = i[ok], j[ok]; N = np.stack([np.bincount(i, c[face[j], k], len(f)) for k in range(3)], 1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-20)
    _, at, inv = np.unique(np.c_[f, np.round(N*200).astype('i8')], axis=0, return_index=True, return_inverse=True); return f[at], inv.reshape(-1, 3), N[at]


def _collect():
    out, boxes = [], []
    for o in PARTS:
        P, F = o.world(), np.asarray(o.F, 'i8')
        if not len(F): continue
        flip = np.prod(np.sign(o.scale)) < 0; F = F[:, ::-1] if flip else F
        W = np.unique(np.round(P, 6), axis=0, return_inverse=True)[1].ravel()[F] if np.unique(np.sort(np.c_[F.ravel(), F[:, [1, 2, 0]].ravel()], 1), axis=0, return_counts=True)[1].min() < 2 else F; e = np.sort(np.c_[W.ravel(), W[:, [1, 2, 0]].ravel()], 1); e = e[e[:, 0] != e[:, 1]];      # an outline that comes back to its first point is closed, too
        _, c = np.unique(e[:, 0]*len(P)+e[:, 1], return_counts=True); closed = bool((c % 2 == 0).all())
        if closed and np.einsum('ij,ij->i', P[F[:, 0]], np.cross(P[F[:, 1]], P[F[:, 2]])).sum() < 0: F = F[:, ::-1]      # inside out
        at, F, N = _shade(P, F, o.smooth); lp = grain(o.P*np.abs(o.scale), o.name)[at]; m = o.mat; z = np.zeros(len(P), 'f'); g = lambda k: o.masks.get(k, z)[at]
        names = list(m.mask)[:3]
        if m.emit_mask and m.emit_mask not in names and len(names) < 3: names.append(m.emit_mask)
        W = P[at]; boxes.append((W.min(0), W.max(0)))
        out.append(dict(name=o.name, mat=m.name, joint=o.joint, closed=closed, pos=W.astype('<f4').tobytes(), nor=N.astype('<f4').tobytes(), loc=lp.astype('<f4').tobytes(), idx=F.astype('<u4').tobytes(),
                        aux=np.stack([g('edge'), g('cavity'), np.full(len(at), seed_of(o.name) % 997/997, 'f'), np.ones(len(at), 'f')], 1).astype('<f4').tobytes(),
                        mask=np.stack([g(k) for k in names]+[z[at]]*(3-len(names)), 1).astype('<f4').tobytes()))
    if not out: raise ValueError('the script made no parts')
    lo, hi = (np.array(x) for x in zip(*boxes)); gap = max((hi.max(0)-lo.min(0)).max()*.004, .0015); far = []
    if len(out) > 1:
        for i in range(len(out)):
            touch = ((lo[i]-gap <= hi) & (hi[i]+gap >= lo)).all(1); touch[i] = False
            if not touch.any() and lo[i][2] > lo[:, 2].min()+gap: far.append(out[i]['name'])
    for o in PARTS:
        if o.joint is not None and not any(j['name'] == o.joint for j in JOINTS): raise ValueError(f'"{o.name}" is held by "{o.joint}", and there is no such joint')
    return dict(parts=out, joints=[dict(j) for j in JOINTS], clips=dict(CLIPS), floating=far, size=[float(x) for x in hi.max(0)-lo.min(0)], low=[float(x) for x in lo.min(0)], high=[float(x) for x in hi.max(0)],
                materials={m.name: {**m.__dict__, 'masks': list(m.mask), 'maskColors': [list(c) for c in m.mask.values()]} for m in MATERIALS.values()})


def _run(code):
    PARTS.clear(); MATERIALS.clear(); JOINTS.clear(); CLIPS.clear(); np.random.seed(1); space = {'__name__': 'asset'}
    exec(compile(code, 'model.py', 'exec'), space)
    make, tris = space.get('build'), space.get('TRIS') or 0
    if callable(make): make(*(['high'] if make.__code__.co_argcount else []))
    r = _collect(); r['tris'] = int(tris.get('game', 0) if isinstance(tris, dict) else tris); return r


__all__ = [k for k in globals() if not k.startswith('_') and k not in ('PARTS', 'MATERIALS', 'JOINTS', 'CLIPS', 'FINE', 'MOST', 'ALL', 'Part', 'Material')]
